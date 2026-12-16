// Obsidian Prism 40+ Pose DSL, Dirty-Frame Layer Signatures, 11-Mode Time-of-Day Habitat & 9 Slash Micro-Theaters
// Pure ESM, zero external dependencies, runs identically in Node tests and browser bundles.

import { CLAWD_PARTS, CAT_PARTS, DRAGON_PARTS, WHALE_PARTS, PROPS, SYMS, PALETTES, RIM_PALS, shiftFrame } from './mascot-atlas.mjs';

const { max, min, round, abs, floor } = Math;
const clamp = (v, lo, hi) => max(lo, min(hi, v));
const isFin = Number.isFinite;
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export const BLINKABLE_POSES = new Set(['idle', 'walk', 'lookNod', 'readAlong', 'gaze', 'orchestrator']);
export const SLOW_TAIL_POSES = new Set(['idle', 'lookNod', 'readAlong', 'gaze', 'orchestrator']);
export const BLINK_SINGLE = Object.freeze(['half', 'closed', 'half']);
export const BLINK_DOUBLE = Object.freeze(['half', 'closed', 'half', 'closed', 'half']);

const CRYSTAL_HIDE_POSES = new Set([
  'siren', 'onFire', 'cheerSticks', 'peek', 'peekOpen', 'flat', 'rickroll', 'carry', 'whaleSpout',
  'slashGoal', 'slashBoost', 'slashSchedule', 'slashGrill', 'slashLearnBulb',
]);
const CRYSTAL_OK_SYMS = new Set([
  SYMS.sweat, SYMS.z1, SYMS.z2, SYMS.dozeZ0, SYMS.dozeZ1, SYMS.dozeZ2, SYMS.sleepBubble0, SYMS.sleepBubble1,
]);
const YAWN_STRETCH_SPLIT = 10;
const PLANT_STAGES_C = [[5, 'seed'], [9, 'p1'], [13, 'p2'], [17, 'p3'], [23, 'p4'], [27, 'wilt1'], [31, 'wilt2']];
const PLANT_STAGES_K = [[5, 'seed'], [9, 'p1'], [13, 'p2'], [17, 'p3'], [23, 'p4']];
const pickStage = (table, val, fallback) => {
  for (const [lim, key] of table) if (val < lim) return key;
  return fallback;
};

const POSE_DSL_RAW =
  'flat:sh=w14,b=flat,e=flatEyes,l=~,C:L=flatLeft,C:R=flatRight,K:a=flat,K:w=~,K:t=curl|' +
  'dangle:sh=~,e=wide,l=dangle/flailA/dangle2/flailB~4,C:b=turnL/turnR~f,C:L=up,C:R=up,K:a=airplane,K:t=puff|' +
  'write:l=crouch,z=1,1=sheet,2=quill1/quill2~f,C:b=stand/turnR~f,C:R=write1/write2~f,K:a=stand/nod~f,K:w=write1/write2~f,K:t=sway/curl~f|' +
  'happy:e=happy,C:b=squash/stand~f,C:l=crouch/stand~f,C:L=up,C:R=up,K:a=nod/stand~f,K:w=cheer,K:t=up/puff~f|' +
  'cheer:e=happy,b=squash/stand~f,l=crouch/stand~f,y=spark,C:L=up,C:R=up,K:a=stand/nod~f,K:w=up/cheer~f,K:t=up/puff~f|' +
  'pet:e=happy,C:b=squash/stand~f,C:l=crouch/stand~f,C:L=up,C:R=up,K:a=nod/stand~f,K:w=cheer,K:t=up/puff~f|' +
  'jiggle:l=flailA/flailB/flailC~3,e=happy,C:L=up,C:R=up,K:a=stand,K:t=puff|' +
  'peek:z=1,N:l=crouch,e=open/open/open/half~4,C:L=front,C:R=front,K:t=curl,W:e=peekOpen/peekOpen/peekOpen/loafHalf~4,W:w=tuck,W:t=loaf|' +
  'peekOpen:z=1,N:l=crouch,e=open,C:L=peekGrip,C:R=peekGrip,K:w=peekGrip,K:t=curl,W:e=peekOpen,W:w=peekGrip,W:t=loaf|' +
  'angry:b=squash/stand~f,l=walkA/walkB~f,C:e=squint,K:a=airplane,K:e=wide,K:t=puff|' +
  'groom:K:a=nod,K:e=shut,K:w=groom1/groom2~f|' +
  'tilt:b=turnL,e=half,K:a=nod,K:t=curl|' +
  'wow:e=wide,C:b=tall,C:L=up,C:R=up,K:a=stand,K:w=up,K:t=puff|' +
  'sulk:b=turnL,e=squint/shut~c,l=tuck,y=vein,C:L=front,C:R=front,K:a=airplane,K:t=curl|' +
  'polish:b=turnR,e=open/open/happy/open~4,1=mug,2=cloth1/cloth2~c,C:R=front,K:a=stand|' +
  'chaseDot:S:a=airplane,S:b=squash/stretch~c,S:e=wide,S:l=walkA/stand~c,S:t=puff,S:1=laser0/laser1/laser2~l,S:y=spark|' +
  'stretch:e=shut,y=tilde,C:b=tall,C:l=stand,C:L=up,C:R=up,K:a=stand,K:b=stretch,K:t=puff|' +
  'spinHop:b=turnR/stand/turnL/squash~4,e=open/open/open/happy~4,l=tuck/tuck/tuck/crouch~4,K:t=puff|' +
  'cheerSticks:b=squash/stand~f,l=crouch/stand~f,e=happy,1=stickLT/stickUp/stickRT/stickUp~4,2=stickRTM/stickUpM/stickLTM/stickUpM~4,y=note,C:L=up,C:R=up,K:a=stand/nod~c,K:w=up,K:t=puff|' +
  'chatGreet:b=stand/squash~c,e=happy,y=heart/note~c,C:L=up/stub~c,K:a=nod,K:t=up/puff~c|' +
  'balance:e=wide,C:L=open,C:R=open,K:a=airplane,K:w=cheer,K:t=puff|' +
  'worry:e=half/squint~c,l=tuck,y=sweat,C:L=front,C:R=front,K:a=airplane,K:t=curl|' +
  'salute:e=happy,y=spark,C:R=up,K:a=stand,K:w=upR,K:t=up|' +
  'carry:C:e=up,C:L=open,C:R=open|' +
  'eat:C:b=stand/squash~23-,K:b=stand/squash~21-,C:l=stand/crouch~23-,K:l=stand/crouch~21-,C:e=half/open~c,C:e=happy/~23-,K:e=happy/half~21-,C:1=bowlEmpty/bowl~21-,K:1=bowlEmpty/bowl~19-,2=chop2/chop1~c,C:2=~/~21-,K:2=~/~19-,C:Y=heart/~23-,K:Y=heart/~21-,K:a=nod|' +
  'eatFish:b=stand/squash~21-,l=stand/crouch~21-,C:e=half,K:e=half/open~c,e=happy/~21-,1=fishBone/fishDish~19-,Y=heart/~21-,K:a=stand/nod~21-,K:t=sway/up~c|' +
  'catStretch:S:a=loaf/nod~18-,S:b=loaf/stretch~18-,S:e=loafHalf/shut~18-,S:l=~/~18-,S:t=loaf/up~18-,S:Y=z1/tilde~18-|' +
  'dragonFlame:b=turnR,e=happy/happy/happy/happy/squint/squint~l,m=small,1=dragonFlame0/dragonFlame1/dragonFlame2~l,y=fireSpark0/fireSpark1/fireSpark2~l,K:a=airplane,K:w=up/cheer~c,K:t=puff,C:L=up,C:R=front|' +
  'whaleSpout:b=squash/stand~c,N:l=crouch/stand~c,W:l=~,e=happy,1=whaleSpout0/whaleSpout1/whaleSpout2~l,K:a=nod/stand~c,K:w=cheer/up~c,K:t=puff,C:L=up,C:R=up|' +
  'letter:b=turnR,e=open,e=half/~10-19,e=happy/~19-,1=envS/letter~0-6,1=envSOpen/~6-11,Y=heart/~19-,K:a=nod|' +
  'rickroll:b=leanR/squash/leanL/stand~4,e=happy/open~c,1=micStand/micSink1~0-31,1=micSink2/~34-,y=note,K:a=stand/nod~c,K:w=cheer,C:L=up/stub~c,C:R=stub/up~c|' +
  'readAlong:e=open/open/half/half~l,e=open/~0-2,e=open/~14-,z=0/0/1/1~l,z=0/~0-2,z=0/~14-,N:l=stand/stand/crouch/crouch~l,N:l=stand/~0-2,N:l=stand/~14-,C:y=note|' +
  'yawn:e=half,e=shut/~2-9,m=small/~0-2,m=yawn/~2-9,y=tilde/~4-9,K:a=nod/~0-9,K:t=puff/~2-9,K:t=curl/~9-,C:b=tall/~2-9,C:L=up/~2-9,C:R=up/~2-9|' +
  'wave:e=happy,K:a=nod,K:w=upR/upR/none/none~l,K:w=none/~12-,K:y=note,C:R=up/up/waveOut/waveOut~l,C:R=stub/~12-,C:y=note/heart~0-12|' +
  'slashPlan:b=turnR,1=blueprint,e=happy/open~14-,z=1/~8-11,l=crouch/~8-11,y=spark/note~14-,K:a=nod,K:w=write1,K:t=sway,C:R=front|' +
  'slashGoal:0=goalFlame1/goalFlame0~c,b=squash/stand~0-8,l=crouch/stand~0-8,e=happy/squint~14-,1=headband,y=spark,K:a=nod/stand~0-8,K:w=cheer/up~0-8,K:t=puff,C:L=front/up~0-8,C:R=front/up~0-8|' +
  'slashBoost:e=wide,1=goggles,2=iceCrystal/iceCrystalSpin/iceCrystalHi/iceCrystalSpin~4,y=spark,K:a=stand,K:w=up,K:t=puff,C:L=up,C:R=up|' +
  'slashTeam:e=happy,1=flag0/flag1~c,y=spark,C:R=up,K:a=stand,K:w=upR,K:t=puff|' +
  'slashBrowser:0=waveSplash1/waveSplash0~c,b=leanR/turnR~c,1=shadesProp,2=surfboard,y=spark,K:a=airplane,K:t=puff|' +
  'slashCompact:b=squash/leanR~c,b=stand/~16-,l=crouch/stand~c,l=stand/~16-,e=happy/squint~16-,1=cloudBig/cubeGlow~0-9,1=cloudMid/~9-16,y=spark/~16-,K:a=stand/nod~16-,K:w=up/cheer~16-,K:t=puff/sway~16-,C:L=up/front~16-,C:R=up/front~16-|' +
  'slashSchedule:1=hourglass1/hourglass0~c,2=pocketWatch,e=half/open~c,e=happy/~10-14,z=1/~10-14,l=crouch/~10-14,y=note,K:a=nod,K:t=sway,C:R=front|' +
  'slashGrill:e=squint,1=spotlight,2=micHand,y=q,C:R=front,K:a=nod,K:w=write1,K:t=curl|' +
  'slashLearnBook:e=half/open~c,1=book0/book1~c,y=note,C:R=front,K:a=nod,K:w=write1,K:t=sway|' +
  'slashLearnBulb:1=bulbOn/bulbOff~9-,e=happy/half~9-,y=spark/q~9-,K:a=stand/nod~9-,K:t=puff/curl~9-,C:R=up/~9-|' +
  'nightSip:e=half/happy~c,1=hotCup0/hotCup1~c,y=tilde,C:R=front,K:a=nod,K:t=curl|' +
  'feedCoffee:e=happy,1=hotCup0/hotCup1~c,y=heart,C:R=front,K:a=nod/stand~f,K:t=up/puff~f|' +
  'feedDonut:b=squash/stand~c,l=crouch/stand~c,e=happy,1=donut0/donut1~0-10,y=heart,K:a=nod/stand~c,K:t=up/puff~c,C:R=front';

const DSL_KEY_MAP = {
  0: 'backProp', sh: 'shadow', b: 'body', e: 'eyes', l: 'legs', L: 'clawL', R: 'clawR',
  a: 'ears', w: 'paws', t: 'tail', m: 'mouth', 1: 'prop1', 2: 'prop2', y: 'extraSym', Y: 'forceSym', z: 'sink',
};

const parsedDsl = Object.create(null);
for (const seg of POSE_DSL_RAW.split('|')) {
  const idx = seg.indexOf(':');
  parsedDsl[seg.slice(0, idx)] = seg.slice(idx + 1).split(',').map((kv) => {
    let scope = '';
    let rest = kv;
    if (rest[1] === ':') { scope = rest[0]; rest = rest.slice(2); }
    const eq = rest.indexOf('=');
    const prop = DSL_KEY_MAP[rest.slice(0, eq)];
    const rawV = rest.slice(eq + 1);
    if (rawV === '~') return [scope, prop, 0, null];
    const tIdx = rawV.lastIndexOf('~');
    if (tIdx >= 0) {
      const mode = rawV.slice(tIdx + 1);
      const parts = rawV.slice(0, tIdx).split('/').map((x) => (x === '~' ? null : x));
      const di = mode.indexOf('-');
      return [scope, prop, di >= 0 ? [+mode.slice(0, di), mode.slice(di + 1) ? +mode.slice(di + 1) : 1e9] : mode, parts];
    }
    return [scope, prop, 0, prop === 'sink' ? +rawV : rawV];
  });
}
export const POSE_DSL = Object.freeze(parsedDsl);

function applyDslPose(state, rules, ctx) {
  for (const [sc, prop, mode, val] of rules) {
    if (sc && (sc === 'C' ? ctx.isFelineRig : sc === 'K' ? !ctx.isFelineRig : sc === 'S' ? !ctx.isCat : sc === 'W' ? !ctx.isWhale : ctx.isWhale)) continue;
    let nextVal = val;
    if (mode) {
      if (Array.isArray(mode)) nextVal = val[ctx.lt >= mode[0] && ctx.lt < mode[1] ? 0 : 1];
      else if (mode === 'f') nextVal = val[ctx.frameMod ? 0 : 1];
      else if (mode === 'c') nextVal = val[ctx.clipMod ? 0 : 1];
      else if (mode === '4') nextVal = val[ctx.phase4];
      else if (mode === '3') nextVal = val[ctx.tickIdx % 3];
      else if (mode === 'l') nextVal = val[ctx.lt % val.length];
      if (nextVal === '') continue;
    }
    if (prop === 'extraSym') { if (!ctx.sym) state.extraSym = nextVal; }
    else if (prop === 'forceSym') state.extraSym = nextVal;
    else state[prop] = prop === 'sink' && nextVal !== null ? +nextVal : nextVal;
  }
}

export const POSE_RECIPES = Object.freeze({
  idle: null,
  orchestrator(s, { tickIdx }) {
    s.prop1 = floor(tickIdx / 6) % 2 === 1 ? 'iceCrystalHi' : 'iceCrystal';
  },
  squash(s, { isFelineRig, isWhale, p }) {
    s.shadow = 'w14'; s.body = 'squash'; s.legs = isWhale ? null : 'crouch';
    if (isFelineRig) { s.ears = 'nod'; s.eyes = 'half'; if (isWhale) s.paws = 'tuck'; }
    else s.eyes = shiftFrame(p.eyes.squint, 0, 1);
  },
  loaf(s, { isCat, isWhale, poseKey, tickIdx }) {
    if (!isCat && !isWhale) return;
    s.shadow = 'w14'; s.ears = 'loaf'; s.body = 'loaf'; s.legs = null;
    if (isWhale) s.paws = 'tuck';
    s.eyes = 'loafShut';
    s.tail = poseKey === 'sleep' || isWhale ? 'loaf' : floor(tickIdx / 4) % 2 ? 'loaf' : 'curl';
  },
  sleep(s, c) {
    if (c.isCat || c.isWhale) POSE_RECIPES.loaf(s, c);
    else if (c.isDragon) { s.shadow = 'w14'; s.body = 'squash'; s.ears = 'loaf'; s.eyes = 'shut'; s.legs = 'tuck'; s.paws = 'tuck'; s.tail = 'curl'; }
    else { s.body = 'squash'; s.eyes = 'shut'; s.legs = 'tuck'; }
  },
  walk(s, { isCat, isDragon, isWhale, tickIdx, opts }) {
    const b = floor(tickIdx / 2) % 4;
    if (isWhale) {
      s.legs = null; if (b % 2 === 0) s.sink = -1;
      s.body = opts.dir === 'left' ? 'turnL' : 'turnR';
      s.paws = b < 2 ? 'flap' : 'none'; s.tail = b < 2 ? 'puff' : 'sway';
      return;
    }
    s.legs = ['walkA', 'stand', 'walkB', 'stand'][b];
    if (b % 2 === 0) s.sink = 1;
    if (isCat) s.tail = b < 2 ? 'up' : 'sway';
    else if (isDragon) { s.body = opts.dir === 'left' ? 'turnL' : 'turnR'; s.paws = b % 2 === 0 ? 'cheer' : 'none'; s.tail = b < 2 ? 'up' : 'sway'; }
    else s.body = opts.dir === 'left' ? 'turnL' : 'turnR';
  },
  plant(s, { isFelineRig, lt, sym, p }) {
    s.legs = lt < 8 ? 'crouch' : 'stand';
    if (isFelineRig) {
      s.ears = 'nod'; s.body = lt < 8 ? 'squash' : 'stand'; s.eyes = lt >= 16 && lt <= 24 ? 'happy' : 'open';
      s.prop1 = pickStage(PLANT_STAGES_K, lt, 'wilt2'); s.prop2 = lt >= 17 && lt < 21 ? 'd1' : null;
    } else {
      s.body = lt < 8 ? 'squash2' : 'stand'; s.clawR = lt < 8 ? 'low' : 'stub';
      s.eyes = lt < 8 ? shiftFrame(p.eyes.open, 0, 3) : lt >= 16 && lt <= 24 ? 'happy' : lt > 24 ? 'half' : 'open';
      s.prop1 = pickStage(PLANT_STAGES_C, lt, 'wilt3');
      s.prop2 = lt >= 17 && lt < 21 ? 'd1' : lt >= 21 && lt < 23 ? 'd2' : null;
      s.extraSym = lt > 28 ? SYMS.sweat : sym;
    }
  },
  butterfly(s, { isFelineRig, lt, clipMod, sym }) {
    const lp = lt % 16 >= 8;
    const rest = lt >= 24 && lt <= 30;
    s.eyes = rest ? 'happy' : lp ? 'openL' : 'openR';
    s.prop1 = rest ? 'bfRest' : lp ? (clipMod ? 'bfLeftUp' : 'bfLeftDn') : clipMod ? 'bfUp' : 'bfDn';
    s.extraSym = rest ? SYMS.spark : sym;
    if (isFelineRig) { s.ears = rest ? 'nod' : 'stand'; s.tail = clipMod ? 'sway' : 'puff'; }
    else s.clawR = lt % 10 < 5 ? 'reach1' : 'stub';
  },
  onFire(s, { lt }) {
    const cool = lt >= 30;
    s.backProp = cool ? null : `fire${lt < 5 ? 1 : lt < 10 ? 2 : 3}${lt % 4}`;
    s.prop1 = 'mug'; s.eyes = 'open'; s.extraSym = cool ? PROPS.smoke : SYMS[`fireSpark${lt % 3}`];
  },
  siren(s, { isFelineRig, lt, clipMod }) {
    const blue = floor(lt / 6) % 2 ? 'B' : '';
    const idx = lt % 4;
    const beam = ['beamL', 'beamF', 'beamR', null][idx];
    s.body = clipMod ? 'squash' : 'stand'; s.eyes = 'wide';
    s.prop1 = ['sirenL', 'sirenF', 'sirenR', 'sirenDim'][idx] + blue;
    s.prop2 = beam ? beam + blue : null;
    s.extraSym = clipMod ? SYMS.bang : SYMS.sweat;
    if (isFelineRig) s.ears = 'airplane';
  },
  lookNod(s, { isFelineRig, lt, opts, sym }) {
    const fL = opts.dir === 'left';
    const at = Number(opts.clipParam ?? (isFelineRig ? 9 : 5));
    const nod = lt >= at && lt < at + 2;
    s.body = fL ? 'turnL' : 'turnR'; s.eyes = nod ? 'happy' : fL ? 'openL' : 'openR';
    if (nod) { s.sink = 1; s.legs = 'crouch'; }
    s.extraSym = sym || (lt >= at + 2 && lt < at + 8 ? (isFelineRig ? SYMS.heart : SYMS.note) : null);
  },
  gaze(s, { isCat, isDragon, opts }) {
    const fL = opts.dir === 'left';
    const up = opts.clipParam === 1;
    s.body = fL ? 'turnL' : 'turnR';
    s.eyes = up ? (fL ? 'upL' : 'upR') : fL ? 'openL' : 'openR';
    if ((isCat || isDragon) && (opts.earTwitch === 'L' || opts.earTwitch === 'R')) s.ears = `twitch${opts.earTwitch}`;
  },
});

export const ALL_POSE_KEYS = Object.freeze(
  Array.from(new Set([...Object.keys(POSE_DSL), ...Object.keys(POSE_RECIPES), 'yawnStretch']))
);

const resolvePart = (dict, val) => (typeof val === 'string' ? dict[val] || null : val || null);

function normalizeClipOpts(frameOverride, fx) {
  if (typeof frameOverride === 'number' && isFin(frameOverride)) {
    return { ...(fx && typeof fx === 'object' ? fx : {}), clipTick: frameOverride };
  }
  if (frameOverride && typeof frameOverride === 'object') {
    return fx && typeof fx === 'object' ? { ...frameOverride, ...fx } : frameOverride;
  }
  return fx && typeof fx === 'object' ? fx : {};
}

export function buildClipLayers(kind = 'clawd', poseKey = 'idle', tickIdx = 0, frameOverride = null, fx = null) {
  const opts = normalizeClipOpts(frameOverride, fx);
  const normKind = kind === 'crab' ? 'clawd' : kind;
  if (poseKey === 'yawnStretch') {
    const lt = Number(opts.clipTick ?? tickIdx);
    const first = lt < YAWN_STRETCH_SPLIT;
    return buildClipLayers(normKind, first ? 'yawn' : 'stretch', tickIdx, null, { ...opts, clipTick: first ? lt : lt - YAWN_STRETCH_SPLIT });
  }
  const isCat = normKind === 'cat';
  const isDragon = normKind === 'dragon';
  const isWhale = normKind === 'whale';
  const isFelineRig = isCat || isDragon || isWhale;
  const p = isCat ? CAT_PARTS : isDragon ? DRAGON_PARTS : isWhale ? WHALE_PARTS : CLAWD_PARTS;
  const tIdx = max(0, floor(Number(tickIdx) || 0));
  const frameMod = tIdx % 2;
  const phase4 = tIdx % 4;
  const sym = opts.sym ? (typeof opts.sym === 'string' ? SYMS[opts.sym] : opts.sym) : null;
  const lt = max(0, floor(Number(opts.clipTick ?? tIdx)));
  const clipMod = lt % 2;
  const blinkStage = opts.blinkStage || (opts.blink ? 'closed' : null);

  const s = {
    backProp: null, shadow: opts.noShadow ? null : 'w12', body: 'stand',
    eyes: opts.eyeScan === -1 ? 'openL' : opts.eyeScan === 1 ? 'openR' : 'open',
    legs: isWhale ? null : 'stand', mouth: null, prop1: null, prop2: null, extraSym: sym, sink: 0,
    clawL: isFelineRig ? null : 'stub', clawR: isFelineRig ? null : 'stub',
    ears: isFelineRig ? 'stand' : null, paws: isFelineRig ? 'none' : null,
    tail: isFelineRig ? ['up', 'sway', 'curl', 'up'][phase4] : null,
  };

  const ctx = { isCat, isDragon, isWhale, isFelineRig, p, poseKey, tickIdx: tIdx, lt, frameMod, clipMod, phase4, opts, sym };
  if (hasOwn(POSE_RECIPES, poseKey)) {
    if (POSE_RECIPES[poseKey]) POSE_RECIPES[poseKey](s, ctx);
  } else if (POSE_DSL[poseKey]) {
    applyDslPose(s, POSE_DSL[poseKey], ctx);
  }

  if (isFelineRig && s.body === 'squash' && s.ears === 'stand') s.ears = 'nod';
  if (isDragon && (poseKey === 'happy' || poseKey === 'pet' || poseKey === 'cheer')) s.paws = frameMod ? 'up' : 'cheer';
  if (isDragon && (poseKey === 'peek' || poseKey === 'peekOpen')) s.paws = 'tuck';
  if (isWhale && (poseKey === 'happy' || poseKey === 'pet') && !s.prop1) s.prop1 = frameMod ? 'whaleSpout1' : 'whaleSpout0';
  if (isWhale && poseKey === 'flat') s.tail = 'loaf';
  if (isFelineRig && SLOW_TAIL_POSES.has(poseKey)) s.tail = opts.reduced ? 'up' : floor(tIdx / 3) % 2 ? 'sway' : 'up';

  if (poseKey === 'idle' || poseKey === 'orchestrator') {
    if (isCat || isDragon) {
      if (opts.earTwitch === 'L' || opts.earTwitch === 'R') s.ears = `twitch${opts.earTwitch}`;
      if (isDragon && opts.clawSnap) s.paws = 'cheer';
    } else if (isWhale) {
      if (opts.earTwitch) s.tail = 'puff';
      if (opts.clawSnap) s.paws = 'flap';
    } else if (opts.clawSnap === 'L' || opts.clawSnap === 'R') {
      s[`claw${opts.clawSnap}`] = 'open';
    }
    if (opts.breath) { s.sink = 1; if (!isWhale) s.legs = 'crouch'; if (s.shadow) s.shadow = 'w14'; }
  }
  if (isWhale && s.sink > 0) { if (s.body === 'stand') s.body = 'squash'; s.sink = 0; }

  const backProp = resolvePart(PROPS, s.backProp);
  const shadow = resolvePart(p.shadow, s.shadow);
  const legs = resolvePart(p.legs, s.legs);
  const body = resolvePart(p.body, s.body);
  const mouth = resolvePart(p.mouth, s.mouth);
  let eyes = resolvePart(p.eyes, s.eyes);
  const prop1 = resolvePart(PROPS, s.prop1);
  const prop2 = resolvePart(PROPS, s.prop2);
  const extraSym = resolvePart(SYMS, s.extraSym) || (typeof s.extraSym === 'object' ? s.extraSym : null);

  if (blinkStage && BLINKABLE_POSES.has(poseKey)) {
    const eyeDx = eyes === p.eyes.open ? 0 : eyes === p.eyes.openL ? -1 : eyes === p.eyes.openR ? 1 : null;
    if (eyeDx !== null) eyes = shiftFrame(blinkStage === 'half' ? p.eyes.half : p.eyes.blink, eyeDx, 0);
  }

  const sh = (frame) => (s.sink ? shiftFrame(frame, 0, s.sink) : frame);
  if (!isFelineRig) {
    let clawL = resolvePart(p.clawL, s.clawL);
    let clawR = resolvePart(p.clawR, s.clawR);
    if (s.body === 'squash') {
      if (clawL === p.clawL.up) clawL = shiftFrame(clawL, 0, 2);
      if (clawR === p.clawR.up) clawR = shiftFrame(clawR, 0, 2);
    }
    let crystal = null;
    if ((opts.crystal || opts.orchestrator) && poseKey !== 'orchestrator' && !CRYSTAL_HIDE_POSES.has(poseKey) && !(extraSym && !CRYSTAL_OK_SYMS.has(extraSym))) {
      crystal = (opts.crystalBob ?? (floor(tIdx / 6) % 2 === 1)) ? PROPS.iceCrystalHi : PROPS.iceCrystal;
    }
    return [backProp, shadow, legs, sh(body), sh(mouth), sh(eyes), sh(clawL), sh(clawR), prop1, prop2, crystal, extraSym].filter(Boolean);
  }

  return [
    backProp, shadow, sh(resolvePart(p.tail, s.tail)), legs, sh(body), sh(mouth),
    sh(resolvePart(p.ears, s.ears)), sh(eyes), sh(resolvePart(p.paws, s.paws)), prop1, prop2, extraSym,
  ].filter(Boolean);
}

const LAYER_SIG_MAP = new WeakMap();

export function computeLayersSignature(layers, opts = null) {
  if (!Array.isArray(layers)) return '';
  let key = '';
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    if (!layer) continue;
    let sig = LAYER_SIG_MAP.get(layer);
    if (sig === undefined) {
      sig = Array.isArray(layer.rows) ? `${layer.ox || 0},${layer.oy || 0},${layer.grounded ? 1 : 0}:${layer.rows.join('/')}` : String(i);
      LAYER_SIG_MAP.set(layer, sig);
    }
    key += (key ? '|' : '') + sig;
  }
  if (!opts || typeof opts !== 'object') return key;
  return `${key}#${opts.mirror ? 1 : 0}:${opts.tyPx || 0}:${opts.sqW || 0}:${opts.sqH || 0}:${opts.rotDeg || 0}:${opts.tintState || ''}:${opts.cw || 0}:${opts.ch || 0}`;
}

export const computeLayersFrameIdx = computeLayersSignature;

// ── Time-of-Day Habitat System (11 crispEdges pixel props + warm/prism ambient glow) ──
export const HABITAT_MODES = Object.freeze([
  'lamp', 'lantern', 'candle', 'campfire', 'crystal', 'starjar', 'cactus', 'hourglass', 'coffee', 'books', 'vinyl',
]);
export const HABITAT_LIGHT_KIND = Object.freeze({
  lamp: 'warm', lantern: 'warm', candle: 'warm', campfire: 'warm', crystal: 'prism', starjar: 'prism',
});
export const HABITAT_POOLS = Object.freeze({
  night: Object.freeze(['lamp', 'lantern', 'candle', 'campfire', 'crystal', 'starjar']),
  morning: Object.freeze(['coffee', 'cactus', 'books']),
  afternoon: Object.freeze(['cactus', 'coffee', 'books', 'vinyl', 'crystal']),
  evening: Object.freeze(['lantern', 'lamp', 'starjar', 'candle', 'vinyl']),
});

export function resolveHabitatModeForTime(nowMs = Date.now(), seed = 0, scheduleUntil = 0) {
  const t = isFin(nowMs) ? nowMs : Date.now();
  if (isFin(scheduleUntil) && t < scheduleUntil) return 'hourglass';
  const hour = new Date(t).getHours();
  const pool = hour >= 21 || hour < 6 ? HABITAT_POOLS.night : hour < 11 ? HABITAT_POOLS.morning : hour < 17 ? HABITAT_POOLS.afternoon : HABITAT_POOLS.evening;
  return pool[abs(floor(t / 864e5) * 7 + hour + floor(Number(seed) || 0)) % pool.length];
}

const HABITAT_SVG_CACHE = Object.create(null);

export function buildHabitatSvgUri(mode = 'cactus') {
  const validMode = HABITAT_MODES.includes(mode) ? mode : 'cactus';
  if (HABITAT_SVG_CACHE[validMode]) return HABITAT_SVG_CACHE[validMode];
  const spr = PROPS[`hab${validMode[0].toUpperCase()}${validMode.slice(1)}`] || PROPS.habCactus;
  if (!spr || !spr.rows) return '';
  const cell = 3;
  const oy = max(0, floor(30 / cell) - spr.rows.length);
  const pal = PALETTES.clawd;
  const rects = [];
  for (let ry = 0; ry < spr.rows.length; ry++) {
    const row = spr.rows[ry];
    const py = (oy + spr.oy + ry) * cell;
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx];
      const col = ch !== '.' && ch !== ' ' ? pal[ch] : '';
      if (!col) continue;
      let run = 1;
      while (rx + run < row.length && row[rx + run] === ch) run++;
      rects.push(`<rect x="${(spr.ox + rx) * cell}" y="${py}" width="${cell * run}" height="${cell}" fill="${col}"/>`);
      rx += run - 1;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="30" viewBox="0 0 24 30" shape-rendering="crispEdges">${rects.join('')}</svg>`;
  return (HABITAT_SVG_CACHE[validMode] = `data:image/svg+xml,${encodeURIComponent(svg)}`);
}

export function buildHabitatCssUrl(mode = 'cactus') {
  const uri = buildHabitatSvgUri(mode);
  return uri ? `url("${uri}")` : '';
}

export function evalActorHabLight(actorCx = 0, actorFootY = 0, stageWidth = 720, mode = 'lamp', dark = true, accentKey = 'follow') {
  const lightKind = HABITAT_LIGHT_KIND[mode] || null;
  const isDark = dark !== false;
  if (!lightKind) return { lv: 0, dir: 0, tone: 'amber', toneKey: 'amber', lightKind: null, dark: isDark, strength: 0, rgb: null };
  const tone = lightKind === 'warm'
    ? 'amber'
    : (accentKey === 'cobalt' || accentKey === 'iris' || accentKey === 'amber' || accentKey === 'mono' || accentKey === 'warm') ? accentKey : 'default';
  const sw = isFin(stageWidth) && stageWidth > 0 ? stageWidth : 720;
  const dxH = Number(actorCx || 0) - max(24, sw - 40);
  const dist = max(0, 1 - abs(dxH) / 240);
  const vert = max(0, 1 - abs(Number(actorFootY || 0)) / 56);
  const str = dist * (0.45 + 0.55 * dist) * vert * (isDark ? 1 : 0.55);
  const lv = round(str * 10);
  const dir = lv > 0 && abs(dxH) > 24 ? (dxH < 0 ? clamp(round(-dxH / 42), 1, 2) : -clamp(round(dxH / 42), 1, 2)) : 0;
  const pal = RIM_PALS[tone] || RIM_PALS.amber;
  const offset = isDark ? 0 : 2;
  return { lv, dir, tone, toneKey: tone, lightKind, dark: isDark, strength: round(str * 100) / 100, rgb: [pal[offset], pal[offset + 1]] };
}

// ── 9 Declarative /slash Micro-Theater Specs & Daily Idle Vignette / Duet Pool ──
const fzStep = (step) => Object.freeze(step);
const mkSlash = (id, durationMs, workerSteps, partnerSteps, extra = null) => Object.freeze({
  id, command: `/${id}`, durationMs,
  steps: Object.freeze([
    ...workerSteps.map((s) => fzStep({ role: 'worker', ...s })),
    ...partnerSteps.map((s) => fzStep({ role: 'partner', ...s })),
  ]),
  workerSteps: Object.freeze(workerSteps.map(fzStep)),
  partnerSteps: Object.freeze(partnerSteps.map(fzStep)),
  ...(extra || {}),
});

export const SLASH_THEATER_SPECS = Object.freeze({
  plan: mkSlash('plan', 2600, [{ atMs: 0, pose: 'slashPlan', durationMs: 2600 }], [
    { atMs: 0, pose: 'tilt', durationMs: 1300, rot: -8, sym: 'q', faceLeader: true },
    { atMs: 1350, pose: 'lookNod', durationMs: 1200, faceLeader: true, param: 2 },
  ]),
  goal: mkSlash('goal', 2600, [{ atMs: 0, pose: 'slashGoal', durationMs: 2600 }], [{ atMs: 0, pose: 'salute', durationMs: 2400, sym: 'spark' }]),
  boost: mkSlash('boost', 2600, [{ atMs: 0, pose: 'slashBoost', durationMs: 2600 }], [{ atMs: 0, pose: 'wow', durationMs: 2200, sym: 'spark' }], { chromaBurst: 12, hop: true }),
  teamwork: mkSlash('teamwork', 2800, [{ atMs: 0, pose: 'slashTeam', durationMs: 2800 }], [{ atMs: 0, pose: 'salute', durationMs: 2600, sym: 'spark' }], { aliases: Object.freeze(['swarm']), miniWaveGather: true }),
  browser: mkSlash('browser', 2600, [{ atMs: 0, pose: 'slashBrowser', durationMs: 2600 }], [{ atMs: 0, pose: 'wow', durationMs: 2200, sym: 'spark' }], { surfGlidePx: 28 }),
  compact: mkSlash('compact', 2800, [{ atMs: 0, pose: 'slashCompact', durationMs: 2800 }], [{ atMs: 0, pose: 'slashCompact', durationMs: 2800 }], { allActors: true, mirrorSpecies: Object.freeze(['cat', 'whale']) }),
  schedule: mkSlash('schedule', 2600, [{ atMs: 0, pose: 'slashSchedule', durationMs: 2600 }], [{ atMs: 0, pose: 'lookNod', durationMs: 2200, faceLeader: true, param: 3 }], { habitatOverride: 'hourglass', scheduleWatchMs: 1800000 }),
  'grill-me': mkSlash('grill-me', 2600, [{ atMs: 0, pose: 'slashGrill', durationMs: 2600 }], [{ atMs: 0, pose: 'lookNod', durationMs: 2400, faceLeader: true, param: 4 }]),
  learn: mkSlash('learn', 2600, [{ atMs: 0, pose: 'slashLearnBulb', durationMs: 2600 }], [{ atMs: 0, pose: 'slashLearnBook', durationMs: 2600 }], {
    allActors: true,
    poseBySpecies: Object.freeze({ cat: 'slashLearnBook', dragon: 'slashLearnBook', clawd: 'slashLearnBulb', whale: 'slashLearnBulb' }),
  }),
  swarm: mkSlash('teamwork', 2800, [{ atMs: 0, pose: 'slashTeam', durationMs: 2800 }], [{ atMs: 0, pose: 'salute', durationMs: 2600, sym: 'spark' }], { aliasOf: 'teamwork', miniWaveGather: true }),
});

export function resolveSlashTheaterSpec(rawCmd) {
  if (!rawCmd || typeof rawCmd !== 'string') return null;
  const cmd = rawCmd.replace(/^\/+/, '').trim().split(/\s+/)[0].toLowerCase();
  if (!cmd) return null;
  const norm = cmd === 'swarm' ? 'teamwork' : (cmd === 'grill_me' || cmd === 'grillme' ? 'grill-me' : cmd);
  return hasOwn(SLASH_THEATER_SPECS, norm) ? SLASH_THEATER_SPECS[norm] : null;
}

export const resolveSlashTheater = resolveSlashTheaterSpec;

const DAILY_BASE = ['letter', 'plant', 'butterfly', 'walk'];
export const DAILY_THEATER_POOL = Object.freeze({
  bySpecies: Object.freeze({
    clawd: Object.freeze(['polish', 'eat', 'stretch', 'spinHop', 'wave', 'yawn', ...DAILY_BASE]),
    cat: Object.freeze(['groom', 'eatFish', 'chaseDot', 'catStretch', 'yawnStretch', ...DAILY_BASE]),
    dragon: Object.freeze(['dragonFlame', 'polish', 'eat', 'stretch', 'spinHop', 'wave', 'yawn', ...DAILY_BASE]),
    whale: Object.freeze(['whaleSpout', 'eatFish', 'spinHop', 'wave', 'yawn', ...DAILY_BASE]),
  }),
  weights: Object.freeze({ wave: 1.3, yawn: 0.6, yawnStretch: 1.1, dragonFlame: 2.2, whaleSpout: 2.2 }),
  nightBoost: Object.freeze(['yawn', 'yawnStretch', 'stretch', 'catStretch']),
  clipDurationMs: Object.freeze({ default: 3600, wave: 1500, yawn: 1300, yawnStretch: 2200, dragonFlame: 2400, whaleSpout: 2400 }),
  easterEggs: Object.freeze(['onFire', 'cheerSticks', 'rickroll', 'siren']),
  duets: Object.freeze({
    chatGreet: Object.freeze({ id: 'chatGreet', weight: 0.4, durationMs: 2500, miniCrabsWave: true }),
    lookNod: Object.freeze({ id: 'lookNod', weight: 0.25, durationMs: 2500, miniCrabsWave: false }),
    catRub: Object.freeze({ id: 'catRub', weight: 0.2, durationMs: 3600, miniCrabsWave: false }),
    readAlong: Object.freeze({ id: 'readAlong', weight: 0.15, durationMs: 2500, miniCrabsWave: false }),
  }),
});

export function pickDailyVignette(species = 'clawd', isNight = false, rng = Math.random) {
  const norm = species === 'crab' ? 'clawd' : species;
  const pool = DAILY_THEATER_POOL.bySpecies[norm] || DAILY_THEATER_POOL.bySpecies.clawd;
  const nightSet = new Set(DAILY_THEATER_POOL.nightBoost);
  const weights = pool.map((k) => (DAILY_THEATER_POOL.weights[k] ?? 1) * (isNight && nightSet.has(k) ? 3 : 1));
  let r = rng() * weights.reduce((acc, w) => acc + w, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r < 0) return { pose: pool[i], durationMs: DAILY_THEATER_POOL.clipDurationMs[pool[i]] || DAILY_THEATER_POOL.clipDurationMs.default };
  }
  const last = pool[pool.length - 1];
  return { pose: last, durationMs: DAILY_THEATER_POOL.clipDurationMs[last] || DAILY_THEATER_POOL.clipDurationMs.default };
}

export function buildDuetScript(duetKey = 'chatGreet', actors = []) {
  const list = Array.isArray(actors) ? actors.filter(Boolean) : [];
  if (!list.length) return { id: duetKey, durationMs: 2500, steps: [] };
  const faceToward = (from, to) => (!from || !to || (to.x ?? 0) >= (from.x ?? 0) ? 'right' : 'left');
  if (duetKey === 'lookNod') {
    const steps = [];
    for (let i = 0; i < list.length; i += 2) {
      const a = list[i];
      const b = list[i + 1];
      if (b) {
        const f = faceToward(a, b);
        steps.push({ atMs: 0, actorId: a.id, pose: 'lookNod', durationMs: 2000, face: f, param: 5 });
        steps.push({ atMs: 0, actorId: b.id, pose: 'lookNod', durationMs: 2000, face: f === 'right' ? 'left' : 'right', param: 9 });
      } else {
        steps.push({ atMs: 0, actorId: a.id, pose: 'lookNod', durationMs: 2000, face: 'left', param: 5 });
      }
    }
    return { id: 'lookNod', durationMs: 2500, steps };
  }
  if (duetKey === 'readAlong') {
    return { id: 'readAlong', durationMs: 2500, steps: list.map((a, idx) => ({ atMs: 0, actorId: a.id, pose: 'readAlong', durationMs: 1600, sym: idx % 2 === 0 ? 'note' : null })) };
  }
  if (duetKey === 'catRub') {
    const cat = list.find((a) => a.kind === 'cat' || a.species === 'cat');
    const buddy = list.find((a) => a !== cat && (a.kind === 'clawd' || a.species === 'clawd')) || list.find((a) => a !== cat);
    if (cat && buddy) {
      const dir = (buddy.x ?? 0) < (cat.x ?? 0) ? -1 : 1;
      const walkTicks = min(16, round(max(0, abs((buddy.x ?? 0) - (cat.x ?? 0)) - 46) / 1.4));
      const walkMs = walkTicks * 100;
      const steps = [];
      if (walkTicks >= 2) steps.push({ atMs: 0, actorId: cat.id, pose: 'walk', durationMs: walkMs, patrolDir: dir });
      steps.push({ atMs: walkMs, actorId: cat.id, pose: 'groom', durationMs: 1600, mirror: dir < 0 });
      steps.push({ atMs: walkMs + 400, actorId: buddy.id, pose: 'pet', durationMs: 1300, sym: 'heart' });
      if (walkTicks >= 2) steps.push({ atMs: walkMs + 1700, actorId: cat.id, pose: 'walk', durationMs: walkMs, patrolDir: -dir });
      return { id: 'catRub', durationMs: walkMs * 2 + 2000, steps, resetHomeAtMs: walkMs * 2 + 1800 };
    }
  }
  return {
    id: 'chatGreet',
    durationMs: 2500,
    miniCrabsWave: true,
    steps: list.map((a) => {
      const k = a.kind || a.species;
      if (k === 'dragon') return { atMs: 0, actorId: a.id, pose: 'dragonFlame', durationMs: 2200, sym: 'spark' };
      if (k === 'whale') return { atMs: 0, actorId: a.id, pose: 'whaleSpout', durationMs: 2200, sym: 'heart' };
      if (k === 'cat') return { atMs: 0, actorId: a.id, pose: 'chatGreet', durationMs: 2400, mirror: true, sym: 'note' };
      return { atMs: 0, actorId: a.id, pose: 'chatGreet', durationMs: 2400, sym: 'heart' };
    }),
  };
}
