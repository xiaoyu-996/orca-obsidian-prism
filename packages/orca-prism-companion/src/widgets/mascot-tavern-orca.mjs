// Widget 3 — Authentic 4-Camp Pixel Mascot Stage (36px Overflow-Visible Rim Bar, Per-Actor Canvas,
// __orcaPrismBus Lifecycle, 5-Tier Mixed Stacking, Dual Rim/Habitat Lighting & 18-Entry Bond Codex)

import {
  MAX_STACK_TIER, MASCOT_PIXEL_SCALE, SPECIES_CATALOG, SPECIES_SPECIALS, MINI_SPECIES, MASCOT_SPRITES,
  TAVERN_PROPS, resolvePoseRows, detectPetEncounter, resolveTavernPropForHour,
  normalizeAgentActivityState, resolveMascotSpeciesForAgent, mapAgentsToTavernRoster,
  createStackingPhysics, createTavernMotionEngine,
} from '../../../prism-shared/mascot-tavern-core.mjs';
import { SERIALIZED_MASCOT_STAGE_DATA, createMascotStageKernel } from './mascot-stage-kernel.mjs';
import { attachMascotStagePhysics } from './mascot-stage-physics.mjs';
import { attachMascotStageTheater } from './mascot-stage-theater.mjs';

export {
  MAX_STACK_TIER, MASCOT_PIXEL_SCALE, SPECIES_CATALOG, SPECIES_SPECIALS, MINI_SPECIES, MASCOT_SPRITES,
  TAVERN_PROPS, resolvePoseRows, detectPetEncounter, resolveTavernPropForHour,
  normalizeAgentActivityState, resolveMascotSpeciesForAgent, mapAgentsToTavernRoster,
  createStackingPhysics, createTavernMotionEngine, SERIALIZED_MASCOT_STAGE_DATA, createMascotStageKernel,
  attachMascotStagePhysics, attachMascotStageTheater,
};

function createMascotStageMount(shared, DATA, K, attachPhysics, attachTheater) {
  const { max, min, round, abs, floor, random } = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v));
  const isFin = Number.isFinite;
  const isFn = (v) => typeof v === 'function';
  const STAGE_H = 36, CANVAS_W = 96, CANVAS_H = 84;
  const chromaSavedKey = 'ag-prism:mascot-chroma-coat-v1';

  const bond = K.createBondTracker(() => shared.getStorage());
  let lastState = null, seenBondResetAt = 0;
  function pushBondSync() {
    if (typeof shared.callAction === 'function') shared.callAction({ action: 'syncBond', payload: bond.getRawState() });
  }
  const mkMini = (id, label, x, dir, speed, nb) => ({
    id, kind: 'mini', label, x, px: x, y: 0, vx: 0, vy: 0, rot: 0, dir, speed,
    stackedOn: null, perchUntil: 0, dragging: false, ballisticActive: false, flying: 0, leap: null, act: null,
    blinkAt: -10, nextBlink: nb, bumpUntilTick: -1, passHopUntilTick: -1, cooldownTick: -1, settleTargetId: undefined,
    el: null, canvas: null, btn: null, _ctx: null, lastSig: '', lastDomX: null, lastDomY: null, lastDomZ: null, lastDomRot: 0,
  });
  const miniCrabs = [
    mkMini('cowboy', 'Mini Cowboy Crab', 24, 1, 1.1, 18),
    mkMini('shades', 'Mini Shades Crab', 64, -1, 0.95, 31),
    mkMini('wizard', 'Mini Wizard Crab', 108, 1, 0.85, 43),
  ];

  const ctx = {
    shared, DATA, K, bond, miniCrabs, miniById: new Map(miniCrabs.map((m) => [m.id, m])),
    mounted: false, active: false, ecoPaused: false, reducedMotion: false, anchorVisible: true,
    host: null, shadow: null, stageEl: null, miniGroupEl: null, fxCanvas: null, fxCtx: null, habitatEl: null, tipEl: null,
    stageW: 380, stageLeft: 0, stageTop: 0, prevComposerEl: null, prevStageTop: null, dpr: 1,
    yieldMode: 'none', hopAttrTimer: 0, tickTimer: 0, theaterTimer: 0, physRaf: 0, initRaf: 0, lastPhysMs: 0,
    tickIdx: 0, dozing: false, dozeAt: 0, lastActivityAt: 0, vramReclaimed: false, fxCleared: true,
    rosterSpecStr: 'quad', roster: K.parseMascotRosterSpec('quad'), holidaySnow: false, guardThreshold: 85,
    activeIds: [], actors: Object.create(null), miniPileEnabled: false,
    prismaticCoat: false, chromaPhase: 0, chromaTapTimes: [], chromaSparks: [], snowflakes: [],
    scheduleWatchUntil: 0, habitatSeed: floor(random() * 60), curHabMode: 'cactus', lastHabitatKey: '',
    activeCamp: 'gemini', campKnown: true, streaming: false, streamTier: 2, orchestrator: false, awaitingDecision: false,
    workingCampSet: new Set(), agentWorkingCamps: new Set(), sendWorkingUntil: 0, optimisticCamp: null,
    rimLight: { on: false, x: -9999, y: -9999, strength: 0, tone: 'default', dark: true },
    liveAgents: [], lastTrayPresent: false, lastTraySaluteAt: 0, lastGuardWarnAt: 0, lastHandoffAt: 0, theaterCursor: 0,
    busRef: null, busUnsubs: [], docClickListener: null, winFocusListener: null, winPtrWakeListener: null, lastPtrWakeAt: 0, dragCleanupFns: [],
    pairCooldowns: new Map(), crabPairCounts: new Map(),
    perfStats: { canvasDraws: 0, canvasSkips: 0, domWrites: 0, domSkips: 0 },
    readDpr: () => { const w = shared.getWin(); return clamp(Number(w && w.devicePixelRatio) || 1, 1, 3); },
    readChromaSaved: () => { try { return shared.getStorage()?.getItem?.(chromaSavedKey) === '1'; } catch (_) { return false; } },
    writeChromaSaved: (on) => { try { const s = shared.getStorage(); if (s?.setItem) s.setItem(chromaSavedKey, on ? '1' : '0'); } catch (_) {} },
    canTriggerPair(key, now, cdMs) {
      if (now < (ctx.pairCooldowns.get(key) || 0)) return false;
      ctx.pairCooldowns.set(key, now + cdMs); return true;
    },
    recordBond(id, detail, now = Date.now()) {
      const res = bond.record(id, detail, now);
      if (res && res.ok) {
        if (ctx.host) ctx.host.setAttribute('data-orca-prism-last-action', `${res.entryId}:${typeof detail === 'string' ? detail : ''}`);
        pushBondSync();
      }
      return res;
    },
    focusAssociatedAgent(actor) {
      if (!actor || ctx.isMini(actor)) return;
      const hit = ctx.liveAgents.find((ag) => (K.resolveModelCamp(ag.agent || ag.title || '') || '') === actor.camp) || ctx.liveAgents[0];
      if (hit && (hit.workspaceId || hit.terminalId || hit.sessionId)) {
        shared.callAction('focusAgent', {
          workspaceId: hit.workspaceId || '', terminalId: hit.terminalId || '',
          sessionId: hit.sessionId || '', agent: hit.agent || actor.id,
        });
      }
    },
  };

  attachPhysics(ctx);
  attachTheater(ctx);

  function createActorState(def) {
    return {
      id: def.kind, kind: def.kind, species: def.kind, camp: def.camp, label: def.label, labelZh: def.labelZh,
      x: 40, y: 0, prevX: 40, vx: 0, vy: 0, rot: 0, balRot: 0, workPinX: null,
      stackedOn: null, perchUntil: 0, dragging: false, ballisticActive: false, settleTargetId: undefined, flying: 0, leap: null,
      overridePose: null, overrideUntil: 0, overrideRot: 0, mirror: false, faceDir: null, clipParam: null, clipStartTick: 0,
      sym: null, symUntil: 0, patrolDir: -1, walkStepTick: -1, eyeScan: 0, awakeUntil: 0, _wokeOnDown: false,
      pokeCount: 0, lastPokeAt: 0, throws: 0, lastThrowAt: 0, lastAction: 'none', lastActionUntil: 0,
      seq: null, seqIdx: 0, seqRem: 0, seqThen: null,
      nextBlinkTick: 12 + def.basePhase, blinkSeq: null, blinkStep: 0, breathTick: 24 + def.basePhase,
      twitchAt: 36 + def.basePhase, twitchSide: 'L', forceTwitchStart: -99, forceTwitchSide: 'L', snapAt: 42 + def.basePhase,
      el: null, canvas: null, btn: null, _ctx: null,
      lastRender: { sig: '', cw: 0, ch: 0 }, lastDomX: null, lastDomY: null, lastDomZ: null, lastDomRot: 0,
    };
  }

  function createActorDom(a) {
    const doc = shared.getDoc();
    if (!doc || !ctx.stageEl || a.el) return;
    const wrap = doc.createElement('div');
    wrap.className = 'ag-v2-mascot-actor';
    wrap.setAttribute('data-mascot-actor', a.id);
    const cv = doc.createElement('canvas');
    cv.className = 'ag-v2-mascot-canvas';
    cv.width = ctx.vramReclaimed ? 0 : round(CANVAS_W * ctx.dpr);
    cv.height = ctx.vramReclaimed ? 0 : round(CANVAS_H * ctx.dpr);
    if (cv.style) cv.style.transformOrigin = '48px 81px';
    const btn = doc.createElement('button');
    btn.type = 'button'; btn.className = 'hitbox';
    btn.setAttribute('data-mascot-id', a.id);
    btn.setAttribute('aria-label', `${a.label} (${a.labelZh})`);
    wrap.appendChild(cv); wrap.appendChild(btn);
    if (ctx.fxCanvas && ctx.fxCanvas.parentNode === ctx.stageEl) ctx.stageEl.insertBefore(wrap, ctx.fxCanvas);
    else ctx.stageEl.appendChild(wrap);
    a.el = wrap; a.canvas = cv; a.btn = btn;
    a._ctx = isFn(cv.getContext) ? cv.getContext('2d') : null;
    ctx.bindEntityHitbox(a);
  }

  function unmountActorDom(a) {
    if (!a) return;
    if (isFn(a._cleanupPtr)) { a._cleanupPtr(); a._cleanupPtr = null; }
    for (const e of ctx.allEnts()) if (e.stackedOn === a.id) { e.stackedOn = null; e.y = 0; }
    if (a.canvas) a.canvas.width = a.canvas.height = 0;
    if (a.el && a.el.parentNode) a.el.parentNode.removeChild(a.el);
    a.el = a.canvas = a.btn = a._ctx = null;
    a.lastRender.sig = ''; a.lastDomX = a.lastDomY = a.lastDomZ = null;
  }

  function syncMiniDom() {
    const doc = shared.getDoc();
    if (!doc || !ctx.miniGroupEl) return;
    for (const mc of miniCrabs) {
      if (ctx.miniPileEnabled) {
        if (!mc.el) {
          const wrap = doc.createElement('div'); wrap.className = 'ag-v2-mini-actor';
          const cv = doc.createElement('canvas'); cv.className = 'ag-v2-mini-crab-canvas';
          cv.width = ctx.vramReclaimed ? 0 : round(40 * ctx.dpr);
          cv.height = ctx.vramReclaimed ? 0 : round(32 * ctx.dpr);
          if (cv.style) cv.style.transformOrigin = '20px 26px';
          const btn = doc.createElement('button'); btn.type = 'button'; btn.className = 'hitbox mini-hitbox';
          btn.setAttribute('data-mascot-id', `mini-${mc.id}`); btn.setAttribute('aria-label', mc.label);
          wrap.appendChild(cv); wrap.appendChild(btn); ctx.miniGroupEl.appendChild(wrap);
          mc.el = wrap; mc.canvas = cv; mc.btn = btn;
          mc._ctx = isFn(cv.getContext) ? cv.getContext('2d') : null;
          mc.lastSig = ''; ctx.bindEntityHitbox(mc);
        }
      } else if (mc.el) {
        if (isFn(mc._cleanupPtr)) { mc._cleanupPtr(); mc._cleanupPtr = null; }
        for (const e of ctx.allEnts()) if (e.stackedOn === mc.id) { e.stackedOn = null; e.y = 0; }
        mc.stackedOn = null; mc.y = 0;
        if (mc.canvas) mc.canvas.width = mc.canvas.height = 0;
        if (mc.el.parentNode) mc.el.parentNode.removeChild(mc.el);
        mc.el = mc.canvas = mc.btn = mc._ctx = null; mc.lastSig = '';
      }
    }
  }

  function syncRosterActors(nextSpecStr) {
    const clean = typeof nextSpecStr === 'string' && nextSpecStr.trim() ? nextSpecStr.trim() : 'quad';
    ctx.rosterSpecStr = clean;
    ctx.roster = K.parseMascotRosterSpec(clean);
    const wantedDefs = DATA.SPECIES_DEF.filter((d) => ctx.roster[d.key] > 0);
    const nextIds = wantedDefs.map((d) => d.kind), nextSet = new Set(nextIds);
    for (const oldId of ctx.activeIds) if (!nextSet.has(oldId)) { unmountActorDom(ctx.actors[oldId]); delete ctx.actors[oldId]; }
    let added = false;
    for (const def of wantedDefs) {
      let a = ctx.actors[def.kind];
      if (!a) { a = createActorState(def); ctx.actors[def.kind] = a; added = true; }
      if (ctx.stageEl && !a.el) createActorDom(a);
    }
    ctx.activeIds = nextIds;
    ctx.miniPileEnabled = Boolean(ctx.roster.minis);
    syncMiniDom();
    if (added) ctx.computeRestPositions(false);
  }

  function findVisibleTermPane(doc, win) {
    if (!doc || !isFn(doc.querySelectorAll)) return null;
    const terms = doc.querySelectorAll('.xterm-screen,.xterm');
    for (let i = 0; i < terms.length; i++) {
      const el = terms[i];
      if (!el || (shared.isElemVisible && !shared.isElemVisible(el, win))) continue;
      const pane = (el.closest && el.closest('[data-pane-card]')) || el;
      const r = pane.getBoundingClientRect ? pane.getBoundingClientRect() : null;
      if (!r || (r.width > 0 && r.height > 0)) return { el: pane, rect: r };
    }
    return null;
  }

  function detectPopoverOverlap(doc, win, stL, stT, stR, stB) {
    if (!doc || !isFn(doc.querySelectorAll)) return false;
    const pops = doc.querySelectorAll('[data-radix-popper-content-wrapper],[role="listbox"],[role="menu"],[role="dialog"]');
    for (let i = 0; i < pops.length; i++) {
      const p = pops[i];
      if (!p || !p.getBoundingClientRect || (p.getAttribute && p.getAttribute('data-orca-prism-owned')) || (p.closest && p.closest('[data-orca-prism-owned]')) || (shared.isElemVisible && !shared.isElemVisible(p, win))) continue;
      const pr = p.getBoundingClientRect();
      if (pr && pr.width > 16 && pr.height > 16 && pr.right > stL + 4 && pr.left < stR - 4 && pr.bottom > stT + 4 && pr.top < stB - 4) return true;
    }
    return false;
  }

  function triggerStageHop(kind, durMs, roofDy = 0) {
    if (!ctx.stageEl || ctx.reducedMotion) return;
    if (ctx.hopAttrTimer) { shared.clearTimeout(ctx.hopAttrTimer); ctx.hopAttrTimer = 0; }
    if (roofDy && ctx.stageEl.style && isFn(ctx.stageEl.style.setProperty)) ctx.stageEl.style.setProperty('--ag-prism-roof-dy', `${round(abs(roofDy))}px`);
    ctx.stageEl.setAttribute('data-ag-mascot-hop', kind);
    ctx.hopAttrTimer = shared.setTimeout(() => {
      ctx.hopAttrTimer = 0;
      if (!ctx.stageEl) return;
      if (kind === 'dive-out') triggerStageHop('pop-in', 100, 0);
      else ctx.stageEl.removeAttribute('data-ag-mascot-hop');
    }, durMs);
  }

  function syncStageAnchor(cHit) {
    if (!ctx.host) return;
    const doc = shared.getDoc(), win = shared.getWin();
    const vw = (win && win.innerWidth) || 1280, vh = (win && win.innerHeight) || 800;
    const found = cHit !== undefined ? cHit : (shared.findVisibleComposer ? shared.findVisibleComposer() : null);
    const termHit = !found ? findVisibleTermPane(doc, win) : null;

    if (!found && isFn(shared.isRealOrcaHost) && shared.isRealOrcaHost()) {
      if ((isFn(shared.isSettingsOpen) && shared.isSettingsOpen()) || !termHit) {
        ctx.anchorVisible = false; ctx.host.style.display = 'none';
        ctx.dragCleanupFns.forEach((fn) => fn());
        ctx.pauseAllLoops(false);
        return;
      }
    }

    const wasHidden = !ctx.anchorVisible;
    ctx.anchorVisible = true; ctx.host.style.display = '';
    const bounds = isFn(shared.measureChatBounds) ? shared.measureChatBounds(found) : null;
    const leftLim = bounds ? bounds.leftSidebarRight : 0, rightLim = bounds ? bounds.rightSidebarLeft : vw;
    let nextW = ctx.stageW, stL = 0, stT = 0, dockPos = 'fallback';

    if (found && found.rect && found.rect.width > 0 && found.rect.height > 0) {
      let pLeft = bounds ? bounds.perchLeft : max(leftLim + 8, found.rect.left);
      let pRight = bounds ? bounds.perchRight : min(rightLim - 8, found.rect.right);
      let pTop = bounds ? bounds.perchTop : found.rect.top;
      let minW = 148, rimDrop = 5;
      dockPos = 'composer-rim';
      if (doc && isFn(doc.querySelectorAll)) {
        const pills = doc.querySelectorAll('[data-orca-prism-widget="periodic-pill"][data-orca-prism-dock-pos="composer"],[data-orca-prism-widget="vial"][data-orca-prism-dock-pos="composer"]');
        let pillsL = Infinity, pillsT = Infinity;
        for (let i = 0; i < pills.length; i++) {
          const pe = pills[i];
          if (!pe || (pe.style && pe.style.display === 'none') || !pe.getBoundingClientRect) continue;
          const pr = pe.getBoundingClientRect();
          if (pr && pr.width > 0 && pr.height > 0) { pillsL = min(pillsL, pr.left); pillsT = min(pillsT, pr.top); }
        }
        if (pillsL < Infinity) {
          const effL = max(leftLim + 8, pLeft);
          if (pillsL - effL >= 164) { pLeft = effL; pRight = min(pRight, pillsL - 8); minW = 156; }
          else { pTop = min(pTop, pillsT - 4); rimDrop = 0; dockPos = 'composer-pill-lane'; }
        }
        const trayEl = (bounds && bounds.chatRoot ? bounds.chatRoot : doc).querySelector?.('[data-composer-tray],[data-native-chat-composer-tray-frame]');
        const trayVis = Boolean(trayEl && (!shared.isElemVisible || shared.isElemVisible(trayEl, win)));
        if (trayVis && !ctx.lastTrayPresent && Date.now() - ctx.lastTraySaluteAt > 8000) {
          ctx.lastTraySaluteAt = Date.now();
          const lead = ctx.leaderActor();
          if (lead && !ctx.isStreamActive()) { ctx.startClip(lead, 'salute', 850, { sym: 'spark' }); ctx.recordBond('files_changed', lead.kind); }
        }
        ctx.lastTrayPresent = trayVis;
      }
      const maxFit = max(minW, round(rightLim - leftLim - 16));
      nextW = min(maxFit, max(minW, round(pRight - pLeft)));
      stL = max(round(leftLim + 8), min(round(pLeft), round(rightLim - nextW - 8)));
      stT = max(8, round(pTop - STAGE_H + rimDrop));

      if (ctx.prevComposerEl && found.el && ctx.prevComposerEl !== found.el) triggerStageHop('dive-out', 85, 0);
      else if (ctx.prevComposerEl && found.el === ctx.prevComposerEl && ctx.prevStageTop !== null && abs(stT - ctx.prevStageTop) >= 18) {
        triggerStageHop(stT < ctx.prevStageTop ? 'hop-up' : 'gravity-land', 250, stT - ctx.prevStageTop);
      }
      ctx.prevComposerEl = found.el; ctx.prevStageTop = stT;
      ctx.host.style.left = `${stL}px`; ctx.host.style.top = `${stT}px`; ctx.host.style.right = 'auto'; ctx.host.style.bottom = 'auto';
    } else if (termHit && termHit.rect && termHit.rect.width > 0) {
      const tr = termHit.rect, effR = min(tr.right, rightLim - 4), effL = max(tr.left, leftLim + 4);
      const rPx = max(16, round(vw - effR + 12)), bPx = max(30, round(vh - tr.bottom + 6));
      nextW = max(200, min(420, round(effR - effL - 24)));
      stL = vw - rPx - nextW; stT = vh - bPx - STAGE_H; dockPos = 'terminal-pane';
      ctx.host.style.right = `${rPx}px`; ctx.host.style.bottom = `${bPx}px`; ctx.host.style.left = 'auto'; ctx.host.style.top = 'auto';
    } else {
      const rPx = max(16, round(vw - rightLim + 16));
      nextW = max(220, min(420, floor(vw * 0.34)));
      stL = vw - rPx - nextW; stT = vh - 28 - STAGE_H; dockPos = 'fallback';
      ctx.host.style.right = `${rPx}px`; ctx.host.style.bottom = '28px'; ctx.host.style.left = 'auto'; ctx.host.style.top = 'auto';
    }

    ctx.host.setAttribute('data-orca-prism-dock-pos', dockPos);
    ctx.stageLeft = stL; ctx.stageTop = stT;
    ctx.host.style.width = `${nextW}px`; ctx.host.style.height = `${STAGE_H}px`;

    const overlapped = detectPopoverOverlap(doc, win, stL, stT - 48, stL + nextW, stT + STAGE_H);
    const nextYield = overlapped ? 'peek' : 'none', yieldChanged = nextYield !== ctx.yieldMode;
    ctx.yieldMode = nextYield;
    ctx.host.setAttribute('data-orca-prism-yield', overlapped ? '1' : '0');
    ctx.host.style.zIndex = overlapped ? '8' : '26';
    if (ctx.stageEl) ctx.stageEl.className = overlapped ? 'ag-cs-dual-stage stage peek' : 'ag-cs-dual-stage stage';
    if (overlapped) { if (ctx.tipEl) ctx.tipEl.className = 'tip'; ctx.dragCleanupFns.forEach((fn) => fn()); }

    if (abs(nextW - ctx.stageW) > 2) { ctx.stageW = nextW; ctx.computeRestPositions(false); ctx.renderAllFrames(); }
    else if (wasHidden || yieldChanged) ctx.renderAllFrames();
    if (wasHidden && ctx.active && !ctx.ecoPaused) ctx.ensureLoops();
  }

  function mountDom() {
    if (ctx.host) return;
    const doc = shared.getDoc();
    if (!doc || !doc.body) return;
    ctx.dpr = ctx.readDpr();
    ctx.prismaticCoat = ctx.readChromaSaved();
    ctx.lastActivityAt = shared.now();

    const host = doc.createElement('div');
    host.setAttribute('data-orca-prism-widget', 'mascot-tavern');
    host.setAttribute('data-orca-prism-owned', '1');
    host.style.position = 'fixed'; host.style.height = `${STAGE_H}px`;
    host.style.overflow = 'visible'; host.style.pointerEvents = 'none'; host.style.zIndex = '26';

    const shadow = shared.attachShadowSafe(host);
    const style = doc.createElement('style');
    style.textContent =
      ':host{position:fixed;height:36px;overflow:visible;pointer-events:none;user-select:none;z-index:26;}' +
      '.stage{position:relative;width:100%;height:36px;overflow:visible;pointer-events:none;}' +
      '.ag-v2-mascot-actor{position:absolute;left:0;bottom:0;width:96px;height:84px;overflow:visible;pointer-events:none;will-change:transform;}' +
      '.ag-v2-mascot-canvas{display:block;width:96px;height:84px;pointer-events:none;image-rendering:pixelated;}' +
      '.ag-v2-mini-pile{position:absolute;inset:0;overflow:visible;pointer-events:none;}' +
      '.ag-v2-mini-actor{position:absolute;left:12px;bottom:0;width:40px;height:32px;overflow:visible;pointer-events:none;will-change:transform;}' +
      '.ag-v2-mini-crab-canvas{display:block;width:40px;height:32px;pointer-events:none;image-rendering:pixelated;}' +
      '.hitbox{position:absolute;left:26px;bottom:2px;width:44px;height:36px;pointer-events:auto;background:transparent;border:0;padding:0;margin:0;cursor:grab;outline:none;touch-action:none;}' +
      '.hitbox.mini-hitbox{left:6px;bottom:1px;width:28px;height:24px;}' +
      '.hitbox.dragging{cursor:grabbing;}' +
      '.stage.peek .hitbox{pointer-events:none!important;}' +
      '.ag-v2-chroma-fx{position:absolute;left:0;bottom:0;pointer-events:none;z-index:42;image-rendering:pixelated;}' +
      '.ag-v2-habitat-prop{position:absolute;right:18px;bottom:2px;width:24px;height:30px;pointer-events:none;overflow:visible;z-index:14;image-rendering:pixelated;background-repeat:no-repeat;background-size:24px 30px;}' +
      '.ag-v2-habitat-prop[data-habitat-light="warm"]::before{content:"";position:absolute;inset:-14px;border-radius:50%;background:radial-gradient(circle,rgba(251,191,36,0.34) 0%,rgba(245,158,11,0.12) 52%,transparent 74%);animation:habGlow 3.2s ease-in-out infinite;}' +
      '.ag-v2-habitat-prop[data-habitat-light="prism"]::before{content:"";position:absolute;inset:-14px;border-radius:50%;background:radial-gradient(circle,rgba(96,165,250,0.34) 0%,rgba(167,139,250,0.14) 52%,transparent 74%);animation:habGlow 3.6s ease-in-out infinite;}' +
      '@keyframes habGlow{0%,100%{opacity:.78;transform:scale(.96)}50%{opacity:1;transform:scale(1.06)}}' +
      '.stage[data-ag-mascot-hop="dive-out"] .ag-v2-mascot-canvas{animation:mHopDive 90ms ease-in both;}' +
      '.stage[data-ag-mascot-hop="pop-in"] .ag-v2-mascot-canvas{animation:mHopPop 110ms cubic-bezier(.22,1,.36,1) both;}' +
      '.stage[data-ag-mascot-hop="hop-up"] .ag-v2-mascot-canvas{animation:mHopUp 240ms cubic-bezier(.22,1,.36,1) both;}' +
      '.stage[data-ag-mascot-hop="gravity-land"] .ag-v2-mascot-canvas{animation:mHopLand 260ms ease-out both;}' +
      '@keyframes mHopDive{0%{transform:translateY(0) scale(1)}100%{transform:translateY(22px) scale(.82,.72);opacity:0}}' +
      '@keyframes mHopPop{0%{transform:translateY(20px) scale(.84,1.1);opacity:0}60%{transform:translateY(-8px) scale(.96,1.05);opacity:1}100%{transform:translateY(0) scale(1);opacity:1}}' +
      '@keyframes mHopUp{0%{transform:translateY(var(--ag-prism-roof-dy,32px)) scale(1.06,.92)}65%{transform:translateY(-6px) scale(.97,1.04)}100%{transform:translateY(0) scale(1)}}' +
      '@keyframes mHopLand{0%{transform:translateY(calc(-1 * var(--ag-prism-roof-dy,32px))) scale(.96,1.05)}68%{transform:translateY(3px) scale(1.1,.88)}100%{transform:translateY(0) scale(1)}}' +
      '.tip{display:none;position:absolute;bottom:42px;left:0;transform:translateX(-50%);padding:2px 8px;border-radius:7px;background:rgba(12,13,20,0.92);border:1px solid rgba(148,163,184,0.3);color:#f1f5f9;font:10.5px/1.35 system-ui,sans-serif;white-space:nowrap;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.35);z-index:60;}' +
      '.tip.show{display:block;}';

    ctx.host = host; ctx.shadow = shadow;
    ctx.stageEl = doc.createElement('div'); ctx.stageEl.className = 'ag-cs-dual-stage stage';
    ctx.miniGroupEl = doc.createElement('div'); ctx.miniGroupEl.className = 'ag-v2-mini-pile';
    ctx.fxCanvas = doc.createElement('canvas'); ctx.fxCanvas.className = 'ag-v2-chroma-fx';
    ctx.releaseFxCanvas();
    ctx.habitatEl = doc.createElement('div'); ctx.habitatEl.className = 'ag-v2-habitat-prop'; ctx.habitatEl.setAttribute('aria-hidden', 'true');
    ctx.tipEl = doc.createElement('div'); ctx.tipEl.className = 'tip';

    ctx.stageEl.appendChild(ctx.miniGroupEl);
    ctx.stageEl.appendChild(ctx.fxCanvas);
    ctx.stageEl.appendChild(ctx.habitatEl);
    ctx.stageEl.appendChild(ctx.tipEl);
    shadow.appendChild(style); shadow.appendChild(ctx.stageEl);
    doc.body.appendChild(host);

    seenBondResetAt = Number(lastState && lastState.bondResetAt) || 0;
    const initBond = bond.getSnapshot();
    if (lastState && lastState.bond && lastState.bond.totalXp > 0 && initBond.totalXp === 0) {
      bond.hydrateFrom(lastState.bond);
    }
    const curBond = bond.getSnapshot();
    if (curBond.totalXp > 0 || curBond.unlockedCount > 0) pushBondSync();

    syncRosterActors(ctx.rosterSpecStr);
    ctx.computeRestPositions(false);
    ctx.renderHabitatProp(true);

    if (isFn(doc.addEventListener) && !ctx.docClickListener) {
      ctx.docClickListener = (ev) => {
        if (!ctx.active || !ev || !ev.target) return;
        const btn = ev.target.closest ? ev.target.closest('[data-native-chat-code-block] button') : null;
        if (btn) { const lead = ctx.leaderActor(); if (lead && !ctx.isWorkingActor(lead)) { ctx.startClip(lead, 'lookNod', 900, { sym: 'note', param: 2 }); ctx.recordBond('code_copied', lead.kind); } }
      };
      doc.addEventListener('click', ctx.docClickListener, true);
    }
    const win = shared.getWin();
    if (win && isFn(win.addEventListener)) {
      if (!ctx.winFocusListener) {
        ctx.winFocusListener = () => { if (ctx.active && ctx.anchorVisible) ctx.wakeFromDoze(); };
        win.addEventListener('focus', ctx.winFocusListener, { passive: true });
      }
      if (!ctx.winPtrWakeListener) {
        ctx.winPtrWakeListener = (ev) => {
          if (!ctx.active || !ctx.anchorVisible || !ev) return;
          const t = shared.now();
          if (t - ctx.lastPtrWakeAt < 350) return;
          const py = Number(ev.clientY);
          if (isFin(py) && abs(py - (ctx.stageTop + 18)) <= 160) { ctx.lastPtrWakeAt = t; ctx.wakeFromDoze(); }
        };
        win.addEventListener('pointermove', ctx.winPtrWakeListener, { passive: true });
      }
    }
  }

  function unmountDom() {
    ctx.pauseAllLoops(false);
    const doc = shared.getDoc(), win = shared.getWin();
    if (ctx.docClickListener && doc && isFn(doc.removeEventListener)) {
      doc.removeEventListener('click', ctx.docClickListener, true);
      ctx.docClickListener = null;
    }
    if (win && isFn(win.removeEventListener)) {
      if (ctx.winFocusListener) { win.removeEventListener('focus', ctx.winFocusListener); ctx.winFocusListener = null; }
      if (ctx.winPtrWakeListener) { win.removeEventListener('pointermove', ctx.winPtrWakeListener); ctx.winPtrWakeListener = null; }
    }
    ctx.dragCleanupFns.forEach((fn) => fn()); ctx.dragCleanupFns = [];
    for (const id of Object.keys(ctx.actors)) unmountActorDom(ctx.actors[id]);
    ctx.actors = Object.create(null); ctx.activeIds = [];
    const prevMini = ctx.miniPileEnabled; ctx.miniPileEnabled = false; syncMiniDom(); ctx.miniPileEnabled = prevMini;
    ctx.releaseFxCanvas();
    if (ctx.host && ctx.host.parentNode) ctx.host.parentNode.removeChild(ctx.host);
    ctx.host = ctx.shadow = ctx.stageEl = ctx.miniGroupEl = ctx.fxCanvas = ctx.fxCtx = ctx.habitatEl = ctx.tipEl = null;
    ctx.prevComposerEl = null; ctx.prevStageTop = null; ctx.lastHabitatKey = '';
  }

  return {
    id: 'mascotTavern',
    mount(mountCtx) {
      ctx.mounted = true;
      if (mountCtx && mountCtx.state && typeof mountCtx.state === 'object') {
        lastState = mountCtx.state;
        seenBondResetAt = Number(lastState.bondResetAt) || 0;
      }
      ctx.ensureBusConnection(mountCtx && mountCtx.bus);
    },
    update( nextState ) {
      const state = nextState;
      if (!ctx.mounted) return;
      const hadState = lastState !== null;
      if (state && typeof state === 'object') lastState = state;
      if (!hadState) seenBondResetAt = Number(state && state.bondResetAt) || 0;
      else if (Number(state && state.bondResetAt) > seenBondResetAt) {
        seenBondResetAt = Number(state.bondResetAt);
        bond.reset();
        ctx.prismaticCoat = false;
        ctx.writeChromaSaved(false);
        if (ctx.host) ctx.renderAllFrames();
      }
      ctx.ensureBusConnection(null);
      const cfg = (state && state.config) || {};
      const shouldRun = cfg.companionEnabled !== false && cfg.mascotMode === 'tavern';
      ctx.ecoPaused = cfg.scenePreset === 'eco' || cfg.motionLevel === 'off';
      ctx.reducedMotion = cfg.motionLevel === 'off';
      ctx.holidaySnow = Boolean(cfg.mascotHolidaySnow);
      ctx.guardThreshold = Number(cfg.contextGuardThreshold) || 85;
      ctx.liveAgents = Array.isArray(state && state.agents) ? state.agents : [];

      ctx.agentWorkingCamps = new Set();
      for (const ag of ctx.liveAgents) {
        const st = String(ag?.state || '').toLowerCase();
        if (st === 'working' || st === 'running' || st === 'streaming' || st === 'active' || st === 'busy') {
          const c = K.resolveModelCamp(ag?.agent || ag?.model || ag?.title || '');
          if (c) ctx.agentWorkingCamps.add(c);
        }
      }
      if (state && state.activeAgent && !ctx.busRef?.state?.streaming) {
        const c = K.resolveModelCamp(state.activeAgent);
        if (c) { ctx.activeCamp = c; ctx.campKnown = true; }
      }
      if (!shouldRun) { ctx.active = false; unmountDom(); return; }

      ctx.active = true;
      const nextSpec = cfg.mascotRoster || 'quad';
      if (!ctx.host) { ctx.rosterSpecStr = nextSpec; mountDom(); }
      else if (nextSpec !== ctx.rosterSpecStr) { syncRosterActors(nextSpec); ctx.computeRestPositions(false); }

      const sum = state && state.sessionsSummary;
      if (sum && ctx.guardThreshold > 0) {
        const used = Number(sum.activeSessionTokens || sum.totalTokens || 0), maxT = max(1, Number(sum.maxTokens || 512000));
        if ((used / maxT) * 100 >= ctx.guardThreshold && Date.now() - ctx.lastGuardWarnAt > 25000) {
          ctx.lastGuardWarnAt = Date.now();
          const leftmost = ctx.activeMains().slice().sort((a, b) => a.x - b.x)[0];
          if (leftmost && !ctx.isWorkingActor(leftmost)) ctx.startClip(leftmost, 'worry', 1800, { sym: 'sweat', action: 'worry' });
        }
      }

      syncStageAnchor();
      if (ctx.ecoPaused) { ctx.pauseAllLoops(false); ctx.renderAllFrames(); } else ctx.ensureLoops();
    },
    onAnchorSync(cHit) { if (ctx.active && ctx.host) syncStageAnchor(cHit); },
    onVisibilityChange(hidden) {
      if (hidden) ctx.pauseAllLoops(true);
      else if (ctx.active && !ctx.ecoPaused && ctx.host) { ctx.restoreStageVram(); ctx.wakeFromDoze(); syncStageAnchor(); ctx.ensureLoops(); }
    },
    getSnapshot() {
      const now = shared.now();
      const out = ctx.activeMains().map((a) => ({
        id: a.id, kind: a.kind, species: a.species, camp: a.camp,
        x: round(a.x * 10) / 10, y: round((a.stackedOn ? ctx.footYOf(a) : a.y) * 10) / 10,
        cx: round(ctx.entCx(a) * 10) / 10, tier: ctx.getStackDepth(a.id), stackedOn: a.stackedOn,
        workPinX: a.workPinX, working: ctx.isWorkingActor(a, now), sleeping: ctx.isActorSleepingPose(a, now),
        pose: ctx.resolvePoseFor(a, now), action: now < a.lastActionUntil ? a.lastAction : ctx.resolvePoseFor(a, now),
        prismaticCoat: a.kind === 'cat' ? ctx.prismaticCoat : false,
      }));
      if (ctx.miniPileEnabled) {
        for (const mc of miniCrabs) {
          out.push({
            id: `mini-${mc.id}`, kind: 'mini', species: mc.id, camp: null,
            x: round((isFin(mc.px) ? mc.px : mc.x) * 10) / 10, y: round((mc.stackedOn ? ctx.footYOf(mc) : mc.y) * 10) / 10,
            cx: round(ctx.entCx(mc) * 10) / 10, tier: ctx.getStackDepth(mc.id), stackedOn: mc.stackedOn,
            workPinX: null, working: false, sleeping: ctx.dozing, pose: 'mini', action: 'mini',
          });
        }
      }
      return out;
    },
    getBondSnapshot() { return bond.getSnapshot(); },
    getDebugState() {
      return {
        active: ctx.active, anchorVisible: ctx.anchorVisible, yieldMode: ctx.yieldMode,
        habitatMode: ctx.curHabMode, roster: ctx.rosterSpecStr, activeCamp: ctx.activeCamp,
        campKnown: ctx.campKnown, streaming: ctx.isStreamActive(), streamTier: ctx.streamTier,
        orchestrator: ctx.orchestrator, awaitingDecision: ctx.awaitingDecision, vramReclaimed: ctx.vramReclaimed,
        perfStats: { ...ctx.perfStats }, bond: bond.getSnapshot(), actors: this.getSnapshot(),
      };
    },
    unmount() {
      ctx.active = false; ctx.mounted = false; lastState = null; seenBondResetAt = 0;
      ctx.busUnsubs.forEach((u) => { try { u(); } catch (_) {} });
      ctx.busUnsubs = []; ctx.busRef = null;
      ctx.clearWorkPins(); unmountDom();
    },
  };
}

export function buildMascotTavernWidgetCode() {
  return `
  function createMascotTavernWidget(shared) {
    var MASCOT_STAGE_DATA = ${JSON.stringify(SERIALIZED_MASCOT_STAGE_DATA)};
    ${createMascotStageKernel.toString()}
    ${attachMascotStagePhysics.toString()}
    ${attachMascotStageTheater.toString()}
    return (${createMascotStageMount.toString()})(
      shared, MASCOT_STAGE_DATA, createMascotStageKernel(MASCOT_STAGE_DATA),
      attachMascotStagePhysics, attachMascotStageTheater
    );
  }`;
}
