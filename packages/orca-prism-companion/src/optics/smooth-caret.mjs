// Channel 6: 2nd-Order Damped Spring Caret Follower + 4-Tier Spring Motion CSS Variables.
// Computes analytical spring linear() easing curves for motionLevel ('off'/'subtle'/'standard'/'ultra'),
// tracks Orca's TipTap/ProseMirror composer caret with GPU translate3d spring physics, and rests at 0fps.

export function createSmoothCaretChannel(ctx) {
  'use strict';

  const STYLE_ID = 'orca-prism-motion-caret-style';
  const CARET_ATTR = 'data-orca-prism-caret';
  const HOST_ATTR = 'data-orca-prism-caret-host';
  const SPRING_PRESETS = {
    snappy: { stiffness: 420, damping: 30, mass: 0.9 },
    default: { stiffness: 380, damping: 26, mass: 1.0 },
    gentle: { stiffness: 260, damping: 26, mass: 1.05 },
    bouncy: { stiffness: 380, damping: 20, mass: 1.0 },
  };
  const CARET_SPRING = {
    subtle: { k: 540, c: 44 },
    standard: { k: 460, c: 36 },
    ultra: { k: 420, c: 31 },
  };

  let disposed = false;
  let caretEnabled = false;
  let motionTier = 'ultra';
  let caretEl = null;
  let activeHost = null;
  let listenersBound = false;
  let unsubHibernation = null;
  let unsubFocus = null;
  let rafId = 0;
  let blinkTimer = 0;
  let lastFrameAt = 0;
  let lastDrawAt = 0;
  let visible = false;
  let initializedPos = false;

  // 2nd-order damped spring state (position & velocity in viewport px)
  let curX = 0;
  let curY = 0;
  let curH = 18;
  let velX = 0;
  let velY = 0;
  let targetX = 0;
  let targetY = 0;
  let targetH = 18;

  const curveCache = new Map();

  function solveSpringLinear(spec, samples = 36) {
    const key = `${spec.stiffness}|${spec.damping}|${spec.mass}|${samples}`;
    if (curveCache.has(key)) return curveCache.get(key);
    const k = spec.stiffness;
    const c = spec.damping;
    const m = spec.mass;
    const w0 = Math.sqrt(k / m);
    const zeta = c / (2 * Math.sqrt(k * m));
    let posFn;
    let velFn;
    if (zeta < 0.9999) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      const b = (zeta * w0) / wd;
      posFn = (t) => (t <= 0 ? 0 : 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + b * Math.sin(wd * t)));
      velFn = (t) => (t <= 0 ? 0 : Math.exp(-zeta * w0 * t) * (w0 * w0 / wd) * Math.sin(wd * t));
    } else {
      posFn = (t) => (t <= 0 ? 0 : 1 - Math.exp(-w0 * t) * (1 + w0 * t));
      velFn = (t) => (t <= 0 ? 0 : w0 * w0 * t * Math.exp(-w0 * t));
    }
    const dt = 1 / 240;
    let endT = 0.12;
    for (let t = dt; t <= 2.4; t += dt) {
      if (Math.abs(1 - posFn(t)) > 0.001 || Math.abs(velFn(t)) > 0.002) {
        endT = t;
      }
    }
    const durSec = Math.min(2.4, Math.max(0.12, endT + dt));
    const pts = new Array(samples);
    pts[0] = 0;
    for (let i = 1; i < samples - 1; i += 1) {
      pts[i] = Number(posFn((i / (samples - 1)) * durSec).toFixed(4));
    }
    pts[samples - 1] = 1;
    const res = { easing: `linear(${pts.join(', ')})`, durationMs: Math.round(durSec * 1000) };
    curveCache.set(key, res);
    return res;
  }

  function supportsLinearEasing() {
    try {
      return typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
        ? CSS.supports('transition-timing-function', 'linear(0, 1)')
        : true;
    } catch {
      return false;
    }
  }

  function applyMotionVariables(tier) {
    const isOff = tier === 'off';
    const isSubtle = tier === 'subtle';
    const useLinear = !isOff && !isSubtle && supportsLinearEasing();
    const fallbackBezier = 'cubic-bezier(0.22, 1.25, 0.36, 1)';

    const snappy = solveSpringLinear(SPRING_PRESETS.snappy);
    const def = solveSpringLinear(SPRING_PRESETS.default);
    const gentle = solveSpringLinear(SPRING_PRESETS.gentle);
    const bouncy = solveSpringLinear(SPRING_PRESETS.bouncy);

    ctx.trackRootVar('--orca-prism-motion-tier', tier);
    ctx.trackRootVar(
      '--orca-prism-spring-snappy',
      isOff ? 'linear' : isSubtle ? 'ease-out' : useLinear ? snappy.easing : fallbackBezier
    );
    ctx.trackRootVar(
      '--orca-prism-spring-default',
      isOff ? 'linear' : isSubtle ? 'ease-out' : useLinear ? def.easing : fallbackBezier
    );
    ctx.trackRootVar(
      '--orca-prism-spring-gentle',
      isOff ? 'linear' : isSubtle ? 'ease-out' : useLinear ? gentle.easing : fallbackBezier
    );
    ctx.trackRootVar(
      '--orca-prism-spring-bouncy',
      isOff ? 'linear' : isSubtle ? 'ease-out' : useLinear ? bouncy.easing : fallbackBezier
    );
    ctx.trackRootVar('--orca-prism-dur-fast', isOff ? '0ms' : isSubtle ? '100ms' : `${Math.min(280, snappy.durationMs)}ms`);
    ctx.trackRootVar('--orca-prism-dur-base', isOff ? '0ms' : isSubtle ? '140ms' : `${Math.min(380, def.durationMs)}ms`);
    ctx.trackRootVar('--orca-prism-dur-slow', isOff ? '0ms' : isSubtle ? '180ms' : `${Math.min(480, gentle.durationMs)}ms`);
  }

  function buildStylesheet(tier, wantCaret) {
    let css = '';
    if (tier !== 'off') {
      css +=
        'body:not(.theme-transition-disabled) [data-pane-card],\n' +
        'body:not(.theme-transition-disabled) .native-chat-composer-card {\n' +
        '  transition-timing-function: var(--orca-prism-spring-snappy);\n' +
        '}\n';
    }
    if (wantCaret) {
      css +=
        `[${HOST_ATTR}="1"] {\n` +
        '  caret-color: transparent !important;\n' +
        '}\n' +
        `[${CARET_ATTR}="1"] {\n` +
        '  position: fixed;\n' +
        '  top: 0;\n' +
        '  left: 0;\n' +
        '  width: 1.85px;\n' +
        '  border-radius: 1.5px;\n' +
        '  pointer-events: none;\n' +
        '  z-index: 28;\n' +
        '  background: var(--orca-prism-accent, var(--primary, #60a5fa));\n' +
        '  box-shadow: 0 0 6px color-mix(in srgb, var(--orca-prism-accent, var(--primary, #60a5fa)) 58%, transparent);\n' +
        '  opacity: 0;\n' +
        '  will-change: transform, opacity;\n' +
        '  transition: opacity 80ms ease-out;\n' +
        '}\n' +
        `[${CARET_ATTR}="1"][data-visible="1"] {\n` +
        '  opacity: 1;\n' +
        '}\n' +
        `[${CARET_ATTR}="1"][data-visible="1"][data-typing="0"] {\n` +
        '  animation: orca-prism-caret-blink 1.06s steps(2, jump-none) infinite;\n' +
        '}\n' +
        '@keyframes orca-prism-caret-blink {\n' +
        '  0%, 48% { opacity: 1; }\n' +
        '  50%, 100% { opacity: 0.12; }\n' +
        '}\n';
    }
    return css;
  }

  function ensureCaretElement() {
    if (caretEl && caretEl.isConnected) return caretEl;
    if (typeof document === 'undefined' || !document.body) return null;
    caretEl = document.createElement('div');
    caretEl.setAttribute(CARET_ATTR, '1');
    caretEl.setAttribute('data-orca-prism-owned', '1');
    caretEl.setAttribute('aria-hidden', 'true');
    caretEl.setAttribute('data-visible', '0');
    caretEl.setAttribute('data-typing', '0');
    document.body.appendChild(caretEl);
    return caretEl;
  }

  function releaseActiveHost() {
    if (activeHost) {
      try {
        activeHost.removeAttribute(HOST_ATTR);
      } catch {}
      activeHost = null;
    }
  }

  function hideCaret() {
    visible = false;
    initializedPos = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (blinkTimer) {
      clearTimeout(blinkTimer);
      blinkTimer = 0;
    }
    releaseActiveHost();
    if (caretEl) {
      caretEl.setAttribute('data-visible', '0');
      caretEl.setAttribute('data-typing', '0');
    }
  }

  function findFocusedPromptEditor() {
    if (typeof document === 'undefined') return null;
    const ae = document.activeElement;
    if (!ae || ae === document.body || ae === document.documentElement) return null;
    if (ctx.matchesContract(ae, 'nativeChatPromptEditor')) return ae;
    if (ae.closest) {
      const match = ae.closest('[data-native-chat-prompt-editor], [data-composer-field] [contenteditable="true"]');
      if (match) return match;
    }
    return null;
  }

  function measureCaretRect(editor) {
    if (!editor || editor.isConnected === false) {
      hideCaret();
      return null;
    }
    const edRect = editor.getBoundingClientRect();
    if (!edRect || edRect.width <= 0 || edRect.height <= 0) return null;

    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(editor) : null;
    const fontSize = parseFloat(cs?.fontSize) || 14;
    const fallbackH = Math.max(15, Math.min(26, Math.round(fontSize * 1.28)));
    const padL = parseFloat(cs?.paddingLeft) || 8;
    const padT = parseFloat(cs?.paddingTop) || 6;
    const firstPara = typeof editor.querySelector === 'function' ? editor.querySelector('p') : null;

    function alignToParagraph(paraEl) {
      const pRect = paraEl && typeof paraEl.getBoundingClientRect === 'function' ? paraEl.getBoundingClientRect() : null;
      const isEmptyPara = Boolean(
        paraEl?.classList?.contains?.('is-editor-empty') || !(editor.textContent || '').length
      );
      const emptyNudge = isEmptyPara ? -1 : 0;
      if (pRect && pRect.height > 0) {
        const pCs = typeof getComputedStyle === 'function' ? getComputedStyle(paraEl) : null;
        const pPadL = parseFloat(pCs?.paddingLeft) || 0;
        const rawLineH = parseFloat(pCs?.lineHeight);
        const lineH = Number.isFinite(rawLineH) && rawLineH > 0 ? rawLineH : Math.min(pRect.height, fontSize * 1.48);
        const startX = Math.max(edRect.left + padL, pRect.left + pPadL) + emptyNudge;
        return {
          x: Math.max(edRect.left + 2, startX),
          y: pRect.top + Math.max(0, (lineH - fallbackH) * 0.5),
          h: fallbackH,
        };
      }
      return { x: Math.max(edRect.left + 2, edRect.left + padL + emptyNudge), y: edRect.top + padT, h: fallbackH };
    }

    const sel = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null;
    if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) {
      // Non-collapsed selection -> let native selection highlight breathe without custom caret
      if (sel && !sel.isCollapsed) return null;
      return alignToParagraph(firstPara);
    }

    const range = sel.getRangeAt(0);
    if (!editor.contains(range.startContainer)) return null;

    // Empty TipTap ProseMirror (<p class="is-editor-empty">) uses a floated ::before placeholder;
    // align directly to the paragraph text start so the caret never overlaps the placeholder's left glyph edge.
    if (firstPara && firstPara.classList?.contains?.('is-editor-empty') && !(editor.textContent || '').length) {
      return alignToParagraph(firstPara);
    }

    const rects = range.getClientRects ? range.getClientRects() : null;
    const rect = rects && rects.length > 0 ? rects[rects.length - 1] : range.getBoundingClientRect?.();

    if (!rect || (rect.height <= 0 && rect.left <= 0 && rect.top <= 0)) {
      // Empty TipTap ProseMirror (<p class="is-editor-empty">) or start-of-line paragraph fallback
      const container = range.startContainer;
      let linePara = firstPara;
      if (container && container !== editor) {
        const cand = container.nodeType === 1 ? container : container.parentElement;
        const closestP = cand && typeof cand.closest === 'function' ? cand.closest('p') : null;
        if (closestP && editor.contains(closestP)) {
          linePara = closestP;
        } else if (!linePara && cand && cand !== editor) {
          linePara = cand;
        }
      } else if (container === editor && editor.children && editor.children[range.startOffset]) {
        linePara = editor.children[range.startOffset];
      }
      return alignToParagraph(linePara || firstPara);
    }

    const h = rect.height > 4 && rect.height < 40 ? rect.height : fallbackH;
    // Clamp caret cleanly inside visible editor bounds
    if (rect.top < edRect.top - 4 || rect.top + h > edRect.bottom + 6) return null;
    return {
      x: Math.max(edRect.left + 2, Math.min(edRect.right - 3, rect.left)),
      y: rect.top,
      h,
    };
  }

  function applyCaretTransform() {
    if (!caretEl) return;
    const dpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1;
    const sx = Math.round(curX * dpr) / dpr;
    const sy = Math.round(curY * dpr) / dpr;
    caretEl.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
    caretEl.style.height = `${Math.round(curH)}px`;
  }

  function stepSpring(now) {
    rafId = 0;
    if (disposed || !caretEnabled || !visible || ctx.isHibernated() || (activeHost && !activeHost.isConnected)) {
      if (ctx.isHibernated() || (activeHost && !activeHost.isConnected)) hideCaret();
      return;
    }

    const minGap = ctx.getMinFrameMs();
    if (lastDrawAt > 0 && now - lastDrawAt < minGap) {
      rafId = requestAnimationFrame(stepSpring);
      return;
    }

    const dt = lastFrameAt > 0 ? Math.min(0.05, Math.max(0.002, (now - lastFrameAt) / 1000)) : 0.016;
    lastFrameAt = now;
    lastDrawAt = now;

    const params = CARET_SPRING[motionTier] || CARET_SPRING.standard;
    // Semi-implicit Euler 2nd-order spring integration (2 substeps for stability at low FPS)
    const subDt = dt * 0.5;
    for (let s = 0; s < 2; s += 1) {
      const ax = params.k * (targetX - curX) - params.c * velX;
      const ay = params.k * (targetY - curY) - params.c * velY;
      velX += ax * subDt;
      velY += ay * subDt;
      curX += velX * subDt;
      curY += velY * subDt;
    }
    curH += (targetH - curH) * Math.min(1, dt * 18);

    const err = Math.hypot(targetX - curX, targetY - curY);
    const speed = Math.hypot(velX, velY);
    if (err < 0.14 && speed < 0.8) {
      curX = targetX;
      curY = targetY;
      curH = targetH;
      velX = 0;
      velY = 0;
      applyCaretTransform();
      return; // Rested -> 0fps until next caret event!
    }

    applyCaretTransform();
    rafId = requestAnimationFrame(stepSpring);
  }

  function syncCaret(isTyping = false) {
    if (disposed || !caretEnabled || ctx.isHibernated() || !ctx.isWindowFocused()) {
      hideCaret();
      return;
    }
    const editor = findFocusedPromptEditor();
    if (!editor) {
      hideCaret();
      return;
    }
    const box = measureCaretRect(editor);
    if (!box) {
      hideCaret();
      return;
    }

    const el = ensureCaretElement();
    if (!el) return;

    if (activeHost !== editor) {
      releaseActiveHost();
      activeHost = editor;
      activeHost.setAttribute(HOST_ATTR, '1');
      initializedPos = false;
    }

    targetX = box.x;
    targetY = box.y;
    targetH = box.h;

    if (!initializedPos || Math.hypot(targetX - curX, targetY - curY) > 420) {
      curX = targetX;
      curY = targetY;
      curH = targetH;
      velX = 0;
      velY = 0;
      initializedPos = true;
    }

    visible = true;
    el.setAttribute('data-visible', '1');
    if (isTyping) {
      el.setAttribute('data-typing', '1');
      clearTimeout(blinkTimer);
      blinkTimer = setTimeout(() => {
        blinkTimer = 0;
        if (caretEl) caretEl.setAttribute('data-typing', '0');
      }, 450);
    }

    applyCaretTransform();
    if (!rafId && (Math.abs(targetX - curX) > 0.15 || Math.abs(targetY - curY) > 0.15)) {
      lastFrameAt = 0;
      lastDrawAt = 0;
      rafId = requestAnimationFrame(stepSpring);
    }
  }

  const onInput = () => syncCaret(true);
  const onNav = () => syncCaret(false);
  const onWindowBlur = () => hideCaret();
  const onFocusOut = (ev) => {
    const next = ev?.relatedTarget;
    if (!next || !activeHost || !activeHost.contains?.(next)) {
      hideCaret();
    }
    setTimeout(() => {
      if (!disposed && !findFocusedPromptEditor()) hideCaret();
    }, 0);
  };

  function bindListeners(enable) {
    if (typeof document === 'undefined') return;
    if (enable && !listenersBound) {
      listenersBound = true;
      document.addEventListener('selectionchange', onNav, { passive: true });
      document.addEventListener('input', onInput, { capture: true, passive: true });
      document.addEventListener('keyup', onNav, { capture: true, passive: true });
      document.addEventListener('mouseup', onNav, { capture: true, passive: true });
      document.addEventListener('focusin', onNav, { capture: true, passive: true });
      document.addEventListener('focusout', onFocusOut, { capture: true, passive: true });
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('blur', onWindowBlur, { passive: true });
      }
    } else if (!enable && listenersBound) {
      listenersBound = false;
      document.removeEventListener('selectionchange', onNav);
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('keyup', onNav, true);
      document.removeEventListener('mouseup', onNav, true);
      document.removeEventListener('focusin', onNav, true);
      document.removeEventListener('focusout', onFocusOut, true);
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('blur', onWindowBlur);
      }
    }
  }

  function update(state) {
    if (disposed || typeof document === 'undefined') return;
    const cfg = state?.config || {};
    motionTier = cfg.scenePreset === 'eco' ? 'off' : cfg.motionLevel || 'ultra';
    caretEnabled = motionTier !== 'off' && cfg.smoothCaret !== 'off';

    applyMotionVariables(motionTier);
    ctx.setManagedStyle(STYLE_ID, buildStylesheet(motionTier, caretEnabled));

    if (!unsubHibernation) {
      unsubHibernation = ctx.onHibernationChange((hibernated) => {
        if (hibernated) hideCaret();
        else if (caretEnabled && ctx.isWindowFocused()) syncCaret(false);
      });
    }
    if (!unsubFocus && typeof ctx.onFocusChange === 'function') {
      unsubFocus = ctx.onFocusChange((focused) => {
        if (!focused) hideCaret();
        else if (caretEnabled && !ctx.isHibernated()) syncCaret(false);
      });
    }

    if (caretEnabled) {
      bindListeners(true);
      syncCaret(false);
    } else {
      bindListeners(false);
      hideCaret();
    }

    ctx.markChannelHealth('smooth-caret', caretEnabled ? 'active' : 'off', {
      motionLevel: motionTier,
      targetFps: cfg.targetFps || '180',
    });
  }

  function dispose() {
    disposed = true;
    caretEnabled = false;
    bindListeners(false);
    hideCaret();
    if (unsubHibernation) {
      unsubHibernation();
      unsubHibernation = null;
    }
    if (unsubFocus) {
      unsubFocus();
      unsubFocus = null;
    }
    if (caretEl) {
      caretEl.remove();
      caretEl = null;
    }
    if (typeof document !== 'undefined') {
      const leftover = document.querySelectorAll(`[${HOST_ATTR}]`);
      for (let i = 0; i < leftover.length; i += 1) {
        leftover[i].removeAttribute(HOST_ATTR);
      }
    }
    ctx.removeManagedStyle(STYLE_ID);
    ctx.restoreRootVar('--orca-prism-motion-tier');
    ctx.restoreRootVar('--orca-prism-spring-snappy');
    ctx.restoreRootVar('--orca-prism-spring-default');
    ctx.restoreRootVar('--orca-prism-spring-gentle');
    ctx.restoreRootVar('--orca-prism-spring-bouncy');
    ctx.restoreRootVar('--orca-prism-dur-fast');
    ctx.restoreRootVar('--orca-prism-dur-base');
    ctx.restoreRootVar('--orca-prism-dur-slow');
    ctx.markChannelHealth('smooth-caret', 'disposed');
  }

  return { update, dispose };
}
