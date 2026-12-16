// L0 Shared Configuration Schema & Scene Presets for Obsidian Prism × Orca (Community Port)
// Pure ESM, zero side effects, shared by Track A (Orca Plugin) and Track B (Optical Companion).
// Adapted from RMvdesi/obsidian-prism (GPL-3.0-only); modified 2026-12-16 by xiaoyu-996.

export const PRISM_VERSION = '1.1.0';
export const PRISM_STORAGE_KEY = 'prism.config.v2';

export const SCENE_PRESETS = Object.freeze({
  ultra: Object.freeze({
    id: 'ultra',
    labelZh: '完整光效',
    labelEn: 'Full Optics',
    patch: Object.freeze({
      motionLevel: 'ultra',
      ambientGlow: 100,
      darkAuraStyle: 'prism',
      homeRipple: true,
      homeGlow: true,
      streamInk: 'on',
      smoothCaret: 'on',
      rimLight: 'on',
      mascotMode: 'tavern',
      vialPhysics: 'on'
    })
  }),
  focus: Object.freeze({
    id: 'focus',
    labelZh: '专注编码',
    labelEn: 'Focus Coding',
    patch: Object.freeze({
      motionLevel: 'standard',
      ambientGlow: 35,
      darkAuraStyle: 'prism',
      homeRipple: false,
      homeGlow: true,
      streamInk: 'on',
      smoothCaret: 'on',
      rimLight: 'subtle',
      mascotMode: 'native-pet',
      vialPhysics: 'on'
    })
  }),
  eco: Object.freeze({
    id: 'eco',
    labelZh: '静默省电',
    labelEn: 'Eco Silent',
    patch: Object.freeze({
      motionLevel: 'off',
      ambientGlow: 0,
      homeRipple: false,
      homeGlow: false,
      streamInk: 'off',
      smoothCaret: 'off',
      rimLight: 'off',
      mascotMode: 'off',
      vialPhysics: 'compact'
    })
  })
});

export const PRISM_SCHEMA = Object.freeze({
  scenePreset: { type: 'enum', values: ['ultra', 'focus', 'eco', 'custom'], default: 'ultra' },
  // Appearance & Layout (Screenshot [Image #1] exact fields)
  palette: { type: 'enum', values: ['host', 'warm', 'obsidian'], default: 'obsidian' },
  lightPreset: { type: 'enum', values: ['crystal', 'alabaster'], default: 'crystal' },
  darkAuraStyle: { type: 'enum', values: ['prism', 'neon'], default: 'prism' },
  accentTone: { type: 'enum', values: ['follow', 'cobalt', 'iris', 'amber', 'mono'], default: 'follow' },
  cornerStyle: { type: 'enum', values: ['sharp', 'standard', 'soft'], default: 'standard' },
  ambientGlow: { type: 'enum', values: [0, 35, 70, 100], default: 100 },
  themeMode: { type: 'enum', values: ['auto', 'dark', 'light'], default: 'dark' },
  bubbleStyle: { type: 'enum', values: ['classic', 'prism', 'aura'], default: 'classic' },
  convOverlay: { type: 'range', min: 0, max: 100, default: 78 },
  wallpaperPreset: { type: 'enum', values: ['none', 'prism-void', 'aurora-silk', 'warm-nebula', 'crystal-day'], default: 'none' },

  // Motion & Interaction
  motionLevel: { type: 'enum', values: ['off', 'subtle', 'standard', 'ultra'], default: 'ultra' },
  targetFps: { type: 'enum', values: ['60', '120', '180', 'native'], default: '180' },
  streamInk: { type: 'enum', values: ['on', 'off'], default: 'on' },
  smoothCaret: { type: 'enum', values: ['on', 'off'], default: 'on' },
  rimLight: { type: 'enum', values: ['on', 'subtle', 'off'], default: 'on' },
  homeRipple: { type: 'boolean', default: true },
  homeGlow: { type: 'boolean', default: true },
  stickyCodeHeader: { type: 'boolean', default: true },
  foldLongCode: { type: 'boolean', default: true },
  strictInputFocus: { type: 'boolean', default: false },

  // Thought Translator (Dual-mode: NativeChat 0ms + TUI Side-screen)
  thoughtTranslate: { type: 'enum', values: ['off', 'machine', 'ai'], default: 'off' },
  thoughtDisplayMode: { type: 'enum', values: ['bilingual', 'immersive'], default: 'bilingual' },
  thoughtTargetLang: {
    type: 'enum',
    values: ['zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'],
    default: 'zh-CN'
  },
  translateToolVerbs: { type: 'boolean', default: true },
  tuiThoughtMirror: { type: 'boolean', default: true },
  aiApiBaseUrl: { type: 'string', maxLen: 512, default: 'https://api.openai.com/v1' },
  aiModel: { type: 'string', maxLen: 128, default: 'gpt-4o-mini' },

  // Orca Multi-Agent Modules & Beta
  vialPhysics: { type: 'enum', values: ['on', 'compact', 'off'], default: 'on' },
  periodicLauncher: { type: 'enum', values: ['standard', 'keyboard3d', 'off'], default: 'standard' },
  effortCrystal: { type: 'enum', values: ['on', 'off'], default: 'on' },
  mascotMode: { type: 'enum', values: ['tavern', 'native-pet', 'off'], default: 'tavern' },
  mascotRoster: { type: 'string', maxLen: 64, default: 'quad' },
  mascotHolidaySnow: { type: 'boolean', default: false },
  promptEnhancerMode: { type: 'enum', values: ['off', 'pure', 'spark', 'architect'], default: 'off' },
  contextGuardThreshold: { type: 'enum', values: [0, 75, 80, 85, 90], default: 85 },
  companionEnabled: { type: 'boolean', default: true }
});

export const DEFAULT_PRISM_CONFIG = Object.freeze(
  Object.fromEntries(Object.entries(PRISM_SCHEMA).map(([k, spec]) => [k, spec.default]))
);

export function validatePrismEntry(key, value) {
  if (!Object.hasOwn(PRISM_SCHEMA, key)) return { ok: false, error: `Unknown key: ${key}` };
  const spec = PRISM_SCHEMA[key];
  if (spec.type === 'boolean') {
    if (typeof value === 'boolean') return { ok: true, value };
    if (value === 'on' || value === 'true') return { ok: true, value: true };
    if (value === 'off' || value === 'false') return { ok: true, value: false };
    return { ok: false, error: `${key} expects boolean` };
  }
  if (spec.type === 'enum') {
    const candidate = typeof spec.values[0] === 'number' && typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : value;
    if (spec.values.includes(candidate)) return { ok: true, value: candidate };
    return { ok: false, error: `${key} must be one of ${spec.values.join(', ')}` };
  }
  if (spec.type === 'range') {
    const num = typeof value === 'number' ? value : Number(value);
    if (Number.isFinite(num) && num >= spec.min && num <= spec.max) {
      return { ok: true, value: Math.round(num) };
    }
    return { ok: false, error: `${key} must be in [${spec.min}, ${spec.max}]` };
  }
  if (spec.type === 'string') {
    if (typeof value === 'string' && value.length <= (spec.maxLen || 512) && !/[\0]/.test(value)) {
      return { ok: true, value: value.trim() };
    }
    return { ok: false, error: `${key} invalid string` };
  }
  return { ok: false, error: `Unsupported spec for ${key}` };
}

export function sanitizePrismConfig(raw) {
  const clean = { ...DEFAULT_PRISM_CONFIG };
  if (!raw || typeof raw !== 'object') return clean;
  for (const [k, v] of Object.entries(raw)) {
    const res = validatePrismEntry(k, v);
    if (res.ok) clean[k] = res.value;
  }
  return clean;
}

export function summarizePrismStatus(cfg) {
  const c = sanitizePrismConfig(cfg);
  const pal = c.palette === 'obsidian' ? 'Obsidian 深空' : c.palette === 'warm' ? 'Alabaster 暖岩' : '跟随宿主';
  const light = c.lightPreset === 'crystal' ? '白昼冷晶' : '暖白画册';
  const preset = c.scenePreset === 'ultra' ? '完整' : c.scenePreset === 'focus' ? '专注' : c.scenePreset === 'eco' ? '省电' : '自定义';
  return `${pal} · ${light} · ${preset}`;
}
