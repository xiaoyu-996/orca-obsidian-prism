// Mascot Stage Per-Actor Canvas Renderer, 0x0 VRAM Reclaim, /slash & Idle Theaters, and __orcaPrismBus Wiring
// Self-contained attachMascotStageTheater(ctx) serialized into the browser widget bundle.

export function attachMascotStageTheater(ctx) {
  const { max, min, round, abs, floor, sin, PI, random } = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v));
  const isFin = Number.isFinite;
  const isFn = (v) => typeof v === 'function';
  const { shared, DATA, K } = ctx;
  const CANVAS_W = 96, CANVAS_H = 84, OX = 8, OY = 17, PX = 3, PEEK_Y = 7, MINI_PEEK_Y = 2;
  const TICK = DATA.TICK || 100, DOZE_TICK = DATA.DOZE_TICK || 400, DOZE_DAY_MS = 45000, DOZE_NIGHT_MS = 30000;

  const isLateNight = () => { const h = new Date().getHours(); return h >= 23 || h < 5; };
  const isDarkTheme = () => {
    const d = shared.getDoc(), de = d && d.documentElement;
    return !(de && de.getAttribute && de.getAttribute('data-theme') === 'light');
  };

  function actorForCamp(camp) {
    const sp = camp ? DATA.CAMP_TO_SPECIES[camp] : null;
    return (sp && ctx.actors[sp]) || null;
  }
  function leaderActor() {
    const mains = ctx.activeMains();
    if (!mains.length) return null;
    const byCamp = ctx.campKnown ? actorForCamp(ctx.activeCamp) : null;
    return byCamp || mains.slice().sort((a, b) => b.x - a.x)[0] || mains[0];
  }
  function isStreamActive(now = shared.now()) {
    const bs = ctx.busRef && ctx.busRef.state;
    const busStreaming = Boolean(bs && (bs.streaming || (Array.isArray(bs.workingCamps) && bs.workingCamps.length > 0)));
    return Boolean(ctx.streaming || busStreaming || ctx.agentWorkingCamps.size > 0 || now < ctx.sendWorkingUntil);
  }
  function effectiveWorkingCamps(now = shared.now()) {
    const set = new Set();
    const bs = ctx.busRef && ctx.busRef.state;
    if (bs && Array.isArray(bs.workingCamps)) bs.workingCamps.forEach((c) => set.add(c));
    ctx.workingCampSet.forEach((c) => set.add(c));
    ctx.agentWorkingCamps.forEach((c) => set.add(c));
    if (now < ctx.sendWorkingUntil && ctx.optimisticCamp) set.add(ctx.optimisticCamp);
    if ((ctx.streaming || (bs && bs.streaming)) && set.size === 0 && ctx.campKnown && ctx.activeCamp) set.add(ctx.activeCamp);
    return set;
  }
  function isWorkingActor(a, now = shared.now()) {
    if (!a || ctx.isMini(a) || !isStreamActive(now)) return false;
    const camps = effectiveWorkingCamps(now);
    if (camps.has(a.camp)) return true;
    const mains = ctx.activeMains();
    return Boolean(ctx.campKnown && camps.size > 0 && !mains.some((m) => camps.has(m.camp)) && a === leaderActor());
  }
  function isActorSleepingPose(a, now = shared.now()) {
    if (!a || ctx.isMini(a)) return false;
    if (ctx.dozing) return true;
    return isStreamActive(now) && !isWorkingActor(a, now) && now >= (a.awakeUntil || 0);
  }
  function clearWorkPins() {
    for (const a of ctx.activeMains()) a.workPinX = null;
  }

  const curSeqStep = (a) => (a && a.seq && a.seqIdx < a.seq.length ? a.seq[a.seqIdx] : null);
  function advanceActorSeq(a) {
    if (!a || !a.seq) return;
    a.seqRem -= 1;
    if (a.seqRem <= 0) {
      a.seqIdx += 1;
      if (a.seqIdx >= a.seq.length) {
        const cb = a.seqThen;
        a.seq = null; a.seqThen = null; a.seqIdx = 0; a.seqRem = 0;
        if (cb) cb();
      } else a.seqRem = max(1, a.seq[a.seqIdx][1] || 1);
    }
  }

  function startClip(actor, pose, durationMs, opts = {}) {
    if (!actor || ctx.isMini(actor)) return;
    const now = shared.now();
    actor.overridePose = pose; actor.overrideUntil = now + durationMs;
    actor.overrideRot = opts.rot || 0;
    actor.mirror = Boolean(opts.mirror || opts.face === 'left');
    actor.faceDir = opts.face || null;
    actor.clipParam = opts.param ?? null;
    actor.clipStartTick = ctx.tickIdx;
    if (opts.sym) { actor.sym = opts.sym; actor.symUntil = now + (opts.symDurationMs || durationMs); }
    if (opts.patrolDir) actor.patrolDir = opts.patrolDir;
    if (opts.action) { actor.lastAction = opts.action; actor.lastActionUntil = now + durationMs; }
    ensureLoops();
  }

  function resolvePoseFor(a, now = shared.now()) {
    if (a.dragging) return 'dangle';
    if (ctx.yieldMode === 'peek' && !a.stackedOn && a.y >= -1) return 'peek';
    const st = curSeqStep(a);
    if (st && st[0]) return st[0];
    if (a.overridePose && now < a.overrideUntil) return a.overridePose;
    if (isWorkingActor(a, now)) return ctx.awaitingDecision ? 'tilt' : 'write';
    if (isActorSleepingPose(a, now)) return (a.kind === 'cat' || a.kind === 'whale') ? 'loaf' : 'sleep';
    return 'idle';
  }

  function sleepSymFor(a) {
    const ph = (ctx.tickIdx + (a.kind === 'cat' ? 3 : a.kind === 'dragon' ? 6 : a.kind === 'whale' ? 9 : 0)) % 12;
    return isLateNight() ? (ph < 6 ? 'sleepBubble0' : 'sleepBubble1') : (ph < 4 ? 'dozeZ0' : ph < 8 ? 'dozeZ1' : 'dozeZ2');
  }

  function evalRimQuantized(a) {
    const rl = ctx.rimLight;
    if (!rl || !rl.on || rl.strength <= 0.015) return [0, 0];
    const footY = a.stackedOn ? ctx.footYOf(a) : (a.y || 0);
    if (footY < -28) return [0, 0];
    const dx = (ctx.stageLeft + ctx.entCx(a)) - rl.x;
    if (abs(dx) >= 160) return [0, 0];
    const lv = round(clamp((1 - abs(dx) / 160) * max(0.25, 1 - abs(footY) / 36) * rl.strength * 5, 0, 5));
    return [lv, lv > 0 ? clamp(round(-dx / 38), -2, 2) : 0];
  }

  function updateBalance() {
    for (const a of ctx.activeMains()) {
      a.prevX = a.x;
      if (a.stackedOn) {
        const root = ctx.getTowerRoot(a.id);
        const rDx = root ? (ctx.entCx(root) - (isFin(root._prevCx) ? root._prevCx : ctx.entCx(root))) : 0;
        a.balRot = clamp(a.balRot * 0.76 - rDx * 1.8, -8, 8);
        if (abs(a.balRot) < 0.15) a.balRot = 0;
      } else a.balRot = 0;
      a._prevCx = ctx.entCx(a);
    }
    for (const mc of ctx.miniCrabs) mc._prevCx = ctx.entCx(mc);
  }

  function updateIdleFx(a, pose) {
    let blinkStage = null, breath = false, earTwitch = null, clawSnap = null;
    if (ctx.tickIdx >= a.nextBlinkTick) {
      a.blinkSeq = random() < 0.24 ? DATA.BLINK_DOUBLE : DATA.BLINK_SINGLE;
      a.blinkStep = 0; a.nextBlinkTick = ctx.tickIdx + 24 + floor(random() * 38);
    }
    if (a.blinkSeq) { blinkStage = a.blinkSeq[a.blinkStep++]; if (a.blinkStep >= a.blinkSeq.length) a.blinkSeq = null; }
    if (pose === 'idle' && !ctx.reducedMotion) {
      breath = ((ctx.tickIdx + a.breathTick) % 16) >= 12;
      if (ctx.tickIdx >= a.twitchAt) { a.twitchSide = random() < 0.5 ? 'L' : 'R'; a.twitchAt = ctx.tickIdx + 32 + floor(random() * 44); earTwitch = a.twitchSide; }
      if (ctx.tickIdx >= a.snapAt) { clawSnap = random() < 0.5 ? 'L' : 'R'; a.snapAt = ctx.tickIdx + 38 + floor(random() * 50); }
    }
    return { blinkStage, breath, earTwitch, clawSnap };
  }

  function applyActorTransform(a) {
    if (!a || !a.el || !a.el.style) return;
    const tx = round(a.x);
    const baseY = a.stackedOn && !a.dragging ? ctx.footYOf(a) : (a.y || 0);
    const ty = round(baseY + (ctx.yieldMode === 'peek' && !a.dragging ? PEEK_Y : 0));
    const tz = ctx.yieldMode === 'peek' ? '8' : a.dragging ? '40' : String(20 + ctx.getStackDepth(a.id) * 2 + (isWorkingActor(a) ? 1 : 0));
    const rotRaw = a.dragging || a.ballisticActive ? a.rot : (a.overridePose && shared.now() < a.overrideUntil && a.overrideRot ? a.overrideRot : a.balRot);
    const rot = abs(rotRaw) < 0.08 ? 0 : round(rotRaw * 10) / 10;
    if (a.lastDomX !== tx || a.lastDomY !== ty) {
      a.lastDomX = tx; a.lastDomY = ty; a.el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`; ctx.perfStats.domWrites++;
    } else ctx.perfStats.domSkips++;
    if (a.lastDomZ !== tz) { a.lastDomZ = tz; a.el.style.zIndex = tz; }
    if (a.canvas && a.canvas.style && a.lastDomRot !== rot) { a.lastDomRot = rot; a.canvas.style.transform = rot ? `rotate(${rot}deg)` : ''; }
  }

  function applyMiniTransform(mc, tx, ty, tz, rotRaw = 0) {
    if (!mc || !mc.el || !mc.el.style) return;
    const rx = round(tx), ry = round(ty), rot = abs(rotRaw) < 0.08 ? 0 : round(rotRaw * 10) / 10;
    if (mc.lastDomX !== rx || mc.lastDomY !== ry) { mc.lastDomX = rx; mc.lastDomY = ry; mc.el.style.transform = `translate3d(${rx}px, ${ry}px, 0)`; }
    if (mc.lastDomZ !== tz) { mc.lastDomZ = tz; mc.el.style.zIndex = tz; }
    if (mc.canvas && mc.canvas.style && mc.lastDomRot !== rot) { mc.lastDomRot = rot; mc.canvas.style.transform = rot ? `rotate(${rot}deg)` : ''; }
  }

  function renderHabitatProp(force = false) {
    const el = ctx.habitatEl;
    if (!el || ctx.vramReclaimed) return;
    ctx.curHabMode = K.resolveHabitatModeForTime(Date.now(), ctx.habitatSeed, ctx.scheduleWatchUntil);
    if (!force && ctx.curHabMode === ctx.lastHabitatKey) return;
    ctx.lastHabitatKey = ctx.curHabMode;
    const cssUrl = K.buildHabitatCssUrl(ctx.curHabMode);
    if (cssUrl && el.style) el.style.backgroundImage = cssUrl;
    el.setAttribute('data-habitat-mode', ctx.curHabMode);
    const lk = DATA.HABITAT_LIGHT_KIND[ctx.curHabMode] || '';
    if (lk) el.setAttribute('data-habitat-light', lk); else el.removeAttribute('data-habitat-light');
  }

  function renderAllFrames(now = shared.now()) {
    if (!ctx.active || !ctx.host || ctx.vramReclaimed || shared.isHidden()) return;
    renderHabitatProp(false);
    if (ctx.prismaticCoat && !ctx.reducedMotion) ctx.chromaPhase = (ctx.chromaPhase + 0.025) % 1;
    const mains = ctx.activeMains(), dark = isDarkTheme();

    for (let i = 0; i < mains.length; i++) {
      const a = mains[i];
      if (!a || !a.canvas || !a.canvas.width) continue;
      if (a.leap && !a.dragging) {
        const lp = a.leap, prog = min(1, (ctx.tickIdx - lp.startTick + 1) / max(1, lp.ticks));
        ctx.setCx(a, lp.cx0 + (lp.cx1 - lp.cx0) * prog);
        a.y = -round(lp.peak * sin(PI * prog));
        if (prog >= 1) {
          a.leap = null; a.y = 0;
          const holder = lp.landOnto ? ctx.getEnt(lp.landOnto) : null;
          if (holder && !holder.dragging && ctx.getTowerMembers(holder.id).length < ctx.maxTowerDepth()) {
            a.stackedOn = holder.id; a.perchUntil = now + 7200; ctx.syncStack();
          } else ctx.enforceGroundSeparation(a.workPinX !== null ? a.id : null);
        } else ctx.syncStack();
      }

      let pose = a.leap ? 'spinHop' : resolvePoseFor(a, now);
      if (pose === 'walk' && !a.dragging && !a.stackedOn && !a.leap && now < a.overrideUntil && !ctx.reducedMotion && a.walkStepTick !== ctx.tickIdx) {
        a.walkStepTick = ctx.tickIdx;
        const { lo, hi } = ctx.entBounds(false);
        a.x = clamp(a.x + a.patrolDir * 1.5, lo, hi);
        if (a.x <= lo + 2 || a.x >= hi - 2) a.patrolDir *= -1;
        ctx.syncStack();
      }
      if (a.stackedOn && pose === 'idle' && abs(a.balRot) > 1.5) pose = 'balance';
      const hasRider = Boolean(ctx.findDirectRider(a.id));
      const effectivePose = hasRider && pose === 'idle' ? 'squash' : pose;
      const st = curSeqStep(a);
      const sqW = st ? (st[2] || 0) : 0, sqH = st ? (st[3] || 0) : (hasRider && pose !== 'idle' ? -1 : 0);
      const liftPx = st && st[4] && !ctx.reducedMotion ? st[4] * PX : 0;
      const sulkJitter = effectivePose === 'sulk' && !ctx.reducedMotion ? (ctx.tickIdx % 4 < 2 ? 0 : -PX) : 0;
      const tyPx = round((liftPx + sulkJitter) / PX) * PX;

      const sym = a.sym && now < a.symUntil ? a.sym
        : ((effectivePose === 'write' || effectivePose === 'tilt') && isWorkingActor(a, now) && ctx.awaitingDecision) ? 'q'
        : (effectivePose === 'sleep' || effectivePose === 'loaf') ? sleepSymFor(a)
        : effectivePose === 'angry' ? 'vein' : null;
      const localTick = effectivePose === 'write' ? (ctx.streamTier >= 3 ? ctx.tickIdx : floor(ctx.tickIdx / 2)) : ctx.tickIdx;
      const fx = updateIdleFx(a, effectivePose), ftk = ctx.tickIdx - a.forceTwitchStart;
      const earTwitch = (ftk >= 0 && ftk < 4 && ftk !== 2 ? a.forceTwitchSide : null) || fx.earTwitch;
      const crystalOn = a.kind === 'clawd' && ctx.orchestrator && !hasRider;
      const cBob = !ctx.reducedMotion && floor(ctx.tickIdx / 6) % 2 === 1;
      const noShadow = a.dragging || a.y < -2 || Boolean(a.stackedOn), flip = Boolean(a.mirror);

      const layers = K.buildClipLayers(a.kind, effectivePose, localTick, {
        clipTick: max(0, ctx.tickIdx - a.clipStartTick),
        sym, blinkStage: fx.blinkStage, breath: fx.breath, earTwitch, clawSnap: fx.clawSnap,
        clipParam: a.clipParam, reduced: ctx.reducedMotion, crystal: crystalOn, crystalBob: cBob,
        eyeScan: a.eyeScan, noShadow, dir: a.faceDir || (a.vx < 0 || a.patrolDir < 0 ? 'left' : 'right'),
      });

      const isChroma = a.kind === 'cat' && ctx.prismaticCoat;
      if (isChroma && !ctx.reducedMotion && (a.dragging || a.leap || a.y < -3)) ctx.spawnChromaBurst(ctx.entCx(a), ctx.footYOf(a) - 6, 1, true);
      const phaseBucket = isChroma ? round(ctx.chromaPhase * 12) : 0, earSpark = isChroma ? floor(ctx.tickIdx / 2) % 10 : -1;
      const [bLv, bDir] = evalRimQuantized(a);
      const hL = K.evalActorHabLight(ctx.entCx(a), a.stackedOn ? ctx.footYOf(a) : (a.y || 0), ctx.stageW, ctx.curHabMode, dark, 'follow');
      const rl = ctx.rimLight;
      const tintState = `${isChroma ? `c${phaseBucket}_${earSpark}` : '0'}|r${bLv}_${bDir}_${rl.tone}_${rl.dark ? 1 : 0}|h${hL.lv}_${hL.dir}_${hL.tone}_${dark ? 1 : 0}`;
      const cw = a.canvas.width, ch = a.canvas.height;
      const sig = K.computeLayersSignature(layers, { mirror: flip, tyPx, sqW, sqH, tintState, cw, ch });

      if (a.lastRender.sig === sig) ctx.perfStats.canvasSkips++;
      else {
        a.lastRender.sig = sig; a.lastRender.cw = cw; a.lastRender.ch = ch;
        const colorResolver = isChroma ? (c, gx, gy, pal) => (c === '#' ? K.evalChromaColorAt(gx, gy, ctx.chromaPhase, false) : c === 's' ? K.evalChromaColorAt(gx, gy, ctx.chromaPhase, true) : pal[c]) : null;
        const overlayPainter = isChroma && (earSpark < 3 || (earSpark >= 5 && earSpark < 8))
          ? (c2, oxG, oyG, pxS) => { c2.fillStyle = '#ffffff'; c2.fillRect((oxG + (earSpark < 3 ? 2 : 13)) * pxS, (oyG - 3) * pxS, pxS, pxS); }
          : null;
        const rimPainter = K.makeDualRimPainter(bLv, bDir, rl.tone, rl.dark, hL.lv, hL.dir, hL.tone, dark);
        K.paintPixelCanvas(a.canvas, ctx.dpr, OX, OY, PX, DATA.PALETTES[a.kind], layers, {
          ctx: a._ctx, mirror: flip, tyPx, sqW, sqH, colorResolver, overlayPainter, rimPainter,
        });
        ctx.perfStats.canvasDraws++;
      }
      applyActorTransform(a);
    }

    if (ctx.miniGroupEl && ctx.miniGroupEl.style) ctx.miniGroupEl.style.display = ctx.miniPileEnabled ? 'block' : 'none';
    if (ctx.miniPileEnabled) {
      const { lo: cMin, hi: cMax } = ctx.entBounds(true);
      for (let idx = 0; idx < ctx.miniCrabs.length; idx++) {
        const mc = ctx.miniCrabs[idx];
        if (!mc.canvas || !mc.canvas.width) continue;
        if (mc.stackedOn && mc.perchUntil > 0 && now >= mc.perchUntil && !mc.dragging) {
          mc.perchUntil = 0; const py = ctx.footYOf(mc); mc.stackedOn = null; mc.y = py;
          ctx.startEntityBallistic(mc, (idx % 2 === 0 ? -1 : 1) * 2.6, -3.5, { noSnap: true });
        }
        if (mc.leap && !mc.dragging) {
          const lp = mc.leap, prog = min(1, (ctx.tickIdx - lp.startTick + 1) / max(1, lp.ticks));
          ctx.setCx(mc, lp.cx0 + (lp.cx1 - lp.cx0) * prog);
          mc.y = -round(lp.peak * sin(PI * prog));
          if (prog >= 1) {
            mc.leap = null; mc.y = 0;
            const holder = lp.landOnto ? ctx.getEnt(lp.landOnto) : null;
            if (holder && !holder.dragging && ctx.getTowerMembers(holder.id).length < ctx.maxTowerDepth()) {
              mc.stackedOn = holder.id; mc.perchUntil = now + 7000; ctx.syncStack();
            } else ctx.enforceGroundSeparation();
          }
        }
        const anim = DATA.MINI_ANIM_FRAMES[mc.id], moving = !ctx.reducedMotion && !ctx.dozing && ctx.yieldMode !== 'peek';
        const cycle = (ctx.tickIdx + idx * 7) % 24, isTrick = moving && !mc.stackedOn && cycle >= 18;
        const inBump = moving && ctx.tickIdx < mc.bumpUntilTick, inHop = moving && ctx.tickIdx < mc.passHopUntilTick;
        let spr = mc.dragging ? (ctx.tickIdx % 2 === 0 ? anim.walkB : DATA.MINI_SPRITES[mc.id])
          : mc.leap || inBump || (isTrick && !inHop) || (mc.stackedOn && cycle >= 20) ? anim.trick
          : !mc.stackedOn && moving && ctx.tickIdx % 4 >= 2 ? anim.walkB : DATA.MINI_SPRITES[mc.id];
        if (ctx.tickIdx >= mc.nextBlink) { mc.blinkAt = ctx.tickIdx; mc.nextBlink = ctx.tickIdx + 28 + floor(random() * 45); }
        if (!mc.dragging && ctx.tickIdx - mc.blinkAt >= 0 && ctx.tickIdx - mc.blinkAt < 2 && !isTrick) {
          spr = { ...spr, rows: spr.rows.map((r) => (r.indexOf('o') >= 0 ? r.replace(/o/g, '#') : r)) };
        }
        const ty = !mc.dragging && !mc.stackedOn && !mc.leap ? (inHop ? -3 : inBump ? -2 : 0) : 0;
        const flipM = Boolean(moving && mc.dir < 0);
        const sigM = K.computeLayersSignature([spr], { mirror: flipM, tyPx: ty, cw: mc.canvas.width, ch: mc.canvas.height });
        if (mc.lastSig !== sigM) {
          mc.lastSig = sigM;
          K.paintPixelCanvas(mc.canvas, ctx.dpr, 2, 5, 2, DATA.PALETTES[mc.id], [spr], { ctx: mc._ctx, mirror: flipM, tyPx: ty });
        }
        const tx = mc.stackedOn && !mc.dragging ? ctx.entCx(ctx.getTowerRoot(mc.id) || mc) - 32 : clamp(isFin(mc.px) ? mc.px : mc.x, cMin, cMax);
        const tyDom = mc.stackedOn && !mc.dragging ? ctx.footYOf(mc) + (ctx.yieldMode === 'peek' ? PEEK_Y : 0) : (mc.y || 0) + (ctx.yieldMode === 'peek' && !mc.dragging ? MINI_PEEK_Y : 0);
        const tz = ctx.yieldMode === 'peek' ? '8' : mc.dragging ? '39' : mc.stackedOn ? String(24 + ctx.getStackDepth(mc.id) * 2) : '24';
        applyMiniTransform(mc, tx, tyDom, tz, mc.dragging || mc.ballisticActive ? mc.rot : 0);
      }
    }
  }

  function reclaimStageVram() {
    if (ctx.vramReclaimed) return;
    ctx.vramReclaimed = true;
    ctx.releaseFxCanvas();
    for (const a of ctx.activeMains()) {
      if (a.canvas) a.canvas.width = a.canvas.height = 0;
      a.lastRender.sig = ''; a.lastRender.cw = a.lastRender.ch = 0;
    }
    for (const mc of ctx.miniCrabs) { if (mc.canvas) mc.canvas.width = mc.canvas.height = 0; mc.lastSig = ''; }
  }

  function restoreStageVram() {
    if (!ctx.host) return;
    ctx.dpr = ctx.readDpr(); ctx.vramReclaimed = false; ctx.lastHabitatKey = '';
    for (const a of ctx.activeMains()) {
      if (a.canvas) { a.canvas.width = round(CANVAS_W * ctx.dpr); a.canvas.height = round(CANVAS_H * ctx.dpr); }
      a.lastRender.sig = '';
    }
    for (const mc of ctx.miniCrabs) {
      if (mc.canvas && ctx.miniPileEnabled) { mc.canvas.width = round(40 * ctx.dpr); mc.canvas.height = round(32 * ctx.dpr); }
      mc.lastSig = '';
    }
  }

  function wakeFromDoze() {
    ctx.lastActivityAt = shared.now();
    if (!ctx.dozing) return;
    ctx.dozing = false; ctx.dozeAt = 0;
    ctx.activeMains().forEach((a, idx) => {
      const go = () => { if (!ctx.dozing && ctx.actors[a.id] === a && !isWorkingActor(a)) startClip(a, a.kind === 'whale' ? 'whaleSpout' : 'stretch', 1100); };
      if (!idx) go(); else shared.setTimeout(go, 180 * idx);
    });
    ensureLoops();
  }

  function runSlashTheater(slashCmd) {
    const spec = K.resolveSlashTheaterSpec(slashCmd);
    if (!spec) return false;
    const now = shared.now(), mains = ctx.activeMains();
    if (spec.habitatOverride === 'hourglass' && spec.scheduleWatchMs) {
      ctx.scheduleWatchUntil = Date.now() + spec.scheduleWatchMs;
      renderHabitatProp(true);
    }
    if (spec.miniWaveGather) ctx.crabsWave();
    const lead = leaderActor() || mains[0];
    if (!lead) return true;
    if (spec.allActors) {
      for (const a of mains) {
        const pose = (spec.poseBySpecies && spec.poseBySpecies[a.kind]) || spec.workerSteps[0]?.pose || 'salute';
        startClip(a, pose, spec.durationMs, { mirror: Array.isArray(spec.mirrorSpecies) && spec.mirrorSpecies.includes(a.kind), action: spec.id });
      }
    } else {
      for (const st of spec.workerSteps) {
        const runW = () => {
          startClip(lead, st.pose, st.durationMs, { sym: st.sym, action: spec.id });
          if (spec.chromaBurst) ctx.spawnChromaBurst(ctx.entCx(lead), ctx.footYOf(lead) - 16, spec.chromaBurst, false);
          if (spec.hop && !lead.stackedOn) ctx.playSeq(lead, ctx.hopSteps(st.pose));
        };
        if (!st.atMs) runW(); else shared.setTimeout(runW, st.atMs);
      }
      for (const p of mains) {
        if (p === lead) continue;
        for (const pst of spec.partnerSteps) {
          const runP = () => startClip(p, pst.pose, pst.durationMs, { face: pst.faceLeader ? (lead.x >= p.x ? 'right' : 'left') : undefined, rot: pst.rot || 0, sym: pst.sym, param: pst.param });
          if (!pst.atMs) runP(); else shared.setTimeout(runP, pst.atMs);
        }
      }
    }
    ctx.recordBond('slash_theater', lead.kind, Date.now());
    renderAllFrames(now);
    return true;
  }

  function runCampHandoff(prevCamp, nextCamp) {
    const now = shared.now();
    if (now - ctx.lastHandoffAt < 450 || isStreamActive(now)) return;
    ctx.lastHandoffAt = now;
    const newLead = actorForCamp(nextCamp) || leaderActor();
    const oldLead = (prevCamp && actorForCamp(prevCamp)) || ctx.activeMains().find((a) => a !== newLead);
    if (!newLead) return;
    const { maxX } = ctx.stageBoundsX(), b = ctx.entBounds(false), leaderX = clamp(maxX - 70, b.lo, b.hi);
    if (oldLead && oldLead !== newLead && !oldLead.dragging && !oldLead.stackedOn && !newLead.dragging && !newLead.stackedOn) {
      const oldX = oldLead.x, newX = newLead.x;
      newLead.leap = { cx0: newX + 48, cx1: leaderX + 48, peak: 22, startTick: ctx.tickIdx, ticks: 5, landOnto: null };
      oldLead.leap = { cx0: oldX + 48, cx1: ctx.clampActorX(min(newX, leaderX - 56)) + 48, peak: 18, startTick: ctx.tickIdx, ticks: 5, landOnto: null };
      startClip(newLead, 'salute', 950, { sym: 'spark', action: 'handoff' });
      startClip(oldLead, 'lookNod', 1000, { face: 'right', param: 3 });
    } else {
      ctx.computeRestPositions(false);
      ctx.playSeq(newLead, ctx.hopSteps('salute'));
      startClip(newLead, 'salute', 850, { sym: 'spark', action: 'handoff' });
    }
    ctx.crabsWave();
    ctx.recordBond('camp_handoff', newLead.kind);
    renderAllFrames(now);
  }

  function scheduleIdleTheater() {
    if (ctx.theaterTimer) { shared.clearTimeout(ctx.theaterTimer); ctx.theaterTimer = 0; }
    if (!ctx.active || ctx.ecoPaused || ctx.dozing || ctx.reducedMotion || shared.isHidden() || !ctx.anchorVisible) return;
    ctx.theaterTimer = shared.setTimeout(() => {
      ctx.theaterTimer = 0;
      if (!ctx.active || ctx.ecoPaused || ctx.dozing || ctx.reducedMotion || shared.isHidden() || isStreamActive() || ctx.yieldMode !== 'none') {
        scheduleIdleTheater(); return;
      }
      const now = shared.now(), mains = ctx.activeMains().filter((a) => !a.dragging && !a.stackedOn && (!a.overridePose || now >= a.overrideUntil));
      if (mains.length) {
        if (ctx.miniPileEnabled && random() < 0.16 && ctx.runCrabRide()) renderAllFrames(now);
        else if (mains.length >= 2 && random() < 0.28) {
          const a = mains[0], b = mains[1], face = b.x >= a.x ? 'right' : 'left';
          startClip(a, 'chatGreet', 2200, { sym: 'heart', mirror: face === 'left' });
          startClip(b, 'lookNod', 2200, { face: face === 'right' ? 'left' : 'right', param: 4, sym: 'note' });
          if (ctx.miniPileEnabled) ctx.crabsWave();
          ctx.recordBond('duet', [a.kind, b.kind]);
        } else {
          const target = mains[ctx.theaterCursor++ % mains.length];
          const pick = random() < 0.05
            ? { pose: DATA.DAILY_THEATER_POOL.easterEggs[floor(random() * DATA.DAILY_THEATER_POOL.easterEggs.length)], durationMs: 3400 }
            : K.pickDailyVignette(target.kind, isLateNight());
          startClip(target, pick.pose, pick.durationMs, { patrolDir: random() < 0.5 ? -1 : 1 });
        }
      }
      scheduleIdleTheater();
    }, 5200 + floor(random() * 2400));
  }

  function onHeartbeat() {
    ctx.tickTimer = 0;
    if (!ctx.active || ctx.ecoPaused || !ctx.anchorVisible || shared.isHidden()) return;
    const now = shared.now();
    ctx.tickIdx += 1;
    for (const a of ctx.activeMains()) advanceActorSeq(a);
    updateBalance();
    if (ctx.miniPileEnabled && !ctx.reducedMotion && !ctx.dozing && ctx.yieldMode !== 'peek') {
      const { lo, hi } = ctx.entBounds(true);
      const freeCrabs = ctx.miniCrabs.filter((m) => !m.dragging && !m.ballisticActive && !m.stackedOn && !m.leap && m.y === 0);
      if (K.stepMiniCrabCorridor(freeCrabs, lo, hi, ctx.tickIdx, ctx.crabPairCounts).length) ctx.recordBond('mini_crabs', 'clawd');
    }
    if (isStreamActive(now)) { ctx.lastActivityAt = now; if (ctx.dozing) { ctx.dozing = false; ctx.dozeAt = 0; } }
    else if (!ctx.dozing && ctx.lastActivityAt > 0 && now - ctx.lastActivityAt > (isLateNight() ? DOZE_NIGHT_MS : DOZE_DAY_MS)) { ctx.dozing = true; ctx.dozeAt = now; }
    renderAllFrames(now);
    scheduleNextHeartbeat(now);
  }

  function scheduleNextHeartbeat(now = shared.now()) {
    if (ctx.tickTimer) { shared.clearTimeout(ctx.tickTimer); ctx.tickTimer = 0; }
    if (!ctx.active || ctx.ecoPaused || !ctx.anchorVisible || shared.isHidden()) return;
    const quiet = ctx.dozing && !isStreamActive(now) && ctx.dozeAt > 0 && now - ctx.dozeAt > 12000 && !ctx.activeMains().some((a) => a.dragging || a.ballisticActive || a.seq);
    if (quiet) return;
    ctx.tickTimer = shared.setTimeout(onHeartbeat, ctx.dozing && !isStreamActive(now) ? DOZE_TICK : TICK);
  }

  function ensureLoops() {
    if (!ctx.active || ctx.ecoPaused || !ctx.anchorVisible || shared.isHidden()) return;
    if (ctx.vramReclaimed) restoreStageVram();
    if (!ctx.tickTimer) scheduleNextHeartbeat();
    if (!ctx.theaterTimer && !ctx.dozing && !ctx.reducedMotion) scheduleIdleTheater();
    if (!ctx.initRaf) ctx.initRaf = shared.requestAnimationFrame((ts) => { ctx.initRaf = 0; renderAllFrames(ts || shared.now()); });
  }

  function pauseAllLoops(reclaim = false) {
    if (ctx.tickTimer) { shared.clearTimeout(ctx.tickTimer); ctx.tickTimer = 0; }
    if (ctx.theaterTimer) { shared.clearTimeout(ctx.theaterTimer); ctx.theaterTimer = 0; }
    if (ctx.hopAttrTimer) { shared.clearTimeout(ctx.hopAttrTimer); ctx.hopAttrTimer = 0; }
    if (ctx.physRaf) { shared.cancelAnimationFrame(ctx.physRaf); ctx.physRaf = 0; }
    if (ctx.initRaf) { shared.cancelAnimationFrame(ctx.initRaf); ctx.initRaf = 0; }
    ctx.lastPhysMs = 0;
    if (reclaim) reclaimStageVram();
  }

  function ensureBusConnection(ctxBus) {
    const win = shared.getWin();
    let bus = ctxBus || (win && win.__orcaPrismBus);
    if (!bus || !isFn(bus.on) || !isFn(bus.emit)) {
      const map = new Map();
      bus = {
        state: { activeCamp: 'gemini', campKnown: true, workingCamps: [], streaming: false, streamTier: 2, orchestrator: false, phase: 'idle', awaitingDecision: false, hasError: false, isEmptyConversation: true, rimLight: { on: false, x: -9999, y: -9999, strength: 0, tone: 'default', dark: true } },
        on(ev, fn) { if (!map.has(ev)) map.set(ev, new Set()); map.get(ev).add(fn); return () => map.get(ev)?.delete(fn); },
        emit(ev, p) { for (const fn of [...(map.get(ev) || [])]) { try { fn(p); } catch (_) {} } },
      };
      if (win) win.__orcaPrismBus = bus;
    }
    if (ctx.busRef === bus && ctx.busUnsubs.length) return;
    ctx.busUnsubs.forEach((u) => { try { u(); } catch (_) {} });
    ctx.busUnsubs = []; ctx.busRef = bus;

    const pull = () => {
      const s = bus.state || {};
      if (s.activeCamp) ctx.activeCamp = s.activeCamp;
      if (typeof s.campKnown === 'boolean') ctx.campKnown = s.campKnown;
      ctx.streamTier = Number(s.streamTier) || 2;
      ctx.orchestrator = Boolean(s.orchestrator);
      ctx.awaitingDecision = Boolean(s.awaitingDecision);
      const prev = ctx.streaming;
      ctx.streaming = Boolean(s.streaming);
      ctx.workingCampSet = new Set(Array.isArray(s.workingCamps) ? s.workingCamps : []);
      if (s.rimLight && typeof s.rimLight === 'object') ctx.rimLight = s.rimLight;
      if (prev && !ctx.streaming && shared.now() >= ctx.sendWorkingUntil) clearWorkPins();
    };
    pull();

    ctx.busUnsubs.push(bus.on('camp-change', (p) => {
      const prev = p?.prevCamp || ctx.activeCamp;
      if (p?.nextCamp) ctx.activeCamp = p.nextCamp;
      if (typeof p?.campKnown === 'boolean') ctx.campKnown = p.campKnown;
      if (!isStreamActive() && ctx.campKnown) runCampHandoff(prev, ctx.activeCamp);
    }));
    ctx.busUnsubs.push(bus.on('effort-change', (p) => {
      const prev = ctx.streamTier;
      ctx.streamTier = Number(p?.streamTier) || K.resolveEffortStreamTier(p?.label);
      if (ctx.streamTier >= 3 && prev < 3 && !isStreamActive()) { const lead = leaderActor(); if (lead) startClip(lead, 'slashBoost', 1500, { sym: 'spark', action: 'boost' }); }
      renderAllFrames();
    }));
    ctx.busUnsubs.push(bus.on('typing', (p) => {
      wakeFromDoze();
      if (isStreamActive() || !ctx.campKnown) return;
      const lead = leaderActor();
      if (!lead || lead.dragging) return;
      const k = p?.kind || 'char';
      if (k === 'question') { startClip(lead, 'tilt', 900, { rot: -9, sym: 'q' }); ctx.recordBond('typing_punct', lead.kind); }
      else if (k === 'bang') { startClip(lead, 'wow', 800, { sym: 'bang' }); ctx.recordBond('typing_punct', lead.kind); }
      else if (k === 'pause') {
        lead.eyeScan = -1;
        shared.setTimeout(() => { if (ctx.active) { lead.eyeScan = 1; renderAllFrames(); } }, 220);
        shared.setTimeout(() => { if (ctx.active) { lead.eyeScan = 0; renderAllFrames(); } }, 680);
      } else { startClip(lead, 'write', 900, { sym: 'note', face: 'left' }); if (ctx.holidaySnow) ctx.spawnSnowflakes(2); }
      renderAllFrames();
    }));
    ctx.busUnsubs.push(bus.on('send', (p) => {
      pull();
      wakeFromDoze();
      if (p?.camp) ctx.activeCamp = p.camp;
      if (typeof p?.campKnown === 'boolean') ctx.campKnown = p.campKnown;
      if (p?.slashCmd && runSlashTheater(p.slashCmd)) return;
      const now = shared.now();
      if (ctx.campKnown !== false) {
        const target = actorForCamp(ctx.activeCamp) || leaderActor();
        ctx.optimisticCamp = ctx.activeCamp; ctx.sendWorkingUntil = now + 2200;
        if (target) {
          startClip(target, 'salute', 650, { sym: 'spark', action: 'salute' });
          for (const other of ctx.activeMains()) if (other !== target && !other.dragging) startClip(other, 'lookNod', 550, { face: target.x >= other.x ? 'right' : 'left', param: 2, sym: other.kind === 'cat' ? 'heart' : 'note' });
          ctx.recordBond('send_salute', target.kind);
        }
      } else { const lead = leaderActor(); if (lead) startClip(lead, 'lookNod', 650, { sym: 'spark', param: 2 }); }
      renderAllFrames(now);
    }));
    ctx.busUnsubs.push(bus.on('activity-change', () => {
      const was = isStreamActive(); pull(); if (was && !isStreamActive()) clearWorkPins(); ensureLoops(); renderAllFrames();
    }));
    ctx.busUnsubs.push(bus.on('awaiting-decision', (p) => { ctx.awaitingDecision = Boolean(p?.active ?? bus.state?.awaitingDecision); renderAllFrames(); }));
    ctx.busUnsubs.push(bus.on('user-stop', () => {
      ctx.streaming = false; ctx.workingCampSet.clear(); ctx.sendWorkingUntil = 0; ctx.optimisticCamp = null; ctx.awaitingDecision = false;
      clearWorkPins();
      const now = shared.now();
      for (const a of ctx.activeMains()) {
        a.seq = null; a.seqThen = null; a.overridePose = null; a.overrideUntil = 0;
        a.action = 'idle'; a.actionUntil = 0; a.sym = ''; a.symUntil = 0;
        a.awakeUntil = max(a.awakeUntil || 0, now + 6000);
      }
      scheduleIdleTheater(); ctx.computeRestPositions(false); renderAllFrames(now);
    }));
    ctx.busUnsubs.push(bus.on('stream-error', (p) => {
      ctx.sendWorkingUntil = 0;
      const target = actorForCamp(p?.camp || ctx.activeCamp) || leaderActor();
      if (target) {
        startClip(target, 'worry', 1800, { sym: 'sweat', action: 'worry' });
        for (const other of ctx.activeMains()) if (other !== target && !other.dragging) startClip(other, 'gaze', 950, { face: target.x < other.x ? 'left' : 'right', sym: 'q' });
      }
      renderAllFrames();
    }));
    ctx.busUnsubs.push(bus.on('aura-complete', (p) => {
      ctx.streaming = false; ctx.workingCampSet.clear(); ctx.sendWorkingUntil = 0; ctx.optimisticCamp = null; ctx.awaitingDecision = false;
      clearWorkPins();
      const now = shared.now(), hero = actorForCamp(p?.camp || ctx.activeCamp) || leaderActor();
      for (const a of ctx.activeMains()) {
        a.awakeUntil = now + 15000;
        if (a === hero) {
          const cPose = a.kind === 'dragon' ? 'dragonFlame' : a.kind === 'whale' ? 'whaleSpout' : a.kind === 'cat' ? 'spinHop' : 'cheer';
          startClip(a, cPose, 2200, { sym: a.kind === 'dragon' ? 'spark' : 'heart', action: cPose });
          if (!a.stackedOn && a.kind !== 'whale') ctx.playSeq(a, ctx.hopSteps(cPose));
          if (a.kind === 'cat') ctx.spawnChromaBurst(ctx.entCx(a), ctx.footYOf(a) - 14, 12, false);
        } else if (!a.dragging) startClip(a, 'cheer', 1700, { sym: 'spark', action: 'cheer' });
      }
      ctx.crabsWave();
      if (hero) ctx.recordBond('task_complete', hero.kind);
      ctx.computeRestPositions(false); renderAllFrames(now);
    }));
    ctx.busUnsubs.push(bus.on('ripple', (p) => {
      wakeFromDoze();
      const tx = (Number(p?.clientX) || (ctx.stageLeft + ctx.stageW * 0.5)) - ctx.stageLeft;
      const free = ctx.activeMains().filter((a) => !a.dragging && !isWorkingActor(a));
      if (!free.length) return;
      free.sort((u, v) => abs(ctx.entCx(u) - tx) - abs(ctx.entCx(v) - tx));
      const pet = free[0];
      pet.forceTwitchStart = ctx.tickIdx; pet.forceTwitchSide = tx < ctx.entCx(pet) ? 'L' : 'R';
      startClip(pet, 'lookNod', 1100, { face: tx < ctx.entCx(pet) ? 'left' : 'right', param: 2, sym: 'spark' });
      ctx.recordBond('matrix_ripple', pet.kind); renderAllFrames();
    }));
    ctx.busUnsubs.push(bus.on('rim-light', (p) => { if (p && typeof p === 'object') ctx.rimLight = p; renderAllFrames(); }));
  }

  Object.assign(ctx, {
    actorForCamp, leaderActor, isStreamActive, isWorkingActor, isActorSleepingPose, clearWorkPins,
    startClip, resolvePoseFor, renderHabitatProp, renderAllFrames, reclaimStageVram, restoreStageVram,
    wakeFromDoze, runSlashTheater, runCampHandoff, ensureLoops, pauseAllLoops, ensureBusConnection,
  });
}
