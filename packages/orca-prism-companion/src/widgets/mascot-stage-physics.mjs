// Mascot Stage 5-Tier Mixed Stacking, Ballistics, Gravity Settle, WorkPinX & Pointer/Poke/Feed Physics
// Self-contained attachMascotStagePhysics(ctx) serialized into the browser widget bundle.

export function attachMascotStagePhysics(ctx) {
  const { max, min, round, abs, floor, sin, cos, PI, random, hypot } = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v));
  const isFin = Number.isFinite;
  const isFn = (v) => typeof v === 'function';
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const { shared, DATA, K } = ctx;
  const ACTION_ALIAS = { clawd: 'dance', cat: 'chroma', dragon: 'spin', whale: 'howl' };

  const getEnt = (id) => (hasOwn(ctx.actors, id) ? ctx.actors[id] : ctx.miniById.get(id) || null);
  const isMini = (e) => Boolean(e && e.kind === 'mini');
  const entHalfW = (e) => (isMini(e) ? 13 : 22);
  const activeMains = () => ctx.activeIds.map((id) => ctx.actors[id]).filter(Boolean);
  const allEnts = () => (ctx.miniPileEnabled ? [...activeMains(), ...ctx.miniCrabs] : activeMains());
  const maxTowerDepth = () => min(5, max(2, activeMains().length + (ctx.miniPileEnabled ? ctx.miniCrabs.length : 0)));

  const stageBoundsX = (w = ctx.stageW) => ({ minX: 10, maxX: max(86, w - 48) });
  const entBounds = (mini, w = ctx.stageW) => {
    const { minX, maxX } = stageBoundsX(w), hw = mini ? 13 : 22, off = mini ? 32 : 48, lo = minX + hw - off;
    return { lo, hi: max(lo, maxX - hw - off) };
  };
  const clampActorX = (x) => { const b = entBounds(false); return clamp(x, b.lo, b.hi); };
  const entCx = (e) => (isMini(e) ? 12 + (isFin(e.px) ? e.px : e.x) + 20 : e.x + 48);
  const setCx = (e, cx) => {
    const { minX, maxX } = stageBoundsX(), hw = entHalfW(e), c = clamp(cx, minX + hw, maxX - hw);
    if (isMini(e)) e.px = c - 32; else e.x = c - 48;
  };

  function findDirectRider(holderId) {
    const list = allEnts();
    for (let i = 0; i < list.length; i++) if (list[i].stackedOn === holderId) return list[i];
    return null;
  }
  function walkStack(id) {
    let d = 0, cur = getEnt(id);
    const seen = new Set();
    while (cur && cur.stackedOn && !seen.has(cur.id)) {
      seen.add(cur.id);
      const base = getEnt(cur.stackedOn);
      if (!base) break;
      d++; cur = base;
    }
    return { root: cur, depth: d };
  }
  const getStackDepth = (id) => walkStack(id).depth;
  const getTowerRoot = (id) => walkStack(id).root;

  function getTowerMembers(anyId) {
    const root = getTowerRoot(anyId);
    if (!root) return [];
    const chain = [root.id], seen = new Set(chain);
    let curId = root.id;
    while (true) {
      const next = findDirectRider(curId);
      if (!next || seen.has(next.id)) break;
      seen.add(next.id); chain.push(next.id); curId = next.id;
    }
    return chain;
  }

  function footYOf(ent) {
    if (!ent) return 0;
    if (ent.stackedOn) {
      const seen = new Set([ent.id]);
      let cur = ent, yAcc = 0;
      while (cur && cur.stackedOn && !seen.has(cur.stackedOn)) {
        seen.add(cur.stackedOn);
        const base = getEnt(cur.stackedOn);
        if (!base) break;
        yAcc -= K.mountStepH(base, cur); cur = base;
      }
      return (cur ? cur.y || 0 : 0) + yAcc;
    }
    return ent.y || 0;
  }

  function syncStack() {
    for (const root of allEnts()) {
      if (root.stackedOn) continue;
      const chain = getTowerMembers(root.id);
      if (chain.length < 2) continue;
      const rootCx = entCx(root);
      let yCur = root.y || 0;
      for (let i = 1; i < chain.length; i++) {
        const prev = getEnt(chain[i - 1]), rider = getEnt(chain[i]);
        if (!rider || rider.dragging) break;
        yCur -= K.mountStepH(prev, rider);
        setCx(rider, rootCx);
        rider.y = yCur;
      }
    }
  }

  function enforceGroundSeparation(lockedId = null) {
    const { minX, maxX } = stageBoundsX(), ground = [];
    for (const e of allEnts()) {
      if (e.stackedOn || e.dragging || e.ballisticActive || (e.y || 0) < -3 || e.leap) continue;
      if (isMini(e) && e.act && e.act.type === 'ride') continue;
      ground.push({ id: e.id, ent: e, cx: entCx(e), halfW: entHalfW(e), locked: e.id === lockedId });
    }
    if (ground.length >= 2) {
      K.resolveGroundSeparation(ground, minX, maxX, 6);
      for (let i = 0; i < ground.length; i++) if (!ground[i].locked) setCx(ground[i].ent, ground[i].cx);
    }
    syncStack();
  }

  const hopSteps = (airPose = 'happy') => [['squash', 1, 1.2, 0.8, 0], ['stretch', 1, 0.86, 1.18, -2], [airPose, 2, 0, 0, -4], ['flat', 1, 1.6, 0.52, 0]];
  const landingSteps = (heavy = true) => heavy
    ? [['flat', 2, 1.6, 0.52, 0], ['stretch', 1, 0.88, 1.14, -1], ['squash', 1, 1.14, 0.88, 0]]
    : [['squash', 1, 1.2, 0.8, 0], ['idle', 1, 0, 0, 0]];

  function playSeq(a, steps, then = null) {
    if (!a || isMini(a) || !Array.isArray(steps) || !steps.length) { if (then) then(); return; }
    a.seq = steps; a.seqIdx = 0; a.seqRem = max(1, steps[0][1] || 1); a.seqThen = then;
  }

  function rstEnt(ent, opts = {}) {
    if (!ent) return;
    if (!opts.keepFly) ent.flying += 1;
    if (!opts.keepBallistic) { ent.ballisticActive = false; ent.settleTargetId = undefined; }
    ent.leap = null;
    if (!opts.keepVel) ent.vx = ent.vy = 0;
    ent.rot = 0;
    if (isMini(ent)) { if (!opts.keepAct) ent.act = null; return; }
    if (!opts.keepPose) { ent.overridePose = null; ent.overrideUntil = 0; }
    ent.overrideRot = ent.balRot = 0;
    if (!opts.keepMirror) ent.mirror = false;
    ent.faceDir = ent.clipParam = null;
    if (!opts.keepSeq) { ent.seq = null; ent.seqThen = null; }
  }

  function computeRestPositions(movePinned = false) {
    const mains = activeMains();
    if (!mains.length) return;
    const { minX, maxX } = stageBoundsX(), b = entBounds(false);
    const leaderX = clamp(maxX - 70, b.lo, b.hi);
    const lead = ctx.leaderActor() || mains[0];
    const others = mains.filter((m) => m !== lead);
    const step = others.length ? min(58, max(32, floor((leaderX - b.lo) / max(1, others.length)))) : 56;
    const applySlot = (a, slotX) => {
      if (a.dragging || a.ballisticActive || a.stackedOn || a.leap) return;
      if (!movePinned && a.workPinX !== null && isFin(a.workPinX)) { a.x = clampActorX(a.workPinX); return; }
      a.x = clampActorX(slotX);
    };
    applySlot(lead, leaderX);
    for (let i = 0; i < others.length; i++) applySlot(others[i], leaderX - step * (i + 1));
    if (minX < maxX) enforceGroundSeparation(lead.workPinX !== null ? lead.id : null);
  }

  function spawnChromaBurst(cx, cy, count = 12, gentle = false) {
    if (ctx.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      if (ctx.chromaSparks.length >= 48) ctx.chromaSparks.shift();
      const ang = gentle ? -PI * (0.25 + random() * 0.5) : (i / max(1, count)) * PI * 2 + (random() - 0.5) * 0.18;
      const spd = gentle ? 0.7 + random() * 0.9 : 2.1 + (i % 2) * 1.1 + random() * 0.6;
      ctx.chromaSparks.push({
        x: cx + (gentle ? (random() - 0.5) * 14 : 0), y: 30 + cy + (gentle ? -4 - random() * 8 : -12),
        vx: cos(ang) * spd, vy: sin(ang) * spd - 0.9, life: 0, maxLife: gentle ? 14 : 22,
        color: DATA.CHROMA_HEX[i % DATA.CHROMA_HEX.length], size: gentle ? 3 : i % 3 === 0 ? 4 : 3,
      });
    }
    ensurePhysicsRaf();
  }

  function spawnSnowflakes(count = 2) {
    if (!ctx.holidaySnow || ctx.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      if (ctx.snowflakes.length >= 32) ctx.snowflakes.shift();
      ctx.snowflakes.push({ x: 16 + random() * max(40, ctx.stageW - 32), y: -40 - random() * 12, vx: (random() - 0.5) * 0.45, vy: 0.55 + random() * 0.45, life: 0, maxLife: 140 });
    }
    ensurePhysicsRaf();
  }

  function crabsWave() {
    if (!ctx.miniPileEnabled) return;
    for (const mc of ctx.miniCrabs) {
      if (!mc.dragging && !mc.stackedOn) { mc.bumpUntilTick = ctx.tickIdx + 8; mc.passHopUntilTick = ctx.tickIdx + 5; }
    }
  }

  function scatterCrabsNear(impactCx) {
    if (!ctx.miniPileEnabled || ctx.reducedMotion) return;
    const { lo, hi } = entBounds(true);
    let hit = false;
    for (const mc of ctx.miniCrabs) {
      if (mc.dragging || mc.stackedOn) continue;
      const d = entCx(mc) - impactCx;
      if (abs(d) < 60) {
        const dir = d >= 0 ? 1 : -1;
        mc.dir = dir; mc.px = clamp((isFin(mc.px) ? mc.px : mc.x) + dir * 18, lo, hi);
        mc.passHopUntilTick = ctx.tickIdx + 5; hit = true;
      }
    }
    if (hit) ctx.recordBond('mini_crabs', 'clawd');
  }

  function runCrabRide() {
    if (!ctx.miniPileEnabled || ctx.reducedMotion) return false;
    const carrier = activeMains().find((a) => !a.dragging && !a.stackedOn && !ctx.isWorkingActor(a) && !findDirectRider(a.id));
    const rider = ctx.miniCrabs.find((m) => !m.dragging && !m.stackedOn && !m.ballisticActive && !m.leap);
    if (!carrier || !rider) return false;
    rider.leap = { cx0: entCx(rider), cx1: entCx(carrier), peak: 28, startTick: ctx.tickIdx, ticks: 5, landOnto: carrier.id };
    ctx.startClip(carrier, 'carry', 7200, { sym: 'note' });
    ctx.recordBond('mini_crabs', carrier.kind);
    return true;
  }

  function trySnapOntoTower(mover, now = shared.now()) {
    if (!mover || mover.dragging) return false;
    const moverChain = getTowerMembers(mover.id), maxD = maxTowerDepth(), mCx = entCx(mover), mFootY = mover.y || 0;
    const seenRoots = new Set(moverChain);
    for (const cand of allEnts()) {
      const root = getTowerRoot(cand.id);
      if (!root || seenRoots.has(root.id)) continue;
      seenRoots.add(root.id);
      if (root.dragging || root.ballisticActive || root.leap || (root.y || 0) < -4) continue;
      const baseChain = getTowerMembers(root.id);
      if (baseChain.length + moverChain.length > maxD) continue;
      const top = getEnt(baseChain[baseChain.length - 1]);
      if (!top || top.dragging || top.ballisticActive || top.leap) continue;
      const perchY = footYOf(top) - K.mountStepH(top, mover);
      if (abs(mCx - entCx(top)) <= 28 && mFootY >= perchY - 26 && mFootY <= perchY + 22) {
        rstEnt(mover, { keepFly: true });
        mover.stackedOn = top.id; mover.y = 0; mover.perchUntil = 0;
        syncStack();
        if (!isMini(mover)) {
          if (ctx.isWorkingActor(mover, now)) mover.workPinX = mover.x;
          ctx.startClip(mover, 'happy', 550, { sym: 'heart', action: 'stack' });
          playSeq(mover, [['happy', 1, 1.15, 0.88, -1]]);
        }
        ctx.recordBond('tower_stack', isMini(mover) ? (isMini(top) ? 'clawd' : top.kind) : mover.kind);
        return true;
      }
    }
    return false;
  }

  function startEntityBallistic(ent, vx0, vy0, bopts = {}) {
    if (!ent) return;
    const mini = isMini(ent);
    if (!mini && hypot(vx0, vy0) > 2.2) {
      const chain = getTowerMembers(ent.id), idx = chain.indexOf(ent.id);
      if (idx >= 0 && idx < chain.length - 1) {
        const riders = chain.slice(idx + 1).map(getEnt).filter(Boolean).map((r) => ({ r, fy: footYOf(r), cx: entCx(r) }));
        for (const s of riders) { s.r.stackedOn = null; s.r.perchUntil = 0; rstEnt(s.r, { keepFly: true }); s.r.y = s.fy; setCx(s.r, s.cx); }
        riders.forEach((s, i) => startEntityBallistic(s.r, (i % 2 === 0 ? -1 : 1) * (2.6 + i * 0.6), -3.6 - i * 0.4, { noSnap: true }));
      }
    }
    if (ctx.reducedMotion) {
      rstEnt(ent);
      if (bopts.noSnap || !trySnapOntoTower(ent)) {
        ent.y = 0;
        if (!mini && ctx.isWorkingActor(ent)) ent.workPinX = ent.x;
        enforceGroundSeparation(!mini && ent.workPinX !== null ? ent.id : null);
      }
      ctx.renderAllFrames();
      return;
    }
    const vLim = mini ? 14 : 18;
    rstEnt(ent, { keepFly: true, keepVel: true, keepBallistic: true });
    ent.vx = clamp(vx0, -vLim, vLim); ent.vy = clamp(vy0, -vLim, vLim);
    ent.bounces = 0; ent.noSnap = Boolean(bopts.noSnap); ent.scattered = false; ent.settleTargetId = undefined;
    ent.ballisticActive = true;
    if (!mini) { ent.overridePose = 'dangle'; ent.overrideUntil = shared.now() + 3000; }
    ensurePhysicsRaf();
  }

  function detachWithGravitySettle(pulledId) {
    const pulled = getEnt(pulledId);
    if (!pulled) return;
    const lowerHolderId = pulled.stackedOn || null, upperRider = findDirectRider(pulledId);
    if (upperRider) {
      const fy = footYOf(upperRider), cx = entCx(upperRider);
      upperRider.stackedOn = null; upperRider.perchUntil = 0;
      rstEnt(upperRider, { keepFly: true });
      setCx(upperRider, cx); upperRider.y = fy;
      if (ctx.reducedMotion) {
        const holder = lowerHolderId ? getEnt(lowerHolderId) : null;
        if (holder && !holder.dragging) { upperRider.stackedOn = holder.id; upperRider.y = 0; syncStack(); }
        else { upperRider.y = 0; enforceGroundSeparation(); }
      } else {
        upperRider.ballisticActive = true; upperRider.vx = 0; upperRider.vy = 0.65; upperRider.settleTargetId = lowerHolderId;
        ensurePhysicsRaf();
      }
    }
    pulled.stackedOn = null; pulled.perchUntil = 0;
  }

  function releaseFxCanvas() {
    const cv = ctx.fxCanvas;
    if (!cv) return;
    cv.width = cv.height = 0;
    if (cv.style) { cv.style.width = cv.style.height = '0px'; cv.style.display = 'none'; }
    ctx.fxCleared = true;
  }

  function stepAndPaintFxCanvas(k) {
    const cv = ctx.fxCanvas;
    if (!cv) return;
    const fxH = 120, wPx = round(ctx.stageW * ctx.dpr), hPx = round(fxH * ctx.dpr);
    if (ctx.fxCleared || cv.width !== wPx || cv.height !== hPx) {
      cv.width = wPx; cv.height = hPx;
      if (cv.style) { cv.style.width = `${ctx.stageW}px`; cv.style.height = `${fxH}px`; cv.style.display = 'block'; }
      ctx.fxCtx = isFn(cv.getContext) ? cv.getContext('2d') : null;
      ctx.fxCleared = false;
    }
    const c2 = ctx.fxCtx;
    if (!c2) return;
    if (isFn(c2.setTransform)) c2.setTransform(ctx.dpr, 0, 0, ctx.dpr, 0, 0);
    c2.clearRect(0, 0, ctx.stageW, fxH);
    for (let i = ctx.chromaSparks.length - 1; i >= 0; i--) {
      const p = ctx.chromaSparks[i];
      p.x += p.vx * k; p.y += p.vy * k; p.vy += 0.14 * k; p.life += k;
      if (p.life >= p.maxLife) { ctx.chromaSparks.splice(i, 1); continue; }
      c2.fillStyle = p.color; c2.fillRect(round(p.x), round(fxH - 36 + p.y), p.size, p.size);
    }
    c2.fillStyle = 'rgba(241,245,249,0.88)';
    for (let i = ctx.snowflakes.length - 1; i >= 0; i--) {
      const f = ctx.snowflakes[i];
      f.x += f.vx * k; f.y += f.vy * k; f.life += k;
      if (f.life >= f.maxLife || fxH - 36 + f.y > fxH) { ctx.snowflakes.splice(i, 1); continue; }
      c2.fillRect(round(f.x), round(fxH - 36 + f.y), 2, 2);
    }
    if (!ctx.chromaSparks.length && !ctx.snowflakes.length) releaseFxCanvas();
  }

  function stepPhysicsAndParticles(nowMs) {
    ctx.physRaf = 0;
    if (!ctx.active || ctx.ecoPaused || !ctx.anchorVisible || shared.isHidden()) return;
    const dtMs = ctx.lastPhysMs ? clamp(nowMs - ctx.lastPhysMs, 4, 42) : 16.67;
    ctx.lastPhysMs = nowMs;
    const k = clamp(dtMs / 16.6667, 0.4, 2.5);
    let anyActive = false;

    for (const ent of allEnts()) {
      if (!ent.ballisticActive || ent.dragging) continue;
      anyActive = true;
      const mini = isMini(ent);
      if (ent.settleTargetId !== undefined) {
        let holder = ent.settleTargetId ? getEnt(ent.settleTargetId) : null;
        const subLen = getTowerMembers(ent.id).length;
        if (holder && (holder.dragging || getTowerMembers(holder.id).includes(ent.id) || getTowerMembers(holder.id).length + subLen > maxTowerDepth())) holder = null;
        const goalY = holder ? footYOf(holder) - K.mountStepH(holder, ent) : 0;
        if (holder) setCx(ent, entCx(ent) + (entCx(holder) - entCx(ent)) * min(1, 0.35 * k));
        ent.vy = min(14, (ent.vy || 0.65) + 0.54 * k); ent.y += ent.vy * k;
        if (ent.y >= goalY) {
          ent.ballisticActive = false; ent.settleTargetId = undefined; ent.vx = ent.vy = ent.rot = ent.y = 0;
          if (holder) { ent.stackedOn = holder.id; if (!mini && ctx.isWorkingActor(ent, nowMs)) ent.workPinX = ent.x; syncStack(); }
          else { ent.stackedOn = null; if (!mini) { if (ctx.isWorkingActor(ent, nowMs)) ent.workPinX = ent.x; playSeq(ent, landingSteps(false)); } enforceGroundSeparation(); }
        } else syncStack();
        continue;
      }

      ent.vy += (mini ? 0.46 : 0.44) * k;
      const drag = Math.pow(mini ? 0.985 : 0.988, k);
      ent.vx *= drag; ent.vy *= drag;
      if (mini) {
        const { minX, maxX } = stageBoundsX(), hw = entHalfW(ent);
        let cx = entCx(ent) + ent.vx * k;
        if (cx < minX + hw) { cx = minX + hw; ent.vx = -0.45 * ent.vx; }
        else if (cx > maxX - hw) { cx = maxX - hw; ent.vx = -0.45 * ent.vx; }
        setCx(ent, cx); ent.y = max(-180, (ent.y || 0) + ent.vy * k);
      } else {
        const { lo, hi } = entBounds(false);
        ent.x += ent.vx * k; ent.y += ent.vy * k;
        if (ent.x < lo) { ent.x = lo; ent.vx = -0.45 * ent.vx; }
        else if (ent.x > hi) { ent.x = hi; ent.vx = -0.45 * ent.vx; }
        if (ent.y < -180) { ent.y = -180; ent.vy = -0.45 * ent.vy; }
      }
      if (!ent.noSnap && ent.vy >= 0 && trySnapOntoTower(ent, nowMs)) continue;

      if (!mini) {
        for (const other of activeMains()) {
          if (other === ent || other.dragging || other.stackedOn || ent.stackedOn) continue;
          if (abs(ent.x - other.x) < 42 && abs(ent.y - other.y) < 22 && ((ent.x < other.x && ent.vx > 0.35) || (ent.x >= other.x && ent.vx < -0.35)) && ctx.canTriggerPair('ballistic', nowMs, 650)) {
            const sign = ent.x < other.x ? -1 : 1, inVx = ent.vx;
            ent.x = clampActorX(other.x + sign * 42);
            ent.vx = -inVx * 0.46 || sign * 1.8;
            ent.sym = 'sweat'; ent.symUntil = nowMs + 750;
            ctx.startClip(other, 'wow', 800, { sym: 'bang', face: sign < 0 ? 'left' : 'right' });
            startEntityBallistic(other, clamp(inVx * 0.62 || -sign * 2.6, -7.2, 7.2), -2.7);
            ctx.recordBond('ballisticBump', [ent.kind, other.kind]);
            break;
          }
        }
      }

      if (ent.y >= 0) {
        ent.y = 0;
        if (!mini && !ent.scattered) { ent.scattered = true; scatterCrabsNear(ent.x + 48); }
        if (abs(ent.vy) > (mini ? 2.6 : 2.4) && (ent.bounces || 0) < (mini ? 1 : 2)) {
          ent.vy = -ent.vy * (mini ? 0.32 : 0.36); ent.vx *= mini ? 0.78 : 0.82; ent.bounces = (ent.bounces || 0) + 1;
          if (!mini) playSeq(ent, [['flat', 1, 1.6, 0.52, 0]]);
        } else {
          const impact = abs(ent.vy);
          rstEnt(ent, { keepFly: true });
          if (!mini) {
            if (ctx.isWorkingActor(ent, nowMs)) ent.workPinX = ent.x;
            playSeq(ent, landingSteps(impact > 1.2 || (ent.bounces || 0) > 0));
            if (ent.throws >= 3) { ent.throws = 0; ctx.startClip(ent, 'angry', 1500, { sym: 'vein', action: 'angry' }); ctx.recordBond('toss_angry', ent.kind); }
          }
          enforceGroundSeparation(!mini && ent.workPinX !== null ? ent.id : null);
          continue;
        }
      }
      ent.rot = clamp(-ent.vx * 0.65, -14, 14);
      syncStack();
    }

    if (ctx.chromaSparks.length || ctx.snowflakes.length) { anyActive = true; stepAndPaintFxCanvas(k); }
    else if (!ctx.fxCleared) releaseFxCanvas();

    ctx.renderAllFrames(nowMs);
    if (anyActive) ensurePhysicsRaf(); else ctx.lastPhysMs = 0;
  }

  function ensurePhysicsRaf() {
    if (!ctx.physRaf && ctx.active && !ctx.ecoPaused && ctx.anchorVisible && !shared.isHidden()) {
      ctx.physRaf = shared.requestAnimationFrame(stepPhysicsAndParticles);
    }
  }

  function feedActor(actor, item = 'donut') {
    if (!actor || isMini(actor)) return;
    ctx.wakeFromDoze();
    actor.pokeCount = 0; actor.seq = null; actor.seqThen = null;
    if (actor.overridePose === 'sulk' || actor.overridePose === 'angry') rstEnt(actor, { keepFly: true });
    const pose = item === 'coffee' ? 'feedCoffee' : 'feedDonut';
    ctx.startClip(actor, pose, 2200, { sym: 'heart', action: pose });
    ctx.recordBond(item === 'coffee' ? 'feed_coffee' : 'feed_donut', actor.kind);
    ctx.renderAllFrames();
  }

  function triggerPoke(actor, fromPointer = true) {
    if (!actor || isMini(actor)) return;
    const now = shared.now(), wasSleeping = Boolean(actor._wokeOnDown || ctx.isActorSleepingPose(actor, now));
    actor._wokeOnDown = false;
    ctx.wakeFromDoze();
    ctx.focusAssociatedAgent(actor);

    actor.seq = null; actor.seqThen = null;
    if (fromPointer && wasSleeping) {
      actor.awakeUntil = now + 20000; actor.pokeCount = 0; actor.lastPokeAt = now;
      ctx.startClip(actor, 'sulk', 1200, { mirror: true, sym: 'vein', action: 'sulk' });
      ctx.recordBond('sleep_wake', actor.kind);
      ctx.renderAllFrames(now);
      return;
    }

    if (actor.kind === 'cat' && getTowerMembers(actor.id).length >= 2) {
      while (ctx.chromaTapTimes.length && now - ctx.chromaTapTimes[0] > 2600) ctx.chromaTapTimes.shift();
      ctx.chromaTapTimes.push(now);
      if (ctx.chromaTapTimes.length >= 4) {
        ctx.chromaTapTimes.length = 0; actor.pokeCount = 0;
        ctx.prismaticCoat = !ctx.prismaticCoat; ctx.writeChromaSaved(ctx.prismaticCoat);
        if (ctx.prismaticCoat) {
          spawnChromaBurst(entCx(actor), footYOf(actor) - 18, 14, false);
          playSeq(actor, hopSteps('spinHop'));
          ctx.startClip(actor, 'spinHop', 1400, { sym: 'spark', action: 'chroma' });
          ctx.recordBond('chroma_cat', 'cat');
        } else {
          spawnChromaBurst(entCx(actor), footYOf(actor) - 14, 6, true);
          ctx.startClip(actor, 'groom', 900, { sym: 'note', action: 'groom' });
        }
        ctx.renderAllFrames(now);
        return;
      }
    }

    if (now - actor.lastPokeAt > 4500) actor.pokeCount = 0;
    const rapidDouble = now - actor.lastPokeAt <= 450;
    actor.pokeCount += 1; actor.lastPokeAt = now;
    const inTower = getTowerMembers(actor.id).length >= 2, bondAct = rapidDouble ? (ACTION_ALIAS[actor.kind] || 'dance') : 'poke';

    if (actor.pokeCount === 1) {
      const p1 = actor.kind === 'dragon' ? 'dragonFlame' : actor.kind === 'whale' ? 'whaleSpout' : actor.kind === 'cat' ? 'groom' : 'happy';
      ctx.startClip(actor, p1, 850, { sym: 'spark', action: bondAct });
      if (fromPointer && !inTower) startEntityBallistic(actor, 0, -4.2);
    } else if (actor.pokeCount === 2) {
      actor.flying += 1; actor.seq = null;
      ctx.startClip(actor, 'jiggle', 950, { sym: 'note', action: ACTION_ALIAS[actor.kind] || 'dance' });
      if (actor.kind === 'cat') spawnChromaBurst(entCx(actor), footYOf(actor) - 12, 8, true);
    } else if (actor.pokeCount === 3) {
      actor.flying += 1; ctx.startClip(actor, 'tilt', 1100, { rot: -9, sym: 'q', action: bondAct });
    } else if (actor.pokeCount === 4) {
      ctx.startClip(actor, 'wow', 950, { sym: 'bang', action: bondAct });
      if (fromPointer && !inTower) startEntityBallistic(actor, 0, -3.2);
    } else {
      actor.flying += 1; actor.pokeCount = 0;
      ctx.startClip(actor, 'sulk', 3000, { mirror: true, sym: 'vein', action: 'sulk' });
    }
    ctx.recordBond('poke', actor.kind);
    ctx.renderAllFrames(now);
  }

  function bindEntityHitbox(ent) {
    if (!ent || !ent.btn) return;
    const mini = isMini(ent), threshold = mini ? 3 : 6;
    let downX = 0, downY = 0, startX = 0, startY = 0, loB = 0, hiB = 300;
    let lastMoveT = 0, moved = false, petTimer = 0, petDone = false, pid = null, winBound = false;

    const unbindWin = () => {
      if (!winBound) return;
      winBound = false;
      const w = shared.getWin();
      if (w && isFn(w.removeEventListener)) {
        w.removeEventListener('pointermove', onMove, true);
        w.removeEventListener('pointerup', onUp, true);
        w.removeEventListener('pointercancel', onCancel, true);
      }
    };
    const clearPress = () => {
      if (petTimer) { shared.clearTimeout(petTimer); petTimer = 0; }
      unbindWin();
      if (ent.btn) ent.btn.className = mini ? 'hitbox mini-hitbox' : 'hitbox';
      pid = null; lastMoveT = 0;
    };

    function onMove(ev) {
      if (!lastMoveT || (pid != null && ev.pointerId != null && ev.pointerId !== pid)) return;
      const dx = (ev.clientX || 0) - downX, dy = (ev.clientY || 0) - downY;
      let started = false;
      if (!moved && hypot(dx, dy) > threshold) {
        moved = started = true;
        if (petTimer) { shared.clearTimeout(petTimer); petTimer = 0; }
        detachWithGravitySettle(ent.id);
        ent.ballisticActive = false; ent.dragging = true;
        if (ent.btn) ent.btn.className = mini ? 'hitbox mini-hitbox dragging' : 'hitbox dragging';
      }
      if (!moved) return;
      if (ev.stopPropagation) ev.stopPropagation();
      const now = shared.now(), dt = max(4, now - lastMoveT);
      const nextX = clamp(startX + dx, loB, hiB), nextY = clamp(startY + dy, -180, 0);
      const prevX = started ? startX : (mini ? ent.px : ent.x), prevY = started ? startY : (ent.y || 0);
      ent.vx = ent.vx * 0.4 + ((nextX - prevX) / dt) * 9.6;
      ent.vy = ent.vy * 0.4 + ((nextY - prevY) / dt) * 9.6;
      ent.rot = clamp(-ent.vx * 0.7, -14, 14);
      lastMoveT = now; ent.y = nextY;
      if (mini) ent.px = nextX; else ent.x = nextX;
      ctx.renderAllFrames(now);
    }

    function finishPointer(ev, cancelled) {
      if (!lastMoveT && !ent.dragging) return;
      if (!cancelled && pid != null && ev && ev.pointerId != null && ev.pointerId !== pid) return;
      const wasDrag = moved || ent.dragging, prevT = lastMoveT;
      moved = ent.dragging = false; clearPress();
      if (wasDrag) {
        if (!mini) ent._wokeOnDown = false;
        const now = shared.now();
        if (cancelled) { startEntityBallistic(ent, 0, 0, { noSnap: true }); return; }
        if (now - prevT > 45) ent.vx = ent.vy = 0;
        if (hypot(ent.vx, ent.vy) < 4.5 && trySnapOntoTower(ent, now)) { ctx.renderAllFrames(now); return; }
        if (!mini) { const wt = Date.now(); ent.throws = wt - ent.lastThrowAt > 8000 ? 1 : ent.throws + 1; ent.lastThrowAt = wt; }
        startEntityBallistic(ent, ent.vx * (mini ? 0.78 : 0.85), ent.vy * (mini ? 0.78 : 0.85));
        return;
      }
      if (cancelled) return;
      if (mini) { ent.bumpUntilTick = ctx.tickIdx + 6; ent.passHopUntilTick = ctx.tickIdx + 4; ctx.recordBond('mini_crabs', 'clawd'); ctx.renderAllFrames(); }
      else if (!petDone) triggerPoke(ent, true);
    }

    function onUp(ev) { finishPointer(ev, false); }
    function onCancel(ev) { finishPointer(ev, true); }

    const onDown = (ev) => {
      if (!ctx.active || ctx.yieldMode === 'peek' || (typeof ev.button === 'number' && ev.button !== 0) || (mini && !ctx.miniPileEnabled)) return;
      if (ev.preventDefault) ev.preventDefault();
      if (ev.stopPropagation) ev.stopPropagation();
      if (!mini && ev.altKey) { feedActor(ent, 'coffee'); return; }
      if (lastMoveT) finishPointer(ev, true);
      const now = shared.now();
      pid = ev.pointerId ?? null; lastMoveT = now; moved = petDone = false;
      const b = entBounds(mini); loB = b.lo; hiB = b.hi;
      startX = mini ? (isFin(ent.px) ? ent.px : ent.x) : ent.x;
      startY = ent.stackedOn ? footYOf(ent) : (ent.y || 0);
      downX = ev.clientX || 0; downY = ev.clientY || 0;
      if (!mini) {
        ent._wokeOnDown = ctx.isActorSleepingPose(ent, now);
        if (ent._wokeOnDown) ent.awakeUntil = now + 20000;
        petTimer = shared.setTimeout(() => {
          petTimer = 0;
          if (!moved && ctx.active) {
            petDone = true;
            ctx.startClip(ent, 'pet', 1200, { sym: 'heart', action: 'pet' });
            ctx.recordBond('pet', ent.kind);
            ctx.renderAllFrames();
          }
        }, 360);
      }
      ctx.wakeFromDoze();
      const w = shared.getWin();
      if (w && isFn(w.addEventListener)) {
        winBound = true;
        w.addEventListener('pointermove', onMove, true);
        w.addEventListener('pointerup', onUp, true);
        w.addEventListener('pointercancel', onCancel, true);
      }
    };

    const onCtxMenu = (ev) => {
      if (mini || ctx.yieldMode === 'peek') return;
      if (ev.preventDefault) ev.preventDefault();
      if (ev.stopPropagation) ev.stopPropagation();
      feedActor(ent, 'donut');
    };
    const onEnter = () => {
      const tip = ctx.tipEl;
      if (!tip || ent.dragging) return;
      const status = mini ? '迷你小蟹 · 拖拽叠叠乐' : ctx.isWorkingActor(ent) ? '奋笔疾书中 · 可拖拽固定位置' : '点击互动 · 右键甜甜圈 · Alt咖啡 · 拖拽叠高';
      tip.textContent = `${ent.labelZh || ent.label} · ${status}`;
      tip.style.left = `${clamp(round(entCx(ent)), 68, max(72, ctx.stageW - 68))}px`;
      tip.style.bottom = `${round(38 - min(0, footYOf(ent)))}px`;
      tip.className = 'tip show';
    };
    const onLeave = () => { if (ctx.tipEl) ctx.tipEl.className = 'tip'; };

    ent.btn.addEventListener('pointerdown', onDown);
    ent.btn.addEventListener('pointerenter', onEnter);
    ent.btn.addEventListener('pointerleave', onLeave);
    if (!mini) ent.btn.addEventListener('contextmenu', onCtxMenu);
    ent._cleanupPtr = () => {
      clearPress();
      if (ent.btn) {
        ent.btn.removeEventListener('pointerdown', onDown);
        ent.btn.removeEventListener('pointerenter', onEnter);
        ent.btn.removeEventListener('pointerleave', onLeave);
        if (!mini) ent.btn.removeEventListener('contextmenu', onCtxMenu);
      }
    };
    ctx.dragCleanupFns.push(() => finishPointer(null, true));
  }

  Object.assign(ctx, {
    getEnt, isMini, entHalfW, activeMains, allEnts, maxTowerDepth, stageBoundsX, entBounds, clampActorX, entCx, setCx,
    findDirectRider, getStackDepth, getTowerRoot, getTowerMembers, footYOf, syncStack, enforceGroundSeparation,
    hopSteps, landingSteps, playSeq, rstEnt, computeRestPositions, spawnChromaBurst, spawnSnowflakes,
    crabsWave, scatterCrabsNear, runCrabRide, trySnapOntoTower, startEntityBallistic, detachWithGravitySettle,
    releaseFxCanvas, ensurePhysicsRaf, feedActor, triggerPoke, bindEntityHitbox,
  });
}
