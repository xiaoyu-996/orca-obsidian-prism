#!/usr/bin/env node
// Build standalone Universal macOS App (Obsidian Prism for Orca.app) & UDZO .dmg.
// Zero external npm dependencies: uses pure-Node ICNS/PNG + macOS swiftc / lipo / codesign / hdiutil.
// Supports --stage-only on any OS (Windows/Linux/macOS) to verify bundle layout, Info.plist & payload.

import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  buildMacosIcns,
  collectPrebuiltPayloadEntries,
  renderPrismEmblemPng
} from './installer-packaging.mjs';

const MODULE_FILE = fileURLToPath(import.meta.url);
const APP_BUNDLE_NAME = 'Obsidian Prism for Orca.app';
const EXECUTABLE_NAME = 'ObsidianPrismSetup';

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateMacosInfoPlist({ version, shortNumeric }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>zh_CN</string>
  <key>CFBundleDisplayName</key>
  <string>Obsidian Prism for Orca</string>
  <key>CFBundleExecutable</key>
  <string>${EXECUTABLE_NAME}</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>io.github.xiaoyu996.orca-obsidian-prism.installer</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Obsidian Prism for Orca</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${escapeXml(version)}</string>
  <key>CFBundleVersion</key>
  <string>${escapeXml(shortNumeric)}</string>
  <key>LSMinimumSystemVersion</key>
  <string>11.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSPrincipalClass</key>
  <string>NSApplication</string>
  <key>NSHumanReadableCopyright</key>
  <string>Copyright (c) 2026 RMvdesi &amp; xiaoyu-996. Licensed under GPL-3.0-only.</string>
</dict>
</plist>
`;
}

function writeIconsetOrIcns(outIcnsPath, stageDir) {
  if (process.platform === 'darwin') {
    try {
      const iconset = join(stageDir, 'AppIcon.iconset');
      mkdirSync(iconset, { recursive: true });
      for (const [name, sz] of [
        ['icon_16x16.png', 16],
        ['icon_16x16@2x.png', 32],
        ['icon_32x32.png', 32],
        ['icon_32x32@2x.png', 64],
        ['icon_128x128.png', 128],
        ['icon_128x128@2x.png', 256],
        ['icon_256x256.png', 256],
        ['icon_256x256@2x.png', 512],
        ['icon_512x512.png', 512]
      ]) {
        writeFileSync(join(iconset, name), renderPrismEmblemPng(sz));
      }
      execFileSync('iconutil', ['-c', 'icns', iconset, '-o', outIcnsPath], { stdio: 'ignore' });
      if (existsSync(outIcnsPath) && statSync(outIcnsPath).size > 0) return;
    } catch {}
  }
  writeFileSync(outIcnsPath, buildMacosIcns());
}

export function buildMacosInstaller({
  appOut = join(REPO_ROOT, 'dist', APP_BUNDLE_NAME),
  dmgOut = join(REPO_ROOT, 'dist', 'Orca-Obsidian-Prism-macOS-universal.dmg'),
  createDmg = true,
  stageOnly = false,
  version = null,
  skipBuild = false
} = {}) {
  if (!stageOnly && process.platform !== 'darwin') {
    throw new Error('Compiling Universal macOS Swift binary requires macOS (use --stage-only on non-macOS)');
  }

  const { versionInfo, entries } = collectPrebuiltPayloadEntries({ repoRoot: REPO_ROOT, version, skipBuild });
  const stageDir = mkdtempSync(join(tmpdir(), 'orca-prism-mac-build-'));

  try {
    const resolvedApp = resolve(appOut);
    if (existsSync(resolvedApp)) rmSync(resolvedApp, { recursive: true, force: true });

    const contentsDir = join(resolvedApp, 'Contents');
    const macosDir = join(contentsDir, 'MacOS');
    const resDir = join(contentsDir, 'Resources');
    const payloadDir = join(resDir, 'payload');
    mkdirSync(macosDir, { recursive: true });
    mkdirSync(payloadDir, { recursive: true });

    writeFileSync(join(contentsDir, 'Info.plist'), generateMacosInfoPlist(versionInfo), 'utf8');
    writeIconsetOrIcns(join(resDir, 'AppIcon.icns'), stageDir);

    for (const ent of entries) {
      const dst = join(payloadDir, ent.name);
      mkdirSync(dirname(dst), { recursive: true });
      writeFileSync(dst, ent.data, { mode: ent.mode });
    }

    const swiftSrc = join(REPO_ROOT, 'installer', 'macos', 'main.swift');
    const exeOut = join(macosDir, EXECUTABLE_NAME);

    if (stageOnly) {
      writeFileSync(exeOut, '#!/bin/sh\necho "Staged placeholder"\n', { mode: 0o755 });
      return {
        ok: true,
        stageOnly: true,
        appPath: resolvedApp,
        dmgPath: null,
        fileCount: entries.length,
        version: versionInfo.version
      };
    }

    const sdkPath = execFileSync('xcrun', ['--show-sdk-path', '--sdk', 'macosx'], { encoding: 'utf8' }).trim();
    const swiftc = execFileSync('xcrun', ['--find', 'swiftc'], { encoding: 'utf8' }).trim();
    const lipo = execFileSync('xcrun', ['--find', 'lipo'], { encoding: 'utf8' }).trim();

    const slices = [];
    for (const arch of ['arm64', 'x86_64']) {
      const sliceOut = join(stageDir, `${EXECUTABLE_NAME}-${arch}`);
      execFileSync(
        swiftc,
        [
          '-swift-version',
          '5',
          '-O',
          '-sdk',
          sdkPath,
          '-target',
          `${arch}-apple-macos11.0`,
          '-framework',
          'Cocoa',
          '-framework',
          'CryptoKit',
          swiftSrc,
          '-o',
          sliceOut
        ],
        { stdio: 'inherit' }
      );
      slices.push(sliceOut);
    }

    execFileSync(lipo, ['-create', ...slices, '-output', exeOut], { stdio: 'inherit' });
    chmodSync(exeOut, 0o755);
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', resolvedApp], { stdio: 'inherit' });

    let finalDmg = null;
    let dmgBytes = 0;
    if (createDmg) {
      finalDmg = resolve(dmgOut);
      mkdirSync(dirname(finalDmg), { recursive: true });
      if (existsSync(finalDmg)) rmSync(finalDmg, { force: true });

      const dmgStage = join(stageDir, 'dmg-root');
      mkdirSync(dmgStage, { recursive: true });
      execFileSync('ditto', [resolvedApp, join(dmgStage, APP_BUNDLE_NAME)], { stdio: 'inherit' });
      try { symlinkSync('/Applications', join(dmgStage, 'Applications')); } catch {}

      let lastErr = null;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          if (existsSync(finalDmg)) rmSync(finalDmg, { force: true });
          execFileSync(
            'hdiutil',
            ['create', '-volname', 'Obsidian Prism for Orca', '-srcfolder', dmgStage, '-ov', '-format', 'UDZO', finalDmg],
            { stdio: 'inherit' }
          );
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500);
        }
      }
      if (lastErr) throw lastErr;
      dmgBytes = statSync(finalDmg).size;
    }

    return {
      ok: true,
      stageOnly: false,
      appPath: resolvedApp,
      dmgPath: finalDmg,
      dmgSizeBytes: dmgBytes,
      fileCount: entries.length,
      version: versionInfo.version
    };
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === MODULE_FILE) {
  const args = process.argv.slice(2);
  let dmgOut = join(REPO_ROOT, 'dist', 'Orca-Obsidian-Prism-macOS-universal.dmg');
  let appOut = join(REPO_ROOT, 'dist', APP_BUNDLE_NAME);
  let createDmg = true;
  let stageOnly = false;
  let ver = null;
  for (let i = 0; i < args.length; i += 1) {
    if ((args[i] === '--out' || args[i] === '-o') && args[i + 1]) dmgOut = resolve(args[++i]);
    else if (args[i] === '--app-out' && args[i + 1]) appOut = resolve(args[++i]);
    else if (args[i] === '--no-dmg') createDmg = false;
    else if (args[i] === '--stage-only') stageOnly = true;
    else if (args[i] === '--version' && args[i + 1]) ver = args[++i];
  }
  const res = buildMacosInstaller({ appOut, dmgOut, createDmg, stageOnly, version: ver });
  process.stdout.write(
    `[build-macos-installer] OK -> ${res.dmgPath || res.appPath} ` +
      `(${res.fileCount} payload files, v${res.version}${res.stageOnly ? ', stage-only' : `, ${(res.dmgSizeBytes / 1024).toFixed(1)} KB`})\n`
  );
}
