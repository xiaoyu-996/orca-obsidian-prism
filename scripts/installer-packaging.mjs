#!/usr/bin/env node
// Shared Zero-Dependency Packaging Engine for Obsidian Prism × Orca Native Installers
// Generates multi-res Windows .ico, macOS .icns, PKZIP payload.zip, POSIX ustar .tar.gz,
// and SHA-256 install-manifest.json using pure Node.js 22+ built-ins.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, deflateSync, gzipSync } from 'node:zlib';

const MODULE_FILE = fileURLToPath(import.meta.url);
export const REPO_ROOT = resolve(dirname(MODULE_FILE), '..');
export const INSTALL_MANIFEST_NAME = '.orca-prism-install-manifest.json';

// ============================================================================
// 1. CRC32 & Pure-Node RGBA PNG + Emblem Renderer (.ico / .icns / Linux icon)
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

export function crc32(buf) {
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
    const srcRow = y * stride;
    const dstRow = y * (stride + 1);
    raw[dstRow] = 1;
    for (let x = 0; x < stride; x += 1) {
      raw[dstRow + 1 + x] = (rgba[srcRow + x] - (x >= 4 ? rgba[srcRow + x - 4] : 0)) & 0xff;
    }
  }
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

const clampByte = (v) => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));
const mix = (a, b, t) => a + (b - a) * t;
function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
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

export function renderPrismEmblemPng(size = 256) {
  const rgba = new Uint8Array(size * size * 4);
  const ax = 0.5, ay = 0.19, bx = 0.21, by = 0.77, cx = 0.79, cy = 0.77;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let ar = 0, ag = 0, ab = 0, aa = 0;
      for (let sy = 0; sy < 2; sy += 1) {
        for (let sx = 0; sx < 2; sx += 1) {
          const u = (x + 0.25 + sx * 0.5) / size;
          const v = (y + 0.25 + sy * 0.5) / size;
          const qx = Math.abs(u - 0.5) - 0.34;
          const qy = Math.abs(v - 0.5) - 0.34;
          const badgeSdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.12;
          const alpha = 1 - smoothstep(-0.006, 0.006, badgeSdf);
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
            const isRight = u > 0.5;
            const sheen = smoothstep(0.8, 0.2, v);
            r = mix(r, (isRight ? 36 : 26) + sheen * 52, 0.86);
            g = mix(g, (isRight ? 48 : 34) + sheen * 74, 0.86);
            b = mix(b, (isRight ? 78 : 58) + sheen * 116, 0.86);
            if (pointInTriangle(u, v, 0.5, 0.34, 0.33, 0.70, 0.67, 0.70)) {
              const cm = isRight ? 0.42 : 0.26;
              r = mix(r, 155, cm); g = mix(g, 185, cm); b = mix(b, 255, cm);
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

export function buildMultiResIco(sizes = [16, 32, 48, 256]) {
  const pngs = sizes.map((sz) => ({ size: sz, data: renderPrismEmblemPng(sz) }));
  const header = Buffer.alloc(6 + 16 * pngs.length, 0);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);

  let dataOffset = header.length;
  pngs.forEach((img, idx) => {
    const pos = 6 + idx * 16;
    header[pos] = img.size >= 256 ? 0 : img.size;
    header[pos + 1] = img.size >= 256 ? 0 : img.size;
    header[pos + 2] = 0;
    header[pos + 3] = 0;
    header.writeUInt16LE(1, pos + 4);
    header.writeUInt16LE(32, pos + 6);
    header.writeUInt32LE(img.data.length, pos + 8);
    header.writeUInt32LE(dataOffset, pos + 12);
    dataOffset += img.data.length;
  });
  return Buffer.concat([header, ...pngs.map((p) => p.data)]);
}

export function buildMacosIcns() {
  const specs = [
    ['icp5', 32],
    ['ic07', 128],
    ['ic08', 256],
    ['ic09', 512]
  ];
  const chunks = specs.map(([ostype, sz]) => {
    const png = renderPrismEmblemPng(sz);
    const head = Buffer.alloc(8);
    head.write(ostype, 0, 4, 'ascii');
    head.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([head, png]);
  });
  const bodyLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const root = Buffer.alloc(8);
  root.write('icns', 0, 4, 'ascii');
  root.writeUInt32BE(bodyLen + 8, 4);
  return Buffer.concat([root, ...chunks]);
}

// ============================================================================
// 2. Pure-Node PKZIP Writer (UTF-8, Deflate, System.IO.Compression compatible)
// ============================================================================

export function buildZipBuffer(entries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const relName = String(entry.name || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!relName) continue;
    const nameBuf = Buffer.from(relName, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data ?? ''), 'utf8');
    const crc = crc32(rawBuf);
    const deflated = rawBuf.length > 64 ? deflateRawSync(rawBuf, { level: 9 }) : null;
    const useDeflate = Boolean(deflated && deflated.length < rawBuf.length);
    const compBuf = useDeflate ? deflated : rawBuf;
    const method = useDeflate ? 8 : 0;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 filename bit
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5990, 12); // fixed DOS date for reproducibility
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compBuf.length, 18);
    local.writeUInt32LE(rawBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x0314, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5990, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compBuf.length, 20);
    central.writeUInt32LE(rawBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    const unixMode = Number.isInteger(entry.mode) ? entry.mode : 0o644;
    central.writeUInt32LE(((0o100000 | unixMode) << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);

    localChunks.push(local, nameBuf, compBuf);
    centralChunks.push(central, nameBuf);
    offset += local.length + nameBuf.length + compBuf.length;
  }

  const centralBuf = Buffer.concat(centralChunks);
  const count = centralChunks.length / 2;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(count, 8);
  eocd.writeUInt16LE(count, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralBuf, eocd]);
}

// ============================================================================
// 3. Pure-Node POSIX ustar .tar.gz Writer (with @LongLink support)
// ============================================================================

function writeOctal(buf, offset, length, value) {
  const oct = Math.max(0, Math.trunc(Number(value) || 0)).toString(8);
  const digits = length - 1;
  const padded = oct.length >= digits ? oct.slice(-digits) : oct.padStart(digits, '0');
  buf.write(padded, offset, digits, 'ascii');
  buf[offset + digits] = 0;
}

function splitUstarPath(posixPath) {
  if (Buffer.byteLength(posixPath, 'utf8') <= 100) {
    return { name: posixPath, prefix: '', needsLongLink: false };
  }
  let splitPos = posixPath.lastIndexOf('/');
  while (splitPos > 0) {
    const prefix = posixPath.slice(0, splitPos);
    const name = posixPath.slice(splitPos + 1);
    if (Buffer.byteLength(prefix, 'utf8') <= 155 && Buffer.byteLength(name, 'utf8') <= 100) {
      return { name, prefix, needsLongLink: false };
    }
    splitPos = posixPath.lastIndexOf('/', splitPos - 1);
  }
  return { name: posixPath.slice(-100), prefix: '', needsLongLink: true };
}

function makeTarHeader({ name, size = 0, mode = 0o644, mtime = 1734307200, typeflag = '0', prefix = '' }) {
  const hdr = Buffer.alloc(512, 0);
  Buffer.from(name, 'utf8').copy(hdr, 0, 0, Math.min(100, Buffer.byteLength(name, 'utf8')));
  writeOctal(hdr, 100, 8, mode);
  writeOctal(hdr, 108, 8, 0);
  writeOctal(hdr, 116, 8, 0);
  writeOctal(hdr, 124, 12, size);
  writeOctal(hdr, 136, 12, mtime);
  hdr.fill(0x20, 148, 156);
  hdr[156] = typeflag.charCodeAt(0);
  hdr.write('ustar\0', 257, 6, 'ascii');
  hdr.write('00', 263, 2, 'ascii');
  hdr.write('root', 265, 4, 'ascii');
  hdr.write('root', 297, 4, 'ascii');
  writeOctal(hdr, 329, 8, 0);
  writeOctal(hdr, 337, 8, 0);
  if (prefix) {
    Buffer.from(prefix, 'utf8').copy(hdr, 345, 0, Math.min(155, Buffer.byteLength(prefix, 'utf8')));
  }
  let sum = 0;
  for (let i = 0; i < 512; i += 1) sum += hdr[i];
  hdr.write(sum.toString(8).padStart(6, '0'), 148, 6, 'ascii');
  hdr[154] = 0;
  hdr[155] = 0x20;
  return hdr;
}

export function buildTarGzBuffer(entries) {
  const chunks = [];
  const emittedDirs = new Set();

  const emitRecord = (relPath, dataBuf, mode, typeflag) => {
    const split = splitUstarPath(relPath);
    if (split.needsLongLink) {
      const longBuf = Buffer.from(`${relPath}\0`, 'utf8');
      chunks.push(makeTarHeader({ name: '././@LongLink', size: longBuf.length, mode: 0o644, typeflag: 'L' }), longBuf);
      const padL = (512 - (longBuf.length % 512)) % 512;
      if (padL > 0) chunks.push(Buffer.alloc(padL, 0));
    }
    chunks.push(makeTarHeader({ name: split.name, prefix: split.prefix, size: dataBuf.length, mode, typeflag }));
    if (dataBuf.length > 0) {
      chunks.push(dataBuf);
      const pad = (512 - (dataBuf.length % 512)) % 512;
      if (pad > 0) chunks.push(Buffer.alloc(pad, 0));
    }
  };

  for (const entry of entries) {
    const cleanName = String(entry.name || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!cleanName) continue;
    const parts = cleanName.split('/').filter(Boolean);
    let acc = '';
    for (let i = 0; i < parts.length - 1; i += 1) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      const dirKey = `${acc}/`;
      if (!emittedDirs.has(dirKey)) {
        emittedDirs.add(dirKey);
        emitRecord(dirKey, Buffer.alloc(0), 0o755, '5');
      }
    }
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data ?? ''), 'utf8');
    const mode = Number.isInteger(entry.mode) ? entry.mode : 0o644;
    emitRecord(cleanName, rawBuf, mode, '0');
  }

  chunks.push(Buffer.alloc(1024, 0));
  return gzipSync(Buffer.concat(chunks), { level: 9 });
}

// ============================================================================
// 4. SemVer & Pre-Built Orca Plugin Payload Collector
// ============================================================================

export function resolveInstallerVersion(overrideVersion = null, repoRoot = REPO_ROOT) {
  let raw = overrideVersion;
  if (!raw) {
    const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'));
    raw = String(pkg.version || '1.1.0').trim();
  }
  const clean = raw.replace(/^v/i, '');
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-[A-Za-z0-9.]+)?$/.exec(clean);
  if (!m) throw new Error(`Invalid SemVer for installer metadata: ${raw}`);
  const [, maj, min, pat] = m;
  return {
    version: clean,
    shortNumeric: `${maj}.${min}.${pat}`,
    windows4: `${maj}.${min}.${pat}.0`
  };
}

function walkTree(absDir, baseRoot, out = []) {
  for (const ent of readdirSync(absDir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === '.DS_Store') continue;
    const full = join(absDir, ent.name);
    if (ent.isDirectory()) {
      walkTree(full, baseRoot, out);
    } else if (ent.isFile()) {
      const rel = relative(baseRoot, full).replace(/\\/g, '/');
      const data = readFileSync(full);
      const isExec = rel.endsWith('.sh') || rel.includes('/bin/') || rel === 'tools/install-orca-plugin.mjs';
      out.push({ name: rel, data, mode: isExec ? 0o755 : 0o644 });
    }
  }
  return out;
}

export function collectPrebuiltPayloadEntries({ repoRoot = REPO_ROOT, version = null, skipBuild = false } = {}) {
  const ver = resolveInstallerVersion(version, repoRoot);
  const pluginBuildScript = join(repoRoot, 'packages', 'orca-plugin-prism', 'scripts', 'build.mjs');
  const distMain = join(repoRoot, 'packages', 'orca-plugin-prism', 'dist', 'main.mjs');

  if (!skipBuild || !existsSync(distMain) || statSync(distMain).size === 0) {
    execFileSync(process.execPath, [pluginBuildScript], {
      cwd: repoRoot,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
  }

  const entries = [];
  for (const subDir of ['packages/orca-plugin-prism', 'packages/orca-prism-companion', 'packages/prism-shared']) {
    walkTree(join(repoRoot, subDir), repoRoot, entries);
  }
  for (const topFile of [
    'tools/install-orca-plugin.mjs',
    'scripts/check-orca-contracts.mjs',
    'package.json',
    'LICENSE',
    'NOTICE',
    'THIRD_PARTY_NOTICES.md',
    'README.md',
    'README.en.md'
  ]) {
    const abs = join(repoRoot, topFile);
    if (existsSync(abs)) {
      entries.push({
        name: topFile,
        data: readFileSync(abs),
        mode: topFile.endsWith('.mjs') ? 0o755 : 0o644
      });
    }
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  const manifestObj = {
    schemaVersion: 1,
    product: 'orca-obsidian-prism',
    version: ver.version,
    upstream: 'https://github.com/RMvdesi/obsidian-prism',
    repository: 'https://github.com/xiaoyu-996/orca-obsidian-prism',
    files: entries.map((e) => ({
      path: e.name,
      bytes: e.data.length,
      sha256: createHash('sha256').update(e.data).digest('hex')
    }))
  };
  entries.push({
    name: INSTALL_MANIFEST_NAME,
    data: Buffer.from(`${JSON.stringify(manifestObj, null, 2)}\n`, 'utf8'),
    mode: 0o644
  });

  return { versionInfo: ver, entries, manifest: manifestObj };
}
