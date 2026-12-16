#!/usr/bin/env node
// Pure-Node Zero-Port Installer, Orca Plugin Registrar, Shortcut Patcher & Status Verifier
// for Obsidian Prism × Orca (https://github.com/xiaoyu-996/orca-obsidian-prism, GPL-3.0-only).
// Zero external dependencies, zero PowerShell, zero WMI, zero node -e, zero app.asar touch.

import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
  getPrismSharedConfigPath,
  getPrismSharedDir,
  getPrismSharedStatePath
} from '../packages/prism-shared/index.mjs';
import {
  OrcaCdpSession,
  discoverOrcaBinary,
  discoverOrcaCdpEndpoint,
  ensureOrcaShortcutsCdpFlag,
  getOrcaShortcutsPatchStatus,
  isOrcaProcessRunningSync,
  redactHomePath,
  restoreOrcaShortcutsCdpFlag,
  scheduleDetachedOrcaRelaunch,
  teardownSession
} from '../packages/orca-prism-companion/src/index.mjs';

const MODULE_FILE = fileURLToPath(import.meta.url);
const REPO_ROOT = resolve(dirname(MODULE_FILE), '..');
const PLUGIN_ROOT = join(REPO_ROOT, 'packages', 'orca-plugin-prism');
const BUILD_SCRIPT_PATH = join(PLUGIN_ROOT, 'scripts', 'build.mjs');
const DIST_MAIN_PATH = join(PLUGIN_ROOT, 'dist', 'main.mjs');
const DEFAULT_PLUGIN_KEY = 'local.obsidian-prism';

function hashFileIfExists(filePath) {
  try {
    if (!existsSync(filePath) || !statSync(filePath).isFile()) return null;
    return createHash('sha256').update(readFileSync(filePath)).digest('hex');
  } catch {
    return null;
  }
}

function getBundleStatus() {
  try {
    if (existsSync(DIST_MAIN_PATH) && statSync(DIST_MAIN_PATH).isFile()) {
      const st = statSync(DIST_MAIN_PATH);
      return {
        exists: st.size > 0,
        bytes: st.size,
        path: relative(REPO_ROOT, DIST_MAIN_PATH).replace(/\\/g, '/')
      };
    }
  } catch {}
  return {
    exists: false,
    bytes: 0,
    path: relative(REPO_ROOT, DIST_MAIN_PATH).replace(/\\/g, '/')
  };
}

function tryParseJson(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {}
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    } catch {}
  }
  return null;
}

export function extractOrcaApprovalInfo(stdout = '', stderr = '') {
  const combined = `${stdout || ''}\n${stderr || ''}`;
  const parsed = tryParseJson(stdout) || tryParseJson(stderr) || null;
  const errObj = parsed?.error && typeof parsed.error === 'object' ? parsed.error : null;
  const dataObj =
    (errObj?.data && typeof errObj.data === 'object' ? errObj.data : null) ||
    (parsed?.data && typeof parsed.data === 'object' ? parsed.data : null) ||
    (parsed?.result && typeof parsed.result === 'object' ? parsed.result : null) ||
    parsed ||
    null;

  const code =
    (typeof errObj?.code === 'string' && errObj.code) ||
    (typeof parsed?.code === 'string' && parsed.code) ||
    null;

  let fingerprint =
    (typeof dataObj?.approvalFingerprint === 'string' && dataObj.approvalFingerprint) ||
    (typeof errObj?.approvalFingerprint === 'string' && errObj.approvalFingerprint) ||
    (Array.isArray(dataObj?.approvals) &&
      typeof dataObj.approvals[0]?.approvalFingerprint === 'string' &&
      dataObj.approvals[0].approvalFingerprint) ||
    null;

  if (!fingerprint) {
    const match = /\b(ap1-[A-Za-z0-9_-]{4,})\b/.exec(combined);
    if (match) fingerprint = match[1];
  }

  const rawCaps =
    dataObj?.grants?.capabilities ||
    dataObj?.plugin?.grants?.capabilities ||
    parsed?.result?.plugin?.grants?.capabilities ||
    [];
  const capabilities = Array.isArray(rawCaps)
    ? rawCaps
        .map((c) => (typeof c === 'string' ? c : typeof c?.kind === 'string' ? c.kind : null))
        .filter(Boolean)
    : [];

  const pluginKey =
    (typeof dataObj?.pluginKey === 'string' && dataObj.pluginKey) ||
    (typeof dataObj?.plugin?.pluginKey === 'string' && dataObj.plugin.pluginKey) ||
    DEFAULT_PLUGIN_KEY;

  const message =
    (typeof errObj?.message === 'string' && errObj.message) ||
    (typeof parsed?.message === 'string' && parsed.message) ||
    (stderr || stdout || '').trim().split(/\r?\n/)[0] ||
    '';

  return { code, fingerprint, capabilities, pluginKey, message, parsed };
}

export function discoverOrcaCli(options = {}) {
  const platform = options.platform || process.platform;
  const env = options.env || process.env;
  const home = options.homeDir || homedir();
  const candidates = ['orca'];

  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA || join(home, 'AppData', 'Local');
    const progFiles = env.ProgramFiles || 'C:\\Program Files';
    candidates.push(
      join(localAppData, 'Programs', 'Orca', 'resources', 'bin', 'orca.exe'),
      join(localAppData, 'Programs', 'Orca', 'orca.exe'),
      join(progFiles, 'Orca', 'resources', 'bin', 'orca.exe')
    );
  } else if (platform === 'darwin') {
    candidates.push(
      '/Applications/Orca.app/Contents/Resources/bin/orca',
      '/opt/homebrew/bin/orca',
      '/usr/local/bin/orca',
      join(home, '.local', 'bin', 'orca')
    );
  } else {
    candidates.push('/usr/local/bin/orca', '/usr/bin/orca', join(home, '.local', 'bin', 'orca'));
  }

  for (const bin of candidates) {
    if (bin !== 'orca' && !existsSync(bin)) continue;
    try {
      const probe = spawnSync(bin, ['--version'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 5000
      });
      if (!probe.error && probe.status === 0) return bin;
    } catch {}
  }
  return null;
}

function defaultRunOrca(cliBin, args) {
  const res = spawnSync(cliBin, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60_000
  });
  return {
    status: typeof res.status === 'number' ? res.status : 1,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error || null
  };
}

async function promptInteractiveConfirm(question) {
  let input = null;
  let ownedStream = false;
  if (process.stdin.isTTY) {
    input = process.stdin;
  } else if (process.platform !== 'win32' && existsSync('/dev/tty')) {
    try {
      input = createReadStream('/dev/tty');
      ownedStream = true;
    } catch {
      return null;
    }
  } else {
    return null;
  }

  const rl = createInterface({ input, output: process.stdout });
  try {
    const answer = await new Promise((resolveAnswer) => {
      rl.question(question, (ans) => resolveAnswer(ans));
    });
    const norm = String(answer || '').trim().toLowerCase();
    return norm === '' || norm === 'y' || norm === 'yes';
  } catch {
    return null;
  } finally {
    rl.close();
    if (ownedStream && input) {
      try { input.destroy(); } catch {}
    }
  }
}

export async function registerPluginWithOrcaCli(options = {}) {
  const pluginDir = resolve(options.pluginDir || PLUGIN_ROOT);
  const runOrca = options.runOrca || defaultRunOrca;
  const cliBin = options.orcaCliPath !== undefined ? options.orcaCliPath : discoverOrcaCli(options);

  if (!cliBin) {
    return {
      ok: false,
      status: 'cli_not_found',
      pluginKey: DEFAULT_PLUGIN_KEY,
      pluginDir: redactHomePath(pluginDir),
      message: 'orca CLI not found on PATH; open Orca -> Add plugin -> From a folder...'
    };
  }

  const validateRes = runOrca(cliBin, ['plugin', 'validate', pluginDir, '--json']);
  const validateParsed = tryParseJson(validateRes.stdout);
  if (validateRes.status !== 0 || validateParsed?.result?.valid === false) {
    const errors = validateParsed?.result?.errors || [];
    return {
      ok: false,
      status: 'invalid',
      pluginKey: DEFAULT_PLUGIN_KEY,
      pluginDir: redactHomePath(pluginDir),
      errors,
      message: (validateRes.stderr || validateRes.stdout || 'orca plugin validate failed').trim()
    };
  }

  const installRes = runOrca(cliBin, ['plugin', 'install', pluginDir, '--json']);
  if (installRes.status === 0) {
    const okInfo = tryParseJson(installRes.stdout);
    return {
      ok: true,
      status: 'installed',
      pluginKey: okInfo?.result?.pluginKey || DEFAULT_PLUGIN_KEY,
      version: okInfo?.result?.version || null,
      approval: okInfo?.result?.approval || 'already-approved',
      pluginDir: redactHomePath(pluginDir)
    };
  }

  const info = extractOrcaApprovalInfo(installRes.stdout, installRes.stderr);
  const isApproval =
    installRes.status === 3 || info.code === 'approval_required' || info.code === 'approval_stale';

  if (isApproval && info.fingerprint) {
    let caps = info.capabilities;
    if (caps.length === 0 && validateParsed?.result?.plugin?.grants?.capabilities) {
      caps = validateParsed.result.plugin.grants.capabilities.map((c) => c.kind).filter(Boolean);
    }
    const rerunCommand = `orca plugin install "${pluginDir}" --approve ${info.fingerprint}`;

    let shouldApprove = options.approve === true;
    if (!shouldApprove && !options.json) {
      const confirmFn = options.promptConfirm || promptInteractiveConfirm;
      if (!options.promptConfirm) {
        process.stdout.write(
          `\n[obsidian-prism] Orca requires explicit approval for trusted-worker plugin (${info.pluginKey}):\n` +
            `  capabilities: ${caps.length > 0 ? caps.join(', ') : 'see orca-plugin.json'}\n` +
            `  fingerprint:  ${info.fingerprint}\n`
        );
      }
      const decision = await confirmFn('Approve and install Obsidian Prism into Orca now? [Y/n] ');
      shouldApprove = decision === true;
    }

    if (!shouldApprove) {
      return {
        ok: false,
        status: 'approval_required',
        pluginKey: info.pluginKey,
        fingerprint: info.fingerprint,
        capabilities: caps,
        rerunCommand: redactHomePath(rerunCommand),
        pluginDir: redactHomePath(pluginDir),
        message: 'Plugin built and validated; awaiting explicit user approval in Orca.'
      };
    }

    const approvedRes = runOrca(cliBin, [
      'plugin',
      'install',
      pluginDir,
      '--approve',
      info.fingerprint,
      '--json'
    ]);
    if (approvedRes.status === 0) {
      const okInfo = tryParseJson(approvedRes.stdout);
      return {
        ok: true,
        status: 'installed',
        approvedByUser: true,
        fingerprint: info.fingerprint,
        pluginKey: okInfo?.result?.pluginKey || info.pluginKey,
        version: okInfo?.result?.version || null,
        approval: okInfo?.result?.approval || 'approve-flag',
        pluginDir: redactHomePath(pluginDir)
      };
    }

    const failInfo = extractOrcaApprovalInfo(approvedRes.stdout, approvedRes.stderr);
    return {
      ok: false,
      status: 'install_failed',
      pluginKey: info.pluginKey,
      fingerprint: info.fingerprint,
      rerunCommand: redactHomePath(rerunCommand),
      pluginDir: redactHomePath(pluginDir),
      message: failInfo.message || 'Approved install returned a non-zero exit code.'
    };
  }

  return {
    ok: false,
    status: 'host_unreachable',
    pluginKey: info.pluginKey || DEFAULT_PLUGIN_KEY,
    pluginDir: redactHomePath(pluginDir),
    message:
      info.message ||
      'Could not reach running Orca host. Start Orca and re-run install, or add the folder in Orca Plugins.'
  };
}

export function unregisterPluginWithOrcaCli(options = {}) {
  const pluginKey = options.pluginKey || DEFAULT_PLUGIN_KEY;
  const runOrca = options.runOrca || defaultRunOrca;
  const cliBin = options.orcaCliPath !== undefined ? options.orcaCliPath : discoverOrcaCli(options);

  if (!cliBin) {
    return { ok: true, status: 'cli_not_found', pluginKey, removed: false };
  }

  const res = runOrca(cliBin, ['plugin', 'uninstall', pluginKey, '--json']);
  if (res.status === 0) {
    return { ok: true, status: 'uninstalled', pluginKey, removed: true };
  }

  const combined = `${res.stdout}\n${res.stderr}`.toLowerCase();
  if (combined.includes('not installed') || combined.includes('not_found') || combined.includes('not found')) {
    return { ok: true, status: 'already_absent', pluginKey, removed: false };
  }

  return {
    ok: false,
    status: 'host_unreachable',
    pluginKey,
    removed: false,
    message: (res.stderr || res.stdout || 'Could not uninstall via orca CLI').trim().split(/\r?\n/)[0]
  };
}

export function parseInstallerArgs(argv = []) {
  const opts = {
    mode: 'install',
    noShortcuts: false,
    relaunch: false,
    purgeData: false,
    registerOrca: false,
    unregisterOrca: false,
    approve: false,
    json: false,
    help: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--install') opts.mode = 'install';
    else if (arg === '--uninstall') opts.mode = 'uninstall';
    else if (arg === '--status') opts.mode = 'status';
    else if (arg === '--no-shortcuts') opts.noShortcuts = true;
    else if (arg === '--relaunch') opts.relaunch = true;
    else if (arg === '--purge-data') opts.purgeData = true;
    else if (arg === '--register-orca') opts.registerOrca = true;
    else if (arg === '--unregister-orca') opts.unregisterOrca = true;
    else if (arg === '--skip-orca') {
      opts.registerOrca = false;
      opts.unregisterOrca = false;
    } else if (arg === '--yes' || arg === '-y' || arg === '--approve-plugin') opts.approve = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
  }
  return opts;
}

export async function getOrcaPluginInstallStatus(shortcutOpts = {}) {
  const bundle = getBundleStatus();
  const shortcutRaw = getOrcaShortcutsPatchStatus(shortcutOpts);
  const shortcutPatch = {
    patched: shortcutRaw.patched,
    matchedCount: shortcutRaw.matchedCount,
    patchedCount: shortcutRaw.patchedCount,
    files: shortcutRaw.files.map(redactHomePath)
  };
  const bin = discoverOrcaBinary(shortcutOpts);
  const orcaRunning = isOrcaProcessRunningSync(shortcutOpts);
  const cdp = await discoverOrcaCdpEndpoint({ isOrcaRunning: orcaRunning });
  const cfgPath = shortcutOpts.prismDir
    ? join(shortcutOpts.prismDir, 'config.json')
    : getPrismSharedConfigPath();

  return {
    ok: bundle.exists,
    mode: 'status',
    sharedDir: redactHomePath(shortcutOpts.prismDir || getPrismSharedDir()),
    configExists: existsSync(cfgPath),
    pluginBundle: bundle,
    shortcutPatch,
    orcaBinary: bin ? redactHomePath(bin) : null,
    orcaRunning,
    cdpEndpoint: {
      found: cdp.found,
      port: cdp.port,
      diagCode: cdp.diagCode,
      attachedCandidates: cdp.targets.length,
      stalePortFile: Boolean(cdp.stalePortFile),
      source: cdp.source || null
    }
  };
}

export async function installOrcaPlugin(options = {}) {
  const prismDir = options.prismDir || getPrismSharedDir();
  const configPath = join(prismDir, 'config.json');
  const beforeSha256 = hashFileIfExists(configPath);

  if (!options.skipBuild) {
    execFileSync(process.execPath, [BUILD_SCRIPT_PATH], {
      cwd: REPO_ROOT,
      windowsHide: true,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    });
  }

  let patchResult = null;
  if (!options.noShortcuts) {
    const res = ensureOrcaShortcutsCdpFlag({ ...options.shortcutOpts, prismDir });
    patchResult = {
      ok: res.ok,
      platform: res.platform,
      scanned: res.scanned,
      matched: res.matched,
      patched: res.patched,
      alreadySet: res.alreadySet,
      patchedFiles: res.patchedFiles.map(redactHomePath),
      recordPath: redactHomePath(res.recordPath)
    };
  }

  const afterSha256 = hashFileIfExists(configPath);
  const configPreserved = beforeSha256 === null || beforeSha256 === afterSha256;
  if (!configPreserved) {
    throw new Error('Existing ~/.orca-prism/config.json SHA-256 changed unexpectedly during install');
  }

  let orcaPlugin = null;
  if (options.registerOrca === true) {
    orcaPlugin = await registerPluginWithOrcaCli({
      pluginDir: options.pluginDir || PLUGIN_ROOT,
      approve: options.approve === true,
      json: options.json === true,
      runOrca: options.runOrca,
      orcaCliPath: options.orcaCliPath,
      promptConfirm: options.promptConfirm
    });
  }

  let relaunchResult = null;
  if (options.relaunch === true) {
    const cdpEndpoint = await discoverOrcaCdpEndpoint();
    relaunchResult = scheduleDetachedOrcaRelaunch({ cdpEndpoint });
  }

  const status = await getOrcaPluginInstallStatus({ ...options.shortcutOpts, prismDir });
  return {
    ...status,
    ok: status.pluginBundle.exists && configPreserved,
    mode: 'install',
    configPreserved,
    configSha256: beforeSha256,
    shortcutAction: patchResult,
    orcaPlugin,
    relaunchScheduled: Boolean(relaunchResult?.ok),
    manualRestartRequired: Boolean(relaunchResult?.manualRestartRequired),
    relaunchReason: relaunchResult?.reason || null
  };
}

export async function uninstallOrcaPlugin(options = {}) {
  const prismDir = options.prismDir || getPrismSharedDir();
  const configPath = join(prismDir, 'config.json');
  const statePath = options.prismDir ? join(prismDir, 'runtime-state.json') : getPrismSharedStatePath();

  let orcaPlugin = null;
  if (options.unregisterOrca === true) {
    orcaPlugin = unregisterPluginWithOrcaCli({
      pluginKey: options.pluginKey || DEFAULT_PLUGIN_KEY,
      runOrca: options.runOrca,
      orcaCliPath: options.orcaCliPath
    });
  }

  const restoreRes = restoreOrcaShortcutsCdpFlag({ ...options.shortcutOpts, prismDir });

  let tornDownTargets = 0;
  if (!options.skipCdpTeardown) {
    const cdp = await discoverOrcaCdpEndpoint();
    if (cdp.found) {
      for (const target of cdp.targets) {
        try {
          const session = await OrcaCdpSession.connect(target.webSocketDebuggerUrl);
          await teardownSession(session);
          tornDownTargets += 1;
        } catch {}
      }
    }
  }

  let removedStateFile = false;
  let removedConfigFile = false;
  try {
    if (existsSync(statePath)) {
      unlinkSync(statePath);
      removedStateFile = true;
    }
  } catch {}

  if (options.purgeData === true) {
    try {
      if (existsSync(configPath)) {
        unlinkSync(configPath);
        removedConfigFile = true;
      }
    } catch {}
  }

  const status = await getOrcaPluginInstallStatus({ ...options.shortcutOpts, prismDir });
  return {
    ...status,
    ok: Boolean(restoreRes.ok),
    mode: 'uninstall',
    orcaPlugin,
    restoreResult: restoreRes,
    tornDownTargets,
    removedStateFile,
    removedConfigFile
  };
}

function formatHumanReport(report) {
  const lines = [
    `[obsidian-prism:${report.mode}] status=${report.ok ? 'OK' : 'FAIL'}`,
    `  bundle: ${report.pluginBundle.path} (${report.pluginBundle.bytes} B, ready=${report.pluginBundle.exists})`,
    `  shortcuts: patched=${report.shortcutPatch.patched} (${report.shortcutPatch.patchedCount}/${report.shortcutPatch.matchedCount})`,
    `  orcaBinary: ${report.orcaBinary || 'not-detected'} (running=${report.orcaRunning})`,
    `  cdpEndpoint: diag=${report.cdpEndpoint.diagCode} found=${report.cdpEndpoint.found} targets=${report.cdpEndpoint.attachedCandidates}`
  ];
  if (report.mode === 'install') {
    lines.push(`  configPreserved: ${report.configPreserved} | relaunchScheduled: ${report.relaunchScheduled}`);
    if (report.orcaPlugin) {
      lines.push(`  orcaPlugin: status=${report.orcaPlugin.status} key=${report.orcaPlugin.pluginKey}`);
      if (report.orcaPlugin.status === 'installed') {
        lines.push('  nextStep: Obsidian Prism is installed in Orca. Restart Orca from your patched shortcut to activate Track B 300Hz optics.');
      } else if (report.orcaPlugin.status === 'approval_required' && report.orcaPlugin.rerunCommand) {
        lines.push(`  approveCommand: ${report.orcaPlugin.rerunCommand}`);
      } else if (report.orcaPlugin.status === 'cli_not_found' || report.orcaPlugin.status === 'host_unreachable') {
        lines.push(`  manualInstall: Open Orca -> Add plugin -> From a folder... -> ${PLUGIN_ROOT}`);
      }
    }
    if (report.manualRestartRequired) {
      lines.push(
        `  relaunchNotice: Graceful CDP relaunch skipped (${report.relaunchReason || 'cdp-unavailable'}) to prevent hard-killing Orca. Please close Orca and reopen it from your newly patched shortcut.`
      );
    }
  } else if (report.mode === 'uninstall') {
    if (report.orcaPlugin) {
      lines.push(`  orcaPlugin: status=${report.orcaPlugin.status} removed=${report.orcaPlugin.removed}`);
    }
    lines.push(
      `  restoredShortcuts: ${report.restoreResult.restored} | tornDownTargets: ${report.tornDownTargets} | purgedConfig: ${report.removedConfigFile}`
    );
  }
  return `${lines.join('\n')}\n`;
}

export async function runInstallerCli(argv = process.argv.slice(2)) {
  const opts = parseInstallerArgs(argv);
  if (opts.help) {
    process.stdout.write(
      'Obsidian Prism × Orca Zero-Port Installer\n' +
        'Usage: node tools/install-orca-plugin.mjs [--install | --uninstall | --status] [--register-orca] [--unregister-orca] [--yes] [--no-shortcuts] [--relaunch] [--purge-data] [--json]\n'
    );
    return 0;
  }

  let report;
  if (opts.mode === 'status') {
    report = await getOrcaPluginInstallStatus();
  } else if (opts.mode === 'uninstall') {
    report = await uninstallOrcaPlugin({
      purgeData: opts.purgeData,
      unregisterOrca: opts.unregisterOrca
    });
  } else {
    report = await installOrcaPlugin({
      noShortcuts: opts.noShortcuts,
      relaunch: opts.relaunch,
      registerOrca: opts.registerOrca,
      approve: opts.approve,
      json: opts.json
    });
  }

  if (opts.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatHumanReport(report));
  }
  return report.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === MODULE_FILE) {
  runInstallerCli().then(
    (code) => process.exit(code),
    (err) => {
      process.stderr.write(`[install-orca-plugin] error: ${err?.message || err}\n`);
      process.exit(1);
    }
  );
}
