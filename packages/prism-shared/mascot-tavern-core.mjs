// Obsidian Prism Authentic 4-Species Roster Codec, 1D Rigid-Body Ground Solver & 5-Tier Mixed Stacking Physics
// Shared between Node unit tests and browser renderers (zero external dependencies).

import { ORCA_AGENT_FAMILIES, resolveAgentFamily } from './agent-accents.mjs';

export { ORCA_AGENT_FAMILIES, resolveAgentFamily };
export {
  SPECIES_SPECIALS,
  resolvePoseRows,
  detectPetEncounter,
  classifyPairEncounter,
  chooseObstacleAction,
  stepMiniCrabCorridor,
  createTavernMotionEngine,
} from './mascot-tavern-motion.mjs';

export const MAX_STACK_TIER = 5;
export const MASCOT_PIXEL_SCALE = 3;

const { max, min, abs, floor } = Math;
const clamp = (v, lo, hi) => max(lo, min(hi, v));
const isFin = Number.isFinite;
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const freezeRows = (spec) => Object.freeze(spec.split('/'));

export const SPECIES_DEF = Object.freeze([
  Object.freeze({ key: 'k', kind: 'cat', camp: 'gemini', label: 'Gemini Cat', labelZh: 'Gemini 猫', basePhase: 14 }),
  Object.freeze({ key: 'c', kind: 'clawd', camp: 'claude', label: 'Claude Clawd', labelZh: 'Claude 蟹', basePhase: 0 }),
  Object.freeze({ key: 'd', kind: 'dragon', camp: 'gpt', label: 'GPT Dragon', labelZh: 'GPT 白龙', basePhase: 23 }),
  Object.freeze({ key: 'w', kind: 'whale', camp: 'deepseek', label: 'DeepSeek Whale', labelZh: 'DeepSeek 蓝鲸', basePhase: 31 }),
]);

const withLegacyAliases = (obj) => Object.freeze(Object.defineProperties(obj, {
  crab: { value: obj.clawd, enumerable: false },
  dog: { value: obj.dragon, enumerable: false },
  wolf: { value: obj.whale, enumerable: false },
}));

export const SPECIES_CATALOG = withLegacyAliases({
  clawd: Object.freeze({ id: 'clawd', camp: 'claude', nameEn: 'Claude Clawd', nameZh: '克劳德小蟹', palette: Object.freeze({ '#': '#d97757', s: '#bf684c', o: '#141413', h: '#f1cbbb' }) }),
  cat: Object.freeze({ id: 'cat', camp: 'gemini', nameEn: 'Gemini Cat', nameZh: '极光紫猫', palette: Object.freeze({ '#': '#947fd6', s: '#735eb5', o: '#141413', h: '#d9cff6' }) }),
  dragon: Object.freeze({ id: 'dragon', camp: 'gpt', nameEn: 'GPT Dragon', nameZh: '星银白龙', palette: Object.freeze({ '#': '#d7dfef', s: '#95a1c2', o: '#1e1936', U: '#edf1fc', T: '#a3a5d6', X: '#818ab2', q: '#bfbde6', h: '#e2e1f7' }) }),
  whale: Object.freeze({ id: 'whale', camp: 'deepseek', nameEn: 'DeepSeek Whale', nameZh: '深海蓝鲸', palette: Object.freeze({ '#': '#4e6fff', s: '#3450cf', o: '#141413', U: '#e5f0ff', T: '#a8cbff', X: '#38bdf8', h: '#c7d6ff' }) }),
});

export const MINI_SPECIES = Object.freeze({
  cowboy: Object.freeze({ id: 'cowboy', palette: Object.freeze({ '#': '#d97757', s: '#bf684c', H: '#8b5e3c', R: '#a6744e', o: '#141413' }), rows: freezeRows('...HHHH.../.HHHHHHHH./..RRRRRR../..#o##o#../.########./..#....#..') }),
  shades: Object.freeze({ id: 'shades', palette: Object.freeze({ '#': '#e0896b', s: '#c16f53', G: '#141413', g: '#6d778a', w: '#ffffff' }), rows: freezeRows('..######../.#GGg#GGg./.########./.########./..#....#..') }),
  wizard: Object.freeze({ id: 'wizard', palette: Object.freeze({ '#': '#8a74cf', s: '#6a56aa', M: '#5c4b9e', y: '#e8b64a', o: '#141413' }), rows: freezeRows('....MM..../...MyMM.../..MMMMMM../..#o##o#../.########./..#....#..') }),
});

export const MASCOT_SPRITES = withLegacyAliases({
  clawd: Object.freeze({
    idle: freezeRows('..############../..############../..##o######o##../..##o######o##../..############../################/################/..############../...#.#....#.#.../...#.#....#.#...'),
    work: freezeRows('##..########..##/.##############./..##o######o##../..##o######o##../..############../.##############./.##############./..############../..#..#....#..#../...#.#....#.#...'),
  }),
  cat: Object.freeze({
    idle: freezeRows('..#..........#../..##........##../..############../..##o######o##../..##o######o##../..############.#/..##############/..###########s../...#.#....#.#.../...#.#....#.#...'),
    work: freezeRows('..#..........#../..##........##../..############../..##o######o##../..##o######o##../.##############./.###############/..###########s../...#.#....#.#.../..#..#....#..#..'),
  }),
  dragon: Object.freeze({
    idle: freezeRows('..T..........T../..XT########TX../..############../..##o######o##../..##o######o##../.###UUUUUUUU###./.###qqqqqqqq###./.###UUUUUUUU###s/...##......##.../...##......##...'),
    work: freezeRows('..T..........T../.XXT########TXX./..############../..##o######o##../..##o######o##../X###UUUUUUUU###X/.###qqqqqqqq###./.###UUUUUUUU###s/..##........##../...##......##...'),
  }),
  whale: Object.freeze({
    idle: freezeRows('...##########.../..############../..############../..##o######o##../..##o######o##../.##UUUUUUUUUU##s/ss#UUUUUUUUUU###/...#UUUUUUUU#s../....TTTTTTTT..../................'),
    work: freezeRows('...##########.../..############../..############../..##o######o##../..##o######o##../ss#UUUUUUUUUU##s/.s#UUUUUUUUUU###/...#UUUUUUUU#s../....TTTTTTTT..../................'),
  }),
});

export const TAVERN_PROPS = Object.freeze({
  coffee: Object.freeze({ id: 'coffee', light: 'none', palette: Object.freeze({ m: '#94a3b8', w: '#f8fafc', c: '#d6cbbd', n: '#78350f' }), rows: freezeRows('..m..m../...m..m./.wwwwww./.wnnnnw./.wccccww/.wccccw./..wwww..') }),
  lantern: Object.freeze({ id: 'lantern', light: 'warm', palette: Object.freeze({ k: '#64748b', y: '#f59e0b', V: '#fef3c7', n: '#78350f' }), rows: freezeRows('..kkkk../..yyyy../.yVVVVy./.yVVVVy./.yyyyyy./..nnnn..') }),
  campfire: Object.freeze({ id: 'campfire', light: 'warm', palette: Object.freeze({ V: '#fef08a', Y: '#fbbf24', f: '#f97316', F: '#dc2626', n: '#78350f' }), rows: freezeRows('...V..../..VYV.../.fVYVf../.FfVYFf./nnFFFFnn/.nnnnnn.') }),
  crystal: Object.freeze({ id: 'crystal', light: 'prism', palette: Object.freeze({ E: '#e0f2fe', A: '#60a5fa', K: '#a78bfa', Z: '#334155' }), rows: freezeRows('...EA.../..EAAK../.EAAKAK./..AKKK../..ZZZZ..') }),
});

export const MASCOT_SPECIES_ORDER = Object.freeze(['c', 'k', 'd', 'w']);
const mkRoster = (c, k, d, w, m = false) => ({ c, k, d, w, minis: !!m });
const MASCOT_PRESET_MAP = Object.freeze({
  off: mkRoster(0, 0, 0, 0, false), solo: mkRoster(1, 0, 0, 0, false),
  crab: mkRoster(1, 1, 0, 0, false), dual: mkRoster(1, 1, 0, 0, false), 'crab+cat': mkRoster(1, 1, 0, 0, false),
  minis: mkRoster(1, 1, 0, 0, true), quad: mkRoster(1, 1, 1, 1, false),
  'quad-minis': mkRoster(1, 1, 1, 1, true), full: mkRoster(1, 1, 1, 1, true),
});

export function parseMascotRosterSpec(spec) {
  if (spec === false) return mkRoster(0, 0, 0, 0, false);
  if (typeof spec !== 'string') return null;
  const trimmed = spec.trim();
  if (hasOwn(MASCOT_PRESET_MAP, trimmed)) return { ...MASCOT_PRESET_MAP[trimmed] };
  if (!trimmed.startsWith('r:') || trimmed.length <= 2) return null;
  const match = /^r:(?:([ckdw][0-4](?:,[ckdw][0-4])*)?(\+m)?)$/.exec(trimmed);
  if (!match) return null;
  const out = mkRoster(0, 0, 0, 0, Boolean(match[2]));
  const seen = new Set();
  let rawTotal = 0;
  let total = 0;
  if (match[1]) {
    for (const tok of match[1].split(',')) {
      const sp = tok[0];
      const cnt = Number(tok.slice(1));
      if (seen.has(sp) || !Number.isInteger(cnt) || cnt < 0 || cnt > 4) return null;
      seen.add(sp);
      rawTotal += cnt;
      out[sp] = cnt > 0 ? 1 : 0;
      total += out[sp];
    }
  }
  return rawTotal > 6 || total > 4 ? null : out;
}

export function encodeMascotRosterSpec(roster) {
  const src = roster && typeof roster === 'object' ? roster : {};
  const counts = { c: 0, k: 0, d: 0, w: 0 };
  let rem = 4;
  for (const sp of MASCOT_SPECIES_ORDER) {
    counts[sp] = clamp(Number(src[sp]) > 0 ? 1 : 0, 0, min(1, rem));
    rem -= counts[sp];
  }
  const minis = Boolean(src.minis);
  const total = counts.c + counts.k + counts.d + counts.w;
  if (total === 0 && !minis) return 'off';
  if (counts.c === 1 && counts.k === 0 && counts.d === 0 && counts.w === 0 && !minis) return 'solo';
  if (counts.c === 1 && counts.k === 1 && counts.d === 0 && counts.w === 0) return minis ? 'minis' : 'crab';
  if (counts.c === 1 && counts.k === 1 && counts.d === 1 && counts.w === 1) return minis ? 'quad-minis' : 'quad';
  return `r:${MASCOT_SPECIES_ORDER.filter((sp) => counts[sp] > 0).map((sp) => `${sp}${counts[sp]}`).join(',')}${minis ? '+m' : ''}`;
}

export const parseMascotSpec = parseMascotRosterSpec;
export const encodeMascotSpec = encodeMascotRosterSpec;

export function resolveTavernPropForHour(hour) {
  const h = ((Math.floor(Number(hour) || 0) % 24) + 24) % 24;
  return (h >= 21 || h < 6) ? 'campfire' : h < 11 ? 'coffee' : h < 17 ? 'crystal' : 'lantern';
}

export function normalizeAgentActivityState(rawState) {
  const s = String(rawState || '').trim().toLowerCase();
  if (s === 'working' || s === 'running' || s === 'streaming' || s === 'active' || s === 'busy') return 'working';
  if (s === 'blocked' || s === 'waiting' || s === 'approval' || s === 'needs-input' || s === 'ask') return 'blocked';
  return 'idle';
}

export function resolveMascotSpeciesForAgent(agentOrTitle) {
  const s = String(agentOrTitle || '').trim().toLowerCase();
  if (!s) return 'clawd';
  if (/deepseek|\bdsh\b|whale|kimi|qwen|zcode|glm/.test(s)) return 'whale';
  if (/claude|anthropic|opus|sonnet|haiku|clawd|crab|opencode|droid/.test(s)) return 'clawd';
  if (/gemini|google|antigravity|omp|\bpi\b|kiro|\bcat\b/.test(s)) return 'cat';
  if (/gpt|openai|codex|\bo[134](?:[-.\s]|$)|chatgpt|dragon|cursor|copilot|devin|hermes|grok/.test(s)) return 'dragon';
  const fam = resolveAgentFamily(s);
  return fam ? ((fam.id === 'dsh' || fam.species === 'dog') ? 'whale' : fam.species === 'cat' ? 'cat' : fam.species === 'wolf' ? 'dragon' : 'clawd') : 'clawd';
}

export function mapAgentsToTavernRoster(agents, rosterPreset = 'quad') {
  const list = Array.isArray(agents) ? agents.filter(Boolean) : [];
  const rawSpec = typeof rosterPreset === 'string' ? rosterPreset.trim() : 'quad';
  const low = rawSpec.toLowerCase();
  let parsed = { c: 1, k: 1, d: 1, w: 1, minis: low.includes('mini') };
  if (low === 'off') parsed = { c: 0, k: 0, d: 0, w: 0, minis: false };
  else if (low === 'solo') parsed = { c: 1, k: 0, d: 0, w: 0, minis: false };
  else if (low === 'crab' || low === 'dual' || low === 'crab+cat') parsed = { c: 1, k: 1, d: 0, w: 0, minis: false };
  else if (low === 'minis') parsed = { c: 1, k: 1, d: 0, w: 0, minis: true };
  else if (low === 'quad') parsed = { c: 1, k: 1, d: 1, w: 1, minis: false };
  else if (low === 'quad-minis' || low === 'full') parsed = { c: 1, k: 1, d: 1, w: 1, minis: true };
  else if (/^r:(?:([ckdw][0-4](?:,[ckdw][0-4])*)?(\+m)?)$/.test(rawSpec)) {
    const m = /^r:(?:([ckdw][0-4](?:,[ckdw][0-4])*)?(\+m)?)$/.exec(rawSpec);
    parsed = { c: 0, k: 0, d: 0, w: 0, minis: Boolean(m[2]) };
    if (m[1]) for (const tok of m[1].split(',')) parsed[tok[0]] = Number(tok.slice(1)) > 0 ? 1 : 0;
  }
  const baseSpecies = [];
  if (parsed.c) baseSpecies.push('clawd');
  if (parsed.k) baseSpecies.push('cat');
  if (parsed.d) baseSpecies.push('dragon');
  if (parsed.w) baseSpecies.push('whale');
  if (baseSpecies.length === 0 && !parsed.minis) return [];

  const rawRoster = baseSpecies.length === 0 ? [] : list.slice(0, 12).map((ag, idx) => {
    const fam = resolveAgentFamily(ag.agent || ag.title);
    return {
      id: String(ag.terminalId || ag.sessionId || ag.workspaceId || `agent-${idx}`),
      workspaceId: String(ag.workspaceId || ''), workspaceName: String(ag.workspaceName || ag.title || `Worktree ${idx + 1}`),
      terminalId: String(ag.terminalId || ''), sessionId: String(ag.sessionId || ''),
      agent: String(ag.agent || (fam ? fam.id : 'claude')), symbol: fam ? fam.symbol : 'Ag',
      species: resolveMascotSpeciesForAgent(ag.agent || ag.title), activity: normalizeAgentActivityState(ag.state), isMini: false,
    };
  });
  const activeWorkspaces = new Set();
  const activeSpecies = new Set();
  for (const item of rawRoster) {
    if (item.activity !== 'idle') { activeSpecies.add(item.species); if (item.workspaceId) activeWorkspaces.add(item.workspaceId); }
  }
  const multiWs = activeWorkspaces.size >= 2;
  const idleSeen = new Set(activeSpecies);
  const idleWsSeen = new Set();
  const roster = [];
  for (const item of rawRoster) {
    if (item.activity !== 'idle') { roster.push(item); continue; }
    const key = multiWs ? `${item.workspaceId || '_'}|${item.species}` : item.species;
    const bag = multiWs ? idleWsSeen : idleSeen;
    if (!bag.has(key)) { bag.add(key); roster.push(item); }
  }
  if (baseSpecies.length === 1 && roster.length === 1 && roster[0].activity === 'idle' && roster[0].species !== baseSpecies[0]) {
    roster[0] = { ...roster[0], species: baseSpecies[0] };
  }
  const used = new Set(roster.map((r) => r.species));
  for (let i = 0; i < baseSpecies.length; i++) {
    const sp = baseSpecies[i];
    if (used.has(sp)) continue;
    used.add(sp);
    const meta = SPECIES_CATALOG[sp] || SPECIES_CATALOG.clawd;
    roster.push({
      id: `tavern-${sp}-${i}`, workspaceId: '', workspaceName: meta.nameZh || meta.nameEn, terminalId: '', sessionId: '',
      agent: sp === 'clawd' ? 'claude' : sp === 'cat' ? 'gemini' : sp === 'dragon' ? 'codex' : 'dsh',
      symbol: sp === 'clawd' ? 'Cl' : sp === 'cat' ? 'Ge' : sp === 'dragon' ? 'Cx' : 'Ds',
      species: sp, activity: 'idle', isMini: false,
    });
  }
  if (activeSpecies.size === 0 && roster.length > 1) {
    const rank = (sp) => { const idx = baseSpecies.indexOf(sp); return idx < 0 ? 99 : idx; };
    roster.sort((a, b) => rank(a.species) - rank(b.species));
  }
  if (parsed.minis) {
    for (const miniId of ['cowboy', 'shades', 'wizard']) {
      roster.push({ id: `mini-${miniId}`, workspaceId: '', workspaceName: miniId, terminalId: '', sessionId: '', agent: 'mini', symbol: 'Mn', species: miniId, activity: 'idle', isMini: true });
    }
  }
  return roster;
}

export function resolveGroundSeparation(bodies, stageMinOrHalfW = 360, stageMaxOrGap = 6, explicitGap = undefined) {
  if (!Array.isArray(bodies) || bodies.length === 0) return bodies;
  let stageMinX;
  let stageMaxX;
  let minGap;
  if (explicitGap !== undefined) {
    stageMinX = Number(stageMinOrHalfW); stageMaxX = Number(stageMaxOrGap); minGap = Number(explicitGap);
  } else {
    const hw = max(20, abs(Number(stageMinOrHalfW) || 360));
    minGap = isFin(Number(stageMaxOrGap)) ? Number(stageMaxOrGap) : 6;
    const anyNeg = bodies.some((b) => Number(b.cx ?? b.x ?? 0) < 0);
    const beyond = !anyNeg && bodies.some((b) => Number(b.cx ?? b.x ?? 0) > hw);
    stageMinX = beyond ? 0 : -hw; stageMaxX = beyond ? hw * 2 : hw;
  }
  const getCx = (b) => Number(b.cx !== undefined ? b.cx : b.x || 0);
  const setCx = (b, v) => { if (b.cx !== undefined || b.x === undefined) b.cx = v; if (b.x !== undefined) b.x = v; };
  const halfW = (b) => (isFin(b.halfW) ? b.halfW : (b.kind === 'mini' || b.isMini ? 13 : 22));
  const clampBody = (b) => { if (!b.locked) { const hw = halfW(b); setCx(b, clamp(getCx(b), stageMinX + hw, stageMaxX - hw)); } };
  if (bodies.length === 1) { clampBody(bodies[0]); return bodies; }

  const span = max(40, stageMaxX - stageMinX);
  const effGap = min(minGap, max(0, (span - bodies.reduce((s, b) => s + halfW(b) * 2, 0)) / (bodies.length - 1)));
  const ordered = bodies.map((b, idx) => ({ b, idx })).sort((a, z) => (abs(getCx(a.b) - getCx(z.b)) > 0.01 ? getCx(a.b) - getCx(z.b) : a.idx - z.idx)).map((x) => x.b);
  for (const b of ordered) clampBody(b);

  for (let iter = 0; iter < 6; iter++) {
    let moved = false;
    for (let i = 0; i < ordered.length - 1; i++) {
      const left = ordered[i], right = ordered[i + 1], req = halfW(left) + halfW(right) + effGap, dist = getCx(right) - getCx(left);
      if (dist >= req - 0.01) continue;
      const overlap = req - dist;
      moved = true;
      if (left.locked && right.locked) continue;
      if (left.locked) setCx(right, getCx(right) + overlap);
      else if (right.locked) setCx(left, getCx(left) - overlap);
      else {
        const lRoom = max(0, getCx(left) - halfW(left) - stageMinX), rRoom = max(0, stageMaxX - (getCx(right) + halfW(right)));
        const wRight = (lRoom + rRoom) > 1 ? rRoom / (lRoom + rRoom) : 0.5;
        setCx(left, getCx(left) - overlap * (1 - wRight)); setCx(right, getCx(right) + overlap * wRight);
      }
      clampBody(left); clampBody(right);
    }
    for (let i = 0; i < ordered.length - 1; i++) {
      const l = ordered[i], r = ordered[i + 1], req = halfW(l) + halfW(r) + effGap;
      if (getCx(r) - getCx(l) < req && !r.locked) setCx(r, min(stageMaxX - halfW(r), getCx(l) + req));
    }
    for (let i = ordered.length - 1; i > 0; i--) {
      const l = ordered[i - 1], r = ordered[i], req = halfW(l) + halfW(r) + effGap;
      if (getCx(r) - getCx(l) < req && !l.locked) setCx(l, max(stageMinX + halfW(l), getCx(r) - req));
    }
    if (!moved) break;
  }
  return bodies;
}

function normalizeStackKind(kindOrObj) {
  if (!kindOrObj) return null;
  if (typeof kindOrObj === 'object') {
    if (kindOrObj.isMini || kindOrObj.kind === 'mini') return 'mini';
    const sp = String(kindOrObj.kind || kindOrObj.species || '');
    return (sp === 'cowboy' || sp === 'shades' || sp === 'wizard' || sp === 'mini') ? 'mini' : (sp === 'crab' ? 'clawd' : sp);
  }
  const s = String(kindOrObj).trim().toLowerCase();
  return (s === 'mini' || s === 'cowboy' || s === 'shades' || s === 'wizard') ? 'mini' : (s === 'crab' ? 'clawd' : s);
}

export function mountStepH(holderKind, riderKind = null) {
  const holder = normalizeStackKind(holderKind);
  if (!holder || holder === 'mini') return 16;
  return normalizeStackKind(riderKind) === 'mini' ? (holder === 'whale' ? 13 : 16) : (holder === 'whale' ? 22 : 25);
}

export function computeRestPositions(activeIds = [], leaderId = null, stageWidth = 720, rightReserve = 0) {
  const ids = Array.isArray(activeIds) ? activeIds.filter(Boolean) : [];
  if (!ids.length) return {};
  const w = isFin(Number(stageWidth)) && Number(stageWidth) > 0 ? Number(stageWidth) : 720;
  const rr = isFin(Number(rightReserve)) ? max(0, Number(rightReserve)) : 0;
  const maxX = max(96, w - max(14, rr > 0 ? min(max(14, w - 96), rr) : 14));
  const minAx = -12, maxAx = max(minAx, maxX - 70);
  const leaderX = clamp((rr > 0 ? maxX + 2 : w - 12) - 82, minAx, maxAx);
  if (ids.length === 1) return { [ids[0]]: leaderX };
  const lead = ids.includes(leaderId) ? leaderId : ids[0];
  if (ids.length === 2 && ids.includes('clawd') && ids.includes('cat')) {
    return { [lead]: leaderX, [lead === 'clawd' ? 'cat' : 'clawd']: clamp(leaderX - 66, minAx, maxAx) };
  }
  const step = min(62, max(28, floor((leaderX - 16) / max(1, ids.length - 1))));
  const pos = { [lead]: leaderX };
  ids.filter((id) => id !== lead).forEach((id, idx) => { pos[id] = clamp(leaderX - step * (idx + 1), minAx, maxAx); });
  return pos;
}

export function createStackingPhysics(options = {}) {
  const maxTier = Math.max(1, Math.min(8, Number(options.maxTowerDepthAllowed ?? options.maxTier) || MAX_STACK_TIER));
  const snapDist = Math.max(12, Number(options.snapDist) || 30);
  const hasExplicitTierH = Number.isFinite(Number(options.tierHeight)) && Number(options.tierHeight) > 0;
  const customTierHeight = hasExplicitTierH ? Math.max(12, Number(options.tierHeight)) : 25;
  const nodes = new Map();

  function kindOfNode(nd) {
    const meta = (nd && nd.meta) || nd || {};
    if (meta.isMini || meta.kind === 'mini') return 'mini';
    const sp = String(meta.kind || meta.species || '');
    return (sp === 'cowboy' || sp === 'shades' || sp === 'wizard' || sp === 'mini') ? 'mini' : (sp === 'crab' ? 'clawd' : (sp || 'clawd'));
  }

  function stepHeightBetween(holderNode, riderNode) {
    const hk = kindOfNode(holderNode);
    if (hk === 'mini') return 16;
    if (riderNode && kindOfNode(riderNode) === 'mini') return hk === 'whale' ? 13 : 16;
    return hk === 'whale' ? 22 : (hasExplicitTierH ? customTierHeight : 25);
  }

  function detachChildren(parentId) {
    for (const nd of nodes.values()) if (nd.belowId === parentId) nd.belowId = null;
  }

  function chainDepth(id) {
    let depth = 0, cur = nodes.get(id);
    const seen = new Set();
    while (cur && cur.belowId && !seen.has(cur.id)) { seen.add(cur.id); cur = nodes.get(cur.belowId); depth++; }
    return depth;
  }

  function getTowerMembers(anyId) {
    let cur = nodes.get(anyId);
    if (!cur) return [];
    const upSeen = new Set();
    while (cur && cur.belowId && !upSeen.has(cur.id)) {
      upSeen.add(cur.id);
      const base = nodes.get(cur.belowId);
      if (!base) break;
      cur = base;
    }
    const chain = [cur.id], downSeen = new Set(chain);
    let curId = cur.id;
    while (true) {
      let next = null;
      for (const nd of nodes.values()) if (nd.belowId === curId) { next = nd; break; }
      if (!next || downSeen.has(next.id)) break;
      downSeen.add(next.id); chain.push(next.id); curId = next.id;
    }
    return chain;
  }

  function getStackTop(anyId) {
    const chain = getTowerMembers(anyId);
    return nodes.get(chain.length ? chain[chain.length - 1] : anyId) || null;
  }

  function recomputeTiers() {
    for (const nd of nodes.values()) if (!nd.dragging && nd.belowId && !nodes.has(nd.belowId)) nd.belowId = null;
    for (const nd of nodes.values()) {
      if (nd.dragging) continue;
      nd.tier = Math.min(maxTier - 1, chainDepth(nd.id));
      let yAcc = 0, cur = nd;
      const seen = new Set([nd.id]);
      while (cur && cur.belowId && !seen.has(cur.belowId)) {
        seen.add(cur.belowId);
        const base = nodes.get(cur.belowId);
        if (!base) break;
        yAcc += stepHeightBetween(base, cur); cur = base;
      }
      nd.y = yAcc;
      if (cur && cur !== nd) nd.x = cur.x;
    }
  }

  function spreadFloorNodes(minX, maxX) {
    const floorNodes = [];
    for (const nd of nodes.values()) if (!nd.dragging && nd.belowId === null) { nd.x = Math.max(minX, Math.min(maxX, nd.x)); floorNodes.push(nd); }
    if (floorNodes.length < 2) return;
    floorNodes.sort((a, b) => a.x - b.x || String(a.id).localeCompare(String(b.id)));
    if (!floorNodes.some((nd, i) => i > 0 && nd.x - floorNodes[i - 1].x < 24)) return;
    const usable = Math.max(16, maxX - minX), minSep = Math.min(28, usable / Math.max(1, floorNodes.length - 1));
    for (let i = 1; i < floorNodes.length; i++) if (floorNodes[i].x < floorNodes[i - 1].x + minSep) floorNodes[i].x = floorNodes[i - 1].x + minSep;
    if (floorNodes[floorNodes.length - 1].x > maxX) {
      floorNodes[floorNodes.length - 1].x = maxX;
      for (let i = floorNodes.length - 2; i >= 0; i--) if (floorNodes[i].x > floorNodes[i + 1].x - minSep) floorNodes[i].x = floorNodes[i + 1].x - minSep;
    }
    if (floorNodes[0].x < minX) for (let i = 0; i < floorNodes.length; i++) floorNodes[i].x = minX + (i / (floorNodes.length - 1)) * usable;
  }

  function syncEntities(roster, stageWidth = 420) {
    const validIds = new Set(roster.map((r) => r.id));
    const n = Math.max(1, roster.length), minX = 62, maxX = Math.max(minX + 16, stageWidth - 28), usable = Math.max(24, maxX - minX);
    const departing = new Map();
    for (const [oldId, oldNode] of nodes.entries()) {
      const sp = !validIds.has(oldId) && oldNode.meta && oldNode.meta.species;
      if (sp) { if (!departing.has(sp)) departing.set(sp, []); departing.get(sp).push(oldNode); }
    }
    const migrated = new Set();
    for (let i = 0; i < roster.length; i++) {
      const r = roster[i], ex = nodes.get(r.id);
      if (ex) {
        ex.meta = r;
        if (!ex.dragging && ex.belowId === null) ex.x = Math.max(minX, Math.min(maxX, ex.x));
      } else {
        const donor = (departing.get(r.species) || []).shift() || null;
        if (donor) {
          migrated.add(donor.id);
          nodes.set(r.id, { id: r.id, x: Math.max(minX, Math.min(maxX, donor.x)), y: donor.y, tier: donor.tier, belowId: donor.belowId, dragging: donor.dragging, meta: r });
          for (const nd of nodes.values()) if (nd.belowId === donor.id) nd.belowId = r.id;
          nodes.delete(donor.id);
        } else {
          nodes.set(r.id, { id: r.id, x: minX + (n === 1 ? usable * 0.5 : (i / (n - 1)) * usable), y: 0, tier: 0, belowId: null, dragging: false, meta: r });
        }
      }
    }
    for (const id of Array.from(nodes.keys())) if (!validIds.has(id) && !migrated.has(id)) { detachChildren(id); nodes.delete(id); }
    spreadFloorNodes(minX, maxX); recomputeTiers();
    return getLayout();
  }

  function setPosition(id, x, y) {
    const nd = nodes.get(id);
    if (!nd || nd.dragging || nd.belowId !== null) return;
    nd.x = x; if (Number.isFinite(y)) nd.y = Math.max(0, y);
    recomputeTiers();
  }

  function clampAllToWidth(stageWidth = 420) {
    spreadFloorNodes(62, Math.max(78, stageWidth - 28)); recomputeTiers();
  }

  function detachMiddleWithGravity(pulledId) {
    const pulled = nodes.get(pulledId);
    if (!pulled) return { lowerHolderId: null, upperRiderIds: [] };
    const lowerHolderId = pulled.belowId || null;
    const chain = getTowerMembers(pulledId), idx = chain.indexOf(pulledId);
    const upperRiderIds = idx >= 0 ? chain.slice(idx + 1) : [];
    if (upperRiderIds.length > 0) {
      const directUpper = nodes.get(upperRiderIds[0]);
      if (directUpper) directUpper.belowId = lowerHolderId && nodes.has(lowerHolderId) ? lowerHolderId : null;
    }
    pulled.belowId = null; pulled.tier = 0; pulled.y = 0;
    recomputeTiers();
    return { lowerHolderId, upperRiderIds };
  }

  function stackOnto(riderId, holderId) {
    const rider = nodes.get(riderId), holder = nodes.get(holderId);
    if (!rider || !holder || rider.id === holder.id) return false;
    const holderChain = getTowerMembers(holder.id);
    if (holderChain.includes(rider.id)) return false;
    const riderChain = getTowerMembers(rider.id), rIdx = riderChain.indexOf(rider.id);
    if (holderChain.length + (rIdx >= 0 ? riderChain.length - rIdx : 1) > maxTier) return false;
    const topNode = nodes.get(holderChain[holderChain.length - 1]);
    if (!topNode) return false;
    rider.dragging = false; rider.belowId = topNode.id; rider.x = topNode.x;
    recomputeTiers();
    return true;
  }

  function startDrag(id) {
    const nd = nodes.get(id);
    if (!nd) return false;
    detachChildren(id); nd.belowId = null; nd.dragging = true; nd.tier = 0;
    recomputeTiers();
    return true;
  }

  function moveDrag(id, x, y) {
    const nd = nodes.get(id);
    if (!nd || !nd.dragging) return false;
    nd.x = Math.max(24, Number(x) || 0);
    nd.y = Math.max(0, Math.min((maxTier - 1) * 28 + 24, Number(y) || 0));
    return true;
  }

  function endDrag(id, stageWidth = 420) {
    const nd = nodes.get(id);
    if (!nd) return null;
    nd.dragging = false;
    nd.x = Math.max(62, Math.min(Math.max(82, stageWidth - 28), nd.x));
    const riderChain = getTowerMembers(id), subLen = Math.max(1, riderChain.length - Math.max(0, riderChain.indexOf(id)));
    let bestTop = null, bestDist = snapDist;
    for (const other of nodes.values()) {
      if (other.id === id || other.dragging || other.belowId !== null) continue;
      const dx = Math.abs(other.x - nd.x);
      if (dx <= bestDist) {
        const col = getTowerMembers(other.id);
        if (col.includes(id) || col.length + subLen > maxTier) continue;
        const topNode = nodes.get(col[col.length - 1]);
        if (topNode && topNode.id !== id && !topNode.dragging) { bestDist = dx; bestTop = topNode; }
      }
    }
    nd.belowId = bestTop ? bestTop.id : null;
    if (bestTop) nd.x = bestTop.x;
    recomputeTiers();
    return nodes.get(id);
  }

  function getLayout() {
    return Array.from(nodes.values()).map((nd) => ({ id: nd.id, x: nd.x, y: nd.y, tier: nd.tier, belowId: nd.belowId, dragging: nd.dragging, meta: nd.meta }));
  }

  return {
    syncEntities, setPosition, clampAllToWidth, startDrag, moveDrag, endDrag,
    stackOnto, detachMiddleWithGravity, getTowerMembers, getStackTop, getLayout, maxTier,
  };
}
