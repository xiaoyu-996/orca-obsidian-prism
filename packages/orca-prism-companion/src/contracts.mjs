// Authentic Orca v1.4.x Semantic DOM & CSS Token Contracts for Obsidian Prism Track B Companion.
// Pure ESM, zero side effects; consumed both by scripts/check-orca-contracts.mjs and the injected browser runtime.

export const ORCA_CONTRACT_VERSION = '1.4.x';

/**
 * Verified Orca CSS custom properties from orca-upstream/src/renderer/src/assets/main.css.
 */
export const ORCA_CSS_TOKENS = Object.freeze({
  background: Object.freeze({
    token: '--background',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'webgl-aurora', 'landing-ripple'],
  }),
  foreground: Object.freeze({
    token: '--foreground',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'stream-ink', 'smooth-caret'],
  }),
  primary: Object.freeze({
    token: '--primary',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'rim-refraction', 'smooth-caret'],
  }),
  primaryForeground: Object.freeze({
    token: '--primary-foreground',
    required: false,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  ring: Object.freeze({
    token: '--ring',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'rim-refraction', 'smooth-caret'],
  }),
  radius: Object.freeze({
    token: '--radius',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'rim-refraction'],
  }),
  shellCardRadius: Object.freeze({
    token: '--shell-card-radius',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  card: Object.freeze({
    token: '--card',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  border: Object.freeze({
    token: '--border',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'rim-refraction'],
  }),
  sidebarBorder: Object.freeze({
    token: '--sidebar-border',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  floatingSurface: Object.freeze({
    token: '--floating-surface',
    required: false,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  panelSurface: Object.freeze({
    token: '--panel-surface',
    required: false,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  chatCanvas: Object.freeze({
    token: '--chat-canvas',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'webgl-aurora'],
  }),
  chatPane: Object.freeze({
    token: '--chat-pane',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'webgl-aurora'],
  }),
  chatUserMessage: Object.freeze({
    token: '--chat-user-message',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  chatUserSurface: Object.freeze({
    token: '--chat-user-surface',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  chatUserBorder: Object.freeze({
    token: '--chat-user-border',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  chatCodeBlock: Object.freeze({
    token: '--chat-code-block',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  chatCodeSurface: Object.freeze({
    token: '--chat-code-surface',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  chatCodeBorder: Object.freeze({
    token: '--chat-code-border',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  chatComposerSurface: Object.freeze({
    token: '--chat-composer-surface',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'rim-refraction'],
  }),
  chatComposerBorder: Object.freeze({
    token: '--chat-composer-border',
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'rim-refraction'],
  }),
  chatContentMaxWidth: Object.freeze({
    token: '--chat-content-max-width',
    required: false,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
});

/**
 * Verified Orca semantic DOM attributes and fallback selector chains.
 * Every channel resolves targets from these contracts and gracefully disables itself if an optional anchor is absent.
 */
export const ORCA_DOM_CONTRACTS = Object.freeze({
  rootThemeBackground: Object.freeze({
    marker: 'data-theme-background',
    selectors: [':root[data-theme-background]', 'html[data-theme-background]'],
    required: true,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'webgl-aurora'],
  }),
  rootWindowMaterial: Object.freeze({
    marker: 'data-window-material',
    selectors: [':root[data-window-material]', 'html[data-window-material]'],
    required: false,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin'],
  }),
  rootReduceEffects: Object.freeze({
    marker: 'data-reduce-effects',
    selectors: [':root[data-reduce-effects]', 'html[data-reduce-effects]'],
    required: false,
    sourceFiles: ['assets/main.css'],
    channels: ['glass-skin', 'webgl-aurora', 'landing-ripple', 'rim-refraction', 'smooth-caret'],
  }),
  appShellCard: Object.freeze({
    marker: 'data-shell-card',
    selectors: ['.app-shell-frame[data-shell-card]', '[data-shell-card]'],
    required: true,
    sourceFiles: ['app-shell/AppWorkspaceShell.tsx', 'assets/main.css'],
    channels: ['glass-skin'],
  }),
  workspaceShellContent: Object.freeze({
    marker: 'data-workspace-shell-content',
    selectors: ['[data-workspace-shell-content]', '[data-app-page-column]'],
    required: true,
    sourceFiles: ['app-shell/AppWorkspaceShell.tsx', 'assets/main.css'],
    channels: ['glass-skin', 'webgl-aurora', 'landing-ripple'],
  }),
  appPageColumn: Object.freeze({
    marker: 'data-app-page-column',
    selectors: ['[data-app-page-column]', '[data-workspace-shell-content]'],
    required: true,
    sourceFiles: ['app-shell/AppWorkspaceShell.tsx'],
    channels: ['landing-ripple'],
  }),
  paneCard: Object.freeze({
    marker: 'data-pane-card',
    selectors: ['[data-pane-card]', '.pane-card'],
    required: false,
    sourceFiles: ['components/tab-group/panel/PaneCard.tsx'],
    channels: ['glass-skin', 'rim-refraction', 'landing-ripple'],
  }),
  terminalWorkbenchContainer: Object.freeze({
    marker: 'data-terminal-workbench-container',
    selectors: ['[data-terminal-workbench-container]'],
    required: false,
    sourceFiles: ['components/terminal/workbench/TerminalWorkbenchContainer.tsx'],
    channels: ['glass-skin'],
  }),
  retainedPaneHost: Object.freeze({
    marker: 'data-retained-pane-host',
    selectors: ['[data-retained-pane-host]'],
    required: false,
    sourceFiles: ['assets/main.css', 'components/native-chat/media/images/native-chat-image-visibility.ts'],
    channels: ['glass-skin'],
  }),
  terminalChatPane: Object.freeze({
    marker: 'data-terminal-chat-pane',
    selectors: ['[data-terminal-chat-pane]', '.native-chat-pane-shell'],
    required: false,
    sourceFiles: [
      'components/terminal-pane/controller/TerminalPaneSurface.tsx',
      'components/terminal-pane/chat/NativeChatPaneCover.tsx',
    ],
    channels: ['glass-skin'],
  }),
  appLeftColumn: Object.freeze({
    marker: 'data-app-left-column',
    selectors: ['[data-app-left-column]'],
    required: false,
    sourceFiles: ['app-shell/chrome/AppShellLeftColumn.tsx', 'assets/main.css'],
    channels: ['glass-skin'],
  }),
  rightSidebarOpen: Object.freeze({
    marker: 'data-right-sidebar-open',
    selectors: ['[data-right-sidebar-open]'],
    required: false,
    sourceFiles: ['components/right-sidebar/RightSidebar.tsx', 'assets/main.css'],
    channels: ['glass-skin'],
  }),
  orcaStatusBar: Object.freeze({
    marker: 'data-orca-status-bar',
    selectors: ['[data-orca-status-bar]'],
    required: false,
    sourceFiles: ['components/status-bar/StatusBarSurface.tsx', 'assets/main.css'],
    channels: ['glass-skin'],
  }),
  nativeChatRoot: Object.freeze({
    marker: 'data-native-chat-root',
    selectors: [
      '[data-native-chat-root="true"]',
      '[data-native-chat-root]',
      '.native-chat-appearance',
    ],
    required: true,
    sourceFiles: ['components/native-chat/NativeChatSurface.tsx'],
    channels: ['glass-skin', 'webgl-aurora', 'stream-ink', 'landing-ripple'],
  }),
  nativeChatWorking: Object.freeze({
    marker: 'data-native-chat-working',
    selectors: [
      '[data-native-chat-root][data-native-chat-working="true"]',
      '[data-native-chat-working="true"]',
      '[data-native-chat-critical-action="stop"]',
    ],
    required: true,
    sourceFiles: [
      'components/native-chat/NativeChatSurface.tsx',
      'components/native-chat/composer/controls/NativeChatComposerActions.tsx',
    ],
    channels: ['webgl-aurora', 'stream-ink'],
  }),
  nativeChatScheme: Object.freeze({
    marker: 'data-native-chat-scheme',
    selectors: ['[data-native-chat-scheme]', '.native-chat-appearance'],
    required: true,
    sourceFiles: ['components/native-chat/NativeChatSurface.tsx', 'assets/main.css'],
    channels: ['glass-skin', 'webgl-aurora'],
  }),
  nativeChatScroll: Object.freeze({
    marker: 'data-native-chat-scroll',
    selectors: ['[data-native-chat-scroll]', '[data-native-chat-transcript-column]'],
    required: true,
    sourceFiles: [
      'components/native-chat/NativeChatTranscriptViewport.tsx',
      'components/native-chat/NativeChatTranscriptColumn.tsx',
    ],
    channels: ['glass-skin', 'stream-ink'],
  }),
  nativeChatUserRow: Object.freeze({
    marker: 'data-native-chat-message-author',
    selectors: ['[data-native-chat-message-author="user"]'],
    required: true,
    sourceFiles: ['components/native-chat/messages/rows/NativeChatUserMessageRow.tsx'],
    channels: ['glass-skin'],
  }),
  nativeChatUserBubble: Object.freeze({
    marker: 'bg-chat-user-surface',
    selectors: [
      '[data-native-chat-message-author="user"] .bg-chat-user-surface',
      '[data-native-chat-message-author="user"] .border-chat-user-border',
      '.bg-chat-user-surface',
    ],
    required: true,
    sourceFiles: ['components/native-chat/messages/rows/NativeChatUserBubble.tsx'],
    channels: ['glass-skin'],
  }),
  nativeChatAssistantRow: Object.freeze({
    marker: 'data-native-chat-message-author',
    selectors: ['[data-native-chat-message-author="agent"]', '[data-native-chat-message-id]'],
    required: true,
    sourceFiles: ['components/native-chat/messages/rows/NativeChatAssistantMessageRow.tsx'],
    channels: ['stream-ink'],
  }),
  nativeChatMarkdown: Object.freeze({
    marker: 'native-chat-markdown',
    selectors: [
      '[data-native-chat-message-author="agent"] .native-chat-markdown',
      '.native-chat-markdown',
    ],
    required: true,
    sourceFiles: ['components/native-chat/markdown/native-chat-markdown.css'],
    channels: ['stream-ink', 'glass-skin'],
  }),
  nativeChatReasoning: Object.freeze({
    marker: 'data-native-chat-turn-activity',
    selectors: ['[data-native-chat-turn-activity="true"]', '[data-native-chat-message-tone="faint"]'],
    required: false,
    sourceFiles: [
      'components/native-chat/messages/reasoning/NativeChatTurnActivityLine.tsx',
      'components/native-chat/messages/reasoning/NativeChatReasoningDisclosure.tsx',
    ],
    channels: ['glass-skin', 'stream-ink'],
  }),
  nativeChatCodeBlock: Object.freeze({
    marker: 'data-native-chat-code-block',
    selectors: ['[data-native-chat-code-block]', '.native-chat-markdown pre'],
    required: false,
    sourceFiles: ['components/native-chat/markdown/code/NativeChatCodeBlock.tsx'],
    channels: ['glass-skin'],
  }),
  nativeChatCodeContent: Object.freeze({
    marker: 'data-native-chat-code-content',
    selectors: ['[data-native-chat-code-content]', '[data-native-chat-code-block] pre'],
    required: false,
    sourceFiles: ['components/native-chat/markdown/code/NativeChatCodeBlock.tsx'],
    channels: ['glass-skin'],
  }),
  nativeChatCodeLanguage: Object.freeze({
    marker: 'data-code-language',
    selectors: ['[data-code-language]'],
    required: false,
    sourceFiles: ['components/native-chat/markdown/code/NativeChatCodeBlock.tsx'],
    channels: ['glass-skin'],
  }),
  nativeChatComposerField: Object.freeze({
    marker: 'data-composer-field',
    selectors: ['[data-composer-field]', '[data-native-chat-composer-scope]'],
    required: true,
    sourceFiles: [
      'components/native-chat/composer/editor/NativeChatComposerField.tsx',
      'components/native-chat/composer/NativeChatComposerPane.tsx',
    ],
    channels: ['glass-skin', 'rim-refraction', 'smooth-caret'],
  }),
  nativeChatComposerCard: Object.freeze({
    marker: 'native-chat-composer-card',
    selectors: [
      '.native-chat-composer-card',
      '[data-composer-field] [data-native-chat-dock-pinned]',
    ],
    required: true,
    sourceFiles: [
      'components/native-chat/composer/editor/NativeChatComposerField.tsx',
      'components/native-chat/appearance/native-chat-appearance.css',
    ],
    channels: ['glass-skin', 'rim-refraction'],
  }),
  nativeChatPromptEditor: Object.freeze({
    marker: 'data-native-chat-prompt-editor',
    selectors: [
      '[data-native-chat-prompt-editor="true"]',
      '[data-native-chat-prompt-editor]',
      '[data-composer-field] [contenteditable="true"]',
      '[data-composer-field] textarea',
    ],
    required: true,
    sourceFiles: ['components/native-chat/composer/editor/NativeChatPromptEditor.tsx'],
    channels: ['smooth-caret'],
  }),
  nativeChatStopAction: Object.freeze({
    marker: 'data-native-chat-critical-action',
    selectors: ['[data-native-chat-critical-action="stop"]'],
    required: false,
    sourceFiles: ['components/native-chat/composer/controls/NativeChatComposerActions.tsx'],
    channels: ['webgl-aurora', 'stream-ink'],
  }),
  nativeChatApprovalCard: Object.freeze({
    marker: 'data-native-chat-approval-card',
    selectors: ['[data-native-chat-approval-card="true"]', '[data-native-chat-question-card]'],
    required: false,
    sourceFiles: [
      'components/native-chat/prompts/NativeChatApprovalCard.tsx',
      'components/native-chat/prompts/NativeChatQuestionCard.tsx',
    ],
    channels: ['webgl-aurora', 'rim-refraction', 'glass-skin'],
  }),
  nativeChatEventRow: Object.freeze({
    marker: 'group/event-row',
    selectors: ['[class*="group/event-row"]'],
    required: false,
    sourceFiles: ['components/native-chat/messages/events/NativeChatEventRow.tsx'],
    channels: ['glass-skin'],
  }),
  nativeChatContextUsage: Object.freeze({
    marker: 'data-native-chat-context-usage',
    selectors: ['[data-native-chat-context-usage]'],
    required: false,
    sourceFiles: ['components/native-chat/usage/NativeChatContextUsageRing.tsx'],
    channels: ['glass-skin'],
  }),
  statusBarUsageArea: Object.freeze({
    marker: 'data-usage-area',
    selectors: ['[data-usage-area]', '[data-usage-row]'],
    required: false,
    sourceFiles: ['components/status-bar/StatusBarUsageArea.tsx'],
    channels: ['glass-skin'],
  }),
  landingSurface: Object.freeze({
    marker: 'LandingBrand',
    selectors: ['[data-app-page-column] > div.absolute.inset-0.bg-background'],
    brandSelectors: ['h1', 'img[alt*="Orca" i]'],
    brandText: 'ORCA',
    required: false,
    sourceFiles: [
      'components/onboarding/landing/Landing.tsx',
      'components/onboarding/landing/landing-layout.tsx',
    ],
    channels: ['landing-ripple'],
  }),
});

/**
 * Compact JSON-serializable runtime contract payload embedded into the injected browser bundle.
 */
export function buildRuntimeContractsPayload() {
  const selectors = {};
  for (const [key, spec] of Object.entries(ORCA_DOM_CONTRACTS)) {
    selectors[key] = {
      selectors: [...spec.selectors],
      required: Boolean(spec.required),
      ...(spec.brandSelectors ? { brandSelectors: [...spec.brandSelectors] } : {}),
      ...(spec.brandText ? { brandText: spec.brandText } : {}),
    };
  }
  const tokens = {};
  for (const [key, spec] of Object.entries(ORCA_CSS_TOKENS)) {
    tokens[key] = spec.token;
  }
  return {
    version: ORCA_CONTRACT_VERSION,
    tokens,
    dom: selectors,
  };
}
