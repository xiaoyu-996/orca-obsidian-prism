// Channel 5: Zero-DOM-Mutation CSS.highlights (Highlight API) 5-Stage Stream Ink Fade-In Choreography.
// Feathers newly streamed assistant text ranges across 5 Highlight buckets over 300ms with ZERO DOM
// node insertion and ZERO layout reflow. Gracefully disables itself if CSS.highlights is unsupported.

export function createStreamInkChannel(ctx) {
  'use strict';

  const STYLE_ID = 'orca-prism-stream-ink-style';
  const BUCKET_NAMES = [
    'orca-prism-ink-0',
    'orca-prism-ink-1',
    'orca-prism-ink-2',
    'orca-prism-ink-3',
    'orca-prism-ink-4',
  ];
  const STAGE_PCTS = [16, 38, 62, 82, 94];
  const STAGE_MS = 60;
  const TOTAL_FADE_MS = STAGE_MS * BUCKET_NAMES.length;
  const MAX_ACTIVE_RANGES = 48;

  let disposed = false;
  let enabled = false;
  let observer = null;
  let unsubHibernation = null;
  let buckets = null;
  let rafId = 0;
  let stepTimer = 0;
  let nextDueAt = 0;
  const activeItems = [];
  const textLenMap = new WeakMap();

  function nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  function hasHighlightApi() {
    return (
      typeof CSS !== 'undefined' &&
      Boolean(CSS.highlights) &&
      typeof CSS.highlights.set === 'function' &&
      typeof Highlight === 'function' &&
      typeof document !== 'undefined' &&
      typeof document.createRange === 'function'
    );
  }

  function ensureBuckets() {
    if (!hasHighlightApi()) return null;
    if (!buckets) {
      buckets = BUCKET_NAMES.map((name) => {
        const existing = CSS.highlights.get(name);
        const hl = existing || new Highlight();
        CSS.highlights.set(name, hl);
        return hl;
      });
    }
    return buckets;
  }

  function buildHighlightCss() {
    let css = '';
    for (let i = 0; i < BUCKET_NAMES.length; i += 1) {
      css +=
        `::highlight(${BUCKET_NAMES[i]}) {\n` +
        `  color: color-mix(in srgb, var(--chat-foreground, var(--foreground, currentColor)) ${STAGE_PCTS[i]}%, transparent);\n` +
        '}\n';
    }
    return css;
  }

  function dropItem(item) {
    if (buckets && item.bucket >= 0 && item.bucket < buckets.length) {
      try {
        buckets[item.bucket].delete(item.range);
      } catch {}
    }
    item.bucket = -1;
  }

  function clearActiveFades() {
    if (stepTimer) {
      clearTimeout(stepTimer);
      stepTimer = 0;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    nextDueAt = 0;
    for (let i = 0; i < activeItems.length; i += 1) {
      dropItem(activeItems[i]);
    }
    activeItems.length = 0;
  }

  function scheduleStep(now) {
    if (disposed || !enabled || activeItems.length === 0) return;
    if (ctx.isHibernated()) {
      clearActiveFades();
      return;
    }
    if (rafId || stepTimer) return;
    const delay = nextDueAt > 0 ? Math.max(0, nextDueAt - now) : 0;
    if (delay > 18) {
      stepTimer = setTimeout(() => {
        stepTimer = 0;
        if (!disposed && enabled && activeItems.length > 0 && !ctx.isHibernated()) {
          rafId = requestAnimationFrame(stepFades);
        }
      }, Math.max(8, Math.round(delay - 6)));
    } else {
      rafId = requestAnimationFrame(stepFades);
    }
  }

  function stepFades(ts) {
    rafId = 0;
    if (disposed || !enabled || ctx.isHibernated()) {
      clearActiveFades();
      return;
    }
    const b = ensureBuckets();
    if (!b) {
      clearActiveFades();
      return;
    }
    const now = typeof ts === 'number' && Number.isFinite(ts) ? ts : nowMs();
    let writeIdx = 0;
    let earliest = Infinity;

    for (let i = 0; i < activeItems.length; i += 1) {
      const item = activeItems[i];
      const age = Math.max(0, now - item.createdAt);
      const data = item.node.data || '';
      if (!item.node.isConnected || data.length < item.end || age >= TOTAL_FADE_MS) {
        dropItem(item);
        continue;
      }
      const nextBucket = Math.min(b.length - 1, Math.floor(age / STAGE_MS));
      if (item.bucket !== nextBucket) {
        dropItem(item);
        try {
          b[nextBucket].add(item.range);
          item.bucket = nextBucket;
        } catch {
          continue;
        }
      }
      const due = item.createdAt + (item.bucket + 1) * STAGE_MS;
      if (due < earliest) earliest = due;
      activeItems[writeIdx++] = item;
    }
    activeItems.length = writeIdx;

    if (writeIdx > 0) {
      nextDueAt = Number.isFinite(earliest) ? earliest : 0;
      scheduleStep(now);
    } else {
      clearActiveFades();
    }
  }

  function hasNonWhitespace(text, start, end) {
    for (let i = start; i < end; i += 1) {
      const ch = text.charCodeAt(i);
      if (ch > 32 && ch !== 160 && ch !== 8203 && ch !== 65279) return true;
    }
    return false;
  }

  function isInsideStreamingAssistantProse(node) {
    const el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || !el.closest) return false;
    // Skip code blocks, inputs, and Prism-owned overlays
    if (el.closest('pre, code, textarea, input, [contenteditable="true"], [data-orca-prism-owned]')) {
      return false;
    }
    const md = el.closest('.native-chat-markdown');
    if (!md) return false;
    const chatRoot = el.closest('[data-native-chat-root]');
    if (!chatRoot) return false;
    if (chatRoot.getAttribute('data-native-chat-working') === 'true') return true;
    // Fallback when working attribute is lagging behind Stop button
    return Boolean(chatRoot.querySelector('[data-native-chat-critical-action="stop"]'));
  }

  function enqueueTextFade(textNode, startOffset, endOffset) {
    if (!textNode || endOffset <= startOffset || !enabled || ctx.isHibernated()) return;
    const b = ensureBuckets();
    if (!b) return;
    const raw = textNode.data || '';
    const clampedEnd = Math.min(raw.length, endOffset);
    if (clampedEnd <= startOffset || !hasNonWhitespace(raw, startOffset, clampedEnd)) return;

    const now = nowMs();
    // Coalesce contiguous token chunks arriving within 60ms on the same text node
    const prev = activeItems[activeItems.length - 1];
    if (prev && prev.node === textNode && prev.end === startOffset && now - prev.createdAt <= 60) {
      try {
        prev.range.setEnd(textNode, clampedEnd);
        prev.end = clampedEnd;
        return;
      } catch {}
    }

    if (activeItems.length >= MAX_ACTIVE_RANGES) {
      const oldest = activeItems.shift();
      if (oldest) dropItem(oldest);
    }

    try {
      const range = document.createRange();
      range.setStart(textNode, startOffset);
      range.setEnd(textNode, clampedEnd);
      b[0].add(range);
      activeItems.push({
        node: textNode,
        start: startOffset,
        end: clampedEnd,
        range,
        bucket: 0,
        createdAt: now,
      });
      const due = now + STAGE_MS;
      if (!nextDueAt || due < nextDueAt) nextDueAt = due;
      scheduleStep(now);
    } catch {}
  }

  function processTextNode(textNode) {
    if (!textNode || textNode.nodeType !== 3 || !textNode.isConnected) return;
    if (!isInsideStreamingAssistantProse(textNode)) return;
    const nextLen = (textNode.data || '').length;
    const prevLen = textLenMap.get(textNode) || 0;
    textLenMap.set(textNode, nextLen);
    if (nextLen > prevLen) {
      enqueueTextFade(textNode, prevLen, nextLen);
    }
  }

  function walkAddedNode(rootNode) {
    if (!rootNode) return;
    if (rootNode.nodeType === 3) {
      processTextNode(rootNode);
      return;
    }
    if (rootNode.nodeType !== 1 || !document.createTreeWalker) return;
    const walker = document.createTreeWalker(rootNode, 4); // NodeFilter.SHOW_TEXT = 4
    let count = 0;
    let cur = walker.nextNode();
    while (cur && count < 40) {
      processTextNode(cur);
      count += 1;
      cur = walker.nextNode();
    }
  }

  function snapshotExistingTextLengths() {
    if (typeof document === 'undefined' || !document.createTreeWalker) return;
    const blocks = ctx.queryAll('nativeChatMarkdown');
    for (let i = 0; i < blocks.length; i += 1) {
      const walker = document.createTreeWalker(blocks[i], 4);
      let cur = walker.nextNode();
      while (cur) {
        textLenMap.set(cur, (cur.data || '').length);
        cur = walker.nextNode();
      }
    }
  }

  function ensureObserver() {
    if (!unsubHibernation) {
      unsubHibernation = ctx.onHibernationChange((hibernated) => {
        if (hibernated) clearActiveFades();
      });
    }
    if (observer || disposed || typeof MutationObserver !== 'function' || !document.body) return;
    snapshotExistingTextLengths();
    observer = new MutationObserver((records) => {
      if (disposed || !enabled || ctx.isHibernated()) return;
      for (let i = 0; i < records.length; i += 1) {
        const rec = records[i];
        if (rec.type === 'characterData') {
          processTextNode(rec.target);
        } else if (rec.type === 'childList' && rec.addedNodes) {
          for (let j = 0; j < rec.addedNodes.length; j += 1) {
            walkAddedNode(rec.addedNodes[j]);
          }
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  function disconnectObserver() {
    if (observer) {
      try {
        observer.disconnect();
      } catch {}
      observer = null;
    }
  }

  function update(state) {
    if (disposed || typeof document === 'undefined') return;
    const cfg = state?.config || {};
    const wantOn =
      cfg.streamInk !== 'off' &&
      cfg.scenePreset !== 'eco' &&
      cfg.motionLevel !== 'off';

    if (!wantOn) {
      enabled = false;
      disconnectObserver();
      clearActiveFades();
      ctx.removeManagedStyle(STYLE_ID);
      ctx.markChannelHealth('stream-ink', 'off');
      return;
    }

    if (!hasHighlightApi()) {
      enabled = false;
      ctx.markChannelHealth('stream-ink', 'degraded', { reason: 'CSS.highlights unsupported' });
      return;
    }

    enabled = true;
    ensureBuckets();
    ctx.setManagedStyle(STYLE_ID, buildHighlightCss());
    ensureObserver();
    ctx.markChannelHealth('stream-ink', 'active', { stages: BUCKET_NAMES.length });
  }

  function dispose() {
    disposed = true;
    enabled = false;
    disconnectObserver();
    clearActiveFades();
    if (unsubHibernation) {
      unsubHibernation();
      unsubHibernation = null;
    }
    if (hasHighlightApi()) {
      for (let i = 0; i < BUCKET_NAMES.length; i += 1) {
        try {
          CSS.highlights.delete(BUCKET_NAMES[i]);
        } catch {}
      }
    }
    buckets = null;
    ctx.removeManagedStyle(STYLE_ID);
    ctx.markChannelHealth('stream-ink', 'disposed');
  }

  return { update, dispose };
}
