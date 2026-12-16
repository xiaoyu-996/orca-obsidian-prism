import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  INSTALL_MANIFEST_NAME,
  buildMacosIcns,
  buildMultiResIco,
  buildTarGzBuffer,
  buildZipBuffer,
  collectPrebuiltPayloadEntries,
  resolveInstallerVersion
} from '../../scripts/installer-packaging.mjs';
import { buildLinuxInstaller, generateLinuxRunnerScript } from '../../scripts/build-linux-installer.mjs';
import { buildMacosInstaller } from '../../scripts/build-macos-installer.mjs';
import { buildWindowsInstaller } from '../../scripts/build-win-installer.mjs';

test('installer-packaging: SemVer, multi-res .ico, macOS .icns, PKZIP, .tar.gz & payload manifest', () => {
  const ver = resolveInstallerVersion('v1.2.3-beta.1');
  assert.equal(ver.version, '1.2.3-beta.1');
  assert.equal(ver.shortNumeric, '1.2.3');
  assert.equal(ver.windows4, '1.2.3.0');

  const ico = buildMultiResIco([16, 32]);
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.equal(ico.readUInt16LE(4), 2);

  const icns = buildMacosIcns();
  assert.equal(icns.subarray(0, 4).toString('ascii'), 'icns');
  assert.equal(icns.readUInt32BE(4), icns.length);

  const zip = buildZipBuffer([
    { name: 'hello.txt', data: 'Obsidian Prism × Orca '.repeat(20) },
    { name: 'tiny.txt', data: 'ok' }
  ]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);

  const tgz = buildTarGzBuffer([{ name: 'a/b/c.txt', data: 'hello world', mode: 0o644 }]);
  assert.equal(tgz[0], 0x1f);
  assert.equal(tgz[1], 0x8b);

  const payload = collectPrebuiltPayloadEntries({ skipBuild: true });
  assert.ok(payload.entries.some((e) => e.name === 'packages/orca-plugin-prism/dist/main.mjs'));
  assert.ok(payload.entries.some((e) => e.name === INSTALL_MANIFEST_NAME));
});

test('build-macos-installer (--stage-only): produces valid .app bundle layout, Info.plist, ICNS & payload', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'orca-prism-mac-stage-'));
  try {
    const appPath = join(tmp, 'Obsidian Prism for Orca.app');
    const res = buildMacosInstaller({ appOut: appPath, stageOnly: true, skipBuild: true });
    assert.equal(res.ok, true);
    assert.equal(existsSync(join(appPath, 'Contents/Info.plist')), true);
    assert.equal(existsSync(join(appPath, 'Contents/Resources/AppIcon.icns')), true);
    assert.equal(
      existsSync(join(appPath, 'Contents/Resources/payload/packages/orca-plugin-prism/dist/main.mjs')),
      true
    );
    const plist = readFileSync(join(appPath, 'Contents/Info.plist'), 'utf8');
    assert.match(plist, /ObsidianPrismSetup/);
    assert.match(plist, /GPL-3\.0-only/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('build-linux-installer: generates self-extracting .run + .tar.gz and passes E2E on POSIX', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'orca-prism-linux-pkg-'));
  try {
    const runOut = join(tmp, 'orca-obsidian-prism-installer.run');
    const tarOut = join(tmp, 'orca-obsidian-prism-linux-portable.tar.gz');
    const res = buildLinuxInstaller({ runOut, tarOut, skipBuild: true });
    assert.equal(res.ok, true);
    assert.ok(res.runSizeBytes > 200_000);
    assert.ok(res.tarSizeBytes > 200_000);

    const scriptOnly = generateLinuxRunnerScript('1.1.0');
    assert.ok(scriptOnly.includes('__ORCA_PRISM_TARGZ_BELOW__'));
    assert.equal(/-EncodedCommand|Get-WmiObject/i.test(scriptOnly), false);

    if (process.platform === 'linux') {
      const instDir = join(tmp, 'installed-app');
      const prismDir = join(tmp, 'prism-home');
      mkdirSync(prismDir, { recursive: true });
      writeFileSync(join(prismDir, 'config.json'), '{"palette":"warm"}\n', 'utf8');

      const out1 = join(tmp, 'inst.json');
      execFileSync('bash', [
        runOut,
        '--silent',
        '--no-shortcuts',
        '--skip-orca',
        '--install-dir',
        instDir,
        '--prism-dir',
        prismDir,
        '--out',
        out1
      ]);
      const r1 = JSON.parse(readFileSync(out1, 'utf8'));
      assert.equal(r1.ok, true);
      assert.equal(existsSync(join(instDir, 'packages/orca-plugin-prism/dist/main.mjs')), true);

      const out2 = join(tmp, 'uninst.json');
      execFileSync('bash', [
        runOut,
        '--silent',
        '--uninstall',
        '--no-shortcuts',
        '--skip-orca',
        '--install-dir',
        instDir,
        '--prism-dir',
        prismDir,
        '--out',
        out2
      ]);
      const r2 = JSON.parse(readFileSync(out2, 'utf8'));
      assert.equal(r2.ok, true);
      assert.equal(r2.restoredShortcuts, 0);
      assert.equal(existsSync(instDir), false);
      assert.equal(existsSync(join(prismDir, 'config.json')), true, 'must preserve user config.json');
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('build-win-installer (win32): compiles native setup.exe with 0 warnings and passes isolated install/uninstall E2E', () => {
  if (process.platform !== 'win32') return;
  const tmp = mkdtempSync(join(tmpdir(), 'orca-prism-win-e2e-'));
  try {
    const exeOut = join(tmp, 'orca-obsidian-prism-setup.exe');
    const built = buildWindowsInstaller({ outputPath: exeOut, skipBuild: true });
    assert.equal(built.ok, true);
    assert.ok(built.sizeBytes > 250_000);

    const instDir = join(tmp, 'app');
    const prismDir = join(tmp, 'prism');
    mkdirSync(prismDir, { recursive: true });
    writeFileSync(join(prismDir, 'config.json'), '{"palette":"obsidian"}\n', 'utf8');

    const r1File = join(tmp, 'r1.json');
    execFileSync(exeOut, [
      '--silent',
      '--no-shortcuts',
      '--skip-orca',
      '--no-registry',
      '--install-dir',
      instDir,
      '--prism-dir',
      prismDir,
      '--out',
      r1File
    ]);
    const r1 = JSON.parse(readFileSync(r1File, 'utf8'));
    assert.equal(r1.ok, true);
    assert.equal(r1.configPreserved, true);
    assert.equal(existsSync(join(instDir, 'packages/orca-plugin-prism/dist/main.mjs')), true);

    const r2File = join(tmp, 'r2.json');
    execFileSync(exeOut, ['--status', '--install-dir', instDir, '--prism-dir', prismDir, '--out', r2File]);
    const r2 = JSON.parse(readFileSync(r2File, 'utf8'));
    assert.equal(r2.installed, true);

    const r3File = join(tmp, 'r3.json');
    execFileSync(exeOut, [
      '--silent',
      '--uninstall',
      '--no-shortcuts',
      '--skip-orca',
      '--no-registry',
      '--install-dir',
      instDir,
      '--prism-dir',
      prismDir,
      '--out',
      r3File
    ]);
    const r3 = JSON.parse(readFileSync(r3File, 'utf8'));
    assert.equal(r3.ok, true);
    assert.equal(r3.restoredShortcuts, 0);
    assert.equal(existsSync(instDir), false);
    assert.equal(existsSync(join(prismDir, 'config.json')), true, 'config.json must remain untouched');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
