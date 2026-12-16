// Zero-Port Orca CDP Transport (Pure Node RFC-6455 WebSocket), DevToolsActivePort Discovery & Binding Bridge.
// Pure Node 22+ built-ins (node:http + node:crypto + node:fs), zero external dependencies, zero HTTP bridge polling.
// Strictly enforces CDP allowlist: Page.* / Runtime.* / Target.* / Browser.close.

import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, unwatchFile, watchFile } from 'node:fs';
import { get as httpGet, request as httpRequest } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve as resolvePath } from 'node:path';
import {
  DEFAULT_PRISM_CONFIG, ORCA_PRISM_ACTION_BINDING, ORCA_PRISM_BINDINGS, ORCA_PRISM_SETTING_BINDING,
  ORCA_PRISM_THOUGHT_BINDING, createEmptyRuntimeSnapshot, getPrismSharedConfigPath, getPrismSharedStatePath,
  resolveAccentTokens, sanitizePrismConfig
} from '../../prism-shared/index.mjs';
import { isOrcaProcessRunningSync } from './orca-shortcuts.mjs';

const CDP_ALLOWED_DOMAINS = new Set(['Page', 'Runtime', 'Target']);
const CDP_ALLOWED_EXACT = new Set(['Browser.close']);
const CDP_LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const WS_MAX_FRAME_BYTES = 32 * 1024 * 1024;
const BINDING_MAX_PAYLOAD_BYTES = 64 * 1024;
const FORBIDDEN_TARGET_SCHEMES = [
  'devtools:', 'chrome:', 'chrome-extension:', 'edge:', 'about:', 'data:',
  'blob:', 'plugin:', 'orca-plugin:', 'orca-plugin-panel:', 'orca-preview:', 'orca-media:'
];
const EXCLUDED_PATH_RE = /(?:^|\/)(?:popout\.html|space\.html|launchpad\.html|plugin-host|plugin-guest|plugins\/view|sandbox|viewer|stream)(?:[/?#]|$)/i;

export function redactHomePath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  const home = homedir();
  if (!home) return rawPath;
  const normHome = resolvePath(home);
  const normRaw = resolvePath(rawPath);
  return normRaw.toLowerCase().startsWith(normHome.toLowerCase()) ? `<USER_HOME>${normRaw.slice(normHome.length)}` : rawPath;
}

export function isAllowedCdpMethod(method) {
  if (typeof method !== 'string' || !method.includes('.')) return false;
  if (CDP_ALLOWED_EXACT.has(method)) return true;
  return CDP_ALLOWED_DOMAINS.has(method.slice(0, method.indexOf('.')));
}

function parseLoopbackWsUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    if (parsed.protocol !== 'ws:' || !CDP_LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    const port = Number(parsed.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { host: parsed.hostname.replace(/^\[|\]$/g, ''), port, path: `${parsed.pathname || '/'}${parsed.search || ''}` };
  } catch { return null; }
}

function isLoopbackUrl(rawUrl) {
  try { return CDP_LOOPBACK_HOSTS.has(new URL(String(rawUrl || '')).hostname.toLowerCase()); } catch { return false; }
}

function encodeMaskedWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  const mask = randomBytes(4);
  const headerLen = len >= 65536 ? 10 : len >= 126 ? 4 : 2;
  const frame = Buffer.allocUnsafe(headerLen + 4 + len);
  frame[0] = 0x80 | (opcode & 0x0f);
  if (len < 126) frame[1] = 0x80 | len;
  else if (len < 65536) { frame[1] = 0x80 | 126; frame.writeUInt16BE(len, 2); }
  else { frame[1] = 0x80 | 127; frame.writeBigUInt64BE(BigInt(len), 2); }
  mask.copy(frame, headerLen);
  const dataOffset = headerLen + 4;
  for (let i = 0; i < len; i += 1) frame[dataOffset + i] = payloadBuf[i] ^ mask[i & 3];
  return frame;
}

function fetchCdpHttpJson(port, endpointPath, timeoutMs = 1500) {
  return new Promise((resolveDone) => {
    const numericPort = Number(port);
    if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) { resolveDone(null); return; }
    let settled = false;
    const finish = (val) => { if (!settled) { settled = true; resolveDone(val); } };
    const req = httpGet(
      { host: '127.0.0.1', port: numericPort, path: endpointPath, timeout: timeoutMs, headers: { Accept: 'application/json', Connection: 'close' } },
      (res) => {
        if (res.statusCode !== 200) { res.resume(); finish(null); return; }
        const chunks = [];
        let total = 0;
        res.on('data', (c) => { total += c.length; if (total <= 4 * 1024 * 1024) chunks.push(c); });
        res.on('end', () => { try { finish(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { finish(null); } });
        res.on('error', () => finish(null));
      }
    );
    req.on('timeout', () => { req.destroy(); finish(null); });
    req.on('error', () => finish(null));
  });
}

export class OrcaCdpSession {
  constructor(socket, initialHead = null) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
    this.onClose = null;
    this._rxBuf = Buffer.alloc(0);
    this._fragments = [];
    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onSocketData(chunk));
    socket.on('close', () => this._handleClose('CDP socket closed'));
    socket.on('end', () => this._handleClose('CDP socket ended'));
    socket.on('error', () => this._handleClose('CDP socket error'));
    if (initialHead && initialHead.length > 0) this._onSocketData(initialHead);
  }

  static connect(wsUrl, timeoutMs = 3500) {
    const endpoint = parseLoopbackWsUrl(wsUrl);
    if (!endpoint) return Promise.reject(new Error('Refusing non-loopback CDP WebSocket endpoint'));
    return new Promise((resolveSession, rejectSession) => {
      const wsKey = randomBytes(16).toString('base64');
      const expectedAccept = createHash('sha1').update(`${wsKey}${WS_GUID}`).digest('base64');
      let settled = false;
      const fail = (err, sock) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { sock?.destroy(); } catch {}
        rejectSession(err instanceof Error ? err : new Error(String(err)));
      };
      const req = httpRequest({
        host: endpoint.host, port: endpoint.port, path: endpoint.path,
        headers: { Host: `127.0.0.1:${endpoint.port}`, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': wsKey }
      });
      const timer = setTimeout(() => { req.destroy(); fail(new Error('CDP WebSocket connect timeout')); }, timeoutMs);
      timer.unref?.();
      req.on('upgrade', (res, socket, head) => {
        if (settled) { socket.destroy(); return; }
        if (res.statusCode !== 101 || res.headers['sec-websocket-accept'] !== expectedAccept) {
          fail(new Error('Invalid CDP WebSocket upgrade handshake'), socket);
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolveSession(new OrcaCdpSession(socket, head));
      });
      req.on('response', (res) => { res.resume(); fail(new Error(`CDP WebSocket upgrade rejected with HTTP ${res.statusCode}`)); });
      req.on('error', (err) => fail(new Error(`CDP WebSocket connect failed: ${err?.message || err}`)));
      req.end();
    });
  }

  _onSocketData(chunk) {
    if (this.closed || !chunk || chunk.length === 0) return;
    this._rxBuf = this._rxBuf.length === 0 ? chunk : Buffer.concat([this._rxBuf, chunk]);
    while (this._rxBuf.length >= 2) {
      const b0 = this._rxBuf[0];
      const b1 = this._rxBuf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;
      if (payloadLen === 126) {
        if (this._rxBuf.length < 4) return;
        payloadLen = this._rxBuf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._rxBuf.length < 10) return;
        const bigLen = this._rxBuf.readBigUInt64BE(2);
        if (bigLen > BigInt(WS_MAX_FRAME_BYTES)) { this._handleClose('CDP frame too large'); this.socket.destroy(); return; }
        payloadLen = Number(bigLen);
        offset = 10;
      }
      if (payloadLen > WS_MAX_FRAME_BYTES) { this._handleClose('CDP frame too large'); this.socket.destroy(); return; }
      const maskBytes = masked ? 4 : 0;
      const totalFrameLen = offset + maskBytes + payloadLen;
      if (this._rxBuf.length < totalFrameLen) return;
      let payload = this._rxBuf.subarray(offset + maskBytes, totalFrameLen);
      if (masked) {
        const maskKey = this._rxBuf.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i += 1) unmasked[i] = payload[i] ^ maskKey[i & 3];
        payload = unmasked;
      } else {
        payload = Buffer.from(payload);
      }
      this._rxBuf = totalFrameLen === this._rxBuf.length ? Buffer.alloc(0) : Buffer.from(this._rxBuf.subarray(totalFrameLen));
      if (opcode === 0x08) {
        this._writeRawFrame(0x08, Buffer.alloc(0));
        this._handleClose('CDP socket closed');
        this.socket.destroy();
        return;
      }
      if (opcode === 0x09) { this._writeRawFrame(0x0a, payload.subarray(0, Math.min(payload.length, 125))); continue; }
      if (opcode === 0x0a) continue;
      if (opcode === 0x01 || opcode === 0x02 || opcode === 0x00) {
        this._fragments.push(payload);
        if (fin) {
          const fullBuf = this._fragments.length === 1 ? this._fragments[0] : Buffer.concat(this._fragments);
          this._fragments = [];
          this._dispatchJsonMessage(fullBuf.toString('utf8'));
        }
      }
    }
  }

  _writeRawFrame(opcode, payloadBuf) {
    if (!this.closed && !this.socket.destroyed) {
      try { this.socket.write(encodeMaskedWsFrame(opcode, payloadBuf)); } catch {}
    }
  }

  _dispatchJsonMessage(rawText) {
    let msg;
    try { msg = JSON.parse(rawText); } catch { return; }
    if (msg.method) {
      const handlers = this.listeners.get(msg.method);
      if (handlers) for (const cb of [...handlers]) { try { cb(msg.params); } catch {} }
      return;
    }
    const entry = msg.id ? this.pending.get(msg.id) : null;
    if (!entry) return;
    this.pending.delete(msg.id);
    clearTimeout(entry.timer);
    if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
    else entry.resolve(msg.result);
  }

  _handleClose(reason) {
    if (this.closed) return;
    this.closed = true;
    this._rxBuf = Buffer.alloc(0);
    this._fragments = [];
    for (const entry of this.pending.values()) { clearTimeout(entry.timer); entry.reject(new Error(reason)); }
    this.pending.clear();
    if (typeof this.onClose === 'function') { try { this.onClose(reason); } catch {} }
  }

  on(method, callback) {
    if (!isAllowedCdpMethod(method)) throw new Error(`CDP event "${method}" is outside the strict allowlist`);
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(callback);
    return () => this.listeners.get(method)?.delete(callback);
  }

  send(method, params = {}, timeoutMs = 5000) {
    if (!isAllowedCdpMethod(method)) return Promise.reject(new Error(`CDP method "${method}" is outside the strict allowlist`));
    if (this.closed || this.socket.destroyed) return Promise.reject(new Error('CDP session is closed'));
    const id = this.nextId++;
    return new Promise((resolveCall, rejectCall) => {
      const timer = setTimeout(() => { this.pending.delete(id); rejectCall(new Error(`CDP ${method} timed out after ${timeoutMs}ms`)); }, timeoutMs);
      timer.unref?.();
      this.pending.set(id, { resolve: resolveCall, reject: rejectCall, timer });
      try {
        this.socket.write(encodeMaskedWsFrame(0x01, Buffer.from(JSON.stringify({ id, method, params }), 'utf8')));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        rejectCall(err);
      }
    });
  }

  async evaluate(expression, { awaitPromise = false, returnByValue = true, timeoutMs = 5000 } = {}) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue, awaitPromise }, timeoutMs);
    if (res?.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Runtime.evaluate exception');
    }
    return res?.result?.value;
  }

  close() {
    if (this.closed) return;
    this._writeRawFrame(0x08, Buffer.alloc(0));
    this._handleClose('CDP session closed');
    try { this.socket.end(); this.socket.destroy(); } catch {}
  }
}

export function getDevToolsActivePortCandidates(opts = {}) {
  if (typeof opts.devToolsActivePortFile === 'string' && opts.devToolsActivePortFile.trim()) {
    return [resolvePath(opts.devToolsActivePortFile.trim())];
  }
  const platform = opts.platform || process.platform;
  const env = opts.env || process.env;
  const home = opts.homeDir ? resolvePath(opts.homeDir) : homedir();
  const out = [];
  if (typeof env.ORCA_USER_DATA_PATH === 'string' && env.ORCA_USER_DATA_PATH.trim()) out.push(join(env.ORCA_USER_DATA_PATH.trim(), 'DevToolsActivePort'));
  if (typeof env.ORCA_USER_DATA_DIR === 'string' && env.ORCA_USER_DATA_DIR.trim()) out.push(join(env.ORCA_USER_DATA_DIR.trim(), 'DevToolsActivePort'));
  if (typeof env.ORCA_DEVTOOLS_PORT_FILE === 'string' && env.ORCA_DEVTOOLS_PORT_FILE.trim()) out.push(env.ORCA_DEVTOOLS_PORT_FILE.trim());
  if (platform === 'win32') {
    const appData = env.APPDATA || join(home, 'AppData', 'Roaming');
    const localAppData = env.LOCALAPPDATA || join(home, 'AppData', 'Local');
    out.push(join(appData, 'orca', 'DevToolsActivePort'), join(appData, 'Orca', 'DevToolsActivePort'), join(localAppData, 'orca', 'DevToolsActivePort'));
  } else if (platform === 'darwin') {
    out.push(join(home, 'Library', 'Application Support', 'orca', 'DevToolsActivePort'), join(home, 'Library', 'Application Support', 'Orca', 'DevToolsActivePort'));
  } else {
    const xdg = env.XDG_CONFIG_HOME || join(home, '.config');
    out.push(join(xdg, 'orca', 'DevToolsActivePort'), join(xdg, 'Orca', 'DevToolsActivePort'));
  }
  return [...new Set(out.filter(Boolean))];
}

export function parseDevToolsActivePortContent(raw) {
  if (typeof raw !== 'string') return null;
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const port = Number.parseInt(lines[0], 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { port, wsPath: lines[1] && lines[1].startsWith('/') ? lines[1] : null };
}

export function isOrcaWorkbenchTarget(target) {
  if (!target || target.type !== 'page' || typeof target.webSocketDebuggerUrl !== 'string' || !isLoopbackUrl(target.webSocketDebuggerUrl)) return false;
  const url = String(target.url || '').trim();
  const title = String(target.title || '').trim();
  if (!url) return false;
  const lowUrl = url.toLowerCase();
  if (FORBIDDEN_TARGET_SCHEMES.some((s) => lowUrl.startsWith(s)) || /devtools/i.test(title) || EXCLUDED_PATH_RE.test(lowUrl)) return false;
  if (lowUrl.startsWith('file://')) {
    return /\/renderer\/index\.html(?:[?#]|$)/i.test(lowUrl) || (/orca/i.test(lowUrl) && /index\.html(?:[?#]|$)/i.test(lowUrl)) || (/\borca\b/i.test(title) && /index\.html(?:[?#]|$)/i.test(lowUrl));
  }
  if (lowUrl.startsWith('app://')) return /index\.html(?:[?#]|$)/i.test(lowUrl) || /\borca\b/i.test(title);
  let parsed;
  try { parsed = new URL(url); } catch { return false; }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !CDP_LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) return false;
  const pathname = (parsed.pathname || '/').toLowerCase();
  return !EXCLUDED_PATH_RE.test(pathname) && (pathname === '/' || pathname === '/index.html') && (/\borca\b/i.test(title) || title === '');
}

export const isEligibleOrcaTarget = isOrcaWorkbenchTarget;

export async function listOrcaWorkbenchTargets(port, timeoutMs = 1500) {
  const list = await fetchCdpHttpJson(port, '/json/list', timeoutMs);
  return Array.isArray(list) ? list.filter(isOrcaWorkbenchTarget) : [];
}

function isOrcaBrowserSignature(versionInfo, rawTargets) {
  const eligible = Array.isArray(rawTargets) ? rawTargets.filter(isOrcaWorkbenchTarget) : [];
  if (eligible.length > 0) return { ok: true, eligible };
  const sig = `${String(versionInfo?.Browser || '')} ${String(versionInfo?.['User-Agent'] || '')}`;
  if (/\b(?:Orca|Electron)\b/i.test(sig)) {
    const foreign = Array.isArray(rawTargets) && rawTargets.some((t) => t?.type === 'page' && /^(?:https:\/\/www\.|chrome:\/\/newtab)/i.test(String(t?.url || '')));
    if (!foreign) return { ok: true, eligible: [] };
  }
  return { ok: false, eligible: [] };
}

export async function discoverOrcaCdpEndpoint(opts = {}) {
  const timeoutMs = Math.max(250, Number(opts.timeoutMs) || 1500);
  if (typeof opts.wsUrl === 'string' && opts.wsUrl.trim()) {
    const wsParsed = parseLoopbackWsUrl(opts.wsUrl.trim());
    if (!wsParsed) throw new Error('Refusing non-loopback CDP WebSocket override');
    const rawTargets = await fetchCdpHttpJson(wsParsed.port, '/json/list', timeoutMs);
    const targets = Array.isArray(rawTargets)
      ? rawTargets.filter(isOrcaWorkbenchTarget)
      : [{ id: 'ws-override-target', type: 'page', title: 'Orca', url: 'file:///orca/out/renderer/index.html', webSocketDebuggerUrl: opts.wsUrl.trim() }];
    return { found: true, port: wsParsed.port, browserWsUrl: opts.wsUrl.trim(), source: 'wsUrl-override', targets, diagCode: 'ok' };
  }

  let foundStaleFile = null;
  for (const file of getDevToolsActivePortCandidates(opts)) {
    let raw;
    try { if (!existsSync(file)) continue; raw = readFileSync(file, 'utf8'); } catch { continue; }
    const parsed = parseDevToolsActivePortContent(raw);
    if (!parsed) { foundStaleFile = foundStaleFile || file; continue; }
    const [rawTargets, versionInfo] = await Promise.all([
      fetchCdpHttpJson(parsed.port, '/json/list', timeoutMs),
      fetchCdpHttpJson(parsed.port, '/json/version', timeoutMs)
    ]);
    if (!Array.isArray(rawTargets) && !versionInfo) { foundStaleFile = foundStaleFile || file; continue; }
    const check = isOrcaBrowserSignature(versionInfo, rawTargets);
    if (!check.ok) continue;
    const browserWsUrl = typeof versionInfo?.webSocketDebuggerUrl === 'string' && isLoopbackUrl(versionInfo.webSocketDebuggerUrl)
      ? versionInfo.webSocketDebuggerUrl
      : parsed.wsPath ? `ws://127.0.0.1:${parsed.port}${parsed.wsPath}` : null;
    return { found: true, port: parsed.port, browserWsUrl, source: redactHomePath(file), targets: check.eligible, diagCode: 'ok' };
  }

  const isRunning = typeof opts.isOrcaRunning === 'function' ? Boolean(opts.isOrcaRunning()) : typeof opts.isOrcaRunning === 'boolean' ? opts.isOrcaRunning : isOrcaProcessRunningSync(opts);
  return { found: false, port: null, browserWsUrl: null, targets: [], diagCode: isRunning ? 'host-missing-cdp-flag' : 'host-not-running', stalePortFile: Boolean(foundStaleFile) };
}

export async function attachPrismToTarget(target, bundleExpression, handlers = {}, options = {}) {
  const session = await OrcaCdpSession.connect(target.webSocketDebuggerUrl, options.timeoutMs || 3500);
  try {
    await session.send('Page.enable');
    await session.send('Runtime.enable');
    for (const name of ORCA_PRISM_BINDINGS) await session.send('Runtime.addBinding', { name });

    session.on('Runtime.bindingCalled', async (ev) => {
      if (!ev || typeof ev.payload !== 'string' || Buffer.byteLength(ev.payload, 'utf8') > BINDING_MAX_PAYLOAD_BYTES) return;
      let parsed;
      try { parsed = JSON.parse(ev.payload); } catch { return; }
      if (!parsed || typeof parsed !== 'object') return;
      if (ev.name === ORCA_PRISM_SETTING_BINDING) {
        try { await handlers.onSettingPatch?.(parsed); } catch {}
        return;
      }
      if (ev.name === ORCA_PRISM_THOUGHT_BINDING) {
        let res;
        try { res = (await handlers.onThoughtTranslate?.(parsed)) || { ok: false, error: 'Thought handler unavailable' }; }
        catch (err) { res = { ok: false, error: String(err?.message || err) }; }
        if (session.closed) return;
        const reply = { reqId: parsed.reqId, ...(res && typeof res === 'object' ? res : { ok: true, translated: String(res ?? '') }) };
        await session.send('Runtime.evaluate', {
          expression: `if(typeof window.__orcaPrismThoughtResolve==='function')window.__orcaPrismThoughtResolve(${JSON.stringify(reply)});`,
          returnByValue: false
        }).catch(() => {});
        return;
      }
      if (ev.name === ORCA_PRISM_ACTION_BINDING) {
        let res;
        try { res = (await handlers.onAction?.(parsed)) || { ok: false, error: 'Action handler unavailable' }; }
        catch (err) { res = { ok: false, error: String(err?.message || err) }; }
        if (session.closed) return;
        const reply = { reqId: parsed.reqId, ...(res && typeof res === 'object' ? res : { ok: true, result: res }) };
        await session.send('Runtime.evaluate', {
          expression: `if(typeof window.__orcaPrismActionResolve==='function')window.__orcaPrismActionResolve(${JSON.stringify(reply)});`,
          returnByValue: false
        }).catch(() => {});
      }
    });

    session.on('Page.frameNavigated', (ev) => {
      if (!ev?.frame?.parentId && typeof handlers.onTopFrameNavigated === 'function') {
        try { handlers.onTopFrameNavigated(session); } catch {}
      }
    });

    const scriptRes = await session.send('Page.addScriptToEvaluateOnNewDocument', { source: bundleExpression });
    const scriptId = scriptRes?.identifier || null;
    const evalRes = await session.send('Runtime.evaluate', { expression: bundleExpression, returnByValue: true, awaitPromise: false });
    session.scriptId = scriptId;
    session.targetId = target.id;
    return { session, scriptId, targetId: target.id, title: target.title || '', result: evalRes?.result?.value };
  } catch (err) {
    session.close();
    throw err;
  }
}

export async function pushStateToSession(session, normalizedState) {
  if (!session || session.closed) return false;
  const expr = `typeof window.__orcaPrismUpdate==='function'?(window.__orcaPrismUpdate(${JSON.stringify(normalizedState)}),true):false`;
  return Boolean(await session.evaluate(expr));
}

export async function openDockInSession(session) {
  if (!session || session.closed) return false;
  await session.send('Runtime.evaluate', {
    expression: `if(typeof window.__orcaPrismOpenDockTab==='function')window.__orcaPrismOpenDockTab();`,
    returnByValue: false
  });
  return true;
}

export async function teardownSession(session, scriptId = session?.scriptId) {
  if (!session || session.closed) return { ok: true, alreadyClosed: true };
  try {
    if (scriptId) await session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId }, 1500).catch(() => {});
    const result = await session.evaluate(
      'typeof window.__orcaPrismTeardown==="function"?window.__orcaPrismTeardown():{ok:true,alreadyClean:true}',
      { timeoutMs: 2000 }
    ).catch(() => ({ ok: true }));
    return { ok: true, result };
  } finally {
    session.close();
  }
}

function readJsonFileSafe(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch { return null; }
}

export function normalizeCompanionState(rawSnapshot) {
  const rawConfig = rawSnapshot?.config && typeof rawSnapshot.config === 'object'
    ? rawSnapshot.config
    : rawSnapshot && typeof rawSnapshot === 'object' && !('agents' in rawSnapshot)
      ? rawSnapshot
      : DEFAULT_PRISM_CONFIG;
  const config = sanitizePrismConfig(rawConfig);
  const base = createEmptyRuntimeSnapshot(config);
  const activeAgent = typeof rawSnapshot?.activeAgent === 'string' && rawSnapshot.activeAgent.trim() ? rawSnapshot.activeAgent.trim() : null;
  const accentDark = resolveAccentTokens({ accentTone: config.accentTone, palette: config.palette, mode: 'dark', activeAgent });
  const accentLight = resolveAccentTokens({ accentTone: config.accentTone, palette: config.palette, mode: 'light', activeAgent });
  const summaryRaw = rawSnapshot?.sessionsSummary || {};
  return {
    ...base,
    updatedAt: Number.isFinite(Number(rawSnapshot?.updatedAt)) ? Number(rawSnapshot.updatedAt) : Date.now(),
    config,
    companionConnected: rawSnapshot?.companionConnected !== undefined ? Boolean(rawSnapshot.companionConnected) : true,
    opticsActive: rawSnapshot?.opticsActive !== undefined ? Boolean(rawSnapshot.opticsActive) : config.companionEnabled !== false,
    cdpAttachedTargets: Number(rawSnapshot?.cdpAttachedTargets) || 0,
    shortcutPatched: Boolean(rawSnapshot?.shortcutPatched),
    opticsDiagCode: typeof rawSnapshot?.opticsDiagCode === 'string' ? rawSnapshot.opticsDiagCode : 'ok',
    activeWorkspace: rawSnapshot?.activeWorkspace || null,
    activeAgent,
    resolvedAccent: (config.themeMode === 'light' ? accentLight : accentDark).presetId,
    accentTokens: { dark: accentDark, light: accentLight },
    agents: Array.isArray(rawSnapshot?.agents) ? rawSnapshot.agents.slice(0, 32) : [],
    sessionsSummary: {
      totalTokens: Number(summaryRaw.totalTokens) || 0,
      activeSessionTokens: Number(summaryRaw.activeSessionTokens) || 0,
      activeCount: Number(summaryRaw.activeCount) || 0,
      blockedCount: Number(summaryRaw.blockedCount) || 0,
      sessionCount: Number(summaryRaw.sessionCount) || 0
    },
    tuiThoughts: Array.isArray(rawSnapshot?.tuiThoughts) ? rawSnapshot.tuiThoughts.slice(0, 24) : [],
    bond: rawSnapshot?.bond && typeof rawSnapshot.bond === 'object' ? rawSnapshot.bond : null,
    bondResetAt: Number(rawSnapshot?.bondResetAt) || 0
  };
}

export function readSharedPrismState({ configPath = getPrismSharedConfigPath(), statePath = getPrismSharedStatePath() } = {}) {
  const fileConfig = readJsonFileSafe(configPath);
  const fileState = readJsonFileSafe(statePath);
  const merged = fileState ? { ...fileState, config: fileConfig || fileState.config || DEFAULT_PRISM_CONFIG } : { config: fileConfig || DEFAULT_PRISM_CONFIG };
  return { source: fileConfig || fileState ? 'file' : 'default', state: normalizeCompanionState(merged) };
}

export function createPrismStateSync({
  configPath = getPrismSharedConfigPath(),
  statePath = getPrismSharedStatePath(),
  pollIntervalMs = 2000,
  onChange
} = {}) {
  let stopped = false, lastSig = '', lastSource = 'default', timer = null, watching = false;
  let lastState = normalizeCompanionState(null);
  const refresh = () => {
    if (stopped) return lastState;
    const next = readSharedPrismState({ configPath, statePath });
    const sig = JSON.stringify({
      config: next.state.config, activeAgent: next.state.activeAgent, resolvedAccent: next.state.resolvedAccent,
      sessionsSummary: next.state.sessionsSummary, agentStates: (next.state.agents || []).map((a) => `${a.agent || ''}:${a.state || ''}`).join(',')
    });
    lastState = next.state;
    lastSource = next.source;
    if (sig !== lastSig) { lastSig = sig; if (typeof onChange === 'function') onChange(next.state, next.source); }
    return lastState;
  };
  const onFileTick = () => { refresh(); };
  return {
    start() {
      stopped = false;
      refresh();
      if (!watching) {
        watching = true;
        watchFile(configPath, { persistent: false, interval: 800 }, onFileTick);
        watchFile(statePath, { persistent: false, interval: 1000 }, onFileTick);
      }
      timer = setInterval(refresh, Math.max(500, Number(pollIntervalMs) || 2000));
      timer.unref?.();
      return { state: lastState, source: lastSource };
    },
    refresh,
    getState: () => lastState,
    getSource: () => lastSource,
    stop() {
      stopped = true;
      if (timer) { clearInterval(timer); timer = null; }
      if (watching) { watching = false; unwatchFile(configPath, onFileTick); unwatchFile(statePath, onFileTick); }
    }
  };
}
