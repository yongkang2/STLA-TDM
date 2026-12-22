# STLA-TDM Fluidity & Interaction Specification

Use the [current UI decisions](UI.md#approved-design-direction) for later refinements. The matrix records the Phase 3 selections and their explicit replacements. Preserve layout, permissions and business behavior. The [lab](../prototype/fluidity-lab/index.html) and [selected examples](../prototype/fluidity-lab/final.html) illustrate motion only.

The [original migration plan](https://github.com/yongkang2/STLA-TDM/blob/5be0ee94d185085732915c005e9f8890b957dd34/docs/FLUIDITY-SPEC.md) preserves the file checklist, preliminary measurements and batch sequence. Check [current implementation](ARCHITECTURE.md#overlay-and-motion-implementation) before applying an example.

## 1. Confirmed Selection Register and Supersession Matrix

| FL ID | Priority | Selection | Prototype Source | Supersedes Historical Rule | Exact Confirmed Parameters |
| --- | --- | --- | --- | --- | --- |
| FL-001 | P0 | C (Ultimate) | `scenarios-data.js` (`sc-07`), `final.js` | None (preserves VD-023/024/036 semantics) | `duration: 200ms`, `fadeDelay: 30ms`, `viewportOnly: "on"`, `response: 0.20s`, `dampingRatio: 1.0` |
| FL-002 | P0 | C (Ultimate) | `scenarios-core.js` (`sc-02`), `scenarios-data.js` (`sc-07`), `final.js` | None (preserves VD-108/113 bounds) | `mode: "direct-dom-rubberband"`, `rubberband: 0.55`, sidebar bounds `[200, 360]px`, column bounds per `ledgerLimits`/`fileLimits` |
| FL-003 | P0 | C (Ultimate) | `scenarios-core.js` (`sc-03`), `final.js` | None (satisfies VD-048/080) | `enterDelay: 320ms`, `warmupDelay: 50ms`, `warmupWindow: 450ms`, `duration: 130ms`, `translation: 5px`, `springFollow: true` |
| FL-004 | P0 | B (Recommended) | `scenarios-core.js` (`sc-02`), `final.js` | Supersedes VD-040 sidebar highlight overshoot | `mode: "spring-critical"`, `response: 0.22s`, `dampingRatio: 1.0`, `duration: 220ms` |
| FL-005 | P0 | C (Ultimate) | `scenarios-core.js` (`sc-04`), `final.js` | Supersedes VD-007 fixed 300/220ms drawer tween | `mode: "spring-depth"`, `response: 0.26s`, `closeResponse: 0.20s`, `dampingRatio: 0.95`, `offsetPct: 28%`, `scale: 0.985`, `bgDepth: 0.015`, instant `pointer-events: none` on close |
| FL-006 | P0 | C (Ultimate) | `scenarios-core.js` (`sc-06`), `final.js` | Replaced VD-030. [Phase 6 B03 and B12](POLISH-PLAN.md) revised the transition and panel lifetime. | Keep the workspace frame visible. [ScopePage](../web/src/features/catalog/ScopePage.tsx) keys the heading and panels by project to isolate edits and cached rows. See [route timing](UI.md#motion). |
| FL-007 | P0 | C (Ultimate) | `scenarios-data.js` (`sc-12`), `final.js` | VD-136 supersedes the CSS-only toolbar and proposed removal of Glisse. | Keep the fixed backdrop and disable toolbar displacement. Use [current materials](UI.md#overlay-levels). |
| FL-008 | P1 | B (Recommended) | `catalog.js`, `BrandScene.tsx` | None (preserves VD-038) | `reallocPerFrame: "off"`, `duration: 2200ms`, resize-only canvas allocation + offscreen static backdrop |
| FL-009 | P1 | C (Ultimate) | `scenarios-core.js` (`sc-01`), `scenarios-data.js` (`sc-08`), `final.js` | Superseded the original toolbar press and button overshoot | VD-139 supersedes primary button motion with P2 inset feedback (45 ms press, 135 ms release) and switch growth with desktop A2. Checkbox `140ms` SVG stroke draw |
| FL-010 | P1 | B (Recommended) | `scenarios-core.js` (`sc-02`), `final.js` | Supersedes VD-056 static 2px insertion line only | `mode: "pointer-spring"`, `dragThreshold: 6px`, `liftScale: 1.015`, `response: 0.18s`, `dampingRatio: 1.0`, retains `Alt+ArrowUp/Down` |
| FL-011 | P1 | C (Ultimate) | `scenarios-core.js` (`sc-04`), `scenarios-data.js` (`sc-08`/`sc-10`), `final.js` | Supersedes VD-007 in-place tab fade and thumb overshoot. See [record tab discrepancy](UI.md#motion). | `mode: "spring-stretch"`, `response: 0.22s`, `dampingRatio: 0.92`, `contentShift: 12px` directional crossfade (`140ms`) |
| FL-012 | P1 | C (Ultimate) | `scenarios-data.js` (`sc-07`), `final.js` | None (preserves VD-131 solid `#f4f7fa` sticky headers) | `virtualize: "auto (>60 rows)"` (confirmed 2026-12-17: standard DOM `<= 60` rows for wrapped notes & FL-001 FLIP; virtualized `> 60` rows), `edgeShadow: "on"`, `passive` + `rAF` scroll shadows, lazy row `<ActionMenu>`, `contain: layout style` |
| FL-013 | P1 | C (Ultimate) | `scenarios-core.js` (`sc-05`), `scenarios-data.js` (`sc-09`/`sc-10`), `final.js` | None (extends VD-027/066/087) | `durationIn: 150ms`, `durationOut: 80ms`, `scale: 0.92`, `quadrant: true`, `barAnim: true`, `springMenu: true` |
| FL-014 | P2 | C (Ultimate) | `scenarios-core.js` (`sc-05`), `final.js` | None (preserves VD-024/096 no-undo) | `response: 0.24s`, `hoverPause: "on"`, `reflow: true`, `glassToast: true` |
| FL-015 | P2 | C (Ultimate) | `scenarios-core.js` (`sc-06`), `final.js` | Supersedes VD-040 project card hover overshoot | `hoverLift: 2px`, `monthShift: 14px`, `overshoot: false`, `slidingDay: true` |
| FL-016 | P2 | C (Ultimate) | `scenarios-data.js` (`sc-11`), `final.js` | None | `duration: 230ms`, `stagger: true`, smooth `grid-template-rows: 0fr -> 1fr` + search bar expansion |
| FL-017 | P1 | B (Recommended) | `scenarios-data.js` (`sc-10`/`sc-11`), `final.js` | None (strengthens VD-062/071/119) | `updatingDelay: 250ms`, `minShow: 300ms`, `clearDebounce: 0ms`, `keepOld: true` (opacity `0.72` during slow SMB read), `AbortController` sequence guard |
| FL-018 | P2 | C (Ultimate) | `scenarios-data.js` (`sc-09`), `final.js` | None (preserves VD-054/055) | `duration: 170ms`, `blur: 8px`, `breathing: true` |
| FL-019 | P2 | B (Recommended) | `scenarios-core.js` (`sc-06`), `final.js` | Supersedes VD-124 scroll-to-top on return | `restoreScroll: "on"` (per `route:projectId:section` in `useLayoutEffect` prior to paint) |
| FL-020 | P3 | C (Ultimate) | `scenarios-core.js` (`sc-06`), `final.js` | Supersedes VD-030 on Overview card -> Project transition | `duration: 220ms`, `shared: true` (card icon/title anchor), `lockLangWidth: true` (`min-width: 58px`) |

> **Developer Confirmations (2026-12-17)**: All four open items are resolved: (1) the truncated `FL-009` note was accidental and requires no extra change; (2) zero-dependency `web/src/app/spring.ts` (Glisse retained under VD-136) is approved; (3) `FL-012 C` uses virtualized windowing above `60` rows and standard DOM (`contain: layout style`, lazy `<ActionMenu>`, dynamic scroll shadows) at `<= 60` rows; (4) `FL-013 C` retains the subtle elastic menu pop (`cubic-bezier(0.22, 1.12, 0.36, 1)`).

## 2. Cross-Selection Coordination Audit (Resolved)

All four cross-selection coordination points identified against Apple HIG / WWDC *Designing Fluid Interfaces* are resolved and locked:

1. **Menu Subtle Elasticity (`FL-013 C`)**: Confirmed to retain `cubic-bezier(0.22, 1.12, 0.36, 1)` subtle elastic pop on context/dropdown menus while sidebar (`FL-004 B`) and drag reorder (`FL-010 B`) remain critically damped (`1.0`).
2. **Drawer Background Depth Push vs `position: fixed` Chrome (`FL-005 C` + `FL-007 C`)**: Scope `bgDepth: 0.015` strictly to `<main class="page">` (keeping fixed `.sidebar` and `.topbar` outside the scaled ancestor).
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
  - `dur.exitFast`: `80ms` (`ease-out`) — Menus (`FL-013`)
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
  - Under `prefers-reduced-motion: reduce`: show the final state immediately per [interaction rules](UI.md#glass-redesign-interaction-rules). Disable shake, slide offsets, background scale and shared-element flight.
  - Under `prefers-reduced-transparency: reduce` or `forced-colors: active`: replace glass fills with solid `#eef3f8` (or `Canvas`) and `backdrop-filter: none`, maintaining `>= 4.5:1` contrast.

### 3.2 Per-Component Specification (26 Components)

| Component | Confirmed Motion & Material Contract | Reduced Motion |
| --- | --- | --- |
| **Button** | Primary only uses P2 inset shading, all hold fixed bounds (VD-139). Cancel on drag-out. | Immediate state |
| **Icon Button** | Change tint immediately with no underline, lift or inset. Keep the compact toolbar hit target. | Immediate state |
| **Toolbar** | [Toolbar material](UI.md#overlay-levels) and [scroll feedback](UI.md#motion) | Instant solid tint switch |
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
| **Modal** | Critically damped `0.20s` `scale(0.965 -> 1) translateY(8px -> 0)`, `0.16s` close, no `1.32` bounce (`FL-005`) | Instant state |
| **Drawer** | `spring.drawerOpen` (`0.26s / 0.95`) / `spring.drawerClose` (`0.20s / 0.95`), `28%` offset, `scale(0.985 -> 1)`, `<main>` `bgDepth: 0.015`, instant close pass-through (`FL-005`) | Instant state |
| **Table** | Solid `#f4f7fa` sticky header (VD-131), `passive` + `rAF` dynamic vertical/horizontal scroll shadows, lazy row menu, `1:1 <col>` drag resize, virtualized windowing (`FL-002`, `FL-012`) | Static shadows & widths |
| **List** | Dependency-guarded `useListMotion`, zero pre-cloning, viewport-only `spring.criticalNav` (`0.20s / 1.0`) FLIP, `30ms` insert fade delay (`FL-001`) | Instant row update |
| **Drag and Drop** | Sidebar reorder: Pointer Events `6px` threshold, `1:1` follow, `liftScale: 1.015`, `spring.criticalFast` (`0.18s / 1.0`) neighbor shift (`FL-010`). File drop: `170ms` `blur(8px)` breathing glass overlay (`FL-018`) | Instant reorder & static border |
| **Toast** | Glass card (`#f1f6faeb`, `blur(12px)`), `spring.toastReflow` (`0.24s / 1.0`) stack reflow, hover pauses timer (`FL-014`) | Instant insert/remove |
| **Loading** | `300ms` skeleton delay (VD-062); `Updating...` `250ms` delay + `300ms` min-show; `0ms` search clear; old list held at `opacity: 0.72` during slow SMB read (`FL-017`) | Static skeleton |
| **Progress** | Linear fill `220ms`, turns `#1f7a4d` only on real completion (VD-029); 1 Hz ETA updates (VD-069) | Instant width updates |
| **Page Transition** | [Route transition](UI.md#motion), project-specific state isolation (FL-006), scroll restoration (FL-019) and Overview icon (FL-020) | Instant swap |
| **Glass Material** | [Overlay levels and fallbacks](UI.md#overlay-levels) | Respect reduced transparency independently |

## Implementation references

[Spring presets](../web/src/app/spring.ts) · [Motion helpers](../web/src/app/motion.ts) · [Overlay layers](../web/src/app/Layers.tsx) · [Material rendering](../web/src/app/Material.tsx) · [Production dependencies](../web/package.json)

## 4. Quantified Acceptance Criteria & Verification Protocol

### 4.1 Performance Targets (Same Device, `1440x900`, `100%` & `150%` Scaling, Production Build)

| Metric | Phase 1 Measured Baseline | Target After Upgrade |
| --- | --- | --- |
| CDP Nodes after 10 min normal + rapid use | `34,446` (39× live DOM) | `< 3,000` (`<= 3×` live DOM) |
| Sidebar drag resize (52 steps) `TaskDuration` / `LayoutCount` | `1,456ms` / `126` | `< 120ms` / `< 5` |
| Rapid 8-project switch max LoAF / heap delta | `186.2ms` / `+29.5 MB` | `< 50ms` (0 LoAF) / `< 8 MB` |
| Drawer mid-flight interrupt trajectory (`110ms` close -> `80ms` reopen) | Hard jump `191.65 -> 0 -> 192px` | Continuous `C¹` curve, 0 jumps, 0 velocity sign discontinuity before reversal |
| Table hover sweep (30 cells) `scrollWidth` reads | `> 100` synchronous reads | `0` reads during sweep (`< 320ms` dwell) |
| CPU 4× + 150% DPR sidebar toggle + col resize max LoAF | `1,560.4ms` (11 LongTasks) | `< 120ms` (`<= 1` LongTask) |
| 60Hz regular interaction / scroll P95 & P99 `rAF` interval | `33–100ms` | P95 `<= 16.7ms`, P99 `<= 22ms` |

### 4.2 Per-FL Functional & Dynamic Verification Checklist

Every `FL-001` ~ `FL-020` must pass side-by-side comparison against [final.html](../prototype/fluidity-lab/final.html) under identical viewport (`1440x900`), data, and interaction script (using Playwright + CDP trace, slow-motion recording, and keyboard/Reduced Motion checks — static screenshots alone are insufficient):

- **FL-001**: Opening drawer, selecting rows, or resizing columns triggers `0` `useListMotion` DOM measurements; row add/delete animates visible rows in `0.20s` critically damped.
- **FL-002**: Sidebar and column drag track cursor 1:1 with `<= 2` React renders total (start/end); sidebar `[200, 360]` boundary shows `0.55` rubber-band resistance and smooth settle.
- **FL-003**: Fast pointer sweep shows `0` tooltips; `320ms` hover shows tooltip (`130ms` fade + `5px` lift); moving to adjacent toolbar icon within `450ms` updates in `50ms`.
- **FL-004**: 6 rapid sidebar toggles produce zero label jump, zero highlight overshoot, and `< 20` total layouts.
- **FL-005**: Mid-flight drawer reverse at `110ms`/`80ms` preserves position & velocity smoothly; clicking another ledger row on frame 1 of drawer close opens the new record immediately; `<main>` scales by `0.015` without shifting fixed chrome.
- **FL-006** Switch rapidly across eight projects. Check continuous workspace chrome, correct final heading and rows, no leaked edits, zero long animation frames and the 100 ms hover prefetch.
- **FL-007** Check the [current toolbar and fallback](UI.md#overlay-levels) at rest and while scrolling. Verify at least 4.5:1 text contrast over light and dark content.
- **FL-008**: `BrandScene` allocates canvas once per resize, `0` per-frame reallocations, cancels `rAF` immediately on sign-in handoff.
- **FL-009**: Check P2 press without scale or lift, drag-out and desktop A2 switch growth. Checkbox draws SVG stroke.
- **FL-010**: `6px` threshold prevents accidental drag on click; dragged project follows pointer 1:1 (`1.015` scale); neighbors displace smoothly (`0.18s`); `Alt+ArrowUp/Down` works identically.
- **FL-011** Check the selected indicator and directional content movement during ten rapid reversals on segmented controls, drawer tabs, search and settings. Record deviations from the matrix, including [record tabs](UI.md#motion).
- **FL-012**: 200 / 1,000-row scroll shows dynamic header/fixed-column shadows (`passive` + `rAF`), zero fixed-column jitter, lazy row context menus.
- **FL-013**: Right-clicking all 4 viewport corners opens context menu from the exact cursor corner (`150ms` in / `80ms` out); `.selection-bar` and `.search-recent` animate cleanly.
- **FL-014**: Dismissing top Toast smoothly reflows remaining glass Toasts (`0.24s`); hovering pauses auto-dismiss.
- **FL-015**: Overview cards lift `2px` without overshoot; month navigation shifts `±14px`; selected day indicator transitions smoothly.
- **FL-016**: Team member device list expands smoothly (`230ms`) with subtle item stagger; search field expands/collapses cleanly on Esc/blur.
- **FL-017**: `150ms` request shows `0` `Updating...` flicker; `1400ms` request shows `Updating...` at `250ms` and holds `>= 300ms`; clearing search returns in `0ms`; stale responses are ignored.
- **FL-018**: Dragging files over folder pane fades in `8px` blurred breathing glass overlay in `170ms`; read-only state preserves VD-055 text reason.
- **FL-019**: Switching Ledger <-> Files or returning from Search restores exact prior `scrollTop` before paint.
- **FL-020**: Clicking Overview project card animates icon anchor to Project heading (`220ms`); toggling EN/中文 produces `0px` toolbar shift; degrades silently under Reduced Motion.

## Calibration history

During developer local acceptance and Phase 6 convergence, the following refinements were implemented and verified on the production build (`feature/fluidity-upgrade`):

- **Zero-reflow sidebar collapse (`UX-001`)**: Removed per-`ProjectLink` `ResizeObserver`, rAF-coalesced `NavigationHighlight`, removed per-frame `margin-inline-start` / `inset-inline-start` / `grid-template-rows` layout transitions, and switched `.workspace-content` to a single-pass GPU `translate3d` FLIP (`180ms`) paired with the then-current toolbar blur (later updated by VD-136).
- **Settings & Search spring indicators (`UX-002`, `REL-003`)**: Added `Spring1D` sliding highlights to `SettingsDialog` left navigation panes and `SearchPage` filter switch.
- **Bottom project shadow & sticky header stacking (`UX-003`, `UX-004`)**: Added `±4px` subpixel tolerance + `10px` bottom padding to `.project-list`, raised table `thead th` z-index to `14/15` above AntD 6 `tbody` fixed-column z-index `11`, and restored alternating `#ffffff` / `#f8fafe` row striping on the fixed vehicle identifier column.
- **Detail drawer state restoration & clean chrome (`UX-005`, `UX-006`, `REL-002`)**: Removed forced `setPage(1)` and `scrollTop = 0` on drawer close, restored trigger focus (`preventScroll: true`), removed Chinese text tooltips from the project icon picker, restricted `TruncationTips` focus activation to `:focus-visible` (excluding menu triggers), centered `.submit-button` labels vertically, added thin macOS-style scrollbars, and added the top-right `<LanguageToggle />` + input/button micro-interactions on `LoginPage`.
- **Dependencies** The spring implementation replaced GSAP. VD-136 retained Glisse for materials and controls.
- **Environment limits**: Company dual-PC SMB share latency, endpoint policy, and 120Hz/144Hz physical display / precision touchpad feel remain separate human/company deployment acceptance items.
