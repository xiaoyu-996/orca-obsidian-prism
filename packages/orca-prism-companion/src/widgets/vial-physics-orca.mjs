// Widget 2 — 512K Shallow-Water Physics Vial, Multi-Account Quota Capsule & Context Guard for Orca.

export const VIAL_WAVE_NODES = 24;
export const VIAL_FIXED_DT = 1 / 120;
export const VIAL_MAX_FRAME_DT = 0.05;
export const VIAL_MAX_SUBSTEPS = 8;
export const VIAL_DEFAULT_MAX_TOKENS = 512_000;
export const PROMPT_CACHE_5M_SEC = 300;
export const PROMPT_CACHE_1H_SEC = 3600;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function computePromptCacheUrgency(promptCache) {
  if (!promptCache || typeof promptCache !== 'object') {
    return { active: false, tier: 'none', remainingSec: 0, totalSec: 0, ratio: 0, urgency: 'none' };
  }
  const tier = promptCache.tier === '1h' ? '1h' : promptCache.tier === '5m' ? '5m' : 'none';
  const defaultTotal = tier === '1h' ? PROMPT_CACHE_1H_SEC : tier === '5m' ? PROMPT_CACHE_5M_SEC : 0;
  const totalSec = Math.max(0, Number(promptCache.ttlTotalSec) || defaultTotal);
  const remainingSec = Math.max(0, Number(promptCache.ttlRemainingSec) || 0);
  if (tier === 'none' || totalSec <= 0 || remainingSec <= 0) {
    return { active: false, tier: 'none', remainingSec: 0, totalSec: 0, ratio: 0, urgency: 'none' };
  }
  const ratio = clamp(remainingSec / totalSec, 0, 1);
  const urgency = ratio <= 0.15 ? 'expiring' : ratio <= 0.35 ? 'warming' : 'cool';
  return { active: true, tier, remainingSec, totalSec, ratio, urgency };
}

export function evaluateContextGuard(fillPercent, threshold = 85) {
  const pct = clamp(Number(fillPercent) || 0, 0, 100);
  const th = Number(threshold) || 0;
  if (th <= 0 || pct < th) {
    return { triggered: false, severity: 'none', threshold: th, fillPercent: pct, actionCommand: '/compact' };
  }
  return {
    triggered: true,
    severity: pct >= 92 ? 'critical' : 'warning',
    threshold: th,
    fillPercent: pct,
    actionCommand: '/compact'
  };
}

export function normalizeQuotaTelemetry(state, domContextPct = NaN) {
  const s = state && typeof state === 'object' ? state : {};
  const summary = s.sessionsSummary && typeof s.sessionsSummary === 'object' ? s.sessionsSummary : {};
  const maxTokens = Math.max(1000, Number(summary.maxTokens) || VIAL_DEFAULT_MAX_TOKENS);
  const hasActive = summary.activeSessionTokens != null && Number.isFinite(Number(summary.activeSessionTokens));
  const usedTokens = Math.max(0, Number(hasActive ? summary.activeSessionTokens : summary.totalTokens) || 0);
  const rawPct = (Number.isFinite(domContextPct) && domContextPct >= 0) ? domContextPct
    : Number.isFinite(Number(summary.contextPercent)) ? Number(summary.contextPercent)
    : usedTokens > 0 ? (usedTokens / maxTokens) * 100 : 0;
  const fillPercent = clamp(Math.round(rawPct * 10) / 10, 0, 100);
  const fillRatio = clamp(fillPercent / 100, 0.04, 0.98);
  const quota = s.quota && typeof s.quota === 'object' ? s.quota : {};
  const accounts = Array.isArray(quota.accounts) && quota.accounts.length > 0
    ? quota.accounts.map((a) => ({
        label: String(a.label || a.id || 'Account'),
        fiveHourPct: clamp(Number(a.fiveHourPct) || 0, 0, 100), weeklyPct: clamp(Number(a.weeklyPct) || 0, 0, 100),
        active: Boolean(a.active), pillText: typeof a.pillText === 'string' ? a.pillText : '', detailText: typeof a.detailText === 'string' ? a.detailText : ''
      }))
    : [{
        label: String(quota.accountLabel || 'Primary'),
        fiveHourPct: clamp(Number(quota.fiveHourPct) || 0, 0, 100), weeklyPct: clamp(Number(quota.weeklyPct) || 0, 0, 100),
        active: true, pillText: typeof quota.pillText === 'string' ? quota.pillText : '', detailText: typeof quota.detailText === 'string' ? quota.detailText : ''
      }];
  const primaryAccount = accounts.find((a) => a.active) || accounts[0];
  const cache = computePromptCacheUrgency(s.promptCache);
  const threshold = Number(s.config && s.config.contextGuardThreshold != null ? s.config.contextGuardThreshold : 85);
  const guard = evaluateContextGuard(fillPercent, threshold);
  const sessions = Array.isArray(s.agents)
    ? s.agents.map((a) => ({
        id: a.id || a.sessionId || a.terminalId || a.workspaceId || '', workspaceId: a.workspaceId || '',
        workspaceName: a.workspaceName || a.title || 'Workspace', agent: a.agent || 'unknown',
        state: a.state || 'idle', terminalId: a.terminalId || '', sessionId: a.sessionId || ''
      }))
    : [];

  return { usedTokens, maxTokens, fillPercent, fillRatio, primaryAccount, accounts, cache, guard, sessions };
}

// Authentic 1D shallow-water wave PDE engine (aligned to Obsidian Prism vial-core.js)
export function createShallowWaterVial(initialOptions = {}) {
  const nodes = Math.max(8, Math.min(64, Number(initialOptions.nodes) || VIAL_WAVE_NODES));
  const height = new Float32Array(nodes);
  const velocity = new Float32Array(nodes);
  const bubbles = [];
  const bubblePool = [];

  let fill = clamp(Number.isFinite(+initialOptions.fill) ? +initialOptions.fill : 0.35, 0.04, 0.98), targetFill = fill;
  let streaming = Boolean(initialOptions.streaming), tiltAngle = 0, tiltVel = 0, tiltAcc = 0;
  let streamClock = 0, bubbleCooldown = 0.28, accumulator = 0, cacheUrgency = 'none';
  let rngState = (Number(initialOptions.seed) || 1337) >>> 0;

  function nextRand() {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState / 4294967296;
  }

  function spawnBubbles(normX, count, amber) {
    const maxB = amber ? 12 : 8;
    for (let i = 0; i < count; i++) {
      if (bubbles.length >= maxB) bubblePool.push(bubbles.shift());
      const b = bubblePool.pop() || {};
      b.x = clamp(normX + (nextRand() - 0.5) * 0.45, -0.82, 0.82);
      b.y = clamp(0.06 + nextRand() * Math.max(0.05, fill - 0.08), 0.04, fill);
      b.r = (amber ? 1.3 : 1.0) + nextRand() * 1.4;
      b.vx = (nextRand() - 0.5) * 0.16; b.vy = (amber ? 0.28 : 0.18) + nextRand() * 0.14;
      b.phase = nextRand() * Math.PI * 2; b.alpha = amber ? 0.9 : 0.72; b.amber = Boolean(amber);
      bubbles.push(b);
    }
  }
  function injectWaveImpulse(cNorm, wNodes, ampVel) {
    const amp = clamp(Number(ampVel) || 0, -65, 65), idxF = clamp((cNorm + 1) * 0.5, 0, 1) * (nodes - 1), w = Math.max(1, Number(wNodes) || 3.5);
    for (let i = 0; i < nodes; i++) {
      const d = Math.abs(i - idxF);
      if (d <= w) velocity[i] = clamp(velocity[i] + amp * 0.5 * (1 + Math.cos((d / w) * Math.PI)), -65, 65);
    }
  }

  function injectSlosh(impulse = 1.6) {
    const s = clamp(Number.isFinite(+impulse) ? +impulse : 0, -3.8, 3.8);
    tiltVel = clamp(tiltVel + s * 1.85, -14, 14);
    for (let i = 0; i < nodes; i++) {
      const nm = (i / (nodes - 1)) * 2 - 1;
      velocity[i] = clamp(velocity[i] + nm * s * 18.0 + Math.sin(nm * 4.2) * Math.abs(s) * 4.2, -65, 65);
    }
    if (Math.abs(s) > 0.65) spawnBubbles(s > 0 ? 0.25 : -0.25, 2, cacheUrgency === 'expiring');
  }

  function injectTokenBurst(deltaTokens) {
    const delta = Math.max(0, Number(deltaTokens) || 0);
    if (delta <= 0) return;
    const mag = clamp(Math.log10(1 + delta) * 0.55, 0.3, 3.2);
    injectSlosh((nextRand() > 0.5 ? 1 : -1) * mag);
    injectWaveImpulse((nextRand() - 0.5) * 0.7, 3.8, -mag * 9.5);
  }

  function computeEnergy() {
    let e = 0;
    for (let i = 0; i < nodes; i++) e += Math.abs(height[i]) + Math.abs(velocity[i]) * 0.05;
    return e;
  }

  function subStep(dt) {
    const diffFill = targetFill - fill;
    if (Math.abs(diffFill) < 0.00018) fill = targetFill;
    else fill += diffFill * Math.min(1, dt * 6.0);

    const omegaT = 7.2, zetaT = 0.4;
    const boost = cacheUrgency === 'expiring';
    let streamTorque = 0;
    if (streaming || boost) {
      streamClock += dt * (boost ? 1.45 : 1.0);
      streamTorque = (Math.sin(streamClock * 1.55) * 0.22 + Math.sin(streamClock * 2.7 + 1.1) * 0.09) * (streaming ? 1.0 : 0.45);
    }
    tiltAcc = -2 * zetaT * omegaT * tiltVel - omegaT * omegaT * tiltAngle + streamTorque;
    tiltVel = clamp(tiltVel + tiltAcc * dt, -14, 14);
    tiltAngle = clamp(tiltAngle + tiltVel * dt, -0.48, 0.48);
    if (!streaming && !boost && Math.abs(tiltAngle) < 0.00035 && Math.abs(tiltVel) < 0.0012) {
      tiltAngle = 0; tiltVel = 0; tiltAcc = 0;
    }

    const c2 = 380.0, damp = 2.65, restore = 26.0, tiltPump = -tiltAcc * 0.3;
    for (let i = 0; i < nodes; i++) {
      const hL = i > 0 ? height[i - 1] : height[0];
      const hR = i < nodes - 1 ? height[i + 1] : height[nodes - 1];
      const nm = (i / (nodes - 1)) * 2 - 1;
      const accel = c2 * (hL + hR - 2 * height[i]) - damp * velocity[i] - restore * height[i] + tiltPump * nm;
      velocity[i] = clamp(velocity[i] + accel * dt, -65, 65);
    }

    let sumH = 0;
    for (let i = 0; i < nodes; i++) {
      height[i] = clamp(height[i] + velocity[i] * dt, -10, 10);
      sumH += height[i];
    }
    const meanFix = (sumH / nodes) * 0.025;
    let restEnergy = 0;
    for (let i = 0; i < nodes; i++) {
      height[i] -= meanFix;
      restEnergy += Math.abs(height[i]) + Math.abs(velocity[i]) * 0.05;
    }
    if (!streaming && !boost && tiltAngle === 0 && tiltVel === 0 && restEnergy < 0.05) {
      height.fill(0); velocity.fill(0);
    }

    if ((streaming || boost) && fill > 0.1) {
      bubbleCooldown -= dt;
      if (bubbleCooldown <= 0) {
        bubbleCooldown = boost ? 0.18 + nextRand() * 0.16 : 0.45 + nextRand() * 0.4;
        spawnBubbles((nextRand() - 0.5) * 1.2, 1, boost);
      }
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.phase += dt * (b.amber ? 6.2 : 4.2);
      b.x = clamp(b.x + (b.vx + Math.sin(b.phase) * 0.12) * dt, -0.85, 0.85);
      b.y += b.vy * dt;
      if (b.y >= fill) {
        injectWaveImpulse(b.x, 2.0, b.amber ? -2.2 : -1.0);
        bubblePool.push(b); bubbles.splice(i, 1);
      }
    }
  }

  function step(dtRaw) {
    const dtClean = Number.isFinite(+dtRaw) && +dtRaw > 0 ? +dtRaw : 0.016;
    accumulator += clamp(dtClean, 0.001, VIAL_MAX_FRAME_DT);
    let n = 0;
    while (accumulator >= VIAL_FIXED_DT && n < VIAL_MAX_SUBSTEPS) {
      subStep(VIAL_FIXED_DT); accumulator -= VIAL_FIXED_DT; n++;
    }
    if (n >= VIAL_MAX_SUBSTEPS) accumulator = 0;
  }

  function isSettled() {
    return (
      !streaming && cacheUrgency !== 'expiring' && bubbles.length === 0 &&
      Math.abs(targetFill - fill) < 0.001 && Math.abs(tiltAngle) < 0.005 &&
      Math.abs(tiltVel) < 0.015 && computeEnergy() < 0.24
    );
  }

  function getSnapshot() {
    let meanH = 0, maxAbsH = 0;
    for (let i = 0; i < nodes; i++) {
      meanH += height[i];
      const a = Math.abs(height[i]);
      if (a > maxAbsH) maxAbsH = a;
    }
    return {
      fill, targetFill, tiltAngle, tiltVel,
      waveEnergy: Number(computeEnergy().toFixed(4)),
      meanHeight: meanH / nodes, maxAbsHeight: maxAbsH,
      bubbleCount: bubbles.length, cacheUrgency, streaming, settled: isSettled()
    };
  }

  return {
    height, velocity, bubbles,
    setTargetFill(next) { targetFill = clamp(Number.isFinite(+next) ? +next : 0.35, 0.04, 0.98); },
    setStreaming(on) { streaming = Boolean(on); },
    setCacheUrgency(u) { cacheUrgency = u === 'expiring' || u === 'warming' || u === 'cool' ? u : 'none'; },
    injectSlosh, injectTokenBurst, step, isSettled, getSnapshot
  };
}

export function buildVialPhysicsWidgetCode() {
  return `
  function createVialPhysicsWidget(shared) {
    var VIAL_WAVE_NODES = ${VIAL_WAVE_NODES}, VIAL_FIXED_DT = ${VIAL_FIXED_DT}, VIAL_MAX_FRAME_DT = ${VIAL_MAX_FRAME_DT};
    var VIAL_MAX_SUBSTEPS = ${VIAL_MAX_SUBSTEPS}, VIAL_DEFAULT_MAX_TOKENS = ${VIAL_DEFAULT_MAX_TOKENS};
    var PROMPT_CACHE_5M_SEC = ${PROMPT_CACHE_5M_SEC}, PROMPT_CACHE_1H_SEC = ${PROMPT_CACHE_1H_SEC};
    ${clamp.toString()}
    ${computePromptCacheUrgency.toString()}
    ${evaluateContextGuard.toString()}
    ${normalizeQuotaTelemetry.toString()}
    ${createShallowWaterVial.toString()}

    var physics = createShallowWaterVial({ fill: 0.25, streaming: false, seed: 2026 });
    var mounted = false, mode = 'off', popOpen = false, anchorVisible = true, dockPos = 'left-dock', slotCompact = false;
    var host = null, canvas = null, ctx2d = null, popEl = null, badgeEl = null, guardBtn = null, pctEl = null, quotaDotsEl = null, popBodyEl = null;
    var rafId = 0, lastFrameMs = 0, lastTokens = 0, lastTel = null, lastState = null;
    var resizeListener = null, resizeObs = null, observedEls = [];

    function formatTokShort(n) {
      var v = Math.max(0, Number(n) || 0);
      return v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? Math.round(v / 1e3) + 'K' : String(Math.round(v));
    }

    function triggerCompactCommand() {
      var doc = shared.getDoc(), win = shared.getWin(), ok = false;
      var ed = doc && doc.querySelector ? doc.querySelector('[data-native-chat-prompt-editor="true"],[data-native-chat-prompt-editor],[data-composer-field] textarea,[data-native-chat-composer-scope] textarea,.native-chat-composer-card textarea,[data-composer-field] [contenteditable="true"],.native-chat-composer-card [contenteditable="true"]') : null;
      if (ed) {
        try {
          if ('value' in ed) {
            var proto = (win && win.HTMLTextAreaElement && win.HTMLTextAreaElement.prototype) || (win && win.HTMLInputElement && win.HTMLInputElement.prototype);
            var desc = proto && Object.getOwnPropertyDescriptor ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
            if (desc && desc.set) desc.set.call(ed, '/compact'); else ed.value = '/compact';
            var Ev = (win && win.Event) || (typeof Event === 'function' ? Event : null);
            if (ed.dispatchEvent) ed.dispatchEvent(Ev ? new Ev('input', { bubbles: true }) : { type: 'input', bubbles: true });
            if (ed.focus) ed.focus();
            ok = true;
          } else {
            if (ed.focus) ed.focus();
            if (doc.createRange && win && win.getSelection) {
              var r = doc.createRange(); r.selectNodeContents(ed);
              var s = win.getSelection(); if (s) { s.removeAllRanges(); s.addRange(r); }
            }
            var ex = doc.execCommand ? doc.execCommand('insertText', false, '/compact') : false;
            if (!ex && ed.dispatchEvent) {
              var InEv = (win && win.InputEvent) || (typeof InputEvent === 'function' ? InputEvent : null);
              var bi = { bubbles: true, cancelable: true, inputType: 'insertText', data: '/compact' };
              ed.dispatchEvent(InEv ? new InEv('beforeinput', bi) : Object.assign({ type: 'beforeinput' }, bi));
            }
            ok = true;
          }
        } catch (_) {}
      }
      if (win && win.navigator && win.navigator.clipboard && win.navigator.clipboard.writeText) { try { win.navigator.clipboard.writeText('/compact'); } catch (_) {} }
      if (guardBtn) {
        var prev = guardBtn.textContent; guardBtn.textContent = ok ? '/compact \\u2713' : 'Copied /compact';
        shared.setTimeout(function () { if (guardBtn) guardBtn.textContent = prev; }, 1400);
      }
    }

    function scoreProviderMatch(label, activeAgent) {
      var l = String(label || '').toLowerCase(), a = String(activeAgent || '').toLowerCase();
      if (!a) return 0;
      if (a.indexOf('antigravity') >= 0) return l.indexOf('antigravity') >= 0 ? 10 : l.indexOf('gemini') >= 0 ? 6 : 0;
      if (a.indexOf('gemini') >= 0) return l.indexOf('gemini') >= 0 ? 10 : l.indexOf('antigravity') >= 0 ? 5 : 0;
      if (a.indexOf('claude') >= 0) return l === 'claude' ? 10 : l.indexOf('claude') >= 0 ? 8 : l.indexOf('anthropic') >= 0 ? 7 : 0;
      if (a.indexOf('codex') >= 0 || a.indexOf('gpt') >= 0) return l.indexOf('codex') >= 0 ? 10 : l.indexOf('gpt') >= 0 || l.indexOf('openai') >= 0 ? 8 : 0;
      return l.indexOf(a) >= 0 ? 9 : 0;
    }

    function parseProviderSlice(rawLabel, body, wUnit, cUnit) {
      var s = String(body || '');
      var m5 = s.match(/(?:(\\d{1,3})%\\s*5\\s*(?:h(?![a-z])|小时|小時)|5\\s*(?:h(?![a-z])|小时|小時)\\s*[:：]?\\s*(\\d{1,3})%)/i);
      var mw = s.match(/(?:(\\d{1,3})%\\s*(?:周|週|주|7\\s*d|7\\s*天|1\\s*w|wk|weekly|sem|woche|w(?![a-z0-9]))|(?:周|週|주|7\\s*d|7\\s*天|1\\s*w|wk|weekly|sem|woche|w(?![a-z0-9]))\\s*[:：]?\\s*(\\d{1,3})%)/i);
      var mc = s.match(/(?:剩余|剩餘|Remaining|Left)?\\s*(\\d{1,3})%\\s*(\\d+\\s*(?:天|日|d|days?)(?:\\s*\\d+\\s*(?:小时|小時|h|hrs?))?)/i) ||
        s.match(/(\\d+\\s*(?:天|日|d|days?)(?:\\s*\\d+\\s*(?:小时|小時|h|hrs?))?)\\s*(?:剩余|剩餘|Remaining|Left)?\\s*(\\d{1,3})%/i);
      var ms = (!m5 && !mw && !mc) ? s.match(/^\\s*[:：·-]?\\s*(\\d{1,3})%(?!\\s*(?:5\\s*h|周|週|주|7\\s*d|1\\s*w|wk|weekly))/i) : null;
      if (!m5 && !mw && !mc && !ms) return null;
      var has5 = Boolean(m5), hasW = Boolean(mw), hasC = Boolean(mc), hasS = Boolean(ms);
      var p5 = has5 ? clamp(Number(m5[1] || m5[2]), 0, 100) : 0;
      var pw = hasW ? clamp(Number(mw[1] || mw[2]), 0, 100) : 0;
      var pc = hasC ? clamp(Number(mc[2] && /^\\d+$/.test(mc[1]) ? mc[1] : mc[2]), 0, 100) : 0;
      var cWin = hasC ? String(/^\\d+$/.test(mc[1]) ? mc[2] : mc[1]).trim() : '';
      var ps = hasS ? clamp(Number(ms[1]), 0, 100) : 0;
      var label = String(rawLabel || 'Orca').replace(/\\s*\\/\\s*/g, '/');
      var pillText = (has5 && hasW) ? ('5h ' + p5 + '% · ' + wUnit + ' ' + pw + '%')
        : (has5 && hasC) ? ('5h ' + p5 + '% · ' + cUnit + ' ' + pc + '%')
        : has5 ? ('5h ' + p5 + '%')
        : hasW ? (wUnit + ' ' + pw + '%')
        : hasC ? (cUnit + ' ' + pc + '%')
        : ((label.length > 7 ? label.slice(0, 2) : label) + ' ' + ps + '%');
      var detailText = (has5 && hasW) ? ('5h ' + p5 + '% / ' + wUnit + ' ' + pw + '%')
        : hasC ? (pc + '%' + (cWin ? ' (' + cWin + ')' : ''))
        : has5 ? ('5h ' + p5 + '%') : hasW ? (wUnit + ' ' + pw + '%') : (ps + '%');
      return {
        label: label, fiveHourPct: has5 ? p5 : (hasC ? pc : ps), weeklyPct: hasW ? pw : (hasC ? pc : ps),
        richness: (has5 ? 4 : 0) + (hasW ? 4 : 0) + (hasC ? 3 : 0) + (hasS ? 1 : 0),
        pillText: pillText, detailText: detailText, active: false
      };
    }

    function blobOf(el) {
      return (((el.getAttribute && (el.getAttribute('title') || el.getAttribute('aria-label'))) || '') + ' ' + (el.textContent || '')).trim();
    }
    function extractUsageRowQuota(doc, activeAgent) {
      if (!doc || typeof doc.querySelectorAll !== 'function') return null;
      var nodes = Array.prototype.slice.call(doc.querySelectorAll('[data-usage-trigger],[data-usage-area] [data-usage-row],[data-orca-status-bar]'));
      if (!nodes.length) nodes = Array.prototype.slice.call(doc.querySelectorAll('button'));
      var blobs = [], sample = '';
      for (var n = 0; n < nodes.length; n++) {
        var el = nodes[n]; if (!el) continue;
        var chips = el.querySelectorAll ? el.querySelectorAll('[data-provider],[data-usage-trigger],[title],button') : [];
        for (var c = 0; c < chips.length; c++) { var cb = blobOf(chips[c]); if (cb) { blobs.push(cb); sample += ' ' + cb; } }
        var eb = blobOf(el); if (eb) { blobs.push(eb); sample += ' ' + eb; }
      }
      var lang = String((doc.documentElement && doc.documentElement.getAttribute && doc.documentElement.getAttribute('lang')) || '').toLowerCase();
      var isZh = /[周週天日剩余剩餘用量]/.test(sample) || lang.indexOf('zh') === 0;
      var wUnit = isZh ? (/週/.test(sample) ? '週' : '周') : (/주/.test(sample) || lang.indexOf('ko') === 0) ? '주' : 'W';
      var cUnit = isZh ? '周期' : 'Cycle', byKey = new Map(), order = [];
      var provRe = /(Claude\\s*\\/\\s*GPT|Claude|Codex|Gemini|Antigravity|Copilot|OpenAI|Anthropic|Kimi|Qwen|DeepSeek|Grok|Minimax|Cursor|GLM)(?![A-Za-z])/gi;
      for (var b = 0; b < blobs.length; b++) {
        var text = blobs[b], hits = [], m; provRe.lastIndex = 0;
        while ((m = provRe.exec(text)) !== null) hits.push({ name: m[1], idx: m.index, end: m.index + m[0].length });
        if (hits.length) {
          for (var h = 0; h < hits.length; h++) {
            var rec = parseProviderSlice(hits[h].name, text.slice(hits[h].end, h + 1 < hits.length ? hits[h + 1].idx : text.length), wUnit, cUnit);
            if (!rec) continue;
            var k = rec.label.toLowerCase();
            if (!byKey.has(k)) { byKey.set(k, rec); order.push(k); }
            else if (rec.richness > byKey.get(k).richness) byKey.set(k, rec);
          }
        } else {
          var anon = parseProviderSlice('Orca', text, wUnit, cUnit);
          if (anon && !byKey.has('orca')) { byKey.set('orca', anon); order.push('orca'); }
        }
      }
      if (!order.length) return null;
      var accounts = order.map(function (k) { return byKey.get(k); }), bestIdx = 0, bestScore = -1;
      for (var ai = 0; ai < accounts.length; ai++) {
        var sc = scoreProviderMatch(accounts[ai].label, activeAgent) * 10 + accounts[ai].richness;
        if (sc > bestScore) { bestScore = sc; bestIdx = ai; }
      }
      var p = accounts[bestIdx]; p.active = true;
      return { accountLabel: p.label, fiveHourPct: p.fiveHourPct, weeklyPct: p.weeklyPct, pillText: p.pillText, detailText: p.detailText, accounts: accounts };
    }

    function drawCanvas(nowMs) {
      if (!ctx2d || !canvas) return;
      var w = canvas.width, h = canvas.height, pad = 2, rx = (w - pad * 2) * 0.5, snap = physics.getSnapshot();
      var accent = shared.getAccent(), primary = (accent && accent.primary) || '#60a5fa';
      var isExpiring = snap.cacheUrgency === 'expiring', isGuard = Boolean(lastTel && lastTel.guard.triggered);
      var pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.005), baseY = (h - pad) - snap.fill * (h - pad * 2 - 4);
      ctx2d.clearRect(0, 0, w, h); ctx2d.save(); ctx2d.beginPath();
      if (ctx2d.roundRect) ctx2d.roundRect(pad, pad, w - pad * 2, h - pad * 2, rx);
      else ctx2d.rect(pad, pad, w - pad * 2, h - pad * 2);
      ctx2d.clip();
      var grad = ctx2d.createLinearGradient(0, baseY - 6, 0, h);
      if (isExpiring) { grad.addColorStop(0, '#fbbf24'); grad.addColorStop(0.55, '#f59e0b'); grad.addColorStop(1, '#92400e'); }
      else if (isGuard) { grad.addColorStop(0, '#fb7185'); grad.addColorStop(0.55, '#e11d48'); grad.addColorStop(1, '#7f1d1d'); }
      else { grad.addColorStop(0, '#93c5fd'); grad.addColorStop(0.45, primary); grad.addColorStop(1, '#1e3a8a'); }
      ctx2d.beginPath(); ctx2d.moveTo(pad, h);
      for (var i = 0; i < VIAL_WAVE_NODES; i++) {
        var x = pad + (i / (VIAL_WAVE_NODES - 1)) * (w - pad * 2), nm = (i / (VIAL_WAVE_NODES - 1)) * 2 - 1;
        ctx2d.lineTo(x, clamp(baseY + Math.tan(snap.tiltAngle) * nm * (w * 0.35) + physics.height[i] * 0.65, pad + 1, h - pad));
      }
      ctx2d.lineTo(w - pad, h); ctx2d.closePath(); ctx2d.fillStyle = grad; ctx2d.fill();
      ctx2d.beginPath();
      for (var m = 0; m < VIAL_WAVE_NODES; m++) {
        var mx = pad + (m / (VIAL_WAVE_NODES - 1)) * (w - pad * 2), mnm = (m / (VIAL_WAVE_NODES - 1)) * 2 - 1;
        var my = clamp(baseY + Math.tan(snap.tiltAngle) * mnm * (w * 0.35) + physics.height[m] * 0.65, pad + 1, h - pad);
        if (m === 0) ctx2d.moveTo(mx, my); else ctx2d.lineTo(mx, my);
      }
      ctx2d.strokeStyle = isExpiring ? 'rgba(254,243,199,0.92)' : 'rgba(224,242,254,0.88)';
      ctx2d.lineWidth = 1.4; ctx2d.stroke();
      for (var b = 0; b < physics.bubbles.length; b++) {
        var bub = physics.bubbles[b];
        ctx2d.beginPath();
        ctx2d.arc(w * 0.5 + bub.x * (w * 0.36), (h - pad) - bub.y * (h - pad * 2 - 4), bub.r, 0, Math.PI * 2);
        ctx2d.fillStyle = bub.amber ? 'rgba(253,224,71,' + (0.65 + pulse * 0.3).toFixed(2) + ')' : 'rgba(224,242,254,0.78)';
        ctx2d.fill();
      }
      ctx2d.restore(); ctx2d.beginPath();
      if (ctx2d.roundRect) ctx2d.roundRect(pad, pad, w - pad * 2, h - pad * 2, rx);
      else ctx2d.rect(pad, pad, w - pad * 2, h - pad * 2);
      ctx2d.strokeStyle = isExpiring ? 'rgba(251,191,36,' + (0.55 + pulse * 0.45).toFixed(2) + ')' : isGuard ? 'rgba(251,113,133,0.92)' : 'rgba(203,213,225,0.45)';
      ctx2d.lineWidth = isExpiring || isGuard ? 1.8 : 1.1; ctx2d.stroke();
    }
    function tick(nowMs) {
      rafId = 0;
      if (!mounted || mode !== 'on' || !anchorVisible || shared.isHidden()) return;
      var dt = lastFrameMs ? (nowMs - lastFrameMs) / 1000 : 0.016;
      lastFrameMs = nowMs; physics.step(dt); drawCanvas(nowMs);
      if (!physics.isSettled()) rafId = shared.requestAnimationFrame(tick);
    }
    function wakeLoop() {
      if (rafId || !mounted || mode !== 'on' || !anchorVisible || shared.isHidden()) return;
      lastFrameMs = 0; rafId = shared.requestAnimationFrame(tick);
    }
    function stopLoop() { if (rafId) { shared.cancelAnimationFrame(rafId); rafId = 0; } }

    function renderPopover() {
      if (!popBodyEl || !lastTel) return;
      var doc = shared.getDoc();
      while (popBodyEl.firstChild) popBodyEl.removeChild(popBodyEl.firstChild);
      var mkRow = function (label, val) {
        var r = doc.createElement('div'); r.className = 'row';
        var a = doc.createElement('span'); a.textContent = label;
        var b = doc.createElement('strong'); b.textContent = val;
        r.appendChild(a); r.appendChild(b); return r;
      };
      popBodyEl.appendChild(mkRow('Context 512K', Math.round(lastTel.usedTokens / 1e3) + 'K / ' + Math.round(lastTel.maxTokens / 1e3) + 'K (' + lastTel.fillPercent + '%)'));
      for (var ai = 0; ai < lastTel.accounts.length && ai < 4; ai++) {
        var acc = lastTel.accounts[ai];
        popBodyEl.appendChild(mkRow(lastTel.accounts.length > 1 ? ('Quota · ' + acc.label) : 'Quota 5h / Weekly', acc.detailText || (acc.fiveHourPct + '% / ' + acc.weeklyPct + '%')));
      }
      popBodyEl.appendChild(mkRow('Prompt Cache', lastTel.cache.active ? (lastTel.cache.tier + ' TTL · ' + Math.ceil(lastTel.cache.remainingSec) + 's (' + lastTel.cache.urgency + ')') : 'Idle'));
      var hdr = doc.createElement('div'); hdr.className = 'sec'; hdr.textContent = 'Parallel Worktrees (' + lastTel.sessions.length + ')'; popBodyEl.appendChild(hdr);
      if (!lastTel.sessions.length) {
        var em = doc.createElement('div'); em.className = 'muted'; em.textContent = 'No active Worktree sessions'; popBodyEl.appendChild(em);
      } else {
        lastTel.sessions.slice(0, 8).forEach(function (ag) {
          var item = doc.createElement('button'); item.type = 'button'; item.className = 'wt-item';
          item.textContent = ag.workspaceName + ' · ' + ag.agent + ' [' + ag.state + ']';
          item.addEventListener('click', function () {
            shared.callAction({ action: 'focusAgent', payload: { agentId: ag.id || ag.sessionId || ag.terminalId || ag.workspaceId, terminalId: ag.terminalId || null, workspaceId: ag.workspaceId || null, sessionId: ag.sessionId || null, agent: ag.agent || null } });
          });
          popBodyEl.appendChild(item);
        });
      }
    }

    function refreshBadgeClass() {
      if (!badgeEl) return;
      var cls = 'pill' + (dockPos === 'toolbar' ? ' toolbar' : '') + (slotCompact ? ' slot-compact' : '');
      if (lastTel) {
        if (lastTel.guard.triggered) cls += ' guard';
        else if (lastTel.cache.urgency === 'expiring') cls += ' expiring';
      }
      badgeEl.className = cls;
    }

    function observeLayoutTargets(doc, win, found) {
      var RO = (win && win.ResizeObserver) || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
      if (!RO || !doc) return;
      if (!resizeObs) {
        try { resizeObs = new RO(function () { if (shared.requestAnchorSync) shared.requestAnchorSync(); else if (shared.syncComposerPills) shared.syncComposerPills(); else syncAnchor(); }); }
        catch (_) { return; }
      }
      var cr = doc.querySelector ? doc.querySelector('[data-native-chat-root]') : null;
      var cands = cr ? [cr] : [];
      if (found && found.el) cands.push(found.el);
      for (var i = 0; i < cands.length; i++) {
        if (observedEls.indexOf(cands[i]) < 0) { try { resizeObs.observe(cands[i]); observedEls.push(cands[i]); } catch (_) {} }
      }
    }

    function syncAnchor(cHit, sHit) {
      if (!host) return false;
      var doc = shared.getDoc(), win = shared.getWin(), vw = (win && win.innerWidth) || 1280, vh = (win && win.innerHeight) || 800;
      var found = cHit !== undefined ? cHit : (shared.findVisibleComposer ? shared.findVisibleComposer() : null);
      observeLayoutTargets(doc, win, found);
      if (found && found.rect && found.rect.width > 0 && found.rect.height > 0) {
        var wasH = !anchorVisible; anchorVisible = true; host.style.display = '';
        var slot = sHit !== undefined ? sHit : (shared.measureComposerControlSlot ? shared.measureComposerControlSlot(found) : null);
        var perEl = doc && doc.querySelector ? doc.querySelector('[data-orca-prism-widget="periodic-pill"]') : null;
        var perVis = Boolean(perEl && (!perEl.style || perEl.style.display !== 'none'));
        if (slot && slot.slotWidth >= (perVis ? 136 : 72)) {
          var pr = perVis && perEl.getBoundingClientRect ? perEl.getBoundingClientRect() : null;
          var perW = perVis ? ((pr && pr.width > 0 && pr.width < slot.slotWidth) ? Math.ceil(pr.width) : 84) : 0;
          var vL = slot.slotLeft + (perVis ? perW + 6 : 0), avW = Math.max(54, slot.slotRight - vL);
          dockPos = 'toolbar'; slotCompact = avW < 150;
          host.setAttribute('data-orca-prism-dock-pos', 'toolbar');
          host.style.left = Math.round(vL) + 'px'; host.style.right = 'auto';
          host.style.top = Math.round(slot.slotCenterY - 12) + 'px'; host.style.bottom = 'auto';
          if (badgeEl) badgeEl.style.maxWidth = Math.round(avW) + 'px';
          if (popEl) { var nr = vL + 268 > vw; popEl.style.left = nr ? 'auto' : '0'; popEl.style.right = nr ? '0' : 'auto'; }
        } else {
          var bnd = shared.measureChatBounds ? shared.measureChatBounds(found) : null;
          var tRef = bnd ? bnd.perchTop : found.rect.top, rRef = bnd ? bnd.perchRight : found.rect.right;
          dockPos = 'composer'; slotCompact = false;
          host.setAttribute('data-orca-prism-dock-pos', 'composer');
          host.style.left = 'auto'; host.style.top = 'auto';
          host.style.right = Math.max(12, Math.round(vw - rRef)) + 'px';
          host.style.bottom = Math.max(28, Math.round(vh - tRef + 8)) + 'px';
          if (badgeEl) badgeEl.style.maxWidth = '';
          if (popEl) { popEl.style.left = 'auto'; popEl.style.right = '0'; }
        }
        refreshBadgeClass();
        if (wasH && mode === 'on') { drawCanvas(shared.now()); wakeLoop(); }
        return wasH;
      }
      if (shared.isRealOrcaHost && shared.isRealOrcaHost()) {
        var isSet = shared.isSettingsOpen && shared.isSettingsOpen();
        var hasT = Boolean(doc && doc.querySelector && doc.querySelector('.xterm-screen, .xterm'));
        if (isSet || !hasT) {
          anchorVisible = false; host.style.display = 'none'; popOpen = false; host.style.zIndex = '22';
          if (popEl) popEl.className = 'pop';
          stopLoop(); return false;
        }
      }
      var wasHF = !anchorVisible; anchorVisible = true; host.style.display = '';
      dockPos = 'left-dock'; slotCompact = false;
      host.setAttribute('data-orca-prism-dock-pos', 'left-dock');
      host.style.left = '64px'; host.style.right = 'auto'; host.style.top = 'auto'; host.style.bottom = '32px';
      if (badgeEl) badgeEl.style.maxWidth = '';
      if (popEl) { popEl.style.left = '0'; popEl.style.right = 'auto'; }
      refreshBadgeClass();
      if (wasHF && mode === 'on') { drawCanvas(shared.now()); wakeLoop(); }
      return wasHF;
    }

    function mountDom() {
      if (host) return;
      var doc = shared.getDoc();
      if (!doc || !doc.body) return;
      host = doc.createElement('div');
      host.setAttribute('data-orca-prism-widget', 'vial');
      host.setAttribute('data-orca-prism-owned', '1');
      host.style.zIndex = '22';
      var shadow = shared.attachShadowSafe(host);
      var style = doc.createElement('style');
      style.textContent =
        ':host{position:fixed;left:64px;bottom:32px;z-index:22;font-family:system-ui,sans-serif;}' +
        '.pill{box-sizing:border-box;display:flex;align-items:center;gap:6px;height:28px;padding:0 9px 0 6px;border-radius:999px;cursor:pointer;overflow:hidden;' +
        'background:rgba(14,15,22,0.86);border:1px solid rgba(148,163,184,0.26);color:#e2e8f0;backdrop-filter:blur(14px);box-shadow:0 4px 18px rgba(0,0,0,0.34);}' +
        '.pill.toolbar{height:24px;padding:0 8px 0 5px;gap:5px;box-shadow:0 2px 10px rgba(0,0,0,0.24);}' +
        '.pill.toolbar canvas{width:11px;height:18px;}' +
        '.pill.slot-compact .quota{display:none;}' +
        '.pill.guard{border-color:rgba(251,113,133,0.8);box-shadow:0 0 14px rgba(244,63,94,0.32);}' +
        '.pill.expiring{border-color:rgba(251,191,36,0.85);box-shadow:0 0 14px rgba(245,158,11,0.34);}' +
        'canvas{display:block;width:13px;height:21px;flex-shrink:0;}' +
        '.meta{display:inline-flex;align-items:baseline;gap:5px;font-size:11px;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
        '.pct{font-weight:700;font-variant-numeric:tabular-nums;}' +
        '.quota{font-size:10px;color:#94a3b8;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;}' +
        '.guard-btn{display:none;cursor:pointer;font-size:10px;font-weight:600;padding:1px 6px;border-radius:999px;border:1px solid rgba(251,113,133,0.65);background:rgba(159,18,57,0.55);color:#ffe4e6;flex-shrink:0;}' +
        '.guard-btn.show{display:inline-block;}' +
        '.pop{display:none;position:absolute;left:0;bottom:calc(100% + 10px);top:auto;width:260px;padding:10px 12px;border-radius:12px;background:rgba(14,15,22,0.96);border:1px solid rgba(148,163,184,0.28);color:#e2e8f0;font-size:11.5px;backdrop-filter:blur(16px);box-shadow:0 12px 32px rgba(0,0,0,0.52);z-index:60;}' +
        '.pop.open{display:block;}.row{display:flex;justify-content:space-between;gap:8px;margin-bottom:5px;}' +
        '.sec{margin:8px 0 4px;font-size:10.5px;color:#94a3b8;text-transform:uppercase;}.muted{color:#64748b;font-size:11px;}' +
        '.wt-item{display:block;width:100%;text-align:left;cursor:pointer;margin-top:3px;padding:4px 6px;border-radius:6px;border:1px solid rgba(148,163,184,0.14);background:rgba(30,41,59,0.5);color:#e2e8f0;font-size:11px;}';

      badgeEl = doc.createElement('div'); badgeEl.className = 'pill';
      canvas = doc.createElement('canvas'); canvas.width = 24; canvas.height = 44;
      ctx2d = canvas.getContext ? canvas.getContext('2d') : null;
      var meta = doc.createElement('div'); meta.className = 'meta';
      pctEl = doc.createElement('span'); pctEl.className = 'pct'; pctEl.textContent = '0%';
      quotaDotsEl = doc.createElement('span'); quotaDotsEl.className = 'quota'; quotaDotsEl.textContent = '5h 0% · W 0%';
      meta.appendChild(pctEl); meta.appendChild(quotaDotsEl);
      guardBtn = doc.createElement('button'); guardBtn.type = 'button'; guardBtn.className = 'guard-btn'; guardBtn.textContent = '/compact';
      guardBtn.addEventListener('click', function (ev) { ev.stopPropagation(); triggerCompactCommand(); });
      popEl = doc.createElement('div'); popEl.className = 'pop';
      popBodyEl = doc.createElement('div'); popEl.appendChild(popBodyEl);
      var setPop = function (o) { popOpen = o; if (host) host.style.zIndex = o ? '48' : '22'; if (popEl) popEl.className = o ? 'pop open' : 'pop'; if (o) renderPopover(); };
      badgeEl.addEventListener('mouseenter', function () { setPop(true); });
      badgeEl.addEventListener('click', function () { setPop(!popOpen); });
      host.addEventListener('mouseleave', function () { setPop(false); });
      badgeEl.appendChild(canvas); badgeEl.appendChild(meta); badgeEl.appendChild(guardBtn);
      shadow.appendChild(style); shadow.appendChild(popEl); shadow.appendChild(badgeEl);
      doc.body.appendChild(host);
      var win = shared.getWin(), trig = function () { if (shared.requestAnchorSync) shared.requestAnchorSync(); else if (shared.syncComposerPills) shared.syncComposerPills(); else syncAnchor(); };
      if (win && win.addEventListener) {
        resizeListener = trig;
        win.addEventListener('resize', trig);
      }
      syncAnchor();
    }

    function unmountDom() {
      stopLoop();
      var win = shared.getWin();
      if (win && win.removeEventListener && resizeListener) win.removeEventListener('resize', resizeListener);
      if (resizeObs) { try { resizeObs.disconnect(); } catch (_) {} resizeObs = null; }
      observedEls = [];
      resizeListener = null;
      if (host && host.parentNode) host.parentNode.removeChild(host);
      host = canvas = ctx2d = popEl = badgeEl = guardBtn = pctEl = quotaDotsEl = popBodyEl = null;
      popOpen = false;
    }

    function applyStateUpdate(state) {
      if (!mounted) return;
      lastState = state;
      var cfg = (state && state.config) || {};
      var nextMode = cfg.companionEnabled === false ? 'off' : (cfg.vialPhysics || 'on');
      if (nextMode === 'off') { mode = 'off'; unmountDom(); return; }
      mode = nextMode;
      mountDom(); syncAnchor();
      if (!anchorVisible) return;
      if (host) host.setAttribute('data-orca-prism-vial-mode', mode);
      if (canvas) canvas.style.display = mode === 'compact' ? 'none' : 'block';

      var doc = shared.getDoc();
      var ring = doc && doc.querySelector ? doc.querySelector('button[data-native-chat-context-usage], [data-native-chat-context-usage]') : null;
      var domPct = ring ? Number(ring.getAttribute('data-native-chat-context-usage')) : NaN;
      var domState = state;
      if (ring || (doc && doc.querySelectorAll)) {
        var nextSummary = Object.assign({}, (state && state.sessionsSummary) || {});
        var aria = ring && ring.getAttribute ? String(ring.getAttribute('aria-label') || '') : '';
        var tm = aria.match(/([\\d.]+)\\s*([kKmM]?)\\s*\\/\\s*([\\d.]+)\\s*([kKmM]?)/);
        if (tm) {
          var scOf = function (u) { return u === 'm' || u === 'M' ? 1e6 : (u === 'k' || u === 'K' ? 1e3 : 1); };
          var uTok = Math.round(parseFloat(tm[1]) * scOf(tm[2])), mTok = Math.round(parseFloat(tm[3]) * scOf(tm[4]));
          if (Number.isFinite(uTok) && mTok >= 1e3) { nextSummary.activeSessionTokens = uTok; nextSummary.maxTokens = mTok; }
        }
        var pk = shared.readLiveComposerPicker ? shared.readLiveComposerPicker() : null;
        var domQ = extractUsageRowQuota(doc, (pk && pk.agent) || (state && state.activeAgent) || '');
        var stQ = state && state.quota;
        var hasStQ = Boolean(stQ && ((Array.isArray(stQ.accounts) && stQ.accounts.length) || Number(stQ.fiveHourPct) > 0 || Number(stQ.weeklyPct) > 0));
        var nextQ = hasStQ ? Object.assign({}, domQ || {}, stQ) : (domQ || stQ);
        domState = Object.assign({}, state || {}, { sessionsSummary: nextSummary }, nextQ ? { quota: nextQ } : {});
      }
      lastTel = normalizeQuotaTelemetry(domState, domPct);

      var deltaTok = lastTel.usedTokens - lastTokens;
      if (deltaTok > 50) physics.injectTokenBurst(deltaTok);
      lastTokens = lastTel.usedTokens;
      physics.setTargetFill(lastTel.fillRatio);
      physics.setCacheUrgency(lastTel.cache.urgency);
      physics.setStreaming(lastTel.sessions.some(function (a) { return a.state === 'working' || a.state === 'running'; }));

      if (pctEl) pctEl.textContent = lastTel.fillPercent + '%';
      if (quotaDotsEl) {
        var pa = lastTel.primaryAccount, hasQ = Boolean(pa.pillText) || pa.fiveHourPct > 0 || pa.weeklyPct > 0;
        quotaDotsEl.textContent = pa.pillText ? pa.pillText : hasQ ? ('5h ' + pa.fiveHourPct + '% · W ' + pa.weeklyPct + '%') : (formatTokShort(lastTel.usedTokens) + ' / ' + formatTokShort(lastTel.maxTokens));
      }
      refreshBadgeClass();
      if (guardBtn) guardBtn.className = lastTel.guard.triggered ? 'guard-btn show' : 'guard-btn';
      if (popOpen) renderPopover();
      if (mode === 'on') { drawCanvas(shared.now()); wakeLoop(); } else stopLoop();
    }
    return {
      id: 'vialPhysics', mount: function () { mounted = true; }, update: applyStateUpdate,
      onAnchorSync: function (c, s) { if (!mounted || mode === 'off' || !host) return; if (syncAnchor(c, s) && lastState) applyStateUpdate(lastState); },
      onVisibilityChange: function (h) { if (h) stopLoop(); else if (mode === 'on' && anchorVisible) wakeLoop(); },
      unmount: function () { mode = 'off'; unmountDom(); mounted = false; }
    };
  }
`;
}
