// Channel 3: Landing Horizon Ripple & Interactive ASCII Glyph Wave on Orca Launchpad, SplitPaneLanding,
// and Empty Conversation views (before first message bubble, plus 640ms liftoff burst fade-out).
// Mounts strictly on document.body (zero mutation of React #root DOM). Never hides on window blur.

export function createLandingRippleChannel(ctx) {
  'use strict';

  const HOST_ATTR = 'data-orca-prism-landing-ripple';
  const GLYPHS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const CELL_W = 11;
  const CELL_H = 18;
  const WAVE_DAMP = 0.968;
  const WAVE_C2 = 0.22;
  const LIFTOFF_FADE_MS = 640;

  let disposed = false;
  let landingEl = null;
  let landingKind = 'landing';
  let liftoffAnchorEl = null;
  let liftoffStartAt = 0;
  let liftoffFadeUntil = 0;
  let canvas = null;
  let c2d = null;
  let rafId = 0;
  let lastDrawAt = 0;
  let lastFrameAt = 0;
  let simTime = 0;
  let cols = 0;
  let rows = 0;
  let waveH = new Float32Array(0);
  let waveV = new Float32Array(0);
  let glyphIdx = new Uint8Array(0);
  let resizeObserver = null;
  let domObserver = null;
  let winResizeBound = false;
  let unsubHibernation = null;
  let unsubBusSend = null;
  let unsubBusActivity = null;
  let syncTimer = 0;
  let pointerBound = false;
  let cachedW = 0;
  let cachedH = 0;
  let cachedLeft = 0;
  let cachedTop = 0;
  let compLocalLeft = -1;
  let compLocalTop = -1;
  let compLocalW = 0;
  let compLocalH = 0;
  let lastPtrCol = -1;
  let lastPtrRow = -1;

  function nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  function hash01(a, b) {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function smooth01(t) {
    const c = t < 0 ? 0 : t > 1 ? 1 : t;
    return c * c * (3 - 2 * c);
  }

  function isChatRootEmpty(root) {
    if (!root || typeof root.querySelector !== 'function') return false;
    return !(
      root.querySelector('[data-native-chat-message-author]') ||
      root.querySelector('[data-native-chat-message-id]') ||
      root.querySelector('[data-native-chat-message-tone]') ||
      root.querySelector('.native-chat-markdown') ||
      root.querySelector('[data-native-chat-code-block]') ||
      root.querySelector('[data-native-chat-turn-activity]')
    );
  }

  function hasActiveChatOrTerminalInside(scope) {
    if (!scope || typeof scope.querySelectorAll !== 'function') return false;
    const chats = scope.querySelectorAll('[data-native-chat-root], .xterm-screen, .xterm, .monaco-editor');
    for (let i = 0; i < chats.length; i += 1) {
      if (ctx.isElementVisible(chats[i])) return true;
    }
    return false;
  }

  function isSettingsOrModalCovering() {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return false;
    const settingsEl = document.querySelector('.settings-view-shell, [data-shell-card-settings], [data-settings-page]');
    if (settingsEl && ctx.isElementVisible(settingsEl)) return true;
    const de = document.documentElement;
    if (de && (de.getAttribute('data-custom-wallpaper') === '1' || de.getAttribute('data-orca-custom-wallpaper') === '1')) {
      return true;
    }
    return false;
  }

  function findTargetSurface(now) {
    if (typeof document === 'undefined' || isSettingsOrModalCovering()) return null;

    // Preserve liftoff wave fade-out for 640ms right after first prompt send
    if (now < liftoffFadeUntil && liftoffAnchorEl && liftoffAnchorEl.isConnected && ctx.isElementVisible(liftoffAnchorEl)) {
      return { el: liftoffAnchorEl, kind: 'liftoff' };
    }

    // 1) Visible empty [data-native-chat-root] (before first message bubble exists)
    const chatRoots = ctx.queryAll('nativeChatRoot');
    let hasVisibleChat = false;
    for (let i = 0; i < chatRoots.length; i += 1) {
      const root = chatRoots[i];
      if (!root || !ctx.isElementVisible(root)) continue;
      hasVisibleChat = true;
      if (isChatRootEmpty(root)) {
        return { el: root, kind: 'empty-chat' };
      }
    }

    // 2) Onboarding / no-workspace Landing.tsx
    if (!hasVisibleChat) {
      const seen = new Set();
      const onboardingCandidates = [...ctx.queryAll('landingSurface')];
      if (typeof document.querySelectorAll === 'function') {
        const extra = document.querySelectorAll('[data-app-page-column] div.absolute.inset-0.bg-background');
        for (let i = 0; i < extra.length; i += 1) onboardingCandidates.push(extra[i]);
      }
      for (let i = 0; i < onboardingCandidates.length; i += 1) {
        const el = onboardingCandidates[i];
        if (!el || seen.has(el)) continue;
        seen.add(el);
        if (!ctx.isElementVisible(el) || hasActiveChatOrTerminalInside(el)) continue;
        if (el.querySelector('h1') || el.querySelector('img')) {
          return { el, kind: 'landing' };
        }
      }
    }

    // 3) Empty workspace SplitPaneLanding.tsx (.split-pane-landing inside PaneCard)
    if (typeof document.querySelectorAll === 'function') {
      const splitLandings = document.querySelectorAll('.split-pane-landing');
      for (let i = 0; i < splitLandings.length; i += 1) {
        const spl = splitLandings[i];
        if (!ctx.isElementVisible(spl)) continue;
        const card = (typeof spl.closest === 'function' && spl.closest('[data-pane-card], .pane-card')) || spl.parentElement;
        if (card && ctx.isElementVisible(card) && !hasActiveChatOrTerminalInside(card)) {
          return { el: card, kind: 'split-landing' };
        }
      }
    }

    return null;
  }

  function allocGrid(width, height) {
    const nextCols = Math.max(8, Math.min(180, Math.floor(width / CELL_W)));
    const nextRows = Math.max(6, Math.min(100, Math.floor(height / CELL_H)));
    if (nextCols === cols && nextRows === rows && waveH.length === nextCols * nextRows) return;
    cols = nextCols;
    rows = nextRows;
    const total = cols * rows;
    waveH = new Float32Array(total);
    waveV = new Float32Array(total);
    glyphIdx = new Uint8Array(total);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        glyphIdx[r * cols + c] = Math.floor(hash01(c * 13 + 7, r * 19 + 3) * GLYPHS.length);
      }
    }
  }

  function injectWave(col, row, amp, radius) {
    if (cols <= 2 || rows <= 2) return;
    const r0 = Math.max(1, row - radius);
    const r1 = Math.min(rows - 2, row + radius);
    const c0 = Math.max(1, col - radius);
    const c1 = Math.min(cols - 2, col + radius);
    const inv2r2 = 1 / Math.max(1, 2 * radius * radius * 0.45);
    for (let r = r0; r <= r1; r += 1) {
      const dy = r - row;
      for (let c = c0; c <= c1; c += 1) {
        const dx = c - col;
        waveV[r * cols + c] += amp * Math.exp(-(dx * dx + dy * dy) * inv2r2);
      }
    }
  }

  function injectSphericalRing(col, row, amp, ringRadius, thickness) {
    if (cols <= 2 || rows <= 2) return;
    const span = Math.ceil(ringRadius + thickness * 2.4);
    const r0 = Math.max(1, row - span);
    const r1 = Math.min(rows - 2, row + span);
    const c0 = Math.max(1, col - span);
    const c1 = Math.min(cols - 2, col + span);
    const invW = 1 / Math.max(0.8, thickness);
    for (let r = r0; r <= r1; r += 1) {
      const dy = (r - row) * (CELL_H / CELL_W) * 0.78;
      for (let c = c0; c <= c1; c += 1) {
        const dx = c - col;
        const dist = Math.hypot(dx, dy);
        const u = (dist - ringRadius) * invW;
        if (Math.abs(u) > 2.4) continue;
        const profile = (1 - u * u * 0.65) * Math.exp(-u * u * 0.72);
        waveV[r * cols + c] += amp * profile;
      }
    }
  }

  function triggerLiftoffBurst(composerRect) {
    if (disposed || ctx.isHibernated()) return;
    const now = nowMs();
    if (!landingEl) {
      const found = findTargetSurface(now);
      if (found) attachToLanding(found.el, found.kind);
    }
    if (!landingEl || cols <= 2 || rows <= 2) return;
    liftoffAnchorEl = landingEl;
    liftoffStartAt = now;
    liftoffFadeUntil = now + LIFTOFF_FADE_MS;

    let lx = cachedW * 0.5;
    let ly = compLocalTop > 0 ? compLocalTop + compLocalH * 0.5 : cachedH * 0.72;
    if (composerRect && composerRect.width > 0) {
      lx = composerRect.left + composerRect.width * 0.5 - cachedLeft;
      ly = composerRect.top + composerRect.height * 0.5 - cachedTop;
    }
    const cx = Math.max(2, Math.min(cols - 3, Math.round(lx / CELL_W)));
    const cy = Math.max(2, Math.min(rows - 3, Math.round(ly / CELL_H)));
    injectSphericalRing(cx, cy, 1.35, 2.2, 1.6);
    injectSphericalRing(cx, cy, 1.05, 5.4, 2.0);
    injectSphericalRing(cx, cy, 0.78, 9.0, 2.4);
    kick();
  }

  function stepWaveField() {
    if (cols < 3 || rows < 3) return;
    for (let r = 1; r < rows - 1; r += 1) {
      const rowOff = r * cols;
      for (let c = 1; c < cols - 1; c += 1) {
        const i = rowOff + c;
        const lap = waveH[i - 1] + waveH[i + 1] + waveH[i - cols] + waveH[i + cols] - 4 * waveH[i];
        waveV[i] = (waveV[i] + lap * WAVE_C2) * WAVE_DAMP;
      }
    }
    for (let r = 1; r < rows - 1; r += 1) {
      const rowOff = r * cols;
      for (let c = 1; c < cols - 1; c += 1) {
        const i = rowOff + c;
        const next = waveH[i] + waveV[i];
        waveH[i] = next > 1.55 ? 1.55 : next < -1.55 ? -1.55 : next;
      }
    }
  }

  function isInteractiveTarget(tgt) {
    let cur = tgt && tgt.nodeType === 3 ? tgt.parentNode : tgt;
    while (cur && cur.nodeType === 1) {
      const tag = cur.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (cur.getAttribute) {
        const role = cur.getAttribute('role') || '';
        if (/^(?:button|tab|menuitem|textbox|listbox|switch|dialog)$/.test(role)) return true;
        if (cur.getAttribute('contenteditable') === 'true' || cur.hasAttribute('data-orca-prism-widget')) return true;
      }
      const cls = String(cur.className || '');
      if (cls.includes('native-chat-composer-card')) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  function onPointerMove(ev) {
    if (disposed || !landingEl || ctx.isHibernated() || cachedW <= 0 || cachedH <= 0) return;
    const lx = ev.clientX - cachedLeft;
    const ly = ev.clientY - cachedTop;
    if (lx < 0 || ly < 0 || lx > cachedW || ly > cachedH) return;
    const col = Math.floor(lx / CELL_W);
    const row = Math.floor(ly / CELL_H);
    if (col === lastPtrCol && row === lastPtrRow) return;
    lastPtrCol = col;
    lastPtrRow = row;
    injectWave(col, row, 0.52, 3);
  }

  function onPointerDown(ev) {
    if (disposed || !landingEl || ctx.isHibernated() || cachedW <= 0 || cachedH <= 0) return;
    const lx = ev.clientX - cachedLeft;
    const ly = ev.clientY - cachedTop;
    if (lx < 0 || ly < 0 || lx > cachedW || ly > cachedH) return;
    if (isInteractiveTarget(ev.target)) return;
    const col = Math.floor(lx / CELL_W);
    const row = Math.floor(ly / CELL_H);
    injectSphericalRing(col, row, 1.18, 2.0, 1.7);
    injectWave(col, row, 0.72, 3);
    if (ctx.bus && typeof ctx.bus.emit === 'function') {
      ctx.bus.emit('ripple', { clientX: ev.clientX, clientY: ev.clientY });
    }
  }

  function setPointerListeners(enable) {
    if (typeof window === 'undefined') return;
    if (enable && !pointerBound) {
      pointerBound = true;
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerDown, { passive: true });
    } else if (!enable && pointerBound) {
      pointerBound = false;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
    }
  }

  function pauseAndShrink(reason) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    setPointerListeners(false);
    if (canvas) {
      canvas.style.display = 'none';
      if (canvas.width || canvas.height) {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
    ctx.markChannelHealth('landing-ripple', reason || 'paused');
  }

  function detachCanvas() {
    pauseAndShrink('detached');
    if (resizeObserver && landingEl) {
      try { resizeObserver.unobserve(landingEl); } catch {}
    }
    if (canvas) {
      canvas.remove();
      canvas = null;
      c2d = null;
    }
    landingEl = null;
    liftoffAnchorEl = null;
  }

  function syncBounds() {
    if (!landingEl || landingEl.isConnected === false) return false;
    const rect = landingEl.getBoundingClientRect();
    if (!rect || rect.width < 120 || rect.height < 120) return false;
    cachedLeft = rect.left;
    cachedTop = rect.top;
    cachedW = Math.round(rect.width);
    cachedH = Math.round(rect.height);

    compLocalLeft = -1;
    compLocalTop = -1;
    compLocalW = 0;
    compLocalH = 0;
    const comp = ctx.queryFirst('nativeChatComposerCard', landingEl);
    if (comp && ctx.isElementVisible(comp) && typeof comp.getBoundingClientRect === 'function') {
      const cr = comp.getBoundingClientRect();
      if (cr && cr.width > 40 && cr.height > 24) {
        compLocalLeft = cr.left - cachedLeft;
        compLocalTop = cr.top - cachedTop;
        compLocalW = cr.width;
        compLocalH = cr.height;
      }
    }

    if (canvas) {
      canvas.style.left = `${Math.round(cachedLeft)}px`;
      canvas.style.top = `${Math.round(cachedTop)}px`;
      canvas.style.width = `${cachedW}px`;
      canvas.style.height = `${cachedH}px`;
    }
    allocGrid(cachedW, cachedH);
    return true;
  }

  function attachToLanding(el, kind) {
    if (typeof document === 'undefined' || !document.body) return false;
    landingKind = kind || 'landing';
    if (landingEl === el && canvas && canvas.isConnected) {
      syncBounds();
      return Boolean(c2d);
    }
    if (resizeObserver && landingEl) {
      try { resizeObserver.unobserve(landingEl); } catch {}
    }
    landingEl = el;
    if (!canvas || !canvas.isConnected) {
      canvas = document.createElement('canvas');
      canvas.setAttribute(HOST_ATTR, '1');
      canvas.setAttribute('data-orca-prism-owned', '1');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText =
        'position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2;display:none;';
      document.body.appendChild(canvas);
      c2d = canvas.getContext('2d');
    }
    if (typeof ResizeObserver === 'function') {
      if (!resizeObserver) {
        resizeObserver = new ResizeObserver(() => { if (!disposed) syncBounds(); });
      }
      try { resizeObserver.observe(el); } catch {}
    }
    syncBounds();
    return Boolean(c2d);
  }

  function drawFrame(ts) {
    rafId = 0;
    if (disposed) return;
    const now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();

    const cfg = ctx.getState()?.config || {};
    const rippleOn = cfg.homeRipple !== false;
    const glowOn = cfg.homeGlow !== false;
    const motion = cfg.motionLevel || 'ultra';

    if (ctx.isHibernated() || motion === 'off' || (!rippleOn && !glowOn)) {
      pauseAndShrink('hibernated');
      return;
    }

    const found = findTargetSurface(now);
    if (!found) {
      if (landingEl) detachCanvas();
      else pauseAndShrink('auto-paused-occluded');
      return;
    }
    if (!attachToLanding(found.el, found.kind)) return;
    if (cachedW <= 0 && !syncBounds()) return;

    const minGap = Math.max(16, ctx.getMinFrameMs());
    if (lastDrawAt > 0 && now - lastDrawAt < minGap) {
      rafId = requestAnimationFrame(drawFrame);
      return;
    }

    const dtSec = lastFrameAt > 0 ? Math.min(0.08, Math.max(0.004, (now - lastFrameAt) / 1000)) : 0.016;
    lastFrameAt = now;
    lastDrawAt = now;
    simTime += dtSec;

    const isLiftoffFade = now < liftoffFadeUntil && liftoffStartAt > 0;
    const fadeEnv = isLiftoffFade
      ? 1 - smooth01(((now - liftoffStartAt) / LIFTOFF_FADE_MS - 0.14) / 0.86)
      : 1;

    setPointerListeners(rippleOn && !isLiftoffFade);

    const isDark = ctx.isDarkTheme();
    const dpr = Math.min(1.5, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);
    const pw = Math.max(16, Math.round(cachedW * dpr));
    const ph = Math.max(16, Math.round(cachedH * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    canvas.style.mixBlendMode = isDark ? 'screen' : 'normal';
    canvas.style.display = 'block';

    const acc = ctx.getAccent();
    const explicitAccent = cfg.accentTone && cfg.accentTone !== 'follow';
    const cyanRgb = explicitAccent ? ctx.hexToRgb255(acc.rim[0] || acc.primary) : (isDark ? [66, 142, 248] : [37, 99, 235]);
    const violetRgb = explicitAccent ? ctx.hexToRgb255(acc.rim[1] || acc.ring) : (isDark ? [139, 106, 228] : [124, 58, 237]);
    const waveRgb = explicitAccent ? cyanRgb : (isDark ? [186, 218, 255] : [37, 99, 235]);
    const baseInk = isDark ? [142, 154, 174] : [71, 85, 105];
    const amb = Math.max(0.25, Math.min(1, (Number(cfg.ambientGlow) || 100) / 100)) * fadeEnv;

    c2d.save();
    c2d.scale(dpr, dpr);
    c2d.clearRect(0, 0, cachedW, cachedH);

    // 1) Soft blue-cyan + subtle violet horizon glow concentrated beneath composer & decaying upward
    if (glowOn && amb > 0.01) {
      const breathe = 0.90 + 0.10 * Math.sin(simTime * 0.74);
      const hasComp = compLocalW > 40 && compLocalTop > 0;
      const gx = hasComp ? compLocalLeft + compLocalW * 0.5 : cachedW * 0.5;
      const gy = hasComp ? Math.min(cachedH * 1.02, compLocalTop + compLocalH + 22) : cachedH * 1.03;
      const rx = hasComp ? Math.max(compLocalW * 0.68, cachedW * 0.42) : Math.max(cachedW * 0.52, 320);
      const ry = Math.min(cachedH * 0.34, rx * 0.48);
      const peakA = Math.min(0.24, (isDark ? 0.21 : 0.11) * amb * breathe);

      c2d.save();
      c2d.translate(gx, gy);
      c2d.scale(1, ry / Math.max(1, rx));
      const grad = c2d.createRadialGradient(0, 0, rx * 0.03, 0, 0, rx);
      grad.addColorStop(0, `rgba(${cyanRgb[0]},${cyanRgb[1]},${cyanRgb[2]},${peakA.toFixed(3)})`);
      grad.addColorStop(0.46, `rgba(${violetRgb[0]},${violetRgb[1]},${violetRgb[2]},${(peakA * 0.48).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      c2d.fillStyle = grad;
      c2d.fillRect(-rx, -rx, rx * 2, rx * 2);
      c2d.restore();
    }

    // 2) Alphanumeric ASCII wave grid (upper background stays dark #0a0b0e; composer interior masked clean)
    if (rippleOn && cols > 2 && rows > 2 && amb > 0.01) {
      stepWaveField();
      c2d.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      c2d.textAlign = 'center';
      c2d.textBaseline = 'middle';
      const hasComp = compLocalW > 40 && compLocalTop > 0;
      const centerX = cachedW * 0.5;
      const centerY = cachedH * 0.46;
      const calmRx = Math.min(cachedW * 0.34, 240);
      const calmRy = Math.min(cachedH * 0.32, 200);
      const tickShift = Math.floor(simTime * 1.8);

      for (let r = 0; r < rows; r += 1) {
        const y = r * CELL_H + CELL_H * 0.5;
        const vNorm = y / Math.max(1, cachedH);
        // Natural upward decay so upper Smoked Obsidian workspace stays dark
        const horizonWeight = 0.22 + 0.78 * smooth01((vNorm - 0.16) / 0.72);
        const rowOff = r * cols;

        for (let c = 0; c < cols; c += 1) {
          const x = c * CELL_W + CELL_W * 0.5;
          let uiMask = 1;
          if (hasComp) {
            const dx = x < compLocalLeft ? compLocalLeft - x : x > compLocalLeft + compLocalW ? x - (compLocalLeft + compLocalW) : 0;
            const dy = y < compLocalTop ? compLocalTop - y : y > compLocalTop + compLocalH ? y - (compLocalTop + compLocalH) : 0;
            const dComp = Math.hypot(dx, dy);
            if (dComp < 8) continue;
            if (dComp < 34) uiMask = smooth01((dComp - 8) / 26);
          } else if (landingKind === 'landing' || landingKind === 'split-landing') {
            const nx = (x - centerX) / Math.max(1, calmRx);
            const ny = (y - centerY) / Math.max(1, calmRy);
            const cd = Math.sqrt(nx * nx + ny * ny);
            if (cd < 1) uiMask = 0.14 + 0.86 * cd * cd;
          }

          const hVal = waveH[rowOff + c];
          const energy = Math.min(1, Math.abs(hVal) * 2.5);
          const idleBreath = 0.5 + 0.5 * Math.sin(simTime * 0.68 + c * 0.14 + r * 0.19);
          const baseAlpha = (isDark ? 0.048 : 0.056) * (0.62 + 0.38 * idleBreath) * horizonWeight * fadeEnv;
          const alpha = Math.min(0.28, (baseAlpha + energy * 0.22 * amb) * uiMask);
          if (alpha < 0.015) continue;

          const mixT = Math.min(1, energy * 1.18);
          const cr = Math.round(baseInk[0] + (waveRgb[0] - baseInk[0]) * mixT);
          const cg = Math.round(baseInk[1] + (waveRgb[1] - baseInk[1]) * mixT);
          const cb = Math.round(baseInk[2] + (waveRgb[2] - baseInk[2]) * mixT);
          const gIdx = (glyphIdx[rowOff + c] + (energy > 0.16 ? tickShift : 0)) % GLYPHS.length;
          c2d.fillStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`;
          c2d.fillText(GLYPHS[gIdx], x, y);
        }
      }
    }

    c2d.restore();
    ctx.markChannelHealth('landing-ripple', 'active', {
      target: landingKind,
      homeRipple: rippleOn,
      homeGlow: glowOn,
      grid: `${cols}x${rows}`,
    });

    if (motion !== 'subtle' && !ctx.isHibernated()) {
      rafId = requestAnimationFrame(drawFrame);
    }
  }

  function kick() {
    if (disposed) return;
    if (ctx.isHibernated()) {
      pauseAndShrink('hibernated');
      return;
    }
    if (!rafId && typeof requestAnimationFrame === 'function') {
      lastDrawAt = 0;
      rafId = requestAnimationFrame(drawFrame);
    }
  }

  function onWindowResize() {
    if (disposed || ctx.isHibernated()) return;
    syncBounds();
    scheduleSync();
  }

  function scheduleSync() {
    if (disposed || syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = 0;
      if (!disposed) kick();
    }, 140);
  }

  function ensureObservers() {
    if (!unsubHibernation) {
      unsubHibernation = ctx.onHibernationChange((hibernated) => {
        if (hibernated) pauseAndShrink('hibernated');
        else kick();
      });
    }
    if (!unsubBusSend && ctx.bus && typeof ctx.bus.on === 'function') {
      unsubBusSend = ctx.bus.on('send', (payload) => {
        if (!disposed && (payload?.isFirstMessage || landingEl)) {
          triggerLiftoffBurst(payload?.composerRect || null);
        }
      });
    }
    if (!unsubBusActivity && ctx.bus && typeof ctx.bus.on === 'function') {
      unsubBusActivity = ctx.bus.on('activity-change', () => {
        if (!disposed && !ctx.isHibernated()) kick();
      });
    }
    if (!winResizeBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      winResizeBound = true;
      window.addEventListener('resize', onWindowResize, { passive: true });
    }
    if (!domObserver && typeof MutationObserver === 'function' && document.body) {
      domObserver = new MutationObserver(() => {
        if (!disposed && !ctx.isHibernated()) scheduleSync();
      });
      domObserver.observe(document.body, { childList: true, subtree: true });
    }
  }

  function update() {
    if (disposed || typeof document === 'undefined') return;
    ensureObservers();
    kick();
  }

  function dispose() {
    disposed = true;
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
    detachCanvas();
    if (winResizeBound && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      winResizeBound = false;
      window.removeEventListener('resize', onWindowResize);
    }
    if (unsubHibernation) { unsubHibernation(); unsubHibernation = null; }
    if (unsubBusSend) { unsubBusSend(); unsubBusSend = null; }
    if (unsubBusActivity) { unsubBusActivity(); unsubBusActivity = null; }
    if (resizeObserver) { try { resizeObserver.disconnect(); } catch {} resizeObserver = null; }
    if (domObserver) { try { domObserver.disconnect(); } catch {} domObserver = null; }
    waveH = new Float32Array(0);
    waveV = new Float32Array(0);
    glyphIdx = new Uint8Array(0);
    ctx.markChannelHealth('landing-ripple', 'disposed');
  }

  return { update, dispose };
}
