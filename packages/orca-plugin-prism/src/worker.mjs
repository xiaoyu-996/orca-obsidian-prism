// Obsidian Prism (黑曜棱镜) Community Port for Orca — Trusted Worker (Zero-Port In-Process CDP Architecture)
// Adapted from RMvdesi/obsidian-prism (GPL-3.0-only) for stablyai/orca; modified 2026-12-16 by xiaoyu-996.
// Bundled by scripts/build.mjs into dist/main.mjs with prism-shared/*, translator.mjs, and orca-prism-companion/*.

import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PRISM_CONFIG, PRISM_STORAGE_KEY, SCENE_PRESETS,
  buildOrcaAppThemeArtifact, buildOrcaTerminalThemeArtifact, createEmptyBondState,
  createEmptyRuntimeSnapshot, getBondSnapshot, getPrismSharedConfigPath,
  getPrismSharedStatePath, resolveAccentTokens, resolveAgentFamily,
  sanitizeBondState, sanitizePrismConfig, summarizePrismStatus
} from '../../prism-shared/index.mjs';
import {
  createOrcaOpticsDaemon, ensureOrcaShortcutsCdpFlag, getOrcaShortcutsPatchStatus,
  restoreOrcaShortcutsCdpFlag, scheduleDetachedOrcaRelaunch
} from '../../orca-prism-companion/src/index.mjs';
import { createThoughtTranslator, extractReasoningCandidates } from './translator.mjs';

const SECRET_AI_API_KEY = 'aiApiKey';
const APPEARANCE_OWNED_KEY = 'prism.appearanceOwned';
const BOND_STORAGE_KEY = 'prism.mascot.bond.v1';
const TELEMETRY_INTERVAL_MS = 5_000;
const TUI_TAIL_INTERVAL_MS = 4_000;
const MAX_TUI_THOUGHTS = 24;
const PRESET_ORDER = ['ultra', 'focus', 'eco'];

const PROMPT_FRAMES = Object.freeze({
  pure: '[Prism:Pure] Respond with crisp technical precision: prioritize root cause, minimal clean changes, explicit verification, and zero filler.',
  spark: '[Prism:Spark] Explore high-leverage design options: surface concrete tradeoffs, sharp alternatives, and fast verifiable prototypes.',
  architect: '[Prism:Architect] Approach with systems discipline: state contracts, invariants, boundary validation, failure modes, and an end-to-end verification plan.'
});

let activeRuntime = null;

async function atomicWriteJson(filePath, data) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await mkdir(dirname(filePath), { recursive: true });
  try {
    await writeFile(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    await rename(tmpPath, filePath);
  } catch (err) {
    await unlink(tmpPath).catch(() => {});
    throw err;
  }
}

function redactHomePath(message) {
  const home = homedir();
  return home ? String(message).split(home).join('<USER_HOME>') : String(message);
}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

function formatCompactTokens(total) {
  const n = Number(total) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(Math.max(0, Math.round(n)));
}

function resolvePetsDir() {
  try { return resolve(dirname(fileURLToPath(import.meta.url)), '..', 'pets'); }
  catch { return 'pets'; }
}

const resolveDarkSurface = (cfg) => (cfg.palette === 'warm' ? 'warm' : 'obsidian');
const resolveLightSurface = (cfg) => (cfg.lightPreset === 'alabaster' ? 'alabaster' : 'crystal');

function resolveActiveSurfaceId(cfg, hostColorScheme = 'dark') {
  if (cfg.themeMode === 'light') return resolveLightSurface(cfg);
  if (cfg.themeMode === 'auto') return hostColorScheme === 'light' ? resolveLightSurface(cfg) : resolveDarkSurface(cfg);
  return resolveDarkSurface(cfg);
}

function surfaceShortLabel(cfg, hostColorScheme = 'dark') {
  if (cfg.palette === 'host') return 'Host';
  const surface = resolveActiveSurfaceId(cfg, hostColorScheme);
  return surface === 'warm' ? 'Warm' : surface === 'crystal' ? 'Crystal' : surface === 'alabaster' ? 'Alabaster' : 'Obsidian';
}

function pickPrimaryAgent(agents, workspaceContext) {
  if (Array.isArray(agents) && agents.length > 0) {
    const priority = { working: 4, blocked: 3, waiting: 3, done: 2, idle: 1 };
    const sorted = [...agents].sort((a, b) => {
      const diff = (priority[b.state] || 0) - (priority[a.state] || 0);
      return diff !== 0 ? diff : (b.stateStartedAt || 0) - (a.stateStartedAt || 0);
    });
    for (const item of sorted) {
      if (item.agent) return item.agent;
      const fromTitle = resolveAgentFamily(item.title);
      if (fromTitle) return fromTitle.id;
    }
  }
  for (const term of workspaceContext?.terminals || []) {
    const fromTitle = resolveAgentFamily(term?.title);
    if (fromTitle) return fromTitle.id;
  }
  return null;
}

function createPrismRuntime(orca) {
  const petsDir = resolvePetsDir();
  const disposables = [];
  const seenThoughtKeys = new Set();

  let disposed = false;
  let config = { ...DEFAULT_PRISM_CONFIG };
  let hostColorScheme = 'dark';
  let activeWorkspace = null;
  let activeAgent = null;
  let resolvedAccent = 'cobalt';
  let agents = [];
  let sessionsSummary = createEmptyRuntimeSnapshot(config).sessionsSummary;
  let tuiThoughts = [];
  let lastAgentStatusEvent = null;
  let bondState = createEmptyBondState();
  let bondResetAt = 0;
  let lastBondSnapshot = getBondSnapshot(bondState);
  let opticsStatus = { connected: false, attachedTargets: 0, diagCode: 'awaiting-cdp', shortcutPatched: false, browserWsUrl: null, lastError: null };
  let lastRefreshAt = 0;
  let appearanceOwned = false;
  let lastAppliedPaletteHash = null;
  let lastStatusBarHash = null;
  let appearanceChain = Promise.resolve();
  let fileWriteChain = Promise.resolve();
  let telemetryTimer = null;
  let tuiTailTimer = null;
  let refreshDebounceTimer = null;
  let refreshDebounceDueAt = 0;

  const log = (msg) => {
    try { orca.log(`[obsidian-prism] ${redactHomePath(msg)}`); } catch {}
  };

  const translator = createThoughtTranslator({
    getConfig: () => config,
    getApiKey: () => orca.secrets.get(SECRET_AI_API_KEY).catch(() => null),
    defaultBaseUrl: DEFAULT_PRISM_CONFIG.aiApiBaseUrl,
    defaultModel: DEFAULT_PRISM_CONFIG.aiModel
  });

  function buildSnapshot() {
    return {
      updatedAt: Date.now(),
      config: { ...config },
      summaryText: summarizePrismStatus(config),
      companionConnected: Boolean(opticsStatus.connected),
      opticsActive: Boolean(opticsStatus.connected),
      cdpAttachedTargets: Number(opticsStatus.attachedTargets) || 0,
      shortcutPatched: Boolean(opticsStatus.shortcutPatched),
      opticsDiagCode: String(opticsStatus.diagCode || 'awaiting-cdp'),
      activeWorkspace,
      activeAgent,
      resolvedAccent,
      agents,
      sessionsSummary: { ...sessionsSummary },
      tuiThoughts: tuiThoughts.slice(0, MAX_TUI_THOUGHTS),
      lastAgentStatusEvent,
      bond: lastBondSnapshot,
      bondResetAt,
      petsDir
    };
  }

  function broadcastState(snap = buildSnapshot()) {
    if (disposed) return snap;
    try { orca.panels.post('prism.state', snap); }
    catch (err) { log(`panel broadcast skipped: ${err?.message || err}`); }
    return snap;
  }

  function enqueueSharedFilesPersist(writeConfigFile) {
    const cfgSnapshot = { ...config };
    const stateSnapshot = buildSnapshot();
    fileWriteChain = fileWriteChain
      .then(async () => {
        if (disposed) return;
        if (writeConfigFile) await atomicWriteJson(getPrismSharedConfigPath(), cfgSnapshot);
        await atomicWriteJson(getPrismSharedStatePath(), stateSnapshot);
      })
      .catch((err) => { log(`shared file sync failed: ${err?.message || err}`); });
    return fileWriteChain;
  }

  function computeResolvedAccent() {
    const surfaceId = resolveActiveSurfaceId(config, hostColorScheme);
    const paletteKind = surfaceId === 'warm' || surfaceId === 'alabaster' ? 'warm' : 'obsidian';
    const mode = surfaceId === 'crystal' || surfaceId === 'alabaster' ? 'light' : 'dark';
    const acc = resolveAccentTokens({ accentTone: config.accentTone, palette: paletteKind, mode, activeAgent });
    resolvedAccent = acc.presetId;
    return { surfaceId, acc };
  }

  async function applyAppearanceArtifactPair(appJson, termJson) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (disposed) return false;
      const readRes = await orca.host.call('appearance.read');
      const expectedRevision = readRes?.revision;
      if (typeof expectedRevision !== 'string') return false;
      try {
        await orca.host.call('appearance.apply', { expectedRevision, app: appJson, terminal: termJson });
        return true;
      } catch (err) {
        const isConflict = err?.code === 'conflict' || /revision|conflict/i.test(String(err?.message || ''));
        if (!isConflict || attempt === 2) {
          log(`appearance.apply failed: ${err?.message || err}`);
          return false;
        }
      }
    }
    return false;
  }

  function buildSurfaceJsonPair(surfaceId) {
    return {
      appJson: JSON.stringify(buildOrcaAppThemeArtifact({ surfaceId, accentTone: config.accentTone, activeAgent })),
      termJson: JSON.stringify(buildOrcaTerminalThemeArtifact({ surfaceId, accentTone: config.accentTone, activeAgent }))
    };
  }

  async function persistAppearanceOwned(owned) {
    if (appearanceOwned === owned) return;
    appearanceOwned = owned;
    await orca.storage.set(APPEARANCE_OWNED_KEY, owned).catch(() => {});
  }

  function scheduleAppearanceApply({ force = false } = {}) {
    appearanceChain = appearanceChain
      .then(async () => {
        if (disposed) return;
        computeResolvedAccent();
        const isHost = config.palette === 'host';
        if (isHost && !appearanceOwned && lastAppliedPaletteHash === null) return;
        if (!orca.host.has('appearance.read') || !orca.host.has('appearance.apply')) return;

        const darkSurface = isHost ? 'host-dark' : resolveDarkSurface(config);
        const lightSurface = isHost ? 'host-light' : resolveLightSurface(config);
        const tag = isHost ? 'host' : 'prism';

        if (config.themeMode === 'auto') {
          const activeScheme = hostColorScheme === 'light' ? 'light' : 'dark';
          const inactivePair = buildSurfaceJsonPair(activeScheme === 'light' ? darkSurface : lightSurface);
          const activePair = buildSurfaceJsonPair(activeScheme === 'light' ? lightSurface : darkSurface);
          const nextHash = sha256(
            `${tag}|auto|${activeScheme}|${inactivePair.appJson}|${inactivePair.termJson}|${activePair.appJson}|${activePair.termJson}`
          );
          if (!force && nextHash === lastAppliedPaletteHash) return;
          await applyAppearanceArtifactPair(inactivePair.appJson, inactivePair.termJson);
          if (await applyAppearanceArtifactPair(activePair.appJson, activePair.termJson)) {
            lastAppliedPaletteHash = isHost ? null : nextHash;
            await persistAppearanceOwned(!isHost);
          }
          return;
        }

        const targetSurface = config.themeMode === 'light' ? lightSurface : darkSurface;
        const pair = buildSurfaceJsonPair(targetSurface);
        const nextHash = sha256(`${tag}|${config.themeMode}|${pair.appJson}\n${pair.termJson}`);
        if (!force && nextHash === lastAppliedPaletteHash) return;
        if (await applyAppearanceArtifactPair(pair.appJson, pair.termJson)) {
          lastAppliedPaletteHash = isHost ? null : nextHash;
          await persistAppearanceOwned(!isHost);
        }
      })
      .catch((err) => { log(`appearance pipeline error: ${err?.message || err}`); });
    return appearanceChain;
  }

  async function updateStatusBar() {
    if (disposed || !orca.host.has('statusBar.update')) return;
    const label = surfaceShortLabel(config, hostColorScheme);
    const tokensText = sessionsSummary.totalTokens > 0 ? ` · ${formatCompactTokens(sessionsSummary.totalTokens)} tok` : '';
    let statePart = 'Ready';
    let tone = 'neutral';
    if (sessionsSummary.blockedCount > 0) {
      statePart = `${sessionsSummary.blockedCount} waiting`;
      tone = 'warning';
    } else if (sessionsSummary.activeCount > 0) {
      statePart = `${sessionsSummary.activeCount} working`;
      tone = 'accent';
    }
    const text = `${label} · ${statePart}${tokensText}`.slice(0, 64);
    const agentNote = activeAgent ? ` · Agent: ${activeAgent} (${resolvedAccent})` : '';
    const tooltip = `Obsidian Prism · ${summarizePrismStatus(config)}${agentNote}`.slice(0, 256);
    const statusHash = `${text}|${tone}|${tooltip}`;
    if (statusHash === lastStatusBarHash) return;
    lastStatusBarHash = statusHash;
    try {
      await orca.host.call('statusBar.update', { id: 'prism-telemetry', text, icon: 'zap', tone, tooltip });
    } catch (err) {
      log(`statusBar.update failed: ${err?.message || err}`);
    }
  }

  async function focusAgentAction(input) {
    const terminalId = typeof input?.terminalId === 'string' ? input.terminalId : null;
    const workspaceId = typeof input?.workspaceId === 'string' ? input.workspaceId : null;
    let focused = false;
    let opened = false;
    if (terminalId && orca.host.has('terminal.focus')) {
      focused = Boolean((await orca.host.call('terminal.focus', { terminalId }))?.focused);
    } else if (workspaceId && orca.host.has('workspace.open')) {
      opened = Boolean((await orca.host.call('workspace.open', { workspaceId }))?.opened);
    }
    return { ok: focused || opened, focused, opened };
  }

  async function launchAgentAction(input) {
    const agent = typeof input?.agent === 'string' ? input.agent.trim() : '';
    if (!agent) throw new Error('agent is required');
    const prompt = typeof input?.prompt === 'string' && input.prompt.trim() ? input.prompt.trim().slice(0, 4096) : undefined;
    const createNewWorktree = Boolean(input?.createNewWorktree) || input?.target === 'worktree';

    if (createNewWorktree) {
      let projectId = typeof input?.projectId === 'string' ? input.projectId.trim() : '';
      if (!projectId && orca.host.has('workspace.list')) {
        const wsList = await orca.host.call('workspace.list').catch(() => null);
        const current = wsList?.workspaces?.find((w) => w.id === (input?.workspaceId || activeWorkspace?.workspaceId));
        projectId = current?.projectId || wsList?.workspaces?.find((w) => w.projectId)?.projectId || '';
      }
      if (!projectId && orca.host.has('project.list')) {
        const pList = await orca.host.call('project.list').catch(() => null);
        projectId = pList?.projects?.find((p) => p.kind === 'git')?.id || '';
      }
      if (!projectId) throw new Error('No Git project available to create a new worktree');
      const created = await orca.host.call('workspace.create', {
        projectId, agent, open: true, ...(prompt ? { prompt } : {})
      });
      scheduleDebouncedRefresh();
      return { ok: true, workspaceId: created?.workspaceId || null, terminalId: created?.terminalId || null };
    }

    let workspaceId =
      typeof input?.workspaceId === 'string' && input.workspaceId.trim()
        ? input.workspaceId.trim()
        : activeWorkspace?.workspaceId || '';
    if (!workspaceId && orca.host.has('workspace.readContext')) {
      workspaceId = (await orca.host.call('workspace.readContext').catch(() => null))?.workspaceId || '';
    }
    if (!workspaceId && orca.host.has('workspace.list')) {
      workspaceId = (await orca.host.call('workspace.list').catch(() => null))?.workspaces?.[0]?.id || '';
    }
    if (!workspaceId) throw new Error('No active workspace available to launch agent');
    const launched = await orca.host.call('agent.launch', { workspaceId, agent, ...(prompt ? { prompt } : {}) });
    scheduleDebouncedRefresh();
    return { ok: true, workspaceId, terminalId: launched?.terminalId || null };
  }

  const opticsDaemon = createOrcaOpticsDaemon({
    getState: () => buildSnapshot(),
    onSettingPatch: (patch) => updateConfig(patch),
    onThoughtTranslate: (req) =>
      translator.translate(req?.text, {
        targetLang: req?.targetLang,
        engine: req?.mode || req?.engine || (config.thoughtTranslate === 'off' ? 'machine' : config.thoughtTranslate)
      }),
    onAction: async (req) => {
      const action = req?.action;
      const payload = req?.payload && typeof req.payload === 'object' ? req.payload : {};
      if (action === 'launchAgent') return launchAgentAction(payload);
      if (action === 'focusAgent') return focusAgentAction(payload);
      if (action === 'setEffort') {
        const effort = String(payload.effort || 'high');
        log(`effort preference updated: ${effort}`);
        await orca.storage.set('prism.effort', effort).catch(() => {});
        return { ok: true, effort };
      }
      if (action === 'openControlCenter') {
        if (orca.host.has('commands.run')) {
          await orca.host.call('commands.run', { action: 'sidebar.right.toggle' }).catch(() => {});
        }
        void opticsDaemon.openDockTab();
        return { ok: true };
      }
      if (action === 'syncBond') {
        bondState = sanitizeBondState(payload);
        lastBondSnapshot = getBondSnapshot(bondState);
        await orca.storage.set(BOND_STORAGE_KEY, bondState).catch(() => {});
        void enqueueSharedFilesPersist(false);
        broadcastState();
        return { ok: true, bond: lastBondSnapshot };
      }
      if (action === 'cycleScenePreset') {
        const idx = PRESET_ORDER.indexOf(config.scenePreset);
        const nextPreset = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
        await applyPreset(nextPreset);
        return { ok: true, preset: nextPreset };
      }
      return { ok: false, error: `Unknown action: ${String(action || '')}` };
    },
    onStatusChange: (st) => {
      opticsStatus = { ...opticsStatus, ...st };
      void enqueueSharedFilesPersist(false);
      broadcastState();
    },
    log
  });

  async function refreshTelemetry({ applyAppearance = true, broadcast = true } = {}) {
    if (disposed) return buildSnapshot();
    lastRefreshAt = Date.now();
    try {
      const [ctxResult, agentsResult, sessionsResult] = await Promise.all([
        orca.host.has('workspace.readContext') ? orca.host.call('workspace.readContext').catch(() => null) : Promise.resolve(null),
        orca.host.has('agents.list') ? orca.host.call('agents.list').catch(() => ({ agents: [] })) : Promise.resolve({ agents: [] }),
        orca.host.has('agent.listSessions') ? orca.host.call('agent.listSessions', { limit: 50 }).catch(() => ({ sessions: [] })) : Promise.resolve({ sessions: [] })
      ]);

      activeWorkspace = ctxResult
        ? {
            workspaceId: ctxResult.workspaceId || null,
            displayName: ctxResult.displayName || '',
            branch: ctxResult.branch || '',
            terminals: Array.isArray(ctxResult.terminals) ? ctxResult.terminals : []
          }
        : null;

      const rawAgents = Array.isArray(agentsResult?.agents) ? agentsResult.agents : [];
      agents = rawAgents.map((entry) => ({
        workspaceId: activeWorkspace?.workspaceId || null,
        workspaceName: activeWorkspace?.displayName || '',
        terminalId: entry.terminalId ?? null,
        agent: entry.agent ?? resolveAgentFamily(entry.title)?.id ?? null,
        title: entry.title ?? '',
        state: entry.state ?? 'idle',
        stateStartedAt: entry.stateStartedAt ?? 0,
        sessionId: entry.sessionId ?? null
      }));

      activeAgent = pickPrimaryAgent(agents, activeWorkspace);
      computeResolvedAccent();

      const sessions = Array.isArray(sessionsResult?.sessions) ? sessionsResult.sessions : [];
      let totalTokens = 0;
      for (const s of sessions) totalTokens += Number(s?.totalTokens) || 0;
      const primaryAgentEntry = agents.find((a) => a.sessionId) || null;
      let activeSessionTokens = 0;
      if (primaryAgentEntry?.sessionId) {
        const matched = sessions.find((s) => s?.id === primaryAgentEntry.sessionId || s?.sessionId === primaryAgentEntry.sessionId);
        if (matched) activeSessionTokens = Number(matched.totalTokens) || 0;
      } else if (activeWorkspace?.workspaceId) {
        const wsMatched = sessions.find((s) => s?.workspaceId === activeWorkspace.workspaceId);
        if (wsMatched) activeSessionTokens = Number(wsMatched.totalTokens) || 0;
      }
      sessionsSummary = {
        totalTokens,
        activeSessionTokens,
        activeCount: agents.filter((a) => a.state === 'working').length,
        blockedCount: agents.filter((a) => a.state === 'blocked' || a.state === 'waiting').length,
        sessionCount: sessions.length
      };

      if (applyAppearance) await scheduleAppearanceApply();
      await updateStatusBar();
      enqueueSharedFilesPersist(false);
    } catch (err) {
      log(`telemetry refresh error: ${err?.message || err}`);
    }
    const snap = buildSnapshot();
    void opticsDaemon.pushState(snap);
    if (broadcast) broadcastState(snap);
    return snap;
  }

  async function pollTuiThoughts() {
    if (disposed || !config.tuiThoughtMirror || config.thoughtTranslate === 'off') return;
    if (!orca.host.has('terminal.read')) return;

    const candidates = agents
      .filter((a) => a.terminalId && (a.state === 'working' || a.state === 'blocked' || a.state === 'waiting'))
      .slice(0, 3);
    if (candidates.length === 0) return;

    let added = 0;
    for (const item of candidates) {
      if (disposed) return;
      try {
        const readRes = await orca.host.call('terminal.read', { terminalId: item.terminalId, maxLines: 40 });
        const lines = Array.isArray(readRes?.lines) ? readRes.lines : [];
        for (const original of extractReasoningCandidates(lines, Boolean(config.translateToolVerbs))) {
          const key = sha256(`${item.terminalId}|${original}`);
          if (seenThoughtKeys.has(key)) continue;
          seenThoughtKeys.add(key);
          if (seenThoughtKeys.size > 512) {
            const first = seenThoughtKeys.values().next().value;
            if (first !== undefined) seenThoughtKeys.delete(first);
          }
          const result = await translator.translate(original);
          tuiThoughts.unshift({
            id: key.slice(0, 12),
            terminalId: item.terminalId,
            agent: item.agent || 'agent',
            original,
            translated: result.ok ? result.translated : '',
            targetLang: config.thoughtTargetLang,
            engine: result.engine,
            error: result.ok ? undefined : result.error,
            timestamp: Date.now()
          });
          if (tuiThoughts.length > MAX_TUI_THOUGHTS) tuiThoughts.length = MAX_TUI_THOUGHTS;
          added += 1;
        }
      } catch {}
    }
    if (added > 0) {
      const snap = buildSnapshot();
      void enqueueSharedFilesPersist(false);
      void opticsDaemon.pushState(snap);
      broadcastState(snap);
    }
  }

  async function updateConfig(rawPatch, { forceAppearance = false } = {}) {
    const patch = rawPatch && typeof rawPatch === 'object' ? { ...rawPatch } : {};
    if (patch.hostColorScheme === 'light' || patch.hostColorScheme === 'dark') {
      hostColorScheme = patch.hostColorScheme;
      delete patch.hostColorScheme;
    }
    if (typeof patch.aiApiKey === 'string') {
      const trimmedKey = patch.aiApiKey.trim();
      if (trimmedKey) {
        await orca.secrets.set(SECRET_AI_API_KEY, trimmedKey).catch((err) => { log(`secrets.set failed: ${err?.message || err}`); });
      } else {
        await orca.secrets.delete(SECRET_AI_API_KEY).catch(() => {});
      }
      delete patch.aiApiKey;
    }

    const merged = { ...config, ...patch };
    if (patch.scenePreset === undefined) {
      const touchedPresetKey = Object.keys(SCENE_PRESETS.ultra.patch).some((k) => Object.hasOwn(patch, k));
      if (touchedPresetKey && config.scenePreset !== 'custom') merged.scenePreset = 'custom';
    }
    config = sanitizePrismConfig(merged);
    computeResolvedAccent();

    await orca.storage.set(PRISM_STORAGE_KEY, config).catch((err) => { log(`storage.set failed: ${err?.message || err}`); });
    await enqueueSharedFilesPersist(true);
    await scheduleAppearanceApply({ force: forceAppearance });
    await updateStatusBar();
    const snap = buildSnapshot();
    void opticsDaemon.pushState(snap);
    broadcastState(snap);
    return snap;
  }

  async function applyPreset(presetName) {
    const preset = SCENE_PRESETS[presetName];
    if (!preset) throw new Error(`Unknown scene preset: ${String(presetName)}`);
    return updateConfig({ ...preset.patch, scenePreset: preset.id }, { forceAppearance: true });
  }

  function scheduleDebouncedRefresh(delayMs = 180) {
    if (disposed) return;
    const dueAt = Date.now() + delayMs;
    if (refreshDebounceTimer && refreshDebounceDueAt <= dueAt) return;
    clearTimeout(refreshDebounceTimer);
    refreshDebounceDueAt = dueAt;
    refreshDebounceTimer = setTimeout(() => {
      refreshDebounceTimer = null;
      refreshDebounceDueAt = 0;
      void refreshTelemetry({ applyAppearance: true, broadcast: true });
    }, delayMs);
  }

  // ---- Register Panel RPC Handlers synchronously ----
  disposables.push(
    orca.panels.handle('prism.getState', async (input) => {
      if (input && (input.hostColorScheme === 'light' || input.hostColorScheme === 'dark')) {
        if (hostColorScheme !== input.hostColorScheme) {
          hostColorScheme = input.hostColorScheme;
          if (config.themeMode === 'auto') void scheduleAppearanceApply({ force: true });
        }
      }
      return Date.now() - lastRefreshAt > 3_000
        ? refreshTelemetry({ applyAppearance: false, broadcast: false })
        : buildSnapshot();
    }),
    orca.panels.handle('prism.updateConfig', (input) => updateConfig(input)),
    orca.panels.handle('prism.applyPreset', (input) => applyPreset(typeof input === 'string' ? input : input?.preset)),
    orca.panels.handle('prism.enableNativeOptics', async (input) => {
      const patchRes = ensureOrcaShortcutsCdpFlag();
      if (config.companionEnabled === false) await updateConfig({ companionEnabled: true });
      const patchedNow = Boolean(patchRes.patched > 0 || patchRes.alreadySet > 0 || getOrcaShortcutsPatchStatus().patched);
      opticsStatus = { ...opticsStatus, ...opticsDaemon.getStatus(), shortcutPatched: patchedNow };
      const snap = buildSnapshot();
      void enqueueSharedFilesPersist(false);
      broadcastState(snap);
      if (input && input.relaunch === true) {
        const rel = scheduleDetachedOrcaRelaunch({ cdpEndpoint: opticsDaemon.getStatus().browserWsUrl });
        return { ok: Boolean(patchRes.ok), patchRes, shortcutPatched: opticsStatus.shortcutPatched, relaunchScheduled: Boolean(rel.ok), manualRestartRequired: !rel.ok, relaunchReason: rel.reason || null };
      }
      return { ok: Boolean(patchRes.ok), patchRes, shortcutPatched: opticsStatus.shortcutPatched, relaunchScheduled: false, manualRestartRequired: !opticsStatus.connected };
    }),
    orca.panels.handle('prism.restoreShortcuts', async () => {
      const res = restoreOrcaShortcutsCdpFlag();
      opticsStatus = { ...opticsStatus, shortcutPatched: false };
      const snap = buildSnapshot();
      void enqueueSharedFilesPersist(false);
      broadcastState(snap);
      return { ok: Boolean(res.ok), res, shortcutPatched: false };
    }),
    orca.panels.handle('prism.diagnoseTranslator', async (input) => {
      const sampleText =
        typeof input?.sampleText === 'string' && input.sampleText.trim()
          ? input.sampleText.trim()
          : 'Inspecting the workspace layout and verifying strict token contrast across panels.';
      const engine = input?.engine || (config.thoughtTranslate === 'off' ? 'machine' : config.thoughtTranslate);
      const res = await translator.translate(sampleText, { engine, bypassCache: true });
      return { ok: res.ok, latencyMs: res.latencyMs, engine: res.engine, translatedSample: res.translated, ...(res.error ? { error: res.error } : {}) };
    }),
    orca.panels.handle('prism.getBondSnapshot', async () => {
      if (lastBondSnapshot.totalXp === 0 && lastBondSnapshot.unlockedCount === 0) {
        const stored = await orca.storage.get(BOND_STORAGE_KEY).catch(() => null);
        if (stored && typeof stored === 'object') {
          bondState = sanitizeBondState(stored);
          lastBondSnapshot = getBondSnapshot(bondState);
        }
      }
      return lastBondSnapshot;
    }),
    orca.panels.handle('prism.resetBond', async () => {
      bondState = createEmptyBondState();
      bondResetAt = Date.now();
      lastBondSnapshot = getBondSnapshot(bondState);
      await orca.storage.set(BOND_STORAGE_KEY, bondState).catch(() => {});
      const snap = buildSnapshot();
      void opticsDaemon.pushState(snap);
      broadcastState(snap);
      return lastBondSnapshot;
    }),
    orca.panels.handle('prism.focusAgent', (input) => focusAgentAction(input)),
    orca.panels.handle('prism.launchAgent', (input) => launchAgentAction(input)),
    orca.panels.handle('prism.createChatSpace', async (input) => {
      const requested = typeof input?.mode === 'string' ? input.mode : 'pure';
      const mode = requested === 'spark' || requested === 'architect' || requested === 'off' ? requested : 'pure';
      const snap = await updateConfig({ promptEnhancerMode: mode });
      if (activeWorkspace?.workspaceId && orca.host.has('workspace.open')) {
        await orca.host.call('workspace.open', { workspaceId: activeWorkspace.workspaceId }).catch(() => {});
      }
      if (orca.host.has('notifications.show')) {
        const label = mode === 'spark' ? 'Spark 灵感空间' : mode === 'pure' ? 'Pure 纯净空间' : mode;
        await orca.host.call('notifications.show', { title: 'Obsidian Prism', body: `Prompt Enhancer switched to ${label}` }).catch(() => {});
      }
      return snap;
    })
  );

  // ---- Register Commands ----
  disposables.push(
    orca.commands.register('prism.openControlCenter', async () => {
      if (orca.host.has('commands.run')) {
        await orca.host.call('commands.run', { action: 'sidebar.right.toggle' }).catch(() => {});
      }
      void opticsDaemon.openDockTab();
      await refreshTelemetry({ applyAppearance: false, broadcast: true });
    }),
    orca.commands.register('prism.cycleScenePreset', async () => {
      const idx = PRESET_ORDER.indexOf(config.scenePreset);
      const nextPreset = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length];
      await applyPreset(nextPreset);
      if (orca.host.has('notifications.show')) {
        const meta = SCENE_PRESETS[nextPreset];
        await orca.host.call('notifications.show', { title: 'Obsidian Prism', body: `Scene Preset: ${meta.labelZh} (${meta.labelEn})` }).catch(() => {});
      }
    }),
    orca.commands.register('prism.syncAgentAccent', async () => {
      await refreshTelemetry({ applyAppearance: false, broadcast: false });
      await scheduleAppearanceApply({ force: true });
      await updateStatusBar();
      const snap = buildSnapshot();
      void opticsDaemon.pushState(snap);
      broadcastState(snap);
      if (orca.host.has('notifications.show')) {
        await orca.host.call('notifications.show', { title: 'Obsidian Prism · Accent Synced', body: `Agent: ${activeAgent || 'default'} → ${resolvedAccent}` }).catch(() => {});
      }
    })
  );

  disposables.push(orca.events.on('agent.status.changed', (ev) => {
    lastAgentStatusEvent = { paneKey: ev?.paneKey || null, terminalId: ev?.terminalId || null, title: ev?.title || null, state: ev?.state || null, outcome: ev?.mainAgent?.outcome || null, receivedAt: Date.now() };
    scheduleDebouncedRefresh(40);
  }));
  for (const eventName of ['workspace.changed', 'workspace.created', 'workspace.removed', 'editor.typography.changed']) {
    disposables.push(orca.events.on(eventName, () => scheduleDebouncedRefresh(180)));
  }

  disposables.push(
    orca.hooks.on('agent.prompt.before', (event, next) => {
      const mode = config.promptEnhancerMode;
      if (mode === 'off' || !event || typeof event.prompt !== 'string') return next();
      const frame = PROMPT_FRAMES[mode];
      if (!frame || event.prompt.includes('[Prism:')) return next();
      return next({ ...event, prompt: `${frame}\n\n${event.prompt}` });
    }),
    orca.hooks.on('agent.launch.before', (event, next) => {
      if (event && typeof event.agent === 'string' && event.agent) {
        activeAgent = event.agent;
        void scheduleAppearanceApply();
      }
      return next();
    })
  );

  async function init() {
    let loaded = null;
    try {
      const [stored, ownedFlag] = await Promise.all([
        orca.storage.get(PRISM_STORAGE_KEY),
        orca.storage.get(APPEARANCE_OWNED_KEY).catch(() => false)
      ]);
      if (stored && typeof stored === 'object') loaded = stored;
      appearanceOwned = Boolean(ownedFlag);
    } catch (err) {
      log(`storage.get fallback: ${err?.message || err}`);
    }
    const savedBond = await orca.storage.get(BOND_STORAGE_KEY).catch(() => null);
    if (savedBond && typeof savedBond === 'object') {
      bondState = sanitizeBondState(savedBond);
      lastBondSnapshot = getBondSnapshot(bondState);
    }
    if (!loaded) {
      try { loaded = JSON.parse(await readFile(getPrismSharedConfigPath(), 'utf8')); } catch {}
    }
    config = sanitizePrismConfig(loaded);
    computeResolvedAccent();
    opticsStatus = { ...opticsStatus, shortcutPatched: getOrcaShortcutsPatchStatus().patched };
    await enqueueSharedFilesPersist(true);
    if (config.companionEnabled !== false) void opticsDaemon.start();

    await refreshTelemetry({ applyAppearance: true, broadcast: true });
    if (disposed) return;

    telemetryTimer = setInterval(() => { void refreshTelemetry({ applyAppearance: true, broadcast: true }); }, TELEMETRY_INTERVAL_MS);
    tuiTailTimer = setInterval(() => { void pollTuiThoughts(); }, TUI_TAIL_INTERVAL_MS);
  }

  async function dispose() {
    if (disposed) return;
    disposed = true;
    clearInterval(telemetryTimer);
    clearInterval(tuiTailTimer);
    clearTimeout(refreshDebounceTimer);
    telemetryTimer = tuiTailTimer = refreshDebounceTimer = null;
    refreshDebounceDueAt = 0;
    while (disposables.length > 0) {
      try { disposables.pop()?.dispose?.(); } catch {}
    }
    await opticsDaemon.stop({ teardown: true }).catch(() => {});
  }

  return { init, dispose };
}

export default async function activate(orca) {
  if (activeRuntime) {
    await activeRuntime.dispose();
    activeRuntime = null;
  }
  const runtime = createPrismRuntime(orca);
  activeRuntime = runtime;
  await runtime.init();
}

export async function deactivate() {
  if (activeRuntime) {
    const rt = activeRuntime;
    activeRuntime = null;
    await rt.dispose();
  }
}
