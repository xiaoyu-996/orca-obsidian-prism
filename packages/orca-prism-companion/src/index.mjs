// Zero-Port CDP Optical Companion & Embeddable In-Process Optics Daemon for Orca.
// Composes all 6 300Hz optics channels + 4 Shadow DOM widgets over DevToolsActivePort + Runtime.addBinding IPC.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script, createContext } from 'node:vm';
import { DEFAULT_PRISM_CONFIG, PRISM_VERSION } from '../../prism-shared/index.mjs';
import { buildRuntimeContractsPayload } from './contracts.mjs';
import { serializeOpticsFactories } from './optics/index.mjs';
import { buildBrowserRuntimeShell } from './optics/runtime-shell.mjs';
import { buildWidgetsBrowserCode } from './widgets/index.mjs';
import {
  CDP_OPT_IN_SWITCH, PATCHED_SHORTCUTS_FILE, appendCdpFlagToArgs, discoverOrcaBinary, ensureOrcaShortcutsCdpFlag,
  getOrcaShortcutsPatchStatus, hasRemoteDebuggingPortSwitch, isOrcaExecutableTarget, isOrcaProcessRunningSync,
  parseWindowsLnkBuffer, patchLinuxDesktopContent, restoreOrcaShortcutsCdpFlag, runOrcaRelaunchWorker,
  sanitizeOrcaLaunchEnv, scheduleDetachedOrcaRelaunch, stripCdpFlagFromArgs, stripLinuxDesktopContent, updateWindowsLnkArguments
} from './orca-shortcuts.mjs';
import {
  OrcaCdpSession, attachPrismToTarget, createPrismStateSync, discoverOrcaCdpEndpoint, getDevToolsActivePortCandidates,
  isAllowedCdpMethod, isEligibleOrcaTarget, isOrcaWorkbenchTarget, listOrcaWorkbenchTargets, normalizeCompanionState,
  openDockInSession, parseDevToolsActivePortContent, pushStateToSession, readSharedPrismState, redactHomePath, teardownSession
} from './orca-cdp.mjs';

export {
  CDP_OPT_IN_SWITCH, PATCHED_SHORTCUTS_FILE, OrcaCdpSession, appendCdpFlagToArgs, attachPrismToTarget, createPrismStateSync,
  discoverOrcaBinary, discoverOrcaCdpEndpoint, ensureOrcaShortcutsCdpFlag, getDevToolsActivePortCandidates,
  getOrcaShortcutsPatchStatus, hasRemoteDebuggingPortSwitch, isAllowedCdpMethod, isEligibleOrcaTarget, isOrcaExecutableTarget,
  isOrcaProcessRunningSync, isOrcaWorkbenchTarget, listOrcaWorkbenchTargets, normalizeCompanionState, openDockInSession,
  parseDevToolsActivePortContent, parseWindowsLnkBuffer, patchLinuxDesktopContent, pushStateToSession, readSharedPrismState,
  redactHomePath, restoreOrcaShortcutsCdpFlag, runOrcaRelaunchWorker, sanitizeOrcaLaunchEnv, scheduleDetachedOrcaRelaunch,
  stripCdpFlagFromArgs, stripLinuxDesktopContent, teardownSession, updateWindowsLnkArguments
};

const COMPANION_MODULE_FILE = fileURLToPath(import.meta.url);
const COMPANION_REPO_ROOT = resolvePath(dirname(COMPANION_MODULE_FILE), '..', '..', '..');
const FORBIDDEN_PSEUDO_RE = new RegExp(':' + 'has\\(', 'i');

function resolveWidgetsSource(normalizedState, includeWidgets = true) {
  if (!includeWidgets || typeof buildWidgetsBrowserCode !== 'function') return '';
  try { return buildWidgetsBrowserCode({ state: normalizedState }); } catch { return ''; }
}

export function buildTeardownExpression() {
  return 'typeof window.__orcaPrismTeardown === "function" ? window.__orcaPrismTeardown() : { ok: true, alreadyClean: true }';
}

export function compilePrismRuntimeBundle(state = null, options = {}) {
  const input = state && typeof state === 'object' ? state : { config: DEFAULT_PRISM_CONFIG };
  const normalizedState = normalizeCompanionState(input.updatedAt !== undefined ? input : { ...input, updatedAt: 0 });
  const contracts = buildRuntimeContractsPayload();
  const opticsSource = serializeOpticsFactories();
  const widgetsSource = resolveWidgetsSource(normalizedState, options.includeWidgets !== false);
  const bundleHash = createHash('sha256').update(opticsSource).update('\0').update(widgetsSource).digest('hex').slice(0, 10);
  return buildBrowserRuntimeShell({
    bundleVersion: `${PRISM_VERSION}-companion-${bundleHash}`,
    normalizedState,
    contracts,
    opticsSource,
    widgetsSource
  });
}

export const buildCompanionInjectionPayload = compilePrismRuntimeBundle;

export function validateBundleDeterminism(state = null) {
  const fixed = state && typeof state === 'object' ? { ...state, updatedAt: 0 } : { config: DEFAULT_PRISM_CONFIG, updatedAt: 0 };
  const first = compilePrismRuntimeBundle(fixed);
  const second = compilePrismRuntimeBundle(fixed);
  const deterministic = first === second && first.length > 0;
  return { ok: deterministic, deterministic, bytes: Buffer.byteLength(first, 'utf8'), sha256: createHash('sha256').update(first).digest('hex') };
}

function createMinimalSandbox() {
  const styles = new Map(), rootAttrs = new Map(), rootProps = new Map(), listeners = new Map();
  const makeEl = (tag) => {
    const attrs = new Map(), styleProps = new Map();
    let shadowRoot = null;
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(), nodeType: 1, id: '', className: '', textContent: '',
      isConnected: true, hidden: false, parentNode: null, children: [], childNodes: [],
      get shadowRoot() { return shadowRoot; },
      attachShadow() { shadowRoot = makeEl('shadow-root'); return shadowRoot; },
      style: {
        cssText: '', display: '',
        setProperty(k, v) { styleProps.set(k, String(v)); },
        getPropertyValue(k) { return styleProps.get(k) || ''; },
        getPropertyPriority() { return ''; },
        removeProperty(k) { styleProps.delete(k); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(child) { child.parentNode = el; el.children.push(child); el.childNodes.push(child); if (child.id) styles.set(child.id, child); return child; },
      removeChild(child) { const idx = el.children.indexOf(child); if (idx >= 0) el.children.splice(idx, 1); child.parentNode = null; return child; },
      insertBefore(child) { child.parentNode = el; el.children.unshift(child); el.childNodes.unshift(child); return child; },
      remove() { if (el.parentNode?.removeChild) el.parentNode.removeChild(el); el.isConnected = false; if (el.id) styles.delete(el.id); },
      addEventListener() {}, removeEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; },
      closest() { return null; }, matches() { return false; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800, right: 1200, bottom: 800 }; },
      getContext() { return null; }
    };
    return el;
  };
  const documentElement = {
    nodeType: 1, classList: { contains: (c) => c === 'dark' },
    setAttribute: (k, v) => rootAttrs.set(k, String(v)),
    getAttribute: (k) => (rootAttrs.has(k) ? rootAttrs.get(k) : null),
    hasAttribute: (k) => rootAttrs.has(k),
    removeAttribute: (k) => rootAttrs.delete(k),
    style: {
      setProperty: (k, v) => rootProps.set(k, String(v)),
      getPropertyValue: (k) => rootProps.get(k) || '',
      getPropertyPriority: () => '',
      removeProperty: (k) => rootProps.delete(k)
    },
    appendChild: (c) => { if (c.id) styles.set(c.id, c); return c; }
  };
  const doc = {
    hidden: false, visibilityState: 'visible', documentElement, head: makeEl('head'), body: makeEl('body'),
    activeElement: null, hasFocus: () => true, createElement: makeEl,
    createTextNode: (t) => ({ nodeType: 3, textContent: String(t), parentNode: null }),
    getElementById: (id) => styles.get(id) || null, querySelector: () => null, querySelectorAll: () => [],
    addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
    removeEventListener(t, fn) { listeners.get(t)?.delete(fn); }
  };
  const win = {
    document: doc, devicePixelRatio: 1, innerWidth: 1440, innerHeight: 900,
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    performance: { now: () => Date.now() },
    setTimeout: () => 1, clearTimeout: () => {}, requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    addEventListener() {}, removeEventListener() {},
    getComputedStyle: () => ({ borderTopLeftRadius: '12px', fontSize: '14px', paddingLeft: '8px', paddingTop: '6px' }),
    matchMedia: () => ({ matches: false }),
    CSS: { supports: () => true, highlights: new Map() },
    Highlight: class MockHighlight extends Set {}
  };
  win.window = win;
  win.globalThis = win;
  return { win, rootAttrs, styles };
}

export async function runDryCheck(opts = {}) {
  const presets = ['ultra', 'focus', 'eco'];
  const checks = [];
  const determinism = validateBundleDeterminism();
  let allOk = determinism.ok;

  for (const preset of presets) {
    const payload = compilePrismRuntimeBundle({
      config: { ...DEFAULT_PRISM_CONFIG, scenePreset: preset },
      activeAgent: preset === 'focus' ? 'claude' : 'codex',
      updatedAt: 0
    });
    const hasForbiddenPseudo = FORBIDDEN_PSEUDO_RE.test(payload);
    let syntaxError = null, runtimeError = null, teardownResult = null, statusSnapshot = null;
    try { new Script(payload, { filename: `orca-prism-companion-${preset}.js` }); }
    catch (err) { syntaxError = String(err?.message || err); }

    if (!syntaxError) {
      try {
        const { win, rootAttrs, styles } = createMinimalSandbox();
        new Script(payload).runInContext(createContext(win));
        statusSnapshot = typeof win.__orcaPrismStatus === 'function' ? win.__orcaPrismStatus() : null;
        if (preset === 'eco' && statusSnapshot && !statusSnapshot.hibernated) runtimeError = 'eco preset failed to report hibernated=true';
        teardownResult = typeof win.__orcaPrismTeardown === 'function' ? win.__orcaPrismTeardown() : null;
        if (!teardownResult?.ok) runtimeError = 'teardown did not return ok=true';
        else if (rootAttrs.has('data-orca-prism-active') || styles.size > 0) runtimeError = 'teardown left managed styles or root attributes behind';
      } catch (err) { runtimeError = String(err?.message || err); }
    }

    const ok = !hasForbiddenPseudo && !syntaxError && !runtimeError;
    if (!ok) allOk = false;
    checks.push({
      preset, bytes: Buffer.byteLength(payload, 'utf8'), forbiddenPseudoCount: hasForbiddenPseudo ? 1 : 0,
      syntaxOk: !syntaxError, syntaxError, runtimeOk: !runtimeError, runtimeError,
      hibernated: statusSnapshot?.hibernated ?? null, teardownMs: teardownResult?.durationMs ?? null,
      widgetsIncluded: typeof buildWidgetsBrowserCode === 'function', ok
    });
  }

  let contractsReport = null;
  const checkerPath = join(COMPANION_REPO_ROOT, 'scripts', 'check-orca-contracts.mjs');
  if (existsSync(checkerPath)) {
    try {
      const mod = await import(`file://${checkerPath.replace(/\\/g, '/')}`);
      if (typeof mod.runOrcaContractCheck === 'function') {
        contractsReport = mod.runOrcaContractCheck();
        if (!contractsReport.ok) allOk = false;
      }
    } catch (err) { contractsReport = { ok: false, error: String(err?.message || err) }; allOk = false; }
  }

  const shortcutStatus = getOrcaShortcutsPatchStatus(opts);
  const cdpDiscovery = await discoverOrcaCdpEndpoint(opts);
  return {
    ok: allOk,
    version: PRISM_VERSION,
    widgetsLoaded: typeof buildWidgetsBrowserCode === 'function',
    determinism,
    discoveredBinary: redactHomePath(discoverOrcaBinary(opts) || ''),
    shortcutStatus: {
      patched: shortcutStatus.patched, matchedCount: shortcutStatus.matchedCount,
      patchedCount: shortcutStatus.patchedCount, files: shortcutStatus.files.map(redactHomePath)
    },
    cdpDiscovery: {
      found: cdpDiscovery.found, port: cdpDiscovery.port, source: cdpDiscovery.source || null,
      diagCode: cdpDiscovery.diagCode, stalePortFile: Boolean(cdpDiscovery.stalePortFile), eligibleTargets: cdpDiscovery.targets.length
    },
    checks,
    contracts: contractsReport ? { ok: contractsReport.ok, skipped: contractsReport.skipped, summary: contractsReport.summary } : null
  };
}

export const runCompanionSelfCheck = runDryCheck;

export function createOrcaOpticsDaemon(options = {}) {
  const pollIntervalMs = Math.max(400, Number(options.pollIntervalMs) || 2500);
  const logFn = typeof options.log === 'function' ? options.log : () => {};
  const discoverOptions = options.discoverOptions || {};
  const includeWidgets = options.includeWidgets !== false;

  const attachedMap = new Map();
  const attachingSet = new Set();
  let running = false, reconciling = false, pollTimer = null, ownedStateSync = null, lastError = null, lastStatusKey = '';
  let cachedState = normalizeCompanionState(typeof options.getState === 'function' ? options.getState() : null);
  let lastConfigKey = JSON.stringify(cachedState.config);
  let shortcutPatched = getOrcaShortcutsPatchStatus(discoverOptions).patched;
  let diagCode = cachedState.config?.companionEnabled === false ? 'disabled-by-config' : 'awaiting-cdp';
  let latestBrowserWsUrl = null;

  function getStatus() {
    const connected = attachedMap.size > 0;
    return {
      connected,
      attachedTargets: attachedMap.size,
      diagCode: connected ? 'ok' : diagCode,
      shortcutPatched,
      browserWsUrl: latestBrowserWsUrl,
      lastError
    };
  }

  function emitStatusIfChanged() {
    const st = getStatus();
    const key = `${st.connected}|${st.attachedTargets}|${st.diagCode}|${st.shortcutPatched}|${st.browserWsUrl || ''}`;
    if (key === lastStatusKey) return;
    lastStatusKey = key;
    if (typeof options.onStatusChange === 'function') { try { options.onStatusChange(st); } catch {} }
  }

  async function teardownAllAttached() {
    const entries = [...attachedMap.values()];
    attachedMap.clear();
    if (entries.length > 0) await Promise.allSettled(entries.map((e) => teardownSession(e.session, e.scriptId)));
  }

  const bindingHandlers = {
    onSettingPatch: options.onSettingPatch,
    onThoughtTranslate: options.onThoughtTranslate,
    onAction: options.onAction,
    onTopFrameNavigated(session) {
      if (!running || session.closed || cachedState.config?.companionEnabled === false) return;
      void pushStateToSession(session, cachedState)
        .then((ok) => (!ok && !session.closed ? session.evaluate(compilePrismRuntimeBundle(cachedState, { includeWidgets }), { returnByValue: true }) : null))
        .catch(() => {});
    }
  };

  async function reconcile() {
    if (!running || reconciling) return;
    reconciling = true;
    try {
      if (typeof options.getState === 'function') {
        cachedState = normalizeCompanionState(options.getState());
        lastConfigKey = JSON.stringify(cachedState.config);
      }
      shortcutPatched = getOrcaShortcutsPatchStatus(discoverOptions).patched;
      for (const [id, entry] of [...attachedMap.entries()]) if (entry.session.closed) attachedMap.delete(id);

      if (cachedState.config?.companionEnabled === false) {
        await teardownAllAttached();
        latestBrowserWsUrl = null;
        diagCode = 'disabled-by-config';
        emitStatusIfChanged();
        return;
      }

      const discovery = await discoverOrcaCdpEndpoint(discoverOptions);
      if (!discovery.found) {
        for (const entry of attachedMap.values()) entry.session.close();
        attachedMap.clear();
        latestBrowserWsUrl = null;
        diagCode = discovery.diagCode || 'awaiting-cdp';
        emitStatusIfChanged();
        return;
      }
      latestBrowserWsUrl = discovery.browserWsUrl || null;

      const targets = Array.isArray(discovery.targets) ? discovery.targets : [];
      const liveIds = new Set(targets.map((t) => t.id));
      for (const [id, entry] of [...attachedMap.entries()]) {
        if (!liveIds.has(id) || entry.session.closed) { entry.session.close(); attachedMap.delete(id); }
      }
      if (targets.length === 0) { diagCode = 'awaiting-target'; emitStatusIfChanged(); return; }

      const bundle = compilePrismRuntimeBundle(cachedState, { includeWidgets });
      for (const target of targets) {
        if (!running || attachedMap.has(target.id) || attachingSet.has(target.id)) continue;
        attachingSet.add(target.id);
        try {
          const attached = await attachPrismToTarget(target, bundle, bindingHandlers);
          attached.session.onClose = () => {
            attachedMap.delete(target.id);
            if (attachedMap.size === 0 && running) diagCode = cachedState.config?.companionEnabled === false ? 'disabled-by-config' : 'awaiting-cdp';
            emitStatusIfChanged();
          };
          attachedMap.set(target.id, attached);
          lastError = null;
          logFn(`attached target=${target.id} title=${JSON.stringify(target.title || 'Orca')} port=${discovery.port}`);
        } catch (err) {
          lastError = String(err?.message || err);
        } finally {
          attachingSet.delete(target.id);
        }
      }
      diagCode = attachedMap.size > 0 ? 'ok' : 'attach-failed';
      emitStatusIfChanged();
    } catch (err) {
      lastError = String(err?.message || err);
      emitStatusIfChanged();
    } finally {
      reconciling = false;
    }
  }

  async function pushState(nextSnapshot) {
    cachedState = normalizeCompanionState(nextSnapshot);
    const nextConfigKey = JSON.stringify(cachedState.config);
    const configChanged = nextConfigKey !== lastConfigKey;
    lastConfigKey = nextConfigKey;

    if (cachedState.config?.companionEnabled === false) {
      await teardownAllAttached();
      diagCode = 'disabled-by-config';
      emitStatusIfChanged();
      return { pushed: 0, disabled: true };
    }
    if (attachedMap.size === 0) {
      if (running) void reconcile();
      return { pushed: 0 };
    }

    const freshBundle = configChanged ? compilePrismRuntimeBundle(cachedState, { includeWidgets }) : null;
    let pushed = 0;
    await Promise.all([...attachedMap.entries()].map(async ([targetId, entry]) => {
      if (entry.session.closed) { attachedMap.delete(targetId); return; }
      try {
        if (freshBundle) {
          if (entry.scriptId) await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.scriptId }, 1500).catch(() => {});
          const addRes = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', { source: freshBundle });
          entry.scriptId = addRes?.identifier || null;
          entry.session.scriptId = entry.scriptId;
        }
        const ok = await pushStateToSession(entry.session, cachedState);
        if (!ok) await entry.session.evaluate(freshBundle || compilePrismRuntimeBundle(cachedState, { includeWidgets }), { returnByValue: true });
        pushed += 1;
      } catch (err) {
        lastError = String(err?.message || err);
        entry.session.close();
        attachedMap.delete(targetId);
      }
    }));
    emitStatusIfChanged();
    return { pushed };
  }

  async function openDockTab() {
    let count = 0;
    await Promise.all([...attachedMap.values()].map(async (entry) => {
      if (!entry.session.closed && (await openDockInSession(entry.session).catch(() => false))) count += 1;
    }));
    return { ok: count > 0, targets: count };
  }

  function start() {
    if (running) return Promise.resolve(getStatus());
    running = true;
    if (typeof options.getState !== 'function') {
      ownedStateSync = createPrismStateSync({ onChange: (nextState) => { void pushState(nextState); } });
      cachedState = ownedStateSync.start().state;
      lastConfigKey = JSON.stringify(cachedState.config);
    }
    pollTimer = setInterval(() => { void reconcile(); }, pollIntervalMs);
    pollTimer.unref?.();
    return reconcile().then(() => getStatus());
  }

  async function stop({ teardown = true } = {}) {
    running = false;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (ownedStateSync) { ownedStateSync.stop(); ownedStateSync = null; }
    if (teardown) await teardownAllAttached();
    else { for (const entry of attachedMap.values()) entry.session.close(); attachedMap.clear(); }
    latestBrowserWsUrl = null;
    diagCode = 'stopped';
    emitStatusIfChanged();
    return getStatus();
  }

  return { start, pushState, openDockTab, getStatus, stop };
}

function parseCliArgs(argv) {
  const opts = { mode: 'watch', json: false, help: false, relaunchPayload: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') opts.mode = 'check';
    else if (arg === '--once') opts.mode = 'once';
    else if (arg === '--watch' || arg === '--daemon') opts.mode = 'watch';
    else if (arg === '--teardown' || arg === '--remove') opts.mode = 'teardown';
    else if (arg === '--patch-shortcuts') opts.mode = 'patch-shortcuts';
    else if (arg === '--restore-shortcuts') opts.mode = 'restore-shortcuts';
    else if (arg === '--relaunch-worker') {
      opts.mode = 'relaunch-worker';
      try { opts.relaunchPayload = JSON.parse(argv[i + 1] || '{}'); i += 1; } catch { opts.relaunchPayload = {}; }
    } else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
  }
  return opts;
}

export async function runCli(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);
  if (opts.help) {
    process.stdout.write('Obsidian Prism Zero-Port Optics Companion for Orca\nUsage: orca-prism-companion [--watch | --once | --check | --teardown | --patch-shortcuts | --restore-shortcuts] [--json]\n');
    return 0;
  }
  if (opts.mode === 'relaunch-worker') { await runOrcaRelaunchWorker(opts.relaunchPayload || {}); return 0; }
  if (opts.mode === 'patch-shortcuts') {
    const res = ensureOrcaShortcutsCdpFlag();
    process.stdout.write(`${JSON.stringify({ ...res, patchedFiles: res.patchedFiles.map(redactHomePath), recordPath: redactHomePath(res.recordPath) }, null, 2)}\n`);
    return 0;
  }
  if (opts.mode === 'restore-shortcuts') {
    process.stdout.write(`${JSON.stringify(restoreOrcaShortcutsCdpFlag(), null, 2)}\n`);
    return 0;
  }
  if (opts.mode === 'check') {
    const report = await runDryCheck();
    if (opts.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    else {
      process.stdout.write(`[orca-prism-companion] --check status=${report.ok ? 'PASS' : 'FAIL'} version=${report.version} cdp=${report.cdpDiscovery.diagCode} shortcutsPatched=${report.shortcutStatus.patched}\n`);
      for (const c of report.checks) {
        process.stdout.write(`  preset=${c.preset} bytes=${c.bytes} syntax=${c.syntaxOk ? 'OK' : 'FAIL'} runtime=${c.runtimeOk ? 'OK' : 'FAIL'} hibernated=${c.hibernated} teardownMs=${c.teardownMs}\n`);
      }
    }
    return report.ok ? 0 : 1;
  }
  if (opts.mode === 'once') {
    const discovery = await discoverOrcaCdpEndpoint();
    if (!discovery.found) throw new Error(`No active Orca CDP endpoint (${discovery.diagCode}). Run --patch-shortcuts and relaunch Orca.`);
    const { state, source } = readSharedPrismState();
    const bundle = compilePrismRuntimeBundle(state);
    const results = [];
    for (const target of discovery.targets) {
      const attached = await attachPrismToTarget(target, bundle);
      attached.session.close();
      results.push({ id: attached.targetId, title: attached.title, result: attached.result });
    }
    process.stdout.write(`${JSON.stringify({ ok: true, mode: 'once', cdpPort: discovery.port, stateSource: source, injectedTargets: results.length, targets: results }, null, 2)}\n`);
    return 0;
  }
  if (opts.mode === 'teardown') {
    const discovery = await discoverOrcaCdpEndpoint();
    if (!discovery.found) {
      process.stdout.write(`${JSON.stringify({ ok: true, mode: 'teardown', restoredTargets: 0, diagCode: discovery.diagCode }, null, 2)}\n`);
      return 0;
    }
    const results = [];
    for (const target of discovery.targets) {
      const session = await OrcaCdpSession.connect(target.webSocketDebuggerUrl);
      const res = await teardownSession(session);
      results.push({ id: target.id, title: target.title, result: res.result });
    }
    process.stdout.write(`${JSON.stringify({ ok: true, mode: 'teardown', cdpPort: discovery.port, restoredTargets: results.length, targets: results }, null, 2)}\n`);
    return 0;
  }

  const daemon = createOrcaOpticsDaemon({ log: (msg) => process.stdout.write(`[orca-prism-companion] ${msg}\n`) });
  await daemon.start();
  const shutdown = () => { void daemon.stop({ teardown: false }).finally(() => process.exit(0)); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.stdout.write('[orca-prism-companion] zero-port watcher active (Ctrl+C to exit)...\n');
  return 0;
}

if (process.argv[1] && String(process.argv[1]).endsWith('index.mjs') && resolvePath(process.argv[1]) === COMPANION_MODULE_FILE) {
  const isWatch = !process.argv.some((a) => ['--check', '--once', '--teardown', '--remove', '--patch-shortcuts', '--restore-shortcuts', '--relaunch-worker', '--help', '-h'].includes(a));
  runCli().then(
    (code) => { if (typeof code === 'number' && !isWatch) process.exit(code); },
    (err) => { process.stderr.write(`[orca-prism-companion] error: ${err?.message || err}\n`); process.exit(1); }
  );
}
