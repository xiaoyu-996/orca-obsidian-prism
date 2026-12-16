# Third-Party Open Source Notices & Upstream Credits

> **Non-Affiliation & Trademark Disclaimer**
>
> **`orca-obsidian-prism` (`https://github.com/xiaoyu-996/orca-obsidian-prism`) is an independent, unofficial community port of [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) for [Orca](https://github.com/stablyai/orca).**
> It is **not affiliated with or endorsed by** RMvdesi, Lovecast Inc. / Stably AI (Orca), or Google LLC (Antigravity). All product names and trademarks are referenced strictly for descriptive attribution and compatibility purposes.

---

## 0. Primary Upstream Source & Derivative License (GPL-3.0-only)

### 0.1 `RMvdesi/obsidian-prism` (Original Plugin Source)
- **Repository**: <https://github.com/RMvdesi/obsidian-prism>
- **Baseline Referenced**: `v1.1.0-beta.5` (commit `41c4070`)
- **Copyright**: `Copyright (C) 2026 RMvdesi`
- **License**: **GNU General Public License v3.0 (`GPL-3.0-only`)** with Section 7 attribution & non-endorsement conditions (see [`LICENSE`](./LICENSE) and [`NOTICE`](./NOTICE))
- **Scope in this Repository**: Primary upstream design, optical UI palette/surface system, 300Hz WebGL2 aurora & horizon ripple concepts, 1D shallow-water context vial, pixel mascot rig & 18-entry Bond Codex grammar, dual-mode thought translator architecture, and periodic launcher design adapted to Orca in `packages/prism-shared`, `packages/orca-plugin-prism`, and `packages/orca-prism-companion`. Original Antigravity-specific source code is **not** included in this repository.

### 0.2 `RMvdesi/prism-periodic-console`
- **Repository**: <https://github.com/RMvdesi/prism-periodic-console>
- **Copyright**: `Copyright (C) 2026 RMvdesi`
- **License**: `GPL-3.0`
- **Scope in this Repository**: Periodic-table model/agent launcher design lineage adapted in `packages/orca-prism-companion/src/widgets/periodic-launcher-orca.mjs`.

---

## 1. Target Host Platform Reference (MIT License — No Host Source Redistributed)

### 1.1 `stablyai/orca` (Orca)
- **Repository**: <https://github.com/stablyai/orca>
- **Compatibility Reference**: `v1.4.300+` (verified against upstream commit `bf4af7eb`)
- **Copyright**: `Copyright (c) 2026 Lovecast Inc.`
- **License**: MIT License
- **Scope in this Repository**: Target desktop workbench plugin manifest (`manifestVersion: 2`), 78 official app theme CSS token contracts, 22 terminal theme color keys, custom editor API, and semantic DOM/CSS contract verification (`packages/orca-prism-companion/src/contracts.mjs`, `scripts/check-orca-contracts.mjs`). **Zero Orca source code is bundled or redistributed in this repository.**

---

## 2. Preserved Upstream MIT Open-Source Credits (from Obsidian Prism)

In accordance with `RMvdesi/obsidian-prism`'s `NOTICE` and `THIRD_PARTY_NOTICES.md`, the following upstream projects credited by Obsidian Prism are preserved in full below:

### 2.1 `0DNANCY/agy-claude-style`
- **Repository**: <https://github.com/0DNANCY/agy-claude-style>
- **Copyright**: `Copyright (c) 2026 0DNANCY`
- **Original License**: MIT License
- **Upstream Role**: Optical UI theme foundation, 4-tier spring choreography base, WebGL2 horizon glow & character matrix ripple field, pixel mascot rig foundation, and zero-dependency bundle compiler lineage.

### 2.2 `ATtacK030130/antigrative-dashboard` (`v0.9.1`)
- **Repository**: <https://github.com/ATtacK030130/antigrative-dashboard>
- **Copyright**: `Copyright (c) 2026 AG Pulse contributors`
- **Original License**: MIT License
- **Upstream Role**: Live token throughput, cache hit rate telemetry, context window estimation, and dual-window (`5h` / weekly) quota visualization lineage.

### 2.3 `LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider`
- **Repository**: <https://github.com/LLYSH-HANNARI/antigravity-Codex-Claude-effort-slider>
- **Copyright**: `Copyright (c) 2026 月上寒 (LLYSH-HANNARI)`
- **Original License**: MIT License
- **Upstream Role**: Interactive reasoning effort slider concept inside model/agent controls.

### 2.4 `yiheng8023/antigravity-chinese` (`v3.3.63`)
- **Repository**: <https://github.com/yiheng8023/antigravity-chinese>
- **Copyright**: `Copyright (c) 2026 Antigravity Chinese Localization Contributors`
- **Original License**: MIT License
- **Upstream Role**: Chinese localization dictionary and DOM localization reference lineage in upstream Obsidian Prism.

### 2.5 `wp3171216237/dsh-TUI` (`assets/deepy`)
- **Repository**: <https://github.com/wp3171216237/dsh-TUI>
- **Copyright**: `Copyright (c) 2026 chimney (@wp3171216237)`
- **Original License**: MIT License
- **Upstream Role**: Deepy pixel whale visual palette & water-spout animation inspiration in upstream Obsidian Prism.

---

## 3. Additional Upstream Design Inspirations

- **`Nwflower/dsh-claude-style`** (<https://github.com/Nwflower/dsh-claude-style>) — Studio-style minimalist typography, clean composer framing, and warm editorial surface aesthetics.
- **`Microqian2th/dsh-codex-effort-slider`** (<https://github.com/Microqian2th/dsh-codex-effort-slider>) — Starfield energy track, hysteresis detent snapping, and continuous damped motion curves for reasoning effort controls.
- **`mobius/dsh-performance-slider`** (<https://github.com/mobius/dsh-performance-slider>) — Interactive performance tier slider concepts and visual feedback patterns.
- **`claudenoshujin/claude-web`** (by `lulu`, <https://github.com/claudenoshujin/claude-web>) — Mascot Pile & Micro-Ecology interaction inspiration.

---

## 4. Preserved MIT License Texts

```text
MIT License

Copyright (c) 2026 Lovecast Inc. (stablyai/orca — compatibility target reference)
Copyright (c) 2026 0DNANCY (agy-claude-style)
Copyright (c) 2026 AG Pulse contributors (antigrative-dashboard)
Copyright (c) 2026 月上寒 / LLYSH-HANNARI (antigravity-Codex-Claude-effort-slider)
Copyright (c) 2026 Antigravity Chinese Localization Contributors (yiheng8023/antigravity-chinese)
Copyright (c) 2026 chimney / @wp3171216237 (dsh-TUI / Deepy mascot reference)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
