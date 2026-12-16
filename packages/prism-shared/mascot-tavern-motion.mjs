// Obsidian Prism Mascot Tavern Autonomous Roam, Pair Encounter, Mini-Crab Corridor & Obstacle Motion Engine
// Pure ESM, zero external dependencies, runs identically in Node tests and browser bundles.

const { max, min, abs } = Math;
const clamp = (v, lo, hi) => max(lo, min(hi, v));
const isFin = Number.isFinite;

const withLegacySpecialAliases = (obj) => Object.freeze(Object.defineProperties(obj, {
  crab: { value: obj.clawd, enumerable: false },
  dog: { value: obj.dragon, enumerable: false },
  wolf: { value: obj.whale, enumerable: false },
}));

export const SPECIES_SPECIALS = withLegacySpecialAliases({
  cat: Object.freeze({ action: 'chroma', dur: 3.2, sym: '✦', symCol: '#c084fc', sym2: 'heart', sym2Col: '#f472b6', burst: Object.freeze(['#f472b6', '#60a5fa', '#fbbf24', '#34d399', '#a78bfa', '#ffffff']), zoom: true }),
  clawd: Object.freeze({ action: 'dance', dur: 2.8, sym: '♪', symCol: '#fbbf24', sym2: '♪', sym2Col: '#fb923c', burst: Object.freeze(['#fbbf24', '#fb923c', '#f472b6', '#ffffff']), scuttle: true }),
  dragon: Object.freeze({ action: 'dragonFlame', dur: 2.6, sym: '★', symCol: '#fbbf24', sym2: '✦', sym2Col: '#f97316', burst: Object.freeze(['#fbbf24', '#f97316', '#ef4444', '#ffffff']), spin: true }),
  whale: Object.freeze({ action: 'whaleSpout', dur: 2.8, sym: '✦', symCol: '#7dd3fc', sym2: 'heart', sym2Col: '#60a5fa', burst: Object.freeze(['#7dd3fc', '#38bdf8', '#60a5fa', '#ffffff']) }),
});

export function resolvePoseRows(species, sp, poseMode, strideIdx) {
  const isClawd = species === 'clawd' || species === 'crab';
  const baseIdle = (sp && sp.idle) || [];
  const baseWork = (sp && sp.work) || baseIdle;
  if (species === 'whale') return poseMode === 'work' ? baseWork : baseIdle;
  if (poseMode === 'drag') {
    const flail = baseIdle.slice();
    const alt = strideIdx % 2 === 0;
    flail[8] = isClawd ? (alt ? '..#.#......#.#..' : '...#.#....#.#...') : (alt ? '..##........##..' : '...##......##...');
    flail[9] = isClawd ? (alt ? '.#...#....#...#.' : '..#...#..#...#..') : (alt ? '.#..#......#..#.' : '..#..#....#..#..');
    return flail;
  }
  if (poseMode === 'leap') {
    const tuck = baseWork.slice();
    tuck[8] = isClawd ? '....#.#..#.#....' : '....##....##....';
    tuck[9] = '.....#....#.....';
    return tuck;
  }
  if (poseMode === 'walk') {
    const stride = baseIdle.slice();
    const ph = ((strideIdx % 4) + 4) % 4;
    stride[8] = isClawd
      ? ['..#..#....#.#...', '...#.#....#.#...', '...#.#....#..#..', '...#.#....#.#...'][ph]
      : ['..##.......##...', '...##......##...', '...##.......##..', '...##......##...'][ph];
    stride[9] = isClawd
      ? ['.#...#.....#.#..', '..#..#....#..#..', '..#.#.....#...#.', '....##....##....'][ph]
      : ['.##.........##..', '..##........##..', '....##.....##...', '....##....##....'][ph];
    return stride;
  }
  return poseMode === 'work' ? baseWork : baseIdle;
}

export function detectPetEncounter(a, b, contactDist = 44) {
  if (!a || !b) return null;
  const dx = b.x - a.x;
  if (Math.abs(dx) >= contactDist || (!a.walking && !b.walking)) return null;
  const sign = dx >= 0 ? 1 : -1;
  const dA = a.dir >= 0 ? 1 : -1;
  const dB = b.dir >= 0 ? 1 : -1;
  if (a.walking && b.walking && dA * sign > 0 && dB * sign < 0) return { kind: 'headOn', sign };
  if (a.walking && !b.walking && dA * sign > 0) return { kind: 'passBy', mover: 'a', other: 'b', dir: dA };
  if (b.walking && !a.walking && dB * sign < 0) return { kind: 'passBy', mover: 'b', other: 'a', dir: dB };
  if (a.walking && b.walking && dA === dB && Math.abs(dx) >= 6) {
    const rearIsA = dA > 0 ? a.x < b.x : a.x > b.x;
    return { kind: 'passBy', mover: rearIsA ? 'a' : 'b', other: rearIsA ? 'b' : 'a', dir: dA };
  }
  return null;
}

export function classifyPairEncounter(opts = {}) {
  const { xA = 0, yA = 0, walkingA = false, dirA = 1, xB = 0, yB = 0, walkingB = false, dirB = -1, contactDist = 42, verticalTol = 22 } = opts;
  if (abs(yA - yB) > verticalTol) return null;
  const dx = xB - xA;
  if (abs(dx) >= contactDist || (!walkingA && !walkingB)) return null;
  const sign = dx >= 0 ? 1 : -1;
  const dA = dirA >= 0 ? 1 : -1;
  const dB = dirB >= 0 ? 1 : -1;
  if (walkingA && walkingB && dA * sign > 0 && dB * sign < 0) return { kind: 'bump', sign };
  if (walkingA && !walkingB && dA * sign > 0 && abs(dx) >= 10) return { kind: 'passBy', mover: 'A', stationary: 'B', dir: dA };
  if (walkingB && !walkingA && dB * sign < 0 && abs(dx) >= 10) return { kind: 'passBy', mover: 'B', stationary: 'A', dir: dB };
  if (walkingA && walkingB && dA === dB && abs(dx) >= 8) {
    const rearIsA = dA > 0 ? xA < xB : xA > xB;
    return { kind: 'passBy', mover: rearIsA ? 'A' : 'B', stationary: rearIsA ? 'B' : 'A', dir: dA };
  }
  return null;
}

export function chooseObstacleAction(opts = {}) {
  const canLeap = opts.canLeap !== false;
  const canPerch = !!opts.canPerch;
  const roll = isFin(opts.roll) ? opts.roll : Math.random();
  if (canLeap && canPerch) return roll < 0.42 ? 'leapfrog' : roll < 0.74 ? 'autoPerch' : 'greetTurn';
  if (canLeap) return roll < 0.58 ? 'leapfrog' : 'greetTurn';
  if (canPerch) return roll < 0.52 ? 'autoPerch' : 'greetTurn';
  return 'greetTurn';
}

const CRAB_ENCOUNTER_SEQ = new WeakMap();

export function stepMiniCrabCorridor(crabs, opts = {}) {
  const minX = isFin(opts.minX) ? opts.minX : 2;
  const maxX = max(minX + 16, isFin(opts.maxX) ? opts.maxX : 220);
  const contactDist = isFin(opts.contactDist) ? opts.contactDist : 26;
  const nowTick = isFin(opts.nowTick) ? opts.nowTick : 0;
  const events = [];
  if (!Array.isArray(crabs) || crabs.length === 0) return events;

  let pairCounts = CRAB_ENCOUNTER_SEQ.get(crabs);
  if (!pairCounts) {
    pairCounts = new Map();
    CRAB_ENCOUNTER_SEQ.set(crabs, pairCounts);
  }

  for (const mc of crabs) {
    if (!mc || mc.act) continue;
    if (!isFin(mc.px)) mc.px = isFin(mc.x) ? mc.x : minX;
    if ((mc.bumpUntilTick || -1) > nowTick) {
      mc.px = clamp(mc.px, minX, maxX);
      continue;
    }
    const spd = isFin(mc.speed) ? mc.speed : 1.0;
    mc.dir = mc.dir >= 0 ? 1 : -1;
    let next = mc.px + mc.dir * spd;
    if (next <= minX) { next = minX; mc.dir = 1; }
    else if (next >= maxX) { next = maxX; mc.dir = -1; }
    mc.px = next;
  }

  for (let i = 0; i < crabs.length; i++) {
    const a = crabs[i];
    if (!a || a.act || (a.cooldownTick || -99) > nowTick) continue;
    for (let j = i + 1; j < crabs.length; j++) {
      const b = crabs[j];
      if (!b || b.act || (b.cooldownTick || -99) > nowTick) continue;
      const dx = b.px - a.px;
      if (abs(dx) >= contactDist) continue;
      const sign = dx >= 0 ? 1 : -1;
      const dA = a.dir >= 0 ? 1 : -1;
      const dB = b.dir >= 0 ? 1 : -1;
      const headOn = dA * sign > 0 && dB * sign < 0;
      const sameDirChase = dA === dB && abs(dx) >= 4;
      if (!headOn && !sameDirChase) continue;

      const doPass = (vaulter, yielded) => {
        vaulter.px = clamp(vaulter.px + vaulter.dir * 8, minX, maxX);
        vaulter.passHopUntilTick = nowTick + 4;
        yielded.blinkAt = nowTick;
        a.cooldownTick = b.cooldownTick = nowTick + 9;
        events.push({ type: 'crabPass', pair: `${vaulter.id}-${yielded.id}` });
      };
      if (headOn) {
        const pairKey = [a.id, b.id].sort().join('-');
        const count = pairCounts.get(pairKey) || 0;
        pairCounts.set(pairKey, count + 1);
        if (count % 2 === 0) {
          a.px = clamp(a.px - sign * 3, minX, maxX);
          b.px = clamp(b.px + sign * 3, minX, maxX);
          a.dir = -sign; b.dir = sign;
          a.bumpUntilTick = b.bumpUntilTick = nowTick + 3;
          a.cooldownTick = b.cooldownTick = nowTick + 8;
          events.push({ type: 'crabBump', pair: `${a.id}-${b.id}` });
        } else {
          doPass(a, b);
        }
      } else {
        const rearIsA = dA > 0 ? a.px < b.px : a.px > b.px;
        doPass(rearIsA ? a : b, rearIsA ? b : a);
      }
      break;
    }
  }
  return events;
}

export function createTavernMotionEngine(physics, hooks = {}) {
  const roamById = new Map();
  const pairCooldowns = new Map();
  const pairCounts = new Map();
  const emitPopup = typeof hooks.onPopup === 'function' ? hooks.onPopup : () => {};
  const emitBurst = typeof hooks.onBurst === 'function' ? hooks.onBurst : () => {};
  const emitAction = typeof hooks.onAction === 'function' ? hooks.onAction : () => {};
  const emitHowlSpark = typeof hooks.onHowlSpark === 'function' ? hooks.onHowlSpark : () => {};
  const stageH = Number(hooks.stageH) || 122;
  const halfWOf = (nd) => (nd && nd.meta && nd.meta.isMini ? 11 : 24);

  function triggerHop(st, dur, amp) {
    const d = Math.max(0.18, Number(dur) || 0.44);
    const a = Math.max(2, Number(amp) || 14);
    if (st.hopTimer <= 0.02) { st.hopDur = d; st.hopTimer = d; st.hopAmp = a; }
    else st.hopAmp = Math.max(st.hopAmp || a, a);
  }

  function getRoam(nd, idx, stageW = 370) {
    const id = typeof nd === 'string' ? nd : nd.id;
    let st = roamById.get(id);
    if (!st) {
      const walkNow = idx % 2 === 0;
      st = {
        dir: walkNow ? 1 : -1, mode: walkNow ? 'walk' : 'idle',
        timer: walkNow ? (1.2 + (idx % 3) * 0.6) : (0.9 + (idx % 3) * 0.7),
        targetX: 72 + ((idx * 83 + 41) % Math.max(80, stageW - 104)),
        speed: 24 + (idx % 3) * 6, hopTimer: 0, hopDur: 0.44, hopAmp: 14, walkPhase: 0,
        visX: typeof nd === 'object' && nd ? nd.x : 72,
        visY: typeof nd === 'object' && nd ? (nd.y || 0) : 0,
        fallVy: 0, leap: null, happyUntil: 0, angryUntil: 0, chromaUntil: 0, action: 'none', actionUntil: 0,
        sleepTimer: 0, sleeping: false, tossVx: 0, tossVy: 0, tossY: 0,
        blinkAt: 1.4 + idx * 0.8 + Math.random() * 2.0, zzzAt: 0,
        species: typeof nd === 'object' && nd && nd.meta ? nd.meta.species : '',
      };
      if (idx === 1) triggerHop(st, 0.46, 12);
      roamById.set(id, st);
    }
    if (typeof nd === 'object' && nd && nd.meta && nd.meta.species) st.species = nd.meta.species;
    return st;
  }

  function syncRoamSpeciesPreserve(layout) {
    const liveIds = new Set(layout.map((n) => n.id));
    const stale = new Map();
    roamById.forEach((st, id) => {
      if (!liveIds.has(id) && st.species) {
        if (!stale.has(st.species)) stale.set(st.species, []);
        stale.get(st.species).push({ id, st });
      }
    });
    for (const nd of layout) {
      const donor = (!roamById.has(nd.id) && nd.meta && nd.meta.species && (stale.get(nd.meta.species) || []).shift()) || null;
      if (donor) { roamById.set(nd.id, donor.st); roamById.delete(donor.id); }
    }
    roamById.forEach((_st, id) => { if (!liveIds.has(id)) roamById.delete(id); });
  }

  function wakeSleepingPet(nd, st) {
    if (!st.sleeping) return;
    st.sleeping = false; st.sleepTimer = 0; st.mode = 'idle'; st.timer = 1.4;
    triggerHop(st, 0.40, 12);
    emitAction('wake', nd.meta && nd.meta.species);
    emitPopup(st.visX, stageH - 46 - st.visY, '!', '#fbbf24');
  }

  function startLeapfrog(moverNd, moverSt, otherNd, otherSt, dir, minX, maxX, clock, ground) {
    const startX = Number.isFinite(moverSt.visX) ? moverSt.visX : moverNd.x;
    const clearDist = halfWOf(moverNd) + halfWOf(otherNd) + 8;
    const landX = Math.max(minX, Math.min(maxX, otherNd.x + dir * clearDist));
    if (Math.abs(landX - startX) < clearDist * 0.72) return false;
    if (ground.some((g) => g.nd.id !== moverNd.id && g.nd.id !== otherNd.id && Math.abs(landX - g.nd.x) < halfWOf(moverNd) + halfWOf(g.nd) + 4)) return false;
    moverSt.leap = { startX, endX: landX, elapsed: 0, dur: 0.54, peakH: otherNd.meta && otherNd.meta.isMini ? 26 : 44 };
    moverSt.dir = landX >= startX ? 1 : -1;
    moverSt.mode = 'walk';
    moverSt.targetX = Math.max(minX, Math.min(maxX, landX + moverSt.dir * 38));
    moverSt.timer = 1.8; moverSt.hopTimer = 0; moverSt.action = 'leap'; moverSt.actionUntil = clock + 0.58;
    otherSt.happyUntil = Math.max(otherSt.happyUntil, clock + 0.9); otherSt.blinkAt = clock;
    emitAction('leapfrog', moverNd.meta && moverNd.meta.species);
    emitBurst(otherSt.visX, stageH - 36, 5, ['#60a5fa', '#a78bfa', '#ffffff']);
    return true;
  }

  function startBumpGreet(aNd, aSt, bNd, bSt, sign, clock, aLocked, bLocked) {
    if (!aLocked) { aSt.mode = 'idle'; aSt.timer = 0.72; aSt.dir = sign; aSt.action = 'greet'; aSt.actionUntil = clock + 0.75; triggerHop(aSt, 0.38, 8); }
    if (!bLocked) { bSt.mode = 'idle'; bSt.timer = 0.72; bSt.dir = -sign; bSt.action = 'greet'; bSt.actionUntil = clock + 0.75; triggerHop(bSt, 0.38, 8); }
    aSt.happyUntil = Math.max(aSt.happyUntil, clock + 1.1);
    bSt.happyUntil = Math.max(bSt.happyUntil, clock + 1.1);
    const midX = (aSt.visX + bSt.visX) * 0.5;
    emitAction('greet', (aNd.meta && aNd.meta.species) || 'pet');
    emitPopup(midX, stageH - 46, Math.random() > 0.45 ? 'heart' : '♪', '#f472b6');
    emitBurst(midX, stageH - 32, 6, ['#f472b6', '#fbbf24', '#60a5fa']);
  }

  function stepPetInteractions(list, dt, minX, maxX, riderMap, clock, stageW) {
    const ground = [];
    for (let i = 0; i < list.length; i++) {
      const nd = list[i];
      const st = getRoam(nd, i, stageW);
      if (!nd.dragging && nd.tier === 0 && !st.leap && st.tossY <= 0 && Math.abs(st.tossVx) <= 2 && st.visY <= 2) {
        ground.push({ nd, st, locked: riderMap.has(nd.id) });
      }
    }
    for (let a = 0; a < ground.length; a++) {
      const A = ground[a];
      if (A.st.leap || A.st.sleeping || A.st.action === 'greet') continue;
      for (let b = a + 1; b < ground.length; b++) {
        const B = ground[b];
        if (B.st.leap || B.st.sleeping || B.st.action === 'greet' || (A.locked && B.locked)) continue;
        const key = A.nd.id < B.nd.id ? `${A.nd.id}|${B.nd.id}` : `${B.nd.id}|${A.nd.id}`;
        if ((pairCooldowns.get(key) || 0) > clock) continue;
        const enc = detectPetEncounter(
          { x: A.nd.x, walking: !A.locked && A.st.mode === 'walk', dir: A.st.dir },
          { x: B.nd.x, walking: !B.locked && B.st.mode === 'walk', dir: B.st.dir },
          halfWOf(A.nd) + halfWOf(B.nd) + 8
        );
        if (!enc) continue;
        pairCooldowns.set(key, clock + 3.2);
        const cnt = (pairCounts.get(key) || 0) + 1;
        pairCounts.set(key, cnt);
        if (enc.kind === 'headOn') {
          if (cnt % 2 === 1 || A.locked || B.locked || !startLeapfrog(A.nd, A.st, B.nd, B.st, enc.sign, minX, maxX, clock, ground)) {
            startBumpGreet(A.nd, A.st, B.nd, B.st, enc.sign, clock, A.locked, B.locked);
          }
        } else {
          const mover = enc.mover === 'a' ? A : B;
          const other = enc.mover === 'a' ? B : A;
          if (other.locked || mover.locked || !startLeapfrog(mover.nd, mover.st, other.nd, other.st, enc.dir, minX, maxX, clock, ground)) {
            startBumpGreet(mover.nd, mover.st, other.nd, other.st, other.nd.x >= mover.nd.x ? 1 : -1, clock, mover.locked, other.locked);
            if (!mover.locked) mover.st.targetX = Math.max(minX, Math.min(maxX, mover.nd.x - enc.dir * 56));
          }
        }
        break;
      }
    }
    const span = Math.max(40, maxX - minX);
    const totalW = ground.reduce((s, g) => s + halfWOf(g.nd) * 2 + 4, 0);
    const squeeze = totalW > span ? Math.max(0.72, span / totalW) : 1;
    for (let p = 0; p < ground.length; p++) {
      const P = ground[p];
      if (P.st.leap) continue;
      for (let q = p + 1; q < ground.length; q++) {
        const Q = ground[q];
        if (Q.st.leap || (P.locked && Q.locked)) continue;
        const minSep = (halfWOf(P.nd) + halfWOf(Q.nd) + 3) * squeeze;
        const dx = Q.nd.x - P.nd.x;
        if (Math.abs(dx) >= minSep) continue;
        const dirSep = dx >= 0 ? 1 : -1;
        const gap = minSep - Math.abs(dx);
        if (P.locked) {
          const nq = Math.max(minX, Math.min(maxX, Q.nd.x + dirSep * Math.min(gap, 68 * dt)));
          physics.setPosition(Q.nd.id, nq); Q.nd.x = nq;
          if (Q.st.mode === 'walk' && Math.sign(Q.st.targetX - Q.nd.x) !== dirSep) Q.st.mode = 'idle';
        } else if (Q.locked) {
          const np = Math.max(minX, Math.min(maxX, P.nd.x - dirSep * Math.min(gap, 68 * dt)));
          physics.setPosition(P.nd.id, np); P.nd.x = np;
          if (P.st.mode === 'walk' && Math.sign(P.st.targetX - P.nd.x) !== -dirSep) P.st.mode = 'idle';
        } else {
          const push = Math.min(gap * 0.5, 58 * dt);
          const np = Math.max(minX, Math.min(maxX, P.nd.x - dirSep * push));
          const nq = Math.max(minX, Math.min(maxX, Q.nd.x + dirSep * push));
          physics.setPosition(P.nd.id, np); physics.setPosition(Q.nd.id, nq);
          P.nd.x = np; Q.nd.x = nq;
        }
      }
    }
  }

  function step(dt, clock, stageW) {
    const list = physics.getLayout();
    const minX = 62;
    const maxX = Math.max(minX + 20, stageW - 28);
    const riderMap = new Set();
    for (const item of list) if (item.belowId) riderMap.add(item.belowId);
    for (let i = 0; i < list.length; i++) {
      const nd = list[i];
      const st = getRoam(nd, i, stageW);
      if (st.hopTimer > 0) st.hopTimer = Math.max(0, st.hopTimer - dt);
      if (st.action !== 'none' && clock >= st.actionUntil) st.action = 'none';
      if (clock > st.blinkAt + 0.14) st.blinkAt = clock + 2.2 + Math.random() * 2.8;
      if (nd.dragging) { st.sleeping = false; st.leap = null; st.tossVx = st.tossVy = st.tossY = st.fallVy = 0; st.visX = nd.x; st.visY = nd.y; continue; }
      if (st.leap) {
        st.leap.elapsed += dt;
        const lt = Math.min(1, st.leap.elapsed / st.leap.dur);
        const lx = st.leap.startX + (st.leap.endX - st.leap.startX) * (0.5 - 0.5 * Math.cos(lt * Math.PI));
        physics.setPosition(nd.id, lx); nd.x = lx; st.visX = lx; st.visY = Math.sin(lt * Math.PI) * st.leap.peakH; st.fallVy = 0;
        if (lt >= 1) { st.leap = null; st.visY = nd.y; }
        continue;
      }
      if (st.tossY > 0 || Math.abs(st.tossVx) > 2 || Math.abs(st.tossVy) > 2) {
        st.tossVy -= 300 * dt; st.tossY += st.tossVy * dt;
        let nx = nd.x + st.tossVx * dt;
        if (nx < minX) { nx = minX; st.tossVx = Math.abs(st.tossVx) * 0.55; st.dir = 1; }
        else if (nx > maxX) { nx = maxX; st.tossVx = -Math.abs(st.tossVx) * 0.55; st.dir = -1; }
        physics.setPosition(nd.id, nx); nd.x = nx;
        if (st.tossY <= 0) {
          st.tossY = 0;
          if (Math.abs(st.tossVy) > 48) { st.tossVy = Math.abs(st.tossVy) * 0.42; st.tossVx *= 0.65; emitBurst(nx, stageH - 12, 4, ['#cbd5e1', '#f87171']); }
          else { st.tossVy = 0; st.tossVx = 0; }
        }
        st.visX = nd.x; st.visY = st.tossY; st.fallVy = 0;
        continue;
      }
      if ((st.action === 'spin' || st.action === 'dragonFlame') && st.hopTimer <= 0.02) { st.dir = -st.dir; triggerHop(st, 0.36, 13); }
      else if (st.action === 'dance' && st.hopTimer <= 0.02) triggerHop(st, 0.32, 10);
      else if ((st.action === 'howl' || st.action === 'whaleSpout') && Math.random() < Math.min(0.45, dt * 14)) emitHowlSpark(st.visX, st.visY);

      if (nd.tier > 0 || riderMap.has(nd.id)) { st.sleeping = false; continue; }
      if (nd.meta && nd.meta.activity !== 'idle') { st.sleeping = false; st.sleepTimer = 0; }
      if (st.sleeping) {
        if (clock >= st.zzzAt) { st.zzzAt = clock + 1.35; emitPopup(st.visX + 12, stageH - 36, 'Z', '#93c5fd'); }
        st.timer -= dt; if (st.timer <= 0) wakeSleepingPet(nd, st);
        continue;
      }
      st.timer -= dt;
      if (st.mode === 'walk') {
        st.sleepTimer = 0;
        const dx = st.targetX - nd.x;
        if (Math.abs(dx) <= 2 || st.timer <= 0) { st.mode = 'idle'; st.timer = 1.1 + Math.random() * 2.2; }
        else {
          st.dir = dx >= 0 ? 1 : -1;
          const spd = (clock < st.chromaUntil || st.action === 'dance') ? st.speed * 1.85 : st.speed;
          const nextX = Math.max(minX, Math.min(maxX, nd.x + Math.sign(dx) * Math.min(Math.abs(dx), spd * dt)));
          st.walkPhase += Math.abs(nextX - nd.x) * 0.22;
          physics.setPosition(nd.id, nextX); nd.x = nextX;
        }
      } else {
        st.sleepTimer += dt;
        if (st.timer <= 0) {
          const roll = Math.random();
          if (st.sleepTimer > 15 && (!nd.meta || nd.meta.activity === 'idle') && roll < 0.25) { st.sleeping = true; st.timer = 6 + Math.random() * 6; st.zzzAt = clock + 0.3; }
          else if (roll < 0.68 && maxX - minX > 32) { st.mode = 'walk'; st.targetX = minX + Math.random() * (maxX - minX); st.timer = 1.6 + Math.random() * 2.4; }
          else if (roll < 0.86) { triggerHop(st, 0.44, 12); st.timer = 1.0 + Math.random() * 1.6; }
          else { st.dir = -st.dir; st.timer = 1.0 + Math.random() * 1.8; }
        }
      }
    }
    stepPetInteractions(list, dt, minX, maxX, riderMap, clock, stageW);
    const finalList = physics.getLayout();
    const alphaX = 1 - Math.exp(-18 * dt);
    const alphaUp = 1 - Math.exp(-20 * dt);
    for (let f = 0; f < finalList.length; f++) {
      const fnd = finalList[f];
      const fst = getRoam(fnd, f, stageW);
      if (fnd.dragging || fst.leap || fst.tossY > 0 || Math.abs(fst.tossVx) > 2 || Math.abs(fst.tossVy) > 2) continue;
      fst.visX = Math.abs(fnd.x - fst.visX) < 0.2 ? fnd.x : fst.visX + (fnd.x - fst.visX) * alphaX;
      if (fst.visY > fnd.y + 0.4 || fst.fallVy !== 0) {
        fst.fallVy -= 580 * dt; fst.visY += fst.fallVy * dt;
        if (fst.visY <= fnd.y) { fst.visY = fnd.y; fst.fallVy = Math.abs(fst.fallVy) > 95 ? Math.abs(fst.fallVy) * 0.26 : 0; }
      } else if (fst.visY < fnd.y - 0.4) fst.visY += (fnd.y - fst.visY) * alphaUp;
      else { fst.visY = fnd.y; fst.fallVy = 0; }
    }
  }

  function getSnapshot(stageW = 370) {
    return physics.getLayout().map((nd, idx) => {
      const st = getRoam(nd, idx, stageW);
      const hopArc = st.hopTimer > 0 && st.hopDur > 0 ? Math.sin((1 - st.hopTimer / st.hopDur) * Math.PI) * st.hopAmp : 0;
      return {
        id: nd.id, species: nd.meta && nd.meta.species,
        x: Math.round(nd.x * 10) / 10, y: Math.round(nd.y * 10) / 10,
        visX: Math.round(st.visX * 10) / 10, visY: Math.round(st.visY * 10) / 10,
        hopArc: Math.round(hopArc * 10) / 10, tier: nd.tier,
        mode: st.mode, action: st.action, leaping: Boolean(st.leap), falling: st.fallVy !== 0,
      };
    });
  }

  function clear() { roamById.clear(); pairCooldowns.clear(); pairCounts.clear(); }

  return { getRoam, triggerHop, syncRoamSpeciesPreserve, wakeSleepingPet, step, getSnapshot, clear };
}
