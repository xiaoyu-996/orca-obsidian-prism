// Unified Browser Widget Registry & Runtime Builder (Zero-port CDP Runtime.addBinding RPCs + Settings Bridge)

import { PRISM_VERSION, DEFAULT_PRISM_CONFIG, SCENE_PRESETS } from '../../../prism-shared/schema.mjs';
import { ACCENT_PRESETS, ORCA_AGENT_FAMILIES } from '../../../prism-shared/agent-accents.mjs';
import { attachComposerLayoutHelpers } from './composer-layout-orca.mjs';
import {
  SUPPORTED_THOUGHT_LANGS, ORCA_TOOL_VERBS, normalizeTargetLang, translateToolVerb,
  protectCodeAndPaths, restoreCodeAndPaths, hashThoughtContent, createThoughtFastCache, buildThoughtTranslatorWidgetCode
} from './thought-translator-orca.mjs';
import {
  VIAL_WAVE_NODES, VIAL_FIXED_DT, VIAL_MAX_FRAME_DT, VIAL_MAX_SUBSTEPS, VIAL_DEFAULT_MAX_TOKENS,
  PROMPT_CACHE_5M_SEC, PROMPT_CACHE_1H_SEC, computePromptCacheUrgency, evaluateContextGuard,
  normalizeQuotaTelemetry, createShallowWaterVial, buildVialPhysicsWidgetCode
} from './vial-physics-orca.mjs';
import {
  MAX_STACK_TIER, MASCOT_PIXEL_SCALE, SPECIES_CATALOG, MINI_SPECIES, MASCOT_SPRITES, TAVERN_PROPS,
  resolveTavernPropForHour, normalizeAgentActivityState, resolveMascotSpeciesForAgent,
  mapAgentsToTavernRoster, createStackingPhysics, createTavernMotionEngine, detectPetEncounter, buildMascotTavernWidgetCode
} from './mascot-tavern-orca.mjs';
import {
  EFFORT_LEVELS, PERIODIC_AGENT_ELEMENTS, getPeriodicElementById, computeLiveAgentCounts,
  computeCrystalFacetGlints, buildLaunchPayload, buildPeriodicLauncherWidgetCode
} from './periodic-launcher-orca.mjs';

export const WIDGET_MODULES = Object.freeze([
  Object.freeze({
    id: 'thoughtTranslator', name: '0ms NativeChat Thought & Tool-Verb Translator',
    configKeys: Object.freeze(['thoughtTranslate', 'thoughtDisplayMode', 'thoughtTargetLang', 'translateToolVerbs', 'aiApiBaseUrl', 'aiModel']),
    buildCode: buildThoughtTranslatorWidgetCode
  }),
  Object.freeze({
    id: 'vialPhysics', name: '512K Shallow-Water Physics Vial & Quota Capsule',
    configKeys: Object.freeze(['vialPhysics', 'contextGuardThreshold']), buildCode: buildVialPhysicsWidgetCode
  }),
  Object.freeze({
    id: 'mascotTavern', name: 'Parallel Multi-Agent Pixel Mascot Starlight Tavern',
    configKeys: Object.freeze(['mascotMode', 'mascotRoster', 'mascotHolidaySnow']), buildCode: buildMascotTavernWidgetCode
  }),
  Object.freeze({
    id: 'periodicLauncher', name: 'Multi-Agent x Effort Periodic Table & Cut-Crystal Launcher',
    configKeys: Object.freeze(['periodicLauncher', 'effortCrystal']), buildCode: buildPeriodicLauncherWidgetCode
  })
]);

export function buildWidgetsBrowserCode() {
  return `(function (global) {
  'use strict';
  if (!global) return;
  if (global.__orcaPrismWidgets && typeof global.__orcaPrismWidgets.unmount === 'function') {
    try { global.__orcaPrismWidgets.unmount(); } catch (_) {}
  }

  var PRISM_VERSION = ${JSON.stringify(PRISM_VERSION)};
  var DEFAULT_CFG = ${JSON.stringify(DEFAULT_PRISM_CONFIG)};
  var PRESETS = ${JSON.stringify(SCENE_PRESETS)};
  var ACCENTS = ${JSON.stringify(ACCENT_PRESETS)};
  var FAMILIES = ${JSON.stringify(ORCA_AGENT_FAMILIES)};
  var MODULE_IDS = ${JSON.stringify(WIDGET_MODULES.map((m) => m.id))};
  var DOCK_TAB_SEL = '[aria-label*="Obsidian Prism" i], [title*="Obsidian Prism" i], [aria-label*="黑曜棱镜"], [title*="黑曜棱镜"], [data-plugin-id*="obsidian-prism" i]';

  var docRef = null, winRef = global, mounted = false, ownsStandaloneResolvers = false, standaloneSeq = 0;
  var extCallSetting = null, extCallThought = null, extCallAction = null, extOpenDockTab = null;
  var standaloneThoughtMap = new Map(), standaloneActionMap = new Map();
  var currentState = { config: Object.assign({}, DEFAULT_CFG), agents: [], sessionsSummary: {} };
  var visibilityHandler = null, layoutObserver = null, anchorSyncTimer = 0, dockRetryTimer = 0;
  var activeTimers = new Set(), activeRafs = new Set();
  var settingsHost = null, settingsPresetBtns = [];

  function getDoc() { return docRef || (winRef && winRef.document) || (typeof document !== 'undefined' ? document : null); }
  function getWin() { return winRef || global; }
  function isHidden() { var d = getDoc(); return Boolean(d && (d.hidden === true || d.visibilityState === 'hidden')); }
  function now() { var w = getWin(); return w && w.performance && typeof w.performance.now === 'function' ? w.performance.now() : Date.now(); }
  function getStorage() { var w = getWin(); try { return w && w.localStorage ? w.localStorage : null; } catch (_) { return null; } }
  function attachShadowSafe(h) {
    if (h && typeof h.attachShadow === 'function') { try { return h.shadowRoot || h.attachShadow({ mode: 'open' }); } catch (_) {} }
    return h;
  }
  function trackedSetTimeout(fn, delay) {
    var w = getWin(), id = ((w && typeof w.setTimeout === 'function') ? w.setTimeout.bind(w) : setTimeout)(() => { activeTimers.delete(id); fn(); }, delay);
    activeTimers.add(id); return id;
  }
  function trackedClearTimeout(id) {
    if (!id) return; activeTimers.delete(id);
    var w = getWin(); try { ((w && typeof w.clearTimeout === 'function') ? w.clearTimeout.bind(w) : clearTimeout)(id); } catch (_) {}
  }
  function trackedRaf(fn) {
    var w = getWin(), rAF = w && typeof w.requestAnimationFrame === 'function' ? w.requestAnimationFrame.bind(w) : null;
    if (!rAF) return 0;
    var id = rAF((ts) => { activeRafs.delete(id); fn(ts); });
    activeRafs.add(id); return id;
  }
  function trackedCaf(id) {
    if (!id) return; activeRafs.delete(id);
    var w = getWin(); if (w && typeof w.cancelAnimationFrame === 'function') { try { w.cancelAnimationFrame(id); } catch (_) {} }
  }
  function clearAllTrackedAsync() {
    activeTimers.forEach(trackedClearTimeout); activeTimers.clear();
    activeRafs.forEach(trackedCaf); activeRafs.clear();
  }
  function parseMsg(raw) {
    if (!raw) return null;
    try { return typeof raw === 'object' ? raw : (typeof raw === 'string' ? JSON.parse(raw) : null); } catch (_) { return null; }
  }
  function ensureStandaloneResolvers() {
    var w = getWin(); if (!w) return;
    var bind = (prop, map, mapRes) => {
      if (typeof w[prop] === 'function') return;
      ownsStandaloneResolvers = true;
      w[prop] = (res) => {
        var m = parseMsg(res); if (!m || !m.reqId || !map.has(m.reqId)) return;
        var e = map.get(m.reqId); map.delete(m.reqId); trackedClearTimeout(e.timer);
        e.resolve(mapRes(m));
      };
    };
    bind('__orcaPrismThoughtResolve', standaloneThoughtMap, (m) => ({ reqId: m.reqId, ok: Boolean(m.ok), translated: typeof m.translated === 'string' ? m.translated : '', engine: m.engine || '', latencyMs: Number(m.latencyMs) || 0, error: m.error || null }));
    bind('__orcaPrismActionResolve', standaloneActionMap, (m) => ({ reqId: m.reqId, ok: Boolean(m.ok), result: m.result !== undefined ? m.result : null, error: m.error || null }));
  }
  function callSetting(patchObj) {
    if (!patchObj || typeof patchObj !== 'object') return false;
    if (typeof extCallSetting === 'function') { try { return extCallSetting(patchObj); } catch (_) { return false; } }
    var w = getWin();
    if (w && typeof w.__orcaPrismSetting === 'function') { try { w.__orcaPrismSetting(JSON.stringify(patchObj)); return true; } catch (_) { return false; } }
    return false;
  }
  function callRpc(extFn, req, map, bindingName, timeoutMs, buildPayload, failVal) {
    if (typeof extFn === 'function') { try { return Promise.resolve(extFn(req)); } catch (err) { return Promise.reject(err); } }
    var w = getWin(), reqId = (bindingName === '__orcaPrismThought' ? 'wth_' : 'wact_') + Date.now().toString(36) + '_' + (++standaloneSeq).toString(36);
    if (w && typeof w[bindingName] === 'function') {
      ensureStandaloneResolvers();
      return new Promise((resolve) => {
        var timer = trackedSetTimeout(() => { if (map.has(reqId)) { map.delete(reqId); resolve(Object.assign({ reqId, ok: false, error: 'timeout' }, failVal)); } }, timeoutMs);
        map.set(reqId, { resolve, timer });
        try { w[bindingName](JSON.stringify(buildPayload(reqId))); }
        catch (err) { trackedClearTimeout(timer); map.delete(reqId); resolve(Object.assign({ reqId, ok: false, error: String((err && err.message) || err) }, failVal)); }
      });
    }
    return Promise.resolve(Object.assign({ reqId, ok: false, error: 'binding-unavailable' }, failVal));
  }
  function callThought(req) {
    return callRpc(extCallThought, req, standaloneThoughtMap, '__orcaPrismThought', 12000, (reqId) => ({ reqId, text: String((req && req.text) || ''), targetLang: String((req && req.targetLang) || 'zh-CN'), mode: String((req && req.mode) || 'machine') }), { translated: '', engine: '', latencyMs: 0 });
  }
  function callAction(req, extraPayload) {
    var action = typeof req === 'string' ? req : String((req && req.action) || ''), payload = typeof req === 'string' ? (extraPayload || {}) : ((req && req.payload) || {});
    if (!action && typeof extCallAction !== 'function') return Promise.resolve({ reqId: 'wact_0', ok: false, result: null, error: 'binding-unavailable' });
    return callRpc(extCallAction, { action, payload }, standaloneActionMap, '__orcaPrismAction', 8000, (reqId) => ({ reqId, action, payload }), { result: null });
  }
  function tryClickDockTabOnce() {
    var d = getDoc(); if (!d || typeof d.querySelectorAll !== 'function') return false;
    try {
      var list = d.querySelectorAll(DOCK_TAB_SEL);
      for (var i = 0; i < list.length; i++) {
        var el = list[i]; if (!el) continue;
        var btn = (el.matches && el.matches('button, [role="tab"], [role="button"], a') ? el : (el.closest ? el.closest('button, [role="tab"], [role="button"], a') : null)) || el;
        var r = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { width: 1, height: 1 };
        if (r && r.width > 0 && r.height > 0 && typeof btn.click === 'function') { btn.click(); return true; }
      }
    } catch (_) {}
    return false;
  }
  function openDockTab() {
    if (typeof extOpenDockTab === 'function') { try { return extOpenDockTab(); } catch (_) {} }
    var w = getWin(); if (w && typeof w.__orcaPrismOpenDockTab === 'function') { try { return w.__orcaPrismOpenDockTab(); } catch (_) {} }
    if (dockRetryTimer) { trackedClearTimeout(dockRetryTimer); dockRetryTimer = 0; }
    if (tryClickDockTabOnce()) return true;
    dockRetryTimer = trackedSetTimeout(() => { dockRetryTimer = 0; if (mounted) tryClickDockTabOnce(); }, 120);
    return false;
  }
  function resolveAccent() {
    var cfg = currentState.config || DEFAULT_CFG, tone = cfg.accentTone || 'follow', key = tone;
    if (tone === 'follow') {
      var ag = String(currentState.activeAgent || '').trim().toLowerCase();
      key = FAMILIES[ag] ? FAMILIES[ag].accent : ag.includes('claude') ? 'amber' : (ag.includes('codex') || ag.includes('gpt')) ? 'emerald' : (ag.includes('omp') || ag.includes('kimi') || ag.includes('qwen')) ? 'iris' : (cfg.palette === 'warm' ? 'amber' : 'cobalt');
    }
    var preset = ACCENTS[key] || ACCENTS.cobalt;
    return cfg.themeMode === 'light' ? preset.light : preset.dark;
  }

  var syncingPills = false, lastComposerEl = null, anchorRafId = 0, scrollHandler = null;
  function syncComposerPills() {
    if (syncingPills || !mounted) return;
    syncingPills = true;
    try {
      var found = shared.findVisibleComposer(); lastComposerEl = found ? found.el : null;
      var slot = found ? shared.measureComposerControlSlot(found) : null;
      var vialW = widgets && widgets[1], perW = widgets && widgets[3], masW = widgets && widgets[2];
      var a = (slot && slot.slotWidth >= 72) ? perW : vialW, b = (slot && slot.slotWidth >= 72) ? vialW : perW;
      if (a && a.onAnchorSync) a.onAnchorSync(found, slot);
      if (b && b.onAnchorSync) b.onAnchorSync(found, slot);
      if (masW && masW.onAnchorSync) masW.onAnchorSync(found);
    } finally { syncingPills = false; }
  }
  function requestAnchorSync() {
    if (!mounted || anchorRafId) return;
    anchorRafId = trackedRaf(() => { anchorRafId = 0; if (mounted) syncComposerPills(); });
    if (!anchorRafId) syncComposerPills();
  }

  var shared = {
    getDoc, getWin, isHidden, syncComposerPills, requestAnchorSync,
    now, getStorage, attachShadowSafe, setTimeout: trackedSetTimeout, clearTimeout: trackedClearTimeout,
    requestAnimationFrame: trackedRaf, cancelAnimationFrame: trackedCaf, getAccent: resolveAccent,
    callSetting, callThought, callAction, openDockTab
  };
  (${attachComposerLayoutHelpers.toString()})(shared, FAMILIES);

  function refreshSettingsBridgeState() {
    var p = String((currentState.config && currentState.config.scenePreset) || 'ultra');
    for (var i = 0; i < settingsPresetBtns.length; i++) settingsPresetBtns[i].setAttribute('data-active', settingsPresetBtns[i].getAttribute('data-preset') === p ? '1' : '0');
  }
  function unmountSettingsBridge() {
    if (settingsHost && settingsHost.parentNode) settingsHost.parentNode.removeChild(settingsHost);
    settingsHost = null; settingsPresetBtns = [];
  }
  function syncSettingsQuickEntryBridge() {
    if (!mounted || (currentState.config && currentState.config.companionEnabled === false) || !shared.isSettingsOpen()) { unmountSettingsBridge(); return; }
    var doc = getDoc(); if (!doc || !doc.body) return;
    if (!settingsHost) {
      settingsHost = doc.createElement('div');
      settingsHost.setAttribute('data-orca-prism-widget', 'settings-bridge');
      settingsHost.setAttribute('data-orca-prism-owned', '1');
      var sh = attachShadowSafe(settingsHost), st = doc.createElement('style');
      st.textContent = ':host{position:fixed;top:12px;right:20px;z-index:45;font-family:system-ui,-apple-system,sans-serif;}.card{display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:999px;background:rgba(14,16,24,0.9);border:1px solid rgba(148,163,184,0.28);color:#f1f5f9;backdrop-filter:blur(16px);box-shadow:0 8px 26px rgba(0,0,0,0.42);font-size:11.5px;}.brand{font-weight:700;letter-spacing:.01em;white-space:nowrap;color:#e2e8f0;}.pills{display:inline-flex;gap:3px;padding:2px;border-radius:999px;background:rgba(30,41,59,0.72);}.pbtn{cursor:pointer;border:0;padding:2px 8px;border-radius:999px;font-size:11px;color:#cbd5e1;background:transparent;}.pbtn[data-active="1"]{background:#3b82f6;color:#fff;font-weight:600;}.open-btn{cursor:pointer;border:1px solid rgba(96,165,250,0.48);padding:3px 9px;border-radius:999px;background:rgba(37,99,235,0.22);color:#dbeafe;font-size:11px;font-weight:600;white-space:nowrap;}.open-btn:hover{background:rgba(37,99,235,0.38);border-color:#60a5fa;}';
      var card = doc.createElement('div'); card.className = 'card';
      var brand = doc.createElement('span'); brand.className = 'brand'; brand.textContent = '◆ Obsidian Prism · 黑曜棱镜';
      var pills = doc.createElement('div'); pills.className = 'pills'; settingsPresetBtns = [];
      [['ultra', '完整'], ['focus', '专注'], ['eco', '省电']].forEach((pair) => {
        var btn = doc.createElement('button'); btn.type = 'button'; btn.className = 'pbtn';
        btn.setAttribute('data-preset', pair[0]); btn.textContent = pair[1];
        btn.addEventListener('click', () => {
          var patch = Object.assign({ scenePreset: pair[0] }, (PRESETS[pair[0]] && PRESETS[pair[0]].patch) || {});
          currentState.config = Object.assign({}, currentState.config, patch);
          refreshSettingsBridgeState(); callSetting(patch);
        });
        pills.appendChild(btn); settingsPresetBtns.push(btn);
      });
      var openBtn = doc.createElement('button'); openBtn.type = 'button'; openBtn.className = 'open-btn'; openBtn.textContent = '打开控制台';
      openBtn.addEventListener('click', () => { callAction({ action: 'openControlCenter', payload: {} }); openDockTab(); });
      card.appendChild(brand); card.appendChild(pills); card.appendChild(openBtn);
      sh.appendChild(st); sh.appendChild(card); doc.body.appendChild(settingsHost);
    }
    refreshSettingsBridgeState();
  }

${buildThoughtTranslatorWidgetCode()}
${buildVialPhysicsWidgetCode()}
${buildMascotTavernWidgetCode()}
${buildPeriodicLauncherWidgetCode()}

  var widgets = [createThoughtTranslatorWidget(shared), createVialPhysicsWidget(shared), createMascotTavernWidget(shared), createPeriodicLauncherWidget(shared)];

  function mergeState(next) {
    if (!next || typeof next !== 'object') return currentState;
    currentState = Object.assign({}, currentState, next, { config: Object.assign({}, DEFAULT_CFG, currentState.config || {}, (next.config && typeof next.config === 'object') ? next.config : {}) });
    return currentState;
  }

  function scheduleAnchorSync() {
    if (!mounted || anchorSyncTimer) return;
    anchorSyncTimer = trackedSetTimeout(() => {
      anchorSyncTimer = 0; if (!mounted) return;
      syncSettingsQuickEntryBridge(); syncComposerPills();
      if (widgets[0] && widgets[0].onAnchorSync) { try { widgets[0].onAnchorSync(); } catch (_) {} }
    }, 80);
  }

  function handleVisibility() {
    var h = isHidden();
    for (var i = 0; i < widgets.length; i++) if (widgets[i].onVisibilityChange) { try { widgets[i].onVisibilityChange(h); } catch (_) {} }
  }

  var api = {
    version: PRISM_VERSION,
    modules: MODULE_IDS.slice(),
    mount(ctx) {
      if (mounted) api.unmount();
      var c = ctx && typeof ctx === 'object' ? ctx : {};
      docRef = c.doc || null; winRef = c.win || global;
      extCallSetting = typeof c.callSetting === 'function' ? c.callSetting : null;
      extCallThought = typeof c.callThought === 'function' ? c.callThought : null;
      extCallAction = typeof c.callAction === 'function' ? c.callAction : null;
      extOpenDockTab = typeof c.openDockTab === 'function' ? c.openDockTab : null;
      mounted = true;
      if (!extCallThought || !extCallAction) ensureStandaloneResolvers();
      for (var i = 0; i < widgets.length; i++) { try { widgets[i].mount(c); } catch (_) {} }
      var d = getDoc(), w = getWin();
      if (d && d.addEventListener) { visibilityHandler = handleVisibility; d.addEventListener('visibilitychange', visibilityHandler); }
      if (w && typeof w.addEventListener === 'function') {
        scrollHandler = (ev) => {
          if (ev && ev.target && ev.target.nodeType === 1 && lastComposerEl && lastComposerEl.isConnected !== false && ev.target.contains && !ev.target.contains(lastComposerEl)) return;
          requestAnchorSync();
        };
        w.addEventListener('scroll', scrollHandler, { capture: true, passive: true });
      }
      var MO = (w && w.MutationObserver) || (typeof MutationObserver === 'function' ? MutationObserver : null);
      var appRoot = d && ((typeof d.getElementById === 'function' && d.getElementById('root')) || d.body) || null;
      if (MO && appRoot) {
        try {
          layoutObserver = new MO(scheduleAnchorSync);
          layoutObserver.observe(appRoot, {
            childList: true, subtree: true, attributes: true,
            attributeFilter: ['data-shell-card-settings', 'data-settings-page', 'data-right-sidebar-open', 'data-state', 'data-shown', 'aria-expanded', 'aria-label']
          });
        } catch (_) {}
      }
      syncSettingsQuickEntryBridge();
      if (c.state || c.config) api.update(c.state || { config: c.config });
      return api;
    },
    update(nextState) {
      if (!mounted) api.mount({});
      var st = mergeState(nextState);
      syncSettingsQuickEntryBridge();
      for (var i = 0; i < widgets.length; i++) { try { widgets[i].update(st); } catch (_) {} }
      syncComposerPills();
      return st;
    },
    unmount() {
      var d = getDoc(), w = getWin();
      if (visibilityHandler && d && d.removeEventListener) { try { d.removeEventListener('visibilitychange', visibilityHandler); } catch (_) {} }
      if (scrollHandler && w && w.removeEventListener) { try { w.removeEventListener('scroll', scrollHandler, { capture: true, passive: true }); } catch (_) {} }
      visibilityHandler = scrollHandler = null;
      if (layoutObserver) { try { layoutObserver.disconnect(); } catch (_) {} layoutObserver = null; }
      if (anchorSyncTimer) { trackedClearTimeout(anchorSyncTimer); anchorSyncTimer = 0; }
      if (dockRetryTimer) { trackedClearTimeout(dockRetryTimer); dockRetryTimer = 0; }
      if (anchorRafId) { trackedCaf(anchorRafId); anchorRafId = 0; }
      lastComposerEl = null; unmountSettingsBridge();
      standaloneThoughtMap.forEach((e, id) => { trackedClearTimeout(e.timer); try { e.resolve({ reqId: id, ok: false, translated: '', engine: '', latencyMs: 0, error: 'unmount' }); } catch (_) {} });
      standaloneThoughtMap.clear();
      standaloneActionMap.forEach((e, id) => { trackedClearTimeout(e.timer); try { e.resolve({ reqId: id, ok: false, result: null, error: 'unmount' }); } catch (_) {} });
      standaloneActionMap.clear();
      if (ownsStandaloneResolvers && w) {
        try { delete w.__orcaPrismThoughtResolve; delete w.__orcaPrismActionResolve; } catch (_) { w.__orcaPrismThoughtResolve = w.__orcaPrismActionResolve = undefined; }
        ownsStandaloneResolvers = false;
      }
      for (var i = 0; i < widgets.length; i++) { try { widgets[i].unmount(); } catch (_) {} }
      clearAllTrackedAsync(); mounted = false;
      extCallSetting = extCallThought = extCallAction = extOpenDockTab = docRef = null;
    },
    getDebugState() {
      var dbg = { mounted, hidden: isHidden(), activeTimers: activeTimers.size, activeRafs: activeRafs.size };
      var mDbg = widgets[2] && widgets[2].getDebugState ? widgets[2].getDebugState() : null;
      Object.defineProperty(dbg, 'mascotTavern', { value: mDbg, enumerable: false });
      return dbg;
    },
    getMascotSnapshot() { return widgets[2] && widgets[2].getSnapshot ? widgets[2].getSnapshot() : []; },
    getBondSnapshot() { return widgets[2] && widgets[2].getBondSnapshot ? widgets[2].getBondSnapshot() : null; }
  };

  global.__orcaPrismWidgets = api;
})(typeof window !== 'undefined' ? window : globalThis);
`;
}

export const buildWidgetsBrowserRuntime = buildWidgetsBrowserCode;

export {
  SUPPORTED_THOUGHT_LANGS, ORCA_TOOL_VERBS, normalizeTargetLang, translateToolVerb,
  protectCodeAndPaths, restoreCodeAndPaths, hashThoughtContent, createThoughtFastCache, buildThoughtTranslatorWidgetCode,
  VIAL_WAVE_NODES, VIAL_FIXED_DT, VIAL_MAX_FRAME_DT, VIAL_MAX_SUBSTEPS, VIAL_DEFAULT_MAX_TOKENS,
  PROMPT_CACHE_5M_SEC, PROMPT_CACHE_1H_SEC, computePromptCacheUrgency, evaluateContextGuard,
  normalizeQuotaTelemetry, createShallowWaterVial, buildVialPhysicsWidgetCode,
  MAX_STACK_TIER, MASCOT_PIXEL_SCALE, SPECIES_CATALOG, MINI_SPECIES, MASCOT_SPRITES, TAVERN_PROPS,
  resolveTavernPropForHour, normalizeAgentActivityState, resolveMascotSpeciesForAgent,
  mapAgentsToTavernRoster, createStackingPhysics, createTavernMotionEngine, detectPetEncounter, buildMascotTavernWidgetCode,
  EFFORT_LEVELS, PERIODIC_AGENT_ELEMENTS, getPeriodicElementById, computeLiveAgentCounts,
  computeCrystalFacetGlints, buildLaunchPayload, buildPeriodicLauncherWidgetCode
};
