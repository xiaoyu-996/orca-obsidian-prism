#!/usr/bin/env node
// Build standalone Linux Single-File Self-Extracting GUI/CLI Installer (.run)
// and Portable Archive (.tar.gz) for Obsidian Prism × Orca (GPL-3.0-only).
// Zero external npm or OS dependencies: uses pure-Node POSIX ustar tar + gzip.

import { chmodSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REPO_ROOT,
  buildTarGzBuffer,
  collectPrebuiltPayloadEntries,
  renderPrismEmblemPng
} from './installer-packaging.mjs';

const MODULE_FILE = fileURLToPath(import.meta.url);

export function generateLinuxRunnerScript(version) {
  return `#!/usr/bin/env bash
# Obsidian Prism for Orca v${version} — Linux Standalone Self-Extracting GUI/CLI Installer
# Community Port: https://github.com/xiaoyu-996/orca-obsidian-prism (GPL-3.0-only)
# Upstream:       https://github.com/RMvdesi/obsidian-prism (GPL-3.0-only)
# Host Target:    https://github.com/stablyai/orca (MIT)
# Zero Node.js required on target machine (pre-built dist/main.mjs embedded).

set -euo pipefail

MODE="auto"
SILENT=0
APPROVE=0
NO_SHORTCUTS=0
SKIP_ORCA=0
PURGE_DATA=0
INSTALL_DIR="\${HOME}/.local/share/orca-obsidian-prism"
PRISM_DIR="\${ORCA_PRISM_HOME:-\${HOME}/.orca-prism}"
OUT_FILE=""
PAYLOAD_DIR_OVERRIDE=""

while [ "$#" -gt 0 ]; do
  case "$1" in
    --install) MODE="install" ;;
    --uninstall) MODE="uninstall" ;;
    --status) MODE="status" ;;
    -s|--silent) SILENT=1; [ "$MODE" = "auto" ] && MODE="install" ;;
    -y|--yes|--approve-plugin) APPROVE=1 ;;
    --no-shortcuts) NO_SHORTCUTS=1 ;;
    --skip-orca) SKIP_ORCA=1 ;;
    --purge-data) PURGE_DATA=1 ;;
    --install-dir) shift; INSTALL_DIR="\${1:-$INSTALL_DIR}" ;;
    --prism-dir) shift; PRISM_DIR="\${1:-$PRISM_DIR}" ;;
    --payload-dir) shift; PAYLOAD_DIR_OVERRIDE="\${1:-}" ;;
    --out) shift; OUT_FILE="\${1:-}" ;;
    -h|--help)
      cat <<'EOF'
Obsidian Prism for Orca — Linux Standalone Installer (GPL-3.0-only)
Usage: ./orca-obsidian-prism-installer.run [--silent] [--install | --uninstall | --status]
       [--yes] [--no-shortcuts] [--skip-orca] [--purge-data]
       [--install-dir <dir>] [--prism-dir <dir>] [--out <jsonPath>]
EOF
      exit 0
      ;;
    *)
      printf 'Unknown option: %s\\n' "$1" >&2
      exit 1
      ;;
  esac
  shift
done

json_escape() {
  printf '%s' "\${1:-}" | sed -e 's/\\\\/\\\\\\\\/g' -e 's/"/\\\\"/g' | tr -d '\\r\\n'
}

write_out() {
  if [ -n "$OUT_FILE" ]; then
    mkdir -p "$(dirname "$OUT_FILE")"
    printf '%s\\n' "$1" > "$OUT_FILE"
  else
    printf '%s\\n' "$1"
  fi
}

sha256_file() {
  if [ ! -f "$1" ]; then printf ''; return 0; fi
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    printf 'present'
  fi
}

detect_gui_tool() {
  if [ "$SILENT" -eq 1 ] || [ "$MODE" = "status" ]; then printf ''; return 0; fi
  if [ -z "\${DISPLAY:-}" ] && [ -z "\${WAYLAND_DISPLAY:-}" ]; then printf ''; return 0; fi
  if command -v zenity >/dev/null 2>&1; then printf 'zenity'; return 0; fi
  if command -v kdialog >/dev/null 2>&1; then printf 'kdialog'; return 0; fi
  printf ''
}

discover_orca_cli() {
  for cand in "\$(command -v orca 2>/dev/null || true)" /usr/local/bin/orca /usr/bin/orca /opt/Orca/resources/bin/orca "\${HOME}/.local/bin/orca"; do
    if [ -n "$cand" ] && [ -x "$cand" ]; then
      printf '%s' "$cand"
      return 0
    fi
  done
  printf ''
}

discover_cdp_port() {
  for pf in "\${ORCA_USER_DATA_PATH:-}/DevToolsActivePort" "\${HOME}/.config/orca/DevToolsActivePort" "\${HOME}/.config/Orca/DevToolsActivePort"; do
    if [ -f "$pf" ]; then
      local p
      p="$(head -n 1 "$pf" 2>/dev/null | tr -d '\\r\\n ')"
      if [[ "$p" =~ ^[0-9]+$ ]] && [ "$p" -gt 0 ] && [ "$p" -lt 65536 ]; then
        printf '%s' "$p"
        return 0
      fi
    fi
  done
  printf 'null'
}

is_orca_running() {
  if command -v pgrep >/dev/null 2>&1 && pgrep -x "orca" >/dev/null 2>&1; then printf 'true'; return 0; fi
  if command -v pgrep >/dev/null 2>&1 && pgrep -x "Orca" >/dev/null 2>&1; then printf 'true'; return 0; fi
  printf 'false'
}

PLUGIN_DIR="\${INSTALL_DIR}/packages/orca-plugin-prism"
ORCA_CLI="$(discover_orca_cli)"

if [ "$MODE" = "status" ]; then
  INSTALLED="false"
  [ -f "\${PLUGIN_DIR}/dist/main.mjs" ] && INSTALLED="true"
  ORCA_RUN="$(is_orca_running)"
  CDP_P="$(discover_cdp_port)"
  CLI_JSON="null"
  [ -n "$ORCA_CLI" ] && CLI_JSON="\\"$(json_escape "$ORCA_CLI")\\""
  write_out "{
  \\"ok\\": true,
  \\"mode\\": \\"status\\",
  \\"installed\\": \${INSTALLED},
  \\"installDir\\": \\"$(json_escape "$INSTALL_DIR")\\",
  \\"pluginDir\\": \\"$(json_escape "$PLUGIN_DIR")\\",
  \\"prismDir\\": \\"$(json_escape "$PRISM_DIR")\\",
  \\"orcaCli\\": \${CLI_JSON},
  \\"orcaRunning\\": \${ORCA_RUN},
  \\"cdpPort\\": \${CDP_P}
}"
  exit 0
fi

GUI_TOOL="$(detect_gui_tool)"

if [ "$MODE" = "auto" ]; then
  if [ "$GUI_TOOL" = "zenity" ]; then
    CHOICE="$(zenity --list --radiolist --title="Obsidian Prism for Orca v${version}" \\
      --text="Obsidian Prism for Orca (GPL-3.0-only · Community Port of RMvdesi/obsidian-prism)\\nTarget: \${INSTALL_DIR}" \\
      --column="" --column="Action" --column="Description" \\
      TRUE "install" "Install / Update plugin & configure XDG .desktop launcher" \\
      FALSE "uninstall" "Uninstall plugin & restore original XDG .desktop launchers" \\
      --width=560 --height=280 2>/dev/null || true)"
    [ -z "$CHOICE" ] && exit 0
    MODE="$CHOICE"
  elif [ "$GUI_TOOL" = "kdialog" ]; then
    CHOICE="$(kdialog --radiolist "Obsidian Prism for Orca v${version} (GPL-3.0-only)" \\
      install "Install / Update plugin & configure XDG launcher" on \\
      uninstall "Uninstall plugin & restore original launchers" off 2>/dev/null || true)"
    [ -z "$CHOICE" ] && exit 0
    MODE="$CHOICE"
  else
    MODE="install"
  fi
fi

patch_linux_shortcuts() {
  local user_apps="\${HOME}/.local/share/applications"
  local patched=0
  local entries_json=""
  mkdir -p "$user_apps" "$PRISM_DIR"

  for dir in "$user_apps" "\${HOME}/Desktop" /usr/share/applications /usr/local/share/applications; do
    [ -d "$dir" ] || continue
    for f in "$dir"/*.desktop; do
      [ -f "$f" ] && [ ! -L "$f" ] || continue
      if ! grep -Eq '^[[:space:]]*Exec=.*(^|[[:space:]/])(orca|Orca|orca[^[:space:]]*\\.AppImage)([[:space:]]|$)' "$f"; then
        continue
      fi
      if grep -qi 'orca-cli\\|uninstall' "$f"; then continue; fi
      if grep -q -- '--remote-debugging-port' "$f"; then continue; fi

      local is_sys=0
      if [[ "$dir" == /usr/* ]] || [ ! -w "$f" ]; then is_sys=1; fi
      local out_file="$f"
      local kind="desktop"
      if [ "$is_sys" -eq 1 ]; then
        out_file="\${user_apps}/$(basename "$f")"
        kind="desktop-shadow"
      fi

      local tmp_f="\${out_file}.$$.tmp"
      {
        if [ "$is_sys" -eq 1 ]; then
          printf '# orca-prism-shadow-of=%s\\n' "$f"
        fi
        awk '{
          if ($0 ~ /^[[:space:]]*Exec=/ && $0 !~ /--remote-debugging-port/) {
            if ($0 ~ /[[:space:]]%[fFuUdDnNickvm]/) {
              sub(/[[:space:]]%[fFuUdDnNickvm]/, " --remote-debugging-port=0&")
            } else {
              $0 = $0 " --remote-debugging-port=0"
            }
          }
          print
        }' "$f"
      } > "$tmp_f"
      mv "$tmp_f" "$out_file"
      chmod 0644 "$out_file"
      patched=$((patched + 1))
      local item="{\\"path\\":\\"$(json_escape "$out_file")\\",\\"kind\\":\\"\${kind}\\"}"
      entries_json="\${entries_json:+\${entries_json},}\${item}"
    done
  done

  if [ "$patched" -gt 0 ]; then
    printf '{\\n  "updatedAt": %s000,\\n  "entries": [%s]\\n}\\n' "$(date +%s)" "$entries_json" > "\${PRISM_DIR}/.orca-patched-shortcuts.json"
  fi
  printf '%s' "$patched"
}

restore_linux_shortcuts() {
  local user_apps="\${HOME}/.local/share/applications"
  local restored=0
  for dir in "$user_apps" "\${HOME}/Desktop"; do
    [ -d "$dir" ] || continue
    for f in "$dir"/*.desktop; do
      [ -f "$f" ] && [ ! -L "$f" ] || continue
      if grep -q '^# orca-prism-shadow-of=' "$f"; then
        rm -f "$f"
        restored=$((restored + 1))
      elif grep -q -- '--remote-debugging-port=0' "$f"; then
        local tmp_f="\${f}.$$.tmp"
        sed -E 's/[[:space:]]+--remote-debugging-port=0//g' "$f" > "$tmp_f"
        mv "$tmp_f" "$f"
        restored=$((restored + 1))
      fi
    done
  done
  rm -f "\${PRISM_DIR}/.orca-patched-shortcuts.json"
  printf '%s' "$restored"
}

extract_embedded_payload() {
  local dst="$1"
  if [ -L "$dst" ]; then
    printf '[ERROR] Refusing symbolic link installDir: %s\\n' "$dst" >&2
    exit 1
  fi
  mkdir -p "$dst"
  if [ -n "$PAYLOAD_DIR_OVERRIDE" ] && [ -d "$PAYLOAD_DIR_OVERRIDE" ]; then
    cp -a "$PAYLOAD_DIR_OVERRIDE"/. "$dst"/
    return 0
  fi
  local line
  line="$(awk '/^__ORCA_PRISM_TARGZ_BELOW__$/ { print NR + 1; exit 0 }' "$0")"
  if [ -z "$line" ]; then
    printf '[ERROR] Embedded payload marker missing in %s\\n' "$0" >&2
    exit 1
  fi
  tail -n +"$line" "$0" | tar -xz -C "$dst"
}

prompt_approval() {
  local fp="$1"
  if [ "$APPROVE" -eq 1 ]; then return 0; fi
  if [ "$SILENT" -eq 1 ]; then return 1; fi
  if [ "$GUI_TOOL" = "zenity" ]; then
    zenity --question --title="Approve Orca Plugin" \\
      --text="Orca requires explicit approval to enable local.obsidian-prism.\\n\\nFingerprint: \${fp}\\n\\nApprove and activate now?" --width=460 2>/dev/null
    return $?
  elif [ "$GUI_TOOL" = "kdialog" ]; then
    kdialog --yesno "Orca requires explicit approval to enable local.obsidian-prism.\\nFingerprint: \${fp}\\n\\nApprove and activate now?" 2>/dev/null
    return $?
  elif [ -t 0 ]; then
    printf 'Approve Orca plugin local.obsidian-prism (%s)? [Y/n] ' "$fp"
    read -r ans || true
    case "\${ans:-y}" in [Yy]*|"") return 0 ;; *) return 1 ;; esac
  fi
  return 1
}

if [ "$MODE" = "uninstall" ]; then
  PLUGIN_STATUS="skipped"
  if [ "$SKIP_ORCA" -eq 0 ] && [ -n "$ORCA_CLI" ]; then
    if "$ORCA_CLI" plugin uninstall local.obsidian-prism --json >/dev/null 2>&1; then
      PLUGIN_STATUS="uninstalled"
    else
      PLUGIN_STATUS="not_installed_or_offline"
    fi
  fi
  if command -v node >/dev/null 2>&1 && [ -f "\${INSTALL_DIR}/packages/orca-prism-companion/src/index.mjs" ]; then
    node "\${INSTALL_DIR}/packages/orca-prism-companion/src/index.mjs" --teardown >/dev/null 2>&1 || true
  fi
  RESTORED=0
  if [ "$NO_SHORTCUTS" -eq 0 ]; then
    RESTORED="$(restore_linux_shortcuts)"
  fi
  rm -f "\${PRISM_DIR}/runtime-state.json"
  [ "$PURGE_DATA" -eq 1 ] && rm -f "\${PRISM_DIR}/config.json"
  if [ -d "$INSTALL_DIR" ] && [ ! -L "$INSTALL_DIR" ]; then
    rm -rf "$INSTALL_DIR"
  fi

  if [ "$SILENT" -eq 1 ] || [ -n "$OUT_FILE" ]; then
    write_out "{
  \\"ok\\": true,
  \\"mode\\": \\"uninstall\\",
  \\"installDir\\": \\"$(json_escape "$INSTALL_DIR")\\",
  \\"restoredShortcuts\\": \${RESTORED},
  \\"orcaPluginStatus\\": \\"\${PLUGIN_STATUS}\\"
}"
  else
    MSG="Obsidian Prism for Orca uninstalled (restored \${RESTORED} XDG shortcut(s))."
    if [ "$GUI_TOOL" = "zenity" ]; then zenity --info --title="Uninstalled" --text="$MSG" --width=420 2>/dev/null || true
    elif [ "$GUI_TOOL" = "kdialog" ]; then kdialog --msgbox "$MSG" 2>/dev/null || true
    else printf '[OK] %s\\n' "$MSG"; fi
  fi
  exit 0
fi

# Install / Update flow
CFG_FILE="\${PRISM_DIR}/config.json"
BEFORE_SHA="$(sha256_file "$CFG_FILE")"

extract_embedded_payload "$INSTALL_DIR"

PATCHED=0
if [ "$NO_SHORTCUTS" -eq 0 ]; then
  PATCHED="$(patch_linux_shortcuts)"
fi

AFTER_SHA="$(sha256_file "$CFG_FILE")"
if [ -n "$BEFORE_SHA" ] && [ "$BEFORE_SHA" != "$AFTER_SHA" ]; then
  printf '[ERROR] ~/.orca-prism/config.json SHA-256 changed unexpectedly!\\n' >&2
  exit 1
fi

PLUGIN_STATUS="skipped"
FP=""
if [ "$SKIP_ORCA" -eq 0 ]; then
  if [ -z "$ORCA_CLI" ]; then
    PLUGIN_STATUS="cli_not_found"
  else
    set +e
    OUT1="$("$ORCA_CLI" plugin install "$PLUGIN_DIR" --json 2>&1)"
    RC1=$?
    set -e
    if [ "$RC1" -eq 0 ]; then
      PLUGIN_STATUS="installed"
    else
      FP="$(printf '%s' "$OUT1" | grep -Eo 'ap1-[A-Za-z0-9_-]{4,}' | head -n 1 || true)"
      if [ -n "$FP" ] && { [ "$RC1" -eq 3 ] || printf '%s' "$OUT1" | grep -q 'approval_'; }; then
        if prompt_approval "$FP"; then
          if "$ORCA_CLI" plugin install "$PLUGIN_DIR" --approve "$FP" --json >/dev/null 2>&1; then
            PLUGIN_STATUS="installed"
          else
            PLUGIN_STATUS="install_failed"
          fi
        else
          PLUGIN_STATUS="approval_required"
        fi
      else
        PLUGIN_STATUS="host_unreachable"
      fi
    fi
  fi
fi

if [ "$SILENT" -eq 1 ] || [ -n "$OUT_FILE" ]; then
  FP_JSON="null"
  [ -n "$FP" ] && FP_JSON="\\"$(json_escape "$FP")\\""
  write_out "{
  \\"ok\\": true,
  \\"mode\\": \\"install\\",
  \\"installDir\\": \\"$(json_escape "$INSTALL_DIR")\\",
  \\"pluginDir\\": \\"$(json_escape "$PLUGIN_DIR")\\",
  \\"patchedShortcuts\\": \${PATCHED},
  \\"configPreserved\\": true,
  \\"orcaPluginStatus\\": \\"\${PLUGIN_STATUS}\\",
  \\"approvalFingerprint\\": \${FP_JSON}
}"
else
  MSG="Obsidian Prism for Orca deployed to \${INSTALL_DIR} (pluginStatus=\${PLUGIN_STATUS}, patchedShortcuts=\${PATCHED}). Restart Orca to activate 300Hz optics."
  if [ "$GUI_TOOL" = "zenity" ]; then zenity --info --title="Obsidian Prism Installed" --text="$MSG" --width=480 2>/dev/null || true
  elif [ "$GUI_TOOL" = "kdialog" ]; then kdialog --msgbox "$MSG" 2>/dev/null || true
  else printf '[OK] %s\\n' "$MSG"; fi
fi
exit 0
__ORCA_PRISM_TARGZ_BELOW__
`;
}

function generatePortableDesktopEntry() {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Obsidian Prism for Orca Setup',
    'Comment=Install or Uninstall Obsidian Prism for Orca (GPL-3.0-only)',
    'Exec=sh -c \'cd "$(dirname "$1")" && ./orca-obsidian-prism-installer.run\' sh %k',
    'Icon=obsidian-prism',
    'Terminal=false',
    'Categories=Development;Utility;',
    ''
  ].join('\n');
}

function generateLinuxReadme(version) {
  return [
    `Obsidian Prism for Orca v${version} — Linux Standalone Package (GPL-3.0-only)`,
    '=============================================================================',
    'Community Port: https://github.com/xiaoyu-996/orca-obsidian-prism',
    'Upstream:       https://github.com/RMvdesi/obsidian-prism (GPL-3.0-only)',
    'Host Target:    https://github.com/stablyai/orca (MIT)',
    '',
    'Zero Node.js required on target machine (dist/main.mjs is pre-built).',
    '',
    'Quick Usage:',
    '  ./orca-obsidian-prism-installer.run               # Launch GTK/Qt GUI dialog (or terminal installer)',
    '  ./orca-obsidian-prism-installer.run --silent -y   # Unattended install & plugin approval',
    '  ./orca-obsidian-prism-installer.run --status      # JSON status report',
    '  ./orca-obsidian-prism-installer.run --uninstall   # Cleanly uninstall & restore XDG .desktop files',
    ''
  ].join('\n');
}

export function buildLinuxInstaller({
  runOut = join(REPO_ROOT, 'dist', 'orca-obsidian-prism-installer.run'),
  tarOut = join(REPO_ROOT, 'dist', 'orca-obsidian-prism-linux-portable.tar.gz'),
  version = null,
  skipBuild = false
} = {}) {
  const { versionInfo, entries } = collectPrebuiltPayloadEntries({ repoRoot: REPO_ROOT, version, skipBuild });

  // 1. Build embedded payload.tar.gz & single-file self-extracting .run
  const payloadTarGz = buildTarGzBuffer(entries);
  const headerBuf = Buffer.from(generateLinuxRunnerScript(versionInfo.version), 'utf8');
  const runBuf = Buffer.concat([headerBuf, payloadTarGz]);

  const resolvedRun = resolve(runOut);
  mkdirSync(dirname(resolvedRun), { recursive: true });
  writeFileSync(resolvedRun, runBuf, { mode: 0o755 });
  try { chmodSync(resolvedRun, 0o755); } catch {}

  // 2. Build portable .tar.gz containing the .run binary, helper wrappers, .desktop launcher & icon
  const rootPrefix = 'orca-obsidian-prism-linux';
  const portableEntries = [
    { name: `${rootPrefix}/orca-obsidian-prism-installer.run`, data: runBuf, mode: 0o755 },
    {
      name: `${rootPrefix}/install.sh`,
      data: '#!/usr/bin/env bash\nset -euo pipefail\nDIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\nexec "$DIR/orca-obsidian-prism-installer.run" --install "$@"\n',
      mode: 0o755
    },
    {
      name: `${rootPrefix}/uninstall.sh`,
      data: '#!/usr/bin/env bash\nset -euo pipefail\nDIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\nexec "$DIR/orca-obsidian-prism-installer.run" --uninstall "$@"\n',
      mode: 0o755
    },
    {
      name: `${rootPrefix}/status.sh`,
      data: '#!/usr/bin/env bash\nset -euo pipefail\nDIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\nexec "$DIR/orca-obsidian-prism-installer.run" --status "$@"\n',
      mode: 0o755
    },
    { name: `${rootPrefix}/Orca-Obsidian-Prism-Setup.desktop`, data: generatePortableDesktopEntry(), mode: 0o755 },
    { name: `${rootPrefix}/obsidian-prism.png`, data: renderPrismEmblemPng(256), mode: 0o644 },
    { name: `${rootPrefix}/README-LINUX.txt`, data: generateLinuxReadme(versionInfo.version), mode: 0o644 }
  ];
  const portableTarGz = buildTarGzBuffer(portableEntries);
  const resolvedTar = resolve(tarOut);
  mkdirSync(dirname(resolvedTar), { recursive: true });
  writeFileSync(resolvedTar, portableTarGz);

  return {
    ok: true,
    runPath: resolvedRun,
    runSizeBytes: statSync(resolvedRun).size,
    tarPath: resolvedTar,
    tarSizeBytes: statSync(resolvedTar).size,
    fileCount: entries.length,
    version: versionInfo.version
  };
}

if (process.argv[1] && resolve(process.argv[1]) === MODULE_FILE) {
  const args = process.argv.slice(2);
  let runOut = join(REPO_ROOT, 'dist', 'orca-obsidian-prism-installer.run');
  let tarOut = join(REPO_ROOT, 'dist', 'orca-obsidian-prism-linux-portable.tar.gz');
  let ver = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--run-out' && args[i + 1]) runOut = resolve(args[++i]);
    else if ((args[i] === '--out' || args[i] === '--tar-out') && args[i + 1]) tarOut = resolve(args[++i]);
    else if (args[i] === '--version' && args[i + 1]) ver = args[++i];
  }
  const res = buildLinuxInstaller({ runOut, tarOut, version: ver });
  process.stdout.write(
    `[build-linux-installer] OK ->\n` +
      `  .run:    ${res.runPath} (${(res.runSizeBytes / 1024).toFixed(1)} KB)\n` +
      `  .tar.gz: ${res.tarPath} (${(res.tarSizeBytes / 1024).toFixed(1)} KB, ${res.fileCount} files, v${res.version})\n`
  );
}
