# Overview interaction prototype

This prototype explores the business interface confirmed in the requirements review. It uses a light content surface, Stellantis website blue `#243882`, system typography, restrained toolbar transparency, and actual React/Ant Design components. It follows the user-adopted Apple interface guide. The prototype reuses Ant Design; applecn migration remains a separate design decision.

## Run and export

From the repository root, after installing the existing web dependencies:

```powershell
node web/node_modules/vite/bin/vite.js build --config prototype/overview/vite.config.mjs
node prototype/overview/export.mjs
```

Open `prototype/overview/dist/preview.html` directly in a browser. An optional output filename can be passed to `export.mjs`. The export inlines the compiled JavaScript, CSS, and wordmark, so it works offline without a local server.

If another existing checkout supplies the dependencies, set `STLA_TDM_PROTOTYPE_DEPENDENCIES` to its absolute `web/node_modules` directory before building. No new application dependencies are required.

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
