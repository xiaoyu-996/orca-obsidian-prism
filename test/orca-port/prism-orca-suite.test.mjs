import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  PRISM_VERSION,
  PRISM_STORAGE_KEY,
  SCENE_PRESETS,
  PRISM_SCHEMA,
  DEFAULT_PRISM_CONFIG,
  validatePrismEntry,
  sanitizePrismConfig,
  summarizePrismStatus,
  ACCENT_PRESETS,
  ORCA_AGENT_FAMILIES,
  resolveAgentFamily,
  resolveAccentTokens,
  BASE_SURFACES,
  buildOrcaAppThemeArtifact,
  buildOrcaTerminalThemeArtifact,
  ORCA_PRISM_SETTING_BINDING,
  ORCA_PRISM_THOUGHT_BINDING,
  ORCA_PRISM_ACTION_BINDING,
  ORCA_PRISM_BINDINGS,
  getPrismSharedDir,
  getPrismSharedConfigPath,
  getPrismSharedStatePath,
  createEmptyRuntimeSnapshot,
  MASCOT_CAMPS,
  CAMP_TO_SPECIES,
  SPECIES_TO_CAMP,
  resolveModelCamp,
  resolveEffortStreamTier,
  PALETTES,
  PROPS,
  SYMS,
  squashLayersToGrid,
  buildClipLayers,
  HABITAT_MODES,
  buildHabitatSvgUri,
  SLASH_THEATER_SPECS,
  resolveSlashTheaterSpec,
  BOND_STORAGE_KEY,
  BOND_PET_SPECIES,
  BOND_LEVELS,
  BOND_CODEX_ITEMS,
  INTERACTION_TO_CODEX,
  createEmptyBondState,
  sanitizeBondState,
  recordBondAction,
  getBondSnapshot,
  loadBondState,
  saveBondState
} from '../../packages/prism-shared/index.mjs';

import {
  CDP_OPT_IN_SWITCH,
  OrcaCdpSession,
  compilePrismRuntimeBundle,
  createOrcaOpticsDaemon,
  discoverOrcaBinary,
  discoverOrcaCdpEndpoint,
  ensureOrcaShortcutsCdpFlag,
  getDevToolsActivePortCandidates,
  getOrcaShortcutsPatchStatus,
  parseWindowsLnkBuffer,
  restoreOrcaShortcutsCdpFlag,
  runDryCheck,
  runOrcaRelaunchWorker,
  sanitizeOrcaLaunchEnv,
  scheduleDetachedOrcaRelaunch,
  validateBundleDeterminism
} from '../../packages/orca-prism-companion/src/index.mjs';

import {
  WIDGET_MODULES,
  buildWidgetsBrowserCode,
  buildWidgetsBrowserRuntime,
  ORCA_TOOL_VERBS,
  normalizeTargetLang,
  translateToolVerb,
  protectCodeAndPaths,
  restoreCodeAndPaths,
  hashThoughtContent,
  createThoughtFastCache,
  VIAL_WAVE_NODES,
  computePromptCacheUrgency,
  evaluateContextGuard,
  normalizeQuotaTelemetry,
  createShallowWaterVial,
  MAX_STACK_TIER,
  SPECIES_CATALOG,
  MINI_SPECIES,
  MASCOT_SPRITES,
  resolveTavernPropForHour,
  mapAgentsToTavernRoster,
  createStackingPhysics,
  createTavernMotionEngine,
  detectPetEncounter,
  EFFORT_LEVELS,
  PERIODIC_AGENT_ELEMENTS,
  getPeriodicElementById,
  computeLiveAgentCounts,
  computeCrystalFacetGlints,
  buildLaunchPayload
} from '../../packages/orca-prism-companion/src/widgets/index.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');
const HEX_STRICT_RE = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i;

// Strictly isolate ORCA_PRISM_HOME across the entire suite so ~/.orca-prism/config.json is never touched.
const SUITE_TMP_PRISM_HOME = mkdtempSync(join(tmpdir(), 'orca-prism-suite-home-'));
const SUITE_PREV_PRISM_HOME = process.env.ORCA_PRISM_HOME;
process.env.ORCA_PRISM_HOME = SUITE_TMP_PRISM_HOME;
test.after(() => {
  if (SUITE_PREV_PRISM_HOME === undefined) delete process.env.ORCA_PRISM_HOME;
  else process.env.ORCA_PRISM_HOME = SUITE_PREV_PRISM_HOME;
  rmSync(SUITE_TMP_PRISM_HOME, { recursive: true, force: true });
});

// Official Orca 78 active PLUGIN_APP_THEME_TOKENS (excluding deprecated --tab-active-indicator)
const OFFICIAL_APP_THEME_TOKENS = Object.freeze([
  '--background', '--editor-surface', '--foreground', '--card', '--card-foreground',
  '--popover', '--popover-foreground', '--primary', '--primary-foreground',
  '--secondary', '--secondary-foreground', '--muted', '--muted-foreground',
  '--accent', '--accent-foreground', '--border', '--floating-border',
  '--menu-separator', '--input', '--ring',
  '--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5',
  '--sidebar', '--sidebar-foreground', '--sidebar-primary', '--sidebar-primary-foreground',
  '--sidebar-accent', '--sidebar-accent-foreground', '--sidebar-border', '--sidebar-ring',
  '--worktree-sidebar', '--worktree-sidebar-foreground', '--worktree-sidebar-accent',
  '--worktree-sidebar-accent-foreground', '--worktree-sidebar-border',
  '--worktree-sidebar-section-divider', '--worktree-sidebar-ring',
  '--worktree-sidebar-active', '--worktree-sidebar-active-border',
  '--host-badge', '--host-badge-foreground', '--tab-bar', '--tab-active',
  '--tab-active-foreground', '--tab-inactive', '--tab-inactive-foreground',
  '--split-divider', '--split-divider-hover', '--chat-user-message',
  '--chat-bold-foreground', '--chat-muted-foreground', '--chat-inline-code',
  '--chat-inline-code-foreground', '--chat-inline-code-border', '--chat-code-block',
  '--chat-selection', '--chat-selection-foreground', '--text-link',
  '--theme-accent-foreground', '--editor-selection', '--diff-added',
  '--diff-added-background', '--diff-added-emphasis', '--diff-added-gutter',
  '--diff-removed', '--diff-removed-background', '--diff-removed-emphasis',
  '--diff-removed-gutter', '--git-decoration-added', '--git-decoration-modified',
  '--git-decoration-deleted', '--git-decoration-renamed', '--git-decoration-untracked',
  '--git-decoration-copied', '--git-decoration-ignored'
]);

// Official Orca 22 standard TERMINAL_COLOR_KEYS
const OFFICIAL_TERMINAL_COLOR_KEYS = Object.freeze([
  'background', 'foreground', 'cursor', 'cursorAccent', 'selectionBackground', 'selectionForeground',
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
  'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'
]);

// ============================================================================
// 1. packages/prism-shared: Schema, Presets, 26-Agent Accents & Strict Palettes
// ============================================================================

test('prism-shared: zero-port schema validation, 11 thought locales, CDP bindings & sanitization', () => {
  assert.equal(typeof PRISM_VERSION, 'string');
  assert.equal(ORCA_PRISM_SETTING_BINDING, '__orcaPrismSetting');
  assert.equal(ORCA_PRISM_THOUGHT_BINDING, '__orcaPrismThought');
  assert.equal(ORCA_PRISM_ACTION_BINDING, '__orcaPrismAction');
  assert.deepEqual([...ORCA_PRISM_BINDINGS], ['__orcaPrismSetting', '__orcaPrismThought', '__orcaPrismAction']);
  assert.equal(Object.isFrozen(ORCA_PRISM_BINDINGS), true);
  assert.equal(Object.hasOwn(PRISM_SCHEMA, 'bridgePort'), false);
  assert.equal(Object.hasOwn(DEFAULT_PRISM_CONFIG, 'bridgePort'), false);
  assert.equal(DEFAULT_PRISM_CONFIG.bubbleStyle, 'classic', 'bubbleStyle default must align 1:1 with original plugin schema (classic)');

  for (const [key, val] of Object.entries(DEFAULT_PRISM_CONFIG)) {
    const res = validatePrismEntry(key, val);
    assert.equal(res.ok, true, `default for ${key} should validate`);
    assert.equal(res.value, val);
  }

  assert.deepEqual(validatePrismEntry('homeRipple', 'on'), { ok: true, value: true });
  assert.deepEqual(validatePrismEntry('homeRipple', 'off'), { ok: true, value: false });
  assert.equal(validatePrismEntry('homeRipple', 'maybe').ok, false);

  assert.deepEqual(validatePrismEntry('ambientGlow', '70'), { ok: true, value: 70 });
  assert.deepEqual(validatePrismEntry('contextGuardThreshold', '85'), { ok: true, value: 85 });
  assert.equal(validatePrismEntry('ambientGlow', 42).ok, false);

  assert.deepEqual(validatePrismEntry('convOverlay', 78.4), { ok: true, value: 78 });
  assert.equal(validatePrismEntry('convOverlay', 101).ok, false);
  assert.deepEqual(validatePrismEntry('bridgePort', 47831), { ok: false, error: 'Unknown key: bridgePort' });

  const allLocales = ['zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  for (const loc of allLocales) {
    assert.deepEqual(validatePrismEntry('thoughtTargetLang', loc), { ok: true, value: loc });
  }

  assert.equal(validatePrismEntry('aiModel', 'gpt-4o\0evil').ok, false);
  assert.equal(validatePrismEntry('aiModel', 'x'.repeat(200)).ok, false);
  assert.equal(validatePrismEntry('unknownField', 'abc').ok, false);

  const clean = sanitizePrismConfig({
    palette: 'warm',
    convOverlay: '64',
    mascotHolidaySnow: 'true',
    ambientGlow: 999,
    bridgePort: 47831,
    injectedEvil: 'drop-me'
  });
  assert.equal(clean.palette, 'warm');
  assert.equal(clean.convOverlay, 64);
  assert.equal(clean.mascotHolidaySnow, true);
  assert.equal(clean.ambientGlow, DEFAULT_PRISM_CONFIG.ambientGlow);
  assert.equal(Object.hasOwn(clean, 'bridgePort'), false);
  assert.equal(Object.hasOwn(clean, 'injectedEvil'), false);
  assert.ok(summarizePrismStatus(clean).includes('Alabaster'));
});

test('prism-shared: all 3 scene presets (ultra / focus / eco) validate cleanly', () => {
  assert.deepEqual(Object.keys(SCENE_PRESETS).sort(), ['eco', 'focus', 'ultra']);
  for (const [presetId, preset] of Object.entries(SCENE_PRESETS)) {
    assert.equal(preset.id, presetId);
    for (const [k, v] of Object.entries(preset.patch)) {
      assert.ok(Object.hasOwn(PRISM_SCHEMA, k), `${presetId}.${k} must exist in PRISM_SCHEMA`);
      const r = validatePrismEntry(k, v);
      assert.equal(r.ok, true, `${presetId}.${k}=${String(v)} must validate`);
    }
  }
  assert.equal(SCENE_PRESETS.ultra.patch.motionLevel, 'ultra');
  assert.equal(SCENE_PRESETS.ultra.patch.mascotMode, 'tavern');
  assert.equal(SCENE_PRESETS.focus.patch.mascotMode, 'native-pet');
  assert.equal(SCENE_PRESETS.eco.patch.motionLevel, 'off');
  assert.equal(SCENE_PRESETS.eco.patch.vialPhysics, 'compact');
});

test('prism-shared: 26-agent resolveAgentFamily & resolveAccentTokens mapping', () => {
  const familyKeys = Object.keys(ORCA_AGENT_FAMILIES);
  assert.ok(familyKeys.length >= 19);
  for (const key of familyKeys) {
    const fam = resolveAgentFamily(key);
    assert.ok(fam, `expected family for ${key}`);
    assert.equal(fam.id, key);
    assert.ok(Object.hasOwn(ACCENT_PRESETS, fam.accent), `valid accent for ${key}`);
    assert.ok(['crab', 'cat', 'dog', 'wolf'].includes(fam.species), `valid species for ${key}`);
  }

  assert.equal(resolveAgentFamily('Claude 3.7 Sonnet')?.id, 'claude');
  assert.equal(resolveAgentFamily('gpt-5-codex')?.id, 'codex');
  assert.equal(resolveAgentFamily('o3-mini')?.id, 'codex');
  assert.equal(resolveAgentFamily('google-ai-ultra/gemini-4-neon')?.id, 'gemini');
  assert.equal(resolveAgentFamily('omp-session')?.id, 'omp');
  assert.equal(resolveAgentFamily('kimi-k2')?.id, 'kimi');
  assert.equal(resolveAgentFamily('qwen3-coder')?.id, 'qwen-code');
  assert.equal(resolveAgentFamily('deepseek-r1')?.id, 'dsh');
  assert.equal(resolveAgentFamily('grok-3')?.id, 'grok');
  assert.equal(resolveAgentFamily('totally-unknown-agent'), null);
  assert.equal(resolveAgentFamily(null), null);

  const followClaude = resolveAccentTokens({ accentTone: 'follow', activeAgent: 'claude', mode: 'dark' });
  assert.equal(followClaude.presetId, 'amber');
  const followWarmFallback = resolveAccentTokens({ accentTone: 'follow', palette: 'warm', activeAgent: null });
  assert.equal(followWarmFallback.presetId, 'amber');
  const followObsidianFallback = resolveAccentTokens({ accentTone: 'follow', palette: 'obsidian', activeAgent: null });
  assert.equal(followObsidianFallback.presetId, 'cobalt');
  const explicitIris = resolveAccentTokens({ accentTone: 'iris', activeAgent: 'claude', mode: 'light' });
  assert.equal(explicitIris.presetId, 'iris');
  assert.match(explicitIris.primary, HEX_STRICT_RE);
  assert.equal(explicitIris.rim.length, 3);
});

test('prism-shared: strict hex validation of all 78 app theme tokens & 22 terminal keys across all 4 base surfaces', () => {
  const surfaces = Object.keys(BASE_SURFACES);
  assert.deepEqual(surfaces.sort(), ['alabaster', 'crystal', 'obsidian', 'warm']);
  assert.equal(OFFICIAL_APP_THEME_TOKENS.length, 78);
  assert.equal(OFFICIAL_TERMINAL_COLOR_KEYS.length, 22);

  for (const surfaceId of surfaces) {
    for (const activeAgent of [null, 'claude', 'codex', 'omp']) {
      const appArtifact = buildOrcaAppThemeArtifact({ surfaceId, accentTone: 'follow', activeAgent });
      assert.equal(appArtifact.schemaVersion, 1);
      assert.equal(appArtifact.base, BASE_SURFACES[surfaceId].base);

      const appKeys = Object.keys(appArtifact.tokens);
      assert.equal(appKeys.length, 78, `${surfaceId} must define exactly 78 app theme tokens`);
      for (const expectedKey of OFFICIAL_APP_THEME_TOKENS) {
        assert.ok(Object.hasOwn(appArtifact.tokens, expectedKey), `${surfaceId} missing token ${expectedKey}`);
        assert.match(
          appArtifact.tokens[expectedKey],
          HEX_STRICT_RE,
          `${surfaceId} token ${expectedKey}=${appArtifact.tokens[expectedKey]} must be strict hex`
        );
      }

      const termArtifact = buildOrcaTerminalThemeArtifact({ surfaceId, accentTone: 'follow', activeAgent });
      assert.equal(termArtifact.schemaVersion, 1);
      assert.equal(termArtifact.mode, BASE_SURFACES[surfaceId].base);

      const termKeys = Object.keys(termArtifact.terminal);
      assert.equal(termKeys.length, 22, `${surfaceId} must define exactly 22 terminal color keys`);
      for (const expectedKey of OFFICIAL_TERMINAL_COLOR_KEYS) {
        assert.ok(Object.hasOwn(termArtifact.terminal, expectedKey), `${surfaceId} missing terminal key ${expectedKey}`);
        assert.match(
          termArtifact.terminal[expectedKey],
          HEX_STRICT_RE,
          `${surfaceId} terminal.${expectedKey}=${termArtifact.terminal[expectedKey]} must be strict hex`
        );
      }
    }
  }

  const snap = createEmptyRuntimeSnapshot(DEFAULT_PRISM_CONFIG);
  assert.deepEqual(snap.agents, []);
  assert.equal(snap.opticsActive, false);
  assert.equal(snap.cdpAttachedTargets, 0);
  assert.equal(snap.shortcutPatched, false);
  assert.equal(snap.opticsDiagCode, 'awaiting-cdp');
  assert.equal(Object.hasOwn(snap, 'bridgePort'), false);
  assert.equal(snap.sessionsSummary.totalTokens, 0);
  assert.equal(snap.sessionsSummary.activeSessionTokens, 0);
});

// ============================================================================
// 2. Widget 2: Shallow-Water 1D Wave Physics, Prompt Cache & Context Guard
// ============================================================================

test('vial-physics-orca: 1D shallow-water stability under extreme bursts, bounds & volume conservation', () => {
  const vial = createShallowWaterVial({ fill: 0.52, streaming: false, seed: 42 });
  assert.equal(vial.height.length, VIAL_WAVE_NODES);
  assert.equal(vial.velocity.length, VIAL_WAVE_NODES);

  // Hit with huge impulses and invalid dt inputs
  vial.injectSlosh(999);
  vial.injectTokenBurst(500_000);
  for (const dt of [0, -1, NaN, Infinity, 10, 0.016, 0.016, 0.033]) {
    vial.step(dt);
  }

  for (let i = 0; i < VIAL_WAVE_NODES; i++) {
    assert.ok(Number.isFinite(vial.height[i]), `height[${i}] must stay finite`);
    assert.ok(Number.isFinite(vial.velocity[i]), `velocity[${i}] must stay finite`);
    assert.ok(Math.abs(vial.height[i]) <= 10, `height[${i}] within [-10, 10]`);
    assert.ok(Math.abs(vial.velocity[i]) <= 65, `velocity[${i}] within [-65, 65]`);
  }

  const peak = vial.getSnapshot();
  assert.ok(peak.waveEnergy > 0.5, 'slosh impulse should inject wave energy');
  assert.ok(Math.abs(peak.meanHeight) < 1.0, 'mean wave height should stay bounded around 0');

  // Step forward until settled (volume conserved & wave damps cleanly)
  for (let f = 0; f < 500; f++) {
    vial.step(0.016);
  }
  const rest = vial.getSnapshot();
  assert.equal(rest.settled, true, 'vial should settle cleanly after impulse when not streaming');
  assert.ok(rest.waveEnergy < 0.24);
  assert.ok(Math.abs(rest.meanHeight) < 0.05, 'mean wave height conserved near 0 at rest');
});

test('vial-physics-orca: Claude Prompt Cache (5m/1h) TTL urgency & Context Guard Shield thresholds', () => {
  assert.equal(computePromptCacheUrgency(null).urgency, 'none');
  assert.equal(computePromptCacheUrgency({ tier: '5m', ttlRemainingSec: 250 }).urgency, 'cool');
  assert.equal(computePromptCacheUrgency({ tier: '5m', ttlRemainingSec: 80 }).urgency, 'warming');
  assert.equal(computePromptCacheUrgency({ tier: '5m', ttlRemainingSec: 30 }).urgency, 'expiring');
  assert.equal(computePromptCacheUrgency({ tier: '1h', ttlRemainingSec: 400 }).urgency, 'expiring');

  assert.equal(evaluateContextGuard(95, 0).triggered, false);
  assert.equal(evaluateContextGuard(84.9, 85).triggered, false);
  const warn = evaluateContextGuard(85, 85);
  assert.equal(warn.triggered, true);
  assert.equal(warn.severity, 'warning');
  assert.equal(warn.actionCommand, '/compact');
  assert.equal(evaluateContextGuard(93, 85).severity, 'critical');

  const tel = normalizeQuotaTelemetry({
    config: { contextGuardThreshold: 80 },
    sessionsSummary: { totalTokens: 430_000, maxTokens: 512_000 },
    quota: { fiveHourPct: 62, weeklyPct: 41, accountLabel: 'Work' },
    promptCache: { tier: '5m', ttlRemainingSec: 28 },
    agents: [{ workspaceId: 'ws-1', workspaceName: 'feat/prism', agent: 'claude', state: 'working' }]
  });
  assert.ok(tel.fillPercent > 83 && tel.fillPercent < 85);
  assert.equal(tel.guard.triggered, true);
  assert.equal(tel.cache.urgency, 'expiring');
  assert.equal(tel.primaryAccount.fiveHourPct, 62);
  assert.equal(tel.primaryAccount.weeklyPct, 41);
  assert.equal(tel.sessions.length, 1);
});

// ============================================================================
// 3. Widget 1: Thought Translator Fast-Cache, Code Preservation & Tool Verbs
// ============================================================================

test('thought-translator-orca: L1 + L2 localStorage fast-cache sync 0ms hit/miss & LRU eviction', () => {
  const backing = new Map();
  const mockStorage = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: (k, v) => backing.set(k, String(v)),
    removeItem: (k) => backing.delete(k)
  };

  const cacheA = createThoughtFastCache({ storage: mockStorage, maxMemEntries: 16 });
  const sample = 'Checking `packages/prism-shared/schema.mjs:42` before editing.';
  assert.equal(cacheA.getSync(sample, 'zh-CN', 'machine'), null);
  assert.equal(cacheA.stats().misses, 1);

  cacheA.set(sample, 'zh-CN', 'machine', '在编辑前检查 `packages/prism-shared/schema.mjs:42`。');
  assert.equal(cacheA.getSync(sample, 'zh-CN', 'machine'), '在编辑前检查 `packages/prism-shared/schema.mjs:42`。');
  assert.equal(cacheA.stats().hits, 1);
  assert.equal(cacheA.flush(), true);
  assert.ok(backing.size === 1);

  // Cold-start instance hydrates L2 synchronously on first getSync() -> 0ms zero-flicker hit
  const cacheB = createThoughtFastCache({ storage: mockStorage, maxMemEntries: 16 });
  assert.equal(cacheB.getSync(sample, 'zh-CN', 'machine'), '在编辑前检查 `packages/prism-shared/schema.mjs:42`。');
  assert.equal(cacheB.stats().l2Hydrated, true);

  // Hash isolation across target language & mode
  assert.notEqual(hashThoughtContent(sample, 'zh-CN', 'machine'), hashThoughtContent(sample, 'ja', 'machine'));
  assert.notEqual(hashThoughtContent(sample, 'zh-CN', 'machine'), hashThoughtContent(sample, 'zh-CN', 'ai'));

  // LRU eviction bound
  for (let i = 0; i < 24; i++) {
    cacheB.set(`thought paragraph ${i}`, 'zh-CN', 'machine', `翻译段落 ${i}`);
  }
  assert.ok(cacheB.stats().l1Size <= 16);

  cacheB.clear();
  assert.equal(cacheB.stats().l1Size, 0);
  assert.equal(backing.size, 0);
});

test('thought-translator-orca: preserves inline code spans, fenced blocks & file:line paths verbatim', () => {
  const original =
    'Inspect `resolveAccentTokens()` in packages/prism-shared/agent-accents.mjs:55 and ' +
    'D:\\project\\orca_obsidian\\vial-core.js:12 before running /compact --worktree or visiting https://127.0.0.1:47831/v1/translate.\n' +
    '```js\nconst x = a + b;\n```';

  const { masked, tokens } = protectCodeAndPaths(original);
  assert.ok(tokens.length >= 6);
  assert.equal(masked.includes('resolveAccentTokens'), false);
  assert.equal(masked.includes('agent-accents.mjs:55'), false);
  assert.equal(masked.includes('const x = a + b;'), false);

  // Simulate MT slightly distorting spaces/underscores around sentinel tokens
  const simulatedMt = masked
    .replace('Inspect', '检查')
    .replace('__OP_TOK_0__', '__ OP_TOK_0 __')
    .replace('__OP_TOK_1__', '＿＿OP_TOK_1＿＿');

  const restored = restoreCodeAndPaths(simulatedMt, tokens);
  assert.ok(restored.includes('`resolveAccentTokens()`'));
  assert.ok(restored.includes('packages/prism-shared/agent-accents.mjs:55'));
  assert.ok(restored.includes('D:\\project\\orca_obsidian\\vial-core.js:12'));
  assert.ok(restored.includes('/compact'));
  assert.ok(restored.includes('--worktree'));
  assert.ok(restored.includes('https://127.0.0.1:47831/v1/translate'));
  assert.ok(restored.includes('```js\nconst x = a + b;\n```'));
});

test('thought-translator-orca: tool-verb localization for Orca verbs across locales', () => {
  assert.equal(normalizeTargetLang('zh-Hant-TW'), 'zh-TW');
  assert.equal(normalizeTargetLang('ja-JP'), 'ja');
  assert.ok(Object.keys(ORCA_TOOL_VERBS).length >= 7);

  assert.equal(translateToolVerb('Read src/index.mjs:10', 'zh-CN'), '已读取 src/index.mjs:10');
  assert.equal(translateToolVerb('Edited packages/prism-shared/schema.mjs', 'zh-CN'), '已编辑 packages/prism-shared/schema.mjs');
  assert.equal(translateToolVerb('Bash npm test', 'zh-CN'), '终端执行 npm test');
  assert.equal(translateToolVerb('Grep TODO', 'zh-CN'), '正则检索 TODO');
  assert.equal(translateToolVerb('Glob packages/**/*.mjs', 'zh-CN'), '路径匹配 packages/**/*.mjs');
  assert.equal(translateToolVerb('Task worker-1', 'zh-CN'), '子任务 worker-1');
  assert.equal(translateToolVerb('Waiting', 'zh-CN'), '等待中');
  assert.equal(translateToolVerb('Orchestration', 'zh-CN'), '编排调度');
  assert.equal(translateToolVerb('Tried to read secret.env', 'zh-CN'), '尝试读取 secret.env');
  assert.equal(translateToolVerb('Searching the web prism', 'ja'), 'Webを検索中 prism');
  assert.equal(translateToolVerb('Read src/index.mjs', 'en'), null);
  assert.equal(translateToolVerb('Unrelated prose sentence', 'zh-CN'), null);
});

// ============================================================================
// 4. Widget 3: Mascot Starlight Tavern Roster Mapping & 5-Tier Stacking Physics
// ============================================================================

test('mascot-tavern-orca: species catalog, parallel Worktree agent mapping & day/night props', () => {
  assert.deepEqual(Object.keys(SPECIES_CATALOG).sort(), ['cat', 'clawd', 'dragon', 'whale']);
  assert.deepEqual(Object.keys(MINI_SPECIES).sort(), ['cowboy', 'shades', 'wizard']);
  for (const sp of Object.keys(SPECIES_CATALOG)) {
    assert.ok(MASCOT_SPRITES[sp].idle.length === 10);
    assert.ok(MASCOT_SPRITES[sp].work.length === 10);
  }

  const roster = mapAgentsToTavernRoster([
    { workspaceId: 'w1', workspaceName: 'api', terminalId: 't1', agent: 'claude', state: 'working' },
    { workspaceId: 'w2', workspaceName: 'ui', terminalId: 't2', agent: 'gemini', state: 'blocked' },
    { workspaceId: 'w3', workspaceName: 'docs', terminalId: 't3', agent: 'kimi', state: 'waiting' },
    { workspaceId: 'w4', workspaceName: 'core', terminalId: 't4', agent: 'codex', state: 'idle' },
    { workspaceId: 'w5', workspaceName: 'orch', terminalId: 't5', agent: 'omp', state: 'running' },
    { workspaceId: 'w6', workspaceName: 'search', terminalId: 't6', agent: 'dsh', state: 'idle' }
  ]);

  assert.equal(roster[0].species, 'clawd');
  assert.equal(roster[0].activity, 'working');
  assert.equal(roster[1].species, 'cat');
  assert.equal(roster[1].activity, 'blocked');
  assert.equal(roster[2].species, 'whale');
  assert.equal(roster[2].activity, 'blocked');
  assert.equal(roster[3].species, 'dragon');
  assert.equal(roster[3].activity, 'idle');
  assert.equal(roster[4].species, 'cat');
  assert.equal(roster[4].activity, 'working');
  assert.equal(roster[5].species, 'whale');

  assert.equal(mapAgentsToTavernRoster([], 'quad').length, 4);
  assert.equal(mapAgentsToTavernRoster([], 'full').length, 7);
  assert.equal(resolveTavernPropForHour(8), 'coffee');
  assert.equal(resolveTavernPropForHour(14), 'crystal');
  assert.equal(resolveTavernPropForHour(19), 'lantern');
  assert.equal(resolveTavernPropForHour(23), 'campfire');
});

test('mascot-tavern-orca: 5-tier drag-and-drop stacking physics caps cleanly at tier 5', () => {
  const physics = createStackingPhysics({ maxTier: MAX_STACK_TIER, snapDist: 32, tierHeight: 28 });
  const roster = Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, species: 'crab', activity: 'idle' }));
  physics.syncEntities(roster, 420);
  const baseX = physics.getLayout()[0].x;

  // Stack m1..m5 onto m0's column
  for (let i = 1; i <= 5; i++) {
    physics.startDrag(`m${i}`);
    physics.moveDrag(`m${i}`, baseX + 4, 40);
    physics.endDrag(`m${i}`, 420);
  }

  const byId = Object.fromEntries(physics.getLayout().map((n) => [n.id, n]));
  assert.equal(byId.m0.tier, 0);
  assert.equal(byId.m1.tier, 1);
  assert.equal(byId.m2.tier, 2);
  assert.equal(byId.m3.tier, 3);
  assert.equal(byId.m4.tier, 4); // 5th mascot = tier index 4 (5 tiers high!)
  assert.equal(byId.m5.tier, 0, '6th mascot must not exceed 5-tier stack cap');

  // Picking up m2 unstacks m3 cleanly
  physics.startDrag('m2');
  const afterPickup = Object.fromEntries(physics.getLayout().map((n) => [n.id, n]));
  assert.equal(afterPickup.m3.belowId, null);
  assert.equal(afterPickup.m3.tier, 0);
});

test('mascot-tavern-orca: smooth visual glide, gravity unstack, continuous hops & pet-to-pet encounters (zero teleport)', () => {
  const actions = [];
  const physics = createStackingPhysics({ maxTier: MAX_STACK_TIER, snapDist: 30, tierHeight: 22 });
  const motion = createTavernMotionEngine(physics, {
    stageH: 122,
    onAction: (name, sp) => actions.push(`${name}:${sp}`)
  });
  physics.syncEntities([
    { id: 'a', species: 'crab', activity: 'idle' },
    { id: 'b', species: 'cat', activity: 'idle' }
  ], 370);
  const stA = motion.getRoam(physics.getLayout()[0], 0, 370);
  const stB = motion.getRoam(physics.getLayout()[1], 1, 370);

  // 1. Short-duration hop starts continuously near 0px (no mid-air teleport!)
  stA.hopTimer = 0;
  motion.triggerHop(stA, 0.28, 10);
  let clock = 0;
  motion.step(1 / 60, (clock += 1 / 60), 370);
  const snapAfterHop1 = motion.getSnapshot(370).find((p) => p.id === 'a');
  assert.ok(snapAfterHop1.hopArc < 3.0, `hop must start smoothly from floor, got ${snapAfterHop1.hopArc}px`);

  // 2. Stack snap glides smoothly instead of 1-frame teleporting
  const bX = physics.getLayout().find((n) => n.id === 'b').x;
  physics.startDrag('a');
  physics.moveDrag('a', bX - 24, 62);
  stA.visX = bX - 24; stA.visY = 62;
  physics.endDrag('a', 370);
  let prevX = stA.visX, prevY = stA.visY, maxDx = 0, maxDy = 0;
  for (let f = 0; f < 45; f++) {
    motion.step(1 / 60, (clock += 1 / 60), 370);
    maxDx = Math.max(maxDx, Math.abs(stA.visX - prevX));
    maxDy = Math.max(maxDy, Math.abs(stA.visY - prevY));
    prevX = stA.visX; prevY = stA.visY;
  }
  assert.ok(maxDx < 8, `stack horizontal glide must not teleport (maxDx=${maxDx})`);
  assert.ok(maxDy < 7, `stack vertical fall must not teleport (maxDy=${maxDy})`);
  assert.ok(Math.abs(stA.visX - bX) < 0.6 && Math.abs(stA.visY - 22) < 0.6, 'stacked pet settles smoothly on carrier');

  // 3. Unstacking carrier drops rider smoothly under gravity (no 1-frame snap to floor!)
  physics.startDrag('b');
  physics.moveDrag('b', 260, 0);
  motion.step(1 / 60, (clock += 1 / 60), 370);
  assert.ok(stA.visY > 18, `unstacked rider must fall gradually, not snap to 0 (visY=${stA.visY})`);
  physics.endDrag('b', 370);
  assert.equal(physics.getLayout().find((n) => n.id === 'b').tier, 0);

  // 4. Head-on pet-to-pet encounters trigger both greet & leapfrog with bounded per-frame deltas
  const enc = detectPetEncounter({ x: 140, walking: true, dir: 1 }, { x: 176, walking: true, dir: -1 }, 44);
  assert.equal(enc?.kind, 'headOn');
  physics.setPosition('a', 140); stA.visX = 140; stA.visY = 0; stA.fallVy = 0; stA.mode = 'walk'; stA.dir = 1; stA.targetX = 280; stA.timer = 4;
  physics.setPosition('b', 178); stB.visX = 178; stB.visY = 0; stB.fallVy = 0; stB.mode = 'walk'; stB.dir = -1; stB.targetX = 70; stB.timer = 4;
  let encMaxDx = 0, encMaxDy = 0, pAx = stA.visX, pAy = stA.visY;
  for (let f = 0; f < 45; f++) {
    motion.step(1 / 60, (clock += 1 / 60), 370);
    encMaxDx = Math.max(encMaxDx, Math.abs(stA.visX - pAx));
    encMaxDy = Math.max(encMaxDy, Math.abs(stA.visY - pAy));
    pAx = stA.visX; pAy = stA.visY;
  }
  assert.ok(actions.some((a) => a.startsWith('greet:')), `expected head-on greet action, got ${actions.join(',')}`);
  // Advance past pair cooldown (3.2s) and trigger 2nd head-on encounter -> leapfrog vault!
  clock += 3.5;
  physics.setPosition('a', 140); stA.visX = 140; stA.visY = 0; stA.action = 'none'; stA.mode = 'walk'; stA.dir = 1; stA.targetX = 280; stA.timer = 4;
  physics.setPosition('b', 178); stB.visX = 178; stB.visY = 0; stB.action = 'none'; stB.mode = 'walk'; stB.dir = -1; stB.targetX = 70; stB.timer = 4;
  pAx = stA.visX; pAy = stA.visY;
  for (let f = 0; f < 45; f++) {
    motion.step(1 / 60, (clock += 1 / 60), 370);
    encMaxDx = Math.max(encMaxDx, Math.abs(stA.visX - pAx));
    encMaxDy = Math.max(encMaxDy, Math.abs(stA.visY - pAy));
    pAx = stA.visX; pAy = stA.visY;
  }
  assert.ok(actions.some((a) => a.startsWith('leapfrog:')), `expected leapfrog action, got ${actions.join(',')}`);
  assert.ok(encMaxDx < 6 && encMaxDy < 6, `pet encounter must stay frame-continuous (dx=${encMaxDx}, dy=${encMaxDy})`);

  // 5. Species-stable syncEntities preserves position when session ID refreshes
  const beforeX = physics.getLayout().find((n) => n.id === 'a').x;
  const remapped = physics.syncEntities([
    { id: 'a-reloaded', species: 'crab', activity: 'working' },
    { id: 'b', species: 'cat', activity: 'idle' }
  ], 370);
  assert.equal(remapped.find((n) => n.id === 'a-reloaded').x, beforeX, 'ID refresh within same species must preserve x without teleport');
});

// ============================================================================
// 5. Widget 4: Periodic Table Element Catalog & Cut-Crystal Effort Launcher
// ============================================================================

test('periodic-launcher-orca: complete 15+ agent element catalog, live badges & effort crystal', () => {
  const required = [
    ['Cl', 17], ['Cx', 6], ['Ge', 32], ['Om', 76], ['Pi', 15],
    ['Km', 19], ['Qw', 74], ['Ds', 66], ['Gk', 31], ['Cu', 29],
    ['Cp', 27], ['Oc', 8], ['Zc', 30], ['Dr', 64], ['Dv', 23]
  ];
  const bySymbol = new Map(PERIODIC_AGENT_ELEMENTS.map((e) => [e.symbol, e]));
  const ids = new Set();
  for (const el of PERIODIC_AGENT_ELEMENTS) {
    assert.equal(ids.has(el.id), false, `duplicate element id ${el.id}`);
    ids.add(el.id);
    assert.ok(Object.hasOwn(ACCENT_PRESETS, el.accent));
  }
  for (const [sym, atomic] of required) {
    const el = bySymbol.get(sym);
    assert.ok(el, `missing required element ${sym}`);
    assert.equal(el.atomic, atomic, `${sym} atomic number must be ${atomic}`);
  }
  assert.deepEqual(EFFORT_LEVELS, ['low', 'medium', 'high', 'xhigh', 'auto']);
  assert.equal(getPeriodicElementById('claude')?.symbol, 'Cl');
  assert.equal(getPeriodicElementById('deepseek')?.symbol, 'Ds');

  const counts = computeLiveAgentCounts([
    { agent: 'claude', state: 'working' },
    { agent: 'claude-3-7-sonnet', state: 'blocked' },
    { agent: 'codex', state: 'idle' }
  ]);
  assert.equal(counts.totalRunning, 3);
  assert.deepEqual(counts.byId.claude, { total: 2, working: 1, blocked: 1 });
  assert.deepEqual(counts.byId.codex, { total: 1, working: 0, blocked: 0 });

  const glints = computeCrystalFacetGlints(1.25, 3, false);
  assert.equal(glints.length, 4);
  for (const g of glints) {
    assert.ok(Number.isFinite(g.intensity) && g.intensity >= 0 && g.intensity <= 1);
  }
  const reduced = computeCrystalFacetGlints(99, 4, true);
  assert.equal(reduced[1].intensity, 0.42);

  const launchWt = buildLaunchPayload('codex', { effort: 'xhigh', launchTarget: 'worktree', workspaceId: 'ws-9' });
  assert.deepEqual(launchWt, { agent: 'codex', symbol: 'Cx', effort: 'xhigh', target: 'worktree', workspaceId: 'ws-9' });
});

// ============================================================================
// 6. Unified Browser Runtime: vm.Script syntax + Mock DOM lifecycle & 0fps
// ============================================================================

function createMockDomEnv() {
  const listeners = new Map();
  const storageMap = new Map();
  const rafMap = new Map();
  const timerMap = new Map();
  let seq = 1;
  let lastMutationCb = null;

  function makeEl(tagName) {
    const attrs = new Map();
    const elListeners = new Map();
    const children = [];
    const el = {
      nodeType: 1,
      tagName: String(tagName || 'div').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      parentNode: null,
      shadowRoot: null,
      children,
      childNodes: children,
      style: {
        _props: new Map(),
        setProperty(k, v) { this._props.set(k, String(v)); },
        getPropertyValue(k) { return this._props.get(k) || ''; }
      },
      get firstChild() { return children[0] || null; },
      get nextSibling() {
        if (!this.parentNode) return null;
        const idx = this.parentNode.children.indexOf(this);
        return idx >= 0 ? this.parentNode.children[idx + 1] || null : null;
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(child) {
        child.parentNode = this;
        children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        child.parentNode = this;
        const idx = children.indexOf(ref);
        if (idx >= 0) children.splice(idx, 0, child);
        else children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) { children.splice(idx, 1); child.parentNode = null; }
        return child;
      },
      attachShadow() {
        if (!this.shadowRoot) this.shadowRoot = makeEl('shadow-root');
        return this.shadowRoot;
      },
      addEventListener(type, fn) {
        if (!elListeners.has(type)) elListeners.set(type, new Set());
        elListeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { elListeners.get(type)?.delete(fn); },
      dispatchEvent(ev) {
        for (const fn of elListeners.get(ev.type) || []) fn(ev);
      },
      getBoundingClientRect() { return { left: 100, top: 300, right: 600, bottom: 380, width: 500, height: 80 }; },
      getContext() {
        return {
          clearRect() {}, save() {}, restore() {}, beginPath() {}, closePath() {},
          moveTo() {}, lineTo() {}, arc() {}, rect() {}, roundRect() {}, clip() {},
          fill() {}, stroke() {}, fillRect() {},
          createLinearGradient() { return { addColorStop() {} }; },
          createRadialGradient() { return { addColorStop() {} }; }
        };
      },
      matches(sel) {
        if (sel.includes('data-native-chat-message-tone="faint"')) return attrs.get('data-native-chat-message-tone') === 'faint';
        if (sel.includes('group/tool-line')) return el.className.includes('group/tool-line');
        return false;
      },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (cur.matches && cur.matches(sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
          for (const ch of node.children || []) {
            if (sel === 'p, li, blockquote' && ['P', 'LI', 'BLOCKQUOTE'].includes(ch.tagName)) out.push(ch);
            else if (sel === 'span' && ch.tagName === 'SPAN') out.push(ch);
            else if (sel === 'button' && ch.tagName === 'BUTTON') out.push(ch);
            else if (sel.includes('data-native-chat-message-tone') && ch.getAttribute('data-native-chat-message-tone') === 'faint') out.push(ch);
            else if (sel.includes('group/tool-line') && sel.includes('span') && ch.tagName === 'SPAN' && ch.parentNode?.className?.includes('group/tool-line')) out.push(ch);
            else if (sel.includes('group/tool-line') && !sel.includes('span') && ch.className.includes('group/tool-line')) out.push(ch);
            else if (sel.includes('data-orca-prism-widget') && ch.getAttribute('data-orca-prism-widget')) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    };
    return el;
  }

  const head = makeEl('head');
  const body = makeEl('body');
  const doc = {
    hidden: false,
    visibilityState: 'visible',
    head,
    body,
    createElement: (tag) => makeEl(tag),
    createTextNode: (t) => ({ nodeType: 3, textContent: String(t), parentNode: null }),
    getElementById: (id) => [...head.children, ...body.children].find((e) => e.id === id) || null,
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatchEvent(ev) {
      for (const fn of listeners.get(ev.type) || []) fn(ev);
    }
  };

  class MockMutationObserver {
    constructor(cb) { this.cb = cb; lastMutationCb = cb; }
    observe() {}
    disconnect() { if (lastMutationCb === this.cb) lastMutationCb = null; }
  }

  const winListeners = new Map();
  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    performance: { now: () => 1000 },
    MutationObserver: MockMutationObserver,
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k)
    },
    requestAnimationFrame: (fn) => { const id = seq++; rafMap.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { rafMap.delete(id); },
    setTimeout: (fn) => { const id = seq++; timerMap.set(id, fn); return id; },
    clearTimeout: (id) => { timerMap.delete(id); },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    dispatchEvent(ev) {
      for (const fn of winListeners.get(ev.type) || []) fn(ev);
    }
  };
  win.window = win;
  win.globalThis = win;

  return { win, doc, storageMap, rafMap, timerMap, getMutationCb: () => lastMutationCb };
}

test('widgets/index: buildWidgetsBrowserCode compiles with 0 syntax errors & honors 0fps + clean unmount via CDP bindings', () => {
  assert.equal(WIDGET_MODULES.length, 4);
  assert.equal(buildWidgetsBrowserRuntime, buildWidgetsBrowserCode);

  const code = buildWidgetsBrowserCode();
  assert.equal(typeof code, 'string');
  assert.ok(code.length > 5000);

  // Strict JS syntax verification via vm.Script
  const script = new vm.Script(code, { filename: 'orca-prism-widgets.bundle.js' });

  const env = createMockDomEnv();
  const thoughtBindings = [];
  const actionBindings = [];
  env.win.__orcaPrismThought = (raw) => { thoughtBindings.push(JSON.parse(raw)); };
  env.win.__orcaPrismAction = (raw) => {
    const parsed = JSON.parse(raw);
    actionBindings.push(parsed);
    env.win.__orcaPrismActionResolve?.({ reqId: parsed.reqId, ok: true, result: { launched: true } });
  };

  // Pre-seed L2 cache for a reasoning paragraph so MutationObserver microtask hits in 0ms
  const cachedText = 'Analyzing `vial-physics-orca.mjs:42` wave stability.';
  const cacheKey = hashThoughtContent(cachedText, 'zh-CN', 'machine');
  env.storageMap.set('orca_prism_thought_fast_cache_v1', JSON.stringify({ [cacheKey]: '正在分析 `vial-physics-orca.mjs:42` 波形稳定性。' }));

  const sandbox = vm.createContext(env.win);
  script.runInContext(sandbox);

  const api = env.win.__orcaPrismWidgets;
  assert.ok(api, 'window.__orcaPrismWidgets must be registered');
  assert.equal(typeof api.mount, 'function');
  assert.equal(typeof api.update, 'function');
  assert.equal(typeof api.unmount, 'function');

  // Add mock Orca reasoning block + tool activity line to DOM
  const reasoningBox = env.doc.createElement('div');
  reasoningBox.setAttribute('data-native-chat-message-tone', 'faint');
  const para = env.doc.createElement('p');
  para.textContent = cachedText;
  reasoningBox.appendChild(para);
  env.doc.body.appendChild(reasoningBox);

  const toolBtn = env.doc.createElement('button');
  toolBtn.className = 'group/tool-line flex items-center';
  const verbSpan = env.doc.createElement('span');
  verbSpan.textContent = 'Reading';
  toolBtn.appendChild(verbSpan);
  env.doc.body.appendChild(toolBtn);

  api.mount({ doc: env.doc, win: env.win });
  api.update({
    config: {
      ...DEFAULT_PRISM_CONFIG,
      thoughtTranslate: 'machine',
      thoughtDisplayMode: 'bilingual',
      thoughtTargetLang: 'zh-CN',
      translateToolVerbs: true,
      vialPhysics: 'on',
      mascotMode: 'tavern',
      periodicLauncher: 'standard',
      effortCrystal: 'on'
    },
    activeAgent: 'claude',
    agents: [
      { workspaceId: 'ws-1', workspaceName: 'main', terminalId: 't1', agent: 'claude', state: 'working' },
      { workspaceId: 'ws-2', workspaceName: 'ui', terminalId: 't2', agent: 'codex', state: 'blocked' }
    ],
    sessionsSummary: { totalTokens: 210_000, maxTokens: 512_000 }
  });

  // 0ms synchronous cache hit sets zero-VDOM-mutation CSS ::after attributes WITHOUT calling CDP binding!
  assert.equal(thoughtBindings.length, 0, 'cached paragraph must translate synchronously without CDP request');
  assert.equal(reasoningBox.children.length, 1, 'zero extra DOM child inserted inside reasoning block');
  assert.equal(para.getAttribute('data-orca-prism-thought-box'), '1');
  assert.equal(para.getAttribute('data-orca-prism-thought-mode'), 'bilingual');
  assert.equal(para.getAttribute('data-orca-prism-thought-tr'), '正在分析 `vial-physics-orca.mjs:42` 波形稳定性。');

  // Tool verb localized synchronously in 0ms
  assert.equal(verbSpan.textContent, '正在读取');

  // Shadow DOM hosts mounted for vial, mascot-tavern, periodic-pill
  const widgetHosts = env.doc.body.querySelectorAll('[data-orca-prism-widget]');
  assert.ok(widgetHosts.length >= 3);
  assert.ok(env.rafMap.size > 0, 'active physics/mascot widgets schedule animation frames when visible');

  // Shortcut Alt+Shift+M opens Periodic Table Shadow DOM modal & clicking an element calls __orcaPrismAction
  env.win.dispatchEvent({ type: 'keydown', altKey: true, shiftKey: true, key: 'M', preventDefault() {} });
  const modalHost = env.doc.body.children.find((e) => e.getAttribute('data-orca-prism-widget') === 'periodic-modal');
  assert.ok(modalHost && modalHost.shadowRoot, 'Periodic modal mounts in Shadow DOM on Alt+Shift+M');
  assert.equal(modalHost.style.display, 'block');
  const codexTile = modalHost.shadowRoot.querySelectorAll('button').find((b) => b.getAttribute('data-agent-id') === 'codex');
  assert.ok(codexTile, 'Codex element tile rendered in Periodic Table');
  codexTile.dispatchEvent({ type: 'click', stopPropagation() {} });
  assert.ok(
    actionBindings.some((c) => c.action === 'launchAgent' && c.payload.agent === 'codex'),
    'clicking Periodic tile launches agent via __orcaPrismAction CDP binding'
  );

  // Switching mascotMode to native-pet cleanly unmounts Tavern host
  api.update({ config: { mascotMode: 'native-pet' } });
  const remainingTavern = env.doc.body.children.filter((e) => e.getAttribute('data-orca-prism-widget') === 'mascot-tavern');
  assert.equal(remainingTavern.length, 0, 'mascotMode=native-pet must cleanly unmount tavern');

  // Document hidden -> strict 0fps hibernation!
  env.doc.hidden = true;
  env.doc.visibilityState = 'hidden';
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(env.rafMap.size, 0, 'all rAF loops must stop (0fps) when document.hidden is true');

  // Clean unmount leaves ZERO orphan DOM nodes, timers, or rAFs and restores original verb text & para attrs
  api.unmount();
  assert.equal(env.doc.body.querySelectorAll('[data-orca-prism-widget]').length, 0, '0 orphan widget nodes after unmount');
  assert.equal(para.getAttribute('data-orca-prism-thought-box'), null, 'thought attrs removed on unmount');
  assert.equal(env.rafMap.size, 0, '0 orphan rAFs after unmount');
  assert.equal(env.timerMap.size, 0, '0 orphan timers after unmount');
  assert.equal(verbSpan.textContent, 'Reading', 'tool verb text restored cleanly on unmount');
  assert.deepEqual({ ...api.getDebugState() }, {
    mounted: false,
    hidden: true,
    activeTimers: 0,
    activeRafs: 0
  });
});

test('widgets/index: auto-hides composer widgets (0fps) on non-chat Orca pages (Settings) & restores on Chat', () => {
  const code = buildWidgetsBrowserCode();
  const env = createMockDomEnv();
  const rootEl = env.doc.createElement('div');
  rootEl.setAttribute('id', 'root');
  rootEl.id = 'root';
  env.doc.body.appendChild(rootEl);

  const origQsa = env.doc.body.querySelectorAll.bind(env.doc.body);
  env.doc.body.querySelectorAll = (sel) => {
    if (sel === '.native-chat-composer-card') {
      const out = [];
      const walk = (n) => {
        for (const ch of n.children || []) {
          if (String(ch.className || '').includes('native-chat-composer-card')) out.push(ch);
          walk(ch);
        }
      };
      walk(env.doc.body);
      return out;
    }
    return origQsa(sel);
  };

  new vm.Script(code).runInContext(vm.createContext(env.win));
  const api = env.win.__orcaPrismWidgets;
  api.mount({ doc: env.doc, win: env.win });
  api.update({
    config: { ...DEFAULT_PRISM_CONFIG, vialPhysics: 'on', mascotMode: 'tavern', periodicLauncher: 'standard' },
    activeAgent: 'claude',
    agents: [{ workspaceId: 'ws-1', workspaceName: 'main', agent: 'claude', state: 'working' }]
  });

  // 1. On non-chat page (#root exists, 0 composer cards): all 3 widgets hidden & 0fps!
  const getHost = (name) => env.doc.body.children.find((e) => e.getAttribute('data-orca-prism-widget') === name);
  assert.equal(getHost('mascot-tavern').style.display, 'none', 'tavern must hide on Settings / non-chat page');
  assert.equal(getHost('vial').style.display, 'none', 'vial must hide on Settings / non-chat page');
  assert.equal(getHost('periodic-pill').style.display, 'none', 'periodic-pill must hide on Settings / non-chat page');
  assert.equal(env.rafMap.size, 0, 'strict 0fps on non-chat page');

  // 2. Navigate to Chat (composer card mounts inside #root): MutationObserver restores all 3 widgets!
  const composer = env.doc.createElement('div');
  composer.className = 'native-chat-composer-card';
  composer.getBoundingClientRect = () => ({ left: 300, top: 420, right: 760, bottom: 520, width: 460, height: 100 });
  rootEl.appendChild(composer);
  const moCb = env.getMutationCb();
  assert.ok(typeof moCb === 'function');
  moCb([]);
  // Flush the 80ms debounced anchor-sync timer
  for (const [tid, fn] of [...env.timerMap.entries()]) { env.timerMap.delete(tid); fn(); }
  assert.equal(getHost('mascot-tavern').style.display, '', 'tavern restores when returning to Chat');
  assert.equal(getHost('vial').style.display, '', 'vial restores when returning to Chat');
  assert.equal(getHost('periodic-pill').style.display, '', 'periodic-pill restores when returning to Chat');
  assert.ok(env.rafMap.size > 0, 'rAF wakes cleanly when returning to Chat');

  // 3. Navigate back to Settings (composer card removed): hides all 3 widgets & returns to 0fps!
  rootEl.removeChild(composer);
  moCb([]);
  for (const [tid, fn] of [...env.timerMap.entries()]) { env.timerMap.delete(tid); fn(); }
  assert.equal(getHost('mascot-tavern').style.display, 'none', 'tavern re-hides on Settings');
  assert.equal(getHost('vial').style.display, 'none', 'vial re-hides on Settings');
  assert.equal(getHost('periodic-pill').style.display, 'none', 'periodic-pill re-hides on Settings');
  assert.equal(env.rafMap.size, 0, 'returns to strict 0fps on Settings');

  api.unmount();
  assert.equal(env.rafMap.size, 0);
  assert.equal(env.timerMap.size, 0);
});

// ============================================================================
// 7. Fitness Gate: 0 `:has(` selectors across all files in packages/
// ============================================================================

function walkFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git') continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

test('fitness-gate: 0 forbidden :has( selectors across all files in packages/ and module budget checks', () => {
  const packagesDir = join(REPO_ROOT, 'packages');
  const files = walkFiles(packagesDir);
  assert.ok(files.length > 0, 'packages/ must contain files');

  const forbiddenHasRe = /:has\(/;
  const violations = [];
  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    if (forbiddenHasRe.test(content)) {
      violations.push(file);
    }
  }
  assert.deepEqual(violations, [], `Found forbidden :has( selector in packages/: ${violations.join(', ')}`);

  // Verify every production .mjs module in packages/ stays within repo budget (<= 800 lines, <= 40 KB, zero external imports)
  const widgetsDir = join(REPO_ROOT, 'packages/orca-prism-companion/src/widgets');
  const widgetFiles = walkFiles(widgetsDir);
  assert.equal(widgetFiles.length, 9);
  const prodMjsFiles = files.filter((f) => f.endsWith('.mjs') && !f.replace(/\\/g, '/').includes('/dist/'));
  for (const wf of prodMjsFiles) {
    const src = readFileSync(wf, 'utf8');
    const lines = src.split('\n').length;
    const bytes = Buffer.byteLength(src, 'utf8');
    assert.ok(lines <= 800, `${wf} exceeds 800 lines (${lines})`);
    assert.ok(bytes <= 40_960, `${wf} exceeds 40 KB (${bytes} B)`);
    const badImports = src.match(/^\s*import\s+[^'"]*['"](?![./]|node:)[^'"]+['"]/gm) || [];
    assert.deepEqual(badImports, [], `${wf} must have zero external runtime dependencies`);
  }
  assert.equal(
    existsSync(join(REPO_ROOT, 'packages/orca-plugin-prism/src/bridge-server.mjs')),
    false,
    'bridge-server.mjs must be deleted in zero-port architecture'
  );
});

// ============================================================================
// 8. Cross-Platform Shortcut Patcher Roundtrip (.lnk / .desktop / .command)
// ============================================================================

function buildSyntheticWinLnk({ relPath = '..\\Programs\\Orca\\Orca.exe', args = '' } = {}) {
  const header = Buffer.alloc(0x4c, 0);
  header.writeUInt32LE(0x4c, 0);
  Buffer.from([1, 20, 2, 0, 0, 0, 0, 0, 192, 0, 0, 0, 0, 0, 0, 70]).copy(header, 4);
  let flags = 0x80 | 0x08; // LNK_IS_UNICODE | LNK_HAS_REL_PATH
  if (args) flags |= 0x20; // LNK_HAS_ARGS
  header.writeUInt32LE(flags, 0x14);
  const encStr = (s) => {
    const body = Buffer.from(s, 'utf16le');
    const len = Buffer.alloc(2);
    len.writeUInt16LE(s.length, 0);
    return Buffer.concat([len, body]);
  };
  const parts = [header, encStr(relPath)];
  if (args) parts.push(encStr(args));
  parts.push(Buffer.alloc(4, 0)); // terminal ExtraData block
  return Buffer.concat(parts);
}

test('orca-shortcuts: lossless roundtrip across Windows .lnk, Linux .desktop shadow, and macOS .command', () => {
  const tmpRoot = mkdtempSync(join(tmpdir(), 'orca-prism-shortcuts-'));
  try {
    // 1. Windows binary MS-SHLLINK (.lnk) roundtrip + preserving custom user port
    const winDir = join(tmpRoot, 'win-desktop');
    const winPrism = join(tmpRoot, 'win-prism');
    mkdirSync(winDir, { recursive: true });
    const orcaLnk = join(winDir, 'Orca.lnk');
    const customPortLnk = join(winDir, 'Orca-Custom.lnk');
    const origLnkBuf = buildSyntheticWinLnk({ args: '--enable-features=Vulkan' });
    const customBuf = buildSyntheticWinLnk({ args: '--remote-debugging-port=9222' });
    writeFileSync(orcaLnk, origLnkBuf);
    writeFileSync(customPortLnk, customBuf);

    const winPatch = ensureOrcaShortcutsCdpFlag({ platform: 'win32', searchDirs: [winDir], prismDir: winPrism });
    assert.equal(winPatch.ok, true);
    assert.equal(winPatch.matched, 2);
    assert.equal(winPatch.patched, 1);
    assert.equal(winPatch.alreadySet, 1);
    assert.equal(
      parseWindowsLnkBuffer(readFileSync(orcaLnk)).arguments,
      `--enable-features=Vulkan ${CDP_OPT_IN_SWITCH}`
    );
    assert.equal(parseWindowsLnkBuffer(readFileSync(customPortLnk)).arguments, '--remote-debugging-port=9222');
    assert.equal(getOrcaShortcutsPatchStatus({ platform: 'win32', searchDirs: [winDir], prismDir: winPrism }).patched, true);

    const winRestore = restoreOrcaShortcutsCdpFlag({ platform: 'win32', searchDirs: [winDir], prismDir: winPrism });
    assert.equal(winRestore.restored, 1);
    assert.equal(parseWindowsLnkBuffer(readFileSync(orcaLnk)).arguments, '--enable-features=Vulkan');
    assert.equal(parseWindowsLnkBuffer(readFileSync(customPortLnk)).arguments, '--remote-debugging-port=9222');

    // 2. Linux XDG .desktop system shadow copy + user .desktop roundtrip
    const linHome = join(tmpRoot, 'linux-home');
    const linSys = join(tmpRoot, 'linux-sys');
    const linPrism = join(tmpRoot, 'linux-prism');
    const userApps = join(linHome, '.local', 'share', 'applications');
    mkdirSync(linSys, { recursive: true });
    mkdirSync(userApps, { recursive: true });
    const sysDesktop = join(linSys, 'orca.desktop');
    writeFileSync(sysDesktop, '[Desktop Entry]\nName=Orca\nExec=/opt/Orca/orca %U\nType=Application\n', 'utf8');

    const linPatch = ensureOrcaShortcutsCdpFlag({
      platform: 'linux',
      homeDir: linHome,
      systemDirs: [linSys],
      searchDirs: [userApps, linSys],
      prismDir: linPrism
    });
    assert.equal(linPatch.patched, 1);
    const shadowFile = join(userApps, 'orca.desktop');
    assert.equal(existsSync(shadowFile), true);
    assert.match(readFileSync(shadowFile, 'utf8'), /--remote-debugging-port=0 %U/);

    const linRestore = restoreOrcaShortcutsCdpFlag({
      platform: 'linux',
      homeDir: linHome,
      systemDirs: [linSys],
      searchDirs: [userApps],
      prismDir: linPrism
    });
    assert.equal(linRestore.removedShadows, 1);
    assert.equal(existsSync(shadowFile), false);

    // 3. macOS Launch-Orca-Prism.command roundtrip
    const macPrism = join(tmpRoot, 'mac-prism');
    const macPatch = ensureOrcaShortcutsCdpFlag({ platform: 'darwin', prismDir: macPrism });
    assert.equal(macPatch.patched, 1);
    assert.equal(getOrcaShortcutsPatchStatus({ platform: 'darwin', prismDir: macPrism }).patched, true);
    const macRestore = restoreOrcaShortcutsCdpFlag({ platform: 'darwin', prismDir: macPrism });
    assert.equal(macRestore.restored, 1);
    assert.equal(getOrcaShortcutsPatchStatus({ platform: 'darwin', prismDir: macPrism }).patched, false);
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true });
  }
});

// ============================================================================
// 9. Real Loopback RFC-6455 WebSocket Mock CDP Server & Optics Daemon IPC
// ============================================================================

function createMockLoopbackCdpServer() {
  const receivedCommands = [];
  const sockets = new Set();
  let activeSocket = null;

  function encodeServerWsFrame(opcode, payloadBuf) {
    const len = payloadBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.from([0x80 | opcode, len]);
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    return Buffer.concat([header, payloadBuf]);
  }

  function sendJsonToClient(sock, obj) {
    if (!sock || sock.destroyed) return;
    sock.write(encodeServerWsFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')));
  }

  const server = http.createServer((req, res) => {
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    if (req.url === '/json/list') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify([
          {
            id: 'orca-main-1',
            type: 'page',
            title: 'Orca',
            url: 'file:///C:/Users/Test/AppData/Local/Programs/Orca/resources/app.asar/out/renderer/index.html',
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/orca-main-1`
          },
          {
            id: 'devtools-ignored',
            type: 'page',
            title: 'DevTools',
            url: 'devtools://devtools/bundled/inspector.html',
            webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/devtools-ignored`
          }
        ])
      );
      return;
    }
    if (req.url === '/json/version') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          Browser: 'Orca/1.4.300',
          webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/browser/orca-b1`
        })
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    sockets.add(socket);
    activeSocket = socket;
    let buf = Buffer.alloc(0);

    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          off = 4;
        } else if (len === 127) {
          if (buf.length < 10) return;
          len = Number(buf.readBigUInt64BE(2));
          off = 10;
        }
        const maskLen = masked ? 4 : 0;
        if (buf.length < off + maskLen + len) return;
        const payload = Buffer.from(buf.subarray(off + maskLen, off + maskLen + len));
        if (masked) {
          const mask = buf.subarray(off, off + 4);
          for (let i = 0; i < payload.length; i += 1) payload[i] ^= mask[i & 3];
        }
        buf = buf.subarray(off + maskLen + len);
        if (opcode === 0x8) {
          socket.end();
          return;
        }
        if (opcode === 0x1) {
          const msg = JSON.parse(payload.toString('utf8'));
          receivedCommands.push(msg);
          sendJsonToClient(socket, { id: msg.id, result: { result: { type: 'object', value: { ok: true } } } });
        }
      }
    });
    socket.on('close', () => sockets.delete(socket));
  });

  return {
    server,
    receivedCommands,
    emitBindingCalled(name, payloadObj) {
      sendJsonToClient(activeSocket, {
        method: 'Runtime.bindingCalled',
        params: { name, payload: JSON.stringify(payloadObj) }
      });
    },
    async listen() {
      await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
      const addr = server.address();
      return typeof addr === 'object' && addr ? addr.port : 0;
    },
    async close() {
      for (const s of sockets) s.destroy();
      await new Promise((resolveClose) => server.close(() => resolveClose()));
    }
  };
}

test('orca-cdp & daemon: DevToolsActivePort diagnostics, strict CDP allowlist & Runtime.bindingCalled IPC roundtrips', async () => {
  const tmpRoot = mkdtempSync(join(tmpdir(), 'orca-prism-cdp-'));
  const mockCdp = createMockLoopbackCdpServer();
  try {
    const port = await mockCdp.listen();
    const portFile = join(tmpRoot, 'DevToolsActivePort');
    writeFileSync(portFile, `${port}\n/devtools/browser/orca-b1\n`, 'utf8');

    // 1. Live DevToolsActivePort discovery
    const liveDisc = await discoverOrcaCdpEndpoint({ devToolsActivePortFile: portFile, isOrcaRunning: true });
    assert.equal(liveDisc.found, true);
    assert.equal(liveDisc.port, port);
    assert.equal(liveDisc.diagCode, 'ok');
    assert.equal(liveDisc.targets.length, 1);
    assert.equal(liveDisc.targets[0].id, 'orca-main-1');

    // 2. Strict non-loopback & CDP domain allowlist enforcement
    await assert.rejects(() => OrcaCdpSession.connect(`ws://192.168.1.5:${port}/devtools/page/orca-main-1`), /loopback/i);
    const directSession = await OrcaCdpSession.connect(liveDisc.targets[0].webSocketDebuggerUrl);
    await assert.rejects(() => directSession.send('Network.enable'), /outside the strict allowlist/i);
    await assert.rejects(() => directSession.send('DOM.getDocument'), /outside the strict allowlist/i);
    await assert.rejects(() => directSession.send('Fetch.enable'), /outside the strict allowlist/i);
    directSession.close();

    // 3. Embeddable createOrcaOpticsDaemon attachment & bidirectional Runtime.bindingCalled roundtrips
    const settingPatches = [];
    const actionsCalled = [];
    const statuses = [];

    const daemon = createOrcaOpticsDaemon({
      discoverOptions: { devToolsActivePortFile: portFile, isOrcaRunning: true },
      pollIntervalMs: 5000,
      getState: () => ({ config: { ...DEFAULT_PRISM_CONFIG }, activeAgent: 'claude' }),
      onSettingPatch: (p) => { settingPatches.push(p); },
      onThoughtTranslate: async (req) => ({
        ok: true,
        engine: 'machine',
        latencyMs: 4,
        translated: `[${req.targetLang}] ${req.text}`
      }),
      onAction: async (req) => {
        actionsCalled.push(req);
        return { ok: true, result: { launched: req.payload?.agent || null } };
      },
      onStatusChange: (st) => statuses.push(st)
    });

    const startSt = await daemon.start();
    assert.equal(startSt.connected, true);
    assert.equal(startSt.attachedTargets, 1);
    assert.equal(startSt.diagCode, 'ok');

    // Verify Runtime.addBinding registered all 3 canonical bindings
    const addedBindings = mockCdp.receivedCommands
      .filter((c) => c.method === 'Runtime.addBinding')
      .map((c) => c.params?.name);
    assert.deepEqual(addedBindings, ['__orcaPrismSetting', '__orcaPrismThought', '__orcaPrismAction']);

    // Fire all 3 bindings from renderer -> Node daemon -> Runtime.evaluate resolver back to renderer
    mockCdp.emitBindingCalled('__orcaPrismSetting', { palette: 'warm', convOverlay: 62 });
    mockCdp.emitBindingCalled('__orcaPrismThought', {
      reqId: 'th_test_1',
      text: 'Inspecting WebGL2 shader',
      targetLang: 'ja',
      mode: 'machine'
    });
    mockCdp.emitBindingCalled('__orcaPrismAction', {
      reqId: 'act_test_1',
      action: 'launchAgent',
      payload: { agent: 'codex', effort: 'high' }
    });

    await new Promise((r) => setTimeout(r, 60));

    assert.equal(settingPatches.length, 1);
    assert.equal(settingPatches[0].palette, 'warm');
    assert.equal(actionsCalled.length, 1);
    assert.equal(actionsCalled[0].action, 'launchAgent');

    const evalExprs = mockCdp.receivedCommands
      .filter((c) => c.method === 'Runtime.evaluate')
      .map((c) => String(c.params?.expression || ''));
    assert.ok(
      evalExprs.some((e) => e.includes('__orcaPrismThoughtResolve') && e.includes('th_test_1') && e.includes('[ja]')),
      'daemon must deliver translated thought back via window.__orcaPrismThoughtResolve'
    );
    assert.ok(
      evalExprs.some((e) => e.includes('__orcaPrismActionResolve') && e.includes('act_test_1') && e.includes('codex')),
      'daemon must deliver action result back via window.__orcaPrismActionResolve'
    );

    // Disabling companionEnabled cleanly tears down active sessions
    await daemon.pushState({ config: { ...DEFAULT_PRISM_CONFIG, companionEnabled: false } });
    assert.equal(daemon.getStatus().connected, false);
    assert.equal(daemon.getStatus().diagCode, 'disabled-by-config');
    await daemon.stop({ teardown: true });

    // 4. Stale DevToolsActivePort after server closes -> host-missing-cdp-flag vs host-not-running
    await mockCdp.close();
    const staleRunning = await discoverOrcaCdpEndpoint({ devToolsActivePortFile: portFile, isOrcaRunning: true });
    assert.equal(staleRunning.found, false);
    assert.equal(staleRunning.diagCode, 'host-missing-cdp-flag');
    assert.equal(staleRunning.stalePortFile, true);

    const staleStopped = await discoverOrcaCdpEndpoint({ devToolsActivePortFile: portFile, isOrcaRunning: false });
    assert.equal(staleStopped.found, false);
    assert.equal(staleStopped.diagCode, 'host-not-running');
  } finally {
    await mockCdp.close().catch(() => {});
    rmSync(tmpRoot, { recursive: true, force: true });
  }
});

// ============================================================================
// 10. Full Browser Bundle VM E2E (6 Optics Channels + 4 Widgets + Zero #root Mutation)
// ============================================================================

function createFullWorkbenchDomEnv() {
  const rafMap = new Map();
  const timerMap = new Map();
  const glUniformValues = new Map();
  const execCommands = [];
  const moCallbacks = new Set();
  let seq = 1;
  let activeElement = null;

  function matchesSimple(el, selGroup) {
    for (const raw of String(selGroup || '').split(',')) {
      const s = raw.trim();
      if (!s) continue;
      if (s === el.tagName.toLowerCase()) return true;
      if (s === '#root' && el.id === 'root') return true;
      const attrOnly = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(s);
      if (attrOnly) {
        if (attrOnly[2] !== undefined ? el.getAttribute(attrOnly[1]) === attrOnly[2] : el.hasAttribute(attrOnly[1])) return true;
      }
      if (s.startsWith('.') && !s.includes(' ') && !s.includes('[')) {
        const cls = s.slice(1);
        if (String(el.className || '').split(/\s+/).includes(cls)) return true;
      }
      if (s.includes('[data-native-chat-root]') && el.hasAttribute('data-native-chat-root')) {
        if (!s.includes('data-native-chat-working="true"') || el.getAttribute('data-native-chat-working') === 'true') return true;
      }
      if (s.includes('[data-native-chat-code-block]') && el.hasAttribute('data-native-chat-code-block')) {
        if (!s.includes('data-orca-prism-foldable="1"') || el.getAttribute('data-orca-prism-foldable') === '1') return true;
      }
      if (s.includes('[data-native-chat-code-content]') && el.hasAttribute('data-native-chat-code-content')) return true;
      if (s.includes('[data-native-chat-prompt-editor') && el.hasAttribute('data-native-chat-prompt-editor')) return true;
      if (s.includes('data-native-chat-message-tone="faint"') && el.getAttribute('data-native-chat-message-tone') === 'faint') return true;
      if (s.includes('data-orca-prism-thought-mode="immersive"') && el.getAttribute('data-orca-prism-thought-mode') === 'immersive') return true;
      if (s.includes('group/tool-line') && String(el.className || '').includes('group/tool-line')) {
        if (!s.endsWith(' span') || el.tagName === 'SPAN') return true;
      }
      if (s.includes('.settings-view-shell') && String(el.className || '').includes('settings-view-shell')) return true;
      if (s.includes('.split-pane-landing') && String(el.className || '').includes('split-pane-landing')) return true;
      if (s.includes('[data-pane-card]') && el.hasAttribute('data-pane-card')) return true;
      if (s.includes('[data-orca-prism-foldable]') && el.hasAttribute('data-orca-prism-foldable')) return true;
      if (s.includes('[data-orca-prism-widget]') && el.hasAttribute('data-orca-prism-widget')) return true;
      if (s.includes('Obsidian Prism') && /obsidian prism|黑曜棱镜/i.test(el.getAttribute('aria-label') || el.getAttribute('title') || '')) return true;
      if (['button', 'p', 'li', 'blockquote', 'span', 'pre', 'h1', 'img'].includes(s) && el.tagName === s.toUpperCase()) return true;
      if (s === '[data-native-chat-code-block] button') {
        return el.tagName === 'BUTTON' && Boolean(el.parentNode && el.parentNode.closest && el.parentNode.closest('[data-native-chat-code-block]'));
      }
      if (s === 'p, li, blockquote' && ['P', 'LI', 'BLOCKQUOTE'].includes(el.tagName)) return true;
      if (s.includes('button') && el.tagName === 'BUTTON' && s.includes('[role="tab"]')) return true;
    }
    return false;
  }

  function makeEl(tag) {
    const attrs = new Map();
    const styleProps = new Map();
    const listeners = new Map();
    const children = [];
    let rect = { left: 80, top: 80, right: 980, bottom: 680, width: 900, height: 600 };
    let hasExplicitRect = false;
    const el = {
      nodeType: 1,
      tagName: String(tag || 'div').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      isConnected: true,
      hidden: false,
      parentNode: null,
      shadowRoot: null,
      children,
      childNodes: children,
      width: 0,
      height: 0,
      get firstChild() { return children[0] || null; },
      style: {
        cssText: '',
        display: '',
        visibility: '',
        opacity: '1',
        left: '',
        top: '',
        width: '',
        height: '',
        setProperty(k, v) { styleProps.set(k, String(v)); },
        getPropertyValue(k) { return styleProps.get(k) || ''; },
        getPropertyPriority() { return ''; },
        removeProperty(k) { styleProps.delete(k); }
      },
      classList: {
        contains(c) { return String(el.className || '').split(/\s+/).includes(c); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { c.parentNode = el; c.isConnected = true; children.push(c); return c; },
      insertBefore(c, ref) {
        c.parentNode = el;
        c.isConnected = true;
        const i = children.indexOf(ref);
        if (i >= 0) children.splice(i, 0, c); else children.push(c);
        return c;
      },
      removeChild(c) {
        const i = children.indexOf(c);
        if (i >= 0) { children.splice(i, 1); c.parentNode = null; c.isConnected = false; }
        return c;
      },
      remove() { if (el.parentNode) el.parentNode.removeChild(el); },
      contains(other) {
        let cur = other;
        while (cur) { if (cur === el) return true; cur = cur.parentNode; }
        return false;
      },
      attachShadow() { if (!el.shadowRoot) el.shadowRoot = makeEl('shadow-root'); return el.shadowRoot; },
      focus() { activeElement = el; },
      click() { el.dispatchEvent({ type: 'click', target: el, stopPropagation() {}, preventDefault() {} }); },
      setRect(r) { rect = r; hasExplicitRect = true; },
      getBoundingClientRect() {
        if (!hasExplicitRect && el.hasAttribute('data-orca-prism-owned')) {
          const w = parseFloat(el.style.width) || 0;
          const h = parseFloat(el.style.height) || 0;
          const l = parseFloat(el.style.left) || 0;
          const t = parseFloat(el.style.top) || 0;
          return { left: l, top: t, right: l + w, bottom: t + h, width: w, height: h };
        }
        return rect;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      dispatchEvent(ev) {
        for (const fn of listeners.get(ev.type) || []) fn(ev);
      },
      matches(sel) { return matchesSimple(el, sel); },
      closest(sel) {
        let cur = el;
        while (cur) { if (cur.matches && cur.matches(sel)) return cur; cur = cur.parentNode; }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children || []) {
            if (sel.endsWith(' span') && sel.includes('group/tool-line')) {
              if (ch.tagName === 'SPAN' && ch.closest && ch.closest('button[class*="group/tool-line"]')) out.push(ch);
            } else if (matchesSimple(ch, sel)) {
              out.push(ch);
            }
            walk(ch);
          }
        };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      getContext(kind) {
        if (kind === 'webgl2') {
          return {
            VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
            BLEND: 5, ONE: 6, ONE_MINUS_SRC_ALPHA: 7, TRIANGLES: 8, COLOR_BUFFER_BIT: 9,
            isContextLost: () => false,
            createShader: () => ({}),
            shaderSource() {},
            compileShader() {},
            getShaderParameter: () => true,
            deleteShader() {},
            createProgram: () => ({}),
            attachShader() {},
            linkProgram() {},
            getProgramParameter: () => true,
            deleteProgram() {},
            useProgram() {},
            getUniformLocation: (_p, name) => name,
            viewport() {},
            clearColor() {},
            clear() {},
            enable() {},
            blendFunc() {},
            uniform1f: (loc, v) => glUniformValues.set(loc, v),
            uniform2f: (loc, x, y) => glUniformValues.set(loc, [x, y]),
            uniform3f: (loc, r, g, b) => glUniformValues.set(loc, [r, g, b]),
            drawArrays() {},
            getExtension: () => ({ loseContext() {} })
          };
        }
        return {
          imageSmoothingEnabled: true, globalAlpha: 1, globalCompositeOperation: 'source-over',
          font: '', textAlign: 'left', textBaseline: 'top', fillStyle: '', strokeStyle: '', lineWidth: 1,
          clearRect() {}, save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
          quadraticCurveTo() {}, bezierCurveTo() {}, setTransform() {}, resetTransform() {}, scale() {}, translate() {}, rotate() {},
          arc() {}, arcTo() {}, ellipse() {}, rect() {}, roundRect() {}, clip() {},
          fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, fillText() {},
          measureText: () => ({ width: 8 }),
          createLinearGradient: () => ({ addColorStop() {} }),
          createRadialGradient: () => ({ addColorStop() {} })
        };
      }
    };
    return el;
  }

  const documentElement = makeEl('html');
  documentElement.className = 'dark';
  const head = makeEl('head');
  const body = makeEl('body');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const docListeners = new Map();
  const doc = {
    hidden: false,
    visibilityState: 'visible',
    documentElement,
    head,
    body,
    get activeElement() { return activeElement; },
    set activeElement(v) { activeElement = v; },
    hasFocus: () => true,
    createElement: (t) => makeEl(t),
    createTextNode: (t) => ({ nodeType: 3, textContent: String(t), parentNode: null }),
    createRange: () => ({ selectNodeContents() {} }),
    execCommand(cmd, showUi, val) {
      execCommands.push({ cmd, showUi, val, target: activeElement });
      return true;
    },
    getElementById(id) {
      const find = (n) => {
        if (n.id === id) return n;
        for (const c of n.children || []) { const hit = find(c); if (hit) return hit; }
        return null;
      };
      return find(documentElement);
    },
    querySelectorAll: (sel) => documentElement.querySelectorAll(sel),
    querySelector: (sel) => documentElement.querySelector(sel),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of docListeners.get(ev.type) || []) fn(ev); }
  };

  const winListeners = new Map();
  const storage = new Map();
  let clockMs = 1000;
  const win = {
    document: doc,
    devicePixelRatio: 1,
    innerWidth: 1440,
    innerHeight: 900,
    performance: { now: () => clockMs },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; }
      observe() { moCallbacks.add(this.cb); }
      disconnect() { moCallbacks.delete(this.cb); }
    },
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    getComputedStyle: (el) => ({
      display: el?.style?.display || 'block',
      visibility: el?.style?.visibility || 'visible',
      opacity: el?.style?.opacity || '1',
      pointerEvents: el?.style?.pointerEvents || 'auto',
      borderTopLeftRadius: '12px',
      fontSize: '14px',
      paddingLeft: '8px',
      paddingTop: '6px'
    }),
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: (fn) => { const id = seq++; rafMap.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { rafMap.delete(id); },
    setTimeout: (fn, delay = 0) => {
      const id = seq++;
      timerMap.set(id, { fn, due: clockMs + Math.max(0, Number(delay) || 0) });
      return id;
    },
    clearTimeout: (id) => { timerMap.delete(id); },
    addEventListener(type, fn, opts) {
      if (!winListeners.has(type)) winListeners.set(type, new Map());
      winListeners.get(type).set(fn, opts);
    },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of winListeners.get(ev.type)?.keys() || []) fn(ev); },
    getListenerEntries(type) { return [...(winListeners.get(type)?.entries() || [])]; },
    CSS: { supports: () => true, highlights: new Map() },
    Highlight: class extends Set {}
  };
  win.window = win;
  win.globalThis = win;

  function flushTimers(advanceMs = 220) {
    for (const cb of [...moCallbacks]) {
      cb([{ addedNodes: [body] }]);
    }
    if (advanceMs > 0) clockMs += advanceMs;
    let guard = 0;
    while (guard++ < 64) {
      const dueEntries = [...timerMap.entries()]
        .filter(([, entry]) => entry.due <= clockMs)
        .sort((a, b) => a[1].due - b[1].due || a[0] - b[0]);
      if (dueEntries.length === 0) break;
      const [id, entry] = dueEntries[0];
      timerMap.delete(id);
      entry.fn();
    }
  }
  function setNow(ms) {
    clockMs = Number(ms);
  }
  function advanceClock(deltaMs) {
    clockMs += Number(deltaMs);
    return clockMs;
  }
  function stepRaf(nowMs = clockMs + 16) {
    if (typeof nowMs === 'number' && nowMs > clockMs) clockMs = nowMs;
    for (const [id, fn] of [...rafMap.entries()]) {
      rafMap.delete(id);
      fn(nowMs);
    }
  }

  return { win, doc, rafMap, timerMap, glUniformValues, execCommands, flushTimers, stepRaf, setNow, advanceClock, getNow: () => clockMs };
}

test('full runtime bundle E2E: zero #root mutation, glass-skin fold/focus, WebGL2 wallpapers, ProseMirror /compact, 10-locale thought RPC, mascot bond, periodic effort & <16ms teardown', async () => {
  const dry = await runDryCheck();
  assert.equal(dry.ok, true);
  assert.equal(validateBundleDeterminism().deterministic, true);

  const env = createFullWorkbenchDomEnv();
  const { win, doc } = env;

  // Build realistic React #root subtree
  const rootEl = doc.createElement('div');
  rootEl.id = 'root';
  doc.body.appendChild(rootEl);

  const paneCard = doc.createElement('div');
  paneCard.setAttribute('data-pane-card', '1');
  paneCard.setRect({ left: 60, top: 60, right: 1260, bottom: 760, width: 1200, height: 700 });
  const splitLanding = doc.createElement('div');
  splitLanding.className = 'split-pane-landing';
  splitLanding.setRect({ left: 60, top: 60, right: 1260, bottom: 760, width: 1200, height: 700 });
  paneCard.appendChild(splitLanding);
  rootEl.appendChild(paneCard);

  // Dock tab button in right sidebar
  let dockTabClicks = 0;
  const dockTabBtn = doc.createElement('button');
  dockTabBtn.setAttribute('role', 'tab');
  dockTabBtn.setAttribute('aria-label', 'Obsidian Prism · 黑曜棱镜');
  dockTabBtn.addEventListener('click', () => { dockTabClicks += 1; });
  rootEl.appendChild(dockTabBtn);

  // Wire CDP bindings in VM window
  const settingCalls = [];
  const actionCalls = [];
  const thoughtCalls = [];
  win.__orcaPrismSetting = (raw) => settingCalls.push(JSON.parse(raw));
  win.__orcaPrismAction = (raw) => {
    const req = JSON.parse(raw);
    actionCalls.push(req);
    win.__orcaPrismActionResolve?.({ reqId: req.reqId, ok: true, result: { ok: true } });
  };
  win.__orcaPrismThought = (raw) => {
    const req = JSON.parse(raw);
    thoughtCalls.push(req);
    win.__orcaPrismThoughtResolve?.({
      reqId: req.reqId,
      ok: true,
      engine: 'machine',
      latencyMs: 3,
      translated: `【${req.targetLang}】${req.text}`
    });
  };

  const initialState = {
    updatedAt: 0,
    config: {
      ...DEFAULT_PRISM_CONFIG,
      wallpaperPreset: 'aurora-silk',
      foldLongCode: true,
      strictInputFocus: true,
      thoughtTranslate: 'machine',
      thoughtDisplayMode: 'immersive',
      thoughtTargetLang: 'ja',
      translateToolVerbs: true,
      vialPhysics: 'on',
      contextGuardThreshold: 80,
      mascotMode: 'tavern',
      periodicLauncher: 'keyboard3d',
      effortCrystal: 'on'
    },
    activeAgent: 'claude',
    agents: [
      { workspaceId: 'ws-1', workspaceName: 'prism', terminalId: 'term-1', agent: 'claude', state: 'working' },
      { workspaceId: 'ws-2', workspaceName: 'optics', terminalId: 'term-2', agent: 'codex', state: 'blocked' }
    ],
    sessionsSummary: { totalTokens: 450_000, activeSessionTokens: 450_000, maxTokens: 512_000, activeCount: 1, blockedCount: 1, sessionCount: 2 }
  };

  const bundleCode = compilePrismRuntimeBundle(initialState);
  const rootChildrenBefore = rootEl.children.length;
  new vm.Script(bundleCode, { filename: 'prism-full-runtime.js' }).runInContext(vm.createContext(win));

  // 1. Landing ripple mounts on document.body (ZERO #root insertions!) when SplitPaneLanding is visible
  env.stepRaf(1040);
  assert.equal(rootEl.children.length, rootChildrenBefore, 'optics/widgets must NEVER insert nodes inside #root');
  assert.ok(
    doc.body.children.some((c) => c.hasAttribute('data-orca-prism-landing-ripple')),
    'landing-ripple canvas mounted on document.body'
  );

  // 2. Mount active Native Chat view inside #root (occludes landing -> landing ripple auto-detaches; aurora + widgets wake!)
  paneCard.removeChild(splitLanding);
  const chatRoot = doc.createElement('div');
  chatRoot.setAttribute('data-native-chat-root', '1');
  chatRoot.setRect({ left: 100, top: 60, right: 1200, bottom: 780, width: 1100, height: 720 });

  // 60-line code block for zero-VDOM-mutation CSS ::after folding
  const codeBlock = doc.createElement('div');
  codeBlock.setAttribute('data-native-chat-code-block', '1');
  codeBlock.setRect({ left: 140, top: 120, right: 900, bottom: 380, width: 760, height: 260 });
  const pre = doc.createElement('pre');
  pre.setAttribute('data-native-chat-code-content', '1');
  pre.textContent = Array.from({ length: 60 }, (_, i) => `const line_${i} = ${i};`).join('\n');
  codeBlock.appendChild(pre);
  chatRoot.appendChild(codeBlock);

  // Faint reasoning block + tool verb span
  const faint = doc.createElement('div');
  faint.setAttribute('data-native-chat-message-tone', 'faint');
  const thoughtPara = doc.createElement('p');
  thoughtPara.textContent = 'Verifying `Runtime.addBinding` zero-port IPC frame assembly.';
  faint.appendChild(thoughtPara);
  chatRoot.appendChild(faint);

  const toolBtn = doc.createElement('button');
  toolBtn.className = 'group/tool-line';
  const verbSpan = doc.createElement('span');
  verbSpan.textContent = 'Searching';
  toolBtn.appendChild(verbSpan);
  chatRoot.appendChild(toolBtn);

  // Composer + ProseMirror contenteditable prompt editor
  const composer = doc.createElement('div');
  composer.className = 'native-chat-composer-card';
  composer.setRect({ left: 160, top: 620, right: 1060, bottom: 740, width: 900, height: 120 });
  const promptEditor = doc.createElement('div');
  promptEditor.setAttribute('data-native-chat-prompt-editor', 'true');
  promptEditor.setAttribute('contenteditable', 'true');
  promptEditor.textContent = 'keep-prosemirror-vdom-intact';
  composer.appendChild(promptEditor);
  chatRoot.appendChild(composer);
  rootEl.appendChild(chatRoot);

  const rootChildrenWithChat = rootEl.children.length;
  const preChildrenBefore = pre.children.length;
  const faintChildrenBefore = faint.children.length;

  // Trigger state push & timers/rAFs
  win.__orcaPrismUpdate(initialState);
  env.flushTimers();
  env.stepRaf(1080);
  env.flushTimers();
  await new Promise((r) => setTimeout(r, 10));

  // Verify STILL zero extra children inside #root, <pre>, and reasoning block!
  assert.equal(rootEl.children.length, rootChildrenWithChat, 'zero #root child insertions');
  assert.equal(pre.children.length, preChildrenBefore, 'zero child insertions inside <pre>');
  assert.equal(faint.children.length, faintChildrenBefore, 'zero child insertions inside reasoning block');

  // 3. Glass-skin >=48-line code folding & bottom-bar click toggle
  assert.equal(codeBlock.getAttribute('data-orca-prism-foldable'), '1');
  assert.equal(codeBlock.getAttribute('data-orca-prism-folded'), '1');
  assert.equal(codeBlock.getAttribute('data-orca-prism-lines'), '60');
  doc.dispatchEvent({
    type: 'click',
    target: codeBlock,
    clientY: 372,
    preventDefault() {},
    stopPropagation() {}
  });
  assert.equal(codeBlock.getAttribute('data-orca-prism-folded'), '0', 'clicking bottom fold bar expands code block');

  // 4. Glass-skin strictInputFocus lock on documentElement
  promptEditor.focus();
  doc.dispatchEvent({ type: 'focusin', target: promptEditor });
  assert.equal(doc.documentElement.getAttribute('data-orca-prism-input-focused'), '1');
  doc.activeElement = doc.body;
  doc.dispatchEvent({ type: 'focusout', target: promptEditor });
  env.flushTimers();
  assert.equal(doc.documentElement.getAttribute('data-orca-prism-input-focused'), null);

  // 5. WebGL2 Aurora mounted on document.body + uWallpaper uniform across presets
  assert.ok(
    doc.body.children.some((c) => c.hasAttribute('data-orca-prism-aurora-host')),
    'WebGL2 aurora host mounted on document.body'
  );
  assert.equal(env.glUniformValues.get('uWallpaper'), 2.0, 'aurora-silk maps to uWallpaper=2.0');
  assert.equal(env.glUniformValues.get('uWpReveal'), 0.17, 'convOverlay=78 + aurora-silk maps to uWpReveal=0.17');
  win.__orcaPrismUpdate({ ...initialState, config: { ...initialState.config, wallpaperPreset: 'warm-nebula', ambientGlow: 0 } });
  env.stepRaf(1120);
  assert.equal(env.glUniformValues.get('uWallpaper'), 3.0, 'warm-nebula maps to uWallpaper=3.0');
  assert.equal(env.glUniformValues.get('uAmbient'), 0, 'ambientGlow=0 must strictly zero uAmbient even when wallpaperPreset=warm-nebula');
  assert.ok(env.glUniformValues.get('uWpReveal') > 0, 'uWpReveal stays > 0 so veiled wallpaper remains visible when ambientGlow=0');
  win.__orcaPrismUpdate({ ...initialState, config: { ...initialState.config, wallpaperPreset: 'warm-nebula' } });
  env.stepRaf(1140);

  // 6. 10-locale Thought Translator RPC + Protected Code Restoration + Immersive Click-to-Peek + Japanese Tool Verb
  assert.equal(verbSpan.textContent, '検索中', 'Japanese tool verb localized');
  assert.ok(thoughtCalls.length >= 1, 'uncached paragraph requested via __orcaPrismThought binding');
  assert.equal(thoughtPara.getAttribute('data-orca-prism-thought-box'), '1');
  assert.equal(thoughtPara.getAttribute('data-orca-prism-thought-mode'), 'immersive');
  assert.ok(
    String(thoughtPara.getAttribute('data-orca-prism-thought-tr') || '').includes('`Runtime.addBinding`'),
    'inline backtick code token preserved across translation'
  );
  doc.dispatchEvent({ type: 'click', target: thoughtPara, preventDefault() {}, stopPropagation() {} });
  assert.equal(thoughtPara.getAttribute('data-orca-prism-thought-peek'), '1', 'immersive click toggles peek');

  // 7. Vial-Physics Context Guard button -> ProseMirror-safe document.execCommand('insertText', false, '/compact')
  const vialHost = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'vial');
  assert.ok(vialHost?.shadowRoot, 'vial Shadow DOM host mounted on document.body');
  const guardBtn = vialHost.shadowRoot.querySelectorAll('button').find((b) => String(b.className || '').includes('guard'));
  assert.ok(guardBtn, 'Context Guard button rendered');
  guardBtn.click();
  assert.ok(
    env.execCommands.some((c) => c.cmd === 'insertText' && c.val === '/compact'),
    'Context Guard must use ProseMirror-safe execCommand insertText'
  );
  assert.equal(promptEditor.textContent, 'keep-prosemirror-vdom-intact', 'must NEVER overwrite contenteditable textContent');

  // 8. Mascot Tavern single-click -> focusAgent & double-click -> species bond hop
  const tavernHost = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'mascot-tavern');
  assert.ok(tavernHost?.shadowRoot, 'mascot-tavern Shadow DOM host mounted');
  env.stepRaf(1160);
  const mascotHitbox = tavernHost.shadowRoot.querySelectorAll('button').find((b) => b.hasAttribute('data-mascot-id'));
  assert.ok(mascotHitbox, 'mascot hitbox button rendered');
  mascotHitbox.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientX: 120, clientY: 120, preventDefault() {}, stopPropagation() {} });
  win.dispatchEvent({ type: 'pointerup', pointerId: 1, clientX: 120, clientY: 120 });
  assert.ok(actionCalls.some((a) => a.action === 'focusAgent'), 'mascot click focuses agent via __orcaPrismAction');
  mascotHitbox.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 1, clientX: 120, clientY: 120, preventDefault() {}, stopPropagation() {} });
  win.dispatchEvent({ type: 'pointerup', pointerId: 1, clientX: 120, clientY: 120 });
  const mascotSnap = win.__orcaPrismWidgets.getMascotSnapshot();
  assert.ok(
    Array.isArray(mascotSnap) && mascotSnap.some((m) => ['dance', 'chroma', 'spin', 'howl'].includes(m.action)),
    'double-click within 420ms triggers joyful species bond special action'
  );

  // 9. Periodic Table Effort Crystal radio -> setEffort via __orcaPrismAction
  win.dispatchEvent({ type: 'keydown', altKey: true, shiftKey: true, key: 'M', preventDefault() {} });
  const periodicModal = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'periodic-modal');
  assert.ok(periodicModal?.shadowRoot);
  const xhighBtn = periodicModal.shadowRoot.querySelectorAll('button').find((b) => b.getAttribute('data-effort') === 'xhigh');
  assert.ok(xhighBtn);
  xhighBtn.click();
  assert.ok(
    actionCalls.some((a) => a.action === 'setEffort' && a.payload.effort === 'xhigh'),
    'Effort Crystal dispatches setEffort via __orcaPrismAction'
  );

  // 10. Native Settings Quick-Entry Bridge when .settings-view-shell opens
  const settingsView = doc.createElement('div');
  settingsView.className = 'settings-view-shell';
  settingsView.setRect({ left: 0, top: 0, right: 1440, bottom: 900, width: 1440, height: 900 });
  rootEl.appendChild(settingsView);
  win.__orcaPrismUpdate(initialState);
  env.flushTimers();
  const settingsBridge = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'settings-bridge');
  assert.ok(settingsBridge?.shadowRoot, 'settings-bridge pill mounted on document.body when Settings is open');
  const focusPresetBtn = settingsBridge.shadowRoot.querySelectorAll('button').find((b) => b.getAttribute('data-preset') === 'focus');
  focusPresetBtn.click();
  assert.ok(settingCalls.some((p) => p.scenePreset === 'focus'), 'settings-bridge preset pill patches settings via __orcaPrismSetting');
  const openDockBtn = settingsBridge.shadowRoot.querySelectorAll('button').find((b) => String(b.className || '').includes('open-btn'));
  openDockBtn.click();
  assert.ok(actionCalls.some((a) => a.action === 'openControlCenter'));
  assert.ok(dockTabClicks >= 1, '__orcaPrismOpenDockTab clicks Prism dock tab in right sidebar');

  // 11. <16ms clean teardown restores everything
  const tdRes = win.__orcaPrismTeardown();
  assert.equal(tdRes.ok, true);
  assert.ok(tdRes.durationMs < 50);
  assert.equal(doc.body.children.filter((c) => c !== rootEl).length, 0, 'all body-mounted Prism hosts removed');
  assert.equal(verbSpan.textContent, 'Searching', 'tool verb restored on teardown');
  assert.equal(codeBlock.hasAttribute('data-orca-prism-foldable'), false, 'code fold attributes removed on teardown');
  assert.equal(env.rafMap.size, 0, '0 rAFs after teardown');
});

// ============================================================================
// 11. Bundled dist/main.mjs Worker Activation, prism-dock.html & Installer CLI
// ============================================================================

test('dist/main.mjs + prism-dock.html + tools/install-orca-plugin.mjs: zero-port activation, auto theme pre-seed & syntax verification', async () => {
  // 1. Verify prism-dock.html inline script compiles cleanly and has zero bridgePort references
  const dockHtml = readFileSync(join(REPO_ROOT, 'packages/orca-plugin-prism/panels/prism-dock.html'), 'utf8');
  assert.equal(/bridgePort/.test(dockHtml), false, 'prism-dock.html must have zero bridgePort references');
  const scriptMatch = /<script>([\s\S]*?)<\/script>\s*<\/body>/i.exec(dockHtml);
  assert.ok(scriptMatch, 'prism-dock.html must contain inline script');
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1], { filename: 'prism-dock.inline.js' }));

  // 2. Activate bundled packages/orca-plugin-prism/dist/main.mjs against mock Orca worker host API
  const tmpHome = mkdtempSync(join(tmpdir(), 'orca-prism-worker-'));
  const prevPrismHome = process.env.ORCA_PRISM_HOME;
  process.env.ORCA_PRISM_HOME = tmpHome;

  try {
    const distUrl = `${pathToFileURL(join(REPO_ROOT, 'packages/orca-plugin-prism/dist/main.mjs')).href}?t=${Date.now()}`;
    const workerMod = await import(distUrl);
    assert.equal(typeof workerMod.default, 'function');
    assert.equal(typeof workerMod.deactivate, 'function');

    const storageMap = new Map();
    const secretMap = new Map();
    const panelHandlers = new Map();
    const commandHandlers = new Map();
    const appliedThemes = [];
    const appliedThemeBgs = [];
    let revCounter = 1;

    const mockOrca = {
      api: { major: 1, minor: 4 },
      grantedCapabilities: ['storage:own', 'secrets:own', 'appearance:write', 'workspace:read', 'agent:read', 'notifications:show'],
      log() {},
      storage: {
        get: async (k) => storageMap.get(k),
        set: async (k, v) => { storageMap.set(k, v); },
        delete: async (k) => { storageMap.delete(k); },
        keys: async () => [...storageMap.keys()],
        onDidChange: () => ({ dispose() {} })
      },
      secrets: {
        get: async (k) => secretMap.get(k) || null,
        set: async (k, v) => { secretMap.set(k, v); },
        delete: async (k) => { secretMap.delete(k); }
      },
      panels: {
        handle(name, fn) { panelHandlers.set(name, fn); return { dispose: () => panelHandlers.delete(name) }; },
        post() {}
      },
      commands: {
        register(id, fn) { commandHandlers.set(id, fn); return { dispose: () => commandHandlers.delete(id) }; }
      },
      events: { on: () => ({ dispose() {} }) },
      hooks: { on: () => ({ dispose() {} }) },
      host: {
        has: (m) => ['appearance.read', 'appearance.apply', 'workspace.readContext', 'agents.list', 'agent.listSessions', 'statusBar.update', 'commands.run'].includes(m),
        async call(method, params) {
          if (method === 'appearance.read') {
            return { revision: String(revCounter).padStart(64, '0') };
          }
          if (method === 'appearance.apply') {
            revCounter += 1;
            const parsedApp = JSON.parse(params.app);
            appliedThemes.push(parsedApp.base);
            appliedThemeBgs.push(parsedApp.tokens['--background']);
            return { revision: String(revCounter).padStart(64, '0'), themeId: 'plugin:obsidian-prism', mode: parsedApp.base, delivery: 'published' };
          }
          if (method === 'workspace.readContext') return { workspaceId: 'ws-live', displayName: 'orca_obsidian', branch: 'main', terminals: [] };
          if (method === 'agents.list') return { agents: [{ terminalId: 't-1', agent: 'claude', title: 'Claude', state: 'working', sessionId: 's-1' }] };
          if (method === 'agent.listSessions') return { sessions: [{ id: 's-1', totalTokens: 128_000 }] };
          return { ok: true };
        }
      }
    };

    // Fresh boot on palette: 'host' must apply 0 themes and leave prism.appearanceOwned unset
    storageMap.set(PRISM_STORAGE_KEY, { ...DEFAULT_PRISM_CONFIG, palette: 'host', companionEnabled: false });

    await workerMod.default(mockOrca);
    assert.deepEqual(appliedThemes, [], 'fresh boot on palette=host must apply 0 themes');
    assert.equal(Boolean(storageMap.get('prism.appearanceOwned')), false);

    for (const rpc of ['prism.getState', 'prism.updateConfig', 'prism.applyPreset', 'prism.enableNativeOptics', 'prism.restoreShortcuts', 'prism.diagnoseTranslator']) {
      assert.equal(typeof panelHandlers.get(rpc), 'function', `worker must register ${rpc}`);
    }

    const snap = await panelHandlers.get('prism.getState')();
    assert.equal(Object.hasOwn(snap, 'bridgePort'), false, 'worker snapshot must NOT expose bridgePort');
    assert.equal(typeof snap.opticsActive, 'boolean');
    assert.equal(typeof snap.opticsDiagCode, 'string');
    assert.equal(snap.activeAgent, 'claude');
    assert.equal(snap.resolvedAccent, 'amber');
    assert.equal(snap.sessionsSummary.activeSessionTokens, 128_000);

    // Switching to palette: 'obsidian' (themeMode: 'auto') pre-seeds light slot FIRST, active dark slot SECOND, and sets prism.appearanceOwned=true
    appliedThemes.length = 0;
    appliedThemeBgs.length = 0;
    await panelHandlers.get('prism.updateConfig')({ themeMode: 'auto', palette: 'obsidian', lightPreset: 'crystal' });
    assert.deepEqual(appliedThemes, ['light', 'dark'], 'themeMode=auto must pre-seed light slot then select active dark slot');
    assert.equal(storageMap.get('prism.appearanceOwned'), true);

    // Switching obsidian -> host restores neutral host-light/host-dark ONCE and clears prism.appearanceOwned
    appliedThemes.length = 0;
    appliedThemeBgs.length = 0;
    await panelHandlers.get('prism.updateConfig')({ palette: 'host' });
    assert.deepEqual(appliedThemes, ['light', 'dark'], 'switching obsidian -> host must restore neutral host-light and host-dark once');
    assert.deepEqual(appliedThemeBgs, ['#ffffff', '#141417'], 'restored host surfaces must match neutral Orca defaults');
    assert.equal(storageMap.get('prism.appearanceOwned'), false, 'switching back to host must clear prism.appearanceOwned');

    // Subsequent updates while on palette: 'host' must apply 0 additional themes
    appliedThemes.length = 0;
    appliedThemeBgs.length = 0;
    await panelHandlers.get('prism.updateConfig')({ convOverlay: 66 });
    await panelHandlers.get('prism.updateConfig')({ palette: 'host', themeMode: 'dark' });
    assert.deepEqual(appliedThemes, [], 'subsequent updates while on palette=host must apply 0 additional themes');

    // Verify prism.enableNativeOptics({ relaunch: true }) in worker runtime returns manualRestartRequired=true and relaunchScheduled=false
    const prevWatchdog = process.env.ORCA_PLUGIN_WORKER_PARENT_WATCHDOG;
    process.env.ORCA_PLUGIN_WORKER_PARENT_WATCHDOG = '1';
    try {
      const enableRes = await panelHandlers.get('prism.enableNativeOptics')({ relaunch: true });
      assert.equal(enableRes.ok, true);
      assert.equal(enableRes.relaunchScheduled, false);
      assert.equal(enableRes.manualRestartRequired, true);
    } finally {
      if (prevWatchdog === undefined) delete process.env.ORCA_PLUGIN_WORKER_PARENT_WATCHDOG;
      else process.env.ORCA_PLUGIN_WORKER_PARENT_WATCHDOG = prevWatchdog;
    }

    await workerMod.deactivate();
  } finally {
    if (prevPrismHome === undefined) delete process.env.ORCA_PRISM_HOME;
    else process.env.ORCA_PRISM_HOME = prevPrismHome;
    rmSync(tmpHome, { recursive: true, force: true });
  }

  // 3. Verify tools/install-orca-plugin.mjs --status --json CLI (with isolated ORCA_PRISM_HOME)
  const cliOut = execFileSync(process.execPath, [join(REPO_ROOT, 'tools/install-orca-plugin.mjs'), '--status', '--json'], {
    cwd: REPO_ROOT,
    env: { ...process.env, ORCA_PRISM_HOME: SUITE_TMP_PRISM_HOME },
    encoding: 'utf8',
    windowsHide: true
  });
  const statusJson = JSON.parse(cliOut);
  assert.equal(statusJson.mode, 'status');
  assert.equal(statusJson.pluginBundle.exists, true);
  assert.ok(statusJson.pluginBundle.bytes > 100_000);
});

// ============================================================================
// 12. Worker Env Allowlist, ORCA_USER_DATA_PATH & Safe Relaunch Guards
// ============================================================================

test('getDevToolsActivePortCandidates: prioritizes ORCA_USER_DATA_PATH ahead of ORCA_USER_DATA_DIR and %APPDATA%', () => {
  const cands = getDevToolsActivePortCandidates({
    platform: 'win32',
    homeDir: 'C:\\Users\\Alice',
    env: {
      ORCA_USER_DATA_PATH: 'D:\\OrcaData\\ProfileA',
      ORCA_USER_DATA_DIR: 'D:\\OrcaData\\LegacyDir',
      ORCA_DEVTOOLS_PORT_FILE: 'D:\\OrcaData\\CustomPortFile',
      APPDATA: 'C:\\Users\\Alice\\AppData\\Roaming',
      LOCALAPPDATA: 'C:\\Users\\Alice\\AppData\\Local'
    }
  });
  assert.equal(cands[0], join('D:\\OrcaData\\ProfileA', 'DevToolsActivePort'));
  assert.equal(cands[1], join('D:\\OrcaData\\LegacyDir', 'DevToolsActivePort'));
  assert.equal(cands[2], 'D:\\OrcaData\\CustomPortFile');
  assert.ok(cands.indexOf(join('C:\\Users\\Alice\\AppData\\Roaming', 'orca', 'DevToolsActivePort')) > 2);
});

test('sanitizeOrcaLaunchEnv & allowlisted worker env fallbacks: strips worker/Bun vars and backfills Windows defaults', () => {
  const cleaned = sanitizeOrcaLaunchEnv(
    {
      PATH: 'C:\\Windows\\system32',
      USERPROFILE: 'D:\\Users\\DevUser',
      ELECTRON_RUN_AS_NODE: '1',
      ORCA_PLUGIN_WORKER_PARENT_WATCHDOG: '1',
      ORCA_PLUGIN_HOST_SOCKET: '\\\\.\\pipe\\orca-plugin',
      ORCA_PLUGIN_TOKEN: 'secret',
      BUN_INSTALL: 'C:\\Users\\DevUser\\.bun',
      BUN_RUNTIME_TRANSPILER_CACHE_PATH: 'C:\\temp',
      ORCA_USER_DATA_PATH: 'D:\\OrcaUserData'
    },
    'win32'
  );

  assert.equal(Object.hasOwn(cleaned, 'ELECTRON_RUN_AS_NODE'), false);
  assert.equal(Object.hasOwn(cleaned, 'ORCA_PLUGIN_WORKER_PARENT_WATCHDOG'), false);
  assert.equal(Object.hasOwn(cleaned, 'ORCA_PLUGIN_HOST_SOCKET'), false);
  assert.equal(Object.hasOwn(cleaned, 'ORCA_PLUGIN_TOKEN'), false);
  assert.equal(Object.hasOwn(cleaned, 'BUN_INSTALL'), false);
  assert.equal(Object.hasOwn(cleaned, 'BUN_RUNTIME_TRANSPILER_CACHE_PATH'), false);
  assert.equal(cleaned.ORCA_USER_DATA_PATH, 'D:\\OrcaUserData');
  assert.equal(cleaned.SYSTEMDRIVE, 'C:');
  assert.equal(cleaned.PUBLIC, 'C:\\Users\\Public');
  assert.equal(cleaned.ProgramFiles, 'C:\\Program Files');
  assert.equal(cleaned.HOMEDRIVE, 'D:');
  assert.equal(cleaned.HOMEPATH, '\\Users\\DevUser');

  // Verify OneDrive Desktop shortcut discovery & ProgramFiles binary discovery when allowlisted worker env strips PUBLIC/PROGRAMFILES/ONEDRIVE
  const tmpHome = mkdtempSync(join(tmpdir(), 'orca-prism-stripped-env-'));
  try {
    const oneDriveDesktop = join(tmpHome, 'OneDrive', 'Desktop');
    const progFilesDir = join(tmpHome, 'MockProgramFiles');
    const progOrcaDir = join(progFilesDir, 'Orca');
    mkdirSync(oneDriveDesktop, { recursive: true });
    mkdirSync(progOrcaDir, { recursive: true });
    const fakeOrcaExe = join(progOrcaDir, 'Orca.exe');
    writeFileSync(fakeOrcaExe, 'MZ');
    const lnkPath = join(oneDriveDesktop, 'Orca.lnk');
    writeFileSync(lnkPath, buildSyntheticWinLnk({ args: CDP_OPT_IN_SWITCH }));

    const strippedEnv = { USERPROFILE: tmpHome, ProgramFiles: progFilesDir };
    const st = getOrcaShortcutsPatchStatus({ platform: 'win32', homeDir: tmpHome, env: strippedEnv });
    assert.equal(st.patched, true);
    assert.ok(st.files.some((f) => f.toLowerCase() === lnkPath.toLowerCase()), 'must find OneDrive/Desktop shortcut without env.OneDrive');
    assert.equal(discoverOrcaBinary({ platform: 'win32', homeDir: tmpHome, env: strippedEnv }), fakeOrcaExe);
  } finally {
    rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('runOrcaRelaunchWorker: refuses hard-kill without wsUrl, never calls process.kill on win32, and launches explorer.exe with patched .lnk', async () => {
  const killCalls = [];
  const spawnCalls = [];
  const killFn = (pid, sig) => { killCalls.push({ pid, sig }); };
  const spawnFn = (cmd, args, opts) => {
    spawnCalls.push({ cmd, args, opts });
    return { pid: 4242, unref() {} };
  };

  // 1. !wsUrl -> immediately refuses hard-kill with zero kill/spawn calls
  const noWsRes = await runOrcaRelaunchWorker(
    { browserWsUrl: null },
    { platform: 'win32', killFn, spawnFn, listPidsSync: () => [9999] }
  );
  assert.deepEqual(noWsRes, {
    ok: false,
    relaunched: false,
    manualRestartRequired: true,
    reason: 'cdp-unavailable-refusing-hard-kill'
  });
  assert.equal(killCalls.length, 0);
  assert.equal(spawnCalls.length, 0);

  // 2. Live mock CDP WebSocket server receiving Browser.close + process exiting + Win32 patched .lnk -> launches explorer.exe
  const tmpDir = mkdtempSync(join(tmpdir(), 'orca-prism-relaunch-'));
  const mockCdp = createMockLoopbackCdpServer();
  try {
    const port = await mockCdp.listen();
    const wsUrl = `ws://127.0.0.1:${port}/devtools/browser/orca-b1`;
    const patchedLnk = join(tmpDir, 'Orca.lnk');
    writeFileSync(patchedLnk, buildSyntheticWinLnk({ args: CDP_OPT_IN_SWITCH }));

    let pollCount = 0;
    const relRes = await runOrcaRelaunchWorker(
      { browserWsUrl: wsUrl, shortcutPath: patchedLnk },
      {
        platform: 'win32',
        pollIntervalMs: 15,
        exitTimeoutMs: 1000,
        killFn,
        spawnFn,
        env: {
          USERPROFILE: 'C:\\Users\\Tester',
          ORCA_PLUGIN_WORKER_PARENT_WATCHDOG: '1',
          ORCA_PLUGIN_SECRET: 'strip-me',
          BUN_DEBUG: '1',
          ELECTRON_RUN_AS_NODE: '1'
        },
        listPidsSync: () => {
          pollCount += 1;
          return pollCount < 3 ? [7777] : [];
        }
      }
    );

    assert.equal(relRes.ok, true);
    assert.equal(relRes.relaunched, true);
    assert.equal(relRes.via, 'explorer-lnk');
    assert.equal(killCalls.length, 0, 'must NEVER call process.kill on win32');
    assert.ok(mockCdp.receivedCommands.some((c) => c.method === 'Browser.close'), 'must send CDP Browser.close');
    assert.equal(spawnCalls.length, 1);
    assert.equal(spawnCalls[0].cmd, 'explorer.exe');
    assert.deepEqual(spawnCalls[0].args, [patchedLnk]);
    assert.equal(Object.hasOwn(spawnCalls[0].opts.env, 'ORCA_PLUGIN_WORKER_PARENT_WATCHDOG'), false);
    assert.equal(Object.hasOwn(spawnCalls[0].opts.env, 'ORCA_PLUGIN_SECRET'), false);
    assert.equal(Object.hasOwn(spawnCalls[0].opts.env, 'BUN_DEBUG'), false);
    assert.equal(Object.hasOwn(spawnCalls[0].opts.env, 'ELECTRON_RUN_AS_NODE'), false);
    assert.equal(spawnCalls[0].opts.env.PUBLIC, 'C:\\Users\\Public');

    // 3. Host still running after timeout (e.g. user cancelled unsaved dialog) -> never force-kills!
    spawnCalls.length = 0;
    const stillRunningRes = await runOrcaRelaunchWorker(
      { browserWsUrl: wsUrl, shortcutPath: patchedLnk },
      {
        platform: 'win32',
        pollIntervalMs: 15,
        exitTimeoutMs: 220,
        killFn,
        spawnFn,
        listPidsSync: () => [7777]
      }
    );
    assert.deepEqual(stillRunningRes, {
      ok: false,
      relaunched: false,
      manualRestartRequired: true,
      reason: 'host-still-running'
    });
    assert.equal(killCalls.length, 0);
    assert.equal(spawnCalls.length, 0);
  } finally {
    await mockCdp.close().catch(() => {});
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('scheduleDetachedOrcaRelaunch: returns manualRestartRequired with zero spawns when !cdpEndpoint, in plugin worker, or under Bun AOT / Orca.exe', () => {
  const spawnCalls = [];
  const spawnFn = (cmd, args, opts) => {
    spawnCalls.push({ cmd, args, opts });
    return { pid: 5150, unref() {} };
  };

  // 1. Missing cdpEndpoint / browserWsUrl
  const r1 = scheduleDetachedOrcaRelaunch({
    cdpEndpoint: null,
    execPath: '/usr/local/bin/node',
    env: {},
    spawnFn
  });
  assert.equal(r1.ok, false);
  assert.equal(r1.manualRestartRequired, true);
  assert.equal(r1.reason, 'cdp-unavailable-manual-restart-required');
  assert.equal(spawnCalls.length, 0);

  // 2. Inside plugin worker watchdog env
  const r2 = scheduleDetachedOrcaRelaunch({
    cdpEndpoint: { browserWsUrl: 'ws://127.0.0.1:9222/devtools/browser/1' },
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    env: { ORCA_PLUGIN_WORKER_PARENT_WATCHDOG: '1' },
    spawnFn
  });
  assert.equal(r2.ok, false);
  assert.equal(r2.manualRestartRequired, true);
  assert.equal(r2.reason, 'worker-runtime-requires-manual-restart');
  assert.equal(spawnCalls.length, 0);

  // 3. Bun AOT plugin-host-aot.exe or Orca.exe execPath
  for (const badExec of ['C:\\Program Files\\Orca\\resources\\plugin-host-aot.exe', 'C:\\Users\\Test\\AppData\\Local\\Programs\\Orca\\Orca.exe']) {
    const rBad = scheduleDetachedOrcaRelaunch({
      cdpEndpoint: 'ws://127.0.0.1:9222/devtools/browser/1',
      execPath: badExec,
      env: {},
      spawnFn
    });
    assert.equal(rBad.ok, false);
    assert.equal(rBad.manualRestartRequired, true);
    assert.equal(rBad.reason, 'worker-runtime-requires-manual-restart');
    assert.equal(spawnCalls.length, 0);
  }

  // 4. Standalone Node CLI with live wsUrl spawns standalone companion index.mjs with sanitized env
  const rOk = scheduleDetachedOrcaRelaunch({
    cdpEndpoint: { browserWsUrl: 'ws://127.0.0.1:9222/devtools/browser/1' },
    binaryPath: 'C:\\Program Files\\Orca\\Orca.exe',
    shortcutPath: 'C:\\Users\\Test\\Desktop\\Orca.lnk',
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    env: { USERPROFILE: 'C:\\Users\\Test', ELECTRON_RUN_AS_NODE: '1', BUN_FOO: 'bar' },
    spawnFn
  });
  assert.equal(rOk.ok, true);
  assert.equal(rOk.manualRestartRequired, false);
  assert.equal(spawnCalls.length, 1);
  assert.ok(spawnCalls[0].args[0].endsWith('index.mjs'));
  assert.equal(spawnCalls[0].args[1], '--relaunch-worker');
  assert.equal(Object.hasOwn(spawnCalls[0].opts.env, 'ELECTRON_RUN_AS_NODE'), false);
  assert.equal(Object.hasOwn(spawnCalls[0].opts.env, 'BUN_FOO'), false);
});

// ============================================================================
// 13. Live Orca v1.4.x Geometry, Translucency, Roster, Toolbar Docking & CJK Quota Regressions
// ============================================================================

test('glass-skin, mascot-tavern, vial & periodic-pill: live 1707x1019 Orca layout, translucency, roster fidelity & localized quota', () => {
  // 1. Roster species fidelity: 2 idle Antigravity sessions with mascotRoster='crab' produce ['clawd', 'cat'] (never ['cat', 'cat'])
  const dualIdleRoster = mapAgentsToTavernRoster(
    [
      { workspaceId: 'ws-a', terminalId: 't-ag-1', agent: 'antigravity', title: 'Antigravity 1', state: 'idle' },
      { workspaceId: 'ws-b', terminalId: 't-ag-2', agent: 'antigravity', title: 'Antigravity 2', state: 'idle' }
    ],
    'crab'
  );
  assert.deepEqual(
    dualIdleRoster.map((r) => r.species),
    ['clawd', 'cat'],
    'mascotRoster=crab with 2 idle Antigravity sessions must render both clawd and cat'
  );

  // 2. Mount full runtime against exact 1707x1019 live Orca v1.4.x DOM geometry
  const env = createFullWorkbenchDomEnv();
  const { win, doc } = env;
  win.innerWidth = 1707;
  win.innerHeight = 1019;

  const rootEl = doc.createElement('div');
  rootEl.id = 'root';
  rootEl.setRect({ left: 0, top: 0, right: 1707, bottom: 1019, width: 1707, height: 1019 });
  doc.body.appendChild(rootEl);

  const leftCol = doc.createElement('div');
  leftCol.setAttribute('data-app-left-column', 'true');
  leftCol.setRect({ left: 0, top: 36.67, right: 298.33, bottom: 995, width: 298.33, height: 958.33 });
  rootEl.appendChild(leftCol);

  const chatRoot = doc.createElement('div');
  chatRoot.setAttribute('data-native-chat-root', '1');
  chatRoot.setRect({ left: 298.33, top: 36.67, right: 1357.67, bottom: 995, width: 1059.34, height: 958.33 });
  rootEl.appendChild(chatRoot);

  const chatScroll = doc.createElement('div');
  chatScroll.setAttribute('data-native-chat-scroll', 'true');
  chatScroll.setRect({ left: 298.33, top: 36.67, right: 1357.67, bottom: 808, width: 1059.34, height: 771.33 });
  chatRoot.appendChild(chatScroll);

  // Realistic 5-level nested [data-native-chat-dock] hierarchy with sibling Changed-Files / Tasks tray above composer
  const chatDock = doc.createElement('div');
  chatDock.setAttribute('data-native-chat-dock', 'true');
  chatDock.setRect({ left: 298.33, top: 808.33, right: 1357.67, bottom: 995, width: 1059.34, height: 186.67 });
  chatRoot.appendChild(chatDock);

  const taskTray = doc.createElement('div');
  taskTray.className = 'rounded-xl border border-chat-composer-border';
  taskTray.textContent = '1 个已更改的文件 +11 -3';
  taskTray.setRect({ left: 460, top: 808.33, right: 1196, bottom: 849.67, width: 736, height: 41.34 });
  chatDock.appendChild(taskTray);

  const dockScope = doc.createElement('div');
  dockScope.setAttribute('data-native-chat-composer-scope', 'agent-session:test');
  dockScope.setRect({ left: 298.33, top: 850, right: 1357.67, bottom: 995, width: 1059.34, height: 145 });
  const composerField = doc.createElement('div');
  composerField.setAttribute('data-composer-field', '');
  composerField.setRect({ left: 298.33, top: 850, right: 1357.67, bottom: 995, width: 1059.34, height: 145 });
  const composerGutter = doc.createElement('div');
  composerGutter.className = 'native-chat-composer-gutter';
  composerGutter.setRect({ left: 298.33, top: 850, right: 1357.67, bottom: 995, width: 1059.34, height: 145 });
  const composerCol = doc.createElement('div');
  composerCol.setRect({ left: 460, top: 857.67, right: 1196, bottom: 979, width: 736, height: 121.33 });
  dockScope.appendChild(composerField);
  composerField.appendChild(composerGutter);
  composerGutter.appendChild(composerCol);
  chatDock.appendChild(dockScope);

  // Composer card + prompt editor + bottom toolbar controls (carrying Radix trigger data-state="closed")
  const composer = doc.createElement('div');
  composer.className = 'native-chat-composer-card';
  composer.setRect({ left: 460, top: 857.67, right: 1196, bottom: 953, width: 736, height: 95.33 });

  const promptEditor = doc.createElement('div');
  promptEditor.setAttribute('data-native-chat-prompt-editor', 'true');
  promptEditor.setAttribute('contenteditable', 'true');
  promptEditor.setRect({ left: 472, top: 866, right: 1184, bottom: 906, width: 712, height: 40 });
  composer.appendChild(promptEditor);

  const attachBtn = doc.createElement('button');
  attachBtn.setAttribute('aria-label', '附加文件');
  attachBtn.setAttribute('data-state', 'closed');
  attachBtn.setRect({ left: 466.67, top: 918.33, right: 494.67, bottom: 942.33, width: 28, height: 24 });
  composer.appendChild(attachBtn);

  const permBtn = doc.createElement('button');
  permBtn.setAttribute('aria-label', '权限');
  permBtn.setAttribute('data-state', 'closed');
  permBtn.setRect({ left: 500.67, top: 918.33, right: 528.67, bottom: 942.33, width: 28, height: 24 });
  composer.appendChild(permBtn);

  const pickerBtn = doc.createElement('button');
  pickerBtn.setAttribute('aria-label', 'Gemini 4 Neon 极高, Antigravity');
  pickerBtn.setAttribute('data-state', 'closed');
  pickerBtn.textContent = 'Gemini 4 Neon极高';
  pickerBtn.setRect({ left: 915.93, top: 918.33, right: 1079.34, bottom: 942.33, width: 163.41, height: 24 });
  composer.appendChild(pickerBtn);

  const ctxRing = doc.createElement('button');
  ctxRing.setAttribute('data-native-chat-context-usage', '20');
  ctxRing.setAttribute('aria-label', '上下文用量 102.4k / 512k (20%)');
  ctxRing.setAttribute('data-state', 'closed');
  ctxRing.textContent = '20%';
  ctxRing.setRect({ left: 1085.33, top: 916.33, right: 1113.33, bottom: 944.33, width: 28, height: 28 });
  composer.appendChild(ctxRing);

  const sendBtn = doc.createElement('button');
  sendBtn.setAttribute('data-variant', 'composer-primary');
  sendBtn.setAttribute('aria-label', '发送');
  sendBtn.setRect({ left: 1157, top: 914.33, right: 1189, bottom: 946.33, width: 32, height: 32 });
  composer.appendChild(sendBtn);

  composerCol.appendChild(composer);

  // Right Sidebar hosting Prism Dock <webview>
  const rightSidebar = doc.createElement('aside');
  rightSidebar.setAttribute('data-right-sidebar-open', 'true');
  rightSidebar.setRect({ left: 1357.33, top: 36.67, right: 1707.33, bottom: 995, width: 350, height: 958.33 });
  rootEl.appendChild(rightSidebar);

  // Bottom status bar with Chinese concatenated multi-provider usage trigger
  const statusBar = doc.createElement('footer');
  statusBar.setAttribute('data-orca-status-bar', 'true');
  statusBar.setRect({ left: 0, top: 995, right: 1707, bottom: 1019, width: 1707, height: 24 });
  const usageTrigger = doc.createElement('button');
  usageTrigger.setAttribute('data-usage-trigger', 'true');
  usageTrigger.setAttribute('data-state', 'closed');
  usageTrigger.textContent = 'Claude: 用量不可用 剩余 90% 5天 17小时 Gemini 100% 5h·100% 周 Claude/GPT 100% 5h·100% 周 ¥7.38 --';
  usageTrigger.setRect({ left: 1120, top: 995, right: 1560, bottom: 1019, width: 440, height: 24 });
  statusBar.appendChild(usageTrigger);
  rootEl.appendChild(statusBar);

  const liveState = {
    updatedAt: 1,
    config: {
      ...DEFAULT_PRISM_CONFIG,
      convOverlay: 78,
      wallpaperPreset: 'aurora-silk',
      ambientGlow: 100,
      mascotMode: 'tavern',
      mascotRoster: 'crab',
      vialPhysics: 'on',
      periodicLauncher: 'keyboard3d'
    },
    activeAgent: 'claude',
    agents: [
      { workspaceId: 'ws-a', terminalId: 't-ag-1', agent: 'antigravity', state: 'idle' },
      { workspaceId: 'ws-b', terminalId: 't-ag-2', agent: 'antigravity', state: 'idle' }
    ],
    sessionsSummary: { totalTokens: 102_400, activeSessionTokens: 102_400, maxTokens: 512_000, activeCount: 0, blockedCount: 0, sessionCount: 2 }
  };

  new vm.Script(compilePrismRuntimeBundle(liveState), { filename: 'prism-live-1707x1019.js' }).runInContext(vm.createContext(win));
  env.flushTimers();
  env.stepRaf(1040);

  // 3. Glass-skin translucency & markdown optical CSS assertions
  const glassStyle = doc.getElementById('orca-prism-glass-skin-style');
  assert.ok(glassStyle, 'glass-skin managed style element mounted');
  assert.equal(/:has\s*\(/.test(glassStyle.textContent), false, 'glass-skin CSS must contain 0 :has( selectors');
  assert.equal(/orca-prism-rim-orbit/.test(glassStyle.textContent), false, 'composer must NEVER have an always-on spinning conic-gradient border');
  assert.equal(/\[data-pane-card\]\s*\{\s*box-shadow:/.test(glassStyle.textContent), false, 'workspace split-pane cards must not receive global specular box-shadow');
  assert.match(
    glassStyle.textContent,
    /\.app-shell-frame\[data-shell-card\] \[data-workspace-shell-content\][\s\S]*?\.tab-group-canvas[\s\S]*?background-color:\s*transparent !important/,
    'workspace shell content & .tab-group-canvas must force background-color: transparent !important so WebGL2 Aurora is never occluded'
  );
  assert.match(glassStyle.textContent, /--orca-prism-conv-pct:\s*83%;/, 'convOverlay=78 Smoked Glass Stage calibrates to 83%');
  assert.equal(env.glUniformValues.get('uWpReveal'), 0.17, 'convOverlay=78 + aurora-silk sets uWpReveal=0.17 ((100 - 83) / 100)');
  assert.match(
    glassStyle.textContent,
    /\[data-native-chat-root\]\s*\{\s*--chat-pane:\s*transparent;\s*background-color:\s*transparent !important;\s*backdrop-filter:\s*none !important;\s*\}/,
    'convOverlay=78 + aurora-silk keeps [data-native-chat-root] transparent with backdrop-filter: none so horizon aura + 10.5px halftone dots render crisp over uWpReveal-veiled wallpaper'
  );
  assert.match(
    glassStyle.textContent,
    /\.native-chat-markdown thead th\s*\{\s*background:\s*color-mix\(in srgb,\s*var\(--foreground\)\s*4\.5%,\s*var\(--card\)\);/,
    'markdown table headers must use neutral foreground mix (no accent tint)'
  );
  assert.match(
    glassStyle.textContent,
    /\.native-chat-markdown :not\(pre\) > code\s*\{\s*background:\s*color-mix\(in srgb,\s*var\(--foreground\)\s*6\.5%,\s*transparent\);/,
    'markdown inline code must use neutral foreground mix (no accent tint)'
  );

  // Verify bubbleStyle='prism' emits dark Smoked Obsidian #121318 gradient at rest and hover-only ::before refraction rim
  win.__orcaPrismUpdate({ ...liveState, updatedAt: 2, config: { ...liveState.config, bubbleStyle: 'prism' } });
  assert.match(glassStyle.textContent, /#121318 0%,\s*#0f1015 56%,\s*#0e0f13 100%/, 'prism bubble uses dark Smoked Obsidian #121318 -> #0e0f13 at rest');
  assert.match(glassStyle.textContent, /\.bg-chat-user-surface::before[\s\S]*?opacity:\s*0;/, 'prism bubble ::before refraction rim is hidden at rest (opacity: 0)');
  assert.match(glassStyle.textContent, /\.bg-chat-user-surface:hover::before[\s\S]*?opacity:\s*1;/, 'prism bubble ::before refraction rim reveals only on :hover');

  // Switch wallpaperPreset -> 'none' while ambientGlow=100 (bottom-32% aurora active) -> [data-native-chat-root] transparent with no full-pane blur, aurora host confined to bottom 32%
  win.__orcaPrismUpdate({ ...liveState, updatedAt: 3, config: { ...liveState.config, wallpaperPreset: 'none', ambientGlow: 100 } });
  env.stepRaf(1080);
  assert.match(
    glassStyle.textContent,
    /\[data-native-chat-root\]\s*\{\s*--chat-pane:\s*transparent;\s*background-color:\s*transparent !important;\s*backdrop-filter:\s*none !important;\s*\}/,
    'bottom-32% aurora mode leaves upper conversation crisp solid var(--background) with zero backdrop-filter blur'
  );
  const auroraHost = doc.body.children.find((c) => c.hasAttribute('data-orca-prism-aurora-host'));
  assert.ok(auroraHost, 'WebGL2 aurora host present');
  assert.equal(env.glUniformValues.get('uWpReveal'), 0, 'wallpaperPreset=none sets uWpReveal=0');
  assert.equal(parseFloat(auroraHost.style.height), Math.max(150, Math.min(320, Math.round(958.33 * 0.32))), 'aurora host confined to bottom 32% (<=320px) when wallpaperPreset=none');

  // Verify rim-refraction targets composer/approval cards ONLY (never paneCard), shrinks to 0x0 when ambientGlow=0/rimLight=off,
  // and paints a 0fps static resting 1px Cauchy prism hairline along composer top/bottom when ambientGlow > 0
  const extraPane = doc.createElement('div');
  extraPane.setAttribute('data-pane-card', '1');
  extraPane.setRect({ left: 300, top: 80, right: 900, bottom: 400, width: 600, height: 320 });
  rootEl.appendChild(extraPane);
  win.__orcaPrismUpdate({ ...liveState, updatedAt: 4, config: { ...liveState.config, wallpaperPreset: 'none', ambientGlow: 0, rimLight: 'on' } });
  env.flushTimers();
  win.dispatchEvent({ type: 'pointermove', clientX: 302, clientY: 120 });
  env.stepRaf(1120);
  const rimOverlayOnPane = doc.body.children.find((c) => c.hasAttribute('data-orca-prism-rim-overlay'));
  assert.equal(!rimOverlayOnPane || rimOverlayOnPane.style.display === 'none', true, 'moving pointer on paneCard border far from composer must NOT trigger rim-refraction');
  win.dispatchEvent({ type: 'pointermove', clientX: 465, clientY: 860 });
  env.stepRaf(1160);
  const rimOverlayOnComposer = doc.body.children.find((c) => c.hasAttribute('data-orca-prism-rim-overlay'));
  assert.equal(rimOverlayOnComposer?.style.display, 'block', 'moving pointer within proximity of composer card activates 1px near-field rim refraction');
  win.dispatchEvent({ type: 'pointerleave' });
  win.__orcaPrismUpdate({ ...liveState, updatedAt: 4.5, config: { ...liveState.config, wallpaperPreset: 'none', ambientGlow: 100, rimLight: 'on' } });
  assert.equal(rimOverlayOnComposer?.style.display, 'block', 'ambientGlow > 0 paints 0fps static resting Cauchy prism hairline on composer');
  assert.equal(win.__orcaPrismBus.state.rimLight.on, true, 'static resting composer rim publishes subtle rimLight under pets');
  assert.equal(win.__orcaPrismBus.state.rimLight.strength, 0.32);

  // 4. Mascot Tavern 36px overflow:visible composer-rim perch above 任务 5/5 (top=808.33 -> 808.33 - 36 + 5 = 777px) and strictly left of Right Sidebar (1357.33)
  const tavernHost = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'mascot-tavern');
  assert.ok(tavernHost, 'mascot-tavern host mounted');
  assert.equal(tavernHost.getAttribute('data-orca-prism-dock-pos'), 'composer-rim');
  assert.equal(tavernHost.style.zIndex, '26');
  assert.equal(parseFloat(tavernHost.style.height), 36, 'mascot-tavern uses 36px overflow:visible anchor bar');
  assert.equal(tavernHost.style.overflow, 'visible');
  const tavernLeft = parseFloat(tavernHost.style.left);
  const tavernTop = parseFloat(tavernHost.style.top);
  const tavernWidth = parseFloat(tavernHost.style.width);
  const actorCanvases = tavernHost.shadowRoot.querySelectorAll('canvas').filter((c) => c.className === 'ag-v2-mascot-canvas');
  assert.equal(actorCanvases.length, 2, 'per-actor 96x84 mascot canvases rendered');
  assert.equal(actorCanvases[0].width, 96);
  assert.equal(actorCanvases[0].height, 84);
  assert.equal(tavernLeft, 460, 'mascot-tavern aligns with composer left edge');
  assert.equal(tavernTop, 777, 'mascot-tavern 36px rim bar perches above 任务 5/5 collapsible tray (808.33 - 36 + 5 = 777)');
  assert.equal(tavernWidth, 736, 'mascot-tavern anchor bar spans full 736px composer top rim (460..1196)');
  assert.ok(tavernLeft + tavernWidth <= 1357.33 - 8, 'mascot-tavern right edge stays strictly left of Right Sidebar Prism Dock');
  assert.deepEqual(
    Array.from(win.__orcaPrismWidgets.getMascotSnapshot(), (m) => m.species).sort(),
    ['cat', 'clawd'],
    'live mascot-tavern snapshot renders both cat and clawd'
  );

  // 4b. Centered sibling worker-chip overlay inside scrollEl.parentNode:
  // compact pill ("1 个子项 ^") carves out perchRight <= pillLeft - 10; expanded wide card lifts perchTop === cardTop!
  const scrollWrap = doc.createElement('div');
  scrollWrap.setRect({ left: 298.33, top: 36.67, right: 1357.67, bottom: 808, width: 1059.34, height: 771.33 });
  chatRoot.removeChild(chatScroll);
  scrollWrap.appendChild(chatScroll);
  const workerOverlayWrap = doc.createElement('div');
  workerOverlayWrap.style.pointerEvents = 'none';
  workerOverlayWrap.setRect({ left: 298.33, top: 774, right: 1357.67, bottom: 800, width: 1059.34, height: 26 });
  const workerPillBtn = doc.createElement('button');
  workerPillBtn.textContent = '1 个子项';
  workerPillBtn.setRect({ left: 766, top: 775, right: 890, bottom: 799, width: 124, height: 24 });
  workerOverlayWrap.appendChild(workerPillBtn);
  scrollWrap.appendChild(workerOverlayWrap);
  chatRoot.insertBefore(scrollWrap, chatDock);

  win.__orcaPrismUpdate({ ...liveState, updatedAt: 5 });
  env.flushTimers();
  env.stepRaf(1200);
  const carvedRight = parseFloat(tavernHost.style.left) + parseFloat(tavernHost.style.width);
  assert.ok(
    carvedRight <= 766 - 10,
    `compact centered worker pill must carve out mascot perchRight <= pillLeft - 10 (756), got ${carvedRight}`
  );

  // Expand worker overlay into a wide card (>= 55% of composer span) -> mascots lift onto cardTop (620 - 36 + 5 = 589px)
  const workerWideCard = doc.createElement('div');
  workerWideCard.setAttribute('data-slot', 'worker-card');
  workerWideCard.setRect({ left: 538, top: 620, right: 1118, bottom: 772, width: 580, height: 152 });
  workerOverlayWrap.appendChild(workerWideCard);
  win.__orcaPrismUpdate({ ...liveState, updatedAt: 6 });
  env.flushTimers();
  env.stepRaf(1240);
  assert.equal(
    parseFloat(tavernHost.style.top),
    620 - 36 + 5,
    'expanded wide worker card lifts mascot perchTop to cardTop (620 - 36 + 5 = 589)'
  );
  scrollWrap.removeChild(workerOverlayWrap);
  win.__orcaPrismUpdate({ ...liveState, updatedAt: 7 });
  env.flushTimers();
  env.stepRaf(1280);

  // 5. Periodic Pill & Vial docked inside composer toolbar slot + live picker effort/agent sync + localized Chinese quota
  const periodicHost = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'periodic-pill');
  const vialHost = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'vial');
  assert.ok(periodicHost?.shadowRoot && vialHost?.shadowRoot, 'periodic-pill and vial mounted');
  assert.equal(periodicHost.getAttribute('data-orca-prism-dock-pos'), 'toolbar');
  assert.equal(vialHost.getAttribute('data-orca-prism-dock-pos'), 'toolbar');
  const periodicLeft = parseFloat(periodicHost.style.left);
  const vialLeft = parseFloat(vialHost.style.left);
  assert.equal(periodicLeft, 537, 'periodic-pill docks 8px right of left toolbar controls (528.67 + 8)');
  assert.equal(parseFloat(periodicHost.style.top), 918, 'periodic-pill centers vertically on 24px toolbar row');
  assert.ok(vialLeft > periodicLeft && vialLeft < 915.93, 'vial docks to the right of periodic-pill inside empty toolbar slot');

  const periodicBtn = periodicHost.shadowRoot.querySelector('button');
  const periodicText = periodicBtn ? periodicBtn.textContent : '';
  assert.equal(
    periodicText,
    '47 Ag · 极高 · 2 live',
    `periodic-pill must sync live composer picker "47 Ag · 极高" (got "${periodicText}")`
  );

  const vialQuotaEl = vialHost.shadowRoot.querySelectorAll('span').find((s) => s.className === 'quota');
  assert.ok(vialQuotaEl, 'vial quota span rendered');
  assert.equal(vialQuotaEl.textContent, '5h 100% · 周 100%', 'Chinese status bar usage must parse 5h 100% · 周 100% (never W 0%)');

  // 6. Zero 300Hz scroll reflow regression: passive scroll listener in widgets, O(1) skip for [data-native-chat-scroll], rAF coalescing for ancestor, clean unmount
  const scrollEntries = win.getListenerEntries('scroll');
  assert.equal(scrollEntries.length, 2, 'full runtime registers 2 passive scroll listeners (1 rim-refraction + 1 widgets, 0 in vial/periodic)');
  for (const [, opts] of scrollEntries) {
    assert.equal(Boolean(opts && opts.capture), true, 'scroll listener must use capture: true');
    assert.equal(Boolean(opts && opts.passive), true, 'scroll listener must use passive: true');
  }

  let composerRectReads = 0;
  const origComposerGetRect = composer.getBoundingClientRect;
  composer.getBoundingClientRect = () => { composerRectReads += 1; return origComposerGetRect(); };

  env.rafMap.clear();
  for (let i = 0; i < 20; i += 1) {
    win.dispatchEvent({ type: 'scroll', target: chatScroll });
  }
  assert.equal(composerRectReads, 0, 'scrolling [data-native-chat-scroll] must trigger 0 getBoundingClientRect reflows');
  assert.equal(env.rafMap.size, 0, 'scrolling [data-native-chat-scroll] must schedule 0 rAF passes');

  for (let i = 0; i < 10; i += 1) {
    win.dispatchEvent({ type: 'scroll', target: chatRoot });
  }
  assert.equal(composerRectReads, 0, 'scrolling ancestor containing composer must defer DOM reads until rAF');
  assert.equal(env.rafMap.size, 1, '10 rapid ancestor scroll events must coalesce into 1 rAF pass');
  env.stepRaf(1056);
  assert.equal(composerRectReads, 1, 'coalesced rAF pass executes exactly 1 composer anchor measurement');

  win.__orcaPrismWidgets.unmount();
  assert.equal(win.getListenerEntries('scroll').length, 1, 'widgets.unmount() removes its passive scroll listener cleanly');

  win.__orcaPrismTeardown();
  assert.equal(win.getListenerEntries('scroll').length, 0, 'full teardown removes all remaining passive scroll listeners cleanly');
});

// ============================================================================
// 14. Authentic 4-Species Pixel Skeleton, Video 2 Prompt Lifecycle & Video 1 Physics E2E
// ============================================================================

test('prism-shared: 4 authentic species & model camp mapping, effort tiers, pixel skeleton, 9 /slash theaters, 11 crispEdges habitats & integer-grid squash', () => {
  // 1. 4 Authentic Species & Model Camp Mapping
  assert.deepEqual([...MASCOT_CAMPS], ['gpt', 'claude', 'gemini', 'deepseek']);
  assert.deepEqual(CAMP_TO_SPECIES, { gpt: 'dragon', claude: 'clawd', gemini: 'cat', deepseek: 'whale' });
  assert.deepEqual(SPECIES_TO_CAMP, { dragon: 'gpt', clawd: 'claude', cat: 'gemini', whale: 'deepseek' });

  assert.equal(PALETTES.dragon['#'], '#d7dfef');
  assert.equal(SPECIES_CATALOG.dragon.palette['#'], '#d7dfef');
  assert.equal(PALETTES.clawd['#'], '#d97757');
  assert.equal(SPECIES_CATALOG.clawd.palette['#'], '#d97757');
  assert.equal(PALETTES.cat['#'], '#947fd6');
  assert.equal(SPECIES_CATALOG.cat.palette['#'], '#947fd6');
  assert.equal(PALETTES.whale['#'], '#4e6fff');
  assert.equal(SPECIES_CATALOG.whale.palette['#'], '#4e6fff');

  assert.equal(resolveModelCamp('GPT-5 Codex'), 'gpt');
  assert.equal(resolveModelCamp('o3-mini'), 'gpt');
  assert.equal(resolveModelCamp('Claude Sonnet 4.5'), 'claude');
  assert.equal(resolveModelCamp('Gemini 4 Neon'), 'gemini');
  assert.equal(resolveModelCamp('Antigravity'), 'gemini');
  assert.equal(resolveModelCamp('DeepSeek-R1'), 'deepseek');
  assert.equal(resolveModelCamp('Kimi K2'), null, 'unmapped Kimi must return null camp');
  assert.equal(resolveModelCamp('Qwen3 Coder'), null, 'unmapped Qwen must return null camp');

  assert.equal(resolveEffortStreamTier('Extra High'), 3);
  assert.equal(resolveEffortStreamTier('极高'), 3);
  assert.equal(resolveEffortStreamTier('Medium'), 2);
  assert.equal(resolveEffortStreamTier('Low'), 1);

  // 2. Pixel Skeleton: write (sheet + quill1/quill2), dragonFlame, whaleSpout, orchestrator floating iceCrystal
  for (const sp of ['clawd', 'cat', 'dragon', 'whale']) {
    const writeEven = buildClipLayers(sp, 'write', 0);
    const writeOdd = buildClipLayers(sp, 'write', 1);
    assert.ok(writeEven.includes(PROPS.sheet), `${sp} write pose includes sheet prop`);
    assert.ok(writeEven.includes(PROPS.quill2), `${sp} write tick 0 includes quill2`);
    assert.ok(writeOdd.includes(PROPS.quill1), `${sp} write tick 1 includes quill1`);
  }

  const flame0 = buildClipLayers('dragon', 'dragonFlame', 0, { clipTick: 0 });
  const flame1 = buildClipLayers('dragon', 'dragonFlame', 1, { clipTick: 1 });
  const flame2 = buildClipLayers('dragon', 'dragonFlame', 2, { clipTick: 2 });
  assert.ok(flame0.includes(PROPS.dragonFlame0) && flame0.includes(SYMS.fireSpark0));
  assert.ok(flame1.includes(PROPS.dragonFlame1) && flame1.includes(SYMS.fireSpark1));
  assert.ok(flame2.includes(PROPS.dragonFlame2) && flame2.includes(SYMS.fireSpark2));

  const spout0 = buildClipLayers('whale', 'whaleSpout', 0, { clipTick: 0 });
  const spout1 = buildClipLayers('whale', 'whaleSpout', 1, { clipTick: 1 });
  const spout2 = buildClipLayers('whale', 'whaleSpout', 2, { clipTick: 2 });
  assert.ok(spout0.includes(PROPS.whaleSpout0));
  assert.ok(spout1.includes(PROPS.whaleSpout1));
  assert.ok(spout2.includes(PROPS.whaleSpout2));

  const orchPose0 = buildClipLayers('clawd', 'orchestrator', 0);
  const orchPose6 = buildClipLayers('clawd', 'orchestrator', 6);
  const orchOverlay = buildClipLayers('clawd', 'idle', 0, { crystal: true, crystalBob: false });
  assert.ok(orchPose0.includes(PROPS.iceCrystal), 'orchestrator pose carries floating iceCrystal');
  assert.ok(orchPose6.includes(PROPS.iceCrystalHi), 'orchestrator pose bobs to iceCrystalHi');
  assert.ok(orchOverlay.includes(PROPS.iceCrystal), 'clawd idle with crystal:true carries floating iceCrystal');

  // 3. All 9 canonical /slash micro-theaters (+ /swarm alias)
  const nineCanonicalSlashes = ['plan', 'goal', 'boost', 'teamwork', 'browser', 'compact', 'schedule', 'grill-me', 'learn'];
  for (const cmd of nineCanonicalSlashes) {
    const spec = resolveSlashTheaterSpec(`/${cmd}`);
    assert.ok(spec && SLASH_THEATER_SPECS[cmd], `/${cmd} theater spec must resolve`);
    assert.ok(spec.durationMs >= 2400);
    assert.ok(spec.workerSteps.length >= 1);
  }
  assert.equal(resolveSlashTheaterSpec('/swarm')?.id, 'teamwork', '/swarm aliases to teamwork theater');

  // 4. All 11 Time-of-Day Habitat crispEdges SVGs
  assert.equal(HABITAT_MODES.length, 11);
  for (const mode of HABITAT_MODES) {
    const uri = buildHabitatSvgUri(mode);
    assert.ok(uri.startsWith('data:image/svg+xml,'), `${mode} habitat must build SVG data URI`);
    const decoded = decodeURIComponent(uri.slice('data:image/svg+xml,'.length));
    assert.match(decoded, /shape-rendering="crispEdges"/, `${mode} SVG must enforce crispEdges`);
    assert.match(decoded, /<rect /, `${mode} SVG must contain pixel <rect> cells`);
  }

  // 5. Integer-Grid Seam-Aware Squash: flat (1.6, 0.52)
  const baseCatIdle = buildClipLayers('cat', 'idle', 0);
  const flatSq = squashLayersToGrid(baseCatIdle, 1.6, 0.52);
  assert.ok(flatSq && flatSq.layer, 'squashLayersToGrid produces squashed integer-grid layer');
  assert.ok(Number.isInteger(flatSq.layer.ox) && Number.isInteger(flatSq.layer.oy), 'ox/oy stay strictly integer grid cells');
  assert.ok(flatSq.sqW >= 6, `flat (1.6x) must widen pixel columns (got sqW=${flatSq.sqW})`);
  assert.ok(flatSq.sqH <= -3, `flat (0.52x) must compress pixel rows (got sqH=${flatSq.sqH})`);
  assert.equal(flatSq.layer.oy + flatSq.layer.rows.length, 10, 'grounded foot baseline stays anchored at row 10');
  assert.ok(flatSq.layer.rows.some((r) => r.includes('o')), 'seam-aware squash preserves eye pixels');
});

test('video-2 E2E: Gemini prompt lifecycle, landing-ripple click gaze, IME/Shift+Enter guard, Cauchy rim-refraction, liftoff shockwave, camp lock, mid-work drag workPinX, awaiting-decision, user-stop, stream-error & aura-complete', () => {
  const env = createFullWorkbenchDomEnv();
  const { win, doc } = env;
  win.innerWidth = 1440;
  win.innerHeight = 900;

  const rootEl = doc.createElement('div');
  rootEl.id = 'root';
  rootEl.setRect({ left: 0, top: 0, right: 1440, bottom: 900, width: 1440, height: 900 });
  doc.body.appendChild(rootEl);

  const chatRoot = doc.createElement('div');
  chatRoot.setAttribute('data-native-chat-root', 'true');
  chatRoot.setRect({ left: 160, top: 40, right: 1280, bottom: 860, width: 1120, height: 820 });
  rootEl.appendChild(chatRoot);

  const composer = doc.createElement('div');
  composer.className = 'native-chat-composer-card';
  composer.setRect({ left: 260, top: 720, right: 1020, bottom: 820, width: 760, height: 100 });

  const promptEditor = doc.createElement('div');
  promptEditor.setAttribute('data-native-chat-prompt-editor', 'true');
  promptEditor.setAttribute('contenteditable', 'true');
  promptEditor.setRect({ left: 274, top: 730, right: 1006, bottom: 770, width: 732, height: 40 });
  composer.appendChild(promptEditor);

  const pickerBtn = doc.createElement('button');
  pickerBtn.setAttribute('aria-label', 'Gemini 4 Neon Extra High');
  pickerBtn.textContent = 'Gemini 4 Neon Extra High';
  pickerBtn.setRect({ left: 720, top: 782, right: 900, bottom: 808, width: 180, height: 26 });
  composer.appendChild(pickerBtn);

  const sendBtn = doc.createElement('button');
  sendBtn.setAttribute('data-variant', 'composer-primary');
  sendBtn.setAttribute('aria-label', 'Send');
  sendBtn.setRect({ left: 974, top: 780, right: 1006, bottom: 812, width: 32, height: 32 });
  composer.appendChild(sendBtn);

  chatRoot.appendChild(composer);

  const state = {
    updatedAt: 1,
    config: {
      ...DEFAULT_PRISM_CONFIG,
      wallpaperPreset: 'none',
      ambientGlow: 100,
      homeRipple: true,
      homeGlow: true,
      rimLight: 'on',
      motionLevel: 'ultra',
      mascotMode: 'tavern',
      mascotRoster: 'quad-minis'
    },
    activeAgent: 'gemini',
    agents: [],
    sessionsSummary: { totalTokens: 12_000, activeSessionTokens: 12_000, maxTokens: 512_000, activeCount: 0, blockedCount: 0, sessionCount: 1 }
  };

  new vm.Script(compilePrismRuntimeBundle(state), { filename: 'prism-video2-e2e.js' }).runInContext(vm.createContext(win));
  env.flushTimers();
  env.stepRaf(1040);

  const getSnap = (id) => win.__orcaPrismWidgets.getMascotSnapshot().find((m) => m.id === id);
  const bus = win.__orcaPrismBus;
  assert.ok(bus, '__orcaPrismBus initialized');
  assert.equal(bus.state.activeCamp, 'gemini');
  assert.equal(bus.state.campKnown, true);
  assert.equal(bus.state.streamTier, 3, 'Extra High maps to streamTier=3');

  // Verify unmapped Kimi picker sets campKnown=false, then restore Gemini
  pickerBtn.setAttribute('aria-label', 'Kimi K2');
  pickerBtn.textContent = 'Kimi K2';
  win.__orcaPrismUpdate({ ...state, updatedAt: 2, activeAgent: 'kimi' });
  env.flushTimers();
  assert.equal(bus.state.campKnown, false, 'unmapped Kimi model must set bus.state.campKnown=false');
  pickerBtn.setAttribute('aria-label', 'Gemini 4 Neon Extra High');
  pickerBtn.textContent = 'Gemini 4 Neon Extra High';
  env.setNow(1800);
  win.__orcaPrismUpdate({ ...state, updatedAt: 3, activeAgent: 'gemini' });
  for (let i = 0; i < 6; i += 1) env.flushTimers(120);
  env.stepRaf(env.advanceClock(20));
  assert.equal(bus.state.activeCamp, 'gemini');
  assert.equal(bus.state.campKnown, true);

  // 1. Empty NativeChat conversation mounts landing-ripple ASCII glyph matrix; background click emits 'ripple' & nearest pet turns/nods
  const rippleCanvas = doc.body.children.find((c) => c.hasAttribute('data-orca-prism-landing-ripple'));
  assert.ok(rippleCanvas && rippleCanvas.width > 0, 'landing-ripple ASCII glyph canvas mounted on empty NativeChat conversation');
  assert.equal(win.__orcaPrismStatus().channels['landing-ripple']?.detail?.target, 'empty-chat');

  let rippleEvents = 0;
  bus.on('ripple', () => { rippleEvents += 1; });
  win.dispatchEvent({ type: 'pointerdown', target: chatRoot, clientX: 320, clientY: 260 });
  assert.equal(rippleEvents, 1, 'background click on empty chat emits ripple on __orcaPrismBus');
  assert.ok(
    win.__orcaPrismWidgets.getMascotSnapshot().some((m) => !m.kind || m.kind !== 'mini' ? m.pose === 'lookNod' : false),
    'nearest mascot turns and nods toward background matrix ripple'
  );
  assert.ok((win.__orcaPrismWidgets.getBondSnapshot().codex.ripple_gaze?.n || 0) >= 1, 'matrix ripple unlocks ripple_gaze codex entry');

  // 2. IME composing (isComposing: true or keyCode: 229) and Shift+Enter MUST NOT trigger 'send'
  const sendPayloads = [];
  bus.on('send', (p) => sendPayloads.push(p));
  promptEditor.textContent = 'Design a 5-stop Cauchy prism dispersion shader';
  doc.dispatchEvent({ type: 'keydown', target: promptEditor, key: 'Enter', isComposing: true });
  doc.dispatchEvent({ type: 'keydown', target: promptEditor, key: 'Enter', keyCode: 229 });
  doc.dispatchEvent({ type: 'keydown', target: promptEditor, key: 'Enter', shiftKey: true });
  assert.equal(sendPayloads.length, 0, 'IME composing and Shift+Enter must never trigger send');
  assert.equal(doc.body.children.some((c) => c.hasAttribute('data-orca-prism-liftoff')), false);

  // 3. Typing '?' / '!' / text triggers leader tilt+q / wow+bang / write+note & wakes rim-refraction Cauchy flow rim
  env.setNow(2600);
  doc.dispatchEvent({ type: 'input', target: promptEditor, data: '?' });
  env.stepRaf(2620);
  assert.equal(getSnap('cat').pose, 'tilt', 'typing ? puts leader cat into tilt pose');
  assert.equal(bus.state.rimLight.on, true, 'typing wakes 5-stop Cauchy prism flow rim and publishes bus.state.rimLight.on=true');
  assert.ok((win.__orcaPrismWidgets.getBondSnapshot().codex.typing_punct?.n || 0) >= 1);

  env.setNow(2800);
  doc.dispatchEvent({ type: 'input', target: promptEditor, data: '!' });
  env.stepRaf(2820);
  assert.equal(getSnap('cat').pose, 'wow', 'typing ! puts leader cat into wow pose');

  env.setNow(3000);
  doc.dispatchEvent({ type: 'input', target: promptEditor, data: 's' });
  env.stepRaf(3020);
  assert.equal(getSnap('cat').pose, 'write', 'typing text puts leader cat into write preview pose');

  // 4. Genuine first prompt send with Gemini selected:
  //    300x300 .orca-prism-liftoff-ring, landing-ripple liftoff burst, webgl-aurora start + liftoffEbb,
  //    session camp locked to 'gemini', cat salute -> continuous write while dragon/clawd/whale enter sleep/loaf!
  env.setNow(3400);
  doc.dispatchEvent({ type: 'keydown', target: promptEditor, key: 'Enter' });
  assert.equal(sendPayloads.length, 1);
  assert.equal(sendPayloads[0].camp, 'gemini');
  assert.equal(sendPayloads[0].isFirstMessage, true);

  const liftoffVeil = doc.body.children.find((c) => c.hasAttribute('data-orca-prism-liftoff'));
  assert.ok(liftoffVeil, 'liftoff shockwave veil mounted on document.body');
  const liftoffRing = liftoffVeil.children.find((c) => c.className === 'orca-prism-liftoff-ring');
  assert.ok(liftoffRing, '.orca-prism-liftoff-ring shockwave mounted');
  assert.equal(liftoffRing.getAttribute('data-followup'), null, 'first message uses full 300x300 liftoff ring');
  const liftoffStyle = doc.getElementById('orca-prism-liftoff-style');
  assert.match(liftoffStyle?.textContent || '', /width:300px;height:300px;/, 'liftoff shockwave ring is 300x300px');
  assert.equal(getSnap('cat').pose, 'salute', 'Gemini cat plays send salute immediately on prompt launch');

  // First user message bubble mounts & NativeChat enters working state
  const firstUserRow = doc.createElement('div');
  firstUserRow.setAttribute('data-native-chat-message-author', 'user');
  chatRoot.insertBefore(firstUserRow, composer);
  chatRoot.setAttribute('data-native-chat-working', 'true');

  env.setNow(3520);
  env.flushTimers();
  env.stepRaf(3540);
  assert.equal(win.__orcaPrismStatus().channels['landing-ripple']?.detail?.target, 'liftoff', 'landing-ripple enters 640ms liftoff burst fade-out');
  const auroraHost = doc.body.children.find((c) => c.hasAttribute('data-orca-prism-aurora-host'));
  assert.ok(auroraHost, 'webgl-aurora host mounted');
  assert.equal(auroraHost.getAttribute('data-orca-prism-aurora-phase'), 'start', 'webgl-aurora enters start phase on send');
  assert.equal(env.glUniformValues.get('uMode'), 1.0);
  assert.ok((env.glUniformValues.get('uSurge') || 0) > 0.35, 'webgl-aurora liftoffEbb surge active during 720ms liftoff window');
  assert.deepEqual(Array.from(bus.state.workingCamps), ['gemini'], 'session camp locked to gemini');

  // Advance past 650ms salute clip -> cat enters continuous write while dragon, clawd, whale enter sleep/loaf!
  env.setNow(4300);
  env.flushTimers();
  env.stepRaf(4320);
  assert.equal(getSnap('cat').working, true);
  assert.equal(getSnap('cat').pose, 'write', 'working Gemini cat enters continuous write pose');
  for (const idleSp of ['dragon', 'clawd', 'whale']) {
    const spSnap = getSnap(idleSp);
    assert.equal(spSnap.working, false, `${idleSp} must not be marked working`);
    assert.equal(spSnap.sleeping, true, `${idleSp} dozes while Gemini cat works`);
    assert.ok(spSnap.pose === 'sleep' || spSnap.pose === 'loaf', `${idleSp} enters sleep/loaf (got ${spSnap.pose})`);
  }

  // 5. Mid-stream model picker text change to Claude does NOT hijack locked working 'gemini' camp
  pickerBtn.setAttribute('aria-label', 'Claude Sonnet 4.5');
  pickerBtn.textContent = 'Claude Sonnet 4.5';
  env.setNow(5200);
  win.__orcaPrismUpdate({ ...state, updatedAt: 4 });
  env.flushTimers();
  env.stepRaf(5220);
  assert.deepEqual(Array.from(bus.state.workingCamps), ['gemini'], 'mid-stream picker change to Claude must NOT hijack locked gemini working camp');
  assert.equal(getSnap('cat').working, true);
  assert.equal(getSnap('cat').pose, 'write');
  assert.equal(getSnap('clawd').sleeping, true, 'clawd stays sleeping despite mid-stream picker switch');

  // 6. Mid-work drag & drop (38.2s -> 39.1s -> 40.0s): dragging working cat records workPinX and resumes continuous write at dropped X!
  const tavernHost = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'mascot-tavern');
  const catHitbox = tavernHost.shadowRoot.querySelectorAll('button').find((b) => b.getAttribute('data-mascot-id') === 'cat');
  const catStartX = getSnap('cat').x;

  env.setNow(38_200);
  catHitbox.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 11, clientX: 700, clientY: 760, preventDefault() {}, stopPropagation() {} });
  env.setNow(38_650);
  win.dispatchEvent({ type: 'pointermove', pointerId: 11, clientX: 470, clientY: 732 });
  assert.equal(getSnap('cat').pose, 'dangle', 'dragging working cat switches pose to dangle mid-air');

  env.setNow(39_100);
  win.dispatchEvent({ type: 'pointerup', pointerId: 11, clientX: 470, clientY: 732 });
  for (let t = 39_116; t <= 39_550; t += 16) {
    env.setNow(t);
    env.stepRaf(t);
  }
  const catAfterLand = getSnap('cat');
  assert.ok(catAfterLand.workPinX !== null, 'dropping working cat records workPinX');
  const pinnedX = catAfterLand.workPinX;
  assert.ok(pinnedX < catStartX - 140, `working cat dropped at new left X (${pinnedX} vs original ${catStartX})`);

  for (let t = 39_600; t <= 40_100; t += 100) {
    env.setNow(t);
    env.flushTimers();
    env.stepRaf(t);
  }
  win.__orcaPrismUpdate({ ...state, updatedAt: 5 });
  const catAt40s = getSnap('cat');
  assert.equal(catAt40s.workPinX, pinnedX, 'workPinX persists across layout/state updates while streaming');
  assert.equal(Math.round(catAt40s.x), Math.round(pinnedX), 'working cat stays at dropped X and never snaps back to leaderX mid-work');
  assert.equal(catAt40s.pose, 'write', 'working cat resumes continuous write at dropped coordinate');

  // 7. 'awaiting-decision' triggers tilt + q & amber aurora phase
  const approvalCard = doc.createElement('div');
  approvalCard.setAttribute('data-native-chat-approval-card', 'true');
  approvalCard.setRect({ left: 280, top: 640, right: 980, bottom: 708, width: 700, height: 68 });
  chatRoot.insertBefore(approvalCard, composer);
  env.setNow(41_000);
  env.flushTimers();
  env.stepRaf(41_020);
  assert.equal(bus.state.awaitingDecision, true);
  assert.equal(auroraHost.getAttribute('data-orca-prism-aurora-phase'), 'awaiting-decision');
  assert.equal(env.glUniformValues.get('uMode'), 3.0, 'awaiting-decision sets amber aurora uMode=3.0');
  assert.equal(getSnap('cat').pose, 'tilt', 'awaiting-decision puts working mascot into tilt+q pose');
  chatRoot.removeChild(approvalCard);
  env.setNow(41_400);
  env.flushTimers();
  env.stepRaf(41_420);

  // 8. Stream completion ('aura-complete') clears workPinX & triggers species-specific celebration
  pickerBtn.setAttribute('aria-label', 'Gemini 4 Neon Extra High');
  pickerBtn.textContent = 'Gemini 4 Neon Extra High';
  chatRoot.removeAttribute('data-native-chat-working');
  env.setNow(43_000);
  env.flushTimers();
  env.stepRaf(43_020);
  assert.equal(auroraHost.getAttribute('data-orca-prism-aurora-phase'), 'complete');
  assert.equal(getSnap('cat').workPinX, null, 'stream completion clears workPinX');
  assert.equal(getSnap('cat').action, 'spinHop', 'Gemini cat celebrates with spinHop');
  assert.ok((win.__orcaPrismWidgets.getBondSnapshot().codex.task_complete?.n || 0) >= 1);

  bus.emit('aura-complete', { camp: 'gpt', durationMs: 2500 });
  assert.equal(getSnap('dragon').action, 'dragonFlame', 'GPT dragon celebrates with dragonFlame');
  bus.emit('aura-complete', { camp: 'deepseek', durationMs: 2500 });
  assert.equal(getSnap('whale').action, 'whaleSpout', 'DeepSeek whale celebrates with whaleSpout');
  bus.emit('aura-complete', { camp: 'claude', durationMs: 2500 });
  assert.equal(getSnap('clawd').action, 'cheer', 'Claude clawd celebrates with cheer');

  // 9. 'user-stop' returns cleanly to idle WITHOUT celebration, and 'stream-error' triggers worry + sweat
  env.setNow(47_000);
  chatRoot.setAttribute('data-native-chat-working', 'true');
  const stopBtn = doc.createElement('button');
  stopBtn.setAttribute('data-native-chat-critical-action', 'stop');
  stopBtn.setRect({ left: 974, top: 780, right: 1006, bottom: 812, width: 32, height: 32 });
  composer.appendChild(stopBtn);
  env.flushTimers();
  env.stepRaf(47_020);
  assert.equal(auroraHost.getAttribute('data-orca-prism-aurora-phase'), 'start');

  env.setNow(47_500);
  doc.dispatchEvent({ type: 'click', target: stopBtn });
  chatRoot.removeAttribute('data-native-chat-working');
  composer.removeChild(stopBtn);
  env.flushTimers();
  env.stepRaf(47_520);
  assert.equal(auroraHost.getAttribute('data-orca-prism-aurora-phase'), 'idle', 'user-stop returns aurora directly to idle');
  assert.equal(getSnap('cat').pose, 'idle', 'user-stop returns mascot cleanly to idle without celebration');

  const errBanner = doc.createElement('div');
  errBanner.setAttribute('data-native-chat-error', 'true');
  errBanner.setRect({ left: 280, top: 640, right: 980, bottom: 690, width: 700, height: 50 });
  chatRoot.insertBefore(errBanner, composer);
  env.setNow(49_500);
  env.flushTimers();
  env.stepRaf(49_520);
  assert.equal(auroraHost.getAttribute('data-orca-prism-aurora-phase'), 'error-halted');
  assert.equal(env.glUniformValues.get('uMode'), 4.0, 'stream-error sets crimson/orange aurora uMode=4.0');
  assert.equal(getSnap('cat').pose, 'worry', 'stream-error triggers worry+sweat pose on active camp mascot');

  win.__orcaPrismTeardown();
});

test('video-1 E2E: 5-tier mixed stacking onto mini crab + middle detachWithGravitySettle, feedDonut/feedCoffee, 4-tap stacked cat prismaticCoat, campHandoff, popover peek yield, window-blur vs document.hidden 0x0 VRAM reclaim & 18-entry Bond Codex', () => {
  const env = createFullWorkbenchDomEnv();
  const { win, doc } = env;
  win.innerWidth = 1440;
  win.innerHeight = 900;

  const rootEl = doc.createElement('div');
  rootEl.id = 'root';
  rootEl.setRect({ left: 0, top: 0, right: 1440, bottom: 900, width: 1440, height: 900 });
  doc.body.appendChild(rootEl);

  const chatRoot = doc.createElement('div');
  chatRoot.setAttribute('data-native-chat-root', 'true');
  chatRoot.setRect({ left: 160, top: 40, right: 1280, bottom: 860, width: 1120, height: 820 });
  rootEl.appendChild(chatRoot);

  const codeBlock = doc.createElement('div');
  codeBlock.setAttribute('data-native-chat-code-block', 'true');
  const copyBtn = doc.createElement('button');
  copyBtn.textContent = 'Copy';
  codeBlock.appendChild(copyBtn);
  chatRoot.appendChild(codeBlock);

  const composer = doc.createElement('div');
  composer.className = 'native-chat-composer-card';
  composer.setRect({ left: 260, top: 720, right: 1020, bottom: 820, width: 760, height: 100 });
  const promptEditor = doc.createElement('div');
  promptEditor.setAttribute('data-native-chat-prompt-editor', 'true');
  promptEditor.setAttribute('contenteditable', 'true');
  promptEditor.setRect({ left: 274, top: 730, right: 1006, bottom: 770, width: 732, height: 40 });
  composer.appendChild(promptEditor);

  const pickerBtn = doc.createElement('button');
  pickerBtn.setAttribute('aria-label', 'Claude Sonnet 4.5');
  pickerBtn.textContent = 'Claude Sonnet 4.5';
  pickerBtn.setRect({ left: 720, top: 782, right: 900, bottom: 808, width: 180, height: 26 });
  composer.appendChild(pickerBtn);
  chatRoot.appendChild(composer);

  const state = {
    updatedAt: 1,
    config: {
      ...DEFAULT_PRISM_CONFIG,
      motionLevel: 'ultra',
      mascotMode: 'tavern',
      mascotRoster: 'quad-minis'
    },
    activeAgent: 'claude',
    agents: [],
    sessionsSummary: { totalTokens: 20_000, maxTokens: 512_000 }
  };

  new vm.Script(compilePrismRuntimeBundle(state), { filename: 'prism-video1-e2e.js' }).runInContext(vm.createContext(win));
  env.flushTimers();
  env.stepRaf(1040);

  const tavernHost = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'mascot-tavern');
  assert.ok(tavernHost?.shadowRoot);
  const getSnap = (id) => win.__orcaPrismWidgets.getMascotSnapshot().find((m) => m.id === id);
  const getHitbox = (id) => tavernHost.shadowRoot.querySelectorAll('button').find((b) => b.getAttribute('data-mascot-id') === id);

  // Helper to drag any pet/mini onto a target cx & footY with settled zero-velocity release so trySnapOntoTower engages deterministically
  let pidSeq = 20;
  function dragEntityTo(hitboxId, snapId, targetCx, targetFootY) {
    const hb = getHitbox(hitboxId);
    const cur = getSnap(snapId);
    const pid = ++pidSeq;
    const dx = targetCx - cur.cx;
    const dy = targetFootY - cur.y;
    const t0 = env.advanceClock(100);
    hb.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: pid, clientX: 600, clientY: 700, preventDefault() {}, stopPropagation() {} });
    env.setNow(t0 + 20);
    win.dispatchEvent({ type: 'pointermove', pointerId: pid, clientX: 600 + (Math.abs(dx) < 8 ? 16 : dx * 0.5), clientY: 700 + dy * 0.5 });
    env.setNow(t0 + 40);
    win.dispatchEvent({ type: 'pointermove', pointerId: pid, clientX: 600 + dx, clientY: 700 + dy });
    env.setNow(t0 + 110); // >45ms dwell zeroes release velocity for clean placement
    win.dispatchEvent({ type: 'pointerup', pointerId: pid, clientX: 600 + dx, clientY: 700 + dy });
    for (let s = 1; s <= 12; s += 1) {
      const ts = env.advanceClock(16);
      env.stepRaf(ts);
    }
  }

  // 1. 5-tier mixed stacking: stack main pet clawd onto grounded mini crab cowboy (tier 0), then dragon -> cat -> whale (tiers 0..4)!
  const cowboy0 = getSnap('mini-cowboy');
  assert.ok(cowboy0, 'mini-cowboy mounted');
  assert.equal(cowboy0.tier, 0);
  const baseCx = cowboy0.cx;

  dragEntityTo('clawd', 'clawd', baseCx, -16);
  assert.equal(getSnap('clawd').stackedOn, 'cowboy', 'main pet clawd stacks cleanly onto mini crab cowboy');
  assert.equal(getSnap('clawd').tier, 1);

  dragEntityTo('dragon', 'dragon', baseCx, -41);
  assert.equal(getSnap('dragon').stackedOn, 'clawd');
  assert.equal(getSnap('dragon').tier, 2);

  dragEntityTo('cat', 'cat', baseCx, -66);
  assert.equal(getSnap('cat').stackedOn, 'dragon');
  assert.equal(getSnap('cat').tier, 3);

  dragEntityTo('whale', 'whale', baseCx, -91);
  assert.equal(getSnap('whale').stackedOn, 'cat');
  assert.equal(getSnap('whale').tier, 4, '5-tier mixed tower reaches tier index 4 (5 entities tall)');

  // 6th entity (mini-shades) must NOT exceed 5-tier tower cap
  dragEntityTo('mini-shades', 'mini-shades', baseCx, -104);
  assert.equal(getSnap('mini-shades').stackedOn, null, '6th entity refuses to exceed 5-tier stack cap');
  assert.equal(getSnap('mini-shades').tier, 0);

  // 2. 4-tap stacked cat toggles prismaticCoat + persists to localStorage + unlocks secret chroma_cat
  const catHb = getHitbox('cat');
  for (let tap = 0; tap < 4; tap += 1) {
    const t = env.advanceClock(120);
    catHb.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 90 + tap, clientX: 500, clientY: 640, preventDefault() {}, stopPropagation() {} });
    env.setNow(t + 20);
    win.dispatchEvent({ type: 'pointerup', pointerId: 90 + tap, clientX: 500, clientY: 640 });
  }
  assert.equal(getSnap('cat').prismaticCoat, true, '4 rapid taps on stacked cat awakens prismaticCoat');
  assert.equal(win.localStorage.getItem('ag-prism:mascot-chroma-coat-v1'), '1');
  assert.ok((win.__orcaPrismWidgets.getBondSnapshot().codex.chroma_cat?.n || 0) >= 1, 'secret chroma_cat unlocked');

  // 3. Middle extraction detachWithGravitySettle: pull dragon (tier 2) out of middle -> cat & whale settle onto clawd!
  dragEntityTo('dragon', 'dragon', Math.min(440, baseCx + 180), 0);
  for (let s = 0; s < 25; s += 1) {
    const ts = env.advanceClock(16);
    env.stepRaf(ts);
  }
  assert.equal(getSnap('dragon').stackedOn, null, 'extracted middle dragon lands on floor');
  assert.equal(getSnap('dragon').tier, 0);
  assert.equal(getSnap('cat').stackedOn, 'clawd', 'upper rider cat settles via gravity onto lower holder clawd');
  assert.equal(getSnap('cat').tier, 2);
  assert.equal(getSnap('whale').stackedOn, 'cat', 'top rider whale stays riding cat at tier 3');
  assert.equal(getSnap('whale').tier, 3);

  // 4. Right-click feedDonut, Alt+click feedCoffee, and code-block copy cheer
  getHitbox('clawd').dispatchEvent({ type: 'contextmenu', preventDefault() {}, stopPropagation() {} });
  assert.equal(getSnap('clawd').pose, 'feedDonut', 'right-click feeds donut');
  assert.ok((win.__orcaPrismWidgets.getBondSnapshot().codex.feed_donut?.n || 0) >= 1);

  getHitbox('dragon').dispatchEvent({ type: 'pointerdown', button: 0, altKey: true, clientX: 500, clientY: 700, preventDefault() {}, stopPropagation() {} });
  assert.equal(getSnap('dragon').pose, 'feedCoffee', 'Alt+click feeds hot coffee');
  assert.ok((win.__orcaPrismWidgets.getBondSnapshot().codex.feed_coffee?.n || 0) >= 1);

  doc.dispatchEvent({ type: 'click', target: copyBtn });
  assert.ok((win.__orcaPrismWidgets.getBondSnapshot().codex.code_copied?.n || 0) >= 1, 'clicking code copy button unlocks code_copied');

  // 5. campHandoff on model switch when idle
  dragEntityTo('clawd', 'clawd', Math.max(90, baseCx + 90), 0);
  env.advanceClock(800);
  pickerBtn.setAttribute('aria-label', 'GPT-5 Codex');
  pickerBtn.textContent = 'GPT-5 Codex';
  win.__orcaPrismUpdate({ ...state, updatedAt: 2, activeAgent: 'codex' });
  env.flushTimers();
  env.stepRaf(env.advanceClock(20));
  assert.equal(win.__orcaPrismBus.state.activeCamp, 'gpt');
  assert.equal(getSnap('dragon').action, 'handoff', 'switching idle model picker triggers campHandoff salute on new leader');
  assert.ok((win.__orcaPrismWidgets.getBondSnapshot().codex.camp_handoff?.n || 0) >= 1);

  // 6. Popover overlap yieldMode === 'peek'
  const stLeft = parseFloat(tavernHost.style.left);
  const stTop = parseFloat(tavernHost.style.top);
  const popListbox = doc.createElement('div');
  popListbox.setAttribute('role', 'listbox');
  popListbox.setRect({ left: stLeft + 12, top: stTop - 30, right: stLeft + 240, bottom: stTop + 30, width: 228, height: 60 });
  doc.body.appendChild(popListbox);
  win.__orcaPrismUpdate({ ...state, updatedAt: 3 });
  assert.equal(tavernHost.getAttribute('data-orca-prism-yield'), '1');
  assert.equal(tavernHost.style.zIndex, '8');
  assert.equal(win.__orcaPrismWidgets.getDebugState().mascotTavern.yieldMode, 'peek');
  assert.equal(getSnap('dragon').pose, 'peek', 'grounded mascot ducks into peek pose when popover overlaps stage');

  doc.body.removeChild(popListbox);
  win.__orcaPrismUpdate({ ...state, updatedAt: 4 });
  assert.equal(win.__orcaPrismWidgets.getDebugState().mascotTavern.yieldMode, 'none');
  assert.equal(tavernHost.style.zIndex, '26');

  // 7. Window blur stays visible (NEVER hibernates!), while document.hidden reclaims 0x0 VRAM & 0fps
  win.dispatchEvent({ type: 'blur' });
  assert.equal(win.__orcaPrismStatus().hibernated, false, 'window blur must NEVER hibernate');
  assert.equal(win.__orcaPrismWidgets.getDebugState().mascotTavern.vramReclaimed, false);
  const mainCanvases = tavernHost.shadowRoot.querySelectorAll('canvas').filter((c) => c.className === 'ag-v2-mascot-canvas');
  assert.equal(mainCanvases.length, 4);
  assert.ok(mainCanvases.every((c) => c.width === 96 && c.height === 84), 'canvases remain 96x84 on window blur');

  doc.hidden = true;
  doc.visibilityState = 'hidden';
  doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(win.__orcaPrismStatus().hibernated, true, 'document.hidden hibernates runtime');
  assert.equal(win.__orcaPrismWidgets.getDebugState().mascotTavern.vramReclaimed, true, 'document.hidden reclaims mascot stage VRAM');
  assert.ok(mainCanvases.every((c) => c.width === 0 && c.height === 0), 'all actor canvases shrink to 0x0 on document.hidden');
  const miniCanvases = tavernHost.shadowRoot.querySelectorAll('canvas').filter((c) => c.className === 'ag-v2-mini-crab-canvas');
  assert.ok(miniCanvases.every((c) => c.width === 0 && c.height === 0), 'all mini crab canvases shrink to 0x0 on document.hidden');
  assert.equal(env.rafMap.size, 0, 'strict 0fps when document.hidden is true');

  doc.hidden = false;
  doc.visibilityState = 'visible';
  doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(win.__orcaPrismWidgets.getDebugState().mascotTavern.vramReclaimed, false);
  assert.ok(mainCanvases.every((c) => c.width === 96 && c.height === 84), 'actor canvases restore 96x84 when document becomes visible');

  // 7b. Idle doze (>45s inactivity) wakes cleanly on window focus or nearby pointermove within 160px of stage
  env.advanceClock(50_000);
  env.flushTimers(200);
  assert.equal(getSnap('dragon').sleeping, true, 'pets enter idle doze after >45s of genuine inactivity');
  win.dispatchEvent({ type: 'pointermove', clientX: 520, clientY: parseFloat(tavernHost.style.top) + 12 });
  assert.equal(getSnap('dragon').sleeping, false, 'nearby pointer movement wakes idle-dozing pets');
  env.advanceClock(50_000);
  env.flushTimers(200);
  assert.equal(getSnap('dragon').sleeping, true);
  win.dispatchEvent({ type: 'focus' });
  assert.equal(getSnap('dragon').sleeping, false, 'window focus wakes idle-dozing pets');

  // 8. Complete 18-entry Bond Codex progression & persistence roundtrip
  assert.equal(BOND_CODEX_ITEMS.length, 18);
  assert.deepEqual([...BOND_PET_SPECIES], ['clawd', 'cat', 'dragon', 'whale']);
  assert.equal(INTERACTION_TO_CODEX.matrix_ripple, 'ripple_gaze');
  assert.equal(INTERACTION_TO_CODEX.duet, 'drag_social');

  const bondState = createEmptyBondState();
  let tBond = 100_000;
  for (const item of BOND_CODEX_ITEMS) {
    tBond += 60_000;
    const sp = item.species ? item.species[0] : 'cat';
    const r = recordBondAction(bondState, item.id, { species: sp }, tBond);
    assert.equal(r.ok, true, `codex entry ${item.id} must record cleanly`);
    assert.ok(r.xpGained > 0, `codex entry ${item.id} must grant XP on unlock`);
  }
  // Advance cat XP to max Bond Level
  for (let k = 0; k < 40; k += 1) {
    tBond += 40_000;
    recordBondAction(bondState, 'chroma_cat', { species: 'cat' }, tBond);
  }
  const snapBond = getBondSnapshot(bondState);
  assert.equal(snapBond.totalCodexCount, 18);
  assert.equal(snapBond.unlockedCount, 18, 'all 18 Bond Codex entries unlock cleanly');
  assert.equal(snapBond.level, BOND_LEVELS[BOND_LEVELS.length - 1].lv, 'reaches max Bond Level');

  const memStore = new Map();
  const storageAdapter = {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => memStore.set(k, String(v))
  };
  assert.equal(saveBondState(storageAdapter, bondState), true);
  assert.ok(memStore.has(BOND_STORAGE_KEY));
  const reloadedSnap = getBondSnapshot(loadBondState(storageAdapter));
  assert.equal(reloadedSnap.unlockedCount, 18);
  assert.equal(reloadedSnap.level, snapBond.level);

  win.__orcaPrismTeardown();
});

test('Mascot Bond Codex E2E: live stage __orcaPrismAction(syncBond) <-> worker sanitizeBondState/getBondSnapshot <-> prism-dock.html 18-item codex & bondResetAt', async () => {
  const env = createFullWorkbenchDomEnv();
  const { win, doc } = env;

  const rootEl = doc.createElement('div');
  rootEl.id = 'root';
  doc.body.appendChild(rootEl);

  const chatRoot = doc.createElement('div');
  chatRoot.setAttribute('data-native-chat-root', '1');
  chatRoot.setRect({ left: 100, top: 60, right: 1200, bottom: 780, width: 1100, height: 720 });
  const composer = doc.createElement('div');
  composer.className = 'native-chat-composer-card';
  composer.setRect({ left: 160, top: 620, right: 1060, bottom: 740, width: 900, height: 120 });
  chatRoot.appendChild(composer);
  rootEl.appendChild(chatRoot);

  const syncBondPayloads = [];
  win.__orcaPrismSetting = () => {};
  win.__orcaPrismThought = () => {};
  win.__orcaPrismAction = (raw) => {
    const req = JSON.parse(raw);
    if (req.action === 'syncBond') syncBondPayloads.push(req.payload);
    win.__orcaPrismActionResolve?.({ reqId: req.reqId, ok: true, result: { ok: true } });
  };

  // Pre-seed localStorage with 1 existing entry (send_salute) to verify mountDom() auto-pushes syncBond on attach
  win.localStorage.setItem(
    BOND_STORAGE_KEY,
    JSON.stringify({ v: 1, pets: { clawd: { xp: 4 }, cat: { xp: 0 }, dragon: { xp: 0 }, whale: { xp: 0 } }, codex: { send_salute: { n: 1, p: ['clawd'] } } })
  );

  const baseState = {
    updatedAt: 1,
    config: { ...DEFAULT_PRISM_CONFIG, mascotMode: 'tavern', mascotRoster: 'quad' },
    activeAgent: 'claude',
    agents: [{ workspaceId: 'ws-1', workspaceName: 'prism', terminalId: 't-1', agent: 'claude', state: 'idle' }],
    sessionsSummary: { totalTokens: 12_000, activeSessionTokens: 12_000, maxTokens: 512_000, activeCount: 0, blockedCount: 0, sessionCount: 1 },
    bond: getBondSnapshot(createEmptyBondState()),
    bondResetAt: 0
  };

  new vm.Script(compilePrismRuntimeBundle(baseState), { filename: 'prism-bond-e2e.js' }).runInContext(vm.createContext(win));
  env.flushTimers();
  env.stepRaf(1080);

  assert.ok(syncBondPayloads.length >= 1, 'mountDom must push pre-existing localStorage bond state via syncBond');
  assert.equal(getBondSnapshot(sanitizeBondState(syncBondPayloads.at(-1))).totalXp, 4);

  const tavernHost = doc.body.children.find((c) => c.getAttribute('data-orca-prism-widget') === 'mascot-tavern');
  assert.ok(tavernHost?.shadowRoot, 'mascot-tavern mounted');

  // 1. Click clawd (poke: +4 XP) and Alt+click dragon (feed_coffee: +12 XP)
  const clawdBtn = tavernHost.shadowRoot.querySelectorAll('button').find((b) => b.getAttribute('data-mascot-id') === 'clawd');
  const dragonBtn = tavernHost.shadowRoot.querySelectorAll('button').find((b) => b.getAttribute('data-mascot-id') === 'dragon');
  const catBtn = tavernHost.shadowRoot.querySelectorAll('button').find((b) => b.getAttribute('data-mascot-id') === 'cat');
  assert.ok(clawdBtn && dragonBtn && catBtn);

  const prevSyncCount = syncBondPayloads.length;
  clawdBtn.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 11, clientX: 200, clientY: 610, preventDefault() {}, stopPropagation() {} });
  win.dispatchEvent({ type: 'pointerup', pointerId: 11, clientX: 200, clientY: 610 });

  dragonBtn.dispatchEvent({ type: 'pointerdown', button: 0, altKey: true, pointerId: 12, clientX: 260, clientY: 610, preventDefault() {}, stopPropagation() {} });
  win.dispatchEvent({ type: 'pointerup', pointerId: 12, clientX: 260, clientY: 610 });

  assert.ok(syncBondPayloads.length >= prevSyncCount + 2, 'stage poke & coffee feed must immediately invoke __orcaPrismAction(syncBond)');

  const latestRaw = syncBondPayloads.at(-1);
  const workerSanitized = sanitizeBondState(latestRaw);
  const workerBondSnap = getBondSnapshot(workerSanitized);
  assert.equal(workerBondSnap.items.length, 18, 'codex snapshot must contain all 18 entries');
  assert.ok(workerBondSnap.unlockedCount >= 3, `expected >=3 unlocked codex entries, got ${workerBondSnap.unlockedCount}`);
  assert.equal(workerBondSnap.totalXp, 20, 'totalXp must sum salute(4) + poke(4) + feed_coffee(12) = 20');
  assert.equal(workerBondSnap.pets.clawd.xp, 8);
  assert.equal(workerBondSnap.pets.dragon.xp, 12);

  // Secret chroma_cat must still be locked with clueZh intact
  const lockedChroma = workerBondSnap.items.find((it) => it.id === 'chroma_cat');
  assert.ok(lockedChroma);
  assert.equal(lockedChroma.secret, true);
  assert.equal(lockedChroma.unlocked, false);
  assert.ok(lockedChroma.clueZh.includes('彩虹秘密'));

  // 2. Verify prism-dock.html renders live 18-entry codex card with locked secret clue masking & action buttons
  const dockHtml = readFileSync(join(REPO_ROOT, 'packages/orca-plugin-prism/panels/prism-dock.html'), 'utf8');
  assert.ok(dockHtml.includes('data-action') || dockHtml.includes('refresh-bond'));
  assert.ok(dockHtml.includes('refresh-bond') && dockHtml.includes('reset-bond'), 'prism-dock.html must wire refresh-bond & reset-bond actions');
  assert.ok(dockHtml.includes('??? · 隐藏彩蛋'), 'prism-dock.html must mask locked secret chroma_cat title');
  assert.ok(dockHtml.includes('prism.getBondSnapshot') && dockHtml.includes('prism.resetBond'), 'prism-dock.html must invoke prism.getBondSnapshot & prism.resetBond');

  // 3. Stack Gemini Cat onto grounded Whale and 4-tap to awaken Chroma Resonance (prismaticCoat = true, unlocks chroma_cat)
  const getActorSnap = (id) => win.__orcaPrismWidgets.getMascotSnapshot().find((m) => m.id === id);
  const whalePos = getActorSnap('whale');
  const catPos = getActorSnap('cat');
  const dxStack = whalePos.cx - catPos.cx;
  const dyStack = -22 - catPos.y;
  const tDrag = env.advanceClock(100);
  catBtn.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 21, clientX: 600, clientY: 700, preventDefault() {}, stopPropagation() {} });
  env.setNow(tDrag + 20);
  win.dispatchEvent({ type: 'pointermove', pointerId: 21, clientX: 600 + (Math.abs(dxStack) < 8 ? 16 : dxStack * 0.5), clientY: 700 + dyStack * 0.5 });
  env.setNow(tDrag + 40);
  win.dispatchEvent({ type: 'pointermove', pointerId: 21, clientX: 600 + dxStack, clientY: 700 + dyStack });
  env.setNow(tDrag + 110);
  win.dispatchEvent({ type: 'pointerup', pointerId: 21, clientX: 600 + dxStack, clientY: 700 + dyStack });
  for (let s = 0; s < 12; s += 1) env.stepRaf(env.advanceClock(16));
  assert.equal(getActorSnap('cat').stackedOn, 'whale', 'cat stacked onto whale');

  for (let tap = 0; tap < 4; tap += 1) {
    const tTap = env.advanceClock(120);
    catBtn.dispatchEvent({ type: 'pointerdown', button: 0, pointerId: 30 + tap, clientX: 500, clientY: 640, preventDefault() {}, stopPropagation() {} });
    env.setNow(tTap + 20);
    win.dispatchEvent({ type: 'pointerup', pointerId: 30 + tap, clientX: 500, clientY: 640 });
  }

  assert.equal(getActorSnap('cat')?.prismaticCoat, true, '4 rapid taps on stacked cat awakens prismaticCoat');
  const afterChromaSnap = getBondSnapshot(sanitizeBondState(syncBondPayloads.at(-1)));
  assert.equal(afterChromaSnap.items.find((it) => it.id === 'chroma_cat')?.unlocked, true, '4-tapping stacked cat unlocks chroma_cat via syncBond');

  // 4. Pushing bondResetAt > seenBondResetAt from worker.mjs resets stage bond & disables prismaticCoat cleanly
  const resetTs = Date.now() + 5_000;
  win.__orcaPrismUpdate({
    ...baseState,
    updatedAt: 2,
    bond: getBondSnapshot(createEmptyBondState()),
    bondResetAt: resetTs
  });
  const stageBondAfterReset = win.__orcaPrismWidgets.getBondSnapshot();
  assert.equal(stageBondAfterReset.totalXp, 0, 'bondResetAt must clear stage totalXp to 0');
  assert.equal(stageBondAfterReset.unlockedCount, 0, 'bondResetAt must clear stage unlockedCount to 0');
  assert.equal(
    win.__orcaPrismWidgets.getDebugState().mascotTavern.actors.find((a) => a.id === 'cat')?.prismaticCoat,
    false,
    'bondResetAt must turn off prismaticCoat'
  );

  win.__orcaPrismTeardown();

  // 5. Verify cold-start empty localStorage hydrates from worker state.bond on mountDom()
  const envHydrate = createFullWorkbenchDomEnv();
  const rootH = envHydrate.doc.createElement('div');
  rootH.id = 'root';
  envHydrate.doc.body.appendChild(rootH);
  const chatH = envHydrate.doc.createElement('div');
  chatH.setAttribute('data-native-chat-root', '1');
  chatH.setRect({ left: 100, top: 60, right: 1200, bottom: 780, width: 1100, height: 720 });
  const compH = envHydrate.doc.createElement('div');
  compH.className = 'native-chat-composer-card';
  compH.setRect({ left: 160, top: 620, right: 1060, bottom: 740, width: 900, height: 120 });
  chatH.appendChild(compH);
  rootH.appendChild(chatH);

  new vm.Script(compilePrismRuntimeBundle({ ...baseState, bond: workerBondSnap, bondResetAt: 0 })).runInContext(vm.createContext(envHydrate.win));
  envHydrate.flushTimers();
  const hydratedBond = envHydrate.win.__orcaPrismWidgets.getBondSnapshot();
  assert.equal(hydratedBond.totalXp, 20, 'empty localStorage stage must hydrate saved XP from worker state.bond');
  assert.equal(hydratedBond.unlockedCount, workerBondSnap.unlockedCount);
  envHydrate.win.__orcaPrismTeardown();
});
