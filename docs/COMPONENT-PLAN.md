# Phase 5 · Shared controls

Preserve the Phase 4 layout, typography, bilingual copy, information density, brand, permissions and workflows. This plan governs component reuse. It does not approve a new visual direction. Keep the existing [material gates](MATERIAL-PLAN.md) distinct. Record evidence, failures and retests below before changing any status.

| Phase | Scope and exit criteria | State |
| --- | --- | --- |
| 5.0 | Inventory every source control including conditional, compact, recovery, destructive, keyboard and generated actions. Assign owners and target roles. | Source baseline recorded. Runtime reconciliation in 5.6. |
| 5.1 | Deliver 15 interactive exhibits, native A, tuned B and quiet C, state variations, grouped actions and current controls for comparison. Verify offline and without credentials. | Gate 1 accepted. P2 limited to primary actions after review. Preserve the accepted desktop glass choices. |
| 5.2 | Build shared React controls and tokens for geometry, surfaces, focus, icon bounds, motion, fallback and accessibility using the approved exhibit. Cover prop forwarding, refs, forms and busy state. | Shared controls implemented. See Gate 2. |
| 5.3 | Migrate A01–A09 everywhere including custom triggers, internal icons, confirmation pairs, compact and loading variants. Check actions by role across pages. | Implemented. See Gate 2. |
| 5.4 | Migrate fields, filters, choices, tabs and switches. Verify drag, cancel, click, keyboard, route changes, resize and rapid reversal. No hover growth or second bounce in the tuned selector. | Implemented. See Gate 2. |
| 5.5 | Align menus, drawers, dialogs, hints, progress, empty, stale and error feedback. Verify stacking, focus return, dismissal, clipping and retry. | Implemented. See Gate 2. |
| 5.6 | Reconcile every inventory entry against the running app. Include identity, setup, recovery, overview, navigation, settings, projects, ledger, attachments, files, search, recycle, team and hidden states. Track generated controls at each host and record justified exceptions. | Implemented. See Gate 2. |
| 5.7 | Enforce a source guard against new bypasses and visual regressions. Repeat unit, build, lint, browser, scale, accessibility and Phase 4 performance checks. Deliver a disposable signed-in preview. | Implemented. See Gate 2. |

**Gate 1** passed after the fixed-button follow-up. The developer selected P2 and authorized 5.2–5.7. Use the desktop lab default A2 for moving controls where a separate preset was not specified. **Gate 2** follows 5.7. Provide a local isolated session with no credential entry, no business data and no authentication bypass in the product. No intermediate approval or implicit PR authorization.

## Acceptance rules

- Apply one component per intent and density. A01 primary, A02 secondary, A03 utility, A04 destructive confirmation, A05 destructive entry, A06 icon, A07 close, A08 inline text, A09 directional. S for dense rows, M for default actions, L for identity actions. Dedicated controls retain semantics such as sort, tab, date, tree and disclosure.
- Inspect rest, hover, press, focus-visible, active, selected, disabled, pending, error and recovery where applicable. Preserve layout under loading and long labels. Test pointer, touch, Tab, arrows, Enter, Space and Escape as applicable. Preserve native links and submit behavior.
- Compare Chinese and English at desktop and narrow widths, reduced motion and transparency, forced colors, increased contrast and unsupported filtering. Keep normal text at least 4.5:1. Carry over [performance and scale checks](MATERIAL-PLAN.md#46-motion-and-performance). Separate device emulation from native display checks.
- Each migration must retain an inventory trail, test the rendered state and business outcome, and record evidence. Keep failures, unsupported environments and exceptions visible. No blanket approval from static analysis or compilation.

## Evidence

### Gate 2 · Follow-up on desktop controls

- Share section panels between the team roster and record drawer. Preserve the request count, keyboard selection and mounted panels. Use the product blue for the notification switch.
- Keep Edit at the leading edge of the drawer and Move to recycle bin at the trailing edge. Give both icons and labels. Align Save validity with its choices on the right. Allow wrapping if space is exhausted.
- Apply a single moving glass surface to the active sidebar item. Preserve its spring and opaque fallback. Follow [Apple sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) and [typography](https://developer.apple.com/design/human-interface-guidelines/typography). The 15/14/13 px defaults are project choices for desktop readability.

### Gate 2 · Desktop revision, 2026-12-20

1. The developer delegated remaining decisions. The shortlist is directional. Retain the signed-in layout, density, both languages and the approved project selector. Review the running app directly. No picker decisions are required.
2. Official references checked. [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/), [materials](https://developer.apple.com/design/human-interface-guidelines/materials), [buttons](https://developer.apple.com/design/human-interface-guidelines/buttons), [toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars), [search](https://developer.apple.com/design/human-interface-guidelines/search-fields), [pickers](https://developer.apple.com/design/human-interface-guidelines/pickers), [sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars), [lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables), menus, settings, account access, launch, fields, progress and accessibility. Apple reserves emphasis for likely actions and uses material hierarchy to distinguish controls from content. The [Tahoe introduction](https://www.apple.com/newsroom/2025/06/macos-tahoe-26-makes-the-mac-more-capable-productive-and-intelligent-than-ever/) describes translucent navigation. The [iCloud calendar guide](https://support.apple.com/guide/icloud/customize-the-calendar-view-mm6b1a9ed4/1.0/icloud/1.0) and [Drive guide](https://support.apple.com/en-gb/guide/icloud/mmebf050837b/icloud) document computer workflows. No signed-in iCloud session or pixel-level official comparison. Checked Apple Design Resources catalog only. No Apple fonts, symbols, templates or photographs redistributed.
3. Existing React 19, Ant Design 6 and Glisse 1.0.2 implement web approximations. No new library or license. The [applecn repository](https://github.com/STiXzoOR/applecn) describes Base UI and platform tokens and its [license](https://github.com/STiXzoOR/applecn/blob/main/LICENSE) is MIT. Version, button docs and author skill could not be verified. Style detail, interactive homepage, Focus, Today, Music, Files, Weekend and Reading examples each returned an access error and remain unreviewed. No community assets or design decisions used.
4. Project choices. Startup retains real stage text. Account and setup screens share clear fields and unboxed secondary actions. Projects use flat tools, text links and a scoped search field. The calendar separates selection, today and activity. Details use Glisse with an Ant solid alternative. Edit and recovery forms retain labels. File trees, batch tools, menus, team, recycle and account controls share action roles. Settings have icon labels and arrow navigation. Keep destructive entries distinct from commits. No hover or press underline. Preserve solid fallback and reduced motion.
5. See [verification history](ACCEPTANCE.md#verification-history) for sample sizes and failures. Developer review remains pending.
6. Local product bundle and test-service screenshots refreshed. Earlier comparison labs remain historical. No published homepage, remote deployment or offline release was requested.

### Gate 2 · Earlier review

Developer review rejected blanket P2 feedback. Keep the approved registration/files selector. P2 remains a candidate for prominent commits such as New record and Save. Separate inline data, toolbar icons, navigation, secondary actions, destructive entries and persistent tabs. The earlier migration counts establish source coverage only. Visual acceptance is open.

Run `node component-lab/build.mjs --picker` from web. Open `artifacts/component-lab/picker.html`. The 11-item shortlist links to the same IDs as the page lists. Each sample compares four treatments within its own role. The local export records only chosen IDs, pages, names, letters and treatments. Repeated data rows share a control, as do related labels within a tab strip. Recommendations and preview interactions do not authorize product changes.

The fixed toolbar must stay outside the translated table. Its leading edge tracks rail width while its top, trailing edge and rail gap remain stable. Check both directions and rapid reversal at the page top and after scrolling. The motion regression covers normal toggles.

### Gate 1 · Fixed buttons only

Run `node component-lab/build.mjs --buttons` from web to build the offline `artifacts/component-lab/buttons.html`. P1 darkens the fill, P2 adds an inset shadow and subdued highlights, and P3 softens the shadow and scales to 98.5% around a fixed center. Reduced motion removes the shrink. The comparison toggle holds all 33 samples in their pressed state without triggering actions. The sliding controls and earlier labs are unchanged. The developer chose P2.

Both `node component-lab/check-buttons.mjs` and its `msedge` run passed offline. Checked pressed geometry and colors, selected pointer presses with movement, Space, release, reduced motion and both languages at 1366 (initial Chinese capture), 1440, 1024, 900 and 390 px. Chromium initially counted a temporary inert Glisse copy during prewarming. Targeting direct action children resolved the test mismatch and both browsers passed on rerun.

### Gate 1 · Desktop motion follow-up

The developer prefers the original A appearance and wants less growth for mouse and keyboard input. From web run `node component-lab/build.mjs --desktop` and open `artifacts/component-lab/desktop.html` offline. The four fixed panels expose the same buttons, switch and project selector. The top picker changes the other exhibits. A retains native growth. A1, A2 and A3 retain 15%, 25% and 40% of the extra travel, respectively. These are multipliers of added size, not percentages of the resting dimensions. The earlier A/B/C file remains available. Gate 1 subsequently passed.

The tuned controls retain Glisse rendering. Lens growth uses the library CSS properties. A build-only adapter in `web/component-lab/desktop-motion.mjs` adjusts the hardcoded Glisse 1.0.2 button, switch and slider growth and spring response. It checks for the expected source fragments and leaves installed dependencies and production builds unchanged. Do not carry the prototype transform into production by default. Validate a maintainable implementation against the chosen sample in 5.2–5.4, including actual navigation, repeated gestures and focus.

Run `node component-lab/check-desktop.mjs msedge` and repeat without the channel argument. Both offline runs passed 24 layout combinations per engine (1440, 720 and 390 px, two languages and four presets), hover and held geometry, the release trace, A2 keyboard and reduced motion checks. The first test found switch overflow and invalid synthetic pointer capture. Added room around the switch, used browser mouse input and allowed springs to settle before size sampling. The tuned selectors had no measured reversal of the horizontal center in 40 frames after a 72 px drag.

| Preset | Held Save width (54 px idle) | Held icon width (32 px idle) | Held lens (95 × 28 idle) | Edge P95/P99 ms | Chromium P95/P99 ms |
| --- | --- | --- | --- | --- | --- |
| A | 60 | 38 | 119 × 44 | 33.3 / 41.6 | 33.4 / 66.6 |
| A1 | 54.9 | 32.9 | 98.6 × 30.4 | 33 / 33.4 | 66.8 / 100 |
| A2 | 55.5 | 33.5 | 101 × 32 | 25.1 / 33.4 | 16.8 / 33.4 |
| A3 | 56.4 | 34.4 | 104.6 × 34.4 | 33.4 / 49.9 | 50 / 66.7 |

These are exploratory headless animation frame intervals under repeated presses and drags at 1440 × 980 with all four samples visible. Two passes in opposite order, 30 warm-up intervals and 120 retained per pass. Raw local files are msedge-desktop.json and chromium-desktop.json under artifacts/component-lab. Long frames remain and load varies. Do not infer a causal speedup from smaller growth or treat these as production scroll tests.

### Gate 1 · Source baseline

[Frozen inventory](../web/component-lab/baseline.json) columns are source file relative to web/src, original line, tag or generated action, proposed role and source hint. The AST scan recorded 339 entries in 44 files. These are sites, not unique controls. The list includes wrappers and their callers, menu definitions, conditionally rendered actions and host-level entries for library controls. The 99 direct declarations comprise 51 native and 48 Ant Design buttons. Of these, 87 map to A01–A09 and 12 to specialized controls (menu trigger, sort, disclosure, calendar, recent option, segment or tab).

The baseline scanner uses the pre-migration source order for manually classified buttons. Freeze the JSON during migration. Track replacements against these original sites. Do not use the positional assignments to classify new code. The 5.7 guard must inspect actual implementations.

| Generated or implicit surface | Reconciliation required in 5.6 |
| --- | --- |
| Drawer, modal, alert, confirmation | Close A07, cancel A02 and submit A01 or destructive A04 by decision. Include hidden or locked controls, nested discard and busy state. |
| Menus, breadcrumbs, tree and table | Row and keyboard triggers, permissions, chevrons, overflow items, sorting, resizing, select-all and partial selection. Check page numbers and both A09 arrows. |
| Inputs and options | Clear A06, password visibility, picker arrows, autocomplete results, radio icons, file pickers, drop targets and retry after interrupted uploads. |
| Status and overlays | Toast undo and shortcut, contextual help, tooltip anchoring, recovery actions, loading, stale data and conditional empty states. |

### Gate 1 · Lab

Local checks passed with `node component-lab/check.mjs msedge` and `node component-lab/check.mjs` from web. Each browser ran offline and checked 18 layout combinations (1280, 720 and 390 px, Chinese and English, A/B/C). Sampled B and C for hover width, drag, 30 release frames, rapid reversal, keyboard selection and final alignment within 1 px. Checked B with touch emulation and reduced motion. Exercised disabled actions, dialog dismissal, invalid and saved names, context menu, numeric controls, upload interruption and retry, file selection and inventory filtering. No requests over HTTP or page errors occurred.

Review caught pale destructive text, 4 px comparison overflow, an overextended baseline track and 16 px slider lens overflow. Corrected the foreground, grid sizing and lens allowance, then repeated both browser runs. Lab lint and documentation checks passed. These are prototype checks only. See Gate 2 for product checks.

From web, run `node component-lab/build.mjs`. Open `artifacts/component-lab/index.html` from the repository root. It is a standalone file with bundled React, Glisse and synthetic data. It needs no server, account, storage or session. The product entry point is unchanged.

The first screen compares project selectors side by side. A uses the library selector. B uses a Glisse glass marker with a controlled track, fixed geometry and a single non-overshooting transition. C uses a plain marker. The global selector changes buttons and segments. The other exhibits share one baseline. Exhibit 14 is a simulated workspace and 15 compares representative Phase 4 styles, not a running router. Exhibit 16 filters the source inventory. See 5.4 for the production route checks.

### Gate 2 · Local implementation and checks

- **5.2** [Action](../web/src/app/Action.tsx) owns P2, busy and disabled behavior, native refs and form attributes. [Control styles](../web/src/app/controls.css) also cover generated Ant actions. Dense buttons use native elements. Tests cover external form submission, secondary clicks, busy suppression, tab selection and download links.
- **5.3** All 99 direct sites migrated. A01 through A09 counts are 13, 4, 38, 2, 5, 14, 0, 10 and 2. A07 lives in generated close controls. Eleven composite parts retain menu, sort, disclosure, date, option, segment and tab semantics. The three reclassifications are labeled CopyValueButton (A06 to A08), ResourcesPanel folder toggle (A06 to A03) and UploadItemRow details (Disclosure to A03 with aria-expanded). All three carry visible text.
- **5.4** [Choices](../web/src/app/Choices.tsx) owns the two glass controls and Ant alternatives. Keep the 13 native input sites for text, browser pickers and choice semantics under shared styling. An overly broad reorder selector scaled the lifted lens. Router lag also reversed its center by 5.34 px. Scoped the style and used optimistic selection until navigation commits. The live Edge sample measured a 101 × 32 px held lens, under 0.01 px reverse movement in 40 release frames and a 40.36 px held switch thumb. Verified rapid reversal, keyboard return, pointer cancellation, touch emulation and fallback with unsupported filtering.
- **5.5** Preserve the layer, menu, upload and status owners. Disable Ant waves and automatic spacing. A generated primary action grew by 2 px on press. Fix its border width, align secondary hover and use 32 px for both close controls. On the running build, New record and Open recycle bin matched through rest, hover and press. Sampled drawer and modal pairs kept their bounds. The rail test exposed a 2 px center error. Restored compact sizing for the sidebar and project add buttons. All three collapsed icon centers measured zero offset on retest.
- **5.6** Reconciled the frozen inventory by file and source order against current JSX roles, menu definitions and generated hosts. Both branches of each choice now resolve through one shared call. All 339 entries accounted for across 44 original files. The local mapping is artifacts/component-lab/final/sites.json. This is source coverage. Runtime checks exercise representative states and business journeys, without claiming every permission and data combination was manually viewed.
- **5.7** The [lint guard](../web/scripts/check-controls.mjs) detects direct JSX buttons, button inputs, literal button roles and named or namespace imports bypassing shared button and choice owners. The workspace regression samples route changes and lens reversal, pressed geometry, color and shadow. See [verification history](ACCEPTANCE.md#verification-history) for run results and limits. Gate 2 requires developer review of the disposable local service.
