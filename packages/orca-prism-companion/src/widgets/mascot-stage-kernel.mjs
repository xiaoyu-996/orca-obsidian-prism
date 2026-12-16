// Self-Contained Pixel Mascot Stage Kernel (Atlas, Squash, 40+ Poses, 11 Habitats, 18-Item Bond, Physics).

import { PX, TICK, DOZE_TICK, PALETTES, RIM_PALS, CLAWD_PARTS, CAT_PARTS, DRAGON_PARTS, WHALE_PARTS, PROPS, SYMS, MINI_SPRITES, MINI_ANIM_FRAMES, CHROMA_HEX } from '../../../prism-shared/mascot-atlas.mjs';
import { POSE_DSL, BLINK_SINGLE, BLINK_DOUBLE, HABITAT_MODES, HABITAT_LIGHT_KIND, HABITAT_POOLS, SLASH_THEATER_SPECS, DAILY_THEATER_POOL } from '../../../prism-shared/mascot-poses.mjs';
import { BOND_STORAGE_KEY, BOND_PET_SPECIES, BOND_LEVELS, BOND_CODEX_ITEMS, INTERACTION_TO_CODEX } from '../../../prism-shared/mascot-bond.mjs';
import { SPECIES_DEF } from '../../../prism-shared/mascot-tavern-core.mjs';
import { MASCOT_CAMPS, CAMP_TO_SPECIES, SPECIES_TO_CAMP } from '../../../prism-shared/agent-accents.mjs';

export const SERIALIZED_MASCOT_STAGE_DATA = Object.freeze({
  PX, TICK, DOZE_TICK, PALETTES, RIM_PALS, CLAWD_PARTS, CAT_PARTS, DRAGON_PARTS, WHALE_PARTS,
  PROPS, SYMS, MINI_SPRITES, MINI_ANIM_FRAMES, CHROMA_HEX,
  POSE_DSL, BLINK_SINGLE, BLINK_DOUBLE, HABITAT_MODES, HABITAT_LIGHT_KIND, HABITAT_POOLS,
  SLASH_THEATER_SPECS, DAILY_THEATER_POOL,
  BOND_STORAGE_KEY, BOND_PET_SPECIES, BOND_LEVELS, BOND_CODEX_ITEMS, INTERACTION_TO_CODEX,
  SPECIES_DEF, MASCOT_CAMPS, CAMP_TO_SPECIES, SPECIES_TO_CAMP,
});

export function createMascotStageKernel(DATA) {
  const { max, min, round, abs, floor, random } = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v));
  const isFin = Number.isFinite;
  const isFn = (v) => typeof v === 'function';
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  const PX_SZ = DATA.PX || 3;
  const PROPS_D = DATA.PROPS;
  const SYMS_D = DATA.SYMS;
  const RIGID_SET = new Set([...Object.values(PROPS_D), ...Object.values(SYMS_D)]);
  const BLINKABLE = new Set(['idle', 'walk', 'lookNod', 'readAlong', 'gaze', 'orchestrator']);
  const SLOW_TAIL = new Set(['idle', 'lookNod', 'readAlong', 'gaze', 'orchestrator']);
  const CRYSTAL_HIDE = new Set(['siren', 'onFire', 'cheerSticks', 'peek', 'peekOpen', 'flat', 'rickroll', 'carry', 'whaleSpout', 'slashGoal', 'slashBoost', 'slashSchedule', 'slashGrill', 'slashLearnBulb']);
  const CRYSTAL_OK_SYM = new Set([SYMS_D.sweat, SYMS_D.z1, SYMS_D.z2, SYMS_D.dozeZ0, SYMS_D.dozeZ1, SYMS_D.dozeZ2, SYMS_D.sleepBubble0, SYMS_D.sleepBubble1]);
  const PLANT_C = [[5, 'seed'], [9, 'p1'], [13, 'p2'], [17, 'p3'], [23, 'p4'], [27, 'wilt1'], [31, 'wilt2']];
  const PLANT_K = [[5, 'seed'], [9, 'p1'], [13, 'p2'], [17, 'p3'], [23, 'p4']];
  const pickStage = (tbl, val, fb) => { for (let i = 0; i < tbl.length; i++) if (val < tbl[i][0]) return tbl[i][1]; return fb; };

  function shiftFrame(part, dx = 0, dy = 0) {
    if (!part || (!dx && !dy)) return part || null;
    return { rows: part.rows, ox: (part.ox || 0) + dx, oy: (part.oy || 0) + dy, ...(part.grounded ? { grounded: true } : {}) };
  }

  function resolveModelCamp(hint) {
    const s = typeof hint === 'string' ? hint.trim().toLowerCase() : '';
    if (!s) return null;
    if (/deepseek|\bdsh\b/.test(s)) return 'deepseek';
    if (/claude|anthropic|opus|sonnet|haiku|clawd/.test(s)) return 'claude';
    if (/gemini|google|antigravity/.test(s)) return 'gemini';
    if (/gpt|openai|codex|\bo[134](?:[-.\s]|$)|chatgpt/.test(s)) return 'gpt';
    return null;
  }

  function resolveEffortStreamTier(hint) {
    const s = hint == null ? '' : String(hint).trim().toLowerCase();
    if (!s) return 2;
    if (/extra[\s_-]*high|xhigh|\bmax\b|ultra|极高|超高|\bhigh\b|(?<![最])高(?![级度亮清])/.test(s)) return 3;
    if (/\blow\b|minimal|省电|极低|(?<![最])低(?![于谷温])/.test(s)) return 1;
    return 2;
  }

  function compositeGrid(layers) {
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    const pts = [];
    for (let i = 0; i < layers.length; i++) {
      const p = layers[i];
      if (!p || !p.rows) continue;
      for (let ry = 0; ry < p.rows.length; ry++) {
        const row = p.rows[ry];
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx];
          if (ch === '.' || ch === ' ') continue;
          const gx = p.ox + rx, gy = p.oy + ry;
          if (gx < minX) minX = gx; if (gx > maxX) maxX = gx;
          if (gy < minY) minY = gy; if (gy > maxY) maxY = gy;
          pts.push(gx, gy, ch);
        }
      }
    }
    if (minX > maxX) return null;
    const W = maxX - minX + 1, H = maxY - minY + 1, g = Array.from({ length: H }, () => Array(W).fill('.'));
    for (let k = 0; k < pts.length; k += 3) g[pts[k + 1] - minY][pts[k] - minX] = pts[k + 2];
    return { g, minX, minY, W, H };
  }

  function pickSeams(lines, count, isRemove, keepTail) {
    const n = lines.length, limit = max(0, n - keepTail), cands = [];
    for (let i = 0; i < limit; i++) {
      const s = lines[i], hasEye = s.indexOf('o') >= 0;
      if (isRemove && hasEye) continue;
      let sc = (i > 0 && s === lines[i - 1] ? 3 : 0) + (i + 1 < n && s === lines[i + 1] ? 3 : 0) + (!hasEye ? 4 : 0) + (s.indexOf('s') < 0 ? 1 : 0);
      sc -= abs(i - (limit - 1) / 2) * 0.12;
      cands.push({ i, sc });
    }
    cands.sort((a, b) => b.sc - a.sc);
    const picked = new Set();
    for (let pass = 0; pass < 2 && picked.size < count; pass++) {
      for (let k = 0; k < cands.length && picked.size < count; k++) {
        const i = cands[k].i;
        if (!picked.has(i) && !(pass === 0 && (picked.has(i - 1) || picked.has(i + 1)))) picked.add(i);
      }
    }
    return picked;
  }

  function buildSeamMap(n, rem, dup) {
    const out = [];
    for (let i = 0; i < n; i++) { if (!rem.has(i)) { out.push(i); if (dup.has(i)) out.push(i); } }
    return out.length ? out : [0];
  }

  function squashLayersToGrid(inputLayers, sqW, sqH) {
    const bodyOnly = Array.isArray(inputLayers) ? inputLayers.filter((l) => l && !l.grounded && !RIGID_SET.has(l)) : [];
    const comp = bodyOnly.length ? compositeGrid(bodyOnly) : null;
    if (!comp) return null;
    const { g, minX, minY, W, H } = comp;
    const isScale = typeof sqW === 'number' && typeof sqH === 'number' && sqW > 0.15 && sqH > 0.15 && sqW < 4 && sqH < 4 && (!Number.isInteger(sqW) || !Number.isInteger(sqH));
    const dw = max(-(W - 2), isScale ? round(W * (sqW - 1)) : round(sqW || 0));
    const dh = max(-(H - 2), isScale ? round(H * (sqH - 1)) : round(sqH || 0));
    const colPick = pickSeams(Array.from({ length: W }, (_, x) => g.map((r) => r[x]).join('')), abs(dw), dw < 0, 0);
    const rowPick = pickSeams(g.map((r) => r.join('')), abs(dh), dh < 0, 2);
    const colMap = buildSeamMap(W, dw < 0 ? colPick : new Set(), dw > 0 ? colPick : new Set());
    const rowMap = buildSeamMap(H, dh < 0 ? rowPick : new Set(), dh > 0 ? rowPick : new Set());
    const left = minX + round((W - colMap.length) / 2), top = minY + (H - rowMap.length);
    const rows = rowMap.map((ry) => colMap.map((cx) => g[ry][cx]).join(''));
    const targetOf = (map, src, n) => { for (let s = src; s < n; s++) { const t = map.indexOf(s); if (t >= 0) return t; } return map.length; };
    const shiftY = (y) => (y > minY + H - 1 ? 0 : top + targetOf(rowMap, max(0, y - minY), H) - (minY + max(0, y - minY)));
    const shiftX = (x) => { const src = clamp(x - minX, 0, W - 1); return left + targetOf(colMap, src, W) - (minX + src); };
    return { layer: { rows, ox: left, oy: top }, shiftX, shiftY, sqW: dw, sqH: dh };
  }

  const CHROMA_STOPS = DATA.CHROMA_HEX.map((h) => [0, 2, 4].map((o) => parseInt(h.slice(o + 1, o + 3), 16)));
  const CHROMA_CACHE = Object.create(null);

  function evalChromaColorAt(gx, gy, phase = 0, isShadow = false) {
    const sum = gx + gy, pNorm = ((phase % 1) + 1) % 1, pStep = round(pNorm * 12);
    const cacheable = Number.isInteger(sum) && sum >= -64 && sum <= 128 && abs(pNorm * 12 - pStep) < 1e-5;
    const cKey = cacheable ? (((pStep % 12) << 9) | ((sum + 64) << 1) | (isShadow ? 1 : 0)) : 0;
    if (cacheable && CHROMA_CACHE[cKey]) return CHROMA_CACHE[cKey];
    const raw = (sum * 0.068 - (cacheable ? (pStep % 12) / 12 : phase)) % 1;
    const u = (raw < 0 ? raw + 1 : raw) * CHROMA_STOPS.length;
    const i0 = floor(u) % CHROMA_STOPS.length, i1 = (i0 + 1) % CHROMA_STOPS.length;
    const t = u - floor(u), s = t * t * (3 - 2 * t), c0 = CHROMA_STOPS[i0], c1 = CHROMA_STOPS[i1];
    let r = c0[0] + (c1[0] - c0[0]) * s, g = c0[1] + (c1[1] - c0[1]) * s, b = c0[2] + (c1[2] - c0[2]) * s;
    if (isShadow) { r = r * 0.68 + 2.52; g = g * 0.68 + 3.08; b = b * 0.72 + 5.6; }
    const hex = (v) => clamp(round(v), 0, 255).toString(16).padStart(2, '0');
    const out = `#${hex(r)}${hex(g)}${hex(b)}`;
    if (cacheable) CHROMA_CACHE[cKey] = out;
    return out;
  }

  function drawLayerSet(ctx, oxG, oyG, pxS, pal, layers, colorResolver) {
    let lastFill = '';
    for (let i = 0; i < layers.length; i++) {
      const part = layers[i];
      if (!part || !part.rows) continue;
      for (let ry = 0; ry < part.rows.length; ry++) {
        const row = part.rows[ry], py = (oyG + part.oy + ry) * pxS, gy = part.oy + ry;
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx];
          if (ch === '.' || ch === ' ') continue;
          const gx = part.ox + rx, col = colorResolver ? colorResolver(ch, gx, gy, pal) : pal[ch];
          if (!col) continue;
          let run = 1;
          while (rx + run < row.length && row[rx + run] !== '.' && row[rx + run] !== ' ' && (colorResolver ? colorResolver(row[rx + run], gx + run, gy, pal) : pal[row[rx + run]]) === col) run++;
          if (col !== lastFill) ctx.fillStyle = lastFill = col;
          ctx.fillRect((oxG + gx) * pxS, py, pxS * run, pxS);
          rx += run - 1;
        }
      }
    }
  }

  function paintPixelCanvas(canvas, dpr, oxG, oyG, pxS, palette, layers, options = {}) {
    const ctx = options.ctx || (canvas && isFn(canvas.getContext) ? canvas.getContext('2d') : null);
    if (!ctx || !canvas || !canvas.width || !canvas.height) return;
    const effDpr = dpr > 0 ? dpr : 1, cssW = canvas.width / effDpr, cssH = canvas.height / effDpr;
    if (isFn(ctx.setTransform)) ctx.setTransform(effDpr, 0, 0, effDpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.imageSmoothingEnabled = false;
    const mirror = !!options.mirror, tyPx = round(Number(options.tyPx || 0) / pxS) * pxS;
    const sqW = options.sqW || 0, sqH = options.sqH || 0, anchorX = (oxG + 8) * pxS;
    const grounded = [], body = [], rigid = [];
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      if (!l) continue;
      if (l.grounded) grounded.push(l); else if (RIGID_SET.has(l)) rigid.push(l); else body.push(l);
    }
    let elastic = null;
    if ((sqW !== 0 || sqH !== 0) && !(sqW === 1 && sqH === 1) && body.length) {
      const sq = squashLayersToGrid(body, sqW, sqH);
      if (sq) {
        elastic = [sq.layer];
        for (let i = 0; i < rigid.length; i++) {
          const r = rigid[i], rw = max(1, ...r.rows.map((row) => row.length));
          elastic.push(shiftFrame(r, round((sq.shiftX(r.ox) + sq.shiftX(r.ox + rw - 1)) / 2), sq.shiftY(r.oy + r.rows.length - 1)));
        }
      }
    }
    if (!elastic) elastic = [...body, ...rigid];
    if (isFn(ctx.save)) ctx.save();
    if (grounded.length) drawLayerSet(ctx, oxG, oyG, pxS, palette, grounded, options.colorResolver);
    if (mirror && isFn(ctx.translate) && isFn(ctx.scale)) { ctx.translate(anchorX, 0); ctx.scale(-1, 1); ctx.translate(-anchorX, 0); }
    if (tyPx && isFn(ctx.translate)) ctx.translate(0, tyPx);
    drawLayerSet(ctx, oxG, oyG, pxS, palette, elastic, options.colorResolver);
    if (isFn(options.overlayPainter)) options.overlayPainter(ctx, oxG, oyG, pxS);
    if (isFn(ctx.restore)) ctx.restore();
    if (isFn(options.rimPainter)) options.rimPainter(ctx, cssW, oxG, oyG, pxS);
  }

  function applyDslPose(state, rules, ctx) {
    for (let i = 0; i < rules.length; i++) {
      const [sc, prop, mode, val] = rules[i];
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

  const RECIPES = {
    idle: null,
    orchestrator(s, c) { s.prop1 = floor(c.tickIdx / 6) % 2 === 1 ? 'iceCrystalHi' : 'iceCrystal'; },
    squash(s, c) {
      s.shadow = 'w14'; s.body = 'squash'; s.legs = c.isWhale ? null : 'crouch';
      if (c.isFelineRig) { s.ears = 'nod'; s.eyes = 'half'; if (c.isWhale) s.paws = 'tuck'; } else s.eyes = shiftFrame(c.p.eyes.squint, 0, 1);
    },
    loaf(s, c) {
      if (!c.isCat && !c.isWhale) return;
      s.shadow = 'w14'; s.ears = 'loaf'; s.body = 'loaf'; s.legs = null;
      if (c.isWhale) s.paws = 'tuck';
      s.eyes = 'loafShut'; s.tail = c.poseKey === 'sleep' || c.isWhale ? 'loaf' : floor(c.tickIdx / 4) % 2 ? 'loaf' : 'curl';
    },
    sleep(s, c) {
      if (c.isCat || c.isWhale) RECIPES.loaf(s, c);
      else if (c.isDragon) { s.shadow = 'w14'; s.body = 'squash'; s.ears = 'loaf'; s.eyes = 'shut'; s.legs = 'tuck'; s.paws = 'tuck'; s.tail = 'curl'; }
      else { s.body = 'squash'; s.eyes = 'shut'; s.legs = 'tuck'; }
    },
    walk(s, c) {
      const b = floor(c.tickIdx / 2) % 4;
      if (c.isWhale) {
        s.legs = null; if (b % 2 === 0) s.sink = -1;
        s.body = c.opts.dir === 'left' ? 'turnL' : 'turnR'; s.paws = b < 2 ? 'flap' : 'none'; s.tail = b < 2 ? 'puff' : 'sway';
        return;
      }
      s.legs = ['walkA', 'stand', 'walkB', 'stand'][b]; if (b % 2 === 0) s.sink = 1;
      if (c.isCat) s.tail = b < 2 ? 'up' : 'sway';
      else if (c.isDragon) { s.body = c.opts.dir === 'left' ? 'turnL' : 'turnR'; s.paws = b % 2 === 0 ? 'cheer' : 'none'; s.tail = b < 2 ? 'up' : 'sway'; }
      else s.body = c.opts.dir === 'left' ? 'turnL' : 'turnR';
    },
    plant(s, c) {
      s.legs = c.lt < 8 ? 'crouch' : 'stand';
      if (c.isFelineRig) {
        s.ears = 'nod'; s.body = c.lt < 8 ? 'squash' : 'stand'; s.eyes = c.lt >= 16 && c.lt <= 24 ? 'happy' : 'open';
        s.prop1 = pickStage(PLANT_K, c.lt, 'wilt2'); s.prop2 = c.lt >= 17 && c.lt < 21 ? 'd1' : null;
      } else {
        s.body = c.lt < 8 ? 'squash2' : 'stand'; s.clawR = c.lt < 8 ? 'low' : 'stub';
        s.eyes = c.lt < 8 ? shiftFrame(c.p.eyes.open, 0, 3) : c.lt >= 16 && c.lt <= 24 ? 'happy' : c.lt > 24 ? 'half' : 'open';
        s.prop1 = pickStage(PLANT_C, c.lt, 'wilt3'); s.prop2 = c.lt >= 17 && c.lt < 21 ? 'd1' : c.lt >= 21 && c.lt < 23 ? 'd2' : null;
        s.extraSym = c.lt > 28 ? SYMS_D.sweat : c.sym;
      }
    },
    butterfly(s, c) {
      const lp = c.lt % 16 >= 8, rest = c.lt >= 24 && c.lt <= 30;
      s.eyes = rest ? 'happy' : lp ? 'openL' : 'openR';
      s.prop1 = rest ? 'bfRest' : lp ? (c.clipMod ? 'bfLeftUp' : 'bfLeftDn') : c.clipMod ? 'bfUp' : 'bfDn';
      s.extraSym = rest ? SYMS_D.spark : c.sym;
      if (c.isFelineRig) { s.ears = rest ? 'nod' : 'stand'; s.tail = c.clipMod ? 'sway' : 'puff'; } else s.clawR = c.lt % 10 < 5 ? 'reach1' : 'stub';
    },
    onFire(s, c) {
      const cool = c.lt >= 30;
      s.backProp = cool ? null : `fire${c.lt < 5 ? 1 : c.lt < 10 ? 2 : 3}${c.lt % 4}`;
      s.prop1 = 'mug'; s.eyes = 'open'; s.extraSym = cool ? PROPS_D.smoke : SYMS_D[`fireSpark${c.lt % 3}`];
    },
    siren(s, c) {
      const blue = floor(c.lt / 6) % 2 ? 'B' : '', idx = c.lt % 4, beam = ['beamL', 'beamF', 'beamR', null][idx];
      s.body = c.clipMod ? 'squash' : 'stand'; s.eyes = 'wide';
      s.prop1 = ['sirenL', 'sirenF', 'sirenR', 'sirenDim'][idx] + blue; s.prop2 = beam ? beam + blue : null;
      s.extraSym = c.clipMod ? SYMS_D.bang : SYMS_D.sweat; if (c.isFelineRig) s.ears = 'airplane';
    },
    lookNod(s, c) {
      const fL = c.opts.dir === 'left', at = Number(c.opts.clipParam ?? (c.isFelineRig ? 9 : 5)), nod = c.lt >= at && c.lt < at + 2;
      s.body = fL ? 'turnL' : 'turnR'; s.eyes = nod ? 'happy' : fL ? 'openL' : 'openR';
      if (nod) { s.sink = 1; s.legs = 'crouch'; }
      s.extraSym = c.sym || (c.lt >= at + 2 && c.lt < at + 8 ? (c.isFelineRig ? SYMS_D.heart : SYMS_D.note) : null);
    },
    gaze(s, c) {
      const fL = c.opts.dir === 'left', up = c.opts.clipParam === 1;
      s.body = fL ? 'turnL' : 'turnR'; s.eyes = up ? (fL ? 'upL' : 'upR') : fL ? 'openL' : 'openR';
      if ((c.isCat || c.isDragon) && (c.opts.earTwitch === 'L' || c.opts.earTwitch === 'R')) s.ears = `twitch${c.opts.earTwitch}`;
    },
  };

  const resolvePart = (dict, val) => (typeof val === 'string' ? dict[val] || null : val || null);

  function buildClipLayers(kind = 'clawd', poseKey = 'idle', tickIdx = 0, rawOpts = null) {
    const opts = rawOpts && typeof rawOpts === 'object' ? rawOpts : {};
    const normKind = kind === 'crab' ? 'clawd' : kind;
    if (poseKey === 'yawnStretch') {
      const lt = Number(opts.clipTick ?? tickIdx), first = lt < 10;
      return buildClipLayers(normKind, first ? 'yawn' : 'stretch', tickIdx, { ...opts, clipTick: first ? lt : lt - 10 });
    }
    const isCat = normKind === 'cat', isDragon = normKind === 'dragon', isWhale = normKind === 'whale', isFelineRig = isCat || isDragon || isWhale;
    const p = isCat ? DATA.CAT_PARTS : isDragon ? DATA.DRAGON_PARTS : isWhale ? DATA.WHALE_PARTS : DATA.CLAWD_PARTS;
    const tIdx = max(0, floor(Number(tickIdx) || 0)), frameMod = tIdx % 2, phase4 = tIdx % 4;
    const sym = opts.sym ? (typeof opts.sym === 'string' ? SYMS_D[opts.sym] : opts.sym) : null;
    const lt = max(0, floor(Number(opts.clipTick ?? tIdx))), clipMod = lt % 2;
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
    if (hasOwn(RECIPES, poseKey)) { if (RECIPES[poseKey]) RECIPES[poseKey](s, ctx); }
    else if (DATA.POSE_DSL[poseKey]) applyDslPose(s, DATA.POSE_DSL[poseKey], ctx);

    if (isFelineRig && s.body === 'squash' && s.ears === 'stand') s.ears = 'nod';
    if (isDragon && (poseKey === 'happy' || poseKey === 'pet' || poseKey === 'cheer')) s.paws = frameMod ? 'up' : 'cheer';
    if (isDragon && (poseKey === 'peek' || poseKey === 'peekOpen')) s.paws = 'tuck';
    if (isWhale && (poseKey === 'happy' || poseKey === 'pet') && !s.prop1) s.prop1 = frameMod ? 'whaleSpout1' : 'whaleSpout0';
    if (isWhale && poseKey === 'flat') s.tail = 'loaf';
    if (isFelineRig && SLOW_TAIL.has(poseKey)) s.tail = opts.reduced ? 'up' : floor(tIdx / 3) % 2 ? 'sway' : 'up';

    if (poseKey === 'idle' || poseKey === 'orchestrator') {
      if (isCat || isDragon) {
        if (opts.earTwitch === 'L' || opts.earTwitch === 'R') s.ears = `twitch${opts.earTwitch}`;
        if (isDragon && opts.clawSnap) s.paws = 'cheer';
      } else if (isWhale) {
        if (opts.earTwitch) s.tail = 'puff';
        if (opts.clawSnap) s.paws = 'flap';
      } else if (opts.clawSnap === 'L' || opts.clawSnap === 'R') s[`claw${opts.clawSnap}`] = 'open';
      if (opts.breath) { s.sink = 1; if (!isWhale) s.legs = 'crouch'; if (s.shadow) s.shadow = 'w14'; }
    }
    if (isWhale && s.sink > 0) { if (s.body === 'stand') s.body = 'squash'; s.sink = 0; }

    const backProp = resolvePart(PROPS_D, s.backProp), shadow = resolvePart(p.shadow, s.shadow);
    const legs = resolvePart(p.legs, s.legs), body = resolvePart(p.body, s.body), mouth = resolvePart(p.mouth, s.mouth);
    let eyes = resolvePart(p.eyes, s.eyes);
    const prop1 = resolvePart(PROPS_D, s.prop1), prop2 = resolvePart(PROPS_D, s.prop2);
    const extraSym = resolvePart(SYMS_D, s.extraSym) || (typeof s.extraSym === 'object' ? s.extraSym : null);
    if (blinkStage && BLINKABLE.has(poseKey)) {
      const eyeDx = eyes === p.eyes.open ? 0 : eyes === p.eyes.openL ? -1 : eyes === p.eyes.openR ? 1 : null;
      if (eyeDx !== null) eyes = shiftFrame(blinkStage === 'half' ? p.eyes.half : p.eyes.blink, eyeDx, 0);
    }
    const sh = (frame) => (s.sink ? shiftFrame(frame, 0, s.sink) : frame);
    if (!isFelineRig) {
      let clawL = resolvePart(p.clawL, s.clawL), clawR = resolvePart(p.clawR, s.clawR);
      if (s.body === 'squash') {
        if (clawL === p.clawL.up) clawL = shiftFrame(clawL, 0, 2);
        if (clawR === p.clawR.up) clawR = shiftFrame(clawR, 0, 2);
      }
      let crystal = null;
      if ((opts.crystal || opts.orchestrator) && poseKey !== 'orchestrator' && !CRYSTAL_HIDE.has(poseKey) && !(extraSym && !CRYSTAL_OK_SYM.has(extraSym))) {
        crystal = (opts.crystalBob ?? (floor(tIdx / 6) % 2 === 1)) ? PROPS_D.iceCrystalHi : PROPS_D.iceCrystal;
      }
      return [backProp, shadow, legs, sh(body), sh(mouth), sh(eyes), sh(clawL), sh(clawR), prop1, prop2, crystal, extraSym].filter(Boolean);
    }
    return [backProp, shadow, sh(resolvePart(p.tail, s.tail)), legs, sh(body), sh(mouth), sh(resolvePart(p.ears, s.ears)), sh(eyes), sh(resolvePart(p.paws, s.paws)), prop1, prop2, extraSym].filter(Boolean);
  }

  const LAYER_SIG_CACHE = new WeakMap();
  function computeLayersSignature(layers, opts = null) {
    if (!Array.isArray(layers)) return '';
    let key = '';
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (!layer) continue;
      let sig = LAYER_SIG_CACHE.get(layer);
      if (sig === undefined) {
        sig = Array.isArray(layer.rows) ? `${layer.ox || 0},${layer.oy || 0},${layer.grounded ? 1 : 0}:${layer.rows.join('/')}` : String(i);
        LAYER_SIG_CACHE.set(layer, sig);
      }
      key += (key ? '|' : '') + sig;
    }
    return opts ? `${key}#${opts.mirror ? 1 : 0}:${opts.tyPx || 0}:${opts.sqW || 0}:${opts.sqH || 0}:${opts.tintState || ''}:${opts.cw || 0}:${opts.ch || 0}` : key;
  }

  const HAB_SVG_CACHE = Object.create(null);
  function resolveHabitatModeForTime(nowMs = Date.now(), seed = 0, scheduleUntil = 0) {
    const t = isFin(nowMs) ? nowMs : Date.now();
    if (isFin(scheduleUntil) && t < scheduleUntil) return 'hourglass';
    const hour = new Date(t).getHours();
    const pool = hour >= 21 || hour < 6 ? DATA.HABITAT_POOLS.night : hour < 11 ? DATA.HABITAT_POOLS.morning : hour < 17 ? DATA.HABITAT_POOLS.afternoon : DATA.HABITAT_POOLS.evening;
    return pool[abs(floor(t / 864e5) * 7 + hour + floor(Number(seed) || 0)) % pool.length];
  }

  function buildHabitatCssUrl(mode = 'cactus') {
    const m = DATA.HABITAT_MODES.includes(mode) ? mode : 'cactus';
    if (HAB_SVG_CACHE[m]) return HAB_SVG_CACHE[m];
    const spr = PROPS_D[`hab${m[0].toUpperCase()}${m.slice(1)}`] || PROPS_D.habCactus;
    if (!spr || !spr.rows) return '';
    const cell = 3, oy = max(0, floor(30 / cell) - spr.rows.length), pal = DATA.PALETTES.clawd, rects = [];
    for (let ry = 0; ry < spr.rows.length; ry++) {
      const row = spr.rows[ry], py = (oy + spr.oy + ry) * cell;
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx], col = ch !== '.' && ch !== ' ' ? pal[ch] : '';
        if (!col) continue;
        let run = 1;
        while (rx + run < row.length && row[rx + run] === ch) run++;
        rects.push(`<rect x="${(spr.ox + rx) * cell}" y="${py}" width="${cell * run}" height="${cell}" fill="${col}"/>`);
        rx += run - 1;
      }
    }
    return (HAB_SVG_CACHE[m] = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="30" viewBox="0 0 24 30" shape-rendering="crispEdges">${rects.join('')}</svg>`)}")`);
  }

  function evalActorHabLight(actorCx, actorFootY, stageWidth, mode, dark = true, accentKey = 'follow') {
    const lk = DATA.HABITAT_LIGHT_KIND[mode] || null, isDark = dark !== false;
    if (!lk) return { lv: 0, dir: 0, tone: 'amber', dark: isDark, strength: 0 };
    const tone = lk === 'warm' ? 'amber' : (accentKey === 'cobalt' || accentKey === 'iris' || accentKey === 'amber' || accentKey === 'mono' || accentKey === 'warm') ? accentKey : 'default';
    const sw = isFin(stageWidth) && stageWidth > 0 ? stageWidth : 720, dxH = Number(actorCx || 0) - max(24, sw - 32);
    const dist = max(0, 1 - abs(dxH) / 240), vert = max(0, 1 - abs(Number(actorFootY || 0)) / 56);
    const str = dist * (0.45 + 0.55 * dist) * vert * (isDark ? 1 : 0.55), lv = round(str * 10);
    const dir = lv > 0 && abs(dxH) > 24 ? (dxH < 0 ? clamp(round(-dxH / 42), 1, 2) : -clamp(round(dxH / 42), 1, 2)) : 0;
    return { lv, dir, tone, dark: isDark, strength: round(str * 100) / 100 };
  }

  function makeDualRimPainter(bLv, bDir, rimTone, rimDark, hLv, hDir, hTone, hDark) {
    if (bLv <= 0 && hLv <= 0) return null;
    return (c2, cw, oxG, oyG, pxS) => {
      if (!isFn(c2.createRadialGradient) || !isFn(c2.save)) return;
      const by = (oyG + 10) * pxS;
      c2.save(); c2.globalCompositeOperation = 'source-atop';
      const paintG = (gx, gy, r, rx, ry, rw, rh, c0, a0, c1, a1, st1) => {
        const g = c2.createRadialGradient(gx, gy, 0, gx, gy, r);
        g.addColorStop(0, `rgba(${c0},${a0.toFixed(3)})`);
        if (c1) g.addColorStop(st1, `rgba(${c1},${a1.toFixed(3)})`);
        g.addColorStop(1, `rgba(${c1 || c0},0)`);
        c2.fillStyle = g; c2.fillRect(rx, max(0, ry), rw, rh);
      };
      if (bLv > 0) {
        const p = DATA.RIM_PALS[rimTone] || DATA.RIM_PALS.default, o = rimDark ? 0 : 2;
        const lv = (bLv / 5) * (rimDark ? 1 : 0.65), gx = (oxG + 8) * pxS + bDir * 9;
        paintG(gx, by + 2, 34, 0, by - 30, cw, 30, p[o], 0.36 * lv, p[o + 1], 0.16 * lv, 0.5);
        paintG(gx, by, 26, 0, by - pxS, cw, pxS, p[o], 0.3 * lv);
      }
      if (hLv > 0) {
        const p = DATA.RIM_PALS[hTone] || DATA.RIM_PALS.amber, o = hDark ? 0 : 2, lv = (hLv / 10) * (bLv > 0 ? 0.85 : 1);
        const topY = (oyG - 2) * pxS, bodyH = 12 * pxS, midY = (oyG + 5) * pxS;
        if (hDir) {
          const pos = hDir > 0, rx1 = pos ? (oxG + 10.5) * pxS : 0;
          paintG((oxG + (pos ? 16.5 : -0.5)) * pxS, midY, 7 * pxS, rx1, topY, pos ? cw - rx1 : (oxG + 5.5) * pxS, bodyH, p[o], 0.36 * lv, p[o + 1], 0.14 * lv, 0.48);
          paintG((oxG + (pos ? 15.5 : 0.5)) * pxS, midY, 4.5 * pxS, (oxG + (pos ? 13.5 : -1)) * pxS, topY, 3.5 * pxS, bodyH, p[o], 0.44 * lv);
        } else paintG((oxG + 8) * pxS, (oyG - 2.5) * pxS, 9.5 * pxS, (oxG - 0.5) * pxS, (oyG - 3.5) * pxS, 17 * pxS, 5 * pxS, p[o], 0.3 * lv, p[o + 1], 0.11 * lv, 0.55);
      }
      c2.restore();
    };
  }

  const PRESET_ROSTERS = {
    off: { c: 0, k: 0, d: 0, w: 0, minis: false }, solo: { c: 1, k: 0, d: 0, w: 0, minis: false },
    crab: { c: 1, k: 1, d: 0, w: 0, minis: false }, dual: { c: 1, k: 1, d: 0, w: 0, minis: false }, 'crab+cat': { c: 1, k: 1, d: 0, w: 0, minis: false },
    minis: { c: 1, k: 1, d: 0, w: 0, minis: true }, quad: { c: 1, k: 1, d: 1, w: 1, minis: false },
    'quad-minis': { c: 1, k: 1, d: 1, w: 1, minis: true }, full: { c: 1, k: 1, d: 1, w: 1, minis: true },
  };

  function parseMascotRosterSpec(spec) {
    if (spec === false) return { ...PRESET_ROSTERS.off };
    if (typeof spec !== 'string') return { ...PRESET_ROSTERS.quad };
    const t = spec.trim();
    if (hasOwn(PRESET_ROSTERS, t)) return { ...PRESET_ROSTERS[t] };
    const m = /^r:(?:([ckdw][0-4](?:,[ckdw][0-4])*)?(\+m)?)$/.exec(t);
    if (!m || t.length <= 2) return { ...PRESET_ROSTERS.quad };
    const out = { c: 0, k: 0, d: 0, w: 0, minis: Boolean(m[2]) };
    if (m[1]) for (const tok of m[1].split(',')) out[tok[0]] = Number(tok.slice(1)) > 0 ? 1 : 0;
    return out;
  }

  function resolveSlashTheaterSpec(rawCmd) {
    if (!rawCmd || typeof rawCmd !== 'string') return null;
    const cmd = rawCmd.replace(/^\/+/, '').trim().split(/\s+/)[0].toLowerCase();
    const norm = cmd === 'swarm' ? 'teamwork' : (cmd === 'grill_me' || cmd === 'grillme' ? 'grill-me' : cmd);
    return hasOwn(DATA.SLASH_THEATER_SPECS, norm) ? DATA.SLASH_THEATER_SPECS[norm] : null;
  }

  function pickDailyVignette(species = 'clawd', isNight = false) {
    const pool = DATA.DAILY_THEATER_POOL.bySpecies[species] || DATA.DAILY_THEATER_POOL.bySpecies.clawd;
    const nightSet = new Set(DATA.DAILY_THEATER_POOL.nightBoost);
    const weights = pool.map((k) => (DATA.DAILY_THEATER_POOL.weights[k] ?? 1) * (isNight && nightSet.has(k) ? 3 : 1));
    let r = random() * weights.reduce((a, w) => a + w, 0);
    for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r < 0) return { pose: pool[i], durationMs: DATA.DAILY_THEATER_POOL.clipDurationMs[pool[i]] || 3600 }; }
    const last = pool[pool.length - 1];
    return { pose: last, durationMs: DATA.DAILY_THEATER_POOL.clipDurationMs[last] || 3600 };
  }

  const CODEX_BY_ID = Object.fromEntries(DATA.BOND_CODEX_ITEMS.map((e) => [e.id, e]));
  function resolveBondLevel(rawXp) {
    const xp = max(0, floor(isFin(Number(rawXp)) ? Number(rawXp) : 0));
    let cur = DATA.BOND_LEVELS[0], next = null;
    for (let i = 0; i < DATA.BOND_LEVELS.length; i++) {
      if (xp >= DATA.BOND_LEVELS[i].minXp) cur = DATA.BOND_LEVELS[i]; else { next = DATA.BOND_LEVELS[i]; break; }
    }
    const progress = next ? max(0, min(1, (xp - cur.minXp) / max(1, next.minXp - cur.minXp))) : 1;
    return { lv: cur.lv, xp, curMinXp: cur.minXp, nextMinXp: next ? next.minXp : cur.minXp, progress, isMax: !next, titleKey: cur.titleKey, titleZh: cur.titleZh, titleEn: cur.titleEn };
  }

  function createBondTracker(getStorageFn) {
    let state = { v: 1, pets: { clawd: { xp: 0 }, cat: { xp: 0 }, dragon: { xp: 0 }, whale: { xp: 0 } }, codex: {}, cooldowns: {} }, loaded = false;
    function ensureLoaded() {
      if (loaded) return state;
      loaded = true;
      const st = isFn(getStorageFn) ? getStorageFn() : null;
      if (!st || !isFn(st.getItem)) return state;
      try {
        const parsed = JSON.parse(st.getItem(DATA.BOND_STORAGE_KEY) || 'null') || {};
        for (const sp of DATA.BOND_PET_SPECIES) if (isFin(Number(parsed.pets?.[sp]?.xp))) state.pets[sp].xp = max(0, floor(Number(parsed.pets[sp].xp)));
        for (const item of DATA.BOND_CODEX_ITEMS) {
          const r = parsed.codex?.[item.id];
          if (r && typeof r === 'object') {
            const n = max(0, floor(Number(r.n) || 0)), p = Array.isArray(r.p) ? r.p.filter((x) => DATA.BOND_PET_SPECIES.includes(x)) : [];
            if (n > 0 || p.length) state.codex[item.id] = { n: max(n, p.length ? 1 : 0), p: Array.from(new Set(p)) };
          }
        }
      } catch (_) {}
      return state;
    }
    function save() {
      const st = isFn(getStorageFn) ? getStorageFn() : null;
      if (!st || !isFn(st.setItem)) return false;
      try { st.setItem(DATA.BOND_STORAGE_KEY, JSON.stringify({ v: 1, pets: state.pets, codex: state.codex })); return true; } catch (_) { return false; }
    }
    function record(rawId, detail, nowMs = Date.now()) {
      ensureLoaded();
      const k = typeof rawId === 'string' ? rawId.trim() : '', entryId = CODEX_BY_ID[k] ? k : (DATA.INTERACTION_TO_CODEX[k] || null);
      const item = entryId ? CODEX_BY_ID[entryId] : null;
      if (!item) return { ok: false, xpGained: 0 };
      const rawSp = typeof detail === 'string' ? [detail] : Array.isArray(detail) ? detail : Array.isArray(detail?.speciesList) ? detail.speciesList : detail?.species ? [detail.species] : ['clawd'];
      const targets = Array.from(new Set(rawSp.map((x) => (x === 'crab' ? 'clawd' : x)).filter((x) => DATA.BOND_PET_SPECIES.includes(x) && (!item.species || item.species.includes(x)))));
      if (!targets.length) targets.push(item.species ? item.species[0] : 'clawd');
      const rec = state.codex[entryId] || (state.codex[entryId] = { n: 0, p: [] });
      rec.n += 1;
      let xpGained = 0;
      for (const sp of targets) {
        const first = !rec.p.includes(sp), cdKey = `${entryId}:${sp}`, lastAt = state.cooldowns[cdKey];
        if (first) rec.p.push(sp);
        if (item.xp > 0 && (first || lastAt === undefined || nowMs - lastAt >= item.cdMs)) {
          state.pets[sp].xp += item.xp; xpGained += item.xp; state.cooldowns[cdKey] = nowMs;
        }
      }
      save();
      return { ok: true, entryId, xpGained };
    }
    function getSnapshot() {
      ensureLoaded();
      const pets = {}, codex = {};
      let totalXp = 0, maxPetXp = 0, unlockedCount = 0;
      for (const sp of DATA.BOND_PET_SPECIES) { const xp = state.pets[sp]?.xp || 0; totalXp += xp; if (xp > maxPetXp) maxPetXp = xp; pets[sp] = resolveBondLevel(xp); }
      const items = DATA.BOND_CODEX_ITEMS.map((item) => {
        const r = state.codex[item.id], count = r ? r.n : 0, speciesUnlocked = r ? r.p.slice() : [], unlocked = count > 0 || speciesUnlocked.length > 0;
        if (unlocked) { unlockedCount += 1; codex[item.id] = { n: count, p: speciesUnlocked }; }
        return { ...item, unlocked, count, speciesUnlocked };
      });
      const overall = resolveBondLevel(maxPetXp);
      return { v: 1, level: overall.lv, lv: overall.lv, totalXp, overallLevel: overall, unlockedCount, totalCodexCount: DATA.BOND_CODEX_ITEMS.length, pets, codex, items };
    }
    function getRawState() {
      ensureLoaded();
      return { v: 1, pets: { clawd: { xp: state.pets.clawd.xp }, cat: { xp: state.pets.cat.xp }, dragon: { xp: state.pets.dragon.xp }, whale: { xp: state.pets.whale.xp } }, codex: state.codex };
    }
    function hydrateFrom(raw) {
      ensureLoaded();
      if (!raw || typeof raw !== 'object') return false;
      let changed = false;
      for (const sp of DATA.BOND_PET_SPECIES) {
        const xp = floor(Number(raw.pets?.[sp]?.xp) || 0);
        if (xp > state.pets[sp].xp) { state.pets[sp].xp = xp; changed = true; }
      }
      for (const item of DATA.BOND_CODEX_ITEMS) {
        const r = raw.codex?.[item.id];
        if (!r || typeof r !== 'object') continue;
        const rn = max(0, floor(Number(r.n) || 0)), rp = Array.isArray(r.p) ? r.p.filter((x) => DATA.BOND_PET_SPECIES.includes(x) && (!item.species || item.species.includes(x))) : [];
        if (rn > 0 || rp.length) {
          const cur = state.codex[item.id] || { n: 0, p: [] }, mp = Array.from(new Set([...cur.p, ...rp])), mn = max(cur.n, rn, mp.length ? 1 : 0);
          if (!state.codex[item.id] || mn !== cur.n || mp.length !== cur.p.length) { state.codex[item.id] = { n: mn, p: mp }; changed = true; }
        }
      }
      if (changed) save();
      return changed;
    }
    function reset() {
      loaded = true;
      for (const sp of DATA.BOND_PET_SPECIES) state.pets[sp].xp = 0;
      state.codex = {}; state.cooldowns = {};
      save();
      return getSnapshot();
    }
    return { record, save, getSnapshot, getRawState, hydrateFrom, reset };
  }

  function resolveGroundSeparation(bodies, stageMinX, stageMaxX, minGap = 6) {
    if (!Array.isArray(bodies) || !bodies.length) return bodies;
    const clampB = (b) => { if (!b.locked) b.cx = clamp(b.cx, stageMinX + b.halfW, stageMaxX - b.halfW); };
    if (bodies.length === 1) { clampB(bodies[0]); return bodies; }
    const effGap = min(minGap, max(0, (max(40, stageMaxX - stageMinX) - bodies.reduce((s, b) => s + b.halfW * 2, 0)) / (bodies.length - 1)));
    const ord = bodies.map((b, idx) => ({ b, idx })).sort((a, z) => (abs(a.b.cx - z.b.cx) > 0.01 ? a.b.cx - z.b.cx : a.idx - z.idx)).map((x) => x.b);
    for (const b of ord) clampB(b);
    for (let it = 0; it < 6; it++) {
      let moved = false;
      for (let i = 0; i < ord.length - 1; i++) {
        const l = ord[i], r = ord[i + 1], req = l.halfW + r.halfW + effGap, dist = r.cx - l.cx;
        if (dist >= req - 0.01) continue;
        const ov = req - dist; moved = true;
        if (l.locked && r.locked) continue;
        if (l.locked) r.cx += ov; else if (r.locked) l.cx -= ov;
        else {
          const lRm = max(0, l.cx - l.halfW - stageMinX), rRm = max(0, stageMaxX - (r.cx + r.halfW)), wR = (lRm + rRm) > 1 ? rRm / (lRm + rRm) : 0.5;
          l.cx -= ov * (1 - wR); r.cx += ov * wR;
        }
        clampB(l); clampB(r);
      }
      for (let i = 0; i < ord.length - 1; i++) { const l = ord[i], r = ord[i + 1], req = l.halfW + r.halfW + effGap; if (r.cx - l.cx < req && !r.locked) r.cx = min(stageMaxX - r.halfW, l.cx + req); }
      for (let i = ord.length - 1; i > 0; i--) { const l = ord[i - 1], r = ord[i], req = l.halfW + r.halfW + effGap; if (r.cx - l.cx < req && !l.locked) l.cx = max(stageMinX + l.halfW, r.cx - req); }
      if (!moved) break;
    }
    return bodies;
  }

  function mountStepH(holderEnt, riderEnt) {
    if (!holderEnt || holderEnt.kind === 'mini') return 16;
    if (riderEnt && riderEnt.kind === 'mini') return holderEnt.kind === 'whale' ? 13 : 16;
    return holderEnt.kind === 'whale' ? 22 : 25;
  }

  function stepMiniCrabCorridor(crabs, minX, maxX, nowTick, pairCounts) {
    const events = [];
    for (let i = 0; i < crabs.length; i++) {
      const mc = crabs[i];
      if (!mc || mc.act) continue;
      if (!isFin(mc.px)) mc.px = isFin(mc.x) ? mc.x : minX;
      if ((mc.bumpUntilTick || -1) > nowTick) { mc.px = clamp(mc.px, minX, maxX); continue; }
      mc.dir = mc.dir >= 0 ? 1 : -1;
      let nx = mc.px + mc.dir * (mc.speed || 1.0);
      if (nx <= minX) { nx = minX; mc.dir = 1; } else if (nx >= maxX) { nx = maxX; mc.dir = -1; }
      mc.px = nx;
    }
    for (let i = 0; i < crabs.length; i++) {
      const a = crabs[i];
      if (!a || a.act || (a.cooldownTick || -99) > nowTick) continue;
      for (let j = i + 1; j < crabs.length; j++) {
        const b = crabs[j];
        if (!b || b.act || (b.cooldownTick || -99) > nowTick) continue;
        const dx = b.px - a.px;
        if (abs(dx) >= 26) continue;
        const sign = dx >= 0 ? 1 : -1, dA = a.dir >= 0 ? 1 : -1, dB = b.dir >= 0 ? 1 : -1;
        const headOn = dA * sign > 0 && dB * sign < 0, chase = dA === dB && abs(dx) >= 4;
        if (!headOn && !chase) continue;
        const doPass = (v, y) => {
          v.px = clamp(v.px + v.dir * 8, minX, maxX); v.passHopUntilTick = nowTick + 4; y.blinkAt = nowTick;
          a.cooldownTick = b.cooldownTick = nowTick + 9; events.push({ type: 'crabPass', pair: `${v.id}-${y.id}` });
        };
        if (headOn) {
          const pk = a.id < b.id ? `${a.id}-${b.id}` : `${b.id}-${a.id}`, cnt = pairCounts.get(pk) || 0;
          pairCounts.set(pk, cnt + 1);
          if (cnt % 2 === 0) {
            a.px = clamp(a.px - sign * 3, minX, maxX); b.px = clamp(b.px + sign * 3, minX, maxX);
            a.dir = -sign; b.dir = sign; a.bumpUntilTick = b.bumpUntilTick = nowTick + 3; a.cooldownTick = b.cooldownTick = nowTick + 8;
            events.push({ type: 'crabBump', pair: pk });
          } else doPass(a, b);
        } else doPass((dA > 0 ? a.px < b.px : a.px > b.px) ? a : b, (dA > 0 ? a.px < b.px : a.px > b.px) ? b : a);
        break;
      }
    }
    return events;
  }

  return {
    PX: PX_SZ, shiftFrame, resolveModelCamp, resolveEffortStreamTier, squashLayersToGrid, evalChromaColorAt,
    paintPixelCanvas, buildClipLayers, computeLayersSignature, resolveHabitatModeForTime, buildHabitatCssUrl,
    evalActorHabLight, makeDualRimPainter, parseMascotRosterSpec, resolveSlashTheaterSpec, pickDailyVignette,
    createBondTracker, resolveGroundSeparation, mountStepH, stepMiniCrabCorridor,
  };
}
