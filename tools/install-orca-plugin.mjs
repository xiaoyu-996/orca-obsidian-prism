#!/usr/bin/env node
// Pure-Node Zero-Port Installer, Shortcut Patcher & Status Verifier for Obsidian Prism × Orca.
// Zero external dependencies, zero PowerShell, zero WMI, zero node -e, zero app.asar touch.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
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

export function parseInstallerArgs(argv = []) {
  const opts = {
    mode: 'install',
    noShortcuts: false,
    relaunch: false,
    purgeData: false,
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
    relaunchScheduled: Boolean(relaunchResult?.ok),
    manualRestartRequired: Boolean(relaunchResult?.manualRestartRequired),
    relaunchReason: relaunchResult?.reason || null
  };
}

export async function uninstallOrcaPlugin(options = {}) {
  const prismDir = options.prismDir || getPrismSharedDir();
  const configPath = join(prismDir, 'config.json');
  const statePath = options.prismDir ? join(prismDir, 'runtime-state.json') : getPrismSharedStatePath();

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
    if (report.manualRestartRequired) {
      lines.push(
        `  relaunchNotice: Graceful CDP relaunch skipped (${report.relaunchReason || 'cdp-unavailable'}) to prevent hard-killing Orca. Please close Orca and reopen it from your newly patched shortcut.`
      );
    }
  } else if (report.mode === 'uninstall') {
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
        'Usage: node tools/install-orca-plugin.mjs [--install | --uninstall | --status] [--no-shortcuts] [--relaunch] [--purge-data] [--json]\n'
    );
    return 0;
  }

  let report;
  if (opts.mode === 'status') {
    report = await getOrcaPluginInstallStatus();
  } else if (opts.mode === 'uninstall') {
    report = await uninstallOrcaPlugin({ purgeData: opts.purgeData });
  } else {
    report = await installOrcaPlugin({
      noShortcuts: opts.noShortcuts,
      relaunch: opts.relaunch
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
