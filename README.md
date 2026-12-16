<div align="center">

<img src="packages/orca-plugin-prism/assets/icon.png" width="96" height="96" alt="Obsidian Prism for Orca Emblem" />

# Obsidian Prism for Orca (`orca-obsidian-prism`)

**黑曜棱镜（Obsidian Prism）的 Orca 社区移植版 —— 零外部依赖的双轨光学 UI、78-Token 动态配色与多 Agent 交互套件**

**简体中文 (当前)** | [English](./README.en.md)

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

> **来源说明与非官方免责声明**
>
> - **原插件项目（上游主体）**：本项目是基于 [**RMvdesi/obsidian-prism**](https://github.com/RMvdesi/obsidian-prism)（作者：**RMvdesi**，基线 `v1.1.0-beta.5` / `41c4070`，协议：`GPL-3.0-only`）及 [**RMvdesi/prism-periodic-console**](https://github.com/RMvdesi/prism-periodic-console) 的理念、设计语言与交互体验独立移植的 **Orca 社区版**。
> - **目标宿主平台**：面向 [**stablyai/orca**](https://github.com/stablyai/orca)（Copyright (c) 2026 Lovecast Inc.，MIT License，`v1.4.300+`）插件规范与语义 DOM/CSS 契约构建。
> - **仓库范围说明**：本仓库**仅包含 Orca 移植版核心代码**（`packages/`、`scripts/check-orca-contracts.mjs`、`tools/install-orca-plugin.mjs`、`test/orca-port/`），**不包含** `orca` 宿主源码，亦**不包含**原版 Antigravity `obsidian-prism` 插件源码。
> - **非官方声明**：本项目为独立社区移植作品，**并非** RMvdesi、Lovecast Inc. / Stably AI（Orca）或 Google LLC（Antigravity）官方发行版，亦无任何隶属或背书关系。完整版权与上游开源致谢请查阅 [`NOTICE`](./NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)。

---

## 核心特性

### Track A：Orca 官方插件规范层 (`packages/orca-plugin-prism`)
- **78-Token 应用主题 + 22-Key 终端配色**：完整覆盖 Orca 官方 78 个活跃 CSS 变量与 22 个终端色键，提供 5 套应用主题（`obsidian` 深空黑曜、`warm` 暖岩深境、`crystal` 白昼冷晶、`alabaster` 暖白画册、`obsidian-aurora` 极光深空）与 4 套终端主题。
- **26+ Agent 智能感知配色（Agent-Aware Accents）**：自动识别 Claude、Codex、Gemini、Antigravity、Kimi、Qwen、DeepSeek、Grok、Cursor、Copilot 等多 Agent 家族并动态同步强调色。
- **Prism Control Center 侧边面板**：严格遵循无外网 CSP 规范的内置控制中心（`panels/prism-dock.html`），支持场景预设切换（`Ultra` / `Focus` / `Eco`）、配色与光效调控、思考链翻译配置、萌宠羁绊图鉴与配置导入导出。
- **Prompt Framing Hooks 与状态栏遥测**：支持 `agent.prompt.before` / `agent.launch.before` 钩子（`Pure` / `Spark` / `Architect` 提示词框架）与实时状态栏多 Agent 遥测。
- **Omni 自定义编辑器**：内置 **Omni Tabular**（`.jsonl` / `.tsv` / `.csv`）与 **Omni SVG**（`.svg`）自定义预览与检视器。
- **原生 `.codex-pet` 精灵包**：通过纯 Node PNG 编码器生成 4 套原生像素宠（`aurora-cat`、`clawd-crab`、`nebula-wolf`、`prism-dog`）。

### Track B：零侵入、零端口 CDP 光学伴侣 (`packages/orca-prism-companion`)
- **零 `app.asar` 修改 & 零监听端口**：通过 `DevToolsActivePort` 自动发现本地 CDP 端点，严格校验 CDP 方法白名单，使用 `Runtime.addBinding`（`__orcaPrismSetting` / `__orcaPrismThought` / `__orcaPrismAction`）实现双向通信，不在本机额外开放 HTTP/WebSocket 监听端口。
- **6 通道 300Hz 光学引擎（`src/optics/`）**：
  - `glass-skin`：毛玻璃表面与对话容器光学皮肤
  - `webgl-aurora`：WebGL2 极光氛围背景（窗口隐藏/失焦自动 0fps 回收显存）
  - `landing-ripple`：主页地平线光纹与点击交互视线响应
  - `rim-refraction`：近场边缘色散折射与发送起飞光波
  - `stream-ink`：基于 `CSS.highlights` 的零重排流式文字渐显
  - `smooth-caret`：弹簧阻尼丝滑光标
- **4 大 Shadow DOM 交互挂件（`src/widgets/`）**：
  - **1D 浅水波上下文能量瓶 (`vial-physics-orca`)**：浅水波物理模拟、Prompt Cache TTL 紧急度提示与 Context Guard 护盾
  - **多语种思考链翻译 (`thought-translator-orca`)**：支持 11 种目标语言、L1+L2 0ms 瞬时缓存、代码块与 `file:line` 路径无损保护、Orca 工具动词本地化
  - **像素萌宠酒馆 (`mascot-tavern-orca`)**：5 层拖拽堆叠物理、重力落座、跨宠偶遇互动、昼夜 11 套栖息地道具、9 种 `/slash` 互动小剧场与 18 项羁绊图鉴（Bond Codex）
  - **周期表 Agent 启动器 (`periodic-launcher-orca`)**：元素周期表风格多 Agent 快捷启动器与推理深度晶柱
- **跨平台无损快捷方式修补 (`src/orca-shortcuts.mjs`)**：纯 Node 二进制解析/回写 Windows `.lnk`、Linux XDG `.desktop` 用户影分身、macOS `.command` 启动脚本，支持一键完整还原。

---

## 仓库结构

```text
orca-obsidian-prism/
├── installer/
│   ├── win/                     # Windows 原生 WinForms C# 图形/静默安装器源码（asInvoker 清单 + 无损 .lnk 修补）
│   └── macos/                   # macOS Universal Swift AppKit 原生 .app 图形/静默安装器源码
├── install.ps1                  # Windows 一键脚本安装器（支持 irm | iex 远程直装）
├── install.cmd                  # Windows 本地双击脚本安装入口
├── install.sh                   # macOS / Linux 一键脚本安装器（支持 curl | bash 远程直装）
├── packages/
│   ├── prism-shared/            # L0 共享配置 Schema、78-Token 调色板、26-Agent 配色、萌宠图谱与羁绊核心
│   ├── orca-plugin-prism/       # Track A：Orca Manifest v2 Trusted-Worker 插件、控制面板、主题、自定义编辑器与纯 Node 构建器
│   └── orca-prism-companion/    # Track B：零端口 CDP 光学伴侣、6 光学通道、4 Shadow DOM 挂件、跨平台快捷方式修补器与 DOM/CSS 契约
├── scripts/
│   ├── installer-packaging.mjs  # 纯 Node 零依赖 .ico / .icns / PKZIP / POSIX ustar .tar.gz 打包内核
│   ├── build-win-installer.mjs  # Windows 独立安装程序（orca-obsidian-prism-setup.exe）构建器
│   ├── build-macos-installer.mjs# macOS Universal .app & .dmg 安装镜像构建器
│   ├── build-linux-installer.mjs# Linux 自解压 .run 图形/终端安装程序与便携 .tar.gz 构建器
│   └── check-orca-contracts.mjs # Orca v1.4.x 语义 DOM/CSS 契约静态校验与选择器卫生门禁（0 `:has(`）
├── tools/
│   └── install-orca-plugin.mjs  # 纯 Node 安装/卸载/Orca 插件注册/状态诊断 CLI（安装前后 SHA-256 保护用户 config.json）
├── test/
│   └── orca-port/               # 全链路自动化测试（含三端原生安装器回环测试、快捷方式往返、Mock CDP E2E 与预算门禁）
├── LICENSE                      # GNU General Public License v3.0 (GPL-3.0-only) 原文
├── NOTICE                       # 上游来源标注、移植改动说明与 GPL-3.0 Section 7 法律声明
└── THIRD_PARTY_NOTICES.md       # 完整第三方与上游开源项目致谢及 MIT 许可原文
```

---

## 快速开始

### 方式零：下载独立原生安装包（免预装 Node.js，推荐普通用户）

前往 [**GitHub Releases**](https://github.com/xiaoyu-996/orca-obsidian-prism/releases/latest) 直接下载对应系统的独立图形化安装程序（安装包内已预构建好 `dist/main.mjs` 与全部主题/精灵资源，目标机器**无需安装 Node.js 或 Git**）：

| 平台 | 安装包文件 | 使用说明 |
| :--- | :--- | :--- |
| **Windows 10 / 11 (`x64`)** | `orca-obsidian-prism-setup.exe` | 双击打开原生图形安装器（支持一键安装/升级、快捷方式无损修补、Orca 插件指纹授权弹窗、一键启动 Orca、一键卸载还原；亦支持 `--silent` / `--uninstall` / `--status`） |
| **macOS 11+ (`Universal`: Apple Silicon + Intel)** | `Orca-Obsidian-Prism-macOS-universal.dmg` | 打开 DMG 运行 **`Obsidian Prism for Orca.app`** 原生 Cocoa 安装器（自动部署插件、生成 `~/Applications/Orca Prism.app` 光学启动器并注册插件） |
| **Linux (`x86_64 / arm64`)** | `orca-obsidian-prism-installer.run` / `orca-obsidian-prism-linux-portable.tar.gz` | 执行 `chmod +x orca-obsidian-prism-installer.run && ./orca-obsidian-prism-installer.run`（桌面环境下自动弹出 GTK `zenity` / KDE `kdialog` 图形窗口，终端环境下自动切换交互式 TUI，免 `sudo` 配置 `~/.local/share/applications` XDG 启动器影分身） |

> 本地自行构建独立安装包：`npm run build:win`（Windows `.exe`）、`npm run build:macos`（macOS Universal `.dmg`）、`npm run build:linux`（Linux `.run` + `.tar.gz`）。

### 脚本安装环境要求
- **Node.js `>= 22.0.0`**（仅命令行脚本安装或源码构建时需要；零外部 `npm` 运行期依赖，无需 `npm install`）
- **Orca `>= 1.4.300`**（[stablyai/orca](https://github.com/stablyai/orca)）

### 方式一：一键安装脚本（推荐）

脚本会自动拉取/更新本仓库至 `~/.orca-prism/repo`（无 `git` 时自动降级下载压缩包）、构建 `dist/main.mjs`、无损修补 Orca 快捷方式（追加 `--remote-debugging-port=0` 启用 Track B 300Hz 光学层），并调用本机 `orca plugin install` 完成校验与插件注册（首次授权会展示权限清单并请求确认，未检测到运行中的 Orca 时自动给出文件夹添加指引）：

- **Windows（PowerShell 一行远程直装）**：
  ```powershell
  irm https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.ps1 | iex
  ```
  > 如需自动确认插件授权指纹：` $env:ORCA_PRISM_YES='1'; irm https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.ps1 | iex `
- **macOS / Linux（一行远程直装）**：
  ```bash
  curl -fsSL https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.sh | bash
  ```
  > 传递参数示例（自动确认授权或仅安装 Track A）：`curl -fsSL https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.sh | bash -s -- --yes`
- **本地克隆 / 下载 ZIP 后直接运行**：
  - Windows：直接双击根目录的 **`install.cmd`**，或在终端运行 `.\install.ps1`
  - macOS / Linux：运行 `chmod +x install.sh && ./install.sh`

完成后关闭 Orca 并通过已修补的快捷方式重新启动 Orca，即可激活完整双轨体验（Track A 主题/侧边面板/编辑器 + Track B 300Hz 光学引擎）。

### 方式二：手动克隆与安装

```bash
git clone https://github.com/xiaoyu-996/orca-obsidian-prism.git
cd orca-obsidian-prism

# 一键构建、修补快捷方式并向 Orca 注册插件
npm run orca:install

# 仅构建 Track A（随后在 Orca 中通过 Add plugin -> From a folder... 选择 packages/orca-plugin-prism）
npm run build

# 查看构建、快捷方式修补与 CDP 状态
npm run orca:status
```

### 一键卸载与还原

```powershell
# Windows（PowerShell）
.\install.ps1 -Uninstall
# 或远程卸载：
$env:ORCA_PRISM_UNINSTALL='1'; irm https://raw.githubusercontent.com/xiaoyu-996/orca-obsidian-prism/main/install.ps1 | iex
```

```bash
# macOS / Linux 或任意平台仓库目录内：
./install.sh --uninstall
# 或：
npm run orca:uninstall

# 若需一并清除 ~/.orca-prism/config.json 个人配置：
node tools/install-orca-plugin.mjs --uninstall --unregister-orca --purge-data
```

---

## 开发与验证命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run build` / `npm run orca:build` | 运行纯 Node 构建器，生成 `packages/orca-plugin-prism/dist/main.mjs` 与主题/图标/精灵资源 |
| `npm test` / `npm run orca:test` | 自动构建并运行全部 29 项单元测试、预算门禁（单模块 `<=800` 行 / `<=40KB`、0 `:has(`）与 Mock CDP E2E 测试 |
| `npm run orca:contracts` | 运行选择器卫生检查；若本地检出了 `orca-upstream/`，同步校验 23 个 CSS Token 与 34 个 DOM 契约 |
| `npm run orca:validate` | 调用本机 `orca` CLI 执行插件清单验证与检查 |
| `npm run orca:companion:check` | 离线干跑检查 Track B 光学包编译确定性与语法 |
| `npm run orca:companion:once` / `npm run orca:companion` | 独立 CLI 单次挂载或常驻守护挂载 Track B 光学引擎 |
| `npm run orca:companion:remove` | 立即从当前 Orca 窗口干净卸载 Track B 光学层与所有挂件 |

---

## 来源标注与致谢

本项目严格遵循上游开源协议，衷心感谢以下开源项目与作者：

| 项目 | 作者 / 维护方 | 协议 | 说明 |
| :--- | :--- | :--- | :--- |
| [**RMvdesi/obsidian-prism**](https://github.com/RMvdesi/obsidian-prism) | **RMvdesi** | `GPL-3.0-only` | **原插件核心来源**（基于 `v1.1.0-beta.5` / `41c4070` 移植至 Orca） |
| [**RMvdesi/prism-periodic-console**](https://github.com/RMvdesi/prism-periodic-console) | **RMvdesi** | `GPL-3.0` | 周期表交互控制台设计来源 |
| [**stablyai/orca**](https://github.com/stablyai/orca) | **Lovecast Inc. (Stably AI)** | `MIT` | 目标宿主平台与插件规范参考（零源码打包入仓） |
| [**0DNANCY/agy-claude-style**](https://github.com/0DNANCY/agy-claude-style) | 0DNANCY | `MIT` | 上游光学主题、弹簧动效与 WebGL2 地平线光效脉络 |
| [**ATtacK030130/antigrative-dashboard**](https://github.com/ATtacK030130/antigrative-dashboard) | AG Pulse contributors | `MIT` | 上游上下文遥测、缓存命中率与双窗口配额脉络 |
| [**LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider**](https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider) | 月上寒 / LLYSH-HANNARI | `MIT` | 上游推理深度滑块交互脉络 |
| [**yiheng8023/antigravity-chinese**](https://github.com/yiheng8023/antigravity-chinese) | Antigravity Chinese Contributors | `MIT` | 上游中文化参考脉络 |
| [**wp3171216237/dsh-TUI**](https://github.com/wp3171216237/dsh-TUI) | chimney (`@wp3171216237`) | `MIT` | Deepy 像素鲸鱼配色与交互灵感 |

另致谢上游设计灵感来源：`Nwflower/dsh-claude-style`、`Microqian2th/dsh-codex-effort-slider`、`mobius/dsh-performance-slider`、`claudenoshujin/claude-web`。详见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)。

---

## 开源协议

根据原项目 `RMvdesi/obsidian-prism` 的 **GNU General Public License v3.0 (`GPL-3.0-only`)** 及其 Section 7 署名与非背书条款，本移植仓库整体以 **`GPL-3.0-only`** 协议开源。二次分发或衍生作品必须继续以 GPL-3.0 开源，并完整保留 [`LICENSE`](./LICENSE)、[`NOTICE`](./NOTICE) 与 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) 中的原作者及上游致谢信息。
