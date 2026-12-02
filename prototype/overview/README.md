# Selected calendar-first overview prototype

This prototype explores the business interface confirmed in the requirements review. It uses a light content surface, Stellantis website blue `#243882`, system typography, restrained toolbar transparency, and actual React/Ant Design components. It follows the user-adopted Apple interface guide. The prototype reuses Ant Design; applecn migration remains a separate design decision.

## Run and export

From the repository root, after installing the existing web dependencies:

```powershell
node prototype/overview/build.mjs
```

Open `prototype/overview/dist/preview.html` directly in a browser. The build exports the selected A layout without the comparison bar. An optional output filename can be passed to `build.mjs` or `export.mjs`. The export inlines the compiled JavaScript, CSS, and wordmark, so it works offline without a local server.

If another existing checkout supplies the dependencies, set `STLA_TDM_PROTOTYPE_DEPENDENCIES` to its absolute `web/node_modules` directory before building. No new application dependencies are required.

## Layout question and comparison

Which information should lead the workspace home before a project is selected?

| Variant | Structure | Primary action |
| --- | --- | --- |
| `?variant=A` | Full month and daily activity above project cards | Select an operation date |
| `?variant=B` | Project directory rows with a compact calendar/activity rail | Open a project |
| `?variant=C` | Week strip above a wide daily activity feed and project rail | Inspect recent changes |

The floating comparison bar cycles through A/B/C and displays the selected date and project filter. Left/right keys cycle when focus is outside input controls, calendars, and overlays. The URL uses `replaceState`, so reloading retains the selected variant. All three share the same in-memory data, selected date, filter, and project/detail flows. The comparison controls are enabled in Vite development or explicit `prototype` mode; an ordinary production build renders A without them.

The standalone comparison extends the existing isolated overview prototype. It does not introduce a production application route. The user selected A (calendar first) on 2026-12-02. Other screens use the current prototype as their design basis. The selected export hides comparison controls, renders A, retains the existing wordmark as a blue mask on the sidebar surface, and omits the top-right avatar. B/C remain archived comparison source. To reproduce comparison mode, run Vite with `--mode prototype` and then `export.mjs`. Primary source: branch `prototype/overview`, draft PR #44. Business requirements: PR #43.

## Scope

- Workspace overview with month navigation, day selection, keyboard calendar navigation, daily activity, and project filtering.
- Project cards opening a project ledger, plus independent project-file navigation.
- Record creation with required vehicle identifier/test name, optional fields, and subsequent attachment metadata.
- Basic edits with readable field history, and submitter-owned validity controls.
- Unified project search, nested folders, rename/move interactions, and file-to-record associations.
- Chinese/English UI, mobile navigation, narrow-screen drawers, and keyboard-scrollable tables.

All data and mutations stay in memory and reset on reload. File selection adds metadata only. Download actions explain the preview boundary. The sample `Test data` folder illustrates record/file associations; automatic production filing remains to be designed. Dates are fixed to the review example of 2026-12-02.

Application sign-in, account registration, persistent data, backend endpoints, and lock/publish logic are outside this prototype's implementation scope. Existing source behavior is documented by the main project documents. The reviewed business requirements and design decisions are tracked in PR #43.

## Verification

Built with the installed React/Ant Design development dependencies and Vite. New source passed oxlint. Real Edge checks covered calendar activity/month/keyboard behavior, details and history, submitter-only validity, two-field registration, empty attachments and later file selection, linked project-file visibility, unified search, nested folder creation/rename, file moves retaining registration links, Chinese/English switching, and 390 px navigation/form/file layouts. Checked reduced-motion mode, document overflow, and browser page errors. Screenshots were reviewed at desktop and 390 px widths.

The `responsive-table` Modern Web Guidance guide informed semantic table headers, a fixed identifier column, and a named focusable horizontal scroll container. The one-file prototype bundle is intentionally self-contained; its size and production behavior need reassessment when implementing the chosen design in the application.

The three-layout comparison was additionally checked in real Edge at 1440x1000 and 390x844 for URL/reload behavior, selected-date retention, arrow-key exclusions, project navigation, document overflow, and page errors. The `accessibility` guide informed native switcher buttons, distinct arrow labels, a polite state announcement, and visible focus outlines.

The selected prototype places STLA-TDM in the toolbar breadcrumb in place of Workspace. The sidebar retains only the Stellantis wordmark above navigation. Its project section uses a native expandable disclosure with a folder icon and chevron; the separate create-project button remains available when the list is collapsed. Project navigation scrolls within the sidebar when needed.
