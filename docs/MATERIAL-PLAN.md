# Phase 4 · Material and detail refinement

This is the execution ledger for the original Phase 4 plan. The baseline is the fluidity upgrade in PR #85. Preserve information density, bilingual copy, layout, permissions, workflows and the spring engine. Material Lab C uses CSS and local Glisse optics. Keep the wide toolbar free of displacement. [UI](UI.md) and the [decision register](DESIGN-DECISIONS.md) own confirmed values. Register blocks B12–B14 refer to VD-136–VD-138. They do **not** close Phase 4 batches with the same numbers.

## Progress and gates

Update each affected row with the change, result, evidence and outstanding checks. Planned means no phase-specific review yet. Partial includes implemented work with missing checks. Verified requires passing checks for the stated scope. Accepted requires developer sign-off at the relevant gate. Reopen failures and record the failing case and retest in [verification history](ACCEPTANCE.md#verification-history). A build, implementation, screenshot or broad endorsement alone cannot close a phase. Keep untested environments open.

| Stage | Exit criteria | State and evidence |
| --- | --- | --- |
| 4.0 | **Visual audit** Inspect material, light, depth, geometry, type, color, icons, states and motion. Prioritize annotated screenshots using disposable data. | Delivered. Local material lab review.html. |
| 4.1 | **Material Lab** A baseline, B refined CSS, C local Glisse. Compare M01–M15 and render cost. No production edits before gate 1. | Accepted at gate 1. C with toolbar refraction off. |
| 4.2 | **Material system** Complete A–F below with consistent values and fallbacks. | Accepted at gate 2. A–F checked locally. |
| 4.3 | **Navigation and layers** B01–B06 including scroll, keyboard and stacking. | Accepted at gate 2. |
| 4.4 | **Controls** B07–B13 and the state matrix below. | Accepted at gate 2. |
| 4.5 | **Business screens** B14–B22 after gate 2. | Verified locally. See B14–B22. |
| 4.6 | **Motion and performance** Pass the motion and performance matrix below. | Local performance and motion checks passed. Native 150% scale open. |
| 4.7 | **Acceptance** Deliver the evidence page and complete gate 3. | [Review ready](ACCEPTANCE.md#phase-4-gate-3). Native scaling and developer acceptance open. |

**Gate 1** chooses the material direction. **Gate 2** reviews the combined toolbar, sidebar, drawer and core controls in the running app before page refinement. **Gate 3** reviews the complete application before delivery. Pause at each gate. The developer accepted the initial appearance and reported button inconsistency. After the button corrections the developer accepted gate 2 and authorized 4.5–4.7. PR submission requires a separate instruction under [Development](DEVELOPMENT.md#github-workflow).

Local references under `prototype/material-lab/` include index.html and review.html. Match viewport, language, input, scroll and data. Adjust opacity, blur, refraction, edge thickness, highlight, dispersion, shadow and radius only in the lab. Compare scrolling, menus, navigation, drawer and press interactions. M01 toolbar, M02 sidebar, M03 selection, M04 segments, M05 actions, M06 fields, M07 dropdown, M08 drawer, M09 modal, M10 switch and checkbox, M11 file bar, M12 toast, M13 tables, M14 account and M15 workspace.

## 4.2 Shared materials

| Item | Acceptance | State |
| --- | --- | --- |
| A | **Surface roles** L0 ambient fixed gradient, L1 clear toolbar and file bar, L2 frosted navigation, menus and drawers, L3 dense dialogs, L4 solid data and forms. Interactive glass for segments and switches. | Verified locally. M01, M03, M08–M11, M15. |
| B | **Light** Share tint, alpha, blur, saturation, rim and dark edge by role. Preserve C optical settings. | Verified locally. Computed filters and C comparisons. |
| C | **Geometry** Share lift, contact shadows, outer and nested radii. Keep control hit areas. | Verified on sampled surfaces. Accepted at gate 2. |
| D | **Theme** Align CSS, Ant Design and Glisse values. Retain existing components and spring. | Verified locally. Shared shadows and focus. |
| E | **Interaction** Share press, release and focus rules. Test reduced motion, reduced transparency, contrast, forced colors and unavailable filtering. | Verified locally. Unsupported filtering simulated at JS boundary. |
| F | **Audit** Locate stale overrides, compare computed styles and paired captures, verify keyboard and business regressions. | Verified locally. See gate 2 report. |

## Batch ledger

[Gate 2 evidence](ACCEPTANCE.md#phase-4-gate-2) records the checks and differences for A–F and B01–B13. [Gate 3 evidence](ACCEPTANCE.md#phase-4-gate-3) covers B14–B22.

For every batch, inspect the owning code, exercise the rendered state, review matching visual evidence and run affected regression tests. Record exceptions. For B07–B13 check default, hover, pressed, selected, focus, disabled and loading where applicable, including pointer and keyboard input. Test desktop and narrow layouts in Chinese and English. Preserve danger, link, compact and icon distinctions. Normal text must reach 4.5:1 on the composited surface.

| Batch | Stage | Required result | State and evidence |
| --- | --- | --- | --- |
| B01 | 4.3 P0 | Background, ambient light and color stay fixed and legible under scroll. | Verified locally. Fixed backdrop M01/M15. |
| B02 | 4.3 P0 | Toolbar at rest, scrolling and stopped. Stable text, wash and shadow without displacement. | Verified locally. M01/M15 and scroll checks. |
| B03 | 4.3 P0 | Sidebar, selection slider, collapse, resize, rail menu and keyboard return. | Accepted at gate 2. M03 geometry and rail keyboard tests. |
| B04 | 4.3 P0 | Detail drawer, confirmation and scrims retain density, stacking, focus and dismissal. | Verified locally. M08/M09, workspace and motion. |
| B05 | 4.3 P1 | Dropdowns, context menus and floating file bar retain alignment, clipping and scoped refraction. | Verified locally. M07/M11 and bilingual context menus. |
| B06 | 4.3 P1 | Toast, tooltip and feedback remain legible, dismissible and accessible. | Verified locally. Motion, typography retest and four gear placements. |
| B07 | 4.4 | Primary, secondary and icon buttons share feedback and dimensions by role. | Verified on core actions. New record, recycle, gear and shared drive. |
| B08 | 4.4 | Segments, tabs and sliding selections track focus and route changes. | Verified on project segments and settings tabs. |
| B09 | 4.4 | Input, search and select retain focus, clearing, validation and disabled cues. | Verified on M06, validation, clearing and select workflow. |
| B10 | 4.4 | Switch, checkbox and radio support keyboard, selection and fallback. | Verified on notification fallback, file selection and radio navigation. |
| B11 | 4.4 | Icon bounds, stroke, whitespace and optical alignment match UI. | Accepted at gate 2. Gear, add and menu icons at two widths. |
| B12 | 4.4 | Chinese and English type, dates, numbers and status labels fit without losing meaning. | Verified on sampled headers, dates, settings, truncation and status cues. |
| B13 | 4.4 | Radius, borders, dividers and nesting match the surface system. | Accepted at gate 2. M03/M08/M09 and control geometry. |
| B14 | 4.5 | Sign-in and registration preserve identity, feedback and panel contrast. | Verified locally. Focused invalid field and bilingual account flows. |
| B15 | 4.5 | Overview calendar, project cards and activity remain scannable. | Verified locally. Adjacent month contrast and overview captures. |
| B16 | 4.5 | Ledger headers, row states, density and sticky columns remain stable. | Verified locally. Sticky offsets, keyboard focus and scroll traces. |
| B17 | 4.5 | File tree, list, selection, drag and drop retain available actions and cues. | Verified locally. Tree selection, drop, upload interruption and file bar recovery. |
| B18 | 4.5 | Record details, entry, attachments and forms fit the drawer. | Verified locally. Record tabs, creation and attachment selection. |
| B19 | 4.5 | Search, filtering, results and return path retain context. | Verified locally. Wrapped results, clearing, empty results and return journey. |
| B20 | 4.5 | Team members, permissions and actions remain clear by role. | Verified locally. Role options, join requests, approval and revocation. |
| B21 | 4.5 | Settings and recycle bin share actions, confirmation and recovery cues. | Verified locally. Resize error corrected from 120 px to zero. Recycle and restore checked. |
| B22 | 4.5 | Empty, loading, stale and error states remain distinct and actionable. | Verified locally. Loading skeleton, empty results, stale banner and failure feedback. |

## 4.6 Motion and performance

Check continuous toolbar wash and shadow, layer entry, press and release, slider continuity, sidebar collapse and rapid interruptions. No flicker, drawer jumps or row filters. Compare identical CSS and Glisse workloads in Edge and Chromium. Normal scroll targets are P95 ≤ 16.7 ms and P99 ≤ 22 ms. Report hardware, sample size, scaling and overhead. Verify Windows integrated graphics at 150% and reduced motion, transparency and high contrast. Use the approved CSS fallback if optics compromise normal use.

## 4.7 Final acceptance

Provide a local review page with matching before and after captures, motion comparisons, surface locations, decisions and status, Glisse scope, performance, deviations and untested environments. Verify both languages, desktop and narrow views, 100% and 150% system scale and 200% browser zoom. Repeat affected checks after fixes. Distinguish local profiles and simulated shares from company deployment. Record gate 3 before delivery.
