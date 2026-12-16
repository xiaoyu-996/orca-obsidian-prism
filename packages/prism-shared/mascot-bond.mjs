// Obsidian Prism Mascot Bond Levels & 18-Entry Interaction Codex Pure ESM Store
// Shared by the live Mascot Stage and the Prism Dock / Codex Panel (zero external dependencies).

export const BOND_STORAGE_KEY = 'ag-prism:mascot-bond-v1';
export const BOND_EVENT_NAME = 'ag-prism:mascot-bond-updated';
export const BOND_PET_SPECIES = Object.freeze(['clawd', 'cat', 'dragon', 'whale']);

const PET_SET = new Set(BOND_PET_SPECIES);
const isFin = Number.isFinite;
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export const BOND_LEVELS = Object.freeze([
  Object.freeze({ lv: 1, minXp: 0, titleKey: 'mascotBondLv1', titleZh: '初识', titleEn: 'Acquainted' }),
  Object.freeze({ lv: 2, minXp: 30, titleKey: 'mascotBondLv2', titleZh: '熟络', titleEn: 'Friendly' }),
  Object.freeze({ lv: 3, minXp: 90, titleKey: 'mascotBondLv3', titleZh: '默契', titleEn: 'In Sync' }),
  Object.freeze({ lv: 4, minXp: 200, titleKey: 'mascotBondLv4', titleZh: '挚友', titleEn: 'Besties' }),
  Object.freeze({ lv: 5, minXp: 360, titleKey: 'mascotBondLv5', titleZh: '灵魂羁绊', titleEn: 'Soulbound' }),
]);

function makeCodexItem(id, cat, xp, cdMs, icon, titleZh, titleEn, descZh, descEn, extra = null) {
  return Object.freeze({
    id,
    cat,
    xp,
    cdMs,
    icon,
    titleKey: `mc_${id}_t`,
    hintKey: `mc_${id}_h`,
    titleZh,
    titleEn,
    descZh,
    descEn,
    ...(extra || {}),
  });
}

export const BOND_CODEX_ITEMS = Object.freeze([
  makeCodexItem('poke', 'direct', 4, 2500, '✦', '轻戳回应', 'Gentle Poke', '点击任意桌宠即可触发专属反应', 'Click any mascot on the composer stage'),
  makeCodexItem('pet', 'direct', 6, 4000, '♥', '连环抚摸', 'Cozy Petting', '鼠标在桌宠身上来回轻扫触发开心呼噜', 'Move cursor back and forth over a mascot'),
  makeCodexItem('feed_donut', 'direct', 12, 8000, '◎', '甜甜圈加餐', 'Donut Treat', '通过右键互动或斜杠指令喂它吃甜甜圈', 'Feed a donut via right-click or /donut'),
  makeCodexItem('feed_coffee', 'direct', 12, 8000, '☕', '热咖啡续命', 'Coffee Break', '通过 Alt+点击或 /coffee 为桌宠端上热咖啡', 'Serve hot coffee via Alt+click or /coffee'),
  makeCodexItem('sleep_wake', 'direct', 5, 5000, '☾', '唤醒打盹', 'Sleepy Wake', '点击正在打盹闭眼的桌宠将它叫醒', 'Click a dozing mascot to wake it up'),
  makeCodexItem('tower_stack', 'direct', 10, 12000, '▲', '叠叠乐高塔', 'Mascot Tower', '拖拽一只桌宠落到另一只头顶叠罗汉', 'Drag one mascot onto another to stack'),
  makeCodexItem('toss_angry', 'direct', 3, 10000, '☄', '连续抛飞', 'Dizzy Fling', '短时间内连续甩抛同一只桌宠 3 次以上', 'Fling the same mascot 3+ times in a row'),
  makeCodexItem('chroma_cat', 'direct', 15, 30000, '✧', '七彩星虹猫', 'Chroma Resonance', '快速双击 Gemini 猫切换七彩幻光共振', 'Double-click Gemini Cat to toggle Chroma Resonance', {
    secret: true,
    species: Object.freeze(['cat']),
    clueZh: '某只紫色猫咪身上似乎藏着彩虹秘密…',
    clueEn: 'A certain purple cat hides a prismatic secret…',
  }),
  makeCodexItem('typing_punct', 'workflow', 3, 8000, '?!', '标点共鸣', 'Punctuation Spark', '在输入框敲下以 ? 或 ! 结尾的句子', 'Type text ending with ? or ! in the composer'),
  makeCodexItem('send_salute', 'workflow', 4, 5000, '➤', '发送致敬', 'Send Salute', '发送消息时工作中的桌宠会向你敬礼欢送', 'Send a prompt to make active mascots salute'),
  makeCodexItem('slash_theater', 'workflow', 8, 10000, '/', '斜杠小剧场', 'Slash Theater', '输入 /plan、/boost、/teamwork 等斜杠彩蛋指令', 'Trigger /plan, /boost, /teamwork or /learn commands'),
  makeCodexItem('camp_handoff', 'workflow', 4, 6000, '⇄', '阵营交接', 'Camp Handoff', '切换模型阵营、推理档位或子代理接力时触发', 'Switch model camp, reasoning effort, or agent'),
  makeCodexItem('code_copied', 'workflow', 5, 8000, '⎘', '代码复制欢呼', 'Code Copied', '复制回复中的代码块时桌宠会开心点头', 'Copy a code block from any AI reply'),
  makeCodexItem('ripple_gaze', 'workflow', 3, 12000, '◉', '波纹注视', 'Ripple Gaze', '点击首页或对话背景触发矩阵字符波纹', 'Click the background to trigger matrix ripple'),
  makeCodexItem('task_complete', 'ecosystem', 8, 15000, '★', '任务凯旋', 'Task Triumph', '等待一次 AI 生成任务顺利完成', 'Wait for an AI response stream to finish'),
  makeCodexItem('files_changed', 'ecosystem', 5, 12000, '✎', '文件变更围观', 'File Watch', 'AI 编辑或新建工作区文件时桌宠会探头围观', 'Let the agent modify or create workspace files'),
  makeCodexItem('drag_social', 'ecosystem', 6, 15000, '☺', '社交碰头', 'Buddy Bump', '拖动桌宠靠近同伴触发碰头、越障或打招呼', 'Drag or walk mascots together to bump, leapfrog or greet'),
  makeCodexItem('mini_crabs', 'ecosystem', 10, 30000, '◈', '迷你小蟹联动', 'Mini Crab Crew', '轻点角落里的迷你小蟹或触发小蟹巡游骑头', 'Tap the mini crabs or trigger a mini crab ride'),
]);

const CODEX_BY_ID = Object.freeze(Object.fromEntries(BOND_CODEX_ITEMS.map((item) => [item.id, item])));

export const INTERACTION_TO_CODEX = Object.freeze({
  chromaAwaken: 'chroma_cat',
  chromaRest: 'chroma_cat',
  sleepWakeGrumpy: 'sleep_wake',
  feedCoffee: 'feed_coffee',
  feedDonut: 'feed_donut',
  'aura-complete': 'task_complete',
  crabBump: 'mini_crabs',
  crabPass: 'mini_crabs',
  crabScatter: 'mini_crabs',
  dragBump: 'drag_social',
  dragPass: 'drag_social',
  ballisticBump: 'drag_social',
  bump: 'drag_social',
  leapfrog: 'drag_social',
  autoPerch: 'drag_social',
  greetTurn: 'drag_social',
  duet: 'drag_social',
  matrix_ripple: 'ripple_gaze',
});

export function normalizeBondSpecies(species) {
  if (typeof species !== 'string') return null;
  const s = species.trim().toLowerCase();
  if (s === 'crab') return 'clawd';
  return PET_SET.has(s) ? s : null;
}

export function resolveCodexEntryId(actionOrId) {
  if (!actionOrId || typeof actionOrId !== 'string') return null;
  const raw = actionOrId.trim();
  if (hasOwn(CODEX_BY_ID, raw)) return raw;
  if (hasOwn(INTERACTION_TO_CODEX, raw)) return INTERACTION_TO_CODEX[raw];
  if (raw.startsWith('slash:')) return 'slash_theater';
  if (raw.startsWith('effort-tier:')) return 'camp_handoff';
  return null;
}

export function resolveBondLevel(xp) {
  const val = isFin(Number(xp)) ? Math.max(0, Math.floor(Number(xp))) : 0;
  let idx = 0;
  for (let i = 1; i < BOND_LEVELS.length; i++) {
    if (val >= BOND_LEVELS[i].minXp) idx = i;
  }
  const cur = BOND_LEVELS[idx];
  const nxt = BOND_LEVELS[idx + 1] || null;
  const progress = nxt ? Math.max(0, Math.min(1, (val - cur.minXp) / (nxt.minXp - cur.minXp))) : 1;
  return {
    lv: cur.lv,
    titleKey: cur.titleKey,
    titleZh: cur.titleZh,
    titleEn: cur.titleEn,
    minXp: cur.minXp,
    nextMinXp: nxt ? nxt.minXp : null,
    xp: val,
    progress,
  };
}

export function createEmptyBondState() {
  return {
    v: 1,
    pets: {
      clawd: { xp: 0 },
      cat: { xp: 0 },
      dragon: { xp: 0 },
      whale: { xp: 0 },
    },
    codex: {},
    cooldowns: {},
  };
}

export function sanitizeBondState(rawState) {
  const clean = createEmptyBondState();
  if (!rawState || typeof rawState !== 'object' || Array.isArray(rawState)) return clean;
  if (rawState.v !== undefined && rawState.v !== 1) return clean;
  for (const sp of BOND_PET_SPECIES) {
    const srcXp = Number(rawState.pets?.[sp]?.xp ?? (sp === 'clawd' ? rawState.pets?.crab?.xp : 0));
    if (isFin(srcXp) && srcXp > 0) clean.pets[sp].xp = Math.floor(srcXp);
  }
  if (rawState.codex && typeof rawState.codex === 'object' && !Array.isArray(rawState.codex)) {
    for (const [id, rec] of Object.entries(rawState.codex)) {
      if (!hasOwn(CODEX_BY_ID, id) || !rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      const nRaw = Number(rec.n);
      const n = isFin(nRaw) && nRaw > 0 ? Math.floor(nRaw) : 0;
      const allowed = CODEX_BY_ID[id].species;
      const p = [];
      if (Array.isArray(rec.p)) {
        for (const rawSp of rec.p) {
          const sp = normalizeBondSpecies(rawSp);
          if (sp && (!allowed || allowed.includes(sp)) && !p.includes(sp)) p.push(sp);
        }
      }
      if (n > 0 || p.length > 0) clean.codex[id] = { n, p };
    }
  }
  if (rawState.cooldowns && typeof rawState.cooldowns === 'object' && !Array.isArray(rawState.cooldowns)) {
    for (const [k, ts] of Object.entries(rawState.cooldowns)) {
      if (isFin(Number(ts))) clean.cooldowns[k] = Number(ts);
    }
  }
  return clean;
}

function readStorageString(storage, key) {
  try {
    if (!storage) return null;
    if (typeof storage.getItem === 'function') return storage.getItem(key);
    if (storage instanceof Map) return storage.get(key) ?? null;
    if (storage.localStorage && typeof storage.localStorage.getItem === 'function') {
      return storage.localStorage.getItem(key);
    }
  } catch {}
  return null;
}

export function loadBondState(storage = null) {
  const raw = readStorageString(storage, BOND_STORAGE_KEY);
  if (typeof raw !== 'string' || !raw) return createEmptyBondState();
  try {
    return sanitizeBondState(JSON.parse(raw));
  } catch {
    return createEmptyBondState();
  }
}

export function saveBondState(storage, state) {
  if (!storage) return false;
  const clean = sanitizeBondState(state);
  const payload = JSON.stringify({ v: 1, pets: clean.pets, codex: clean.codex });
  try {
    if (typeof storage.setItem === 'function') {
      storage.setItem(BOND_STORAGE_KEY, payload);
      return true;
    }
    if (storage instanceof Map) {
      storage.set(BOND_STORAGE_KEY, payload);
      return true;
    }
    if (storage.localStorage && typeof storage.localStorage.getItem === 'function') {
      storage.localStorage.setItem(BOND_STORAGE_KEY, payload);
      return true;
    }
  } catch {}
  return false;
}

function extractSpeciesTargets(item, detail) {
  if (item.id === 'chroma_cat') return ['cat'];
  const rawList = [];
  if (typeof detail === 'string') {
    for (const part of detail.split(/->|-|,/)) {
      if (part) rawList.push(part);
    }
  } else if (Array.isArray(detail)) {
    rawList.push(...detail);
  } else if (detail && typeof detail === 'object') {
    if (Array.isArray(detail.species)) rawList.push(...detail.species);
    else if (typeof detail.species === 'string') rawList.push(detail.species);
    if (typeof detail.pair === 'string') rawList.push(...detail.pair.split(/->|-|,/));
  }
  const unique = [];
  for (const raw of rawList) {
    const sp = normalizeBondSpecies(raw);
    if (sp && (!item.species || item.species.includes(sp)) && !unique.includes(sp)) unique.push(sp);
  }
  if (unique.length === 0) {
    return item.species ? item.species.slice() : ['clawd'];
  }
  return unique;
}

export function recordBondAction(state, codexId, detail = null, nowMs = Date.now()) {
  const target = state && typeof state === 'object' && state.pets && state.codex ? state : sanitizeBondState(state);
  if (!target.cooldowns || typeof target.cooldowns !== 'object') target.cooldowns = {};
  for (const sp of BOND_PET_SPECIES) {
    if (!target.pets[sp] || typeof target.pets[sp] !== 'object') target.pets[sp] = { xp: 0 };
  }
  const entryId = resolveCodexEntryId(codexId);
  const item = entryId ? CODEX_BY_ID[entryId] : null;
  if (!item) {
    return { ok: false, state: target, entryId: codexId || null, xpGained: 0, discoveredNew: false, leveledUpSpecies: [], grantedBySpecies: {} };
  }
  const tNow = isFin(Number(nowMs)) ? Number(nowMs) : Date.now();
  const rec = target.codex[entryId] || (target.codex[entryId] = { n: 0, p: [] });
  const wasDiscovered = rec.n > 0 || rec.p.length > 0;
  rec.n += 1;

  const uniqueSp = extractSpeciesTargets(item, detail);
  let xpGained = 0;
  let discoveredNew = !wasDiscovered;
  const leveledUpSpecies = [];
  const grantedBySpecies = {};

  for (const sp of uniqueSp) {
    const pet = target.pets[sp];
    const prevLv = resolveBondLevel(pet.xp).lv;
    const cdKey = `${entryId}:${sp}`;
    const firstForSp = !rec.p.includes(sp);
    if (firstForSp) {
      rec.p.push(sp);
      discoveredNew = true;
    }
    const lastAt = target.cooldowns[cdKey];
    if (item.xp > 0 && (firstForSp || lastAt === undefined || tNow - lastAt >= item.cdMs)) {
      pet.xp += item.xp;
      xpGained += item.xp;
      grantedBySpecies[sp] = item.xp;
      target.cooldowns[cdKey] = tNow;
    }
    if (resolveBondLevel(pet.xp).lv > prevLv) leveledUpSpecies.push(sp);
  }

  return {
    ok: true,
    state: target,
    entryId,
    xpGained,
    discoveredNew,
    leveledUpSpecies,
    grantedBySpecies,
  };
}

export function getBondSnapshot(state) {
  const clean = sanitizeBondState(state);
  const pets = {};
  let totalXp = 0;
  let maxPetXp = 0;
  for (const sp of BOND_PET_SPECIES) {
    const xp = clean.pets[sp]?.xp || 0;
    totalXp += xp;
    if (xp > maxPetXp) maxPetXp = xp;
    pets[sp] = resolveBondLevel(xp);
  }
  const codex = {};
  let unlockedCount = 0;
  const items = BOND_CODEX_ITEMS.map((item) => {
    const rec = clean.codex[item.id];
    const count = rec ? rec.n : 0;
    const speciesUnlocked = rec ? rec.p.slice() : [];
    const unlocked = count > 0 || speciesUnlocked.length > 0;
    if (unlocked) {
      unlockedCount += 1;
      codex[item.id] = { n: count, p: speciesUnlocked };
    }
    return {
      ...item,
      unlocked,
      count,
      speciesUnlocked,
    };
  });
  const overall = resolveBondLevel(maxPetXp);
  return {
    v: 1,
    level: overall.lv,
    lv: overall.lv,
    totalXp,
    overallLevel: overall,
    unlockedCount,
    totalCodexCount: BOND_CODEX_ITEMS.length,
    pets,
    codex,
    items,
  };
}
