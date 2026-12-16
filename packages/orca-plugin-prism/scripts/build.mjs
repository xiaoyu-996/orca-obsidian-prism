#!/usr/bin/env node
// Self-Contained Bundler & Asset Generator for Obsidian Prism (黑曜棱镜) Orca Plugin
// Pure Node 22+, zero npm dependencies. Generates dist/main.mjs (lexical-scope-isolated ESM graph),
// assets/icon.png, assets/wallpapers/obsidian-aurora.png, themes/*.json, and pets/*.codex-pet.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import { buildOrcaAppThemeArtifact, buildOrcaTerminalThemeArtifact } from '../../prism-shared/palettes.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(SCRIPT_DIR, '..');

// ============================================================================
// 1. Minimal Pure-Node PNG Encoder (RGBA 8-bit, Sub scanline filter)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) >>> 0 : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.allocUnsafe(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.allocUnsafe(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBytes, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const srcRow = y * stride, dstRow = y * (stride + 1);
    raw[dstRow] = 1;
    for (let x = 0; x < stride; x += 1) {
      raw[dstRow + 1 + x] = (rgba[srcRow + x] - (x >= 4 ? rgba[srcRow + x - 4] : 0)) & 0xff;
    }
  }
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const idat = deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

const clampByte = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));
const mix = (a, b, t) => a + (b - a) * t;
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// ============================================================================
// 2. Lexical-Scope-Isolated Pure-Node ESM Graph Bundler (-> dist/main.mjs)
// ============================================================================

function parseNamedClause(rawList, asDestructure = false) {
  const items = [];
  for (const part of rawList.split(',')) {
    const t = part.trim();
    if (!t) continue;
    const m = /^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(t);
    if (!m) throw new Error(`Unsupported import/export specifier: ${t}`);
    const [, srcName, aliasName] = m;
    if (asDestructure) items.push(aliasName && aliasName !== srcName ? `${srcName}: ${aliasName}` : srcName);
    else items.push({ local: srcName, exported: aliasName || srcName });
  }
  return items;
}

async function bundleWorker() {
  const packagesRoot = resolve(PLUGIN_ROOT, '..');
  const entryFile = resolve(PLUGIN_ROOT, 'src', 'worker.mjs');
  const sourceByFile = new Map(), visiting = new Set(), orderedFiles = [], nodeNsBySpec = new Map();

  const IMPORT_STMT_RE = /^import\s+([^;]*?)\s+from\s*['"]([^'"]+)['"]\s*;?[ \t]*$/gm;
  const REEXPORT_STAR_RE = /^export\s*\*\s*from\s*['"]([^'"]+)['"]\s*;?[ \t]*$/gm;
  const REEXPORT_NAMED_RE = /^export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]\s*;?[ \t]*$/gm;

  function resolveDep(fromFile, specifier, label) {
    if (specifier.startsWith('node:')) {
      if (!nodeNsBySpec.has(specifier)) nodeNsBySpec.set(specifier, `__node_${nodeNsBySpec.size}`);
      return { kind: 'node', specifier };
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      return { kind: 'local', file: resolve(dirname(fromFile), specifier) };
    }
    throw new Error(`Disallowed external import in ${label}: ${specifier}`);
  }

  async function visit(absFile) {
    if (sourceByFile.has(absFile)) return;
    if (visiting.has(absFile)) throw new Error(`Circular dependency detected at ${absFile}`);
    visiting.add(absFile);
    const label = relative(packagesRoot, absFile).replace(/\\/g, '/');
    const raw = await readFile(absFile, 'utf8');
    const deps = [];
    for (const re of [IMPORT_STMT_RE, REEXPORT_STAR_RE, REEXPORT_NAMED_RE]) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(raw)) !== null) {
        const target = resolveDep(absFile, m[m.length - 1], label);
        if (target.kind === 'local') deps.push(target.file);
      }
    }
    for (const depFile of deps) await visit(depFile);
    visiting.delete(absFile);
    sourceByFile.set(absFile, { raw, label });
    orderedFiles.push(absFile);
  }

  await visit(entryFile);

  const sortedNodeSpecs = [...nodeNsBySpec.keys()].sort((a, b) => a.localeCompare(b));
  sortedNodeSpecs.forEach((spec, idx) => nodeNsBySpec.set(spec, `__node_${idx}`));

  const modVarByFile = new Map();
  orderedFiles.forEach((f, idx) => { if (f !== entryFile) modVarByFile.set(f, `__mod_${idx}`); });

  function resolveRefExpr(fromFile, specifier, label) {
    if (specifier.startsWith('node:')) return { kind: 'node', ref: nodeNsBySpec.get(specifier) };
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      const ref = modVarByFile.get(resolve(dirname(fromFile), specifier));
      if (!ref) throw new Error(`Unresolved local module ${specifier} in ${label}`);
      return { kind: 'local', ref };
    }
    throw new Error(`Disallowed external import in ${label}: ${specifier}`);
  }

  function rewriteImports(src, absFile, label) {
    return src.replace(IMPORT_STMT_RE, (_full, clauseRaw, specifier) => {
      const { kind, ref } = resolveRefExpr(absFile, specifier, label);
      const clause = clauseRaw.trim();
      const lines = [];
      if (clause.startsWith('*')) {
        const m = /^\*\s+as\s+([A-Za-z_$][\w$]*)$/.exec(clause);
        if (!m) throw new Error(`Invalid namespace import in ${label}: ${clause}`);
        lines.push(`const ${m[1]} = ${ref};`);
      } else if (clause.startsWith('{')) {
        const bindings = parseNamedClause(clause.slice(1, clause.lastIndexOf('}')), true);
        if (bindings.length > 0) lines.push(`const { ${bindings.join(', ')} } = ${ref};`);
      } else {
        const braceIdx = clause.indexOf('{');
        const defName = (braceIdx >= 0 ? clause.slice(0, braceIdx).replace(/,\s*$/, '') : clause).trim();
        if (defName) lines.push(kind === 'node' ? `const ${defName} = ${ref}.default ?? ${ref};` : `const ${defName} = ${ref}.default;`);
        if (braceIdx >= 0) {
          const bindings = parseNamedClause(clause.slice(braceIdx + 1, clause.lastIndexOf('}')), true);
          if (bindings.length > 0) lines.push(`const { ${bindings.join(', ')} } = ${ref};`);
        }
      }
      return lines.join('\n');
    });
  }

  const chunks = [];
  for (const absFile of orderedFiles) {
    const { raw, label } = sourceByFile.get(absFile);
    let body = rewriteImports(raw, absFile, label);
    if (absFile === entryFile) {
      chunks.push(`// ---- Entry: ${label} ----\n${body.trim()}`);
      continue;
    }

    const starRefs = [], exportPairs = new Map();
    body = body.replace(REEXPORT_STAR_RE, (_full, specifier) => {
      starRefs.push(`...${resolveRefExpr(absFile, specifier, label).ref}`);
      return '';
    });
    body = body.replace(REEXPORT_NAMED_RE, (_full, listRaw, specifier) => {
      const { ref } = resolveRefExpr(absFile, specifier, label);
      for (const item of parseNamedClause(listRaw, false)) exportPairs.set(item.exported, `${ref}.${item.local}`);
      return '';
    });
    body = body.replace(/^export\s*\{([^}]*)\}(?!\s*from\b)\s*;?[ \t]*$/gm, (_full, listRaw) => {
      for (const item of parseNamedClause(listRaw, false)) exportPairs.set(item.exported, item.local);
      return '';
    });
    body = body.replace(/^export\s+default\s+(async\s+function|function|class)\s+([A-Za-z_$][\w$]*)/gm, (_f, kw, name) => {
      exportPairs.set('default', name);
      return `${kw} ${name}`;
    });
    body = body.replace(/^export\s+default\s+/gm, () => {
      exportPairs.set('default', '__default_export');
      return 'const __default_export = ';
    });
    body = body.replace(/^export\s+(const|let|var|async\s+function|function|class)\s+([A-Za-z_$][\w$]*)/gm, (_f, kw, name) => {
      exportPairs.set(name, name);
      return `${kw} ${name}`;
    });

    const propEntries = [
      ...starRefs,
      ...[...exportPairs.entries()].map(([exp, expr]) => (exp === expr ? exp : `${exp}: ${expr}`))
    ];
    const indented = body.trim().split('\n').map((line) => (line ? `  ${line}` : '')).join('\n');
    chunks.push(
      `// ---- Module: ${label} ----\nconst ${modVarByFile.get(absFile)} = (() => {\n${indented}\n  return Object.freeze({ ${propEntries.join(', ')} });\n})();`
    );
  }

  const importLines = sortedNodeSpecs.map((spec) => `import * as ${nodeNsBySpec.get(spec)} from '${spec}';`);
  const bundled = [
    '// Auto-generated self-contained Orca trusted worker bundle (scripts/build.mjs)',
    '// Lexical-scope-isolated pure-Node ESM bundle; zero external or out-of-root imports.',
    '',
    ...importLines,
    '',
    ...chunks,
    ''
  ].join('\n');

  if (/^\s*(?:import|export)\s[\s\S]*?from\s*['"]\.\.?\//m.test(bundled)) {
    throw new Error('Bundle containment check failed: relative import/export detected in dist/main.mjs');
  }

  const outPath = join(PLUGIN_ROOT, 'dist', 'main.mjs');
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, bundled, 'utf8');

  const loaded = await import(`${pathToFileURL(outPath).href}?t=${Date.now()}`);
  if (typeof loaded.default !== 'function' || typeof loaded.deactivate !== 'function') {
    throw new Error('Bundled dist/main.mjs must export default activate(orca) and deactivate()');
  }
  return { outPath, bytes: Buffer.byteLength(bundled, 'utf8') };
}

// ============================================================================
// 3. Square PNG Plugin Icon (256x256 Obsidian Prism Emblem)
// ============================================================================

function signedDistSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function pointInTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const s1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const s2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const s3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  return !((s1 < 0 || s2 < 0 || s3 < 0) && (s1 > 0 || s2 > 0 || s3 > 0));
}

function renderIconPng(size = 256) {
  const rgba = new Uint8Array(size * size * 4);
  const ax = 0.5, ay = 0.19, bx = 0.21, by = 0.77, cx = 0.79, cy = 0.77;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let ar = 0, ag = 0, ab = 0, aa = 0;
      for (let sy = 0; sy < 2; sy += 1) {
        for (let sx = 0; sx < 2; sx += 1) {
          const u = (x + 0.25 + sx * 0.5) / size, v = (y + 0.25 + sy * 0.5) / size;
          const qx = Math.abs(u - 0.5) - 0.34, qy = Math.abs(v - 0.5) - 0.34;
          const badgeSdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.12;
          const alpha = 1 - smoothstep(-0.004, 0.004, badgeSdf);
          if (alpha <= 0) continue;

          let r = mix(11, 18, v), g = mix(12, 19, v), b = mix(17, 29, v);
          const haloDist = Math.hypot((u - 0.5) * 1.05, (v - 0.52) * 1.1);
          const halo = Math.exp(-haloDist * haloDist * 7.5);
          r += halo * 38; g += halo * 52; b += halo * 112;

          const inDist = signedDistSegment(u, v, 0.07, 0.55, 0.38, 0.45);
          const inGlow = Math.exp(-inDist * inDist * 2600);
          r += inGlow * 175; g += inGlow * 195; b += inGlow * 235;

          if (u > 0.52) {
            const dx = u - 0.55, dy = v - 0.49, spread = 0.05 + dx * 0.62, bandPos = dy / spread;
            if (Math.abs(bandPos) < 1.25) {
              const env = Math.exp(-dx * 2.2) * (1 - smoothstep(0.65, 1.25, Math.abs(bandPos)));
              const cCyan = Math.exp(-Math.pow(bandPos + 0.55, 2) * 5.0);
              const cCobalt = Math.exp(-Math.pow(bandPos + 0.12, 2) * 5.0);
              const cIris = Math.exp(-Math.pow(bandPos - 0.28, 2) * 5.0);
              const cAmber = Math.exp(-Math.pow(bandPos - 0.68, 2) * 5.0);
              r += env * (56 * cCyan + 96 * cCobalt + 175 * cIris + 235 * cAmber) * 0.85;
              g += env * (195 * cCyan + 155 * cCobalt + 115 * cIris + 145 * cAmber) * 0.85;
              b += env * (235 * cCyan + 250 * cCobalt + 250 * cIris + 85 * cAmber) * 0.85;
            }
          }

          if (pointInTriangle(u, v, ax, ay, bx, by, cx, cy)) {
            const isRightFacet = u > 0.5;
            const sheen = smoothstep(0.8, 0.2, v);
            r = mix(r, (isRightFacet ? 36 : 26) + sheen * 52, 0.86);
            g = mix(g, (isRightFacet ? 48 : 34) + sheen * 74, 0.86);
            b = mix(b, (isRightFacet ? 78 : 58) + sheen * 116, 0.86);
            if (pointInTriangle(u, v, 0.5, 0.34, 0.33, 0.70, 0.67, 0.70)) {
              const coreMix = isRightFacet ? 0.42 : 0.26;
              r = mix(r, 155, coreMix); g = mix(g, 185, coreMix); b = mix(b, 255, coreMix);
            }
          }

          const dEdge = Math.min(
            signedDistSegment(u, v, ax, ay, bx, by),
            signedDistSegment(u, v, bx, by, cx, cy),
            signedDistSegment(u, v, cx, cy, ax, ay)
          );
          const edgeLine = Math.exp(-dEdge * dEdge * 14000);
          r += edgeLine * 195; g += edgeLine * 220; b += edgeLine * 255;

          const dSpine = signedDistSegment(u, v, ax, ay, 0.5, 0.77);
          const spine = Math.exp(-dSpine * dSpine * 22000) * 0.55;
          r += spine * 150; g += spine * 185; b += spine * 245;

          const rim = Math.exp(-Math.pow(badgeSdf + 0.012, 2) * 18000);
          const rimTint = u * 0.6 + (1 - v) * 0.4;
          r += rim * mix(90, 168, rimTint) * 0.6;
          g += rim * mix(150, 130, rimTint) * 0.6;
          b += rim * 245 * 0.6;

          ar += r * alpha; ag += g * alpha; ab += b * alpha; aa += alpha;
        }
      }
      const idx = (y * size + x) * 4;
      if (aa > 0) {
        rgba[idx] = clampByte(ar / aa);
        rgba[idx + 1] = clampByte(ag / aa);
        rgba[idx + 2] = clampByte(ab / aa);
        rgba[idx + 3] = clampByte((aa / 4) * 255);
      }
    }
  }
  return encodePngRgba(size, size, rgba);
}

// ============================================================================
// 4. High-Res Smoked Obsidian Aurora Wallpaper (1280x720 PNG)
// ============================================================================

function renderAuroraWallpaperPng(width = 1280, height = 720) {
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const v = y / (height - 1);
    for (let x = 0; x < width; x += 1) {
      const u = x / (width - 1);
      let r = mix(9, 15, v), g = mix(10, 16, v), b = mix(15, 24, v);

      const wave1Y = 0.30 + 0.14 * Math.sin(u * 4.2 + 0.6) + 0.05 * Math.cos(u * 8.5);
      const d1 = (v - wave1Y) / (0.14 + 0.06 * Math.sin(u * 3.1));
      const a1 = Math.exp(-d1 * d1) * (0.55 + 0.45 * Math.sin(u * Math.PI));
      r += a1 * 28; g += a1 * 72; b += a1 * 142;

      const wave2Y = 0.46 + 0.16 * Math.cos(u * 3.6 - 0.8) + 0.04 * Math.sin(u * 7.2);
      const d2 = (v - wave2Y) / (0.16 + 0.05 * Math.cos(u * 2.7));
      const a2 = Math.exp(-d2 * d2) * (0.45 + 0.55 * Math.sin(u * Math.PI * 0.9 + 0.2));
      r += a2 * 64; g += a2 * 36; b += a2 * 132;

      const wave3Y = 0.68 + 0.09 * Math.sin(u * 5.0 + 2.1);
      const d3 = (v - wave3Y) / 0.18;
      const a3 = Math.exp(-d3 * d3) * 0.42 * smoothstep(0.15, 0.85, u);
      r += a3 * 16; g += a3 * 88; b += a3 * 78;

      const diag = Math.abs(u * 0.72 - v * 0.95 + 0.12);
      const ray = Math.exp(-diag * diag * 42) * 0.35;
      r += ray * 62; g += ray * 84; b += ray * 130;

      const vx = (u - 0.5) * 1.45, vy = (v - 0.5) * 1.35;
      const vig = 1 - Math.min(0.45, (vx * vx + vy * vy) * 0.38);
      const idx = (y * width + x) * 4;
      rgba[idx] = clampByte(r * vig);
      rgba[idx + 1] = clampByte(g * vig);
      rgba[idx + 2] = clampByte(b * vig);
      rgba[idx + 3] = 255;
    }
  }
  return encodePngRgba(width, height, rgba);
}

// ============================================================================
// 5. Orca Static Themes (5 App Themes + 4 Terminal Themes)
// ============================================================================

async function generateThemes() {
  const themesDir = join(PLUGIN_ROOT, 'themes');
  await mkdir(themesDir, { recursive: true });
  const appSpecs = [
    { file: 'obsidian.json', surfaceId: 'obsidian', accentTone: 'cobalt' },
    { file: 'warm.json', surfaceId: 'warm', accentTone: 'amber' },
    { file: 'crystal.json', surfaceId: 'crystal', accentTone: 'cobalt' },
    { file: 'alabaster.json', surfaceId: 'alabaster', accentTone: 'amber' },
    {
      file: 'obsidian-aurora.json',
      surfaceId: 'obsidian',
      accentTone: 'iris',
      background: { path: 'assets/wallpapers/obsidian-aurora.png', opacity: 0.42, size: 'cover', position: 'center' }
    }
  ];
  const termSpecs = [
    { file: 'obsidian-terminal.json', surfaceId: 'obsidian', accentTone: 'cobalt' },
    { file: 'warm-terminal.json', surfaceId: 'warm', accentTone: 'amber' },
    { file: 'crystal-terminal.json', surfaceId: 'crystal', accentTone: 'cobalt' },
    { file: 'alabaster-terminal.json', surfaceId: 'alabaster', accentTone: 'amber' }
  ];
  for (const spec of appSpecs) {
    await writeFile(join(themesDir, spec.file), `${JSON.stringify(buildOrcaAppThemeArtifact(spec), null, 2)}\n`, 'utf8');
  }
  for (const spec of termSpecs) {
    await writeFile(join(themesDir, spec.file), `${JSON.stringify(buildOrcaTerminalThemeArtifact(spec), null, 2)}\n`, 'utf8');
  }
  return appSpecs.length + termSpecs.length;
}

// ============================================================================
// 6. Native .codex-pet Sprite Bundles (4 Species × 9 Animation Rows)
// ============================================================================

const PET_ANIMATIONS = Object.freeze({
  idle: { row: 0, frames: 6, frameDurationsMs: [640, 260, 260, 320, 320, 720] },
  'running-right': { row: 1, frames: 8, frameDurationsMs: [110, 110, 110, 110, 110, 110, 110, 180] },
  'running-left': { row: 2, frames: 8, frameDurationsMs: [110, 110, 110, 110, 110, 110, 110, 180] },
  waving: { row: 3, frames: 4, frameDurationsMs: [140, 140, 140, 260] },
  jumping: { row: 4, frames: 5, frameDurationsMs: [120, 120, 120, 120, 240] },
  failed: { row: 5, frames: 8, frameDurationsMs: [140, 140, 140, 140, 140, 140, 140, 240] },
  waiting: { row: 6, frames: 6, frameDurationsMs: [160, 160, 160, 160, 160, 280] },
  running: { row: 7, frames: 6, frameDurationsMs: [120, 120, 120, 120, 120, 200] },
  review: { row: 8, frames: 6, frameDurationsMs: [150, 150, 150, 150, 150, 260] }
});

const PET_SPECIES = [
  { id: 'clawd-crab', displayName: 'Clawd Crab · 棱镜蟹', description: 'Obsidian Prism optical pixel-art crab mascot for Anthropic / Claude Code sessions.', primary: [217, 119, 87], highlight: [241, 203, 187], dark: [191, 104, 76], accent: [251, 191, 36], eye: [20, 20, 19], shape: 'crab' },
  { id: 'aurora-cat', displayName: 'Aurora Cat · 极光猫', description: 'Obsidian Prism optical pixel-art cat mascot for Gemini / OMP sessions.', primary: [148, 127, 214], highlight: [217, 207, 246], dark: [115, 94, 181], accent: [167, 139, 250], eye: [20, 20, 19], shape: 'cat' },
  { id: 'prism-dog', displayName: 'Prism Dog · 棱镜柴', description: 'Obsidian Prism optical pixel-art shiba mascot for Kimi / Qwen sessions.', primary: [167, 139, 250], highlight: [233, 213, 255], dark: [88, 56, 158], accent: [244, 114, 182], eye: [24, 16, 40], shape: 'dog' },
  { id: 'nebula-wolf', displayName: 'Nebula Wolf · 星云狼', description: 'Obsidian Prism optical pixel-art wolf mascot for Codex / Cursor sessions.', primary: [52, 211, 153], highlight: [167, 243, 208], dark: [19, 98, 72], accent: [56, 189, 248], eye: [10, 26, 22], shape: 'wolf' }
];

function drawPixelCell(rgba, sheetW, ox, oy, gx, gy, color, alpha = 255) {
  if (gx < 0 || gx >= 16 || gy < 0 || gy >= 16) return;
  const scale = 4;
  for (let py = 0; py < scale; py += 1) {
    for (let px = 0; px < scale; px += 1) {
      const idx = ((oy + gy * scale + py) * sheetW + (ox + gx * scale + px)) * 4;
      if (alpha >= 255) {
        rgba[idx] = color[0]; rgba[idx + 1] = color[1]; rgba[idx + 2] = color[2]; rgba[idx + 3] = 255;
      } else {
        const a = alpha / 255, inv = 1 - a, dstA = rgba[idx + 3] / 255, outA = a + dstA * inv;
        if (outA > 0) {
          rgba[idx] = clampByte((color[0] * a + rgba[idx] * dstA * inv) / outA);
          rgba[idx + 1] = clampByte((color[1] * a + rgba[idx + 1] * dstA * inv) / outA);
          rgba[idx + 2] = clampByte((color[2] * a + rgba[idx + 2] * dstA * inv) / outA);
          rgba[idx + 3] = clampByte(outA * 255);
        }
      }
    }
  }
}

function drawPetFrame(rgba, sheetW, ox, oy, pet, row, col) {
  const flipX = row === 2;
  const px = (x, y, c, a = 255) => drawPixelCell(rgba, sheetW, ox, oy, flipX ? 15 - x : x, y, c, a);
  const dy =
    row === 4 ? [0, -2, -3, -2, 0][col % 5]
      : row === 1 || row === 2 || row === 7 ? (col % 2 === 0 ? 0 : -1)
        : col === 2 || col === 3 ? 1 : 0;

  const shadowShrink = row === 4 && (col === 1 || col === 2 || col === 3) ? 1 : 0;
  for (let sx = 4 + shadowShrink; sx <= 11 - shadowShrink; sx += 1) px(sx, 14, [8, 10, 16], 115);

  if (pet.shape === 'crab') {
    const clawLift = row === 3 ? (col % 2 === 0 ? -2 : 0) : (col % 2 === 0 ? -1 : 0);
    px(2, 5 + dy + clawLift, pet.primary); px(3, 5 + dy + clawLift, pet.highlight);
    px(2, 6 + dy + clawLift, pet.primary); px(3, 7 + dy, pet.dark);
    const rLift = row === 3 ? 0 : clawLift;
    px(13, 5 + dy + rLift, pet.primary); px(12, 5 + dy + rLift, pet.highlight);
    px(13, 6 + dy + rLift, pet.primary); px(12, 7 + dy, pet.dark);
  } else if (pet.shape === 'cat') {
    px(4, 3 + dy, pet.dark); px(5, 4 + dy, pet.primary); px(4, 4 + dy, pet.highlight);
    px(11, 3 + dy, pet.dark); px(10, 4 + dy, pet.primary); px(11, 4 + dy, pet.highlight);
    const tailWag = col % 2 === 0 ? 0 : -1;
    px(12, 10 + dy, pet.dark); px(13, 9 + dy + tailWag, pet.primary); px(13, 8 + dy + tailWag, pet.highlight);
  } else if (pet.shape === 'dog') {
    px(4, 3 + dy, pet.primary); px(5, 3 + dy, pet.highlight); px(4, 4 + dy, pet.primary);
    px(11, 3 + dy, pet.primary); px(10, 3 + dy, pet.highlight); px(11, 4 + dy, pet.primary);
    px(12, 9 + dy, pet.highlight); px(13, 8 + dy + (col % 2), pet.highlight);
  } else {
    px(4, 2 + dy, pet.dark); px(4, 3 + dy, pet.primary); px(5, 4 + dy, pet.highlight);
    px(11, 2 + dy, pet.dark); px(11, 3 + dy, pet.primary); px(10, 4 + dy, pet.highlight);
    px(12, 10 + dy, pet.primary); px(13, 9 + dy, pet.accent); px(14, 8 + dy - (col % 2), pet.highlight);
  }

  for (let y = 5; y <= 11; y += 1) {
    const xStart = y === 5 || y === 11 ? 5 : 4, xEnd = y === 5 || y === 11 ? 10 : 11;
    for (let x = xStart; x <= xEnd; x += 1) {
      const isTopRim = y === 5 || (y === 6 && (x === 4 || x === 11));
      const isBottomShade = y === 11 || (y === 10 && (x === 4 || x === 11));
      px(x, y + dy, isTopRim ? pet.highlight : isBottomShade ? pet.dark : pet.primary);
    }
  }

  px(7, 5 + dy, pet.accent); px(8, 5 + dy, [245, 250, 255]);
  if (row === 5) {
    px(6, 7 + dy, [248, 113, 113]); px(9, 7 + dy, [248, 113, 113]);
    px(6, 8 + dy, pet.dark); px(9, 8 + dy, pet.dark);
  } else if (row === 0 && col === 4) {
    px(6, 8 + dy, pet.eye); px(9, 8 + dy, pet.eye);
  } else {
    px(6, 7 + dy, pet.eye); px(6, 8 + dy, pet.eye); px(9, 7 + dy, pet.eye); px(9, 8 + dy, pet.eye);
    px(6, 7 + dy, [255, 255, 255], 190); px(9, 7 + dy, [255, 255, 255], 190);
  }

  px(5, 9 + dy, pet.accent, 145); px(10, 9 + dy, pet.accent, 145);
  const stride = row === 1 || row === 2 ? (col % 4 < 2 ? 0 : 1) : 0;
  px(5 + stride, 12 + dy, pet.dark); px(6 + stride, 12 + dy, pet.dark);
  px(9 - stride, 12 + dy, pet.dark); px(10 - stride, 12 + dy, pet.dark);

  if (row === 3) {
    px(13, 3 + (col % 2), pet.accent); px(14, 4 - (col % 2), [255, 255, 255], 220);
  } else if (row === 5) {
    const oxStar = 6 + (col % 4);
    px(oxStar, 2, [248, 113, 113]); px(14 - oxStar, 3, [251, 191, 36]);
  } else if (row === 6) {
    for (let d = 0; d < (col % 3) + 1; d += 1) px(6 + d * 2, 2, pet.accent);
  } else if (row === 7) {
    const sparkX = 3 + ((col * 3) % 10);
    px(sparkX, 2, [255, 255, 255], 235); px(15 - sparkX, 3, pet.accent);
  } else if (row === 8) {
    const pulse = col % 2 === 0 ? 255 : 185;
    px(12, 3, [52, 211, 153], pulse); px(13, 4, [52, 211, 153], pulse); px(14, 2, [52, 211, 153], pulse);
  }
}

function renderPetSpritesheetPng(pet) {
  const frameW = 64, frameH = 64, sheetW = frameW * 8, sheetH = frameH * 9;
  const rgba = new Uint8Array(sheetW * sheetH * 4);
  for (const anim of Object.values(PET_ANIMATIONS)) {
    for (let col = 0; col < anim.frames; col += 1) {
      drawPetFrame(rgba, sheetW, col * frameW, anim.row * frameH, pet, anim.row, col);
    }
  }
  return encodePngRgba(sheetW, sheetH, rgba);
}

async function generatePets() {
  const petsRoot = join(PLUGIN_ROOT, 'pets');
  await mkdir(petsRoot, { recursive: true });
  const generated = [];
  for (const pet of PET_SPECIES) {
    const bundleDir = join(petsRoot, `${pet.id}.codex-pet`);
    await mkdir(bundleDir, { recursive: true });
    const manifest = {
      id: pet.id, displayName: pet.displayName, description: pet.description,
      spritesheetPath: 'spritesheet.png', frame: { width: 64, height: 64 },
      fps: 8, defaultAnimation: 'idle', animations: PET_ANIMATIONS
    };
    const sheetPng = renderPetSpritesheetPng(pet);
    await writeFile(join(bundleDir, 'pet.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    await writeFile(join(bundleDir, 'spritesheet.png'), sheetPng);
    generated.push({ id: pet.id, bytes: sheetPng.byteLength });
  }
  return generated;
}

async function main() {
  const started = Date.now();
  const workerInfo = await bundleWorker();
  const assetsDir = join(PLUGIN_ROOT, 'assets');
  const wallpapersDir = join(assetsDir, 'wallpapers');
  await mkdir(wallpapersDir, { recursive: true });

  const iconPng = renderIconPng(256);
  await writeFile(join(assetsDir, 'icon.png'), iconPng);

  const wallpaperPng = renderAuroraWallpaperPng(1280, 720);
  await writeFile(join(wallpapersDir, 'obsidian-aurora.png'), wallpaperPng);

  const themeCount = await generateThemes();
  const pets = await generatePets();
  const elapsed = Date.now() - started;

  console.log(`[obsidian-prism build] completed in ${elapsed}ms`);
  console.log(`  worker:    dist/main.mjs (${workerInfo.bytes} B)`);
  console.log(`  icon:      assets/icon.png (${iconPng.byteLength} B, 256x256 PNG)`);
  console.log(`  wallpaper: assets/wallpapers/obsidian-aurora.png (${wallpaperPng.byteLength} B, 1280x720 PNG)`);
  console.log(`  themes:    ${themeCount} strict theme files in themes/`);
  console.log(`  pets:      ${pets.map((p) => `${p.id}.codex-pet (${p.bytes} B)`).join(', ')}`);
}

main().catch((err) => {
  console.error('[obsidian-prism build] FAILED:', err);
  process.exitCode = 1;
});
