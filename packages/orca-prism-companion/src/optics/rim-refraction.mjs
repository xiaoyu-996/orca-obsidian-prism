// Channel 4: 5-Stop Cauchy Near-Field Pointer Refraction + Traveling Prism Flow Rim (rim-refraction.mjs).
// Mounts single viewport overlay canvas on document.body (zero React DOM mutation, zero getBoundingClientRect in pointermove).
// Publishes live hotspot X to ctx.bus.state.rimLight & 'rim-light' for mascot source-atop bottom reflection; rests at 0fps + 0x0.

export function createRimRefractionChannel(ctx) {
  'use strict';

  const CANVAS_ATTR = 'data-orca-prism-rim-overlay';
  const TARGET_CONTRACTS = ['nativeChatComposerCard', 'nativeChatApprovalCard'];
  const PROXIMITY_RADIUS_PX = 120;
  const TYPING_DECAY_MS = 1600;
  const SEND_FLARE_MS = 900;
  const IDLE_SHRINK_MS = 5000;

  // 5-stop Cauchy prism dispersion palettes ported from prism-rim-canvas.js
  const RIM_PALETTES = {
    default: {
      dark: [[0, 'rgba(255,255,255,0.95)'], [0.24, '#4285F4'], [0.50, '#9B72CB'], [0.74, '#EA4335'], [0.92, '#FBBC04'], [1, 'rgba(251,188,4,0)']],
      light: [[0, '#0EA5E9'], [0.24, '#2563EB'], [0.50, '#7C3AED'], [0.76, '#E11D48'], [0.92, '#D97706'], [1, 'rgba(217,119,6,0)']],
    },
    warm: {
      dark: [[0, 'rgba(255,246,238,0.95)'], [0.26, '#F6BD60'], [0.54, '#F0A37E'], [0.82, '#D97757'], [1, 'rgba(217,119,87,0)']],
      light: [[0, '#F59E0B'], [0.26, '#D97706'], [0.56, '#EA580C'], [0.84, '#C25934'], [1, 'rgba(194,89,52,0)']],
    },
    cobalt: {
      dark: [[0, 'rgba(240,249,255,0.96)'], [0.26, '#7CE2FF'], [0.56, '#4285F4'], [0.86, '#1B49B2'], [1, 'rgba(27,73,178,0)']],
      light: [[0, '#0EA5E9'], [0.26, '#0284C7'], [0.56, '#2563EB'], [0.86, '#4F46E5'], [1, 'rgba(79,70,229,0)']],
    },
    iris: {
      dark: [[0, 'rgba(245,243,255,0.95)'], [0.26, '#DDD6FE'], [0.56, '#A58AF8'], [0.86, '#6D28D9'], [1, 'rgba(109,40,217,0)']],
      light: [[0, '#8B5CF6'], [0.26, '#7C3AED'], [0.56, '#9333EA'], [0.86, '#DB2777'], [1, 'rgba(219,39,119,0)']],
    },
    amber: {
      dark: [[0, 'rgba(255,251,235,0.95)'], [0.26, '#FDE68A'], [0.56, '#F2B84B'], [0.86, '#D97706'], [1, 'rgba(217,119,6,0)']],
      light: [[0, '#F59E0B'], [0.26, '#D97706'], [0.56, '#EA580C'], [0.86, '#B45309'], [1, 'rgba(180,83,9,0)']],
    },
    mono: {
      dark: [[0, 'rgba(248,250,252,0.92)'], [0.28, '#E2E8F0'], [0.60, '#94A3B8'], [0.88, '#64748B'], [1, 'rgba(100,116,139,0)']],
      light: [[0, '#334155'], [0.28, '#475569'], [0.60, '#64748B'], [0.88, '#94A3B8'], [1, 'rgba(148,163,184,0)']],
    },
  };

  let disposed = false, canvas = null, c2d = null, rafId = 0, idleTimer = 0, rescanTimer = 0, scrollDirty = false;
  let lastDrawAt = 0, lastFrameAt = 0, flowPhase = 0, ptrX = -9999, ptrY = -9999, lastDrawnX = -9999, lastDrawnY = -9999;
  let lastTypingAt = -9999, typingAccentBoost = 0, lastSendAt = -9999, lastRimSig = '0', lastRimEmitAt = 0;
  let restingPaintedKey = '', lastPtrWasHit = false, listenersBound = false, currentMode = 'off';
  let resizeObserver = null, domObserver = null, unsubHibernation = null, unsubTyping = null, unsubSend = null, unsubActivity = null;

  // Map<Element, { left, top, width, height, radius, isComposer }>
  const boxCache = new Map();

  function nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  function resolveToneKey(cfg, isDark) {
    const t = cfg?.accentTone || 'follow';
    if (t === 'mono' || t === 'cobalt' || t === 'iris' || t === 'amber') return t;
    const pal = cfg?.palette || 'obsidian';
    if (pal === 'warm' || (!isDark && pal === 'obsidian' && cfg?.lightPreset === 'alabaster')) {
      return 'warm';
    }
    return 'default';
  }

  function addPaletteStops(grad, toneKey, isDark) {
    const pal = RIM_PALETTES[toneKey] || RIM_PALETTES.default;
    const stops = isDark ? pal.dark : pal.light;
    for (let i = 0; i < stops.length; i += 1) {
      grad.addColorStop(stops[i][0], stops[i][1]);
    }
    return grad;
  }

  function addRestingStops(grad, toneKey, isDark, reverse) {
    const pal = RIM_PALETTES[toneKey] || RIM_PALETTES.default;
    const raw = (isDark ? pal.dark : pal.light).slice(toneKey === 'default' && isDark ? 1 : 0, -1).map((s) => s[1]);
    const cols = reverse ? raw.slice().reverse() : raw;
    const toZero = (c) => { const rgb = ctx.hexToRgb255(c); return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`; };
    grad.addColorStop(0, toZero(cols[0]));
    for (let i = 0; i < cols.length; i += 1) {
      grad.addColorStop(0.12 + (0.76 * i) / Math.max(1, cols.length - 1), cols[i]);
    }
    grad.addColorStop(1, toZero(cols[cols.length - 1]));
    return grad;
  }

  function publishRimLight(on, x, y, strength, tone, dark, box, now) {
    if (!ctx.bus) return;
    const cleanOn = Boolean(on && strength > 0.015);
    const rect = cleanOn && box
      ? { left: box.left, top: box.top, width: box.width, height: box.height }
      : null;
    const payload = cleanOn
      ? { on: true, x: Math.round(x), y: Math.round(y), strength: Number(strength.toFixed(3)), tone, dark, rect }
      : { on: false, x: -9999, y: -9999, strength: 0, tone, dark, rect: null };

    if (ctx.bus.state) {
      ctx.bus.state.rimLight = payload;
    }
    const sig = cleanOn
      ? `1|${Math.round(x / 18)}|${Math.round(strength * 8)}|${tone}|${dark ? 1 : 0}`
      : '0';
    if (sig !== lastRimSig && (!cleanOn || lastRimSig === '0' || now - lastRimEmitAt >= 42)) {
      lastRimSig = sig;
      lastRimEmitAt = now;
      if (typeof ctx.bus.emit === 'function') {
        ctx.bus.emit('rim-light', payload);
      }
    }
  }

  function parseRadiusPx(el) {
    try {
      const cs = getComputedStyle(el);
      const val = parseFloat(cs.borderTopLeftRadius);
      if (Number.isFinite(val) && val >= 0) return Math.min(28, val);
    } catch {}
    return 12;
  }

  function refreshBoxGeometry(el, isComposerHint) {
    if (!el || el.isConnected === false || !ctx.isElementVisible(el)) {
      boxCache.delete(el);
      return;
    }
    const r = el.getBoundingClientRect();
    if (!r || r.width < 24 || r.height < 20) {
      boxCache.delete(el);
      return;
    }
    const prev = boxCache.get(el);
    boxCache.set(el, {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      radius: prev ? prev.radius : parseRadiusPx(el),
      isComposer: prev ? prev.isComposer : Boolean(isComposerHint),
    });
  }

  function refreshAllCachedBoxes() {
    scrollDirty = false;
    if (disposed || typeof document === 'undefined') return;
    const found = new Map();
    for (let i = 0; i < TARGET_CONTRACTS.length; i += 1) {
      const key = TARGET_CONTRACTS[i];
      const isComp = key === 'nativeChatComposerCard';
      const els = ctx.queryAll(key);
      for (let j = 0; j < els.length; j += 1) {
        const el = els[j];
        if (el && el.isConnected && ctx.isElementVisible(el) && !found.has(el)) {
          found.set(el, isComp);
        }
      }
    }

    for (const el of [...boxCache.keys()]) {
      if (!found.has(el)) {
        if (resizeObserver) {
          try { resizeObserver.unobserve(el); } catch {}
        }
        boxCache.delete(el);
      }
    }

    for (const [el, isComp] of found.entries()) {
      const existed = boxCache.has(el);
      refreshBoxGeometry(el, isComp);
      if (!existed && resizeObserver && boxCache.has(el)) {
        try { resizeObserver.observe(el); } catch {}
      }
    }
  }

  function scheduleRescan() {
    if (disposed || rescanTimer || currentMode === 'off') return;
    rescanTimer = setTimeout(() => {
      rescanTimer = 0;
      if (!disposed && currentMode !== 'off' && !ctx.isHibernated()) {
        restingPaintedKey = '';
        refreshAllCachedBoxes();
        if (!rafId) { lastDrawAt = 0; paintFrame(nowMs()); }
      }
    }, 160);
  }

  function clearIdleTimer() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = 0;
    }
  }

  function shrinkCanvas() {
    clearIdleTimer();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastDrawnX = -9999;
    lastDrawnY = -9999;
    lastFrameAt = 0;
    restingPaintedKey = '';
    lastPtrWasHit = false;
    publishRimLight(false, -9999, -9999, 0, 'default', ctx.isDarkTheme(), null, nowMs());
    if (canvas) {
      canvas.style.display = 'none';
      if (canvas.width || canvas.height) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  }

  function armIdleShrink() {
    clearIdleTimer();
    if (disposed) return;
    idleTimer = setTimeout(() => {
      idleTimer = 0;
      shrinkCanvas();
    }, IDLE_SHRINK_MS);
  }

  function ensureCanvas() {
    if (canvas && canvas.isConnected && c2d) return true;
    if (typeof document === 'undefined' || !document.body) return false;
    canvas = document.createElement('canvas');
    canvas.setAttribute(CANVAS_ATTR, '1');
    canvas.setAttribute('data-orca-prism-owned', '1');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText =
      'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:24;display:none;';
    document.body.appendChild(canvas);
    c2d = canvas.getContext('2d');
    return Boolean(c2d);
  }

  function edgeDistance(px, py, box) {
    const dx = px < box.left ? box.left - px : px > box.left + box.width ? px - (box.left + box.width) : 0;
    const dy = py < box.top ? box.top - py : py > box.top + box.height ? py - (box.top + box.height) : 0;
    return Math.hypot(dx, dy);
  }

  function traceRoundedRect(context, x, y, w, h, r) {
    const cr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    context.beginPath();
    if (typeof context.roundRect === 'function') {
      context.roundRect(x, y, w, h, cr);
      return;
    }
    context.moveTo(x + cr, y);
    context.arcTo(x + w, y, x + w, y + h, cr);
    context.arcTo(x + w, y + h, x, y + h, cr);
    context.arcTo(x, y + h, x, y, cr);
    context.arcTo(x, y, x + w, y, cr);
    context.closePath();
  }

  function computeFlowEnvelope(now, isSubtle) {
    const streaming = Boolean(ctx.bus?.state?.streaming);
    const typingAge = now - lastTypingAt;
    const sendAge = now - lastSendAt;
    let env = 0;
    let speed = 1.65;

    if (sendAge >= 0 && sendAge < SEND_FLARE_MS) {
      const p = sendAge / SEND_FLARE_MS;
      env = Math.max(env, (1 - p * p) * 0.96);
      speed = 3.2;
    }
    if (typingAge >= 0 && typingAge < TYPING_DECAY_MS) {
      const u = 1 - typingAge / TYPING_DECAY_MS;
      env = Math.max(env, u * u * (0.66 + typingAccentBoost));
      speed = Math.max(speed, 2.15);
    }
    if (streaming) {
      const tier = ctx.bus?.state?.streamTier || 2;
      env = Math.max(env, isSubtle ? 0.42 : 0.72);
      speed = Math.max(speed, tier === 3 ? 2.35 : tier === 1 ? 1.45 : 1.85);
    }
    return { env: isSubtle ? env * 0.62 : env, speed, isFlare: sendAge >= 0 && sendAge < SEND_FLARE_MS };
  }

  function paintFrame(ts) {
    rafId = 0;
    if (disposed) return;
    const now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();

    const cfg = ctx.getState()?.config || {};
    const mode = cfg.rimLight || 'on';
    const ambient = Math.max(0, Math.min(1, (Number(cfg.ambientGlow) || 0) / 100));

    if (ctx.isHibernated() || mode === 'off' || cfg.motionLevel === 'off') {
      shrinkCanvas();
      ctx.markChannelHealth('rim-refraction', mode === 'off' ? 'off' : 'hibernated');
      return;
    }

    const isSubtle = mode === 'subtle';
    const hasResting = ambient > 0.001;
    const flow = computeFlowEnvelope(now, isSubtle);
    const hasFlow = flow.env > 0.012 && cfg.motionLevel !== 'subtle';

    if (!hasFlow && !hasResting && ptrX < -1000) {
      shrinkCanvas();
      ctx.markChannelHealth('rim-refraction', 'idle');
      return;
    }

    const minGap = ctx.getMinFrameMs();
    if (hasFlow && lastDrawAt > 0 && now - lastDrawAt < minGap) {
      rafId = requestAnimationFrame(paintFrame);
      return;
    }

    const dtSec = lastFrameAt > 0 ? Math.min(0.08, Math.max(0.004, (now - lastFrameAt) / 1000)) : 0.016;
    lastFrameAt = now;
    lastDrawAt = now;
    if (hasFlow) flowPhase += dtSec * flow.speed;

    if (scrollDirty || ((hasFlow || hasResting) && boxCache.size === 0)) {
      refreshAllCachedBoxes();
    }

    if (boxCache.size === 0) {
      shrinkCanvas();
      ctx.markChannelHealth('rim-refraction', 'idle-no-targets');
      return;
    }

    const proxLimit = isSubtle ? 85 : PROXIMITY_RADIUS_PX;
    const spotRadius = isSubtle ? 168 : 232;
    const opacityScale = (isSubtle ? 0.42 : 0.76) * Math.max(0.35, ambient);

    let hasPtrHit = false;
    let firstCompBox = null;
    for (const box of boxCache.values()) {
      if (box.isComposer && !firstCompBox) firstCompBox = box;
      if (ptrX >= -1000 && edgeDistance(ptrX, ptrY, box) < proxLimit) hasPtrHit = true;
    }
    const hasComposerTarget = Boolean(firstCompBox);

    if (!hasPtrHit && !(hasFlow && hasComposerTarget) && !(hasResting && hasComposerTarget)) {
      lastPtrWasHit = false;
      restingPaintedKey = '';
      publishRimLight(false, -9999, -9999, 0, 'default', ctx.isDarkTheme(), null, now);
      if (canvas && canvas.style.display !== 'none' && c2d) {
        c2d.clearRect(0, 0, canvas.width, canvas.height);
        canvas.style.display = 'none';
      }
      armIdleShrink();
      return;
    }

    const isDark = ctx.isDarkTheme();
    const toneKey = resolveToneKey(cfg, isDark);
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const curRestKey = hasResting && firstCompBox
      ? `${vw}x${vh}|${Math.round(firstCompBox.left)},${Math.round(firstCompBox.top)},${Math.round(firstCompBox.width)},${Math.round(firstCompBox.height)}|${toneKey}|${isDark ? 1 : 0}|${mode}|${ambient.toFixed(2)}`
      : '';

    // 0fps fast-skip when pointer moves far outside composer proximity and static resting rim is already painted
    if (!hasPtrHit && !hasFlow && !lastPtrWasHit && curRestKey && restingPaintedKey === curRestKey) {
      lastDrawnX = ptrX;
      lastDrawnY = ptrY;
      return;
    }

    clearIdleTimer();
    if (!ensureCanvas()) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const cw = Math.max(4, Math.round(vw * dpr));
    const ch = Math.max(4, Math.round(vh * dpr));
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    canvas.style.display = 'block';

    c2d.save();
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    c2d.clearRect(0, 0, vw, vh);

    let bestHotspot = null;
    let drewResting = false;

    for (const box of boxCache.values()) {
      const rx = box.left + 0.5;
      const ry = box.top + 0.5;
      const rw = box.width - 1;
      const rh = box.height - 1;

      // Layer (a): Near-field pointer Cauchy refraction spotlight
      let ptrAlpha = 0;
      if (ptrX >= -1000) {
        const dist = edgeDistance(ptrX, ptrY, box);
        if (dist < proxLimit) {
          const u = 1 - dist / proxLimit;
          ptrAlpha = u * u * (3 - 2 * u) * opacityScale;
          if (ptrAlpha >= 0.012) {
            const grad = addPaletteStops(
              c2d.createRadialGradient(ptrX, ptrY, 0, ptrX, ptrY, spotRadius),
              toneKey,
              isDark
            );
            c2d.save();
            c2d.globalAlpha = Math.min(1, ptrAlpha);
            traceRoundedRect(c2d, rx, ry, rw, rh, box.radius);
            c2d.strokeStyle = grad;
            c2d.lineWidth = 1.15;
            c2d.stroke();
            c2d.restore();
          }
        }
      }

      // Layer (b): Traveling Prism Flow Rim along top & bottom edges during typing / send / streaming
      let flowTopX = -9999;
      let flowAlpha = 0;
      if (hasFlow && box.isComposer) {
        flowAlpha = Math.min(0.95, flow.env * Math.max(0.45, ambient));
        const sweepU = 0.5 + 0.45 * Math.sin(flowPhase);
        const counterU = 0.5 - 0.45 * Math.sin(flowPhase * 0.92 + 0.65);
        flowTopX = box.left + box.width * sweepU;
        const flowBotX = box.left + box.width * counterU;
        const flowRadius = Math.max(150, Math.min(310, box.width * 0.36));

        const topGrad = addPaletteStops(
          c2d.createRadialGradient(flowTopX, box.top, 0, flowTopX, box.top, flowRadius),
          toneKey,
          isDark
        );
        const botGrad = addPaletteStops(
          c2d.createRadialGradient(flowBotX, box.top + box.height, 0, flowBotX, box.top + box.height, flowRadius * 0.92),
          toneKey,
          isDark
        );

        c2d.save();
        traceRoundedRect(c2d, rx, ry, rw, rh, box.radius);
        c2d.lineWidth = flow.isFlare ? 1.5 : 1.25;
        c2d.globalAlpha = flowAlpha;
        c2d.strokeStyle = topGrad;
        c2d.stroke();
        c2d.globalAlpha = flowAlpha * 0.76;
        c2d.strokeStyle = botGrad;
        c2d.stroke();
        c2d.restore();
      }

      // Layer (c): 0fps static resting 1px Cauchy prism hairline along composer top & bottom edges
      let restStrength = 0;
      if (hasResting && box.isComposer && rw > 24) {
        const cr = Math.max(2, Math.min(box.radius, rw * 0.25));
        const restAlpha = (isDark ? 0.28 : 0.24) * (isSubtle ? 0.68 : 1) * ambient * Math.max(0.25, 1 - flowAlpha * 0.85);
        const topLineGrad = addRestingStops(c2d.createLinearGradient(rx, ry, rx + rw, ry), toneKey, isDark, false);
        const botLineGrad = addRestingStops(c2d.createLinearGradient(rx, ry + rh, rx + rw, ry + rh), toneKey, isDark, true);
        c2d.save();
        c2d.lineWidth = 1;
        c2d.globalAlpha = restAlpha;
        c2d.strokeStyle = topLineGrad;
        c2d.beginPath();
        c2d.moveTo(rx + cr, ry);
        c2d.lineTo(rx + rw - cr, ry);
        c2d.stroke();
        c2d.globalAlpha = restAlpha * 0.78;
        c2d.strokeStyle = botLineGrad;
        c2d.beginPath();
        c2d.moveTo(rx + cr, ry + rh);
        c2d.lineTo(rx + rw - cr, ry + rh);
        c2d.stroke();
        c2d.restore();
        drewResting = true;
        restStrength = 0.32 * ambient * (isSubtle ? 0.72 : 1);
      }

      if (box.isComposer) {
        if (ptrAlpha >= flowAlpha && ptrAlpha >= restStrength && ptrAlpha > 0.015) {
          bestHotspot = { x: ptrX, y: ptrY, strength: ptrAlpha, box };
        } else if (flowAlpha >= restStrength && flowAlpha > 0.015) {
          bestHotspot = { x: flowTopX, y: box.top, strength: flowAlpha, box };
        } else if (restStrength > 0.015) {
          bestHotspot = { x: box.left + box.width * 0.68, y: box.top, strength: restStrength, box };
        }
      }
    }

    c2d.restore();
    lastDrawnX = ptrX;
    lastDrawnY = ptrY;
    lastPtrWasHit = hasPtrHit;
    restingPaintedKey = !hasPtrHit && !hasFlow && drewResting ? curRestKey : '';

    if (bestHotspot) {
      publishRimLight(true, bestHotspot.x, bestHotspot.y, bestHotspot.strength, toneKey, isDark, bestHotspot.box, now);
    } else {
      publishRimLight(false, -9999, -9999, 0, toneKey, isDark, null, now);
    }

    ctx.markChannelHealth('rim-refraction', 'active', {
      mode,
      tone: toneKey,
      flowing: hasFlow,
      resting: drewResting && !hasFlow,
      cachedBoxes: boxCache.size,
    });

    if (hasFlow && !ctx.isHibernated()) {
      rafId = requestAnimationFrame(paintFrame);
    } else if (!drewResting) {
      armIdleShrink();
    } else {
      clearIdleTimer();
    }
  }

  function kickFlow() {
    if (disposed || currentMode === 'off' || ctx.isHibernated()) return;
    if (!rafId && typeof requestAnimationFrame === 'function') {
      lastDrawAt = 0;
      rafId = requestAnimationFrame(paintFrame);
    }
  }

  // Strictly passive pointer handler: records coordinates only, ZERO layout reads!
  function onPointerMove(ev) {
    if (disposed || currentMode === 'off' || ctx.isHibernated()) return;
    ptrX = ev.clientX;
    ptrY = ev.clientY;
    if (Math.abs(ptrX - lastDrawnX) < 0.75 && Math.abs(ptrY - lastDrawnY) < 0.75 && !scrollDirty) {
      return;
    }
    if (!rafId && typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(paintFrame);
    }
  }

  function onPointerLeave() {
    ptrX = -9999;
    ptrY = -9999;
    if (!rafId) kickFlow();
  }

  function onScrollOrResize() {
    if (disposed || currentMode === 'off') return;
    scrollDirty = true;
    scheduleRescan();
  }

  function bindListeners(enable) {
    if (typeof window === 'undefined') return;
    if (enable && !listenersBound) {
      listenersBound = true;
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerleave', onPointerLeave, { passive: true });
      window.addEventListener('scroll', onScrollOrResize, { capture: true, passive: true });
      window.addEventListener('resize', onScrollOrResize, { passive: true });
    } else if (!enable && listenersBound) {
      listenersBound = false;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    }
  }

  function ensureObservers() {
    if (!unsubHibernation) {
      unsubHibernation = ctx.onHibernationChange((hibernated) => {
        if (hibernated) shrinkCanvas();
        else if (currentMode !== 'off') {
          scheduleRescan();
          kickFlow();
        }
      });
    }
    if (!unsubTyping && ctx.bus && typeof ctx.bus.on === 'function') {
      unsubTyping = ctx.bus.on('typing', (payload) => {
        if (disposed || currentMode === 'off' || payload?.kind === 'pause') return;
        lastTypingAt = nowMs();
        typingAccentBoost = payload?.kind === 'question' || payload?.kind === 'bang' ? 0.22 : 0.08;
        kickFlow();
      });
    }
    if (!unsubSend && ctx.bus && typeof ctx.bus.on === 'function') {
      unsubSend = ctx.bus.on('send', () => {
        if (disposed || currentMode === 'off') return;
        lastSendAt = nowMs();
        kickFlow();
      });
    }
    if (!unsubActivity && ctx.bus && typeof ctx.bus.on === 'function') {
      unsubActivity = ctx.bus.on('activity-change', () => {
        if (!disposed && currentMode !== 'off') kickFlow();
      });
    }
    if (!resizeObserver && typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver((entries) => {
        if (disposed || currentMode === 'off') return;
        for (let i = 0; i < entries.length; i += 1) {
          const el = entries[i]?.target;
          if (el) refreshBoxGeometry(el);
        }
        restingPaintedKey = '';
        if (!rafId && !ctx.isHibernated()) { lastDrawAt = 0; paintFrame(nowMs()); }
      });
    }
    if (!domObserver && typeof MutationObserver === 'function' && document.body) {
      domObserver = new MutationObserver(() => {
        if (!disposed && currentMode !== 'off' && !ctx.isHibernated()) {
          scheduleRescan();
        }
      });
      domObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  function update(state) {
    if (disposed || typeof document === 'undefined') return;
    const cfg = state?.config || {};
    currentMode = cfg.scenePreset === 'eco' || cfg.motionLevel === 'off' ? 'off' : cfg.rimLight || 'on';

    if (currentMode === 'off') {
      bindListeners(false);
      shrinkCanvas();
      ctx.markChannelHealth('rim-refraction', 'off');
      return;
    }

    ensureObservers();
    bindListeners(true);
    restingPaintedKey = '';
    refreshAllCachedBoxes();
    if (ctx.bus?.state?.streaming) kickFlow();
    else if (!ctx.isHibernated()) { lastDrawAt = 0; paintFrame(nowMs()); }
    ctx.markChannelHealth('rim-refraction', 'active', {
      mode: currentMode,
      cachedBoxes: boxCache.size,
    });
  }

  function dispose() {
    disposed = true;
    currentMode = 'off';
    if (rescanTimer) { clearTimeout(rescanTimer); rescanTimer = 0; }
    bindListeners(false);
    shrinkCanvas();
    if (unsubHibernation) { unsubHibernation(); unsubHibernation = null; }
    if (unsubTyping) { unsubTyping(); unsubTyping = null; }
    if (unsubSend) { unsubSend(); unsubSend = null; }
    if (unsubActivity) { unsubActivity(); unsubActivity = null; }
    if (resizeObserver) { try { resizeObserver.disconnect(); } catch {} resizeObserver = null; }
    if (domObserver) { try { domObserver.disconnect(); } catch {} domObserver = null; }
    boxCache.clear();
    if (canvas) { canvas.remove(); canvas = null; c2d = null; }
    ctx.markChannelHealth('rim-refraction', 'disposed');
  }

  return { update, dispose };
}
