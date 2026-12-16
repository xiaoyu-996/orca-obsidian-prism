#!/usr/bin/env node
// Static validator for Orca semantic DOM & CSS token contracts against local orca-upstream/src/renderer/src/.
// Exits 0 when all required contracts match (or when orca-upstream is absent unless --strict is given).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ORCA_CONTRACT_VERSION,
  ORCA_CSS_TOKENS,
  ORCA_DOM_CONTRACTS,
} from '../packages/orca-prism-companion/src/contracts.mjs';

const MODULE_FILE = fileURLToPath(import.meta.url);
const MODULE_DIR = path.dirname(MODULE_FILE);
const REPO_ROOT = path.resolve(MODULE_DIR, '..');
const DEFAULT_UPSTREAM_RENDERER_DIR = path.join(REPO_ROOT, 'orca-upstream', 'src', 'renderer', 'src');
const FORBIDDEN_PSEUDO_RE = new RegExp(':' + 'has\\(', 'i');

function readTextSafe(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

function collectSourceFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '__mocks__') {
      continue;
    }
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(abs, out);
    } else if (entry.isFile() && /\.(?:css|tsx?|jsx?)$/.test(entry.name) && !/\.test\.|\.fixture\./.test(entry.name)) {
      out.push(abs);
    }
  }
  return out;
}

function searchTokenInFiles(upstreamDir, candidateRelFiles, needle, fallbackCache) {
  for (const rel of candidateRelFiles || []) {
    const abs = path.join(upstreamDir, rel);
    const content = readTextSafe(abs);
    if (content && content.includes(needle)) {
      return { found: true, matchedFile: rel.replace(/\\/g, '/') };
    }
  }
  if (!fallbackCache.files) {
    fallbackCache.files = collectSourceFiles(upstreamDir);
  }
  for (const abs of fallbackCache.files) {
    const content = readTextSafe(abs);
    if (content && content.includes(needle)) {
      return {
        found: true,
        matchedFile: path.relative(upstreamDir, abs).replace(/\\/g, '/'),
        fallbackMatched: true,
      };
    }
  }
  return { found: false, matchedFile: null };
}

export function runOrcaContractCheck({
  upstreamRendererDir = DEFAULT_UPSTREAM_RENDERER_DIR,
  strict = false,
} = {}) {
  const upstreamExists = fs.existsSync(upstreamRendererDir);
  const selectorHygieneErrors = [];

  for (const [key, spec] of Object.entries(ORCA_DOM_CONTRACTS)) {
    for (const sel of spec.selectors || []) {
      if (FORBIDDEN_PSEUDO_RE.test(sel)) {
        selectorHygieneErrors.push(`DOM contract "${key}" contains forbidden pseudo-selector: ${sel}`);
      }
    }
  }

  if (!upstreamExists) {
    return {
      ok: !strict && selectorHygieneErrors.length === 0,
      skipped: true,
      contractVersion: ORCA_CONTRACT_VERSION,
      upstreamDir: path.relative(REPO_ROOT, upstreamRendererDir).replace(/\\/g, '/'),
      reason: 'orca-upstream renderer source directory not present locally',
      selectorHygieneErrors,
      summary: {
        cssTotal: Object.keys(ORCA_CSS_TOKENS).length,
        cssMatched: 0,
        domTotal: Object.keys(ORCA_DOM_CONTRACTS).length,
        domMatched: 0,
        requiredFailures: 0,
        optionalDegraded: 0,
      },
      cssResults: [],
      domResults: [],
      degradedChannels: [],
    };
  }

  const fallbackCache = { files: null };
  const cssResults = [];
  const domResults = [];
  const degradedChannelSet = new Set();
  let requiredFailures = 0;
  let optionalDegraded = 0;

  for (const [key, spec] of Object.entries(ORCA_CSS_TOKENS)) {
    const hit = searchTokenInFiles(upstreamRendererDir, spec.sourceFiles, spec.token, fallbackCache);
    const status = hit.found ? 'ok' : spec.required ? 'fail' : 'degraded';
    if (status === 'fail') requiredFailures += 1;
    if (status === 'degraded') {
      optionalDegraded += 1;
      for (const ch of spec.channels || []) degradedChannelSet.add(ch);
    }
    cssResults.push({
      key,
      token: spec.token,
      required: spec.required,
      status,
      matchedFile: hit.matchedFile,
      channels: spec.channels || [],
    });
  }

  for (const [key, spec] of Object.entries(ORCA_DOM_CONTRACTS)) {
    const hit = searchTokenInFiles(upstreamRendererDir, spec.sourceFiles, spec.marker, fallbackCache);
    const status = hit.found ? 'ok' : spec.required ? 'fail' : 'degraded';
    if (status === 'fail') requiredFailures += 1;
    if (status === 'degraded') {
      optionalDegraded += 1;
      for (const ch of spec.channels || []) degradedChannelSet.add(ch);
    }
    domResults.push({
      key,
      marker: spec.marker,
      selectors: spec.selectors,
      required: spec.required,
      status,
      matchedFile: hit.matchedFile,
      channels: spec.channels || [],
    });
  }

  const cssMatched = cssResults.filter((r) => r.status === 'ok').length;
  const domMatched = domResults.filter((r) => r.status === 'ok').length;

  return {
    ok: requiredFailures === 0 && selectorHygieneErrors.length === 0,
    skipped: false,
    contractVersion: ORCA_CONTRACT_VERSION,
    upstreamDir: path.relative(REPO_ROOT, upstreamRendererDir).replace(/\\/g, '/'),
    selectorHygieneErrors,
    summary: {
      cssTotal: cssResults.length,
      cssMatched,
      domTotal: domResults.length,
      domMatched,
      requiredFailures,
      optionalDegraded,
    },
    cssResults,
    domResults,
    degradedChannels: [...degradedChannelSet].sort(),
  };
}

function parseArgs(argv) {
  const opts = { json: false, strict: false, upstreamRendererDir: DEFAULT_UPSTREAM_RENDERER_DIR };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--strict') opts.strict = true;
    else if (arg === '--upstream' && argv[i + 1]) {
      opts.upstreamRendererDir = path.resolve(argv[++i]);
    }
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === MODULE_FILE) {
  const opts = parseArgs(process.argv.slice(2));
  const report = runOrcaContractCheck(opts);
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    const s = report.summary;
    process.stdout.write(
      `[orca-contracts] target=${report.contractVersion} upstream=${report.upstreamDir} ` +
        `status=${report.skipped ? 'SKIPPED' : report.ok ? 'PASS' : 'FAIL'}\n`
    );
    if (report.skipped) {
      process.stdout.write(`  note: ${report.reason}\n`);
    } else {
      process.stdout.write(
        `  CSS tokens: ${s.cssMatched}/${s.cssTotal} matched | ` +
          `DOM contracts: ${s.domMatched}/${s.domTotal} matched | ` +
          `requiredFailures=${s.requiredFailures} optionalDegraded=${s.optionalDegraded}\n`
      );
      for (const item of [...report.cssResults, ...report.domResults]) {
        if (item.status !== 'ok') {
          process.stdout.write(
            `  [${item.status.toUpperCase()}] ${item.key} (${item.token || item.marker}) -> channels: ${item.channels.join(', ')}\n`
          );
        }
      }
      if (report.degradedChannels.length > 0) {
        process.stdout.write(
          `  gracefully degraded channels: ${report.degradedChannels.join(', ')}\n`
        );
      }
    }
    if (report.selectorHygieneErrors.length > 0) {
      for (const err of report.selectorHygieneErrors) {
        process.stdout.write(`  [HYGIENE FAIL] ${err}\n`);
      }
    }
  }
  process.exit(report.ok ? 0 : 1);
}
