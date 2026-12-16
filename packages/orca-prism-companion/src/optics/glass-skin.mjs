// Channel 1: Glass Skin — Smoked Obsidian specular hairlines, 3-tier cornerStyle,
// 3-tier user message bubbleStyle, continuous rotating rainbow conic stop ring, liftoff user bubble spring entrance,
// stickyCodeHeader, zero-VDOM-mutation >=48-line foldLongCode, convOverlay translucency, and strictInputFocus lock.
// Zero forbidden pseudo-selectors, zero #root node insertion, clean <16ms dispose().

export function createGlassSkinChannel(ctx) {
  'use strict';

  const STYLE_ID = 'orca-prism-glass-skin-style';
  const FOLD_THRESHOLD = 48;
  const LIFTOFF_BUBBLE_ATTR = 'data-orca-prism-liftoff-bubble';
  const CORNER_MAP = {
    sharp: { radius: '6px', shell: '6px' },
    standard: { radius: '12px', shell: '10px' },
    soft: { radius: '18px', shell: '14px' },
  };

  let disposed = false, observer = null, scanTimer = 0, focusOutTimer = 0;
  let currentFoldEnabled = false, liftoffMotionEnabled = false, liftoffWindowUntil = 0;
  let foldClickBound = false, strictFocusEnabled = false, strictFocusBound = false, unsubBusSend = null;
  const enhancedBlocks = new Set(), liftoffTimers = new Set();
  const seenUserRows = typeof WeakSet === 'function' ? new WeakSet() : null;

  function countLines(text) {
    if (!text) return 0;
    let lines = 1;
    for (let i = 0; i < text.length; i += 1) {
      if (text.charCodeAt(i) === 10) lines += 1;
    }
    if (text.charCodeAt(text.length - 1) === 10) lines -= 1;
    return lines;
  }

  function formatFoldLabel(folded, lineCount) {
    return folded ? `\u25BE Expand ${lineCount} lines` : `\u25B4 Collapse (${lineCount} lines)`;
  }

  function removeFoldFromBlock(block) {
    if (!block) return;
    try {
      block.removeAttribute('data-orca-prism-foldable');
      block.removeAttribute('data-orca-prism-folded');
      block.removeAttribute('data-orca-prism-lines');
      block.removeAttribute('data-orca-prism-fold-label');
    } catch {}
    enhancedBlocks.delete(block);
  }

  function clearAllCodeFolds() {
    for (const block of [...enhancedBlocks]) removeFoldFromBlock(block);
    enhancedBlocks.clear();
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      const leftover = document.querySelectorAll('[data-orca-prism-foldable]');
      for (let i = 0; i < leftover.length; i += 1) {
        leftover[i].removeAttribute('data-orca-prism-foldable');
        leftover[i].removeAttribute('data-orca-prism-folded');
        leftover[i].removeAttribute('data-orca-prism-lines');
        leftover[i].removeAttribute('data-orca-prism-fold-label');
      }
    }
  }

  function clearLiftoffBubbles() {
    for (const tid of liftoffTimers) clearTimeout(tid);
    liftoffTimers.clear();
    if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
      const rows = document.querySelectorAll(`[${LIFTOFF_BUBBLE_ATTR}]`);
      for (let i = 0; i < rows.length; i += 1) rows[i].removeAttribute(LIFTOFF_BUBBLE_ATTR);
    }
  }

  function snapshotExistingUserRows() {
    if (!seenUserRows) return;
    const rows = ctx.queryAll('nativeChatUserRow');
    for (let i = 0; i < rows.length; i += 1) {
      if (rows[i]) seenUserRows.add(rows[i]);
    }
  }

  function checkLiftoffUserBubbles() {
    if (!liftoffMotionEnabled || Date.now() > liftoffWindowUntil) return;
    const rows = ctx.queryAll('nativeChatUserRow');
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row || (seenUserRows && seenUserRows.has(row))) continue;
      if (seenUserRows) seenUserRows.add(row);
      row.setAttribute(LIFTOFF_BUBBLE_ATTR, '1');
      const tid = setTimeout(() => {
        liftoffTimers.delete(tid);
        if (row.isConnected !== false) row.removeAttribute(LIFTOFF_BUBBLE_ATTR);
      }, 440);
      liftoffTimers.add(tid);
    }
  }

  function enhanceCodeBlock(block) {
    if (!block || block.isConnected === false) return;
    const pre =
      block.querySelector('[data-native-chat-code-content]') ||
      (block.tagName === 'PRE' ? block : block.querySelector('pre'));
    if (!pre) return;

    const lineCount = countLines(pre.textContent || '');
    if (lineCount < FOLD_THRESHOLD) {
      if (block.hasAttribute('data-orca-prism-foldable')) removeFoldFromBlock(block);
      return;
    }

    const isFolded = block.getAttribute('data-orca-prism-folded') !== '0';
    const foldedVal = isFolded ? '1' : '0';
    const linesVal = String(lineCount);
    const labelVal = formatFoldLabel(isFolded, lineCount);

    if (block.getAttribute('data-orca-prism-foldable') !== '1') block.setAttribute('data-orca-prism-foldable', '1');
    if (block.getAttribute('data-orca-prism-folded') !== foldedVal) block.setAttribute('data-orca-prism-folded', foldedVal);
    if (block.getAttribute('data-orca-prism-lines') !== linesVal) block.setAttribute('data-orca-prism-lines', linesVal);
    if (block.getAttribute('data-orca-prism-fold-label') !== labelVal) block.setAttribute('data-orca-prism-fold-label', labelVal);
    enhancedBlocks.add(block);
  }

  function onDelegatedCodeFoldClick(ev) {
    if (disposed || !currentFoldEnabled || !ev) return;
    const tgt = ev.target;
    if (!tgt || typeof tgt.closest !== 'function') return;
    const block = tgt.closest('[data-native-chat-code-block][data-orca-prism-foldable="1"]');
    if (!block || typeof block.getBoundingClientRect !== 'function') return;
    const r = block.getBoundingClientRect();
    if (r && ev.clientY >= r.bottom - 30 && ev.clientY <= r.bottom + 2) {
      if (typeof ev.preventDefault === 'function') ev.preventDefault();
      if (typeof ev.stopPropagation === 'function') ev.stopPropagation();
      const nextFolded = block.getAttribute('data-orca-prism-folded') !== '1';
      const lines = Number(block.getAttribute('data-orca-prism-lines')) || FOLD_THRESHOLD;
      block.setAttribute('data-orca-prism-folded', nextFolded ? '1' : '0');
      block.setAttribute('data-orca-prism-fold-label', formatFoldLabel(nextFolded, lines));
    }
  }

  function bindFoldClickListener(enable) {
    if (typeof document === 'undefined') return;
    if (enable && !foldClickBound) {
      foldClickBound = true;
      document.addEventListener('click', onDelegatedCodeFoldClick, true);
    } else if (!enable && foldClickBound) {
      foldClickBound = false;
      document.removeEventListener('click', onDelegatedCodeFoldClick, true);
    }
  }

  function isPromptEditorFocused() {
    if (typeof document === 'undefined') return false;
    const ae = document.activeElement;
    if (!ae || ae === document.body || ae === document.documentElement) return false;
    if (ctx.matchesContract(ae, 'nativeChatPromptEditor')) return true;
    if (typeof ae.closest === 'function') {
      return Boolean(ae.closest('[data-native-chat-prompt-editor], [data-composer-field] [contenteditable="true"], [data-composer-field] textarea'));
    }
    return false;
  }

  function syncInputFocusAttr() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    if (!disposed && strictFocusEnabled && isPromptEditorFocused()) {
      document.documentElement.setAttribute('data-orca-prism-input-focused', '1');
    } else {
      document.documentElement.removeAttribute('data-orca-prism-input-focused');
    }
  }

  function onInputFocusIn() {
    if (focusOutTimer) { clearTimeout(focusOutTimer); focusOutTimer = 0; }
    syncInputFocusAttr();
  }

  function onInputFocusOut() {
    clearTimeout(focusOutTimer);
    focusOutTimer = setTimeout(() => { focusOutTimer = 0; syncInputFocusAttr(); }, 0);
  }

  function bindStrictFocusListeners(enable) {
    if (typeof document === 'undefined') return;
    if (enable && !strictFocusBound) {
      strictFocusBound = true;
      document.addEventListener('focusin', onInputFocusIn, { capture: true, passive: true });
      document.addEventListener('focusout', onInputFocusOut, { capture: true, passive: true });
      syncInputFocusAttr();
    } else if (!enable) {
      if (focusOutTimer) { clearTimeout(focusOutTimer); focusOutTimer = 0; }
      if (strictFocusBound) {
        strictFocusBound = false;
        document.removeEventListener('focusin', onInputFocusIn, true);
        document.removeEventListener('focusout', onInputFocusOut, true);
      }
      if (document.documentElement) document.documentElement.removeAttribute('data-orca-prism-input-focused');
    }
  }

  function scanDomMutations() {
    scanTimer = 0;
    if (disposed || typeof document === 'undefined') return;
    if (liftoffMotionEnabled && Date.now() <= liftoffWindowUntil) {
      checkLiftoffUserBubbles();
    }
    if (!currentFoldEnabled) return;
    for (const block of [...enhancedBlocks]) {
      if (!block || block.isConnected === false) enhancedBlocks.delete(block);
    }
    const blocks = ctx.queryAll('nativeChatCodeBlock');
    for (let i = 0; i < blocks.length; i += 1) enhanceCodeBlock(blocks[i]);
  }

  function scheduleScan() {
    if (disposed || (!currentFoldEnabled && Date.now() > liftoffWindowUntil) || scanTimer) return;
    const delay = Date.now() <= liftoffWindowUntil ? 24 : 160;
    scanTimer = setTimeout(scanDomMutations, delay);
  }

  function ensureObserver() {
    if (observer || disposed || typeof MutationObserver !== 'function' || !document.body) return;
    observer = new MutationObserver((records) => {
      if (disposed || ctx.isHibernated()) return;
      if (!currentFoldEnabled && Date.now() > liftoffWindowUntil) return;
      for (let i = 0; i < records.length; i += 1) {
        const rec = records[i];
        if (rec.addedNodes && rec.addedNodes.length > 0) {
          scheduleScan();
          return;
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function disconnectObserver() {
    if (scanTimer) { clearTimeout(scanTimer); scanTimer = 0; }
    if (observer) { try { observer.disconnect(); } catch {} observer = null; }
  }

  function buildBubbleCss(bubbleStyle, isDark, cfg) {
    const sel =
      '[data-native-chat-message-author="user"] > .bg-chat-user-surface, ' +
      '[data-native-chat-message-author="user"] .border-chat-user-border';
    const isWarm = cfg.palette === 'warm';
    const isWarmLight = isWarm || cfg.lightPreset === 'alabaster';

    if (bubbleStyle === 'aura') {
      if (isDark) {
        return (
          `${sel} {\n` +
          '  border-radius: var(--orca-prism-bubble-radius);\n' +
          '  background-color: transparent !important;\n' +
          '  border: 1px solid rgba(255,255,255,0.055) !important;\n' +
          '  background-image: radial-gradient(88% 140% at 10% 6%, rgba(114,166,246,0.067) 0%, transparent 64%), radial-gradient(86% 136% at 92% 96%, rgba(224,160,108,0.051) 0%, transparent 66%), linear-gradient(180deg, rgba(18,20,27,0.90) 0%, rgba(14,15,20,0.78) 100%) !important;\n' +
          '  box-shadow: inset 0 1px 0 rgba(255,255,255,0.045) !important;\n' +
          '}\n'
        );
      }
      return (
        `${sel} {\n` +
        '  border-radius: var(--orca-prism-bubble-radius);\n' +
        '  background-color: transparent !important;\n' +
        '  border: 1px solid rgba(15,23,42,0.08) !important;\n' +
        '  background-image: radial-gradient(88% 140% at 10% 6%, rgba(59,130,246,0.085) 0%, transparent 64%), radial-gradient(86% 136% at 92% 96%, rgba(217,140,72,0.067) 0%, transparent 66%), linear-gradient(180deg, rgba(255,255,255,0.88) 0%, rgba(246,250,255,0.68) 100%) !important;\n' +
        '  box-shadow: inset 0 1px 0 #ffffff, 0 2px 8px -4px rgba(15,23,42,0.06) !important;\n' +
        '}\n'
      );
    }

    if (bubbleStyle === 'prism') {
      const selBefore =
        '[data-native-chat-message-author="user"] > .bg-chat-user-surface::before, ' +
        '[data-native-chat-message-author="user"] .border-chat-user-border::before';
      const selHoverBefore =
        '[data-native-chat-message-author="user"] > .bg-chat-user-surface:hover::before, ' +
        '[data-native-chat-message-author="user"] .border-chat-user-border:hover::before';
      const restBg = isDark
        ? isWarm
          ? 'linear-gradient(180deg, #1a1816 0%, #171614 58%, #161513 100%), linear-gradient(180deg, rgba(248,236,218,0.114) 0%, rgba(242,228,208,0.043) 22%, rgba(242,228,208,0.02) 58%, rgba(242,228,208,0.012) 100%)'
          : 'linear-gradient(180deg, #121318 0%, #0f1015 56%, #0e0f13 100%), linear-gradient(180deg, rgba(220,232,250,0.114) 0%, rgba(210,224,248,0.043) 22%, rgba(210,224,248,0.02) 58%, rgba(210,224,248,0.012) 100%)'
        : isWarmLight
          ? 'linear-gradient(180deg, #fffdf9 0%, #fbf8f1 60%, #f8f5ec 100%), linear-gradient(180deg, rgba(68,52,32,0.13) 0%, rgba(42,32,20,0.059) 28%, rgba(42,32,20,0.031) 72%, rgba(42,32,20,0.024) 100%)'
          : 'linear-gradient(180deg, #ffffff 0%, #fafbfd 60%, #f7f9fd 100%), linear-gradient(180deg, rgba(30,58,138,0.12) 0%, rgba(15,23,42,0.055) 28%, rgba(15,23,42,0.03) 72%, rgba(15,23,42,0.024) 100%)';
      const restShadow = isDark
        ? 'inset 0 1px 0 rgba(255,255,255,0.045), 0 6px 18px -12px rgba(0,0,0,0.72)'
        : 'inset 0 1px 0 #ffffff, 0 4px 14px -10px rgba(30,58,138,0.08)';
      const hoverRim = isDark
        ? 'linear-gradient(142deg, rgba(196,222,255,0.42) 0%, rgba(142,188,246,0.18) 12%, rgba(220,230,248,0.075) 36%, rgba(220,230,248,0.03) 70%, rgba(232,184,134,0.14) 90%, rgba(244,202,152,0.26) 100%)'
        : 'linear-gradient(142deg, rgba(37,99,235,0.34) 0%, rgba(99,102,241,0.15) 14%, rgba(15,23,42,0.06) 42%, rgba(217,119,6,0.15) 90%, rgba(224,130,52,0.26) 100%)';
      return (
        `${sel} {\n` +
        '  position: relative;\n' +
        '  isolation: isolate;\n' +
        '  border-radius: var(--orca-prism-bubble-radius);\n' +
        '  background-color: transparent !important;\n' +
        '  border: 1px solid transparent !important;\n' +
        `  background-image: ${restBg} !important;\n` +
        '  background-origin: padding-box, border-box !important;\n' +
        '  background-clip: padding-box, border-box !important;\n' +
        `  box-shadow: ${restShadow} !important;\n` +
        '}\n' +
        `${selBefore} {\n` +
        '  content: "";\n' +
        '  position: absolute;\n' +
        '  inset: -1px;\n' +
        '  padding: 1px;\n' +
        '  border-radius: inherit;\n' +
        '  pointer-events: none;\n' +
        '  opacity: 0;\n' +
        '  transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1);\n' +
        `  background: ${hoverRim};\n` +
        '  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);\n' +
        '  -webkit-mask-composite: xor;\n' +
        '  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);\n' +
        '}\n' +
        `${selHoverBefore} {\n` +
        '  opacity: 1;\n' +
        '}\n'
      );
    }

    if (isDark) {
      return (
        `${sel} {\n` +
        '  border-radius: var(--orca-prism-bubble-radius);\n' +
        `  background-color: ${isWarm ? '#1f1d1a' : '#131418'} !important;\n` +
        '  background-image: linear-gradient(rgba(255,255,255,0.024), transparent 55%) !important;\n' +
        `  border: 1px solid ${isWarm ? 'rgba(245,235,218,0.105)' : 'rgba(255,255,255,0.055)'} !important;\n` +
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 6px 20px -10px rgba(0,0,0,0.44) !important;\n' +
        '}\n'
      );
    }
    return (
      `${sel} {\n` +
      '  border-radius: var(--orca-prism-bubble-radius);\n' +
      `  background-color: ${isWarmLight ? '#efece2' : '#eef3fb'} !important;\n` +
      '  background-image: linear-gradient(180deg, rgba(255,255,255,0.45), rgba(15,23,42,0.025)) !important;\n' +
      '  border: 1px solid rgba(15,23,42,0.095) !important;\n' +
      '  box-shadow: inset 0 1px 0 #ffffff, 0 2px 6px -2px rgba(15,23,42,0.07) !important;\n' +
      '}\n'
    );
  }

  function buildStylesheet(cfg, isDark) {
    const reduced = ctx.isReducedEffects() || cfg.scenePreset === 'eco';
    const rawOverlay = Number(cfg.convOverlay);
    const convOverlay = Number.isFinite(rawOverlay) ? Math.max(0, Math.min(100, rawOverlay)) : 78;
    const hasWallpaper = Boolean(cfg.wallpaperPreset && cfg.wallpaperPreset !== 'none');
    const hasAurora = !reduced && cfg.motionLevel !== 'off' && (Number(cfg.ambientGlow) || 0) > 0;
    const wantCanvasPassThrough = hasWallpaper || hasAurora;
    const surfacePct = Math.round(44 + (convOverlay / 100) * 50);

    const hairline = isDark ? 'rgba(255, 255, 255, 0.085)' : 'rgba(15, 23, 42, 0.09)';
    const specular = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(255, 255, 255, 0.65)';
    const specularStrong = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.85)';

    let css =
      ':root {\n' +
      `  --orca-prism-hairline: ${hairline};\n` +
      `  --orca-prism-specular: ${specular};\n` +
      `  --orca-prism-specular-strong: ${specularStrong};\n` +
      '  --orca-prism-bubble-radius: var(--orca-prism-radius, var(--radius));\n' +
      `  --orca-prism-conv-pct: ${surfacePct}%;\n` +
      '}\n\n';

    const hasStopOrbit = !reduced && cfg.motionLevel !== 'off';
    const hasLiftoffSpring = hasStopOrbit && cfg.motionLevel !== 'subtle';
    if (hasStopOrbit) {
      css += '@keyframes orca-prism-orbit-spin {\n  to { transform: rotate(360deg); }\n}\n';
    }
    if (hasLiftoffSpring) {
      css +=
        '@keyframes orca-prism-liftoff-bubble {\n' +
        '  0% { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.986); }\n' +
        '  100% { opacity: 1; transform: none; }\n' +
        '}\n';
    }

    const composerBg = isDark
      ? cfg.palette === 'warm'
        ? 'rgba(28, 27, 25, 0.97)'
        : 'color-mix(in srgb, var(--card, #14151a) 97%, transparent)'
      : cfg.palette === 'warm' || cfg.lightPreset === 'alabaster' ? '#fffdf9' : '#ffffff';
    const composerSheen = isDark
      ? 'linear-gradient(172deg, rgba(255,255,255,0.045), rgba(160,185,245,0.014) 36%, rgba(10,11,16,0.18))'
      : 'linear-gradient(176deg, rgba(255,255,255,0.96), rgba(241,246,255,0.52))';
    const composerShadow = isDark
      ? 'inset 0 1px 0 rgba(255,255,255,0.09), 0 1px 2px rgba(0,0,0,0.44), 0 10px 26px -8px rgba(0,0,0,0.52)'
      : 'inset 0 1px 0 #ffffff, 0 1px 3px rgba(15,23,42,0.06), 0 10px 26px -8px rgba(15,35,95,0.10)';

    css +=
      '\n.native-chat-composer-card {\n' +
      '  position: relative;\n' +
      '  contain: layout style !important;\n' +
      '  outline: none !important;\n' +
      '  border-radius: var(--orca-prism-radius, var(--radius));\n' +
      `  background-color: ${composerBg};\n` +
      `  background-image: ${composerSheen};\n` +
      '  backdrop-filter: none;\n' +
      '  border: 1px solid var(--orca-prism-hairline);\n' +
      `  box-shadow: ${composerShadow};\n` +
      '}\n' +
      '.native-chat-composer-card:focus-within {\n' +
      '  outline: none !important;\n' +
      '  border-color: color-mix(in srgb, var(--orca-prism-accent) 36%, var(--orca-prism-hairline)) !important;\n' +
      `  box-shadow: inset 0 1px 0 ${isDark ? 'rgba(255,255,255,0.14)' : '#ffffff'}, 0 1px 2px rgba(0,0,0,${isDark ? '0.46' : '0.07'}), 0 12px 28px -8px rgba(0,0,0,${isDark ? '0.56' : '0.12'}) !important;\n` +
      '}\n' +
      '.native-chat-composer-card :is([data-native-chat-prompt-editor], [contenteditable="true"], textarea):is(:focus, :focus-visible) {\n' +
      '  outline: none !important;\n' +
      '  box-shadow: none !important;\n' +
      '}\n\n';

    if (hasStopOrbit) {
      const stopConic = cfg.accentTone === 'mono'
        ? 'conic-gradient(from 0deg, rgba(148,163,184,0.35), #f8fafc 120deg, #94a3b8 240deg, rgba(148,163,184,0.35))'
        : isDark
          ? 'conic-gradient(from 0deg, #4285f4, #9b72cb 76deg, #ea4335 148deg, #fbbc04 222deg, #5cc6fc 294deg, #ffffff 332deg, #4285f4)'
          : 'conic-gradient(from 0deg, #2563eb, #7c3aed 78deg, #e11d48 152deg, #d97706 226deg, #0ea5e9 300deg, #2563eb)';
      css +=
        ':is(.native-chat-composer-card, [data-composer-field]) [data-native-chat-critical-action="stop"] {\n' +
        '  position: relative !important;\n' +
        '  overflow: hidden !important;\n' +
        `  background: ${isDark ? '#121319' : '#ffffff'} !important;\n` +
        '  border: 0 !important;\n' +
        '  box-shadow: 0 0 12px -3px rgba(66, 133, 244, 0.45), 0 2px 6px rgba(0, 0, 0, 0.42) !important;\n' +
        '}\n' +
        ':is(.native-chat-composer-card, [data-composer-field]) [data-native-chat-critical-action="stop"]::before {\n' +
        '  content: "";\n' +
        '  position: absolute;\n' +
        '  inset: -45%;\n' +
        `  background: ${stopConic};\n` +
        '  animation: orca-prism-orbit-spin 1.65s linear infinite;\n' +
        '  pointer-events: none;\n' +
        '}\n' +
        ':is(.native-chat-composer-card, [data-composer-field]) [data-native-chat-critical-action="stop"]::after {\n' +
        '  content: "";\n' +
        '  position: absolute;\n' +
        '  inset: 1.75px;\n' +
        '  border-radius: 999px;\n' +
        `  background: ${isDark ? 'radial-gradient(120% 120% at 50% 0, #1c1e28, #101117)' : 'radial-gradient(120% 120% at 50% 0, #ffffff, #f1f5f9)'};\n` +
        '  z-index: 1;\n' +
        '  pointer-events: none;\n' +
        '}\n' +
        ':is(.native-chat-composer-card, [data-composer-field]) [data-native-chat-critical-action="stop"] > * {\n' +
        '  position: relative !important;\n' +
        '  z-index: 2 !important;\n' +
        `  color: ${isDark ? '#f4f5f8' : '#0f172a'} !important;\n` +
        '}\n\n';
    }

    if (cfg.mascotMode !== 'off') {
      css += '[data-native-chat-root] [data-native-chat-scroll] {\n  --native-chat-worker-chip-room: 40px;\n}\n\n';
    }

    if (wantCanvasPassThrough) {
      css +=
        'body {\n' +
        '  background-color: var(--background) !important;\n' +
        '}\n' +
        '#root,\n' +
        '.app-layout {\n' +
        '  position: relative;\n' +
        '  z-index: 1;\n' +
        '  background-color: transparent !important;\n' +
        '}\n' +
        '.app-shell-frame[data-shell-card] {\n' +
        '  background-color: transparent !important;\n' +
        '  background-image: none !important;\n' +
        '  box-shadow: inset calc(-1 * var(--shell-card-inset, 6px)) 0 0 var(--shell-frame, var(--worktree-sidebar));\n' +
        '}\n' +
        '.app-shell-frame[data-shell-card] [data-workspace-shell-content],\n' +
        '.app-shell-frame[data-shell-card] [data-workspace-shell-content][data-shell-card-below-header]::before,\n' +
        '[data-workspace-shell-content],\n' +
        '[data-app-page-column],\n' +
        '[data-terminal-workbench-container],\n' +
        '.tab-group-canvas,\n' +
        '[data-creation-surface],\n' +
        '[data-teammate-viewing-row],\n' +
        '[data-retained-pane-host],\n' +
        '[data-pane-card],\n' +
        '.pane-card-slot,\n' +
        '[data-terminal-chat-pane],\n' +
        '[data-terminal-chat-pane]:not(.has-multiple-panes) .pane,\n' +
        '[data-terminal-chat-pane][data-pane-zoomed] .pane,\n' +
        '.native-chat-pane-shell {\n' +
        '  background-color: transparent !important;\n' +
        '  background-image: none !important;\n' +
        '}\n' +
        '[data-terminal-chat-pane]:not(.has-multiple-panes) .pane > :is(.xterm-container, .session-restored-banner, .pane-top-banner),\n' +
        '[data-terminal-chat-pane][data-pane-zoomed] .pane > :is(.xterm-container, .session-restored-banner, .pane-top-banner) {\n' +
        '  opacity: 0 !important;\n' +
        '}\n' +
        '[data-app-left-column] {\n' +
        '  background-color: var(--worktree-sidebar, var(--sidebar)) !important;\n' +
        '}\n' +
        '[data-right-sidebar-open],\n' +
        '[data-orca-status-bar],\n' +
        '[data-shell-card] :is(.titlebar, .titlebar-left-floating, [data-right-sidebar-panel-column], .side-activity-bar-windows-inset) {\n' +
        '  background-color: var(--shell-frame, var(--worktree-sidebar, var(--sidebar))) !important;\n' +
        '}\n' +
        '[data-shell-card] [data-tab-group-strip-id] {\n' +
        '  background-color: var(--tab-active-base, var(--tab-bar, var(--card))) !important;\n' +
        '}\n' +
        '[data-native-chat-root] {\n' +
        '  --chat-pane: transparent;\n' +
        '  background-color: transparent !important;\n' +
        '  backdrop-filter: none !important;\n' +
        '}\n' +
        '[data-native-chat-root] .bg-chat-pane,\n' +
        '[data-native-chat-root] [data-composer-field],\n' +
        '[data-native-chat-root] [data-native-chat-composer-tray-stack] {\n' +
        '  background-color: transparent !important;\n' +
        '}\n' +
        '[data-native-chat-root] [data-native-chat-scroll],\n' +
        '[data-native-chat-root] [data-native-chat-composer-scope],\n' +
        '[data-native-chat-root] [data-native-chat-dock-pinned] {\n' +
        '  position: relative;\n' +
        '  z-index: 1;\n' +
        '}\n\n';
    }

    css +=
      '[data-native-chat-approval-card="true"],\n' +
      '[data-native-chat-question-card] {\n' +
      '  border-radius: var(--orca-prism-radius, var(--radius));\n' +
      '  box-shadow: inset 0 1px 0 var(--orca-prism-specular-strong);\n' +
      '}\n\n';

    css += buildBubbleCss(cfg.bubbleStyle || 'classic', isDark, cfg);

    if (hasLiftoffSpring) {
      css +=
        `\n[data-native-chat-message-author="user"][${LIFTOFF_BUBBLE_ATTR}="1"] > .bg-chat-user-surface,\n` +
        `[data-native-chat-message-author="user"][${LIFTOFF_BUBBLE_ATTR}="1"] .border-chat-user-border {\n` +
        '  will-change: transform, opacity;\n' +
        '  animation: orca-prism-liftoff-bubble 380ms cubic-bezier(0.18, 1, 0.32, 1) both;\n' +
        '}\n';
    }

    css +=
      '\n.native-chat-markdown table {\n' +
      '  border-collapse: separate;\n' +
      '  border-spacing: 0;\n' +
      '  border-radius: calc(var(--orca-prism-radius, 12px) - 2px);\n' +
      '  overflow: hidden;\n' +
      '  border: 1px solid var(--orca-prism-hairline);\n' +
      '  background: color-mix(in srgb, var(--card) 65%, transparent);\n' +
      '  box-shadow: inset 0 1px 0 var(--orca-prism-specular);\n' +
      '}\n' +
      '.native-chat-markdown thead th {\n' +
      '  background: color-mix(in srgb, var(--foreground) 4.5%, var(--card));\n' +
      '  border-bottom: 1px solid var(--orca-prism-hairline);\n' +
      '  font-weight: 600;\n' +
      '}\n' +
      '.native-chat-markdown tbody tr:hover td {\n' +
      '  background: color-mix(in srgb, var(--foreground) 3%, transparent);\n' +
      '}\n' +
      '.native-chat-markdown :is(th, td) {\n' +
      '  padding: 7px 11px;\n' +
      '  border-bottom: 1px solid color-mix(in srgb, var(--orca-prism-hairline) 65%, transparent);\n' +
      '  font-variant-numeric: tabular-nums;\n' +
      '}\n' +
      '.native-chat-markdown tbody tr:last-child td {\n' +
      '  border-bottom: 0;\n' +
      '}\n' +
      '.native-chat-markdown :not(pre) > code {\n' +
      '  background: color-mix(in srgb, var(--foreground) 6.5%, transparent);\n' +
      '  border: 1px solid var(--orca-prism-hairline);\n' +
      '  box-shadow: none;\n' +
      '  padding: 1.5px 5.5px;\n' +
      '  border-radius: 5px;\n' +
      '  color: var(--foreground);\n' +
      '}\n' +
      '.native-chat-markdown pre code {\n' +
      '  background: transparent;\n' +
      '  border: 0;\n' +
      '  box-shadow: none;\n' +
      '  padding: 0;\n' +
      '  border-radius: 0;\n' +
      '}\n' +
      '.native-chat-markdown blockquote {\n' +
      '  border-left: 1.5px solid color-mix(in srgb, var(--orca-prism-accent) 52%, var(--orca-prism-hairline));\n' +
      '  background: linear-gradient(90deg, color-mix(in srgb, var(--orca-prism-accent) 3.5%, rgba(255,255,255,0.02)), transparent 92%);\n' +
      '  border-radius: 0 8px 8px 0;\n' +
      '  padding: 6px 12px;\n' +
      '}\n' +
      '.native-chat-markdown a {\n' +
      '  text-decoration-color: color-mix(in srgb, var(--orca-prism-accent) 46%, transparent);\n' +
      '  transition: color 140ms ease, text-decoration-color 140ms ease;\n' +
      '}\n' +
      '.native-chat-markdown a:hover {\n' +
      '  text-decoration-color: var(--orca-prism-accent);\n' +
      '}\n';

    if (cfg.stickyCodeHeader !== false) {
      css +=
        '\n[data-native-chat-code-block] {\n' +
        '  overflow: visible;\n' +
        '  border-radius: var(--orca-prism-radius, var(--radius));\n' +
        '  box-shadow: inset 0 1px 0 var(--orca-prism-specular);\n' +
        '}\n' +
        '[data-native-chat-code-block] > div:first-child {\n' +
        '  position: sticky;\n' +
        '  top: 0;\n' +
        '  z-index: 4;\n' +
        '  border-top-left-radius: inherit;\n' +
        '  border-top-right-radius: inherit;\n' +
        '  background-color: color-mix(in srgb, var(--chat-code-surface) 88%, var(--chat-canvas));\n' +
        (reduced ? '' : '  backdrop-filter: blur(10px);\n') +
        '  border-bottom: 1px solid var(--orca-prism-hairline);\n' +
        '}\n';
    }

    if (cfg.foldLongCode !== false) {
      css +=
        '\n[data-native-chat-code-block][data-orca-prism-foldable="1"] {\n' +
        '  position: relative;\n' +
        '  padding-bottom: 28px !important;\n' +
        '}\n' +
        '[data-native-chat-code-block][data-orca-prism-folded="1"] [data-native-chat-code-content] {\n' +
        '  max-height: 22rem;\n' +
        '  overflow: hidden;\n' +
        '  mask-image: linear-gradient(to bottom, #000 72%, transparent 100%);\n' +
        '}\n' +
        '[data-native-chat-code-block][data-orca-prism-foldable="1"]::after {\n' +
        '  content: attr(data-orca-prism-fold-label);\n' +
        '  position: absolute;\n' +
        '  left: 0;\n' +
        '  right: 0;\n' +
        '  bottom: 0;\n' +
        '  height: 28px;\n' +
        '  display: flex;\n' +
        '  align-items: center;\n' +
        '  justify-content: center;\n' +
        '  border-top: 1px solid var(--orca-prism-hairline);\n' +
        '  background: color-mix(in srgb, var(--chat-code-surface) 94%, var(--foreground) 4%);\n' +
        '  color: var(--chat-foreground-faint, var(--muted-foreground));\n' +
        '  font-size: 11px;\n' +
        '  font-weight: 500;\n' +
        '  cursor: pointer;\n' +
        '  user-select: none;\n' +
        '  z-index: 5;\n' +
        '  border-bottom-left-radius: inherit;\n' +
        '  border-bottom-right-radius: inherit;\n' +
        '}\n' +
        '[data-native-chat-code-block][data-orca-prism-foldable="1"]:hover::after {\n' +
        '  color: var(--chat-foreground-strong, var(--foreground));\n' +
        '  background: color-mix(in srgb, var(--chat-code-surface) 88%, var(--foreground) 8%);\n' +
        '}\n';
    }

    if (cfg.strictInputFocus === true) {
      css +=
        '\nhtml[data-orca-prism-input-focused="1"] [data-sidebar-content],\n' +
        'html[data-orca-prism-input-focused="1"] .titlebar {\n' +
        '  opacity: 0.56;\n' +
        '  transition: opacity 220ms ease;\n' +
        '}\n' +
        'html[data-orca-prism-input-focused="1"] [data-sidebar-content]:hover,\n' +
        'html[data-orca-prism-input-focused="1"] .titlebar:hover {\n' +
        '  opacity: 1;\n' +
        '}\n';
    }

    return css;
  }

  function update(state) {
    if (disposed || typeof document === 'undefined') return;
    const cfg = state?.config || {};
    const isDark = ctx.isDarkTheme();
    const acc = ctx.getAccent();
    const corner = CORNER_MAP[cfg.cornerStyle] || CORNER_MAP.standard;
    const reduced = ctx.isReducedEffects() || cfg.scenePreset === 'eco';

    ctx.trackRootVar('--orca-prism-radius', corner.radius);
    ctx.trackRootVar('--radius', corner.radius);
    ctx.trackRootVar('--shell-card-radius', corner.shell);
    ctx.trackRootVar('--orca-prism-accent', acc.primary);
    ctx.trackRootVar('--orca-prism-ring', acc.ring);
    ctx.trackRootVar('--orca-prism-rim-0', acc.rim[0] || acc.primary);
    ctx.trackRootVar('--orca-prism-rim-1', acc.rim[1] || acc.ring);
    ctx.trackRootVar('--orca-prism-rim-2', acc.rim[2] || acc.primary);

    ctx.setManagedStyle(STYLE_ID, buildStylesheet(cfg, isDark));

    liftoffMotionEnabled = !reduced && cfg.motionLevel !== 'off' && cfg.motionLevel !== 'subtle';
    if (liftoffMotionEnabled && !unsubBusSend && ctx.bus && typeof ctx.bus.on === 'function') {
      unsubBusSend = ctx.bus.on('send', () => {
        if (disposed || !liftoffMotionEnabled) return;
        snapshotExistingUserRows();
        liftoffWindowUntil = Date.now() + 1400;
        ensureObserver();
      });
    }

    currentFoldEnabled = cfg.foldLongCode !== false;
    if (currentFoldEnabled) {
      bindFoldClickListener(true);
      ensureObserver();
      scheduleScan();
    } else {
      bindFoldClickListener(false);
      if (!liftoffMotionEnabled) disconnectObserver();
      clearAllCodeFolds();
    }

    strictFocusEnabled = cfg.strictInputFocus === true;
    bindStrictFocusListeners(strictFocusEnabled);

    ctx.markChannelHealth('glass-skin', 'active', {
      cornerStyle: cfg.cornerStyle || 'standard',
      bubbleStyle: cfg.bubbleStyle || 'classic',
      convOverlay: cfg.convOverlay,
      wallpaperPreset: cfg.wallpaperPreset || 'none',
      stickyCodeHeader: cfg.stickyCodeHeader !== false,
      foldLongCode: currentFoldEnabled,
      strictInputFocus: strictFocusEnabled,
    });
  }

  function dispose() {
    disposed = true;
    currentFoldEnabled = liftoffMotionEnabled = strictFocusEnabled = false;
    if (unsubBusSend) { unsubBusSend(); unsubBusSend = null; }
    bindFoldClickListener(false);
    bindStrictFocusListeners(false);
    disconnectObserver();
    clearAllCodeFolds();
    clearLiftoffBubbles();
    ctx.removeManagedStyle(STYLE_ID);
    for (const v of ['--orca-prism-radius', '--radius', '--shell-card-radius', '--orca-prism-accent', '--orca-prism-ring', '--orca-prism-rim-0', '--orca-prism-rim-1', '--orca-prism-rim-2']) {
      ctx.restoreRootVar(v);
    }
    ctx.markChannelHealth('glass-skin', 'disposed');
  }

  return { update, dispose };
}
