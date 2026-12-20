# STLA-TDM Fluidity & Interaction Specification

This document records the STLA-TDM fluidity, motion, material, and rendering-performance upgrade plan (exported `2026-12-17 17:21:33`, 20/20 items decided: 15 Ultimate `C`, 5 Recommended `B`, 0 Retained `A`, 0 Pending).

The [Phase 6 gate](POLISH-PLAN.md) updates FL-006 and the previous login, breadcrumb, hover and locale timings. New route content settles over 170 ms. Keep the workspace frame visible across page changes.

## Authority and Precedence (Updated 2026-12-17)

Production implementation strictly follows this precedence order:

1. **Current production application** (`web/src/`): authoritative for layout, page structure, spacing, sizing, typography, icons, colors, radii, information density, bilingual copy, permissions, and business logic.
2. **Confirmed FL selections** (`FL-001` to `FL-020` below) and developer confirmations.
3. **Phase 3 interactive prototypes** ([Fluidity Experience Lab](../prototype/fluidity-lab/index.html) and [Final Selected Version](../prototype/fluidity-lab/final.html)): motion trajectory, physics feel, and interaction reference only — **never** a layout or static visual redesign specification.
4. **Apple Design principles** (*Designing Fluid Interfaces*, HIG motion & materials).
5. **Engineering performance optimizations** discovered during real-code verification.

## 1. Confirmed Selection Register and Supersession Matrix

Where a confirmed `FL-*` decision supersedes a historical Glass baseline entry in [Design Decisions](DESIGN-DECISIONS.md) (`VD-001` to `VD-135`) or [UI](UI.md), the supersession is recorded explicitly below so that historical and new rules are never simultaneously active. Historical rows remain preserved in `DESIGN-DECISIONS.md` for traceability and will receive follow-up `VD-*` entries when each implementation batch lands.

**Material update (VD-136, 2026-12-18).** Material Lab C supersedes the historical FL-007 surface values and the removal of Glisse below. See [Overlay Levels](UI.md#overlay-levels). The fixed backdrop, toolbar displacement exclusion and dependency-free spring remain in effect.

| FL ID | Priority | Selection | Prototype Source | Supersedes Historical Rule | Exact Confirmed Parameters |
| --- | --- | --- | --- | --- | --- |
| FL-001 | P0 | C (Ultimate) | `scenarios-data.js` (`sc-07`), `final.js` | None (preserves VD-023/024/036 semantics) | `duration: 200ms`, `fadeDelay: 30ms`, `viewportOnly: "on"`, `response: 0.20s`, `dampingRatio: 1.0` |
| FL-002 | P0 | C (Ultimate) | `scenarios-core.js` (`sc-02`), `scenarios-data.js` (`sc-07`), `final.js` | None (preserves VD-108/113 bounds) | `mode: "direct-dom-rubberband"`, `rubberband: 0.55`, sidebar bounds `[200, 360]px`, column bounds per `ledgerLimits`/`fileLimits` |
| FL-003 | P0 | C (Ultimate) | `scenarios-core.js` (`sc-03`), `final.js` | None (satisfies VD-048/080) | `enterDelay: 320ms`, `warmupDelay: 50ms`, `warmupWindow: 450ms`, `duration: 130ms`, `translation: 5px`, `springFollow: true` |
| FL-004 | P0 | B (Recommended) | `scenarios-core.js` (`sc-02`), `final.js` | Supersedes VD-040 sidebar highlight overshoot | `mode: "spring-critical"`, `response: 0.22s`, `dampingRatio: 1.0`, `duration: 220ms` |
| FL-005 | P0 | C (Ultimate) | `scenarios-core.js` (`sc-04`), `final.js` | Supersedes VD-007 fixed 300/220ms drawer tween | `mode: "spring-depth"`, `response: 0.26s`, `closeResponse: 0.20s`, `dampingRatio: 0.95`, `offsetPct: 28%`, `scale: 0.985`, `bgDepth: 0.015`, instant `pointer-events: none` on close |
| FL-006 | P0 | C (Ultimate) | `scenarios-core.js` (`sc-06`), `final.js` | Supersedes VD-030 120ms full-page fade on project switch | `mode: "shared-element"`, `fadeMs: 80ms`, `prefetchMs: 100ms`, persistent `ExperimentsPanel`/`ResourcesPanel` shell |
| FL-007 | P0 | C (Ultimate) | `scenarios-data.js` (`sc-12`), `final.js` | Supersedes [UI.md](UI.md#overlay-levels) Glisse SVG displacement toolbar | `blur: 10px` (calibrated from `16px` in Phase 5 for Windows iGPU collapse fluidity), `saturate: 165%`, `tintAlpha: 0.50`, `scrolledAlpha: 0.86`, `highlightAlpha: 0.82`, `svgRefract: false`, `specular: true`, independent `position: fixed` background layer |
| FL-008 | P1 | B (Recommended) | `catalog.js`, `BrandScene.tsx` | None (preserves VD-038) | `reallocPerFrame: "off"`, `duration: 2200ms`, resize-only canvas allocation + offscreen static backdrop |
| FL-009 | P1 | C (Ultimate) | `scenarios-core.js` (`sc-01`), `scenarios-data.js` (`sc-08`), `final.js` | Supersedes [UI.md](UI.md#motion) toolbar press (`0.956`, 70/155ms) & `1.32` button overshoot | VD-139 supersedes primary button motion with P2 inset feedback (45 ms press, 135 ms release) and switch growth with desktop A2. Checkbox `140ms` SVG stroke draw |
| FL-010 | P1 | B (Recommended) | `scenarios-core.js` (`sc-02`), `final.js` | Supersedes VD-056 static 2px insertion line only | `mode: "pointer-spring"`, `dragThreshold: 6px`, `liftScale: 1.015`, `response: 0.18s`, `dampingRatio: 1.0`, retains `Alt+ArrowUp/Down` |
| FL-011 | P1 | C (Ultimate) | `scenarios-core.js` (`sc-04`), `scenarios-data.js` (`sc-08`/`sc-10`), `final.js` | Supersedes VD-007 in-place 100ms tab fade & `1.32` thumb overshoot | `mode: "spring-stretch"`, `response: 0.22s`, `dampingRatio: 0.92`, `contentShift: 12px` directional crossfade (`140ms`) |
| FL-012 | P1 | C (Ultimate) | `scenarios-data.js` (`sc-07`), `final.js` | None (preserves VD-131 solid `#f4f7fa` sticky headers) | `virtualize: "auto (>60 rows)"` (confirmed 2026-12-17: standard DOM `<= 60` rows for wrapped notes & FL-001 FLIP; virtualized `> 60` rows), `edgeShadow: "on"`, `passive` + `rAF` scroll shadows, lazy row `<ActionMenu>`, `contain: layout style` |
| FL-013 | P1 | C (Ultimate) | `scenarios-core.js` (`sc-05`), `scenarios-data.js` (`sc-09`/`sc-10`), `final.js` | None (extends VD-027/066/087) | `durationIn: 150ms`, `durationOut: 80ms`, `scale: 0.92`, `quadrant: true`, `barAnim: true`, `springMenu: true` |
| FL-014 | P2 | C (Ultimate) | `scenarios-core.js` (`sc-05`), `final.js` | None (preserves VD-024/096 no-undo) | `response: 0.24s`, `hoverPause: "on"`, `reflow: true`, `glassToast: true` |
| FL-015 | P2 | C (Ultimate) | `scenarios-core.js` (`sc-06`), `final.js` | Supersedes VD-040 project card hover overshoot | `hoverLift: 2px`, `monthShift: 14px`, `overshoot: false`, `slidingDay: true` |
| FL-016 | P2 | C (Ultimate) | `scenarios-data.js` (`sc-11`), `final.js` | None | `duration: 230ms`, `stagger: true`, smooth `grid-template-rows: 0fr -> 1fr` + search bar expansion |
| FL-017 | P1 | B (Recommended) | `scenarios-data.js` (`sc-10`/`sc-11`), `final.js` | None (strengthens VD-062/071/119) | `updatingDelay: 250ms`, `minShow: 300ms`, `clearDebounce: 0ms`, `keepOld: true` (opacity `0.72` during slow SMB read), `AbortController` sequence guard |
| FL-018 | P2 | C (Ultimate) | `scenarios-data.js` (`sc-09`), `final.js` | None (preserves VD-054/055) | `duration: 170ms`, `blur: 8px`, `breathing: true` |
| FL-019 | P2 | B (Recommended) | `scenarios-core.js` (`sc-06`), `final.js` | Supersedes VD-124 scroll-to-top on return | `restoreScroll: "on"` (per `route:projectId:section` in `useLayoutEffect` prior to paint) |
| FL-020 | P3 | C (Ultimate) | `scenarios-core.js` (`sc-06`), `final.js` | Supersedes VD-030 on Overview card -> Project transition | `duration: 220ms`, `shared: true` (card icon/title anchor), `lockLangWidth: true` (`min-width: 58px`) |

> **Developer Confirmations (2026-12-17)**: All four open items are resolved: (1) the truncated `FL-009` note was accidental and requires no extra change; (2) zero-dependency `web/src/app/spring.ts` (removing `gsap` and `glisse` after migration) is approved; (3) `FL-012 C` uses virtualized windowing above `60` rows and standard DOM (`contain: layout style`, lazy `<ActionMenu>`, dynamic scroll shadows) at `<= 60` rows; (4) `FL-013 C` retains the subtle elastic menu pop (`cubic-bezier(0.22, 1.12, 0.36, 1)`).

## 2. Cross-Selection Coordination Audit (Resolved)

All four cross-selection coordination points identified against Apple HIG / WWDC *Designing Fluid Interfaces* are resolved and locked:

1. **Menu Subtle Elasticity (`FL-013 C`)**: Confirmed to retain `cubic-bezier(0.22, 1.12, 0.36, 1)` subtle elastic pop on context/dropdown menus while sidebar (`FL-004 B`) and drag reorder (`FL-010 B`) remain critically damped (`1.0`).
2. **Drawer Background Depth Push vs `position: fixed` Chrome (`FL-005 C` + `FL-007 C`)**: Scope `bgDepth: 0.015` strictly to `<main class="page">` (keeping fixed `.sidebar` and `.topbar` outside the scaled ancestor). Benchmark `FL-007 C` (`blur: 16px` vs `12px`) on office integrated GPUs in Batch 0.
3. **Virtualization Threshold (`FL-012 C` + `FL-001 C`)**: Confirmed auto-virtualization above `60` rows, standard DOM `<= 60` rows with `contain: layout style`, lazy `<ActionMenu>`, and `FL-012 C` dynamic scroll shadows so wrapped multi-line cells (`VD-048`) and row FLIP (`FL-001 C`) work without clipping.
4. **Scroll Restoration Ordering (`FL-019 B` + `FL-020 C`)**: Restore `scrollTop` synchronously in `useLayoutEffect` before measuring the destination project card rect for `FL-020 C`.

## 3. STLA-TDM Motion Design System

### 3.1 Core Tokens and Rules

- **Spring Physics Formula**: Apple designer parameters `(response, dampingRatio, mass = 1)` map to second-order spring ODE `omega = 2 * pi / response`, `stiffness = omega^2 * mass`, `damping = 2 * dampingRatio * omega * mass`, integrated with sub-step `h <= 2ms` (reference: `prototype/fluidity-lab/engine.js`).
- **Spring Presets**:
  - `spring.criticalFast`: `response: 0.18s`, `dampingRatio: 1.0` (`stiffness ≈ 1218`, `damping ≈ 69.8`) — Drag neighbor displacement (`FL-010`).
  - `spring.criticalNav`: `response: 0.22s`, `dampingRatio: 1.0` (`stiffness ≈ 816`, `damping ≈ 57.1`) — Sidebar collapse/expand, `NavigationHighlight`, list FLIP (`FL-001`, `FL-004`).
  - VD-139 replaces the FL-009 fixed button release spring.
  - `spring.tabElastic`: `response: 0.22s`, `dampingRatio: 0.92` — Segmented / Drawer Tab / Search / Settings sliding indicator (`FL-011`).
  - `spring.drawerOpen`: `response: 0.26s`, `dampingRatio: 0.95` — Drawer open & background depth push (`FL-005`).
  - `spring.drawerClose`: `response: 0.20s`, `dampingRatio: 0.95` — Drawer close (`FL-005`).
  - `spring.toastReflow`: `response: 0.24s`, `dampingRatio: 1.0` — Toast stack reflow (`FL-014`).
- **Duration & Easing Tokens**:
  - `dur.press`: `50ms` (`cubic-bezier(0.2, 0, 0, 1)`)
  - `dur.exitFast`: `80ms` (`ease-out`) — Menus, data crossfade (`FL-006`, `FL-013`)
  - `dur.tooltip`: `130ms` (`cubic-bezier(0.22, 1, 0.36, 1)`) — Tooltip enter (`FL-003`)
  - `dur.menuIn`: `150ms` (`cubic-bezier(0.22, 1.12, 0.36, 1)`) — Context/dropdown menu enter (`FL-013`)
  - `dur.dropZone`: `170ms` (`cubic-bezier(0.22, 1, 0.36, 1)`) — File drop zone materialization (`FL-018`)
  - `dur.sharedElement`: `220ms` (`cubic-bezier(0.22, 1, 0.36, 1)`) — Overview card -> Project icon (`FL-020`)
  - `dur.expand`: `230ms` (`cubic-bezier(0.22, 1, 0.36, 1)`) — Team member device disclosure (`FL-016`)
- **Velocity Handoff & Interruption Rules**:
  - Never call `killTweensOf` and restart from `0` velocity on interruptible surfaces. Always retarget the active spring from its live presentation value and instantaneous velocity.
  - Never lock input during exit transitions: set `pointer-events: none` on closing scrims/drawers/menus on frame 1 of exit.
  - Rubber-banding boundary formula: `rubberband(overshoot, dim, 0.55) = (overshoot * dim * 0.55) / (dim + 0.55 * |overshoot|)`.
- **Material & Compositor Rules**:
  - Animate only `transform` and `opacity` during motion; never animate `backdrop-filter: blur(...)` radius, `width`, `margin`, or `padding` per frame.
  - Keep simultaneous active `backdrop-filter` surfaces `<= 3` (sidebar + toolbar + at most 1 overlay).
- **Reduced Motion & Transparency Rules**:
  - Under `prefers-reduced-motion: reduce`: spring targets snap immediately (`0.01ms`) or use short `<= 100ms` opacity-only crossfades; disable shake, slide offsets, background scale, and shared-element flight.
  - Under `prefers-reduced-transparency: reduce` or `forced-colors: active`: replace glass fills with solid `#eef3f8` (or `Canvas`) and `backdrop-filter: none`, maintaining `>= 4.5:1` contrast.

### 3.2 Per-Component Specification (26 Components)

| Component | Confirmed Motion & Material Contract | Reduced Motion |
| --- | --- | --- |
| **Button** | Primary only uses P2 inset shading, all hold fixed bounds (VD-139). Cancel on drag-out. | Immediate state |
| **Icon Button** | Change tint immediately with no underline, lift or inset. Keep the compact toolbar hit target. | Immediate state |
| **Toolbar** | Pure CSS Liquid Glass: `blur(16px) saturate(175%)`, tint `0.50 -> 0.86` at `scrollY > 12`, `inset 0 0 0 1px rgba(255,255,255,0.82)`, specular top sheen, `160ms` tint/shadow transition (`FL-007`) | Instant solid tint switch |
| **Sidebar** | `spring.criticalNav` (`0.22s / 1.0`) collapse `238px <-> 64px`; label fade out `60ms`, fade in `120ms` after `70ms` delay; `rAF` 1:1 drag resize `[200, 360]px` with `0.55` rubber-banding (`FL-002`, `FL-004`) | Instant width switch |
| **Navigation** | `NavigationHighlight` pure `transform: translate3d()` driven by `spring.criticalNav` (`0.22s / 1.0`), zero overshoot (`FL-004`) | Instant jump |
| **Breadcrumb** | Text change `140ms` opacity `0.25 -> 1` + `translateX(6px -> 0)`; stationary `"STLA-TDM /"` prefix (`FL-003`) | Instant text swap |
| **Tab** | `spring.tabElastic` (`0.22s / 0.92`) indicator; content `140ms` directional `±12px` crossfade (`FL-011`) | Instant switch |
| **Segmented Control** | `spring.tabElastic` (`0.22s / 0.92`) sliding thumb, fully interruptible on rapid clicks (`FL-011`) | Instant switch |
| **Input** | Focus border + `3px` halo `120ms`; validation error `240ms ±4px` horizontal shake (`FL-009`, VD-026) | No shake; instant border |
| **Select** | Same focus halo as Input; dropdown panel follows Dropdown contract (`FL-013`) | Instant open/close |
| **Checkbox** | Background `110ms`; checkmark SVG `stroke-dashoffset` draw `140ms` (`FL-009`) | Instant state |
| **Switch** | Glisse desktop A2 thumb with one quarter of the added growth | Immediate state |
| **Dropdown** | Dynamic quadrant `transform-origin`, `150ms` `scale(0.92 -> 1)` in / `80ms` out (`FL-013`) | Instant show/hide |
| **Popover** | Trigger-anchored `150ms` `scale(0.92 -> 1)` in / `80ms` out, `pointer-events: none` on exit (`FL-013`) | Instant show/hide |
| **Tooltip** | `320ms` first-hover intent, `50ms` warm-up within `450ms`, `130ms` opacity + `5px` lift + `140ms` horizontal follow (`FL-003`) | Instant show/hide after delay |
| **Context Menu** | Four-quadrant dynamic `transform-origin`, `150ms` in / `80ms` out, `90ms` item hover highlight (`FL-013`) | Instant show/hide |
| **Modal** | Critically damped `0.20s` `scale(0.965 -> 1) translateY(8px -> 0)`, `0.16s` close, no `1.32` bounce (`FL-005`) | `100ms` opacity only |
| **Drawer** | `spring.drawerOpen` (`0.26s / 0.95`) / `spring.drawerClose` (`0.20s / 0.95`), `28%` offset, `scale(0.985 -> 1)`, `<main>` `bgDepth: 0.015`, instant close pass-through (`FL-005`) | `120ms` opacity only |
| **Table** | Solid `#f4f7fa` sticky header (VD-131), `passive` + `rAF` dynamic vertical/horizontal scroll shadows, lazy row menu, `1:1 <col>` drag resize, virtualized windowing (`FL-002`, `FL-012`) | Static shadows & widths |
| **List** | Dependency-guarded `useListMotion`, zero pre-cloning, viewport-only `spring.criticalNav` (`0.20s / 1.0`) FLIP, `30ms` insert fade delay (`FL-001`) | Instant row update |
| **Drag and Drop** | Sidebar reorder: Pointer Events `6px` threshold, `1:1` follow, `liftScale: 1.015`, `spring.criticalFast` (`0.18s / 1.0`) neighbor shift (`FL-010`). File drop: `170ms` `blur(8px)` breathing glass overlay (`FL-018`) | Instant reorder & static border |
| **Toast** | Glass card (`#f1f6faeb`, `blur(12px)`), `spring.toastReflow` (`0.24s / 1.0`) stack reflow, hover pauses timer (`FL-014`) | Instant insert/remove |
| **Loading** | `300ms` skeleton delay (VD-062); `Updating...` `250ms` delay + `300ms` min-show; `0ms` search clear; old list held at `opacity: 0.72` during slow SMB read (`FL-017`) | Static skeleton |
| **Progress** | Linear fill `220ms`, turns `#1f7a4d` only on real completion (VD-029); 1 Hz ETA updates (VD-069) | Instant width updates |
| **Page Transition** | Persistent project shell (no `key={project.id}` remount), `80ms` data crossfade, `100ms` hover prefetch, `FL-019` scroll restore, `220ms` Overview card -> Project shared icon (`FL-006`, `FL-019`, `FL-020`) | Instant swap |
| **Glass Material** | Independent `position: fixed` backdrop layer; Level-1 Toolbar (`blur 16px, sat 175%`), Level-2 Sidebar/Drawer/Menu (`blur 10–14px, sat 125–145%`), Level-3 Modal (`#f1f6faed`, `blur 8px`); `inset 0 0 0 1px` highlight (`FL-007`) | Solid `#eef3f8` under reduced transparency |

## 4. Production Implementation Architecture (`web/src/`)

### 4.1 Animation Infrastructure & Dependency Decision

- **Recommended Infrastructure**: Create a zero-dependency TypeScript physics module `web/src/app/spring.ts` (~160 lines, modeled directly on `prototype/fluidity-lab/engine.js`) providing `Spring1D`, `useSpringValue`, `project()`, and `rubberband()`.
- **Why zero-dependency `spring.ts` instead of adding Framer Motion or keeping GSAP**:
  - Zero new npm dependencies; removes ~28 KB gzip of `gsap` once `Layers.tsx` and `CatalogSidebar.tsx` migrate, and removes `glisse` (~12 KB + runtime PNG generation) once `AppShell.tsx` migrates to pure CSS Liquid Glass (`FL-007 C`).
  - Full control over Ant Design 6 (`ConfigProvider theme={{ token: { motion: false } }}`) portal lifecycles with zero React 19 compatibility risk.

### 4.2 File-by-File Mapping

| Production File | FL IDs | Required Architectural Change |
| --- | --- | --- |
| `web/src/app/spring.ts` *(new)* | FL-001, 002, 004, 005, 009, 010, 011, 014 | Shared RK4/sub-stepped spring engine, `rubberband()`, `project()`, reduced-motion guard. |
| `web/src/app/motion.ts` | FL-001, FL-017 | Add `rowKeys` dependency signature to `useListMotion`; remove `row.cloneNode(true)` pre-cloning; clip FLIP to visible viewport rows; add `useDelayedBusy(busy, 250, 300)`. |
| `web/src/app/Layers.tsx` | FL-005 | Replace GSAP tweens with `Spring1D` progress/velocity state machine; set `pointer-events: none` immediately on close; apply `bgDepth: 0.015` to `<main class="page">` only; disable AntD motion cleanly. |
| `web/src/app/AppShell.tsx` & `glass.css` & `index.css` | FL-002, FL-004, FL-007, FL-020 | Move radial gradient out of `.prototype-workspace` into fixed backdrop div; replace `<Glass>` (`glisse`) with pure CSS Liquid Glass; split `<ToolbarDate />`; lock `.workspace-language` `min-width`. |
| `web/src/app/SidebarResize.tsx` & `NavigationHighlight.tsx` | FL-002, FL-004 | Write `--workspace-nav-width` via `rAF` directly to DOM during drag + `0.55` rubber-banding, commit React state on `pointerup`; drive `NavigationHighlight` via `Spring1D` `translate3d` and `passive` `rAF` scroll listener. |
| `web/src/app/TruncationTips.tsx` | FL-003 | Remove `document.createTreeWalker` 40-node scan; scope to `[data-full], .mid-name, button[aria-label]:empty`; add `320ms` intent + `50ms` warm-up + `130ms` animated tooltip. |
| `web/src/app/TableColumns.tsx` & `TableOverflow.tsx` & `tables.css` | FL-002, FL-012 | Direct `<col>` width update during column drag (commit on `pointerup`); `passive` + `rAF` vertical/horizontal shadow flags; lazy `<ActionMenu>` mounting; `contain: layout style`; virtualized row windowing for large datasets. |
| `web/src/features/catalog/CatalogSidebar.tsx` | FL-006, FL-010 | Replace HTML5 `draggable` with Pointer Events (`6px` threshold, `setPointerCapture`, `1:1` follow, `0.18s` spring neighbor shift); add `100ms` hover/focus prefetch into `viewCache`. |
| `web/src/features/catalog/ScopePage.tsx` | FL-006, FL-019, FL-020 | Remove `key={project.id}` from `ExperimentsPanel`/`ResourcesPanel`/`ProjectHeading`/`ProjectSearchBar`; persist & restore scroll position in `useLayoutEffect`; add progressive View Transition / FLIP hook from Overview cards. |
| `web/src/features/experiments/ExperimentDrawer.tsx` & `SearchPage.tsx` & `SettingsDialog.tsx` | FL-011 | Replace CSS `::before` / static active styles with shared `<SlidingIndicator>` (`spring.tabElastic`, `12px` directional content fade). |
| `web/src/app/ContextMenu.tsx` & `ToastProvider.tsx` & `ResourcesPanel.tsx` & `ProjectSearchBar.tsx` | FL-013, FL-014, FL-017, FL-018 | Dynamic quadrant `transform-origin` for context menus; glass Toast stack with `0.24s` spring reflow + hover pause; animated `.selection-bar` & `.search-recent`; `0ms` search clear; `170ms` `blur(8px)` drop overlay. |
| `web/src/features/overview/OverviewPage.tsx` & `TeamPage.tsx` & `BrandScene.tsx` | FL-008, FL-015, FL-016 | `BrandScene` resize-only canvas allocation + static offscreen layer; Overview directional month shift & sliding day pill; Team `230ms` grid-row device disclosure + stagger. |

## 5. Low-Level Performance Optimization Checklist

- **Category A — Must resolve before UI polish batches (P0 Foundation)**:
  1. `FL-001`: Eliminate `useListMotion` no-dep `useLayoutEffect` forced reflow & `cloneNode(true)` detached DOM leak (measured `34,446` CDP nodes vs `882` live elements).
  2. `FL-002`: Remove per-`pointermove` React `setState` in `SidebarResize` & `TableColumns` (measured `1,456ms` TaskDuration / `126` layouts / `259` style recalcs).
  3. `FL-003`: Remove `TruncationTips` document-wide `pointerover` `TreeWalker` + `scrollWidth` layout thrashing.
  4. `FL-006`: Remove `key={project.id}` full-tree unmount/remount in `ScopePage` (measured `186.2ms` LoAF, `+29.5 MB` heap spike).
  5. `FL-007`: Remove `background-attachment: fixed` on `.prototype-workspace` and replace `glisse` runtime SVG `<feImage>` PNG regeneration.
- **Category B — Resolve together with component upgrades**:
  1. `FL-004`: Eliminate per-frame `width`/`margin`/`padding` CSS transitions during sidebar collapse (`130` layouts / `217` recalcs).
  2. `FL-005`: Eliminate GSAP tween recreation & closing scrim input blocking.
  3. `FL-008`: Fix `BrandScene` per-frame `canvas.width/height` GPU buffer reallocation.
  4. `FL-012`: Lazy-mount table row `<ActionMenu>`, add `passive` + `rAF` scroll shadows, `contain: layout style`.
  5. Split `<ToolbarDate />` out of `AppShell` to prevent 60s interval root re-renders.
- **Category C — Post-rollout continuous optimization**:
  1. Code-split `SettingsDialog`, `TeamPage`, and `RecycleBinPage` routes to trim initial `967.9 KB` bundle transfer.
  2. Profile long-session (30+ min) `viewCache` LRU eviction caps.
- **Category D — Requires dedicated Batch 0 technical benchmark before locking final implementation**:
  1. `FL-007 C` (`blur: 16px` vs `12px`) GPU compositing frame time on Windows integrated GPU (Intel UHD/Iris Xe) at `150%` display scaling.
  2. `FL-012 C` virtualization threshold (`always` vs `> 60` rows) with Ant Design 6 fixed columns and multi-line wrapped comments (`VD-048`).

## 6. Quantified Acceptance Criteria & Verification Protocol

### 6.1 Performance Targets (Same Device, `1440x900`, `100%` & `150%` Scaling, Production Build)

| Metric | Phase 1 Measured Baseline | Target After Upgrade |
| --- | --- | --- |
| CDP Nodes after 10 min normal + rapid use | `34,446` (39× live DOM) | `< 3,000` (`<= 3×` live DOM) |
| Sidebar drag resize (52 steps) `TaskDuration` / `LayoutCount` | `1,456ms` / `126` | `< 120ms` / `< 5` |
| Rapid 8-project switch max LoAF / heap delta | `186.2ms` / `+29.5 MB` | `< 50ms` (0 LoAF) / `< 8 MB` |
| Drawer mid-flight interrupt trajectory (`110ms` close -> `80ms` reopen) | Hard jump `191.65 -> 0 -> 192px` | Continuous `C¹` curve, 0 jumps, 0 velocity sign discontinuity before reversal |
| Table hover sweep (30 cells) `scrollWidth` reads | `> 100` synchronous reads | `0` reads during sweep (`< 320ms` dwell) |
| CPU 4× + 150% DPR sidebar toggle + col resize max LoAF | `1,560.4ms` (11 LongTasks) | `< 120ms` (`<= 1` LongTask) |
| 60Hz regular interaction / scroll P95 & P99 `rAF` interval | `33–100ms` | P95 `<= 16.7ms`, P99 `<= 22ms` |

### 6.2 Per-FL Functional & Dynamic Verification Checklist

Every `FL-001` ~ `FL-020` must pass side-by-side comparison against [final.html](../prototype/fluidity-lab/final.html) under identical viewport (`1440x900`), data, and interaction script (using Playwright + CDP trace, slow-motion recording, and keyboard/Reduced Motion checks — static screenshots alone are insufficient):

- **FL-001**: Opening drawer, selecting rows, or resizing columns triggers `0` `useListMotion` DOM measurements; row add/delete animates visible rows in `0.20s` critically damped.
- **FL-002**: Sidebar and column drag track cursor 1:1 with `<= 2` React renders total (start/end); sidebar `[200, 360]` boundary shows `0.55` rubber-band resistance and smooth settle.
- **FL-003**: Fast pointer sweep shows `0` tooltips; `320ms` hover shows tooltip (`130ms` fade + `5px` lift); moving to adjacent toolbar icon within `450ms` updates in `50ms`.
- **FL-004**: 6 rapid sidebar toggles produce zero label jump, zero highlight overshoot, and `< 20` total layouts.
- **FL-005**: Mid-flight drawer reverse at `110ms`/`80ms` preserves position & velocity smoothly; clicking another ledger row on frame 1 of drawer close opens the new record immediately; `<main>` scales by `0.015` without shifting fixed chrome.
- **FL-006**: Rapidly switching 8 projects keeps table frame mounted, `0` LoAFs, `100ms` hover prefetch hits cache cleanly.
- **FL-007**: Toolbar uses pure CSS `16px` blur / `175%` saturate / `0.82` inner highlight; contrast `>= 4.5:1` over light & dark scrolled content; solid fallback under `prefers-reduced-transparency: reduce`.
- **FL-008**: `BrandScene` allocates canvas once per resize, `0` per-frame reallocations, cancels `rAF` immediately on sign-in handoff.
- **FL-009**: Check P2 press without scale or lift, drag-out and desktop A2 switch growth. Checkbox draws SVG stroke.
- **FL-010**: `6px` threshold prevents accidental drag on click; dragged project follows pointer 1:1 (`1.015` scale); neighbors displace smoothly (`0.18s`); `Alt+ArrowUp/Down` works identically.
- **FL-011**: Segmented, Drawer Tabs, Search Tabs, and Settings Panes all share `0.22s / 0.92` spring indicator with `12px` directional content fade; rapid 10-click reversal never stalls.
- **FL-012**: 200 / 1,000-row scroll shows dynamic header/fixed-column shadows (`passive` + `rAF`), zero fixed-column jitter, lazy row context menus.
- **FL-013**: Right-clicking all 4 viewport corners opens context menu from the exact cursor corner (`150ms` in / `80ms` out); `.selection-bar` and `.search-recent` animate cleanly.
- **FL-014**: Dismissing top Toast smoothly reflows remaining glass Toasts (`0.24s`); hovering pauses auto-dismiss.
- **FL-015**: Overview cards lift `2px` without overshoot; month navigation shifts `±14px`; selected day indicator transitions smoothly.
- **FL-016**: Team member device list expands smoothly (`230ms`) with subtle item stagger; search field expands/collapses cleanly on Esc/blur.
- **FL-017**: `150ms` request shows `0` `Updating...` flicker; `1400ms` request shows `Updating...` at `250ms` and holds `>= 300ms`; clearing search returns in `0ms`; stale responses are ignored.
- **FL-018**: Dragging files over folder pane fades in `8px` blurred breathing glass overlay in `170ms`; read-only state preserves VD-055 text reason.
- **FL-019**: Switching Ledger <-> Files or returning from Search restores exact prior `scrollTop` before paint.
- **FL-020**: Clicking Overview project card animates icon anchor to Project heading (`220ms`); toggling EN/中文 produces `0px` toolbar shift; degrades silently under Reduced Motion.

## 7. Phased Implementation Roadmap (Batch 0 to Batch 10)

| Batch | Included FL IDs | Scope & Files | Dependencies | Key Risk & Rollback | Expected UX Gain |
| --- | --- | --- | --- | --- | --- |
| **Batch 0** | Benchmark & Tech Validation | Physical Edge GPU test (`FL-007` 16px vs 12px blur), AntD Table virtualization check (`FL-012`), record baseline traces | Phase 3 approval | Environment-only; zero prod risk | Locks empirical hardware limits before coding |
| **Batch 1** | `FL-001`, `FL-008`, `spring.ts` | Add `web/src/app/spring.ts`; fix `useListMotion` & `BrandScene`; split `<ToolbarDate />` | Batch 0 | Low; isolated modules; revert single commit | Eliminates 34k detached nodes & startup hitch |
| **Batch 2** | `FL-009`, `FL-011` | Global pointer-down micro-interactions + shared `<SlidingIndicator>` across Segmented/Tabs/Search/Settings | Batch 1 | Low; CSS + thin React component | Instant tactile precision across all controls |
| **Batch 3** | `FL-002` (sidebar), `FL-003`, `FL-004` | `rAF` rubber-band sidebar resize, `NavigationHighlight` spring, `TruncationTips` hover-intent warm-up | Batch 1 | Medium; layout width sync; feature-flagable | Eliminates sidebar drag/collapse & hover lag |
| **Batch 4** | `FL-005`, `FL-013`, `FL-014` | Spring `LayerDrawer` + `<main>` depth push + instant close pass-through; quadrant menus; glass Toast stack | Batch 1 | Medium; AntD portal focus/Esc contract (keep existing tests passing) | Native-grade interruptible overlays |
| **Batch 5** | `FL-006`, `FL-015`, `FL-019`, `FL-020` | Persistent `ScopePage` shell + hover prefetch + scroll restore + Overview calendar/shared-element transition | Batch 1, 3 | Medium; state reset on `projectId` change (unit + e2e tests) | Continuous spatial navigation, zero remount lag |
| **Batch 6** | `FL-002` (columns), `FL-012` | Direct `<col>` drag resize, `passive` `rAF` scroll shadows, lazy row `<ActionMenu>`, large-table virtualization | Batch 0, 1 | Medium; wrapped multiline cell height vs virtualization | Butter-smooth 200–1,000+ row ledger scrolling |
| **Batch 7** | `FL-010`, `FL-016`, `FL-018` | Pointer Events 1:1 project drag reorder, Team device disclosure, breathing glass file drop zone | Batch 1, 4 | Low–Medium; preserve `Alt+Arrow` keyboard reorder | Finder-level direct manipulation |
| **Batch 8** | `FL-017` | `useDelayedBusy` anti-flicker (`250ms/300ms`), `0ms` search clear, slow SMB old-list hold | Batch 5 | Low; strict `AbortController` ordering | Calm, flicker-free real company SMB behavior |
| **Batch 9** | `FL-007` | Independent fixed backdrop layer + pure CSS Liquid Glass toolbar (removing `glisse` & `gsap` once unused) | Batch 0, 3 | Medium; contrast audit (`>= 4.5:1`) in standard & high-contrast modes | Crisp optical depth with lower GPU/bundle cost |
| **Batch 10** | Full Regression & Acceptance | Full Playwright + CDP before/after comparison, Reduced Motion / Transparency / 200% zoom, update `DESIGN-DECISIONS.md` & `ACCEPTANCE.md` | Batches 1–9 | Final gate before developer local acceptance & PR | Verified Apple-grade fluidity across entire app |

## 8. Phase 5–6 Final Calibrations & Verification Summary (2026-12-18)

During developer local acceptance and Phase 6 convergence, the following refinements were implemented and verified on the production build (`feature/fluidity-upgrade`):

- **Zero-reflow sidebar collapse (`UX-001`)**: Removed per-`ProjectLink` `ResizeObserver`, rAF-coalesced `NavigationHighlight`, removed per-frame `margin-inline-start` / `inset-inline-start` / `grid-template-rows` layout transitions, and switched `.workspace-content` to a single-pass GPU `translate3d` FLIP (`180ms`) paired with GPU-friendly `10px` toolbar blur.
- **Settings & Search spring indicators (`UX-002`, `REL-003`)**: Added `Spring1D` sliding highlights to `SettingsDialog` left navigation panes and `SearchPage` filter switch.
- **Bottom project shadow & sticky header stacking (`UX-003`, `UX-004`)**: Added `±4px` subpixel tolerance + `10px` bottom padding to `.project-list`, raised table `thead th` z-index to `14/15` above AntD 6 `tbody` fixed-column z-index `11`, and restored alternating `#ffffff` / `#f8fafe` row striping on the fixed vehicle identifier column.
- **Detail drawer state restoration & clean chrome (`UX-005`, `UX-006`, `REL-002`)**: Removed forced `setPage(1)` and `scrollTop = 0` on drawer close, restored trigger focus (`preventScroll: true`), removed Chinese text tooltips from the project icon picker, restricted `TruncationTips` focus activation to `:focus-visible` (excluding menu triggers), centered `.submit-button` labels vertically, added thin macOS-style scrollbars, and added the top-right `<LanguageToggle />` + input/button micro-interactions on `LoginPage`.
- **Dependency cleanup**: Removed unused `gsap` and `glisse` from `web/package.json` and `web/package-lock.json` after full migration to `web/src/app/spring.ts` and pure CSS Liquid Glass.
- **Environment limits**: Company dual-PC SMB share latency, endpoint policy, and 120Hz/144Hz physical display / precision touchpad feel remain separate human/company deployment acceptance items.
