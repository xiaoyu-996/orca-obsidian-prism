#!/usr/bin/env bash
# Obsidian Prism for Orca - macOS & Linux One-Click Installer (GPL-3.0-only)
# Repository: https://github.com/xiaoyu-996/orca-obsidian-prism
# Upstream:   https://github.com/RMvdesi/obsidian-prism (GPL-3.0-only)
#             https://github.com/stablyai/orca (MIT)
#
# Remote one-liner:
#   curl -fsSL https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.sh | bash
# Remote with flags:
#   curl -fsSL https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.sh | bash -s -- --yes
# Local usage:
#   ./install.sh [--yes] [--no-shortcuts] [--relaunch] [--uninstall] [--purge-data] [--status] [--dir <path>]

set -euo pipefail

REPO_URL="${ORCA_PRISM_REPO_URL:-https://github.com/xiaoyu-996/orca-obsidian-prism.git}"
BRANCH="${ORCA_PRISM_BRANCH:-main}"
INSTALL_DIR="${ORCA_PRISM_INSTALL_DIR:-}"

MODE="install"
APPROVE=0
NO_SHORTCUTS=0
RELAUNCH=0
PURGE_DATA=0
SKIP_ORCA=0

is_truthy() {
  case "$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')" in
    1|true|yes|on) return 0 ;;
    *) return 1 ;;
  esac
}

is_truthy "${ORCA_PRISM_YES:-}" && APPROVE=1
is_truthy "${ORCA_PRISM_NO_SHORTCUTS:-}" && NO_SHORTCUTS=1
is_truthy "${ORCA_PRISM_RELAUNCH:-}" && RELAUNCH=1
is_truthy "${ORCA_PRISM_UNINSTALL:-}" && MODE="uninstall"
is_truthy "${ORCA_PRISM_STATUS:-}" && MODE="status"
is_truthy "${ORCA_PRISM_PURGE_DATA:-}" && PURGE_DATA=1
is_truthy "${ORCA_PRISM_SKIP_ORCA:-}" && SKIP_ORCA=1

while [ "$#" -gt 0 ]; do
  case "$1" in
    --install) MODE="install" ;;
    --uninstall) MODE="uninstall" ;;
    --status) MODE="status" ;;
    -y|--yes|--approve-plugin) APPROVE=1 ;;
    --no-shortcuts) NO_SHORTCUTS=1 ;;
    --relaunch) RELAUNCH=1 ;;
    --purge-data) PURGE_DATA=1 ;;
    --skip-orca) SKIP_ORCA=1 ;;
    --dir)
      shift
      INSTALL_DIR="${1:-}"
      ;;
    --branch)
      shift
      BRANCH="${1:-main}"
      ;;
    -h|--help)
      cat <<'EOF'
Obsidian Prism for Orca - One-Click Installer (macOS / Linux)

Usage:
  ./install.sh [options]
  curl -fsSL https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.sh | bash -s -- [options]

Options:
  --install          Build plugin, patch launcher shortcuts & register with Orca (default)
  --uninstall        Unregister from Orca, restore shortcuts & tear down CDP optics
  --status           Print current bundle, shortcut & CDP status
  -y, --yes          Auto-confirm Orca trusted-worker plugin approval fingerprint
  --no-shortcuts     Skip launcher shortcut patching (Track A plugin only)
  --relaunch         Gracefully relaunch Orca via CDP if available
  --purge-data       Also remove ~/.orca-prism/config.json during --uninstall
  --skip-orca        Skip `orca plugin install/uninstall` CLI registration
  --dir <path>       Custom checkout path for remote installs (default: ~/.orca-prism/repo)
  --branch <name>    Git branch for remote installs (default: main)
  -h, --help         Show this help message
EOF
      exit 0
      ;;
    *)
      printf 'Unknown option: %s (use --help for usage)\n' "$1" >&2
      exit 1
      ;;
  esac
  shift
done

printf '\n=== Obsidian Prism for Orca - One-Click Installer ===\n'
printf 'Community port of RMvdesi/obsidian-prism for stablyai/orca (GPL-3.0-only)\n\n'

# 1. Verify Node.js >= 22
if ! command -v node >/dev/null 2>&1; then
  printf '[ERROR] Node.js >= 22 is required but was not found on PATH.\n' >&2
  printf '        Install Node.js 22+ via nvm, Homebrew (brew install node@22), or https://nodejs.org/\n' >&2
  exit 1
fi

NODE_VER="$(node -v)"
NODE_MAJOR="$(node -p "parseInt(process.versions.node.split('.')[0], 10)")"
if [ "$NODE_MAJOR" -lt 22 ]; then
  printf '[ERROR] Node.js >= 22 is required (detected %s).\n' "$NODE_VER" >&2
  exit 1
fi
printf '[1/3] Node.js %s detected.\n' "$NODE_VER"

# 2. Resolve local repo or clone/download into ~/.orca-prism/repo
is_prism_repo() {
  [ -n "${1:-}" ] &&
    [ -f "$1/tools/install-orca-plugin.mjs" ] &&
    [ -f "$1/packages/orca-plugin-prism/orca-plugin.json" ]
}

SCRIPT_DIR=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

REPO_DIR=""
if is_prism_repo "$SCRIPT_DIR"; then
  REPO_DIR="$SCRIPT_DIR"
  printf '[2/3] Using local repository: %s\n' "$REPO_DIR"
elif is_prism_repo "$PWD"; then
  REPO_DIR="$PWD"
  printf '[2/3] Using current working directory: %s\n' "$REPO_DIR"
else
  REPO_DIR="${INSTALL_DIR:-$HOME/.orca-prism/repo}"
  if [ -d "$REPO_DIR/.git" ] && command -v git >/dev/null 2>&1; then
    printf '[2/3] Updating existing repository in %s...\n' "$REPO_DIR"
    git -C "$REPO_DIR" pull --ff-only origin "$BRANCH" ||
      printf '[WARN] git pull --ff-only failed; continuing with existing checkout.\n' >&2
  elif command -v git >/dev/null 2>&1; then
    printf '[2/3] Cloning %s (%s) -> %s...\n' "$REPO_URL" "$BRANCH" "$REPO_DIR"
    mkdir -p "$(dirname "$REPO_DIR")"
    if [ -d "$REPO_DIR" ] && ! is_prism_repo "$REPO_DIR"; then
      rm -rf "$REPO_DIR"
    fi
    git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$REPO_DIR"
  else
    ARCHIVE_BASE="${REPO_URL%.git}"
    TAR_URL="${ARCHIVE_BASE}/archive/refs/heads/${BRANCH}.tar.gz"
    printf '[2/3] git not found; downloading source archive %s...\n' "$TAR_URL"
    TMP_DIR="$(mktemp -d)"
    trap 'rm -rf "$TMP_DIR"' EXIT
    curl -fsSL "$TAR_URL" | tar -xz -C "$TMP_DIR"
    EXTRACTED="$(find "$TMP_DIR" -mindepth 1 -maxdepth 1 -type d | head -n 1)"
    if [ -z "$EXTRACTED" ]; then
      printf '[ERROR] Failed to locate extracted directory from archive.\n' >&2
      exit 1
    fi
    mkdir -p "$(dirname "$REPO_DIR")"
    rm -rf "$REPO_DIR"
    mv "$EXTRACTED" "$REPO_DIR"
  fi
fi

if ! is_prism_repo "$REPO_DIR"; then
  printf '[ERROR] Invalid repository directory (missing tools/install-orca-plugin.mjs): %s\n' "$REPO_DIR" >&2
  exit 1
fi

# 3. Delegate build, shortcut patching & Orca plugin registration to pure-Node installer
NODE_ARGS=("$REPO_DIR/tools/install-orca-plugin.mjs")
case "$MODE" in
  status)
    NODE_ARGS+=(--status)
    ;;
  uninstall)
    NODE_ARGS+=(--uninstall)
    [ "$SKIP_ORCA" -eq 0 ] && NODE_ARGS+=(--unregister-orca)
    [ "$PURGE_DATA" -eq 1 ] && NODE_ARGS+=(--purge-data)
    ;;
  *)
    NODE_ARGS+=(--install)
    [ "$SKIP_ORCA" -eq 0 ] && NODE_ARGS+=(--register-orca)
    [ "$APPROVE" -eq 1 ] && NODE_ARGS+=(--yes)
    [ "$NO_SHORTCUTS" -eq 1 ] && NODE_ARGS+=(--no-shortcuts)
    [ "$RELAUNCH" -eq 1 ] && NODE_ARGS+=(--relaunch)
    ;;
esac

printf '[3/3] Running installer: node tools/install-orca-plugin.mjs %s\n' "${NODE_ARGS[*]:1}"
node "${NODE_ARGS[@]}"

if [ "$MODE" = "install" ]; then
  printf '\nDone! To uninstall later, run: %s/install.sh --uninstall\n' "$REPO_DIR"
fi
