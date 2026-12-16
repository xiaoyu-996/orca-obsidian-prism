#!/usr/bin/env node
// Build standalone Windows GUI/CLI installer (orca-obsidian-prism-setup.exe).
// Zero external npm dependencies: uses pure-Node ZIP/ICO + built-in Windows .NET Framework 4.x csc.exe.

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  buildMultiResIco,
  buildZipBuffer,
  collectPrebuiltPayloadEntries
} from './installer-packaging.mjs';

const MODULE_FILE = fileURLToPath(import.meta.url);

export function findCscCompiler() {
  const winDir = process.env.WINDIR || 'C:\\Windows';
  const candidates = [
    join(winDir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    join(winDir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe')
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error('csc.exe (.NET Framework 4.x) not found on this Windows machine');
}

function escapeCs(str) {
  return String(str ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function generateAssemblyInfoCs({ version, windows4 }) {
  return [
    'using System.Reflection;',
    '',
    '[assembly: AssemblyTitle("Obsidian Prism for Orca Setup")]',
    '[assembly: AssemblyDescription("Standalone Installer & Uninstaller for Obsidian Prism × Orca (Community Port of RMvdesi/obsidian-prism)")]',
    '[assembly: AssemblyCompany("xiaoyu-996 (Upstream: RMvdesi/obsidian-prism)")]',
    '[assembly: AssemblyProduct("Obsidian Prism for Orca")]',
    '[assembly: AssemblyCopyright("Copyright (c) 2026 RMvdesi & xiaoyu-996. Licensed under GPL-3.0-only.")]',
    `[assembly: AssemblyVersion("${escapeCs(windows4)}")]`,
    `[assembly: AssemblyFileVersion("${escapeCs(windows4)}")]`,
    `[assembly: AssemblyInformationalVersion("${escapeCs(version)}")]`,
    ''
  ].join('\n');
}

export function buildWindowsInstaller({
  outputPath = join(REPO_ROOT, 'dist', 'orca-obsidian-prism-setup.exe'),
  version = null,
  skipBuild = false
} = {}) {
  const csc = findCscCompiler();
  const { versionInfo, entries } = collectPrebuiltPayloadEntries({ repoRoot: REPO_ROOT, version, skipBuild });
  const stageDir = mkdtempSync(join(tmpdir(), 'orca-prism-win-build-'));

  try {
    const icoPath = join(stageDir, 'app.ico');
    writeFileSync(icoPath, buildMultiResIco());

    const payloadZipPath = join(stageDir, 'payload.zip');
    const zipBuf = buildZipBuffer(entries);
    writeFileSync(payloadZipPath, zipBuf);

    const asmInfoPath = join(stageDir, 'AssemblyInfo.cs');
    writeFileSync(asmInfoPath, generateAssemblyInfoCs(versionInfo), 'utf8');

    const winDir = join(REPO_ROOT, 'installer', 'win');
    const manifestPath = join(winDir, 'app.manifest');
    const tempExe = join(stageDir, 'orca-obsidian-prism-setup.exe');

    execFileSync(
      csc,
      [
        '/nologo',
        '/utf8output',
        '/codepage:65001',
        '/warnaserror',
        '/target:winexe',
        '/optimize+',
        `/win32icon:${icoPath}`,
        `/win32manifest:${manifestPath}`,
        `/resource:${payloadZipPath},ORCA_PRISM_PAYLOAD.zip`,
        `/out:${tempExe}`,
        '/r:System.dll',
        '/r:System.Core.dll',
        '/r:System.Drawing.dll',
        '/r:System.IO.Compression.dll',
        '/r:System.IO.Compression.FileSystem.dll',
        '/r:System.Windows.Forms.dll',
        asmInfoPath,
        join(winDir, 'MiniJson.cs'),
        join(winDir, 'LnkPatcher.cs'),
        join(winDir, 'InstallerCore.cs'),
        join(winDir, 'Program.cs')
      ],
      { stdio: 'inherit', windowsHide: true }
    );

    const finalOut = resolve(outputPath);
    mkdirSync(dirname(finalOut), { recursive: true });
    copyFileSync(tempExe, finalOut);
    const st = statSync(finalOut);

    return {
      ok: true,
      outputPath: finalOut,
      sizeBytes: st.size,
      payloadZipBytes: zipBuf.length,
      fileCount: entries.length,
      version: versionInfo.version,
      windows4: versionInfo.windows4
    };
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === MODULE_FILE) {
  const args = process.argv.slice(2);
  let out = join(REPO_ROOT, 'dist', 'orca-obsidian-prism-setup.exe');
  let ver = null;
  for (let i = 0; i < args.length; i += 1) {
    if ((args[i] === '--out' || args[i] === '-o') && args[i + 1]) out = resolve(args[++i]);
    else if (args[i] === '--version' && args[i + 1]) ver = args[++i];
  }
  const res = buildWindowsInstaller({ outputPath: out, version: ver });
  process.stdout.write(
    `[build-win-installer] OK -> ${res.outputPath} (${(res.sizeBytes / 1024).toFixed(1)} KB, ` +
      `payload ${(res.payloadZipBytes / 1024).toFixed(1)} KB, ${res.fileCount} files, v${res.version} / PE ${res.windows4})\n`
  );
}
