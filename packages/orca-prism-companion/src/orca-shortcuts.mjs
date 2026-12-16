// Pure-Node Cross-Platform Orca Shortcut Patcher & Detached Relaunch Helper.
// Zero external dependencies, zero PowerShell/WMI, zero app.asar touch, zero require().

import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { accessSync, chmodSync, constants as fsConstants, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, win32 as win32Path } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPrismSharedDir } from '../../prism-shared/index.mjs';

export const CDP_OPT_IN_SWITCH = '--remote-debugging-port=0';
export const PATCHED_SHORTCUTS_FILE = '.orca-patched-shortcuts.json';

const LNK_HEADER_SIZE = 0x4c, LNK_MAX_BYTES = 1024 * 1024, LNK_CLSID = Buffer.from([1, 20, 2, 0, 0, 0, 0, 0, 192, 0, 0, 0, 0, 0, 0, 70]);
const LNK_HAS_IDLIST = 0x01, LNK_HAS_LINK_INFO = 0x02, LNK_HAS_NAME = 0x04, LNK_HAS_REL_PATH = 0x08, LNK_HAS_WORK_DIR = 0x10, LNK_HAS_ARGS = 0x20, LNK_HAS_ICON = 0x40, LNK_IS_UNICODE = 0x80;
const LINUX_SHADOW_MARKER = '# orca-prism-shadow-of=', LINUX_FIELD_CODE_RE = /^%[fFuUdDnNickvm]$/, MAC_WRAPPER_NAME = 'Launch-Orca-Prism.command';
const LINUX_SYSTEM_DIRS = ['/usr/share/applications', '/usr/local/share/applications'];
let cachedWinRegDesktopDirs = null;

function tokenizeSwitchArgs(raw) {
  const s = String(raw || ''), tokens = [];
  for (let i = 0; i < s.length;) {
    while (i < s.length && /\s/.test(s[i])) i += 1;
    if (i >= s.length) break;
    const start = i;
    let value = '', quote = '';
    for (; i < s.length; i += 1) {
      const ch = s[i];
      if (quote) {
        if (ch === '\\' && quote === '"' && i + 1 < s.length) { value += s[++i]; } else if (ch === quote) quote = ''; else value += ch;
      } else if (/\s/.test(ch)) break; else if (ch === '"' || ch === "'") quote = ch; else value += ch;
    }
    tokens.push({ raw: s.slice(start, i), value });
  }
  return tokens;
}

export function hasRemoteDebuggingPortSwitch(args) {
  return tokenizeSwitchArgs(args).some(({ value }) => value.toLowerCase() === '--remote-debugging-port' || value.toLowerCase().startsWith('--remote-debugging-port='));
}
export function appendCdpFlagToArgs(args) {
  const orig = String(args || '');
  return hasRemoteDebuggingPortSwitch(orig) ? orig : (orig.trim() ? `${orig.trim()} ${CDP_OPT_IN_SWITCH}` : CDP_OPT_IN_SWITCH);
}
export function stripCdpFlagFromArgs(args) {
  const orig = String(args || ''), kept = [];
  let removed = false;
  for (const tok of tokenizeSwitchArgs(orig)) if (tok.value.toLowerCase() === CDP_OPT_IN_SWITCH) removed = true; else kept.push(tok.raw);
  return removed ? kept.join(' ') : orig;
}
export function isOrcaExecutableTarget(targetPath) {
  const cleaned = String(targetPath || '').trim().replace(/^["']+|["']+$/g, '');
  if (!cleaned) return false;
  const low = cleaned.replace(/\\/g, '/').toLowerCase(), base = (low.split('/').filter(Boolean).pop() || '').trim();
  if (!base || base.includes('orca-cli') || base.includes('orca_cli') || base.startsWith('uninstall') || base.startsWith('unins000') || base.includes('crashpad') || low.includes('/uninstall')) return false;
  return base === 'orca.exe' || base === 'orca' || base === 'orca.app' || /^orca(?:[-_.][a-z0-9._+-]+)?\.appimage$/i.test(base) || /\/orca\.app\/contents\/macos\/orca$/i.test(low);
}

function readNullStr(buf, start, limit, utf16) {
  if (start < 0 || (utf16 ? start + 1 : start) >= limit || limit > buf.length) return '';
  let end = start;
  while (utf16 ? end + 1 < limit && buf.readUInt16LE(end) !== 0 : end < limit && buf[end] !== 0) end += utf16 ? 2 : 1;
  return buf.subarray(start, end).toString(utf16 ? 'utf16le' : 'latin1');
}
function expandWinEnv(rawPath, env = process.env) {
  const s = String(rawPath || '');
  if (!s.includes('%') || !env) return s;
  const map = new Map(Object.entries(env).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k.toLowerCase(), v]));
  return s.replace(/%([A-Za-z0-9_()-]+)%/g, (m, k) => map.get(String(k).toLowerCase()) || m);
}

function extractLnkTarget(li, extra, idBuf, relPath, lnkPath) {
  if (Buffer.isBuffer(li) && li.length >= 0x1c) {
    const size = li.readUInt32LE(0), hdr = li.readUInt32LE(4), flags = li.readUInt32LE(8), uni = hdr >= 0x24 && li.length >= 0x24;
    if (size >= 0x1c && hdr >= 0x1c && size <= li.length && (flags & 0x01)) {
      const suffix = (uni && li.readUInt32LE(32) >= hdr ? readNullStr(li, li.readUInt32LE(32), size, true) : '') || (li.readUInt32LE(24) >= hdr ? readNullStr(li, li.readUInt32LE(24), size, false) : '');
      const base = (uni && li.readUInt32LE(28) >= hdr ? readNullStr(li, li.readUInt32LE(28), size, true) : '') || (li.readUInt32LE(16) >= hdr ? readNullStr(li, li.readUInt32LE(16), size, false) : '');
      if (base) return suffix ? `${base.replace(/[\\/]+$/, '')}\\${suffix.replace(/^[\\/]+/, '')}` : base;
    }
  }
  for (let off = 0; Buffer.isBuffer(extra) && off + 8 <= extra.length;) {
    const sz = extra.readUInt32LE(off);
    if (sz < 4 || off + sz > extra.length) break;
    if (sz >= 0x0314 && extra.readUInt32LE(off + 4) === 0xa0000001) {
      const target = readNullStr(extra, off + 268, off + 788, true) || readNullStr(extra, off + 8, off + 268, false);
      if (target) return expandWinEnv(target);
    }
    off += sz;
  }
  if (relPath) return lnkPath ? win32Path.resolve(win32Path.dirname(String(lnkPath)), relPath) : relPath;
  if (!Buffer.isBuffer(idBuf)) return '';
  let drive = '';
  const segs = [];
  for (let iOff = 0, sz = 0; iOff + 2 <= idBuf.length; iOff += sz) {
    sz = idBuf.readUInt16LE(iOff);
    if (sz < 3 || iOff + sz > idBuf.length) break;
    const item = idBuf.subarray(iOff, iOff + sz), t = item[2];
    if (t >= 0x20 && t <= 0x2f && sz >= 6) { const d = readNullStr(item, 3, sz, false).trim(); if (/^[A-Za-z]:\\?$/.test(d)) drive = d.endsWith('\\') ? d : `${d}\\`; }
    else if (t >= 0x30 && t <= 0x3f && sz >= 16) {
      let name = '';
      const extOff = sz >= 20 ? item.readUInt16LE(sz - 2) : 0;
      if (extOff >= 14 && extOff + 10 <= sz - 2 && item.readUInt32LE(extOff + 4) === 0xbeef0004) {
        const ver = item.readUInt16LE(extOff + 2), extSz = item.readUInt16LE(extOff), nOff = ver === 3 ? extOff + 20 : ver === 7 ? extOff + 38 : ver === 8 ? extOff + 42 : ver >= 9 ? extOff + 46 : 0;
        if (nOff > 0 && extOff + extSz <= sz && nOff + 2 <= extOff + extSz) name = readNullStr(item, nOff, extOff + extSz, true);
      }
      if (!name) name = readNullStr(item, 14, sz, (t & 0x04) !== 0);
      if (name) segs.push(name);
    }
  }
  return drive && segs.length > 0 ? `${drive}${segs.join('\\')}` : '';
}

export function parseWindowsLnkBuffer(buf, lnkPath = '') {
  if (!Buffer.isBuffer(buf) || buf.length < LNK_HEADER_SIZE || buf.length > LNK_MAX_BYTES) throw new Error('Invalid .lnk buffer size');
  if (buf.readUInt32LE(0) !== LNK_HEADER_SIZE || !buf.subarray(4, 20).equals(LNK_CLSID)) throw new Error('Invalid .lnk ShellLinkHeader');
  const flags = buf.readUInt32LE(20), isUnicode = Boolean(flags & LNK_IS_UNICODE);
  let off = LNK_HEADER_SIZE, idListBuf = null, linkInfoBuf = null;
  if (flags & LNK_HAS_IDLIST) {
    const sz = off + 2 <= buf.length ? buf.readUInt16LE(off) : -1;
    if (sz < 0 || off + 2 + sz > buf.length) throw new Error('Truncated .lnk IDList');
    idListBuf = buf.subarray(off + 2, off + 2 + sz); off += 2 + sz;
  }
  if (flags & LNK_HAS_LINK_INFO) {
    const sz = off + 4 <= buf.length ? buf.readUInt32LE(off) : -1;
    if (sz < 0x1c || off + sz > buf.length) throw new Error('Invalid .lnk LinkInfo');
    linkInfoBuf = buf.subarray(off, off + sz); off += sz;
  }
  const stringDataStart = off, strings = { name: null, relativePath: null, workingDir: null, arguments: null, iconLocation: null };
  let argsStart = off, argsEnd = off;
  for (const [bit, key] of [[LNK_HAS_NAME, 'name'], [LNK_HAS_REL_PATH, 'relativePath'], [LNK_HAS_WORK_DIR, 'workingDir'], [LNK_HAS_ARGS, 'arguments'], [LNK_HAS_ICON, 'iconLocation']]) {
    if (key === 'arguments' && !(flags & bit)) argsStart = argsEnd = off;
    if (!(flags & bit)) continue;
    const chars = off + 2 <= buf.length ? buf.readUInt16LE(off) : -1, bytes = isUnicode ? chars * 2 : chars;
    if (chars < 0 || off + 2 + bytes > buf.length) throw new Error(`Truncated .lnk StringData ${key}`);
    strings[key] = buf.subarray(off + 2, off + 2 + bytes).toString(isUnicode ? 'utf16le' : 'latin1');
    if (key === 'arguments') { argsStart = off; argsEnd = off + 2 + bytes; }
    off += 2 + bytes;
  }
  return { flags, isUnicode, targetPath: String(extractLnkTarget(linkInfoBuf, buf.subarray(off), idListBuf, strings.relativePath, lnkPath) || ''), arguments: strings.arguments || '', strings, offsets: { stringDataStart, argsStart, argsEnd, extraDataStart: off } };
}

function encodeLnkStr(text, isUnicode) {
  const s = String(text || ''), body = Buffer.from(s, isUnicode ? 'utf16le' : 'latin1'), count = isUnicode ? s.length : body.length;
  if (count > 0xffff) throw new Error('.lnk StringData exceeds 65535 units');
  const hdr = Buffer.allocUnsafe(2); hdr.writeUInt16LE(count, 0); return Buffer.concat([hdr, body]);
}

export function updateWindowsLnkArguments(buf, nextArguments) {
  const p = parseWindowsLnkBuffer(buf), next = String(nextArguments || ''), hasArgs = next.length > 0;
  if (p.isUnicode || !hasArgs || !/[^\x00-\x7f]/.test(next)) {
    const pre = Buffer.from(buf.subarray(0, p.offsets.argsStart));
    pre.writeUInt32LE(hasArgs ? (p.flags | LNK_HAS_ARGS) >>> 0 : (p.flags & ~LNK_HAS_ARGS) >>> 0, 20);
    return Buffer.concat([pre, hasArgs ? encodeLnkStr(next, p.isUnicode) : Buffer.alloc(0), buf.subarray(p.offsets.argsEnd)]);
  }
  const pre = Buffer.from(buf.subarray(0, p.offsets.stringDataStart));
  pre.writeUInt32LE((p.flags | LNK_IS_UNICODE | LNK_HAS_ARGS) >>> 0, 20);
  const parts = [pre];
  for (const [bit, key] of [[LNK_HAS_NAME, 'name'], [LNK_HAS_REL_PATH, 'relativePath'], [LNK_HAS_WORK_DIR, 'workingDir']]) if (p.flags & bit) parts.push(encodeLnkStr(p.strings[key] || '', true));
  parts.push(encodeLnkStr(next, true));
  if (p.flags & LNK_HAS_ICON) parts.push(encodeLnkStr(p.strings.iconLocation || '', true));
  parts.push(buf.subarray(p.offsets.extraDataStart));
  return Buffer.concat(parts);
}

function writeAtomicNoSymlinkSync(targetPath, data, mode = 0o644) {
  const resolved = resolve(targetPath), tmp = `${resolved}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  mkdirSync(dirname(resolved), { recursive: true });
  if (existsSync(resolved) && lstatSync(resolved).isSymbolicLink()) throw new Error('Refusing symlink write');
  writeFileSync(tmp, data, { mode }); renameSync(tmp, resolved);
}

function queryWinDesktopRegDirs(env) {
  if (process.platform !== 'win32') return [];
  if (cachedWinRegDesktopDirs && env === process.env) return cachedWinRegDesktopDirs;
  const out = [];
  try {
    const raw = execFileSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', 'Desktop'], { encoding: 'utf8', windowsHide: true, timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] });
    for (const line of String(raw || '').split(/\r?\n/)) {
      const m = /^\s*Desktop\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/i.exec(line), exp = m ? expandWinEnv(m[1].trim(), { ...env, USERPROFILE: env.USERPROFILE || homedir() }) : '';
      if (exp && !exp.includes('%')) out.push(resolve(exp));
    }
  } catch {}
  if (env === process.env) cachedWinRegDesktopDirs = out;
  return out;
}

function collectWinLnkCandidates(opts) {
  const env = opts.env || process.env, home = opts.homeDir ? resolve(opts.homeDir) : env.USERPROFILE || homedir(), appData = env.APPDATA || join(home, 'AppData', 'Roaming');
  const publicDir = env.PUBLIC || 'C:\\Users\\Public', oneDrive = env.OneDrive || env.ONEDRIVE, oneDriveConsumer = env.OneDriveConsumer || env.ONEDRIVECONSUMER;
  const dirs = Array.isArray(opts.searchDirs) ? opts.searchDirs.map((d) => resolve(d)) : [
    ...queryWinDesktopRegDirs(env), join(home, 'Desktop'), join(home, 'OneDrive', 'Desktop'), oneDrive ? join(oneDrive, 'Desktop') : '', oneDriveConsumer ? join(oneDriveConsumer, 'Desktop') : '',
    join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), join(appData, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar'),
    join(publicDir, 'Desktop'), join(env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs')
  ].filter(Boolean);
  const seen = new Set(), files = [];
  const addFile = (p) => {
    if (!p || !String(p).toLowerCase().endsWith('.lnk')) return;
    try { const r = resolve(p), k = r.toLowerCase(), st = !seen.has(k) ? lstatSync(r) : null; if (st && !st.isSymbolicLink() && st.isFile() && st.size <= LNK_MAX_BYTES) { seen.add(k); files.push(r); } } catch {}
  };
  for (const f of opts.extraFiles || []) addFile(f);
  const walk = (dir, depth) => {
    if (depth > 3 || files.length >= 1500) return;
    try {
      if (lstatSync(dir).isSymbolicLink()) return;
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        if (!ent.isSymbolicLink()) { const full = join(dir, ent.name); if (ent.isDirectory() && depth < 3) walk(full, depth + 1); else if (ent.isFile() && ent.name.toLowerCase().endsWith('.lnk')) addFile(full); }
      }
    } catch {}
  };
  for (const d of dirs) walk(d, 0);
  return files;
}

function mapDesktopOrcaExecLines(rawContent, fn) {
  const lines = String(rawContent || '').replace(/\r\n/g, '\n').split('\n');
  let inSection = false;
  const out = lines.map((line) => {
    const t = line.trim();
    if (!t || t.startsWith('#')) return line;
    if (t.startsWith('[') && t.endsWith(']')) { inSection = t === '[Desktop Entry]' || t.startsWith('[Desktop Action '); return line; }
    const m = inSection ? /^(\s*Exec\s*=\s*)(.*)$/.exec(line) : null;
    if (!m) return line;
    const tokens = tokenizeSwitchArgs(m[2]);
    let idx = tokens[0] && basename(tokens[0].value) === 'env' ? 1 : 0;
    if (idx === 1) while (idx < tokens.length && (tokens[idx].value === '--' || tokens[idx].value.startsWith('-') || /^[A-Za-z_]\w*=/.test(tokens[idx].value))) if (tokens[idx++].value === '--') break;
    if (idx >= tokens.length || !isOrcaExecutableTarget(tokens[idx].value)) return line;
    const nextExec = fn(m[2], tokens, idx);
    return nextExec === null ? line : m[1] + nextExec;
  });
  return { lines, out };
}

export function patchLinuxDesktopContent(rawContent, shadowOf = '') {
  let matched = false, changed = false, alreadySet = false;
  const { lines, out } = mapDesktopOrcaExecLines(rawContent, (execBody, tokens, targetIdx) => {
    matched = true;
    if (hasRemoteDebuggingPortSwitch(execBody)) { alreadySet = true; return null; }
    changed = true;
    const raws = tokens.map((x) => x.raw), fcIdx = tokens.findIndex((x, idx) => idx > targetIdx && LINUX_FIELD_CODE_RE.test(x.value));
    if (fcIdx >= 0) raws.splice(fcIdx, 0, CDP_OPT_IN_SWITCH); else raws.push(CDP_OPT_IN_SWITCH);
    return raws.join(' ');
  });
  if (matched && changed && shadowOf && !lines.some((l) => l.trim().startsWith(LINUX_SHADOW_MARKER))) out.unshift(`${LINUX_SHADOW_MARKER}${String(shadowOf).trim()}`);
  return { content: out.join('\n'), matched, changed, alreadySet: matched && !changed && alreadySet };
}

export function stripLinuxDesktopContent(rawContent) {
  let changed = false;
  const { out } = mapDesktopOrcaExecLines(rawContent, (_execBody, tokens, targetIdx) => {
    let hit = false;
    const kept = tokens.filter((tok, i) => !(i > targetIdx && tok.value.toLowerCase() === CDP_OPT_IN_SWITCH && (changed = hit = true))).map((t) => t.raw);
    return hit ? kept.join(' ') : null;
  });
  return { content: out.join('\n'), changed };
}

function collectLinuxDesktopFiles(opts, home, includeSys = true) {
  const userAppsDir = opts.userApplicationsDir ? resolve(opts.userApplicationsDir) : join(home, '.local', 'share', 'applications');
  const sysDirs = [...LINUX_SYSTEM_DIRS, ...(opts.systemDirs || []).map((d) => resolve(d))];
  const dirs = Array.isArray(opts.searchDirs) ? opts.searchDirs.map((d) => resolve(d)) : [userAppsDir, join(home, 'Desktop'), ...(includeSys ? sysDirs : [])];
  const files = [...(opts.extraFiles || []).map((f) => resolve(f))];
  for (const d of dirs) { try { if (existsSync(d) && !lstatSync(d).isSymbolicLink()) for (const n of readdirSync(d)) if (n.endsWith('.desktop')) files.push(join(d, n)); } catch {} }
  return { userAppsDir, sysDirs, files: [...new Set(files)] };
}
function resolveCtx(opts = {}) {
  const norm = typeof opts === 'string' ? { platform: opts } : opts || {};
  return { platform: norm.platform || process.platform, env: norm.env || process.env, home: norm.homeDir ? resolve(norm.homeDir) : homedir(), prismDir: norm.prismDir ? resolve(norm.prismDir) : getPrismSharedDir() };
}
function readPatchRecord(prismDir) {
  const recPath = join(prismDir, PATCHED_SHORTCUTS_FILE);
  try { const p = existsSync(recPath) ? JSON.parse(readFileSync(recPath, 'utf8')) : null; return { recPath, entries: Array.isArray(p?.entries) ? p.entries : [] }; } catch { return { recPath, entries: [] }; }
}

export function discoverOrcaBinary(opts = {}) {
  const { platform, env, home } = resolveCtx(opts), cands = [env.ORCA_BINARY_PATH?.trim(), env.ORCA_BIN?.trim()].filter(Boolean);
  if (platform === 'win32') {
    const l = env.LOCALAPPDATA || join(home, 'AppData', 'Local'), progFiles = env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files';
    cands.push(join(l, 'Programs', 'orca', 'Orca.exe'), join(l, 'Programs', 'Orca', 'Orca.exe'), join(l, 'orca', 'Orca.exe'), join(progFiles, 'Orca', 'Orca.exe'));
  } else if (platform === 'darwin') cands.push('/Applications/Orca.app/Contents/MacOS/Orca', join(home, 'Applications', 'Orca.app', 'Contents', 'MacOS', 'Orca'));
  else cands.push('/usr/bin/orca', '/opt/Orca/orca', '/usr/local/bin/orca', join(home, '.local', 'bin', 'orca'));
  for (const c of cands) { try { if (c && existsSync(c) && statSync(c).isFile()) return c; } catch {} }
  return null;
}

function isReadOnlyOrSysDesktop(f, sysDirs) {
  if (sysDirs.some((sd) => { const r = relative(resolve(sd), resolve(f)); return r === '' || (!r.startsWith('..') && resolve(sd, r) === resolve(f)); })) return true;
  try { accessSync(f, fsConstants.W_OK); return false; } catch { return true; }
}
export function ensureOrcaShortcutsCdpFlag(opts = {}) {
  const { platform, home, prismDir } = resolveCtx(opts);
  const entryMap = new Map(readPatchRecord(prismDir).entries.filter((e) => e?.path).map((e) => [e.path, e]));
  const patchedFiles = [];
  let scanned = 0, matched = 0, alreadySet = 0;
  if (platform === 'win32') {
    for (const p of collectWinLnkCandidates(opts)) {
      scanned += 1;
      try {
        const buf = readFileSync(p), parsed = parseWindowsLnkBuffer(buf, p);
        if (!isOrcaExecutableTarget(parsed.targetPath)) continue;
        matched += 1;
        if (hasRemoteDebuggingPortSwitch(parsed.arguments)) { alreadySet += 1; continue; }
        writeAtomicNoSymlinkSync(p, updateWindowsLnkArguments(buf, appendCdpFlagToArgs(parsed.arguments)));
        patchedFiles.push(p); entryMap.set(p, { path: p, kind: 'lnk' });
      } catch {}
    }
  } else if (platform === 'linux') {
    const { userAppsDir, sysDirs, files } = collectLinuxDesktopFiles(opts, home, true);
    for (const f of files) {
      try {
        const st = lstatSync(f);
        if (st.isSymbolicLink() || !st.isFile()) continue;
        scanned += 1;
        const isSys = isReadOnlyOrSysDesktop(f, sysDirs), res = patchLinuxDesktopContent(readFileSync(f, 'utf8'), isSys ? f : '');
        if (!res.matched) continue;
        matched += 1;
        if (res.alreadySet || !res.changed) { alreadySet += 1; continue; }
        const outPath = isSys ? join(userAppsDir, basename(f)) : f;
        writeAtomicNoSymlinkSync(outPath, res.content, 0o644);
        patchedFiles.push(outPath); entryMap.set(outPath, { path: outPath, kind: isSys ? 'desktop-shadow' : 'desktop', shadowOf: isSys ? f : undefined });
      } catch {}
    }
  } else if (platform === 'darwin') {
    scanned = 1; matched = 1;
    const wrapper = join(prismDir, MAC_WRAPPER_NAME), script = `#!/bin/sh\nexec open -a "Orca" --args ${CDP_OPT_IN_SWITCH} "$@"\n`;
    if (existsSync(wrapper) && readFileSync(wrapper, 'utf8').includes(CDP_OPT_IN_SWITCH)) alreadySet = 1;
    else { writeAtomicNoSymlinkSync(wrapper, script, 0o755); try { chmodSync(wrapper, 0o755); } catch {} patchedFiles.push(wrapper); entryMap.set(wrapper, { path: wrapper, kind: 'mac-wrapper' }); }
  }
  const recordPath = join(prismDir, PATCHED_SHORTCUTS_FILE);
  if (patchedFiles.length > 0 || entryMap.size > 0) writeAtomicNoSymlinkSync(recordPath, `${JSON.stringify({ updatedAt: Date.now(), entries: [...entryMap.values()] }, null, 2)}\n`, 0o600);
  return { ok: true, platform, scanned, matched, patched: patchedFiles.length, alreadySet, patchedFiles, recordPath };
}

export function restoreOrcaShortcutsCdpFlag(opts = {}) {
  const { platform, home, prismDir } = resolveCtx(opts), { recPath, entries } = readPatchRecord(prismDir);
  const recPaths = entries.map((e) => e?.path).filter(Boolean);
  let restored = 0, removedShadows = 0;
  if (platform === 'win32') {
    for (const p of new Set([...recPaths, ...collectWinLnkCandidates(opts)])) {
      try {
        if (!existsSync(p) || lstatSync(p).isSymbolicLink()) continue;
        const buf = readFileSync(p), parsed = parseWindowsLnkBuffer(buf, p), stripped = stripCdpFlagFromArgs(parsed.arguments);
        if (isOrcaExecutableTarget(parsed.targetPath) && stripped !== parsed.arguments) { writeAtomicNoSymlinkSync(p, updateWindowsLnkArguments(buf, stripped)); restored += 1; }
      } catch {}
    }
  } else if (platform === 'linux') {
    for (const p of new Set([...recPaths, ...collectLinuxDesktopFiles(opts, home, false).files])) {
      try {
        if (!existsSync(p) || lstatSync(p).isSymbolicLink()) continue;
        const raw = readFileSync(p, 'utf8');
        if (raw.split(/\r?\n/).some((l) => l.trim().startsWith(LINUX_SHADOW_MARKER))) { unlinkSync(p); restored += 1; removedShadows += 1; }
        else { const res = stripLinuxDesktopContent(raw); if (res.changed) { writeAtomicNoSymlinkSync(p, res.content, 0o644); restored += 1; } }
      } catch {}
    }
  } else if (platform === 'darwin') {
    const wrapper = join(prismDir, MAC_WRAPPER_NAME);
    if (existsSync(wrapper) && !lstatSync(wrapper).isSymbolicLink()) { try { unlinkSync(wrapper); restored += 1; } catch {} }
  }
  try { if (existsSync(recPath) && !lstatSync(recPath).isSymbolicLink()) unlinkSync(recPath); } catch {}
  return { ok: true, platform, restored, removedShadows };
}

export function getOrcaShortcutsPatchStatus(opts = {}) {
  const { platform, home, prismDir } = resolveCtx(opts), files = [];
  let matchedCount = 0;
  if (platform === 'win32') {
    for (const p of collectWinLnkCandidates(opts)) {
      try { const r = parseWindowsLnkBuffer(readFileSync(p), p); if (isOrcaExecutableTarget(r.targetPath)) { matchedCount += 1; if (hasRemoteDebuggingPortSwitch(r.arguments)) files.push(p); } } catch {}
    }
  } else if (platform === 'linux') {
    for (const f of collectLinuxDesktopFiles(opts, home, true).files) {
      try { const r = patchLinuxDesktopContent(readFileSync(f, 'utf8')); if (r.matched) { matchedCount += 1; if (r.alreadySet) files.push(f); } } catch {}
    }
  } else if (platform === 'darwin') {
    matchedCount = 1;
    const wrapper = join(prismDir, MAC_WRAPPER_NAME);
    if (existsSync(wrapper)) files.push(wrapper);
  }
  return { patched: files.length > 0, matchedCount, patchedCount: files.length, files };
}

export function sanitizeOrcaLaunchEnv(rawEnv = process.env, platform = process.platform) {
  const clean = {};
  for (const [k, v] of Object.entries(rawEnv || {})) {
    if (v === undefined) continue;
    const up = k.toUpperCase();
    if (up === 'ELECTRON_RUN_AS_NODE' || up === 'ORCA_PLUGIN_WORKER_PARENT_WATCHDOG' || up.startsWith('ORCA_PLUGIN_') || up.startsWith('BUN_')) continue;
    clean[k] = v;
  }
  if (platform === 'win32') {
    const hasKey = (name) => Object.keys(clean).some((k) => k.toUpperCase() === name.toUpperCase());
    const getKey = (name) => { const hit = Object.keys(clean).find((k) => k.toUpperCase() === name.toUpperCase()); return hit ? clean[hit] : ''; };
    if (!hasKey('SYSTEMDRIVE')) clean.SYSTEMDRIVE = 'C:';
    if (!hasKey('PUBLIC')) clean.PUBLIC = 'C:\\Users\\Public';
    if (!hasKey('ProgramFiles')) clean.ProgramFiles = 'C:\\Program Files';
    const userProfile = String(getKey('USERPROFILE') || '');
    const m = /^([A-Za-z]:)([\\/][\s\S]*)$/.exec(userProfile);
    if (m) {
      if (!hasKey('HOMEDRIVE')) clean.HOMEDRIVE = m[1];
      if (!hasKey('HOMEPATH')) clean.HOMEPATH = m[2].replace(/\//g, '\\');
    }
  }
  return clean;
}

function listOrcaProcessPidsSync(opts = {}) {
  if (typeof opts.listPidsSync === 'function') return opts.listPidsSync(opts);
  const platform = opts.platform || process.platform, execFn = typeof opts.execFileSync === 'function' ? opts.execFileSync : execFileSync, pids = [];
  try {
    if (platform === 'win32') {
      const out = execFn('tasklist.exe', ['/FI', 'IMAGENAME eq Orca.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true, timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
      for (const line of String(out || '').split(/\r?\n/)) {
        const m = /^"([^"]+)","(\d+)"/.exec(line.trim()), pid = m && m[1].toLowerCase() === 'orca.exe' ? Number(m[2]) : 0;
        if (pid > 0 && pid !== process.pid) pids.push(pid);
      }
    } else for (const name of ['Orca', 'orca']) {
      try {
        for (const tok of String(execFn('pgrep', ['-x', name], { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }) || '').split(/\s+/)) {
          const pid = Number(tok); if (pid > 0 && pid !== process.pid && !pids.includes(pid)) pids.push(pid);
        }
      } catch {}
    }
  } catch {}
  return pids;
}

export function isOrcaProcessRunningSync(opts = {}) { return listOrcaProcessPidsSync(opts).length > 0; }

function sendCdpBrowserCloseOnce(wsUrl, timeoutMs = 2000) {
  return new Promise((resolveDone) => {
    let u, settled = false;
    try { u = new URL(wsUrl); } catch { resolveDone(false); return; }
    if (u.protocol !== 'ws:' || !['127.0.0.1', 'localhost', '::1', '[::1]'].includes(u.hostname.toLowerCase())) { resolveDone(false); return; }
    const wsKey = randomBytes(16).toString('base64'), accept = createHash('sha1').update(`${wsKey}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    const finish = (ok, sock) => { if (!settled) { settled = true; try { sock?.destroy(); } catch {} resolveDone(ok); } };
    const req = httpRequest({ host: u.hostname.replace(/^\[|\]$/g, ''), port: Number(u.port), path: `${u.pathname}${u.search}`, timeout: timeoutMs, headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': wsKey } });
    req.on('upgrade', (res, socket) => {
      if (res.headers['sec-websocket-accept'] !== accept) { finish(false, socket); return; }
      const body = Buffer.from(JSON.stringify({ id: 1, method: 'Browser.close' }), 'utf8'), mask = randomBytes(4), frame = Buffer.allocUnsafe(6 + body.length);
      frame[0] = 0x81; frame[1] = 0x80 | body.length; mask.copy(frame, 2);
      for (let i = 0; i < body.length; i += 1) frame[6 + i] = body[i] ^ mask[i & 3];
      socket.write(frame, () => setTimeout(() => finish(true, socket), 150));
    });
    req.on('error', () => finish(false)); req.on('timeout', () => { req.destroy(); finish(false); }); req.end();
  });
}

export async function runOrcaRelaunchWorker(payload = {}, opts = {}) {
  const platform = opts.platform || process.platform;
  const wsUrl = payload.browserWsUrl || payload.cdpEndpoint?.browserWsUrl || null;
  if (!wsUrl) return { ok: false, relaunched: false, manualRestartRequired: true, reason: 'cdp-unavailable-refusing-hard-kill' };
  const closeFn = typeof opts.sendCdpBrowserCloseOnce === 'function' ? opts.sendCdpBrowserCloseOnce : sendCdpBrowserCloseOnce;
  const closedOk = await closeFn(wsUrl, 2200);
  if (!closedOk) return { ok: false, relaunched: false, manualRestartRequired: true, reason: 'cdp-browser-close-failed' };

  const pollTimeoutMs = Math.max(200, Number(opts.exitTimeoutMs) || 8000);
  const pollIntervalMs = Math.max(10, Number(opts.pollIntervalMs) || 200);
  const killFn = typeof opts.killFn === 'function' ? opts.killFn : process.kill.bind(process);
  let exited = false;
  for (let start = Date.now(), signaled = false; Date.now() - start < pollTimeoutMs;) {
    const pids = listOrcaProcessPidsSync(opts);
    if (pids.length === 0) { exited = true; break; }
    if (platform !== 'win32' && opts.allowPosixSigterm === true && !signaled && Date.now() - start >= 2200) {
      signaled = true;
      for (const pid of pids) { try { killFn(pid, 'SIGTERM'); } catch {} }
    }
    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }
  if (!exited && listOrcaProcessPidsSync(opts).length > 0) {
    return { ok: false, relaunched: false, manualRestartRequired: true, reason: 'host-still-running' };
  }

  const cleanEnv = sanitizeOrcaLaunchEnv(opts.env || process.env, platform);
  const spawnFn = typeof opts.spawnFn === 'function' ? opts.spawnFn : spawn;
  if (platform === 'darwin') {
    spawnFn('open', ['-a', 'Orca', '--args', CDP_OPT_IN_SWITCH], { detached: true, stdio: 'ignore', env: cleanEnv })?.unref?.();
    return { ok: true, relaunched: true, platform };
  }
  if (platform === 'win32') {
    const patchedLnk = payload.shortcutPath || getOrcaShortcutsPatchStatus(opts).files[0] || null;
    if (patchedLnk && opts.preferExplorerLnk !== false && (Boolean(payload.shortcutPath) || existsSync(patchedLnk))) {
      const child = spawnFn('explorer.exe', [patchedLnk], { detached: true, stdio: 'ignore', windowsHide: false, env: cleanEnv });
      child?.unref?.();
      return { ok: true, relaunched: true, via: 'explorer-lnk', shortcutPath: patchedLnk, pid: child?.pid ?? null };
    }
  }
  const bin = payload.binaryPath || discoverOrcaBinary(opts);
  if (!bin) return { ok: false, relaunched: false, manualRestartRequired: true, reason: 'orca-binary-not-found' };
  const child = spawnFn(bin, [CDP_OPT_IN_SWITCH], { cwd: dirname(bin), detached: true, stdio: 'ignore', windowsHide: false, env: cleanEnv });
  child?.unref?.();
  return { ok: true, relaunched: true, binaryPath: bin, pid: child?.pid ?? null };
}

export function scheduleDetachedOrcaRelaunch({
  cdpEndpoint = null, binaryPath = null, shortcutPath = null, execPath = process.execPath,
  env = process.env, spawnFn = spawn, workerScript = null
} = {}) {
  const wsUrl = typeof cdpEndpoint === 'string' ? cdpEndpoint.trim() || null : cdpEndpoint?.browserWsUrl || null;
  if (!wsUrl) return { ok: false, relaunched: false, manualRestartRequired: true, reason: 'cdp-unavailable-manual-restart-required' };
  const execBase = String(execPath || '').replace(/\\/g, '/').split('/').pop() || '';
  const isInPluginWorker = env?.ORCA_PLUGIN_WORKER_PARENT_WATCHDOG === '1' || !/^node(?:\.exe)?$/i.test(execBase);
  if (isInPluginWorker) return { ok: false, relaunched: false, manualRestartRequired: true, reason: 'worker-runtime-requires-manual-restart' };

  let cliScript = workerScript ? resolve(workerScript) : null;
  if (!cliScript) {
    try { cliScript = resolve(dirname(fileURLToPath(import.meta.url)), 'index.mjs'); } catch { cliScript = null; }
  }
  const normCli = String(cliScript || '').replace(/\\/g, '/').toLowerCase();
  if (!cliScript || normCli.endsWith('/dist/main.mjs') || !existsSync(cliScript)) {
    return { ok: false, relaunched: false, manualRestartRequired: true, reason: 'standalone-cli-script-not-found' };
  }
  const resolvedBin = binaryPath || discoverOrcaBinary({ env });
  const resolvedLnk = shortcutPath || getOrcaShortcutsPatchStatus({ env }).files[0] || null;
  const payload = JSON.stringify({ binaryPath: resolvedBin, browserWsUrl: wsUrl, shortcutPath: resolvedLnk });
  const cleanEnv = sanitizeOrcaLaunchEnv(env);
  const child = spawnFn(execPath, [cliScript, '--relaunch-worker', payload], { detached: true, stdio: 'ignore', windowsHide: true, env: cleanEnv });
  child?.unref?.();
  return { ok: true, relaunched: true, manualRestartRequired: false, pid: child?.pid ?? null, binaryPath: resolvedBin };
}
