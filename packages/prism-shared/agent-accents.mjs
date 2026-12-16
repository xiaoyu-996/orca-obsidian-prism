// Orca 26-Agent Ecosystem → Obsidian Prism Optical Accent Mapping
// Maps Orca's TuiAgent / NativeChat agent families and explicit accentTone presets to strict hex colors.

export const ACCENT_PRESETS = Object.freeze({
  cobalt: Object.freeze({
    id: 'cobalt',
    labelZh: '钴蓝',
    labelEn: 'Cobalt',
    dark: { primary: '#60a5fa', primaryFg: '#081120', ring: '#3b82f6', soft: '#17253e', border: '#29487d', rim: ['#60a5fa', '#818cf8', '#38bdf8'] },
    light: { primary: '#2563eb', primaryFg: '#ffffff', ring: '#3b82f6', soft: '#dbeafe', border: '#93c5fd', rim: ['#2563eb', '#6366f1', '#0ea5e9'] }
  }),
  iris: Object.freeze({
    id: 'iris',
    labelZh: '鸢尾紫',
    labelEn: 'Iris',
    dark: { primary: '#a78bfa', primaryFg: '#130b24', ring: '#8b5cf6', soft: '#231b3d', border: '#4c3885', rim: ['#a78bfa', '#ec4899', '#60a5fa'] },
    light: { primary: '#7c3aed', primaryFg: '#ffffff', ring: '#8b5cf6', soft: '#ede9fe', border: '#c4b5fd', rim: ['#7c3aed', '#db2777', '#3b82f6'] }
  }),
  amber: Object.freeze({
    id: 'amber',
    labelZh: '琥珀金',
    labelEn: 'Amber',
    dark: { primary: '#e08a58', primaryFg: '#1c0f07', ring: '#f59e0b', soft: '#2e1f16', border: '#6b4228', rim: ['#e08a58', '#fbbf24', '#f97316'] },
    light: { primary: '#c96a3a', primaryFg: '#ffffff', ring: '#d97706', soft: '#ffedd5', border: '#fdba74', rim: ['#c96a3a', '#eab308', '#ea580c'] }
  }),
  emerald: Object.freeze({
    id: 'emerald',
    labelZh: '极光青',
    labelEn: 'Emerald',
    dark: { primary: '#34d399', primaryFg: '#061c14', ring: '#10b981', soft: '#112c24', border: '#1f5e49', rim: ['#34d399', '#38bdf8', '#a7f3d0'] },
    light: { primary: '#059669', primaryFg: '#ffffff', ring: '#10b981', soft: '#d1fae5', border: '#6ee7b7', rim: ['#059669', '#0284c7', '#10b981'] }
  }),
  mono: Object.freeze({
    id: 'mono',
    labelZh: '极简单色',
    labelEn: 'Monochrome',
    dark: { primary: '#cbd5e1', primaryFg: '#0f172a', ring: '#94a3b8', soft: '#1e2430', border: '#3b4454', rim: ['#cbd5e1', '#94a3b8', '#64748b'] },
    light: { primary: '#334155', primaryFg: '#ffffff', ring: '#475569', soft: '#e2e8f0', border: '#94a3b8', rim: ['#334155', '#64748b', '#94a3b8'] }
  })
});

// Orca's full multi-agent catalog mapped to optical accent families & mascot species
export const ORCA_AGENT_FAMILIES = Object.freeze({
  claude: { accent: 'amber', species: 'crab', symbol: 'Cl', atomic: 17, family: 'Anthropic', title: 'Claude Code' },
  codex: { accent: 'emerald', species: 'wolf', symbol: 'Cx', atomic: 6, family: 'OpenAI', title: 'Codex' },
  gemini: { accent: 'cobalt', species: 'cat', symbol: 'Ge', atomic: 32, family: 'Google', title: 'Gemini CLI' },
  antigravity: { accent: 'cobalt', species: 'cat', symbol: 'Ag', atomic: 47, family: 'Google', title: 'Antigravity' },
  omp: { accent: 'iris', species: 'cat', symbol: 'Om', atomic: 76, family: 'OMP', title: 'Oh My Pi (OMP)' },
  pi: { accent: 'iris', species: 'cat', symbol: 'Pi', atomic: 15, family: 'Pi', title: 'Pi Coding Agent' },
  kimi: { accent: 'iris', species: 'dog', symbol: 'Km', atomic: 19, family: 'Moonshot', title: 'Kimi CLI' },
  'qwen-code': { accent: 'iris', species: 'dog', symbol: 'Qw', atomic: 74, family: 'Alibaba', title: 'Qwen Code' },
  grok: { accent: 'mono', species: 'wolf', symbol: 'Gk', atomic: 31, family: 'xAI', title: 'Grok CLI' },
  cursor: { accent: 'cobalt', species: 'wolf', symbol: 'Cu', atomic: 29, family: 'Cursor', title: 'Cursor Agent' },
  copilot: { accent: 'cobalt', species: 'dog', symbol: 'Cp', atomic: 27, family: 'GitHub', title: 'GitHub Copilot' },
  opencode: { accent: 'emerald', species: 'crab', symbol: 'Oc', atomic: 8, family: 'OpenCode', title: 'OpenCode' },
  opencode2: { accent: 'emerald', species: 'crab', symbol: 'O2', atomic: 9, family: 'OpenCode', title: 'OpenCode 2' },
  dsh: { accent: 'cobalt', species: 'wolf', symbol: 'Ds', atomic: 66, family: 'DeepSeek', title: 'DeepSeek Harness' },
  zcode: { accent: 'iris', species: 'dog', symbol: 'Zc', atomic: 30, family: 'Z.AI', title: 'ZCode (GLM)' },
  droid: { accent: 'amber', species: 'crab', symbol: 'Dr', atomic: 64, family: 'Factory', title: 'Factory Droid' },
  devin: { accent: 'emerald', species: 'wolf', symbol: 'Dv', atomic: 23, family: 'Cognition', title: 'Devin' },
  kiro: { accent: 'amber', species: 'cat', symbol: 'Kr', atomic: 36, family: 'AWS', title: 'Kiro' },
  hermes: { accent: 'amber', species: 'wolf', symbol: 'Hm', atomic: 80, family: 'Nous', title: 'Hermes' }
});

export const MASCOT_CAMPS = Object.freeze(['gpt', 'claude', 'gemini', 'deepseek']);

export const CAMP_TO_SPECIES = Object.freeze({
  gpt: 'dragon',
  claude: 'clawd',
  gemini: 'cat',
  deepseek: 'whale'
});

export const SPECIES_TO_CAMP = Object.freeze({
  dragon: 'gpt',
  clawd: 'claude',
  cat: 'gemini',
  whale: 'deepseek'
});

export function resolveModelCamp(hint) {
  if (!hint || typeof hint !== 'string') return null;
  const s = hint.trim().toLowerCase();
  if (!s) return null;
  if (/deepseek|\bdsh\b/.test(s)) return 'deepseek';
  if (/claude|anthropic|opus|sonnet|haiku|clawd/.test(s)) return 'claude';
  if (/gemini|google|antigravity/.test(s)) return 'gemini';
  if (/gpt|openai|codex|\bo[134](?:[-.\s]|$)|chatgpt/.test(s)) return 'gpt';
  return null;
}

export function resolveEffortStreamTier(hint) {
  if (hint === null || hint === undefined) return 2;
  const s = String(hint).trim().toLowerCase();
  if (!s) return 2;
  if (/extra[\s_-]*high|xhigh|\bmax\b|ultra|极高|超高|\bhigh\b|高/.test(s)) return 3;
  if (/\blow\b|minimal|低|省电/.test(s)) return 1;
  return 2;
}

export function resolveAgentFamily(agentOrTitle) {
  if (!agentOrTitle || typeof agentOrTitle !== 'string') return null;
  const s = agentOrTitle.trim().toLowerCase();
  if (!s) return null;
  if (Object.hasOwn(ORCA_AGENT_FAMILIES, s)) return { id: s, ...ORCA_AGENT_FAMILIES[s] };
  if (/deepseek|\bdsh\b/.test(s)) return { id: 'dsh', ...ORCA_AGENT_FAMILIES.dsh };
  if (/claude|anthropic|opus|sonnet|haiku/.test(s)) return { id: 'claude', ...ORCA_AGENT_FAMILIES.claude };
  if (s.includes('antigravity')) return { id: 'antigravity', ...ORCA_AGENT_FAMILIES.antigravity };
  if (/gemini|google|neon|carbon/.test(s)) return { id: 'gemini', ...ORCA_AGENT_FAMILIES.gemini };
  if (/codex|gpt|openai|chatgpt|astra|\bo[134](?:[-.\s]|$)/.test(s)) return { id: 'codex', ...ORCA_AGENT_FAMILIES.codex };
  if (s.includes('omp')) return { id: 'omp', ...ORCA_AGENT_FAMILIES.omp };
  if (s.includes('kimi')) return { id: 'kimi', ...ORCA_AGENT_FAMILIES.kimi };
  if (s.includes('qwen')) return { id: 'qwen-code', ...ORCA_AGENT_FAMILIES['qwen-code'] };
  if (s.includes('grok')) return { id: 'grok', ...ORCA_AGENT_FAMILIES.grok };
  return null;
}

export function resolveAccentTokens({ accentTone = 'follow', palette = 'obsidian', mode = 'dark', activeAgent = null } = {}) {
  let presetKey = accentTone;
  if (accentTone === 'follow') {
    const detected = resolveAgentFamily(activeAgent);
    if (detected) {
      presetKey = detected.accent;
    } else {
      presetKey = palette === 'warm' ? 'amber' : 'cobalt';
    }
  }
  const preset = ACCENT_PRESETS[presetKey] || ACCENT_PRESETS.cobalt;
  return {
    presetId: preset.id,
    labelZh: preset.labelZh,
    ...(mode === 'light' ? preset.light : preset.dark)
  };
}
