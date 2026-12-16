// Widget 4 — Multi-Agent × Effort Periodic Table & Cut-Crystal Launcher for Orca
// Inspired by RMvdesi/prism-periodic-console (GPL-3.0).
// Shortcut Alt+Shift+M or crystal pill trigger opens a Shadow DOM Smoked Obsidian Periodic Table
// with live orch-live-badge counters, refractive Cut-Crystal Effort Slider, and Workspace/Worktree launcher.

import { ACCENT_PRESETS, resolveAgentFamily } from '../../../prism-shared/agent-accents.mjs';

export const EFFORT_LEVELS = Object.freeze(['low', 'medium', 'high', 'xhigh', 'auto']);

export const PERIODIC_AGENT_ELEMENTS = Object.freeze([
  // Row 1 — Frontier & Orchestrator Cores
  Object.freeze({ id: 'claude', symbol: 'Cl', atomic: 17, title: 'Claude', family: 'Anthropic', accent: 'amber', species: 'crab', group: 'frontier', row: 1, col: 1 }),
  Object.freeze({ id: 'codex', symbol: 'Cx', atomic: 6, title: 'Codex', family: 'OpenAI', accent: 'emerald', species: 'wolf', group: 'frontier', row: 1, col: 2 }),
  Object.freeze({ id: 'gemini', symbol: 'Ge', atomic: 32, title: 'Gemini', family: 'Google', accent: 'cobalt', species: 'cat', group: 'frontier', row: 1, col: 3 }),
  Object.freeze({ id: 'omp', symbol: 'Om', atomic: 76, title: 'OMP', family: 'OMP', accent: 'iris', species: 'cat', group: 'orchestrator', row: 1, col: 4 }),
  Object.freeze({ id: 'pi', symbol: 'Pi', atomic: 15, title: 'Pi', family: 'Pi', accent: 'iris', species: 'cat', group: 'orchestrator', row: 1, col: 5 }),

  // Row 2 — Reasoning & Open-Weight Frontier
  Object.freeze({ id: 'kimi', symbol: 'Km', atomic: 19, title: 'Kimi', family: 'Moonshot', accent: 'iris', species: 'dog', group: 'cn-frontier', row: 2, col: 1 }),
  Object.freeze({ id: 'qwen-code', symbol: 'Qw', atomic: 74, title: 'Qwen', family: 'Alibaba', accent: 'iris', species: 'dog', group: 'cn-frontier', row: 2, col: 2 }),
  Object.freeze({ id: 'dsh', symbol: 'Ds', atomic: 66, title: 'DeepSeek', family: 'DeepSeek', accent: 'cobalt', species: 'wolf', group: 'cn-frontier', row: 2, col: 3 }),
  Object.freeze({ id: 'grok', symbol: 'Gk', atomic: 31, title: 'Grok', family: 'xAI', accent: 'mono', species: 'wolf', group: 'frontier', row: 2, col: 4 }),
  Object.freeze({ id: 'zcode', symbol: 'Zc', atomic: 30, title: 'ZCode', family: 'Z.AI', accent: 'iris', species: 'dog', group: 'cn-frontier', row: 2, col: 5 }),

  // Row 3 — IDE, Open-CLI & Autonomous Agents
  Object.freeze({ id: 'cursor', symbol: 'Cu', atomic: 29, title: 'Cursor', family: 'Cursor', accent: 'cobalt', species: 'wolf', group: 'ide-cli', row: 3, col: 1 }),
  Object.freeze({ id: 'copilot', symbol: 'Cp', atomic: 27, title: 'Copilot', family: 'GitHub', accent: 'cobalt', species: 'dog', group: 'ide-cli', row: 3, col: 2 }),
  Object.freeze({ id: 'opencode', symbol: 'Oc', atomic: 8, title: 'OpenCode', family: 'OpenCode', accent: 'emerald', species: 'crab', group: 'open-cli', row: 3, col: 3 }),
  Object.freeze({ id: 'droid', symbol: 'Dr', atomic: 64, title: 'Droid', family: 'Factory', accent: 'amber', species: 'crab', group: 'autonomous', row: 3, col: 4 }),
  Object.freeze({ id: 'devin', symbol: 'Dv', atomic: 23, title: 'Devin', family: 'Cognition', accent: 'emerald', species: 'wolf', group: 'autonomous', row: 3, col: 5 }),

  // Row 4 — Extended Ecosystem
  Object.freeze({ id: 'antigravity', symbol: 'Ag', atomic: 47, title: 'Antigravity', family: 'Google', accent: 'cobalt', species: 'cat', group: 'extended', row: 4, col: 1 }),
  Object.freeze({ id: 'kiro', symbol: 'Kr', atomic: 36, title: 'Kiro', family: 'AWS', accent: 'amber', species: 'cat', group: 'extended', row: 4, col: 2 }),
  Object.freeze({ id: 'hermes', symbol: 'Hm', atomic: 80, title: 'Hermes', family: 'Nous', accent: 'amber', species: 'wolf', group: 'extended', row: 4, col: 3 })
]);

const ELEMENT_BY_ID = Object.freeze(
  Object.fromEntries(PERIODIC_AGENT_ELEMENTS.map((el) => [el.id, el]))
);

const CRYSTAL_GLINT_ANCHORS = Object.freeze([
  Object.freeze({ u: 0.17, v: 0.30, freq: 0.2718282, phase: 0.15, wobFreq: 0.0713, wobAmp: 0.55, wobPhase: 0.4 }),
  Object.freeze({ u: 0.41, v: 0.64, freq: 0.3819660, phase: 1.72, wobFreq: 0.0527, wobAmp: 0.62, wobPhase: 2.1 }),
  Object.freeze({ u: 0.63, v: 0.32, freq: 0.2236068, phase: 3.29, wobFreq: 0.0891, wobAmp: 0.48, wobPhase: 4.3 }),
  Object.freeze({ u: 0.83, v: 0.62, freq: 0.3141593, phase: 4.86, wobFreq: 0.0618, wobAmp: 0.58, wobPhase: 5.6 })
]);

export function getPeriodicElementById(id) {
  if (!id) return null;
  const direct = ELEMENT_BY_ID[String(id).trim().toLowerCase()];
  if (direct) return direct;
  const fam = resolveAgentFamily(id);
  return fam ? ELEMENT_BY_ID[fam.id] || null : null;
}

export function computeLiveAgentCounts(agents) {
  const byId = Object.create(null);
  let totalRunning = 0;
  const list = Array.isArray(agents) ? agents : [];
  for (let i = 0; i < list.length; i++) {
    const ag = list[i];
    if (!ag) continue;
    const fam = resolveAgentFamily(ag.agent || ag.title);
    const id = fam ? fam.id : String(ag.agent || '').trim().toLowerCase();
    if (!id) continue;
    if (!byId[id]) byId[id] = { total: 0, working: 0, blocked: 0 };
    byId[id].total++;
    totalRunning++;
    const st = String(ag.state || '').toLowerCase();
    if (st === 'working' || st === 'running' || st === 'streaming') byId[id].working++;
    else if (st === 'blocked' || st === 'waiting' || st === 'approval') byId[id].blocked++;
  }
  return { byId, totalRunning };
}

export function computeCrystalFacetGlints(timeSec, effortIndex = 2, reduceMotion = false) {
  const t = Math.max(0, Number(timeSec) || 0);
  const idx = Math.max(0, Math.min(EFFORT_LEVELS.length - 1, Number(effortIndex) || 0));
  const boost = 0.72 + idx * 0.14;
  return CRYSTAL_GLINT_ANCHORS.map((a, i) => {
    if (reduceMotion) {
      return { u: a.u, v: a.v, intensity: i === 1 ? 0.42 : i === 2 ? 0.24 : 0 };
    }
    const wob = a.wobAmp * Math.sin(t * Math.PI * 2 * a.wobFreq + a.wobPhase);
    const wave = Math.sin(t * Math.PI * 2 * a.freq + a.phase + wob);
    const raw = wave > 0 ? Math.pow(wave, 12) * boost : 0;
    return { u: a.u, v: a.v, intensity: Math.min(1, raw) };
  });
}

export function buildLaunchPayload(elementId, options = {}) {
  const el = getPeriodicElementById(elementId);
  const effort = EFFORT_LEVELS.includes(options.effort) ? options.effort : 'auto';
  const target = options.launchTarget === 'worktree' ? 'worktree' : 'current';
  return {
    agent: el ? el.id : String(elementId || 'claude'),
    symbol: el ? el.symbol : 'Cl',
    effort,
    target,
    workspaceId: options.workspaceId || null
  };
}

export function buildPeriodicLauncherWidgetCode() {
  const serialized = JSON.stringify({
    elements: PERIODIC_AGENT_ELEMENTS,
    efforts: EFFORT_LEVELS,
    accents: Object.fromEntries(
      Object.entries(ACCENT_PRESETS).map(([k, v]) => [k, { primary: v.dark.primary, border: v.dark.border, rim: v.dark.rim }])
    )
  });

  return `
  function createPeriodicLauncherWidget(shared) {
    var DATA = ${serialized};
    var mounted = false, mode = 'off', effortCrystalOn = true, modalOpen = false;
    var selectedEffort = 'high', displayEffortLabel = 'high', launchTarget = 'current';
    var manualEffortOverride = false, manualAgentOverrideSig = '', lastPickerSig = '';
    var activeAgentId = 'claude', activeWorkspaceId = null, slotTier = 'auto';
    var liveCounts = { byId: {}, totalRunning: 0 };

    var pillHost = null;
    var pillBtn = null;
    var modalHost = null;
    var modalShadow = null;
    var gridEl = null;
    var crystalCanvas = null;
    var crystalCtx = null;
    var effortRowEl = null;
    var targetBtns = [];
    var effortBtns = [];
    var tileById = new Map();
    var keyHandler = null;
    var rafId = 0;
    var startMs = 0;

    function normAgentId(raw) {
      var s = String(raw || '').trim().toLowerCase();
      for (var i = 0; i < DATA.elements.length; i++) {
        if (DATA.elements[i].id === s) return s;
      }
      if (s.indexOf('antigravity') >= 0) return 'antigravity';
      if (s.indexOf('claude') >= 0 || s.indexOf('opus') >= 0 || s.indexOf('sonnet') >= 0 || s.indexOf('haiku') >= 0) return 'claude';
      if (s.indexOf('codex') >= 0 || s.indexOf('gpt') >= 0) return 'codex';
      if (s.indexOf('gemini') >= 0) return 'gemini';
      if (s.indexOf('omp') >= 0) return 'omp';
      if (s.indexOf('kimi') >= 0) return 'kimi';
      if (s.indexOf('qwen') >= 0) return 'qwen-code';
      if (s.indexOf('deepseek') >= 0) return 'dsh';
      if (s.indexOf('grok') >= 0) return 'grok';
      if (s.indexOf('cursor') >= 0) return 'cursor';
      if (s.indexOf('copilot') >= 0) return 'copilot';
      if (s.indexOf('opencode') >= 0) return 'opencode';
      if (s.indexOf('droid') >= 0) return 'droid';
      if (s.indexOf('devin') >= 0) return 'devin';
      if (s.indexOf('kiro') >= 0) return 'kiro';
      if (s.indexOf('hermes') >= 0) return 'hermes';
      if (s.indexOf('zcode') >= 0 || s.indexOf('glm') >= 0) return 'zcode';
      return 'claude';
    }

    function syncLivePickerState(composerHit) {
      if (typeof shared.readLiveComposerPicker !== 'function') return false;
      var pk = shared.readLiveComposerPicker(composerHit);
      if (!pk) return false;
      var changed = false;
      if (pk.sig && pk.sig !== lastPickerSig) {
        if (lastPickerSig !== '') {
          manualEffortOverride = false;
          manualAgentOverrideSig = '';
        }
        lastPickerSig = pk.sig;
      }
      if (pk.effort && !manualEffortOverride) {
        var nextLbl = pk.effortDisplay || pk.effort;
        if (selectedEffort !== pk.effort || displayEffortLabel !== nextLbl) {
          selectedEffort = pk.effort;
          displayEffortLabel = nextLbl;
          for (var i = 0; i < effortBtns.length; i++) {
            effortBtns[i].setAttribute('aria-checked', effortBtns[i].getAttribute('data-effort') === selectedEffort ? 'true' : 'false');
          }
          changed = true;
        }
      }
      if (pk.agent && (!manualAgentOverrideSig || manualAgentOverrideSig !== lastPickerSig)) {
        var nextAg = normAgentId(pk.agent);
        if (activeAgentId !== nextAg) { activeAgentId = nextAg; changed = true; }
      }
      return changed;
    }

    function aggregateLive(agents) {
      var byId = {};
      var total = 0;
      var list = Array.isArray(agents) ? agents : [];
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        if (!a) continue;
        var id = normAgentId(a.agent || a.title);
        if (!byId[id]) byId[id] = { total: 0, working: 0, blocked: 0 };
        byId[id].total++;
        total++;
        var st = String(a.state || '').toLowerCase();
        if (st === 'working' || st === 'running' || st === 'streaming') byId[id].working++;
        else if (st === 'blocked' || st === 'waiting' || st === 'approval') byId[id].blocked++;
      }
      return { byId: byId, totalRunning: total };
    }

    function drawCrystal(nowMs) {
      if (!crystalCtx || !crystalCanvas) return;
      var w = crystalCanvas.width;
      var h = crystalCanvas.height;
      crystalCtx.clearRect(0, 0, w, h);
      var t = (nowMs - startMs) / 1000;
      var idx = Math.max(0, DATA.efforts.indexOf(selectedEffort));
      var ratio = (idx + 1) / DATA.efforts.length;
      var accent = shared.getAccent();
      var rim = (accent && accent.rim) || ['#60a5fa', '#a78bfa', '#38bdf8'];

      // Faceted cut-crystal polygonal backdrop
      var grad = crystalCtx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, 'rgba(15,23,42,0.9)');
      grad.addColorStop(Math.min(0.92, 0.25 + ratio * 0.55), rim[0]);
      grad.addColorStop(1, rim[1]);
      crystalCtx.fillStyle = grad;
      crystalCtx.fillRect(0, 0, w, h);

      // Refractive Voronoi-style diagonal crystal facets
      var facets = 7;
      for (var i = 0; i < facets; i++) {
        var x0 = (i / facets) * w;
        var x1 = ((i + 1) / facets) * w;
        var shimmer = 0.08 + 0.14 * Math.max(0, Math.sin(t * 2.2 + i * 1.15 + idx * 0.6));
        crystalCtx.beginPath();
        crystalCtx.moveTo(x0, 0);
        crystalCtx.lineTo(x1, i % 2 === 0 ? h * 0.45 : h * 0.72);
        crystalCtx.lineTo(x0 + (x1 - x0) * 0.35, h);
        crystalCtx.closePath();
        crystalCtx.fillStyle = 'rgba(255,255,255,' + shimmer.toFixed(3) + ')';
        crystalCtx.fill();
      }

      // 4 asynchronous prismatic glints
      var anchors = [0.17, 0.41, 0.63, 0.83];
      for (var g = 0; g < anchors.length; g++) {
        var pulse = Math.max(0, Math.sin(t * (1.4 + g * 0.37) + g * 1.6));
        var inten = Math.pow(pulse, 8);
        if (inten > 0.04) {
          var gx = anchors[g] * w;
          var gy = (g % 2 === 0 ? 0.32 : 0.66) * h;
          crystalCtx.fillStyle = 'rgba(255,255,255,' + (inten * 0.9).toFixed(2) + ')';
          crystalCtx.fillRect(gx - 6, gy - 0.5, 12, 1);
          crystalCtx.fillRect(gx - 0.5, gy - 6, 1, 12);
        }
      }
    }

    function crystalTick(nowMs) {
      rafId = 0;
      if (!modalOpen || !effortCrystalOn || shared.isHidden()) return;
      drawCrystal(nowMs);
      rafId = shared.requestAnimationFrame(crystalTick);
    }

    function startCrystalLoop() {
      if (rafId || !modalOpen || !effortCrystalOn || shared.isHidden()) return;
      if (!startMs) startMs = shared.now();
      rafId = shared.requestAnimationFrame(crystalTick);
    }

    function stopCrystalLoop() {
      if (rafId) { shared.cancelAnimationFrame(rafId); rafId = 0; }
    }

    function refreshTilesAndPill() {
      var elInfo = null;
      for (var i = 0; i < DATA.elements.length; i++) {
        if (DATA.elements[i].id === activeAgentId) { elInfo = DATA.elements[i]; break; }
      }
      if (!elInfo) elInfo = DATA.elements[0];
      if (pillBtn) {
        var doc = shared.getDoc();
        var comp = doc && doc.querySelector ? doc.querySelector('.native-chat-composer-card') : null;
        var compact = slotTier === 'medium' || (slotTier === 'auto' && comp && comp.getBoundingClientRect ? comp.getBoundingClientRect().width < 430 : false);
        var effText = displayEffortLabel || selectedEffort;
        if (slotTier === 'short') {
          pillBtn.textContent = elInfo.atomic + ' ' + elInfo.symbol;
        } else {
          pillBtn.textContent = elInfo.atomic + ' ' + elInfo.symbol + ' · ' + effText +
            (!compact && liveCounts.totalRunning > 0 ? (' · ' + liveCounts.totalRunning + ' live') : '');
        }
      }
      tileById.forEach(function (rec, id) {
        var c = liveCounts.byId[id];
        if (c && c.total > 0) {
          rec.badge.textContent = String(c.total);
          rec.badge.className = 'orch-live-badge show' + (c.blocked > 0 ? ' blocked' : c.working > 0 ? ' working' : '');
        } else {
          rec.badge.textContent = '';
          rec.badge.className = 'orch-live-badge';
        }
        rec.tile.setAttribute('data-active', id === activeAgentId ? '1' : '0');
      });
    }

    function setEffort(nextEffort) {
      selectedEffort = nextEffort;
      displayEffortLabel = nextEffort;
      manualEffortOverride = true;
      for (var i = 0; i < effortBtns.length; i++) {
        effortBtns[i].setAttribute('aria-checked', effortBtns[i].getAttribute('data-effort') === selectedEffort ? 'true' : 'false');
      }
      refreshTilesAndPill();
      if (typeof shared.syncComposerPills === 'function') shared.syncComposerPills();
      shared.callAction({ action: 'setEffort', payload: { effort: selectedEffort, workspaceId: activeWorkspaceId } });
    }

    function setLaunchTarget(nextTarget) {
      launchTarget = nextTarget;
      for (var i = 0; i < targetBtns.length; i++) {
        targetBtns[i].setAttribute('aria-pressed', targetBtns[i].getAttribute('data-target') === launchTarget ? 'true' : 'false');
      }
    }

    function openModal() {
      if (mode === 'off' || modalOpen) return;
      modalOpen = true;
      buildModalDom();
      if (modalHost) modalHost.style.display = 'block';
      refreshTilesAndPill();
      startCrystalLoop();
    }

    function closeModal() {
      if (!modalOpen) return;
      modalOpen = false;
      stopCrystalLoop();
      if (modalHost) modalHost.style.display = 'none';
    }

    function buildModalDom() {
      if (modalHost) {
        if (effortRowEl) effortRowEl.style.display = effortCrystalOn ? 'block' : 'none';
        if (gridEl) gridEl.setAttribute('data-variant', mode);
        return;
      }
      var doc = shared.getDoc();
      if (!doc || !doc.body) return;
      modalHost = doc.createElement('div');
      modalHost.setAttribute('data-orca-prism-widget', 'periodic-modal');
      modalHost.setAttribute('data-orca-prism-owned', '1');
      modalHost.style.display = 'none';
      modalShadow = shared.attachShadowSafe(modalHost);

      var style = doc.createElement('style');
      style.textContent = [
        ':host{position:fixed;inset:0;z-index:2147483050;font-family:system-ui,-apple-system,sans-serif;}',
        '.backdrop{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;',
        'background:rgba(5,6,11,0.68);backdrop-filter:blur(12px);}',
        '.shell{width:min(760px,96vw);border-radius:18px;padding:18px 20px;color:#f1f5f9;',
        'background:linear-gradient(155deg,rgba(16,18,26,0.96),rgba(10,11,16,0.98));',
        'border:1px solid rgba(148,163,184,0.24);box-shadow:0 24px 64px rgba(0,0,0,0.65);}',
        '.head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;}',
        '.title{font-size:14px;font-weight:700;letter-spacing:.02em;}',
        '.sub{font-size:11px;color:#94a3b8;}',
        '.targets{display:inline-flex;gap:4px;padding:3px;border-radius:999px;background:rgba(30,41,59,0.7);}',
        '.tbtn{cursor:pointer;border:none;padding:4px 10px;border-radius:999px;font-size:11px;color:#cbd5e1;background:transparent;}',
        '.tbtn[aria-pressed="true"]{background:#3b82f6;color:#fff;font-weight:600;}',
        '.close{cursor:pointer;border:1px solid rgba(148,163,184,0.28);background:rgba(30,41,59,0.6);color:#e2e8f0;',
        'border-radius:8px;width:28px;height:28px;font-size:14px;}',
        '.crystal-box{position:relative;overflow:hidden;border-radius:12px;margin-bottom:14px;border:1px solid rgba(148,163,184,0.26);}',
        '.crystal-bg{display:block;width:100%;height:42px;}',
        '.eff-bar{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:4px 8px;gap:6px;}',
        '.ebtn{flex:1;cursor:pointer;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,0.14);',
        'background:rgba(8,10,18,0.72);color:#cbd5e1;font-size:11.5px;font-weight:600;text-transform:uppercase;}',
        '.ebtn[aria-checked="true"]{background:rgba(255,255,255,0.22);border-color:rgba(255,255,255,0.86);color:#fff;box-shadow:0 0 14px rgba(96,165,250,0.52);}',
        '.grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px;}',
        '.tile{position:relative;cursor:pointer;text-align:left;padding:10px 10px 9px;border-radius:12px;',
        'background:rgba(20,22,31,0.88);border:1px solid var(--tile-border,rgba(148,163,184,0.2));color:#f1f5f9;',
        'transition:transform .14s ease,border-color .14s ease,box-shadow .14s ease;}',
        '.grid[data-variant="keyboard3d"] .tile{box-shadow:0 4px 0 rgba(2,6,23,0.92),inset 0 1px 0 rgba(255,255,255,0.14);}',
        '.tile:hover{transform:translateY(-2px);border-color:var(--tile-accent,#60a5fa);box-shadow:0 8px 22px rgba(0,0,0,0.45);}',
        '.tile[data-active="1"]{border-color:var(--tile-accent,#60a5fa);box-shadow:0 0 0 1px var(--tile-accent,#60a5fa);}',
        '.num{font-size:10px;color:#94a3b8;font-variant-numeric:tabular-nums;}',
        '.sym{font-size:20px;font-weight:800;line-height:1.1;margin:2px 0;color:var(--tile-accent,#60a5fa);}',
        '.name{font-size:11.5px;font-weight:600;color:#e2e8f0;}',
        '.fam{font-size:10px;color:#94a3b8;}',
        '.orch-live-badge{display:none;position:absolute;top:7px;right:7px;min-width:18px;height:18px;padding:0 5px;',
        'border-radius:999px;font-size:10px;font-weight:700;align-items:center;justify-content:center;',
        'background:#3b82f6;color:#fff;box-shadow:0 0 10px rgba(59,130,246,0.65);}',
        '.orch-live-badge.show{display:inline-flex;}',
        '.orch-live-badge.working{background:#10b981;box-shadow:0 0 10px rgba(16,185,129,0.75);}',
        '.orch-live-badge.blocked{background:#f59e0b;color:#1c1917;box-shadow:0 0 10px rgba(245,158,11,0.8);}'
      ].join('');

      var backdrop = doc.createElement('div');
      backdrop.className = 'backdrop';
      backdrop.addEventListener('click', function (ev) { if (ev.target === backdrop) closeModal(); });

      var shell = doc.createElement('div');
      shell.className = 'shell';
      shell.setAttribute('role', 'dialog');
      shell.setAttribute('aria-label', 'Obsidian Prism Periodic Table of Agents');

      var head = doc.createElement('div');
      head.className = 'head';
      var titleBox = doc.createElement('div');
      var tMain = doc.createElement('div'); tMain.className = 'title'; tMain.textContent = 'Obsidian Prism · Periodic Agent Launcher';
      var tSub = doc.createElement('div'); tSub.className = 'sub'; tSub.textContent = 'Alt+Shift+M · Select reasoning effort & click an element to launch';
      titleBox.appendChild(tMain); titleBox.appendChild(tSub);

      var targets = doc.createElement('div');
      targets.className = 'targets';
      targetBtns = [];
      [['current', 'Current Workspace'], ['worktree', 'New Git Worktree']].forEach(function (pair) {
        var b = doc.createElement('button');
        b.type = 'button';
        b.className = 'tbtn';
        b.setAttribute('data-target', pair[0]);
        b.setAttribute('aria-pressed', pair[0] === launchTarget ? 'true' : 'false');
        b.textContent = pair[1];
        b.addEventListener('click', function () { setLaunchTarget(pair[0]); });
        targets.appendChild(b);
        targetBtns.push(b);
      });

      var closeBtn = doc.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'close';
      closeBtn.setAttribute('aria-label', 'Close');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', closeModal);

      head.appendChild(titleBox);
      head.appendChild(targets);
      head.appendChild(closeBtn);

      // Cut-Crystal Starry Effort Bar
      effortRowEl = doc.createElement('div');
      effortRowEl.className = 'crystal-box';
      effortRowEl.style.display = effortCrystalOn ? 'block' : 'none';
      crystalCanvas = doc.createElement('canvas');
      crystalCanvas.className = 'crystal-bg';
      crystalCanvas.width = 680;
      crystalCanvas.height = 42;
      crystalCtx = crystalCanvas.getContext ? crystalCanvas.getContext('2d') : null;
      var effBar = doc.createElement('div');
      effBar.className = 'eff-bar';
      effBar.setAttribute('role', 'radiogroup');
      effortBtns = [];
      DATA.efforts.forEach(function (lv) {
        var eb = doc.createElement('button');
        eb.type = 'button';
        eb.className = 'ebtn';
        eb.setAttribute('role', 'radio');
        eb.setAttribute('data-effort', lv);
        eb.setAttribute('aria-checked', lv === selectedEffort ? 'true' : 'false');
        eb.textContent = lv;
        eb.addEventListener('click', function () { setEffort(lv); });
        effBar.appendChild(eb);
        effortBtns.push(eb);
      });
      effortRowEl.appendChild(crystalCanvas);
      effortRowEl.appendChild(effBar);

      // Periodic Table Grid
      gridEl = doc.createElement('div');
      gridEl.className = 'grid';
      gridEl.setAttribute('data-variant', mode);
      tileById.clear();
      DATA.elements.forEach(function (el) {
        var tile = doc.createElement('button');
        tile.type = 'button';
        tile.className = 'tile';
        tile.setAttribute('data-agent-id', el.id);
        var acc = DATA.accents[el.accent] || DATA.accents.cobalt;
        tile.style.setProperty('--tile-accent', acc.primary);
        tile.style.setProperty('--tile-border', acc.border);

        var num = doc.createElement('div'); num.className = 'num'; num.textContent = String(el.atomic);
        var sym = doc.createElement('div'); sym.className = 'sym'; sym.textContent = el.symbol;
        var name = doc.createElement('div'); name.className = 'name'; name.textContent = el.title;
        var fam = doc.createElement('div'); fam.className = 'fam'; fam.textContent = el.family;
        var badge = doc.createElement('span'); badge.className = 'orch-live-badge';

        tile.appendChild(num);
        tile.appendChild(sym);
        tile.appendChild(name);
        tile.appendChild(fam);
        tile.appendChild(badge);
        tile.addEventListener('click', function () {
          activeAgentId = el.id;
          manualAgentOverrideSig = lastPickerSig || '_manual';
          refreshTilesAndPill();
          if (typeof shared.syncComposerPills === 'function') shared.syncComposerPills();
          shared.callAction({
            action: 'launchAgent',
            payload: {
              agent: el.id,
              symbol: el.symbol,
              effort: selectedEffort,
              target: launchTarget,
              workspaceId: activeWorkspaceId
            }
          });
          closeModal();
        });
        gridEl.appendChild(tile);
        tileById.set(el.id, { tile: tile, badge: badge });
      });

      shell.appendChild(head);
      shell.appendChild(effortRowEl);
      shell.appendChild(gridEl);
      backdrop.appendChild(shell);
      modalShadow.appendChild(style);
      modalShadow.appendChild(backdrop);
      doc.body.appendChild(modalHost);
    }

    function mountPillDom() {
      if (pillHost) return;
      var doc = shared.getDoc();
      if (!doc || !doc.body) return;
      pillHost = doc.createElement('div');
      pillHost.setAttribute('data-orca-prism-widget', 'periodic-pill');
      pillHost.setAttribute('data-orca-prism-owned', '1');
      pillHost.style.zIndex = '22';
      var sh = shared.attachShadowSafe(pillHost);
      var st = doc.createElement('style');
      st.textContent = [
        ':host{position:fixed;right:154px;bottom:22px;z-index:22;font-family:system-ui,-apple-system,sans-serif;}',
        '.pill{box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:999px;',
        'background:rgba(14,15,22,0.86);border:1px solid rgba(148,163,184,0.26);color:#f1f5f9;',
        'font-size:11px;font-weight:600;white-space:nowrap;backdrop-filter:blur(12px);box-shadow:0 4px 18px rgba(0,0,0,0.34);}',
        '.pill.toolbar{height:24px;padding:0 9px;gap:5px;box-shadow:0 2px 10px rgba(0,0,0,0.24);}',
        '.pill:hover{border-color:#60a5fa;}'
      ].join('');
      pillBtn = doc.createElement('button');
      pillBtn.type = 'button';
      pillBtn.className = 'pill';
      pillBtn.setAttribute('title', 'Obsidian Prism Periodic Table (Alt+Shift+M)');
      pillBtn.textContent = '17 Cl · high';
      pillBtn.addEventListener('click', function () {
        if (modalOpen) closeModal();
        else openModal();
      });
      sh.appendChild(st);
      sh.appendChild(pillBtn);
      doc.body.appendChild(pillHost);
      syncPillAnchor();
    }

    function syncPillAnchor(composerHit, slotHit) {
      if (!pillHost) return;
      var doc = shared.getDoc(), win = shared.getWin();
      var vw = (win && win.innerWidth) || 1280, vh = (win && win.innerHeight) || 800;
      var found = composerHit !== undefined ? composerHit : (typeof shared.findVisibleComposer === 'function' ? shared.findVisibleComposer() : null);
      if (!found && typeof shared.isRealOrcaHost === 'function' && shared.isRealOrcaHost()) {
        pillHost.style.display = 'none';
        return;
      }
      pillHost.style.display = '';
      syncLivePickerState(found);

      var slot = slotHit !== undefined ? slotHit : (found && typeof shared.measureComposerControlSlot === 'function' ? shared.measureComposerControlSlot(found) : null);
      var vialEl = doc && doc.querySelector ? doc.querySelector('[data-orca-prism-widget="vial"]') : null;
      var vialVis = Boolean(vialEl && (!vialEl.style || vialEl.style.display !== 'none'));
      var neededMin = vialVis ? 136 : 72;

      if (found && slot && slot.slotWidth >= neededMin) {
        slotTier = slot.slotWidth >= (vialVis ? 264 : 138) ? 'full' : (slot.slotWidth >= (vialVis ? 172 : 96) ? 'medium' : 'short');
        if (pillBtn) pillBtn.className = 'pill toolbar';
        refreshTilesAndPill();
        pillHost.setAttribute('data-orca-prism-dock-pos', 'toolbar');
        pillHost.style.left = Math.round(slot.slotLeft) + 'px';
        pillHost.style.right = 'auto';
        pillHost.style.top = Math.round(slot.slotCenterY - 12) + 'px';
        pillHost.style.bottom = 'auto';
        return;
      }

      slotTier = 'auto';
      if (pillBtn) pillBtn.className = 'pill';
      refreshTilesAndPill();

      if (vialVis && vialEl.getBoundingClientRect) {
        var vr = vialEl.getBoundingClientRect();
        if (vr.width > 0 && vr.height > 0) {
          var pillH = (pillHost.getBoundingClientRect && pillHost.getBoundingClientRect().height) || 28;
          var dockPos = (vialEl.getAttribute && vialEl.getAttribute('data-orca-prism-dock-pos')) || 'composer';
          pillHost.setAttribute('data-orca-prism-dock-pos', dockPos);
          pillHost.style.left = 'auto';
          pillHost.style.right = Math.max(12, Math.round(vw - vr.left + 6)) + 'px';
          pillHost.style.top = 'auto';
          pillHost.style.bottom = Math.max(12, Math.round(vh - vr.bottom + Math.max(0, (vr.height - pillH) * 0.5))) + 'px';
          return;
        }
      }
      if (found && found.rect && found.rect.width > 0 && found.rect.height > 0) {
        var bounds = typeof shared.measureChatBounds === 'function' ? shared.measureChatBounds(found) : null;
        var topRef = bounds ? bounds.perchTop : found.rect.top;
        var rightRef = bounds ? bounds.perchRight : found.rect.right;
        pillHost.setAttribute('data-orca-prism-dock-pos', 'composer-top-right');
        pillHost.style.left = 'auto';
        pillHost.style.right = Math.max(12, Math.round(vw - rightRef)) + 'px';
        pillHost.style.top = 'auto';
        pillHost.style.bottom = Math.max(28, Math.round(vh - topRef + 8)) + 'px';
        return;
      }
      pillHost.style.left = 'auto';
      pillHost.style.right = '184px';
      pillHost.style.top = 'auto';
      pillHost.style.bottom = '32px';
    }

    var resizeHandler = null, resizeObs = null;
    function bindShortcut() {
      if (keyHandler) return;
      var win = shared.getWin(), doc = shared.getDoc();
      if (!win || !win.addEventListener) return;
      keyHandler = function (ev) {
        if (mode === 'off') return;
        if (ev.altKey && ev.shiftKey && String(ev.key || '').toLowerCase() === 'm') {
          ev.preventDefault();
          if (modalOpen) closeModal(); else openModal();
        } else if (ev.key === 'Escape' && modalOpen) {
          ev.preventDefault(); closeModal();
        }
      };
      var triggerSync = function () {
        if (typeof shared.requestAnchorSync === 'function') shared.requestAnchorSync();
        else if (typeof shared.syncComposerPills === 'function') shared.syncComposerPills();
        else syncPillAnchor();
      };
      resizeHandler = triggerSync;
      win.addEventListener('keydown', keyHandler);
      win.addEventListener('resize', resizeHandler);
      var RO = (win && win.ResizeObserver) || (typeof ResizeObserver === 'function' ? ResizeObserver : null);
      var chatRoot = doc && doc.querySelector ? doc.querySelector('[data-native-chat-root]') : null;
      if (RO && chatRoot) {
        try { resizeObs = new RO(triggerSync); resizeObs.observe(chatRoot); } catch (_) {}
      }
    }

    function unmountAll() {
      closeModal();
      var win = shared.getWin();
      if (keyHandler && win && win.removeEventListener) {
        win.removeEventListener('keydown', keyHandler);
      }
      if (win && win.removeEventListener && resizeHandler) {
        win.removeEventListener('resize', resizeHandler);
      }
      if (resizeObs) { try { resizeObs.disconnect(); } catch (_) {} resizeObs = null; }
      keyHandler = resizeHandler = null;
      if (pillHost && pillHost.parentNode) pillHost.parentNode.removeChild(pillHost);
      if (modalHost && modalHost.parentNode) modalHost.parentNode.removeChild(modalHost);
      pillHost = pillBtn = modalHost = modalShadow = gridEl = crystalCanvas = crystalCtx = effortRowEl = null;
      tileById.clear();
      targetBtns = [];
      effortBtns = [];
    }

    return {
      id: 'periodicLauncher',
      mount: function () { mounted = true; },
      update: function (state) {
        if (!mounted) return;
        var cfg = (state && state.config) || {};
        var nextMode = cfg.companionEnabled === false ? 'off' : (cfg.periodicLauncher || 'standard');
        effortCrystalOn = cfg.effortCrystal !== 'off';
        if (nextMode === 'off') {
          mode = 'off';
          unmountAll();
          return;
        }
        mode = nextMode;
        var nextWsId = state && state.activeWorkspace ? state.activeWorkspace.workspaceId : null;
        if (nextWsId !== activeWorkspaceId) {
          activeWorkspaceId = nextWsId;
          manualEffortOverride = false;
          manualAgentOverrideSig = '';
        }
        if (state && state.activeAgent && !manualAgentOverrideSig) activeAgentId = normAgentId(state.activeAgent);
        liveCounts = aggregateLive(state && state.agents);
        syncLivePickerState();
        mountPillDom();
        syncPillAnchor();
        bindShortcut();
        if (modalHost) {
          if (effortRowEl) effortRowEl.style.display = effortCrystalOn ? 'block' : 'none';
          if (gridEl) gridEl.setAttribute('data-variant', mode);
        }
        refreshTilesAndPill();
      },
      onAnchorSync: function (composerHit, slotHit) { if (mounted && mode !== 'off' && pillHost) syncPillAnchor(composerHit, slotHit); },
      onVisibilityChange: function (hidden) {
        if (hidden) stopCrystalLoop();
        else if (modalOpen && effortCrystalOn) startCrystalLoop();
      },
      unmount: function () {
        mode = 'off';
        unmountAll();
        mounted = false;
      }
    };
  }
`;
}
