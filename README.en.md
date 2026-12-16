<div align="center">

<img src="packages/orca-plugin-prism/assets/icon.png" width="96" height="96" alt="Obsidian Prism for Orca Emblem" />

# Obsidian Prism for Orca (`orca-obsidian-prism`)

**Unofficial Community Port of Obsidian Prism for Orca — Zero-Dependency Dual-Track Optical UI, 78-Token Dynamic Palettes & Multi-Agent Workbench Suite**

[简体中文](./README.md) | **English (Current)**

<p>
  <img src="https://img.shields.io/badge/Version-1.1.0-0f172a?style=flat-square" alt="Version 1.1.0" />
  <img src="https://img.shields.io/badge/Orca-%3E%3D1.4.300-6366f1?style=flat-square" alt="Orca >= 1.4.300" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.0.0-22c55e?style=flat-square" alt="Node.js >= 22" />
  <img src="https://img.shields.io/badge/Runtime%20Deps-0-0ea5e9?style=flat-square" alt="Zero Runtime Dependencies" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-GPL--3.0--only-2563eb?style=flat-square" alt="License: GPL-3.0-only" /></a>
  <a href="./NOTICE"><img src="https://img.shields.io/badge/Attribution-NOTICE-8b5cf6?style=flat-square" alt="Attribution Notice" /></a>
</p>

</div>

---

> **Upstream Attribution & Non-Affiliation Disclaimer**
>
> - **Primary Upstream Project**: This repository is an independent, unofficial community port of [**RMvdesi/obsidian-prism**](https://github.com/RMvdesi/obsidian-prism) (Author: **RMvdesi**, baseline `v1.1.0-beta.5` / `41c4070`, License: `GPL-3.0-only`) and [**RMvdesi/prism-periodic-console**](https://github.com/RMvdesi/prism-periodic-console) adapted for Orca.
> - **Target Host Platform**: Built for [**stablyai/orca**](https://github.com/stablyai/orca) (Copyright (c) 2026 Lovecast Inc., MIT License, `v1.4.300+`).
> - **Repository Scope**: This repository contains **only the Orca port source code** (`packages/`, `scripts/check-orca-contracts.mjs`, `tools/install-orca-plugin.mjs`, `test/orca-port/`). It does **not** redistribute Orca source code or the original Antigravity `obsidian-prism` plugin code.
> - **Non-Endorsement**: This project is **not** an official release of RMvdesi, Lovecast Inc. / Stably AI (Orca), or Google LLC (Antigravity). See [`NOTICE`](./NOTICE) and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) for full legal notices and upstream credits.

---

## Architecture & Highlights

### Track A — Orca Manifest v2 Plugin (`packages/orca-plugin-prism`)
- **78 Official App Theme Tokens + 22 Terminal Keys**: Full strict-hex coverage across 5 app themes (`obsidian`, `warm`, `crystal`, `alabaster`, `obsidian-aurora`) and 4 terminal themes.
- **26-Agent Dynamic Accent System**: Automatically maps active agents (Claude, Codex, Gemini, Antigravity, Kimi, Qwen, DeepSeek, Grok, Cursor, Copilot, and more) to coordinated optical accent tokens.
- **Prism Control Center Panel (`panels/prism-dock.html`)**: Offline CSP-clean sidebar panel with `Ultra` / `Focus` / `Eco` scene presets, theme/optics controls, thought-translator settings, 18-entry Mascot Bond Codex, and JSON backup/restore.
- **Prompt Framing Hooks & Telemetry**: `agent.prompt.before` / `agent.launch.before` hooks (`Pure` / `Spark` / `Architect`) and live status-bar multi-agent telemetry.
- **Omni Custom Editors**: Built-in **Omni Tabular** (`.jsonl`, `.tsv`, `.csv`) and **Omni SVG** (`.svg`) editors.
- **Native `.codex-pet` Bundles**: Procedural pure-Node PNG generator producing 4 pixel companions (`aurora-cat`, `clawd-crab`, `nebula-wolf`, `prism-dog`).

### Track B — Optional Zero-Port CDP Optical Companion (`packages/orca-prism-companion`)
- **Zero `app.asar` Modification & Zero Open Ports**: Discovers Orca's local `DevToolsActivePort`, enforces a strict CDP method allowlist, and communicates over `Runtime.addBinding` without opening any local HTTP/WebSocket listener port.
- **6 Optical Channels (`src/optics/`)**: `glass-skin`, `webgl-aurora` (0fps VRAM reclaim when hidden), `landing-ripple`, `rim-refraction`, `stream-ink` (zero-reflow `CSS.highlights`), and `smooth-caret`.
- **4 Shadow DOM Widgets (`src/widgets/`)**:
  - **1D Shallow-Water Context Vial** (`vial-physics-orca`) with Prompt Cache TTL urgency & Context Guard shield
  - **11-Locale Thought Translator** (`thought-translator-orca`) with L1+L2 0ms cache and code/path preservation
  - **Pixel Mascot Tavern** (`mascot-tavern-orca`) with 5-tier stacking physics, pet encounters, 11 day/night habitat props, 9 `/slash` theaters, and 18-entry Bond Codex
  - **Periodic Agent Launcher** (`periodic-launcher-orca`) with live agent badges and effort crystal
- **Cross-Platform Lossless Shortcut Patcher (`src/orca-shortcuts.mjs`)**: Pure-Node roundtrip patching & restoration for Windows `.lnk`, Linux XDG `.desktop` user shadows, and macOS `.command` launchers.

---

## Quick Start

### Option 0: Standalone Native Installers (Zero Node.js Required — Recommended)

Download the pre-built native GUI installer for your platform from [**GitHub Releases**](https://github.com/xiaoyu-996/orca-obsidian-prism/releases/latest) (`dist/main.mjs` and all themes/assets are pre-bundled inside; **no Node.js or Git required** on your machine):

| Platform | Release Asset | Usage |
| :--- | :--- | :--- |
| **Windows 10 / 11 (`x64`)** | `orca-obsidian-prism-setup.exe` | Double-click for the native WinForms GUI installer/uninstaller (`asInvoker`, no UAC admin prompt; also supports `--silent`, `--uninstall`, `--status`, `--yes`) |
| **macOS 11+ (`Universal`: Apple Silicon + Intel)** | `Orca-Obsidian-Prism-macOS-universal.dmg` | Mount the DMG and open **`Obsidian Prism for Orca.app`** native Cocoa installer/uninstaller |
| **Linux (`x86_64 / arm64`)** | `orca-obsidian-prism-installer.run` / `orca-obsidian-prism-linux-portable.tar.gz` | Run `chmod +x orca-obsidian-prism-installer.run && ./orca-obsidian-prism-installer.run` (opens GTK `zenity` / KDE `kdialog` GUI dialog on desktop or interactive TUI in terminal; rootless XDG `.desktop` shadow support) |

> Build native installers from source: `npm run build:win`, `npm run build:macos`, `npm run build:linux`.

### Script / Source Requirements
- **Node.js `>= 22.0.0`** (only needed for script/source installs; zero runtime npm dependencies — no `npm install` needed)
- **Orca `>= 1.4.300`**

### Option 1: One-Click Installer (Recommended)

Automatically clones or updates this repository into `~/.orca-prism/repo` (falls back to archive download if `git` is unavailable), builds `dist/main.mjs`, losslessly patches Orca shortcuts with `--remote-debugging-port=0` for Track B 300Hz optics, and registers the plugin via `orca plugin install` (prompting for explicit approval of the plugin fingerprint, or showing folder-import instructions if Orca is not running):

- **Windows (PowerShell one-liner)**:
  ```powershell
  irm https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.ps1 | iex
  ```
- **macOS / Linux (one-liner)**:
  ```bash
  curl -fsSL https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.sh | bash
  # Pass flags (e.g. --yes or --no-shortcuts):
  curl -fsSL https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.sh | bash -s -- --yes
  ```
- **From a local clone / ZIP**:
  - Windows: double-click **`install.cmd`**, or run `.\install.ps1`
  - macOS / Linux: run `./install.sh`

Restart Orca from your patched shortcut after installing to activate the Track B 300Hz optical companion.

### Option 2: Manual Clone & Install

```bash
git clone https://github.com/xiaoyu-996/orca-obsidian-prism.git
cd orca-obsidian-prism

# Build, patch shortcuts & register plugin with Orca
npm run orca:install

# Or build Track A only (then add packages/orca-plugin-prism via Orca -> Add plugin -> From a folder...)
npm run build

# Check bundle, shortcut & CDP status
npm run orca:status
```

### Uninstall

```powershell
# Windows:
.\install.ps1 -Uninstall
```

```bash
# macOS / Linux or inside repo:
./install.sh --uninstall
# Or:
npm run orca:uninstall
# Also purge ~/.orca-prism/config.json:
node tools/install-orca-plugin.mjs --uninstall --unregister-orca --purge-data
```

---

## Verification & Tests

```bash
npm test                # Builds dist/main.mjs and runs all 29 unit, gate & mock-CDP E2E tests
npm run orca:contracts  # Checks selector hygiene (0 `:has(`) and validates against optional local orca-upstream/
```

---

## Upstream Credits & License

- **Original Plugin**: [`RMvdesi/obsidian-prism`](https://github.com/RMvdesi/obsidian-prism) (Copyright (C) 2026 RMvdesi, `GPL-3.0-only`) & [`RMvdesi/prism-periodic-console`](https://github.com/RMvdesi/prism-periodic-console)
- **Host Platform Target**: [`stablyai/orca`](https://github.com/stablyai/orca) (Copyright (c) 2026 Lovecast Inc., `MIT License` — zero Orca source code included)
- **Preserved MIT Upstream Credits**: `0DNANCY/agy-claude-style`, `ATtacK030130/antigrative-dashboard`, `LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`, `yiheng8023/antigravity-chinese`, `wp3171216237/dsh-TUI`, plus design inspirations listed in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

Licensed under **GNU General Public License v3.0 (`GPL-3.0-only`)**. See [`LICENSE`](./LICENSE) and [`NOTICE`](./NOTICE).
