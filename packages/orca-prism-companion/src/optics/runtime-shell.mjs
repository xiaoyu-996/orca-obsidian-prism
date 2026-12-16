// Shared Browser Runtime Shell for Track B Optical Companion.
// Manages Unified Model Activity & FX Bus (window.__orcaPrismBus), hibernation (document.hidden/eco only),
// theme/accent resolution, resilient contract queries, managed <style> nodes, CDP RPCs, and <16ms teardown.

export function buildBrowserRuntimeShell({
  bundleVersion,
  normalizedState,
  contracts,
  opticsSource,
  widgetsSource = '',
}) {
  const widgetsMountBlock = widgetsSource
    ? `  try {\n${widgetsSource}\n  } catch (err) { markChannelHealth('widgets', 'degraded', { message: String(err?.message || err) }); }`
    : '  // Widgets bundle not present; optics-only mode active.';

  return `(function (G) {
  'use strict';
  if (!G || typeof document === 'undefined') return { ok: false, reason: 'no-document' };

  const BUNDLE_VERSION = ${JSON.stringify(bundleVersion)};
  const INITIAL_STATE = ${JSON.stringify(normalizedState)};
  const CONTRACTS = ${JSON.stringify(contracts)};
  const DOCK_TAB_SEL = '[aria-label*="Obsidian Prism" i], [title*="Obsidian Prism" i], [aria-label*="黑曜棱镜"], [title*="黑曜棱镜"], [data-plugin-id*="obsidian-prism" i]';
  const SLASH_CMD_RE = /^\\/(plan|goal|boost|teamwork|swarm|browser|compact|schedule|grill-me|learn)\\b/i;
  const UTIL_BTN_RE = /^(?:attach|附加|上传|权限|permissions?|voice|语音|dictate|microphone|add\\s+file|image|图片)[^a-z0-9]*$/i;
  const ACTIVE_AGENT_RE = /^(?:working|running|streaming|thinking|approval|blocked|waiting|awaiting|awaiting-input)$/;
  const AWAIT_AGENT_RE = /^(?:approval|blocked|waiting|awaiting|awaiting-input)$/;
  const LIFTOFF_STYLE_ID = 'orca-prism-liftoff-style';
  const LIFTOFF_CSS =
    '@keyframes orca-prism-liftoff-ring{0%{opacity:0;transform:translate3d(0,4px,0) scale(0.28)}22%{opacity:0.94}100%{opacity:0;transform:translate3d(0,-14px,0) scale(2.35)}}' +
    '@keyframes orca-prism-liftoff-pulse{0%{opacity:0;transform:translate3d(0,2px,0) scale(0.45)}24%{opacity:0.42}100%{opacity:0;transform:translate3d(0,-8px,0) scale(1.35)}}' +
    '.orca-prism-liftoff-veil{position:fixed;inset:0;z-index:45;pointer-events:none;overflow:hidden;contain:layout style}' +
    '.orca-prism-liftoff-ring{--orca-lift-mask:radial-gradient(closest-side,transparent 60%,rgba(0,0,0,0.95) 78%,rgba(0,0,0,0.38) 90%,transparent);' +
    'position:absolute;left:var(--orca-lift-x,50%);top:var(--orca-lift-y,62%);width:300px;height:300px;margin:-150px 0 0 -150px;border-radius:50%;pointer-events:none;' +
    'background:conic-gradient(from 180deg,rgba(66,133,244,0.68),rgba(155,114,203,0.62),rgba(234,67,53,0.56),rgba(251,188,4,0.60),rgba(92,198,252,0.70),rgba(66,133,244,0.68));' +
    '-webkit-mask-image:var(--orca-lift-mask);mask-image:var(--orca-lift-mask);will-change:transform,opacity;animation:orca-prism-liftoff-ring 520ms cubic-bezier(0.22,1,0.36,1) forwards}' +
    '.orca-prism-liftoff-ring::after{content:"";position:absolute;inset:14%;border-radius:50%;border:1.25px solid rgba(140,224,255,0.58);box-shadow:0 0 24px rgba(66,133,244,0.34)}' +
    '.orca-prism-liftoff-ring[data-followup="1"]{animation:orca-prism-liftoff-pulse 380ms cubic-bezier(0.22,1,0.36,1) forwards}' +
    '.orca-prism-liftoff-ring[data-theme="light"]{background:conic-gradient(from 180deg,rgba(37,99,235,0.86),rgba(124,58,237,0.82),rgba(220,38,38,0.78),rgba(217,119,6,0.82),rgba(37,99,235,0.86))}' +
    '.orca-prism-liftoff-ring[data-theme="light"]::after{border:1.5px solid rgba(37,99,235,0.64);box-shadow:0 0 22px rgba(124,58,237,0.28)}' +
    '.orca-prism-liftoff-ring[data-mono="1"]{background:conic-gradient(from 180deg,rgba(203,213,225,0.60),rgba(148,163,184,0.52),rgba(241,245,249,0.72),rgba(203,213,225,0.60))}' +
    '.orca-prism-liftoff-ring[data-mono="1"]::after{border-color:rgba(226,232,240,0.50);box-shadow:0 0 18px rgba(203,213,225,0.24)}';

  if (G.__orcaPrismRuntime && G.__orcaPrismRuntime.version === BUNDLE_VERSION && typeof G.__orcaPrismUpdate === 'function') {
    G.__orcaPrismUpdate(INITIAL_STATE);
    return { ok: true, mode: 'hot-update', version: BUNDLE_VERSION };
  }
  if (typeof G.__orcaPrismTeardown === 'function') { try { G.__orcaPrismTeardown(); } catch {} }

  let currentState = INITIAL_STATE;
  let windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
  let lastHibernated = null, tornDown = false, rpcSeq = 0;
  let dockRetryTimer = 0, activityTimer = 0, typingPauseTimer = 0;
  let lastSendAt = 0, lastTypingCharAt = 0, lastUserStopAt = 0, activityObserver = null;

  const hibernationListeners = new Set(), focusListeners = new Set(), liftoffTimers = new Set();
  const managedStyles = new Map(), savedRootVars = new Map();
  const pendingThoughtReqs = new Map(), pendingActionReqs = new Map(), lockedCampByChatRoot = new Map();
  const channelHealth = Object.create(null);
  const DEFAULT_RIM = { on: false, x: -9999, y: -9999, strength: 0, tone: 'default', dark: true, rect: null };

  function ensurePrismBus() {
    const prev = G.__orcaPrismBus;
    if (prev && typeof prev === 'object' && typeof prev.on === 'function' && typeof prev.emit === 'function') {
      const st = prev.state && typeof prev.state === 'object' ? prev.state : (prev.state = {});
      if (!st.activeCamp) st.activeCamp = 'gemini';
      if (typeof st.campKnown !== 'boolean') st.campKnown = true;
      if (!Array.isArray(st.workingCamps)) st.workingCamps = [];
      if (typeof st.streaming !== 'boolean') st.streaming = false;
      if (!st.streamTier) st.streamTier = 2;
      if (typeof st.orchestrator !== 'boolean') st.orchestrator = false;
      if (!st.phase) st.phase = 'idle';
      if (typeof st.awaitingDecision !== 'boolean') st.awaitingDecision = false;
      if (typeof st.hasError !== 'boolean') st.hasError = false;
      if (typeof st.isEmptyConversation !== 'boolean') st.isEmptyConversation = true;
      if (!st.rimLight || typeof st.rimLight !== 'object') st.rimLight = Object.assign({}, DEFAULT_RIM);
      return prev;
    }
    const map = new Map();
    const created = {
      state: {
        activeCamp: 'gemini', campKnown: true, workingCamps: [], streaming: false,
        streamTier: 2, orchestrator: false, phase: 'idle', awaitingDecision: false,
        hasError: false, isEmptyConversation: true, rimLight: Object.assign({}, DEFAULT_RIM),
      },
      on(ev, fn) {
        if (!ev || typeof fn !== 'function') return () => {};
        let set = map.get(ev);
        if (!set) { set = new Set(); map.set(ev, set); }
        set.add(fn);
        return () => { set.delete(fn); };
      },
      emit(ev, payload) {
        const set = map.get(ev);
        if (!set || set.size === 0) return;
        for (const fn of [...set]) { try { fn(payload); } catch {} }
      },
    };
    G.__orcaPrismBus = created;
    return created;
  }

  const bus = ensurePrismBus();
  const nowMs = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

  function parseRpcPayload(raw) {
    if (!raw) return null;
    if (typeof raw === 'object') return raw;
    if (typeof raw === 'string') { try { return JSON.parse(raw); } catch { return null; } }
    return null;
  }

  function callSettingPatch(patchObj) {
    if (tornDown || !patchObj || typeof patchObj !== 'object' || typeof G.__orcaPrismSetting !== 'function') return false;
    try { G.__orcaPrismSetting(JSON.stringify(patchObj)); return true; } catch { return false; }
  }

  function resolvePendingRpc(map, raw, format) {
    const msg = parseRpcPayload(raw);
    if (!msg || !msg.reqId || !map.has(msg.reqId)) return;
    const entry = map.get(msg.reqId);
    map.delete(msg.reqId);
    clearTimeout(entry.timer);
    entry.resolve(format(msg));
  }

  function sendBoundRpc(prefix, map, bindingFn, timeoutMs, body, makeErr) {
    const reqId = prefix + '_' + Date.now().toString(36) + '_' + (++rpcSeq).toString(36);
    if (!body) return Promise.resolve(makeErr(reqId, 'missing-action'));
    if (tornDown || typeof bindingFn !== 'function') return Promise.resolve(makeErr(reqId, tornDown ? 'torn-down' : 'binding-unavailable'));
    return new Promise((resolve) => {
      const timer = setTimeout(() => { if (map.delete(reqId)) resolve(makeErr(reqId, 'timeout', timeoutMs)); }, timeoutMs);
      map.set(reqId, { resolve, timer });
      try { bindingFn(JSON.stringify(Object.assign({ reqId }, body))); }
      catch (err) { clearTimeout(timer); map.delete(reqId); resolve(makeErr(reqId, String(err?.message || err))); }
    });
  }

  G.__orcaPrismThoughtResolve = (res) => resolvePendingRpc(pendingThoughtReqs, res, (m) => ({
    reqId: m.reqId, ok: Boolean(m.ok), translated: typeof m.translated === 'string' ? m.translated : '',
    engine: m.engine || '', latencyMs: Number(m.latencyMs) || 0, error: m.error || null,
  }));

  const callThoughtRpc = (p) => sendBoundRpc(
    'th', pendingThoughtReqs, G.__orcaPrismThought, 12000,
    { text: String(p?.text || ''), targetLang: String(p?.targetLang || 'zh-CN'), mode: String(p?.mode || 'machine') },
    (reqId, error, latencyMs = 0) => ({ reqId, ok: false, translated: '', engine: '', latencyMs, error })
  );

  G.__orcaPrismActionResolve = (res) => resolvePendingRpc(pendingActionReqs, res, (m) => ({
    reqId: m.reqId, ok: Boolean(m.ok), result: m.result !== undefined ? m.result : null, error: m.error || null,
  }));

  function callActionRpc(req, extraPayload) {
    const action = typeof req === 'string' ? req : String(req?.action || '');
    const payload = typeof req === 'string' ? (extraPayload || {}) : (req?.payload || {});
    return sendBoundRpc(
      'act', pendingActionReqs, G.__orcaPrismAction, 8000, action ? { action, payload } : null,
      (reqId, error) => ({ reqId, ok: false, result: null, error })
    );
  }

  function tryClickDockTabOnce() {
    if (tornDown || typeof document.querySelectorAll !== 'function') return false;
    try {
      const matches = document.querySelectorAll(DOCK_TAB_SEL);
      for (let i = 0; i < matches.length; i += 1) {
        const node = matches[i];
        if (!node) continue;
        const clickable =
          (typeof node.matches === 'function' && node.matches('button, [role="tab"], [role="button"], a')
            ? node
            : typeof node.closest === 'function' ? node.closest('button, [role="tab"], [role="button"], a') : null) || node;
        if (isElementVisible(clickable) && typeof clickable.click === 'function') { clickable.click(); return true; }
      }
    } catch {}
    return false;
  }

  function openDockTab() {
    if (tornDown) return false;
    if (dockRetryTimer) { clearTimeout(dockRetryTimer); dockRetryTimer = 0; }
    if (tryClickDockTabOnce()) return true;
    dockRetryTimer = setTimeout(() => { dockRetryTimer = 0; if (!tornDown) tryClickDockTabOnce(); }, 120);
    return false;
  }
  G.__orcaPrismOpenDockTab = openDockTab;

  function hexToRgb255(hex) {
    const s = String(hex || '').trim().replace(/^#/, '');
    if (s.length === 3) return [parseInt(s[0] + s[0], 16) || 96, parseInt(s[1] + s[1], 16) || 165, parseInt(s[2] + s[2], 16) || 250];
    if (s.length >= 6) return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0];
    return [96, 165, 250];
  }
  const hexToRgb01 = (hex) => { const c = hexToRgb255(hex); return [c[0] / 255, c[1] / 255, c[2] / 255]; };

  function isDarkTheme() {
    const mode = currentState?.config?.themeMode || 'auto', de = document.documentElement;
    if (mode === 'dark' || (mode === 'auto' && de?.classList?.contains('dark'))) return true;
    if (mode === 'light' || (mode === 'auto' && de?.classList?.contains('light'))) return false;
    const chat = document.querySelector('[data-native-chat-scheme]');
    return chat ? chat.getAttribute('data-native-chat-scheme') !== 'light' : true;
  }

  function getAccent() {
    const dark = isDarkTheme(), tokens = currentState?.accentTokens;
    return (tokens ? (dark ? tokens.dark : tokens.light) : null) || {
      presetId: 'cobalt', primary: dark ? '#60a5fa' : '#2563eb', primaryFg: dark ? '#081120' : '#ffffff',
      ring: '#3b82f6', soft: dark ? '#17253e' : '#dbeafe', border: dark ? '#29487d' : '#93c5fd',
      rim: dark ? ['#60a5fa', '#818cf8', '#38bdf8'] : ['#2563eb', '#6366f1', '#0ea5e9'],
    };
  }

  const isEcoMode = () => currentState?.config?.scenePreset === 'eco';
  function isReducedEffects() {
    if (document.documentElement?.hasAttribute?.('data-reduce-effects') || currentState?.config?.motionLevel === 'off') return true;
    try { if (typeof G.matchMedia === 'function') return Boolean(G.matchMedia('(prefers-reduced-motion: reduce)')?.matches); } catch {}
    return false;
  }
  function isWindowFocused() {
    if (typeof document.hasFocus === 'function') { try { return Boolean(windowFocused && document.hasFocus()); } catch {} }
    return Boolean(windowFocused);
  }

  // Hibernate ONLY on document.hidden or Eco mode — NEVER on window blur!
  const isHibernated = () => Boolean(tornDown || document.hidden === true || document.visibilityState === 'hidden' || isEcoMode());

  function getMinFrameMs() {
    const fps = String(currentState?.config?.targetFps || '180');
    if (fps === 'native') return 0;
    const n = Number(fps);
    return !Number.isFinite(n) || n <= 0 ? 5.5 : Math.max(0, 1000 / n - 0.35);
  }

  function notifyHibernation() {
    const next = isHibernated();
    if (next === lastHibernated) return;
    lastHibernated = next;
    for (const cb of [...hibernationListeners]) { try { cb(next); } catch {} }
  }

  const notifyFocus = (f) => { for (const cb of [...focusListeners]) { try { cb(f); } catch {} } };
  const onVisibilityChange = () => notifyHibernation();
  const onWindowBlur = () => { windowFocused = false; notifyHibernation(); notifyFocus(false); };
  const onWindowFocus = () => { windowFocused = true; notifyHibernation(); notifyFocus(true); };

  document.addEventListener('visibilitychange', onVisibilityChange, { passive: true });
  if (typeof G.addEventListener === 'function') {
    G.addEventListener('blur', onWindowBlur, { passive: true });
    G.addEventListener('focus', onWindowFocus, { passive: true });
  }

  function queryFirst(contractKey, root) {
    const scope = root || document, spec = CONTRACTS.dom[contractKey];
    if (!spec || !Array.isArray(spec.selectors) || !scope?.querySelector) return null;
    for (let i = 0; i < spec.selectors.length; i += 1) {
      try { const el = scope.querySelector(spec.selectors[i]); if (el) return el; } catch {}
    }
    return null;
  }

  function queryAll(contractKey, root) {
    const scope = root || document, spec = CONTRACTS.dom[contractKey];
    if (!spec || !Array.isArray(spec.selectors) || !scope?.querySelectorAll) return [];
    const seen = new Set(), out = [];
    for (let i = 0; i < spec.selectors.length; i += 1) {
      try {
        const list = scope.querySelectorAll(spec.selectors[i]);
        for (let j = 0; j < list.length; j += 1) { if (!seen.has(list[j])) { seen.add(list[j]); out.push(list[j]); } }
      } catch {}
    }
    return out;
  }

  function matchesContract(el, contractKey) {
    if (!el || typeof el.matches !== 'function') return false;
    const spec = CONTRACTS.dom[contractKey];
    if (!spec || !Array.isArray(spec.selectors)) return false;
    for (let i = 0; i < spec.selectors.length; i += 1) {
      try { if (el.matches(spec.selectors[i])) return true; } catch {}
    }
    return false;
  }

  function isElementVisible(el) {
    if (!el || el.isConnected === false || el.hidden === true) return false;
    if (el.getAttribute && el.getAttribute('aria-hidden') === 'true') return false;
    const st = el.style;
    if (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0')) return false;
    if (typeof el.closest === 'function' && el.closest('[hidden], [aria-hidden="true"]')) return false;
    if (typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      if (r && r.width <= 0 && r.height <= 0) return false;
    }
    return true;
  }

  function setManagedStyle(id, cssText) {
    if (!id || tornDown) return;
    let el = managedStyles.get(id) || document.getElementById(id);
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      el.setAttribute('data-orca-prism-owned', '1');
      (document.head || document.documentElement).appendChild(el);
    }
    managedStyles.set(id, el);
    if (el.textContent !== cssText) el.textContent = cssText;
  }

  function removeManagedStyle(id) {
    const el = managedStyles.get(id) || (typeof document !== 'undefined' ? document.getElementById(id) : null);
    managedStyles.delete(id);
    if (el && el.remove) el.remove();
  }

  function trackRootVar(prop, value) {
    const de = document.documentElement;
    if (!de || !de.style) return;
    if (!savedRootVars.has(prop)) savedRootVars.set(prop, { value: de.style.getPropertyValue(prop), priority: de.style.getPropertyPriority(prop) });
    de.style.setProperty(prop, String(value));
  }

  function restoreRootVar(prop) {
    const de = document.documentElement;
    if (!de || !de.style || !savedRootVars.has(prop)) return;
    const prev = savedRootVars.get(prop);
    savedRootVars.delete(prop);
    if (prev && prev.value) de.style.setProperty(prop, prev.value, prev.priority || '');
    else de.style.removeProperty(prop);
  }

  const markChannelHealth = (name, status, detail) => {
    channelHealth[name] = { status, updatedAt: Date.now(), ...(detail ? { detail } : {}) };
  };

  function classifyCamp(raw) {
    const s = String(raw || '');
    if (!s) return null;
    if (/deepseek|\\bdsh\\b/i.test(s)) return 'deepseek';
    if (/claude|anthropic|opus|sonnet|haiku/i.test(s)) return 'claude';
    if (/gemini|google|antigravity/i.test(s)) return 'gemini';
    if (/gpt|openai|codex|\\bo[134](?:[-.\\s]|$)/i.test(s)) return 'gpt';
    return null;
  }

  function classifyEffort(raw) {
    const s = String(raw || '');
    let m = /extra[\\s-]*high|\\bxhigh\\b|\\bmax\\b|极高|超高/i.exec(s);
    if (m) return { tier: 3, label: m[0] };
    m = /\\bhigh\\b|高/i.exec(s);
    if (m && !/最高|高级|高度|高亮|高清/.test(s)) return { tier: 3, label: m[0] };
    m = /\\blow\\b|\\bminimal\\b|\\bmin\\b|极低|低/i.exec(s);
    if (m && !/最低|低于|低谷|低温/.test(s)) return { tier: 1, label: m[0] };
    return { tier: 2, label: 'medium' };
  }

  function isChatRootEmpty(root) {
    if (!root || typeof root.querySelector !== 'function') return true;
    return !(
      root.querySelector('[data-native-chat-message-author]') || root.querySelector('[data-native-chat-message-id]') ||
      root.querySelector('[data-native-chat-message-tone]') || root.querySelector('.native-chat-markdown') ||
      root.querySelector('[data-native-chat-code-block]') || root.querySelector('[data-native-chat-turn-activity]')
    );
  }

  function isChatRootWorking(root) {
    if (!root) return false;
    if (root.getAttribute && root.getAttribute('data-native-chat-working') === 'true') return true;
    const stopBtn = typeof root.querySelector === 'function' ? root.querySelector('[data-native-chat-critical-action="stop"]') : null;
    return Boolean(stopBtn && isElementVisible(stopBtn));
  }

  function walkUp(node, pred) {
    let cur = node && node.nodeType === 3 ? node.parentNode : node;
    while (cur && cur.nodeType === 1) { if (pred(cur)) return cur; cur = cur.parentNode; }
    return null;
  }

  const isComposerCardEl = (el) =>
    String(el.className || '').split(/\\s+/).includes('native-chat-composer-card') || matchesContract(el, 'nativeChatComposerCard');

  function isPromptEditorEl(el) {
    if (!el || !el.getAttribute) return false;
    if (el.hasAttribute('data-native-chat-prompt-editor') || matchesContract(el, 'nativeChatPromptEditor')) return true;
    return (el.tagName === 'TEXTAREA' || el.getAttribute('contenteditable') === 'true') && Boolean(walkUp(el, isComposerCardEl));
  }

  function readComposerPickerText() {
    const cards = queryAll('nativeChatComposerCard'), ae = document.activeElement;
    let activeCard = null;
    for (let i = 0; i < cards.length; i += 1) {
      const c = cards[i];
      if (!isElementVisible(c)) continue;
      if (!activeCard) activeCard = c;
      if (ae && typeof c.contains === 'function' && c.contains(ae)) { activeCard = c; break; }
    }
    if (!activeCard || typeof activeCard.querySelectorAll !== 'function') return '';
    const buttons = activeCard.querySelectorAll('button'), parts = [];
    for (let i = 0; i < buttons.length; i += 1) {
      const btn = buttons[i];
      if (!btn || !btn.getAttribute) continue;
      if (btn.hasAttribute('data-native-chat-context-usage') || btn.getAttribute('data-variant') === 'composer-primary' || btn.hasAttribute('data-native-chat-critical-action')) continue;
      const aria = (btn.getAttribute('aria-label') || '').trim(), title = (btn.getAttribute('title') || '').trim(), txt = (btn.textContent || '').trim();
      const joined = (aria + ' ' + title + ' ' + txt).trim();
      if (!joined || (!txt && UTIL_BTN_RE.test(aria || title)) || UTIL_BTN_RE.test(joined)) continue;
      parts.push(joined);
    }
    return parts.join(' ');
  }

  function syncActivityState() {
    if (tornDown) return;
    const pickerText = readComposerPickerText();
    let nextCamp = bus.state.activeCamp || 'gemini', nextCampKnown = bus.state.campKnown;
    const pickerCamp = classifyCamp(pickerText);
    if (pickerCamp) {
      nextCamp = pickerCamp;
      nextCampKnown = true;
    } else if (pickerText) {
      const stripped = pickerText
        .replace(/extra[\\s-]*high|\\bxhigh\\b|\\bmax\\b|\\bhigh\\b|\\bmedium\\b|\\blow\\b|\\bminimal\\b|\\bauto\\b|\\bstandard\\b|极高|超高|极低|自动|[高中低]|[,·|\\s()/+-]+/gi, '')
        .trim();
      if (stripped.length >= 2) nextCampKnown = false;
    } else {
      const stateAgent = currentState?.activeAgent || '';
      const stateCamp = classifyCamp(stateAgent);
      if (stateCamp) { nextCamp = stateCamp; nextCampKnown = true; }
      else nextCampKnown = !String(stateAgent).trim();
    }

    if (nextCamp !== bus.state.activeCamp || nextCampKnown !== bus.state.campKnown) {
      const prevCamp = bus.state.activeCamp;
      bus.state.activeCamp = nextCamp;
      bus.state.campKnown = nextCampKnown;
      bus.emit('camp-change', { prevCamp, nextCamp, campKnown: nextCampKnown });
    }
    if (pickerText) {
      const eff = classifyEffort(pickerText);
      if (eff.tier !== bus.state.streamTier) {
        const prevTier = bus.state.streamTier;
        bus.state.streamTier = eff.tier;
        bus.emit('effort-change', { prevTier, streamTier: eff.tier, label: eff.label });
      }
    }

    const roots = queryAll('nativeChatRoot'), workingCampSet = new Set();
    let visibleRootCount = 0, workingPaneCount = 0, anyRootEmpty = false;
    for (let i = 0; i < roots.length; i += 1) {
      const r = roots[i];
      if (!isElementVisible(r)) continue;
      visibleRootCount += 1;
      if (isChatRootEmpty(r)) anyRootEmpty = true;
      if (isChatRootWorking(r)) {
        workingPaneCount += 1;
        if (lockedCampByChatRoot.has(r)) {
          const locked = lockedCampByChatRoot.get(r);
          if (locked) workingCampSet.add(locked);
        } else if (bus.state.campKnown && bus.state.activeCamp) workingCampSet.add(bus.state.activeCamp);
      } else lockedCampByChatRoot.delete(r);
    }
    for (const r of [...lockedCampByChatRoot.keys()]) { if (!r || r.isConnected === false) lockedCampByChatRoot.delete(r); }

    const agents = Array.isArray(currentState?.agents) ? currentState.agents : [];
    let activeWorkerCount = 0, agentAwaiting = false;
    for (let i = 0; i < agents.length; i += 1) {
      const ag = agents[i], st = String(ag?.state || '').toLowerCase();
      if (ACTIVE_AGENT_RE.test(st)) {
        activeWorkerCount += 1;
        if (AWAIT_AGENT_RE.test(st)) agentAwaiting = true;
        const agCamp = classifyCamp(ag?.agent || ag?.model || ag?.title || '');
        if (agCamp) workingCampSet.add(agCamp);
      }
    }

    const approvalEl = queryFirst('nativeChatApprovalCard');
    const nextAwaiting = Boolean((approvalEl && isElementVisible(approvalEl)) || agentAwaiting || (currentState?.sessionsSummary?.blockedCount || 0) > 0);
    const nextStreaming = workingPaneCount > 0 || activeWorkerCount > 0;
    const nextWorkingCamps = [...workingCampSet];
    const nextOrchestrator = activeWorkerCount > 1 || workingPaneCount > 1 || /orchestrator|编排/i.test(pickerText);
    const nextIsEmpty = visibleRootCount === 0 ? true : anyRootEmpty;

    const prevSig = [bus.state.streaming, bus.state.orchestrator, bus.state.awaitingDecision, bus.state.isEmptyConversation, bus.state.workingCamps.join(',')].join('|');
    bus.state.streaming = nextStreaming;
    bus.state.workingCamps = nextWorkingCamps;
    bus.state.orchestrator = nextOrchestrator;
    bus.state.awaitingDecision = nextAwaiting;
    bus.state.isEmptyConversation = nextIsEmpty;
    if (prevSig !== [nextStreaming, nextOrchestrator, nextAwaiting, nextIsEmpty, nextWorkingCamps.join(',')].join('|')) {
      bus.emit('activity-change', {
        streaming: nextStreaming, workingCamps: nextWorkingCamps,
        orchestrator: nextOrchestrator, awaitingDecision: nextAwaiting, isEmptyConversation: nextIsEmpty,
      });
    }
  }

  function scheduleActivitySync() {
    if (tornDown || activityTimer) return;
    activityTimer = setTimeout(() => { activityTimer = 0; syncActivityState(); }, 60);
  }

  function spawnLiftoffShockwave(composerRect, isFirstMessage) {
    if (tornDown || !document.body || isHibernated() || isReducedEffects()) return;
    const cfg = currentState?.config || {}, motion = cfg.motionLevel || 'ultra', de = document.documentElement;
    if (motion === 'off' || motion === 'subtle') return;
    if (de && (de.getAttribute('data-custom-wallpaper') === '1' || de.getAttribute('data-orca-custom-wallpaper') === '1')) return;

    setManagedStyle(LIFTOFF_STYLE_ID, LIFTOFF_CSS);
    const stale = document.querySelectorAll('[data-orca-prism-liftoff]');
    for (let i = 0; i < stale.length; i += 1) stale[i].remove();

    const veil = document.createElement('div');
    veil.className = 'orca-prism-liftoff-veil';
    veil.setAttribute('data-orca-prism-liftoff', '1');
    veil.setAttribute('data-orca-prism-owned', '1');
    veil.setAttribute('aria-hidden', 'true');
    veil.style.setProperty('--orca-lift-x', composerRect && composerRect.width > 0 ? Math.round(composerRect.left + composerRect.width * 0.5) + 'px' : '50%');
    veil.style.setProperty('--orca-lift-y', composerRect && composerRect.height > 0 ? Math.round(composerRect.top + composerRect.height * 0.5) + 'px' : '62%');

    const ring = document.createElement('div');
    ring.className = 'orca-prism-liftoff-ring';
    if (!isFirstMessage) ring.setAttribute('data-followup', '1');
    if (!isDarkTheme()) ring.setAttribute('data-theme', 'light');
    if (cfg.accentTone === 'mono') ring.setAttribute('data-mono', '1');
    veil.appendChild(ring);
    document.body.appendChild(veil);

    const tid = setTimeout(() => { liftoffTimers.delete(tid); if (veil.parentNode) veil.remove(); }, isFirstMessage ? 540 : 400);
    liftoffTimers.add(tid);
  }

  function handleGenuineSend(card, trimmedText) {
    const now = Date.now();
    if (now - lastSendAt < 280) return;
    lastSendAt = now;
    syncActivityState();
    const sm = SLASH_CMD_RE.exec(trimmedText), slashCmd = sm ? '/' + sm[1].toLowerCase() : null;
    const chatRoot = walkUp(card, (el) => el.hasAttribute && el.hasAttribute('data-native-chat-root')) || queryFirst('nativeChatRoot');
    if (chatRoot) lockedCampByChatRoot.set(chatRoot, bus.state.campKnown ? bus.state.activeCamp : null);
    const isFirstMessage = !chatRoot || isChatRootEmpty(chatRoot);
    const r = card && typeof card.getBoundingClientRect === 'function' ? card.getBoundingClientRect() : null;
    const composerRect = r ? { left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom } : null;
    spawnLiftoffShockwave(composerRect, isFirstMessage);
    bus.emit('send', { camp: bus.state.activeCamp, campKnown: bus.state.campKnown, slashCmd, isFirstMessage, composerRect, at: now });
  }

  function handleUserStop() {
    const now = Date.now();
    if (now - lastUserStopAt < 280) return;
    lastUserStopAt = now;
    bus.emit('user-stop', { camp: bus.state.activeCamp, at: now });
  }

  function onDocKeyDown(ev) {
    if (tornDown || !ev || ev.key !== 'Enter') return;
    if (ev.shiftKey || ev.ctrlKey || ev.altKey || ev.metaKey || ev.isComposing || ev.keyCode === 229) return;
    const editor = walkUp(ev.target || document.activeElement, isPromptEditorEl);
    if (!editor) return;
    const trimmed = String(typeof editor.value === 'string' ? editor.value : (editor.textContent || '')).trim();
    if (trimmed) handleGenuineSend(walkUp(editor, isComposerCardEl) || queryFirst('nativeChatComposerCard'), trimmed);
  }

  const isStopActionEl = (el) => Boolean(el.getAttribute && el.getAttribute('data-native-chat-critical-action') === 'stop');
  const onDocPointerDown = (ev) => { if (!tornDown && ev && walkUp(ev.target, isStopActionEl)) handleUserStop(); };

  function onDocClick(ev) {
    if (tornDown || !ev) return;
    if (walkUp(ev.target, isStopActionEl)) { handleUserStop(); return; }
    const submitBtn = walkUp(ev.target, (el) =>
      el.getAttribute && el.getAttribute('data-variant') === 'composer-primary' &&
      el.getAttribute('data-native-chat-critical-action') !== 'stop' &&
      !el.disabled && !el.hasAttribute('disabled') && el.getAttribute('aria-disabled') !== 'true'
    );
    if (!submitBtn) return;
    const card = walkUp(submitBtn, isComposerCardEl);
    if (!card) return;
    const editor = card.querySelector && (card.querySelector('[data-native-chat-prompt-editor]') || card.querySelector('textarea') || card.querySelector('[contenteditable="true"]'));
    const trimmed = editor ? String(typeof editor.value === 'string' ? editor.value : (editor.textContent || '')).trim() : '';
    const hasAtt = Boolean(card.querySelector && (card.querySelector('[data-composer-attachment]') || card.querySelector('[data-attachment]') || card.querySelector('img')));
    if (trimmed || hasAtt) handleGenuineSend(card, trimmed);
  }

  function onDocInput(ev) {
    if (tornDown || !ev || ev.isComposing) return;
    const editor = walkUp(ev.target || document.activeElement, isPromptEditorEl);
    if (!editor) return;
    let ch = typeof ev.data === 'string' && ev.data.length > 0 ? ev.data.charAt(ev.data.length - 1) : '';
    if (!ch) {
      const txt = typeof editor.value === 'string' ? editor.value : (editor.textContent || '');
      const pos = typeof editor.selectionStart === 'number' && editor.selectionStart > 0 ? editor.selectionStart - 1 : txt.length - 1;
      if (pos >= 0) ch = txt.charAt(pos);
    }
    const kind = ch === '?' || ch === '？' ? 'question' : ch === '!' || ch === '！' ? 'bang' : 'char';
    const now = Date.now();
    if (kind !== 'char' || now - lastTypingCharAt >= 120) {
      if (kind === 'char') lastTypingCharAt = now;
      bus.emit('typing', { kind });
    }
    if (typingPauseTimer) clearTimeout(typingPauseTimer);
    typingPauseTimer = setTimeout(() => { typingPauseTimer = 0; if (!tornDown) bus.emit('typing', { kind: 'pause' }); }, 450);
  }

  document.addEventListener('keydown', onDocKeyDown, true);
  document.addEventListener('pointerdown', onDocPointerDown, true);
  document.addEventListener('click', onDocClick, true);
  document.addEventListener('input', onDocInput, true);

  if (typeof MutationObserver === 'function' && document.body) {
    activityObserver = new MutationObserver(() => { if (!tornDown && !isHibernated()) scheduleActivitySync(); });
    activityObserver.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['data-native-chat-working', 'aria-label', 'disabled'],
    });
  }

  const ctx = {
    contracts: CONTRACTS, bus, getState: () => currentState,
    isDarkTheme, getAccent, isEcoMode, isReducedEffects, isWindowFocused, isHibernated, getMinFrameMs,
    queryFirst, queryAll, matchesContract, isElementVisible, hexToRgb01, hexToRgb255,
    onHibernationChange(fn) { hibernationListeners.add(fn); return () => hibernationListeners.delete(fn); },
    onFocusChange(fn) { focusListeners.add(fn); return () => focusListeners.delete(fn); },
    setManagedStyle, removeManagedStyle, trackRootVar, restoreRootVar, markChannelHealth,
    callSetting: callSettingPatch, callThought: callThoughtRpc, callAction: callActionRpc, openDockTab,
  };

  syncActivityState();

${opticsSource}

  const mountedChannels = [];
  for (let i = 0; i < OPTICS_FACTORIES.length; i += 1) {
    const spec = OPTICS_FACTORIES[i];
    try { mountedChannels.push({ id: spec.id, instance: spec.create(ctx) }); }
    catch (err) { markChannelHealth(spec.id, 'error', { message: String(err?.message || err) }); }
  }

${widgetsMountBlock}

  function mountWidgetsIfAvailable(state) {
    if (G.__orcaPrismWidgets && typeof G.__orcaPrismWidgets.mount === 'function') {
      try {
        G.__orcaPrismWidgets.mount({
          doc: document, win: G, bus,
          callSetting: callSettingPatch, callThought: callThoughtRpc, callAction: callActionRpc, openDockTab, state,
        });
        markChannelHealth('widgets', 'active');
      } catch (err) { markChannelHealth('widgets', 'degraded', { message: String(err?.message || err) }); }
    }
  }

  function applyState(nextState) {
    if (tornDown) return;
    if (nextState && typeof nextState === 'object') currentState = nextState;
    const de = document.documentElement;
    if (de) {
      de.setAttribute('data-orca-prism-active', '1');
      de.setAttribute('data-orca-prism-preset', String(currentState?.config?.scenePreset || 'ultra'));
      de.setAttribute('data-orca-prism-motion', String(currentState?.config?.motionLevel || 'ultra'));
      de.setAttribute('data-orca-prism-accent', String(currentState?.resolvedAccent || 'cobalt'));
    }
    syncActivityState();
    notifyHibernation();
    for (let i = 0; i < mountedChannels.length; i += 1) {
      const ch = mountedChannels[i];
      try { ch.instance.update(currentState); } catch (err) { markChannelHealth(ch.id, 'degraded', { message: String(err?.message || err) }); }
    }
    if (G.__orcaPrismWidgets && typeof G.__orcaPrismWidgets.update === 'function') {
      try { G.__orcaPrismWidgets.update(currentState); } catch {}
    }
  }

  function teardown() {
    if (tornDown) return { ok: true, alreadyClean: true, durationMs: 0 };
    const start = nowMs();
    tornDown = true;

    if (dockRetryTimer) { clearTimeout(dockRetryTimer); dockRetryTimer = 0; }
    if (activityTimer) { clearTimeout(activityTimer); activityTimer = 0; }
    if (typingPauseTimer) { clearTimeout(typingPauseTimer); typingPauseTimer = 0; }
    for (const tid of liftoffTimers) clearTimeout(tid);
    liftoffTimers.clear();
    lockedCampByChatRoot.clear();

    if (activityObserver) { try { activityObserver.disconnect(); } catch {} activityObserver = null; }
    document.removeEventListener('keydown', onDocKeyDown, true);
    document.removeEventListener('pointerdown', onDocPointerDown, true);
    document.removeEventListener('click', onDocClick, true);
    document.removeEventListener('input', onDocInput, true);

    for (const [reqId, entry] of pendingThoughtReqs.entries()) {
      clearTimeout(entry.timer);
      try { entry.resolve({ reqId, ok: false, translated: '', engine: '', latencyMs: 0, error: 'teardown' }); } catch {}
    }
    pendingThoughtReqs.clear();
    for (const [reqId, entry] of pendingActionReqs.entries()) {
      clearTimeout(entry.timer);
      try { entry.resolve({ reqId, ok: false, result: null, error: 'teardown' }); } catch {}
    }
    pendingActionReqs.clear();

    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (typeof G.removeEventListener === 'function') {
      G.removeEventListener('blur', onWindowBlur);
      G.removeEventListener('focus', onWindowFocus);
    }
    hibernationListeners.clear();
    focusListeners.clear();

    for (let i = mountedChannels.length - 1; i >= 0; i -= 1) {
      try { mountedChannels[i].instance.dispose(); } catch {}
    }
    mountedChannels.length = 0;
    if (G.__orcaPrismWidgets && typeof G.__orcaPrismWidgets.unmount === 'function') {
      try { G.__orcaPrismWidgets.unmount(); } catch {}
    }

    for (const id of [...managedStyles.keys()]) removeManagedStyle(id);
    for (const prop of [...savedRootVars.keys()]) restoreRootVar(prop);
    const ownedNodes = document.querySelectorAll('[data-orca-prism-owned]');
    for (let i = 0; i < ownedNodes.length; i += 1) ownedNodes[i].remove();

    const de = document.documentElement;
    if (de) {
      for (const a of ['data-orca-prism-active', 'data-orca-prism-preset', 'data-orca-prism-motion', 'data-orca-prism-accent', 'data-orca-prism-input-focused']) {
        de.removeAttribute(a);
      }
    }
    for (const k of ['__orcaPrismThoughtResolve', '__orcaPrismActionResolve', '__orcaPrismOpenDockTab', '__orcaPrismRuntime', '__orcaPrismUpdate', '__orcaPrismStatus', '__orcaPrismWidgets', '__orcaPrismTeardown']) {
      try { delete G[k]; } catch { G[k] = undefined; }
    }
    return { ok: true, durationMs: Number((nowMs() - start).toFixed(3)) };
  }

  G.__orcaPrismRuntime = { version: BUNDLE_VERSION, update: applyState, teardown };
  G.__orcaPrismUpdate = applyState;
  G.__orcaPrismTeardown = teardown;
  G.__orcaPrismStatus = () => ({
    version: BUNDLE_VERSION, hibernated: isHibernated(), eco: isEcoMode(), dark: isDarkTheme(),
    accent: getAccent(), activeAgent: currentState?.activeAgent || null,
    bus: Object.assign({}, bus.state), channels: Object.assign({}, channelHealth),
    widgets: G.__orcaPrismWidgets && typeof G.__orcaPrismWidgets.getDebugState === 'function' ? G.__orcaPrismWidgets.getDebugState() : null,
  });

  mountWidgetsIfAvailable(currentState);
  applyState(currentState);
  return { ok: true, mode: 'mounted', version: BUNDLE_VERSION, channels: mountedChannels.length };
})(typeof window !== 'undefined' ? window : globalThis);
`;
}
