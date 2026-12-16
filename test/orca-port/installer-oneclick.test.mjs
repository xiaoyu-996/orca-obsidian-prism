import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  extractOrcaApprovalInfo,
  parseInstallerArgs,
  registerPluginWithOrcaCli,
  unregisterPluginWithOrcaCli
} from '../../tools/install-orca-plugin.mjs';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const REPO_ROOT = resolve(__dirname, '../..');

test('installer CLI args: parses register/unregister, yes, skip-orca & shortcut flags', () => {
  const def = parseInstallerArgs([]);
  assert.equal(def.mode, 'install');
  assert.equal(def.registerOrca, false);
  assert.equal(def.approve, false);

  const full = parseInstallerArgs(['--install', '--register-orca', '-y', '--no-shortcuts']);
  assert.equal(full.mode, 'install');
  assert.equal(full.registerOrca, true);
  assert.equal(full.approve, true);
  assert.equal(full.noShortcuts, true);

  const uninst = parseInstallerArgs(['--uninstall', '--unregister-orca', '--purge-data']);
  assert.equal(uninst.mode, 'uninstall');
  assert.equal(uninst.unregisterOrca, true);
  assert.equal(uninst.purgeData, true);

  const skipped = parseInstallerArgs(['--install', '--register-orca', '--skip-orca']);
  assert.equal(skipped.registerOrca, false);
});

test('extractOrcaApprovalInfo: handles JSON error envelope, approvals array, and regex fallback', () => {
  const jsonEnvelope = JSON.stringify({
    ok: false,
    error: {
      code: 'approval_required',
      message: 'Approval needed',
      data: {
        pluginKey: 'local.obsidian-prism',
        approvalFingerprint: 'ap1-deadbeef1234',
        grants: {
          capabilities: [{ kind: 'appearance:write' }, { kind: 'workspace:read' }]
        }
      }
    }
  });
  const parsed = extractOrcaApprovalInfo(jsonEnvelope, '');
  assert.equal(parsed.code, 'approval_required');
  assert.equal(parsed.fingerprint, 'ap1-deadbeef1234');
  assert.equal(parsed.pluginKey, 'local.obsidian-prism');
  assert.deepEqual(parsed.capabilities, ['appearance:write', 'workspace:read']);

  const plainText = extractOrcaApprovalInfo('', 'Run: orca plugin install ./pkg --approve ap1-fallback99');
  assert.equal(plainText.fingerprint, 'ap1-fallback99');
});

test('registerPluginWithOrcaCli: immediate install, explicit approval flow, decline & fallbacks', async () => {
  // 1. Missing CLI fallback
  const noCli = await registerPluginWithOrcaCli({ orcaCliPath: null });
  assert.equal(noCli.ok, false);
  assert.equal(noCli.status, 'cli_not_found');

  // 2. Immediate install (exit 0)
  const calls1 = [];
  const immediate = await registerPluginWithOrcaCli({
    orcaCliPath: 'mock-orca',
    pluginDir: join(REPO_ROOT, 'packages/orca-plugin-prism'),
    runOrca: (_bin, args) => {
      calls1.push(args);
      if (args[1] === 'validate') return { status: 0, stdout: '{"ok":true,"result":{"valid":true}}', stderr: '' };
      return {
        status: 0,
        stdout: '{"ok":true,"result":{"pluginKey":"local.obsidian-prism","version":"1.1.0","approval":"kept"}}',
        stderr: ''
      };
    }
  });
  assert.equal(immediate.ok, true);
  assert.equal(immediate.status, 'installed');
  assert.equal(calls1.length, 2);

  // 3. Approval required -> user approves via prompt -> re-runs with --approve <fp>
  const calls2 = [];
  const approved = await registerPluginWithOrcaCli({
    orcaCliPath: 'mock-orca',
    pluginDir: join(REPO_ROOT, 'packages/orca-plugin-prism'),
    promptConfirm: async () => true,
    runOrca: (_bin, args) => {
      calls2.push(args);
      if (args[1] === 'validate') return { status: 0, stdout: '{"ok":true,"result":{"valid":true}}', stderr: '' };
      if (args.includes('--approve')) {
        return {
          status: 0,
          stdout: '{"ok":true,"result":{"pluginKey":"local.obsidian-prism","version":"1.1.0","approval":"approve-flag"}}',
          stderr: ''
        };
      }
      return {
        status: 3,
        stdout: JSON.stringify({
          ok: false,
          error: {
            code: 'approval_required',
            data: { pluginKey: 'local.obsidian-prism', approvalFingerprint: 'ap1-testfp01' }
          }
        }),
        stderr: ''
      };
    }
  });
  assert.equal(approved.ok, true);
  assert.equal(approved.status, 'installed');
  assert.equal(approved.approvedByUser, true);
  assert.equal(approved.fingerprint, 'ap1-testfp01');
  assert.ok(calls2[2].includes('--approve') && calls2[2].includes('ap1-testfp01'));

  // 4. Approval required -> user declines -> never runs --approve
  const calls3 = [];
  const declined = await registerPluginWithOrcaCli({
    orcaCliPath: 'mock-orca',
    pluginDir: join(REPO_ROOT, 'packages/orca-plugin-prism'),
    promptConfirm: async () => false,
    runOrca: (_bin, args) => {
      calls3.push(args);
      if (args[1] === 'validate') return { status: 0, stdout: '{"ok":true,"result":{"valid":true}}', stderr: '' };
      return {
        status: 3,
        stdout: '{"error":{"code":"approval_required","data":{"approvalFingerprint":"ap1-declined"}}}',
        stderr: ''
      };
    }
  });
  assert.equal(declined.ok, false);
  assert.equal(declined.status, 'approval_required');
  assert.equal(calls3.length, 2);
  assert.match(declined.rerunCommand, /--approve ap1-declined/);
});

test('unregisterPluginWithOrcaCli: handles uninstall, already absent, and missing CLI', () => {
  const noCli = unregisterPluginWithOrcaCli({ orcaCliPath: null });
  assert.equal(noCli.ok, true);
  assert.equal(noCli.status, 'cli_not_found');

  const removed = unregisterPluginWithOrcaCli({
    orcaCliPath: 'mock-orca',
    runOrca: () => ({ status: 0, stdout: '{"ok":true}', stderr: '' })
  });
  assert.equal(removed.ok, true);
  assert.equal(removed.status, 'uninstalled');
  assert.equal(removed.removed, true);

  const absent = unregisterPluginWithOrcaCli({
    orcaCliPath: 'mock-orca',
    runOrca: () => ({ status: 1, stdout: '', stderr: 'Plugin local.obsidian-prism is not installed' })
  });
  assert.equal(absent.ok, true);
  assert.equal(absent.status, 'already_absent');
  assert.equal(absent.removed, false);
});

test('one-click scripts hygiene: zero obfuscation/AV patterns, pure ASCII Win scripts, valid repo URL', () => {
  const ps1 = readFileSync(join(REPO_ROOT, 'install.ps1'), 'utf8');
  const cmd = readFileSync(join(REPO_ROOT, 'install.cmd'), 'utf8');
  const sh = readFileSync(join(REPO_ROOT, 'install.sh'), 'utf8');

  for (const [name, text] of [['install.ps1', ps1], ['install.cmd', cmd], ['install.sh', sh]]) {
    assert.ok(text.includes('xiaoyu-996/orca-obsidian-prism'), `${name} must reference repo URL`);
    assert.equal(/-EncodedCommand|-WindowStyle\s+Hidden|Invoke-Expression|\biex\s+\$|Get-WmiObject/i.test(text), false, `${name} must avoid AV-sensitive flags`);
    assert.equal(/[^\x09\x0a\x0d\x20-\x7e]/.test(text), false, `${name} must stay pure ASCII to prevent Windows CP936/PS5.1 mojibake`);
  }
  assert.ok(sh.startsWith('#!/usr/bin/env bash\n'), 'install.sh must start with LF bash shebang');
});
