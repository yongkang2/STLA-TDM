# Phase 6 desktop polish

Keep layout, business rules, the project selector, P2 primary controls and the sidebar spring. Prioritize continuity for mouse and keyboard. This plan updates the motion direction of VD-038/039 and FL-006. Numeric criteria are local engineering targets. [Motion](https://developer.apple.com/design/human-interface-guidelines/motion), [launching](https://developer.apple.com/design/human-interface-guidelines/launching), [materials](https://developer.apple.com/design/human-interface-guidelines/materials).

| Batch | Phase | Scope | Acceptance | Implementation and review scope |
| --- | --- | --- | --- | --- |
| B01 | 6.0 | Entry points and route map | Include every route and nested workflow below | Developer accepted |
| B02 | 6.0 | Visual and motion baseline | Capture current routes and login, locale and navigation timing | Developer accepted |
| B03 | 6.1 | Page continuity | Stable chrome, cancellable motion, no input lock | Developer accepted |
| B04 | 6.1 | Loading states | No full-page flash on fast routes, honest pending indicators | Developer accepted |
| B05 | 6.1 | Locale | No root fade, last selection wins, inputs and focus survive | Developer accepted |
| B06 | 6.2 | Launch and retry | Continuous backdrop, monotonic real stage, no mandatory wait | Developer accepted |
| B07 | 6.2 | Login and registration | Stable shared fields, focus, validation and password reset | Developer accepted |
| B08 | 6.2 | Authenticated entry | No blank frame or added login wait, one workspace reveal | Developer accepted |
| B09 | 6.3 | Toolbar and breadcrumb | Stable geometry and legible path during navigation | Developer accepted |
| B10 | 6.3 | Sidebar | Active lens follows destination on reversal, no stale selection | Developer accepted |
| B11 | 6.3 | Overview and calendar | Stable refresh, quiet cards, directional months, keyboard and reduced motion | Developer accepted |
| B12 | 6.4 | Project heading and editor | Preserve project identity and validation | Project-keyed heading and panels isolate edits and cached rows on project changes. Check the project dialog and rapid switching. |
| B13 | 6.4 | Ledger | Row order, widths, VIN and sorting remain legible | Sort feedback stays in the header and existing rows. Check fixed VIN, sorting, pagination and virtualization. |
| B14 | 6.4 | Search and results | Preserve queries, recent items, IME and keyboard | Use the shared segmented control with a solid fallback. Check bilingual result counts and query retention. Cap the mirrored label width after reproducing 7 px of narrow-screen overflow. |
| B15 | 6.4 | Filters and pagination | No whole-table flash or incorrect stale result | Expose pending refresh even with cached data. Distinguish empty, error, stale and loading states. |
| B16 | 6.5 | Record drawer | Reversible close, focus restoration and safe discard | Coordinate drawer resizing and return focus to Edit on cancel. Preserve discard confirmation. |
| B17 | 6.5 | Create and edit | Preserve field position, drafts and validation | Scroll to invalid fields and retain draft state. Check create, edit, cancel and server rejection. |
| B18 | 6.5 | Record attachments | Upload survives tab changes | Retain visited panels and show drag feedback. Check tab switching during uploads. |
| B19 | 6.5 | History and validity | Order, permissions and feedback remain correct | Separate author, timestamp and changes. Guard validity submission while saving. Check the timeline and permission states. |
| B20 | 6.6 | File list and tree | Stable selection across folder navigation | Differentiate entering and leaving folders. Reset paging on path changes and highlight the active tree item. |
| B21 | 6.6 | Context menu and batch bar | Keyboard, placement and dismissal | Anchor keyboard menus at the row. The new regression initially cleared selection on Escape. Honor consumed keys so the first Escape closes the menu and restores focus, the second clears selection. All seven file tests passed on rerun. |
| B22 | 6.6 | Create, move, rename | Validate paths and preserve destination | Focus newly created targets, preserve IME composition and prevent duplicate submissions. Check the shared naming dialog and move destination. |
| B23 | 6.6 | Transfers | Progress, failure, retry and cancellation | Align numeric progress and distinguish failed transfers. Check cancellation, retry and completion. |
| B24 | 6.7 | Settings and account | Check all panes, sign-out and long paths | Check all five settings panes, wrapping paths and sign-out error handling. Suppress repeated sign-out requests. |
| B25 | 6.7 | Team management | Approvals, roster, member dialogs and permissions | Refine roster, device expansion and approval states. Check member controls and permission boundaries. |
| B26 | 6.7 | Setup, join, import and recovery | Include pending, rejection, offline and retry | Keep setup, pending, rejected and recovery states distinct. Preserve legacy import redirects. This branch has no separate import editor. |
| B27 | 6.7 | Recycle, errors and missing routes | Confirmation, restore and return navigation | Improve recycle counts and reason focus. Offer localized return navigation on missing routes. Preserve restore behavior without adding permanent deletion. |
| B28 | 6.8 | Component audit | Inventory and bilingual layout review | Extend the control audit to legacy tabs. Check both languages, constrained widths, zoom and live drawer, file and settings states. |
| B29 | 6.8 | Performance and accessibility | Include interruption, high contrast and reduced motion | Measure scroll timing, keyboard focus, press geometry, interruption, opaque fallback and reduced motion. |
| B30 | 6.8 | Final verification | Full regression, evidence and disposable preview | Run the repository suites against disposable data and serve the final build on loopback. |

## Gate 1 evidence

- B01–02. The router covers login including registration, overview, setup, join, recycle bin, team, both ledger paths and import aliases, resources, search and missing routes. Recovery precedes routing. The batch map also covers the nested editors and settings. Baseline images of login, registration, overview and ledger are in the local component lab under `final/base6-*.png`. Earlier phase images serve as references for later gates.
- B03–05. Keep the shell and one Suspense boundary around routed content. Replace root opacity with label feedback. On a clean Edge session, the original 332-frame trace contained ten samples without a recognized surface. The final 298-frame trace contained zero. Minimum root opacity during locale changes rose from 0 to 1. This test samples DOM visibility, not every pixel on a physical display.
- B06–08. Correct the startup logo positioning and light surface contrast. The card resizes in place. The real demo account replay reached overview twice with a direct visit between runs. No review credentials or shortcuts ship in the product.
- B09–11. Retain the navigation spring and animate only the destination crumb. Six rapid language changes preserved typed text, four month changes returned to the initial date, and six rapid project changes settled on the last selection with 0 px vertical error. Keyboard language activation retained focus. Local screenshots are in `artifacts/component-lab/final/`, including `startup6.png` and `final6-*.png`.

### Gate 1 timing sample

Headless Edge at 1440 × 800, 30 warm-up frames and 240 measured frames per density, toggling months every 30 frames. The local response is the time between synthetic click dispatch and the observed month title update. It excludes device and display latency. See `artifacts/component-lab/final/calendar6.json`.

| DPR | P95 frame interval | P99 frame interval | Longest title update across nine changes |
| --- | --- | --- | --- |
| 1 | 8.6 ms | 9.2 ms | 13.3 ms |
| 1.5 | 8.5 ms | 9.1 ms | 12.2 ms |

These samples cover month navigation only. See Gate 2 for B29.

## Gate 2 evidence

B12–B27 were checked through the workflow suites and focused reviews described above. The register lists review scope, not a claim that every possible data combination was manually exercised. [Verification history](VERIFICATION-HISTORY.md) records the final suite and packaging results.

- B28. The Edge reduced-motion matrix covered 13 states × two languages × two widths (1440 and 390 CSS px). Chromium at 200% zoom added 26 states at 720 CSS px. All 78 passed the page overflow and table filter checks. Separate live navigation captured 50 views including all five settings panes on desktop. No page errors or horizontal page overflow were reported.
- B29. Across nine controls the maximum change in position or size on hover and press was 0 CSS px. No sampled control acquired an underline. The lowest sampled contrast was 5.16:1. Higher contrast and keyboard fallback checks passed. Six rapid language changes preserved typed input, four month moves restored the selected day and six project changes ended with 0 px selection error. Six sidebar traces kept the toolbar top, height and right edge stable. The 355-frame sign-in trace recorded no missing surface and a minimum root opacity of 1.
- B29 timing. At 1440 × 900, Edge and Chromium each scrolled the ledger and selected files at DPR 1 and 1.5. Each group used CSS, refraction, refraction, CSS in order, discarding 30 warm-up frames per run and measuring 240 frames per mode. Worst refraction P95 was 8.6 ms and worst P99 was 9.0 ms across eight groups. No filtered table cells or rows were found. Repeating the Gate 1 calendar workload gave worst P95 of 8.6 ms, P99 of 16.6 ms and a maximum observed local title response of 13.5 ms over 18 changes. These are local browser measurements, not hardware input-to-display latency.
- B30. Local automated verification passed. All three disposable links returned HTTP 200. The login replay reached overview before and after a direct visit. Review pages are excluded from the Windows build. Local evidence is under `artifacts/phase6-gate/`, `artifacts/component-lab/gate68/` and `artifacts/component-lab/final/`. The developer subsequently [accepted the final local preview](VERIFICATION-HISTORY.md#phase-6-gate-2--desktop-workflows).

## Review gates

The developer accepted B01–B11 before B12 began. Final developer review followed B30. Keep automated checks separate from developer acceptance.

Target zero blank frames, focus losses, lost input and unintended layout jumps, no fixed-button scale or displacement, selection within 1 CSS px, first local response within 50 ms, P95 frame interval at most 16.7 ms and P99 at most 22 ms on the reference workload. Report samples and gaps. Full browser and unit suites must pass. Never use a business profile for demos.
