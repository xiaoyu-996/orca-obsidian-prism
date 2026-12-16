// Zero-Port CDP Binding Contract & Shared File Paths for Obsidian Prism × Orca.
// Replaces loopback HTTP polling with DevToolsActivePort discovery + Runtime.addBinding bidirectional IPC.

import { homedir } from 'node:os';
import { join } from 'node:path';
import { sanitizePrismConfig } from './schema.mjs';

export const ORCA_PRISM_SETTING_BINDING = '__orcaPrismSetting';
export const ORCA_PRISM_THOUGHT_BINDING = '__orcaPrismThought';
export const ORCA_PRISM_ACTION_BINDING = '__orcaPrismAction';
export const ORCA_PRISM_BINDINGS = Object.freeze([
  ORCA_PRISM_SETTING_BINDING,
  ORCA_PRISM_THOUGHT_BINDING,
  ORCA_PRISM_ACTION_BINDING
]);

export function getPrismSharedDir() {
  return process.env.ORCA_PRISM_HOME || join(homedir(), '.orca-prism');
}

export function getPrismSharedConfigPath() {
  return join(getPrismSharedDir(), 'config.json');
}

export function getPrismSharedStatePath() {
  return join(getPrismSharedDir(), 'runtime-state.json');
}

export function createEmptyRuntimeSnapshot(config) {
  return {
    updatedAt: Date.now(),
    config: sanitizePrismConfig(config),
    companionConnected: false,
    opticsActive: false,
    cdpAttachedTargets: 0,
    shortcutPatched: false,
    opticsDiagCode: 'awaiting-cdp',
    activeWorkspace: null,
    activeAgent: null,
    resolvedAccent: 'cobalt',
    agents: [],
    sessionsSummary: {
      totalTokens: 0,
      activeSessionTokens: 0,
      activeCount: 0,
      blockedCount: 0,
      sessionCount: 0
    },
    tuiThoughts: []
  };
}
