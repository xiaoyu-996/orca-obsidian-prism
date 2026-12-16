// Shared Orca NativeChat Composer Bounds, Control Slot & Live Model/Effort Picker Helpers
// Serialized via attachComposerLayoutHelpers.toString() into buildWidgetsBrowserCode().

export function attachComposerLayoutHelpers(shared, FAMILIES) {
  const SETTINGS_OPEN_SEL = '.settings-view-shell, [data-shell-card-settings], [data-settings-page], nav[aria-label*="Settings" i], aside[aria-label*="Settings" i], [role="region"][aria-label*="Settings" i]';
  const AG_MAP = [['antigravity', 'antigravity'], ['claude|sonnet|opus|haiku', 'claude'], ['codex|gpt|^o[134]\\b', 'codex'], ['gemini', 'gemini'], ['omp', 'omp'], ['kimi', 'kimi'], ['qwen', 'qwen-code'], ['deepseek', 'dsh'], ['grok', 'grok'], ['cursor', 'cursor'], ['copilot', 'copilot'], ['opencode', 'opencode'], ['droid', 'droid'], ['devin', 'devin'], ['kiro', 'kiro'], ['hermes', 'hermes'], ['zcode|glm', 'zcode'], ['^pi$', 'pi']];
  const { getDoc, getWin } = shared;

  function isRealOrcaHost() {
    const d = getDoc();
    return Boolean(d && typeof d.getElementById === 'function' && d.getElementById('root'));
  }

  function isSettingsOpen() {
    const d = getDoc();
    if (!d || typeof d.querySelector !== 'function') return false;
    try {
      const el = d.querySelector(SETTINGS_OPEN_SEL);
      const r = el && (el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 1, height: 1 });
      return Boolean(r && r.width > 0 && r.height > 0);
    } catch (_) { return false; }
  }

  function isElemVisible(el, w) {
    if (!el || !el.getBoundingClientRect || (el.closest && el.closest('[hidden], [aria-hidden="true"], [inert]'))) return false;
    if (w && typeof w.getComputedStyle === 'function') {
      try {
        const cs = w.getComputedStyle(el);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.05)) return false;
      } catch (_) {}
    }
    return true;
  }

  function findVisibleComposer() {
    const d = getDoc(), w = getWin();
    if (!d || typeof d.querySelectorAll !== 'function') return null;
    const vw = (w && w.innerWidth) || 1280, vh = (w && w.innerHeight) || 800, cards = d.querySelectorAll('.native-chat-composer-card');
    let best = null, bestArea = 0;
    const activeEl = d.activeElement || null;
    for (let i = 0; i < cards.length; i++) {
      const el = cards[i];
      if (!isElemVisible(el, w)) continue;
      const r = el.getBoundingClientRect();
      if (!r || r.width < 120 || r.height < 24 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      if (activeEl && el.contains && el.contains(activeEl)) return { el, rect: r };
      if (r.width * r.height > bestArea) { bestArea = r.width * r.height; best = { el, rect: r }; }
    }
    return best;
  }

  function isInsideTranscriptScroll(cand, chatRoot, composerEl) {
    if (!cand) return false;
    if (cand.closest && cand.closest('[data-native-chat-message], [data-message-id], [data-native-chat-turn], [data-native-chat-message-tone], [role="log"]')) return true;
    for (let cur = cand; cur && cur !== chatRoot && cur.nodeType === 1; cur = cur.parentNode) {
      if (composerEl && cur.contains && cur.contains(composerEl)) return false;
      if (cur.clientHeight > 120 && cur.scrollHeight > cur.clientHeight + 24) return true;
    }
    return false;
  }

  function measureChatBounds(composerHit) {
    const d = getDoc(), w = getWin(), vw = (w && w.innerWidth) || 1280, vh = (w && w.innerHeight) || 800;
    const found = composerHit !== undefined ? composerHit : findVisibleComposer();
    let leftSidebarRight = 0, rightSidebarLeft = vw;
    if (d && typeof d.querySelectorAll === 'function') {
      const lefts = d.querySelectorAll('[data-app-left-column], [data-worktree-sidebar], [data-left-sidebar]');
      for (let li = 0; li < lefts.length; li++) {
        if (!isElemVisible(lefts[li], w)) continue;
        const lr = lefts[li].getBoundingClientRect();
        if (lr && lr.width > 12 && lr.height > 40 && lr.left < vw * 0.45 && lr.right <= vw * 0.65) leftSidebarRight = Math.max(leftSidebarRight, lr.right);
      }
      const rights = d.querySelectorAll('[data-right-sidebar-open], [data-right-sidebar], webview[title*="Prism" i], webview[title*="黑曜棱镜"]');
      for (let ri = 0; ri < rights.length; ri++) {
        const rel = rights[ri];
        if ((rel.getAttribute && rel.getAttribute('data-right-sidebar-open') === 'false') || !isElemVisible(rel, w)) continue;
        const rr = rel.getBoundingClientRect();
        if (rr && rr.width > 12 && rr.height > 40 && rr.right > vw * 0.55 && rr.left >= vw * 0.35) rightSidebarLeft = Math.min(rightSidebarLeft, rr.left);
      }
    }
    let chatRoot = (found && found.el && found.el.closest) ? found.el.closest('[data-native-chat-root]') : null;
    if (!chatRoot && d && d.querySelector) {
      const crCand = d.querySelector('[data-native-chat-root]');
      if (crCand && isElemVisible(crCand, w)) chatRoot = crCand;
    }
    const rawChatRect = chatRoot && chatRoot.getBoundingClientRect ? chatRoot.getBoundingClientRect() : null;
    const chatRect = (rawChatRect && rawChatRect.width > 40 && rawChatRect.height > 40)
      ? rawChatRect : { left: leftSidebarRight, top: 0, right: rightSidebarLeft, bottom: vh, width: Math.max(0, rightSidebarLeft - leftSidebarRight), height: vh };
    if (!found || !found.rect) {
      return { vw, vh, leftSidebarRight, rightSidebarLeft, chatRoot, chatRect, composer: null, perchTop: chatRect.bottom, perchLeft: Math.max(leftSidebarRight + 8, chatRect.left + 8), perchRight: Math.min(rightSidebarLeft - 8, chatRect.right - 8) };
    }
    const compRect = found.rect, trayRects = [];
    let perchTop = compRect.top;
    const scope = chatRoot || (found.el.parentNode || d), scrollEl = scope && scope.querySelector ? scope.querySelector('[data-native-chat-scroll]') : null;
    const scrollRect = scrollEl && scrollEl.getBoundingClientRect ? scrollEl.getBoundingClientRect() : null;
    const minTrayTop = (scrollRect && scrollRect.height > 40) ? (scrollRect.bottom - 12) : (chatRect.top + 24);
    if (scope && typeof scope.querySelectorAll === 'function') {
      const cands = Array.prototype.slice.call(scope.querySelectorAll('[data-slot="collapsible"],[data-native-chat-composer-tray-frame],[data-composer-tray-row],[data-native-chat-queue],[data-composer-banner],[data-composer-tray],[data-native-chat-question-card],[data-native-chat-approval-card]'));
      for (let anc = found.el.parentNode; anc && anc !== d.body && anc.nodeType === 1; anc = anc.parentNode) {
        for (let ci = 0, ak = anc.children || []; ci < ak.length; ci++) {
          const ch = ak[ci];
          if (!ch || (ch.contains && ch.contains(found.el)) || ch === scrollEl || (scrollEl && ch.contains && ch.contains(scrollEl))) continue;
          cands.push(ch);
          if (ch.children && w && w.getComputedStyle && w.getComputedStyle(ch).display === 'contents') for (let g = 0; g < ch.children.length; g++) cands.push(ch.children[g]);
        }
        if (anc === chatRoot) break;
      }
      for (let ti = 0; ti < cands.length; ti++) {
        const tel = cands[ti];
        if (!tel || tel === found.el || (tel.contains && tel.contains(found.el)) || (found.el.contains && found.el.contains(tel))) continue;
        if (tel.getAttribute && (tel.getAttribute('data-orca-prism-owned') || tel.getAttribute('data-chromeless') !== null)) continue;
        if ((scrollEl && (tel === scrollEl || (scrollEl.contains && scrollEl.contains(tel)) || (tel.contains && tel.contains(scrollEl)))) || !isElemVisible(tel, w) || isInsideTranscriptScroll(tel, chatRoot, found.el)) continue;
        const tr = tel.getBoundingClientRect();
        if (!tr || tr.width <= 120 || tr.height < 18 || tr.height > 300) continue;
        if (tr.bottom <= compRect.top + 28 && tr.top >= minTrayTop && tr.right > compRect.left + 40 && tr.left < compRect.right - 40) trayRects.push(tr);
      }
      trayRects.sort((a, b) => b.bottom - a.bottom);
      for (let k = 0; k < trayRects.length; k++) if (trayRects[k].bottom >= perchTop - 32 && trayRects[k].top < perchTop) perchTop = trayRects[k].top;
      if (scrollEl && scrollRect && perchTop >= scrollRect.bottom - 16) {
        const tailCards = scrollEl.querySelectorAll('.border-chat-code-border, [data-native-chat-code-block]');
        for (let tc = 0; tc < tailCards.length; tc++) {
          const tce = tailCards[tc];
          if (!isElemVisible(tce, w)) continue;
          const tcr = tce.getBoundingClientRect();
          if (tcr && tcr.width > 120 && tcr.height >= 24 && tcr.height <= 140 && tcr.bottom >= perchTop - 28 && tcr.bottom <= perchTop + 12 && tcr.top >= perchTop - 130) perchTop = Math.min(perchTop, tcr.top);
        }
      }
    }
    let perchLeft = Math.max(chatRect.left + 8, leftSidebarRight + 8, compRect.left);
    let perchRight = Math.min(chatRect.right - 8, rightSidebarLeft - 8, compRect.right);
    if (scrollEl && scrollEl.parentNode) {
      const ovRoots = [], sp = scrollEl.parentNode, spp = sp.parentNode;
      if (sp.children) for (let si = 0; si < sp.children.length; si++) if (sp.children[si] !== scrollEl) ovRoots.push(sp.children[si]);
      if (spp && spp.children) for (let pi = 0; pi < spp.children.length; pi++) {
        const pc = spp.children[pi];
        if (pc && pc !== sp && !(found.el && pc.contains && pc.contains(found.el))) ovRoots.push(pc);
      }
      const ovBoxes = [];
      const skipOv = (el) => !el || !el.getBoundingClientRect ||
        (el.hasAttribute && (el.hasAttribute('inert') || el.hasAttribute('data-native-chat-rail'))) ||
        (el.getAttribute && (el.getAttribute('data-shown') === 'false' || el.getAttribute('aria-hidden') === 'true' || el.getAttribute('data-orca-prism-owned'))) ||
        !isElemVisible(el, w);
      const noPtr = (el, cs) => Boolean((cs && cs.pointerEvents === 'none') || (el && el.style && el.style.pointerEvents === 'none') || (el && typeof el.className === 'string' && el.className.includes('pointer-events-none')));
      for (let oi = 0; oi < ovRoots.length; oi++) {
        const ov = ovRoots[oi];
        if (skipOv(ov)) continue;
        const ovr = ov.getBoundingClientRect(), ovCs = w && w.getComputedStyle ? w.getComputedStyle(ov) : null;
        if (ovr && ovr.height >= 18 && !(ovr.width > chatRect.width * 0.7 && (noPtr(ov, ovCs) || (ovCs && ovCs.display === 'contents')))) {
          if (ovr.width >= 24) ovBoxes.push({ el: ov, rect: ovr });
        } else {
          const sub = ov.querySelectorAll ? Array.from(ov.querySelectorAll('[data-worker-dock-card],[data-worker-dock-chip],button,[role="button"],[data-slot]')) : [];
          if (ov.children) for (let oc = 0; oc < ov.children.length; oc++) if (!sub.includes(ov.children[oc])) sub.push(ov.children[oc]);
          const kept = sub.filter((qel) => {
            if (skipOv(qel)) return false;
            const qr = qel.getBoundingClientRect(), qCs = w && w.getComputedStyle ? w.getComputedStyle(qel) : null;
            return Boolean(qr && qr.width >= 24 && qr.height >= 18 && !noPtr(qel, qCs) && !(qr.width > chatRect.width * 0.7 && qCs && qCs.display === 'contents'));
          }).map((qel) => ({ el: qel, rect: qel.getBoundingClientRect() }));
          for (let ka = 0; ka < kept.length; ka++) if (!kept.some((o, kb) => ka !== kb && o.el.contains && o.el.contains(kept[ka].el))) ovBoxes.push(kept[ka]);
        }
      }
      ovBoxes.sort((a, b) => b.rect.width - a.rect.width);
      for (let bi = 0; bi < ovBoxes.length; bi++) {
        const or = ovBoxes[bi].rect;
        if (or.right > perchLeft && or.left < perchRight && or.bottom >= perchTop - 46 && or.top <= perchTop + 12) {
          if (or.width >= (perchRight - perchLeft) * 0.55) perchTop = Math.min(perchTop, or.top);
          else {
            const lSpan = or.left - 10 - perchLeft, rSpan = perchRight - (or.right + 10);
            if (Math.max(lSpan, rSpan) >= 140) { if (lSpan >= rSpan) perchRight = or.left - 10; else perchLeft = or.right + 10; }
          }
        }
      }
    }
    return { vw, vh, leftSidebarRight, rightSidebarLeft, chatRoot, chatRect, composer: found, perchTop, perchLeft, perchRight };
  }

  function measureComposerControlSlot(composerHit) {
    const w = getWin(), found = composerHit !== undefined ? composerHit : findVisibleComposer();
    if (!found || !found.el || typeof found.el.querySelectorAll !== 'function' || !found.rect) return null;
    const card = found.el, cr = found.rect;
    const ed = card.querySelector ? card.querySelector('[data-native-chat-prompt-editor], textarea, [contenteditable="true"]') : null;
    const edRect = ed && ed.getBoundingClientRect ? ed.getBoundingClientRect() : null;
    const raw = Array.from(card.querySelectorAll('button, [role="button"], [role="combobox"], [data-native-chat-context-usage], [data-variant="composer-primary"]'));
    const items = [];
    for (let i = 0; i < raw.length; i++) {
      const el = raw[i];
      if (!el || (el.getAttribute && el.getAttribute('data-orca-prism-owned')) || !isElemVisible(el, w)) continue;
      if (raw.some((o, j) => i !== j && el.contains && el.contains(o))) continue;
      const r = el.getBoundingClientRect();
      if (!r || r.width < 14 || r.height < 14 || r.height > 44) continue;
      if (edRect && edRect.height > 0 && edRect.bottom <= cr.bottom - 14) {
        if (r.top < edRect.bottom - 8 || r.bottom > cr.bottom + 8) continue;
      } else if (r.bottom < cr.bottom - 26 || r.top < cr.top + 14) continue;
      items.push({ el, rect: r });
    }
    if (!items.length) return null;
    let maxBot = 0;
    for (let b = 0; b < items.length; b++) if (items[b].rect.bottom > maxBot) maxBot = items[b].rect.bottom;
    const rowItems = items.filter((it) => it.rect.bottom >= maxBot - 20 && it.rect.top <= maxBot - 4);
    if (!rowItems.length) return null;
    rowItems.sort((a, b) => a.rect.left - b.rect.left);
    let rowTop = rowItems[0].rect.top, rowBot = rowItems[0].rect.bottom, leftRight = cr.left + 8, rightLeft = cr.right - 8;
    let seenRight = false, hasLeft = false, hasRight = false;
    const cardMidX = cr.left + cr.width * 0.5;
    for (let idx = 0; idx < rowItems.length; idx++) {
      const ir = rowItems[idx].rect, iel = rowItems[idx].el;
      if (ir.top < rowTop) rowTop = ir.top;
      if (ir.bottom > rowBot) rowBot = ir.bottom;
      const lbl = ((iel.getAttribute && (iel.getAttribute('aria-label') || iel.getAttribute('title'))) || '') + ' ' + (iel.textContent || '');
      const isRight = seenRight || (ir.left + ir.width * 0.5 >= cardMidX) ||
        Boolean(iel.getAttribute && (iel.getAttribute('data-native-chat-context-usage') !== null || iel.getAttribute('data-variant') === 'composer-primary' || iel.getAttribute('type') === 'submit')) ||
        /(?:Claude|Codex|Gemini|Antigravity|GPT|Sonnet|Opus|Haiku|Kimi|Qwen|DeepSeek|Grok|Cursor|Copilot|OMP|Send|Stop|Voice|Dictat|Mic|发送|停止|语音|麦克风|极高|xhigh)/i.test(lbl);
      if (isRight) { seenRight = true; if (!hasRight || ir.left < rightLeft) { rightLeft = ir.left; hasRight = true; } }
      else if (!hasLeft || ir.right > leftRight) { leftRight = ir.right; hasLeft = true; }
    }
    const slotLeft = Math.round(leftRight + 8), slotRight = Math.round(rightLeft - 8);
    return { slotLeft, slotRight, slotWidth: Math.max(0, slotRight - slotLeft), slotCenterY: (rowTop + rowBot) * 0.5, rowTop, rowBottom: rowBot, cardRect: cr };
  }

  function matchAgentName(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return null;
    if (FAMILIES[s]) return s;
    for (let i = 0; i < AG_MAP.length; i++) if (new RegExp(AG_MAP[i][0]).test(s)) return AG_MAP[i][1];
    return null;
  }

  function readLiveComposerPicker(composerHit) {
    const w = getWin(), found = composerHit !== undefined ? composerHit : findVisibleComposer();
    if (!found || !found.el || typeof found.el.querySelectorAll !== 'function') return null;
    const btns = found.el.querySelectorAll('button, [role="combobox"], [role="button"]');
    let agent = null, effort = null, effortDisplay = null, sig = '';
    for (let i = 0; i < btns.length; i++) {
      const b = btns[i];
      if (!b || (b.getAttribute && (b.getAttribute('data-orca-prism-owned') || b.getAttribute('data-native-chat-context-usage') !== null || b.getAttribute('data-variant') === 'composer-primary')) || !isElemVisible(b, w)) continue;
      const aria = String((b.getAttribute && b.getAttribute('aria-label')) || '').trim(), txt = String(b.textContent || '').trim();
      if (!aria && !txt) continue;
      const ci = aria.lastIndexOf(','), sfx = ci >= 0 ? aria.slice(ci + 1).trim() : '', head = (ci >= 0 ? aria.slice(0, ci) : (aria || txt)).trim();
      const agS = sfx ? matchAgentName(sfx) : null, agH = !agS ? matchAgentName(head) : null;
      if (agS) agent = agS; else if (!agent && agH) agent = agH;
      const probe = head + ' | ' + txt;
      const mCjk = head.match(/(极高|極高|超高|自动|自動|高|中|低)\s*$/) || txt.match(/(极高|極高|超高|自动|自動|高|中|低)\s*$/);
      if (mCjk) {
        const tok = mCjk[1]; effortDisplay = tok; sig = probe;
        effort = (tok === '极高' || tok === '極高' || tok === '超高') ? 'xhigh' : (tok === '自动' || tok === '自動') ? 'auto' : tok === '高' ? 'high' : tok === '中' ? 'medium' : 'low';
      } else if (!effort) {
        const mEn = (!/minimax\s*$/i.test(head) && head.match(/\b(xhigh|extra[\s-]*high|max|high|medium|med|low|minimal|auto)\s*$/i)) ||
          (!/minimax\s*$/i.test(txt) && txt.match(/\b(xhigh|extra[\s-]*high|max|high|medium|med|low|minimal|auto)\s*$/i));
        if (mEn) {
          const re = mEn[1].toLowerCase(); sig = probe;
          effort = (re === 'max' || re.indexOf('extra') === 0 || re === 'xhigh') ? 'xhigh' : re === 'med' ? 'medium' : re === 'minimal' ? 'low' : re;
          effortDisplay = re === 'max' ? 'max' : effort;
        }
      }
      if (agS && !sig) sig = probe;
    }
    return (!agent && !effort) ? null : { agent, effort, effortDisplay, sig };
  }

  Object.assign(shared, {
    isRealOrcaHost, isSettingsOpen, isElemVisible, findVisibleComposer,
    measureChatBounds, measureComposerControlSlot, readLiveComposerPicker,
  });
}
