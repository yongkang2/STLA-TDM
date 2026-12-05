# Frontend Conventions and Overview

Read this reference when changing application UI, localization, routing, layers, motion, or the activity calendar. Visual decisions belong to [DESIGN.md](../DESIGN.md); user interaction and UI acceptance belong to [UX-CONTRACT.md](../UX-CONTRACT.md).

## Interface language

The browser UI supports `zh-CN` (Simplified Chinese) and `en-US` (English). All UI strings live in `web/src/i18n/en-US.json` and `web/src/i18n/zh-CN.json` and are rendered through a single translation function by key; components contain no hard-coded UI strings. On first launch the locale follows the browser language: `zh-*` maps to `zh-CN`, anything else to `en-US`. The selection is stored per local account in the SQLite user preferences (before sign-in, in browser `localStorage`) and is applied immediately without a page reload. Switching updates the Ant Design `ConfigProvider` locale, date formatting (dayjs locale), accessible names, and `<html lang>`.

The frontend maps stable API error codes to localized messages. Missing keys fall back to `en-US`; a missing `zh-CN` key fails the type check. The interface-language rules below apply to every feature.

## Frontend development

Avoid unnecessary helper labels and explanations; let the layout itself do the explaining.

The frontend uses the font sizes, colors, spacing, and motion from the [visual specification](../DESIGN.md), and handles lists, forms, and feedback according to the [UI interaction conventions](../UX-CONTRACT.md). The Ant Design theme and shared application styles are maintained in `web/src/app/`, and the wordmark and fonts are shipped with the local program. Before delivering UI changes, check structure, visual hierarchy, interaction states, content, and the component system against the [five-pass UI review](../UX-CONTRACT.md#five-pass-ui-review).

### Overview activity

`GET /api/overview/activity?from=&to=&projectId=` in `server/Features/Overview/` folds the existing published project logs into one feed: record registrations, basic edits and validity changes come from `Experiment.History` (shared-folder receipts) and uploads from the upload index (`ParentKind` experiment or folder). Record upload/withdrawal history is excluded from that record-event projection; the upload index emits each upload once, and withdrawal is not a basic edit. There is no separate audit source. `from`/`to` are ISO instants, `to` exclusive, at most 70 days; a missing or invalid window returns 400 `field-invalid`, an unknown project 404, and a device or member that is not approved is refused at the service boundary. Items are newest first with the actor, project, record or upload, and `stale` is true when the shared drive cannot be reached.

The browser buckets items by its own local date. The web feature lives in `web/src/features/overview/` (`OverviewPage`, `Calendar`, `calendarDays`) with `web/src/api/overview.ts`. The current date window and project filter identify the displayed response. Switching either cancels the superseded request and shows loading until the matching result is available. Activity leads with the record or file name and opens the source through the existing record or folder route. Project cards use the shared catalog's project order.

### Account screens

`/login` hosts sign-in and registration. Both modes use `AuthField` for labeled inputs, field feedback and the keyboard-operated password visibility button. `web/src/app/glass.css` owns the shared glass surface and button treatments, including the opaque and reduced-motion variants. The light account palette and form layout are scoped to the account page. Language changes update the existing fields in place, and switching between sign-in and registration clears the password and resets its visibility.

An interrupted registration can leave an account saved even when the browser receives no confirmation. The form retains input and prompts the user to try signing in with the same credentials or retry registration. The existing account service handles both actions and still rejects duplicate usernames. Remembered sessions and protected destinations use the existing session and routing contracts.

### Workspace navigation

`AppShell` owns the glass sidebar, toolbar, account menu and responsive left navigation drawer. It uses the light Ant Design theme and adds `shell-light` on `<html>` for portaled overlays. The desktop sidebar resizes from 200 to 360 CSS px and collapses to a 64 px icon rail. Its Projects button opens a native popover in rail mode. Dragging a project grip or pressing Up or Down on its focused grip changes the presentation order. The order persists in browser storage keyed by the local account ID and is independent of the catalog. An accessible separator resizes the sidebar with Left and Right, and Home and End select its limits. The current sidebar entry drives one sliding highlight. Reduced motion disables the slide and reorder animations.

`ScopePage` owns the project header, segmented switch, persistent project search and the active view/results. `ExperimentsPanel` exposes only validity filtering and service paging; record actions and History live in `ExperimentDrawer`. Legacy category/test and record-original links resolve into these views. `ResourcesPanel` owns the folder tree, breadcrumb, subfolders and file action table, reusing UploadsSection's transfer/retry path. The removed browser workflows have no navigation or components; their service contracts remain in place.

The record form keeps its Ant Design inputs mounted while an in-drawer discard confirmation takes focus. The administrator account menu opens `/recycle-bin`. Project actions use a modal, while a published-record confirmation replaces the drawer body and restores focus to its trigger on cancellation. Both keep one operation ID across retries of the same attempt. The bin shows independently deleted records under deleted projects with their restore buttons disabled until the project is restored.

### Replacement and regression boundaries

Follow the [replacement procedure](../agents/ui-replacement.md) when changing this workspace. Keep old URL parsing at the routing boundary and render the canonical page. Shared components may suppress retired actions, but must retain accessible pending/failed transfer recovery and stable operation identities. The PRD owns capability disposition; the UX contract owns the expected navigation and actions.

The rendered App and Resources suites assert removed controls, role/locale differences, legacy destinations and resumed item IDs. Existing RecordOriginalsTests owns real legacy/archived/name-collision and publication-retry fixtures. The [workspace regression command](../guides/run-and-release.md#workspace-regression-check) additionally runs Chromium against the real local service and saves desktop/narrow screenshots and failure traces; no fake API stands in for that service.

### Shared theme and API client

 `web/src/app/theme.ts` holds the values from the DESIGN.md YAML and maps them to the Ant Design `ConfigProvider`; `web/src/index.css` holds the shared application styles and layout. Encode Sans and its license live in `web/public/fonts/` and the wordmark in `web/src/assets/`; both ship with the build output served by the local service. Routing uses `react-router`. `web/src/api/client.ts` provides `apiFetch`, which turns the server's `{ code, message }` body into an `ApiError`; the stable error codes match `ErrorCodes` in `server/ApiError.cs`, plus the browser-only `unavailable` (local service unreachable) and `unknown`.

The UI renders each code through the `error.<code>` message keys, and the server `message` is an English diagnostic that is never shown directly. Front-end tests use Vitest and Testing Library (`npm test`). The login page's star-orbit entrance animation, the GSAP drawer, and the business pages are added with their features.

### Overlay levels and motion

 `web/src/app/Layers.tsx` provides `LayerDrawer` and `LayerModal`, which features use instead of Ant Design `Drawer` and `Modal` (one-line confirmations still use `Modal.confirm` or `Popconfirm`). Which one a feature uses follows the [overlay rule](../UX-CONTRACT.md#components-and-feedback), and the look follows [Overlay Levels](../DESIGN.md#overlay-levels). Long multi-step work would use a route instead of an overlay; 1.0.0 offers no Excel import UI. `web/src/app/motion.ts` holds the shared easing and durations for GSAP (`gsap` dependency); the layers, the page entrance, the sliding navigation highlight and the sidebar collapse use it, and it reports reduced motion so every transition can show its end state directly. `web/src/test/setup.ts` makes jsdom report reduced motion, so tests check states, not animation.

### Overlay and motion rules

- Choose the container by how much the task holds and whether the engineer must read the page beside it: a route for long multi-step work or wide editable tables, `LayerDrawer` for details, record forms and result lists read against the page, `LayerModal` for short blocking decisions. Do not import Ant Design `Drawer` or `Modal` in features, except `Modal.confirm` for one-line confirmations.
- Never stack overlays for one task. Forms and confirmations that need space for error and retry feedback replace the drawer content and return to it. Use `Popconfirm` next to the action for a short confirmation without that feedback.
- A drawer gives its context (for example the test) through `context` and names the record or form in `title`. A route-level page shows its parent in the breadcrumb and returns there when done.
- An overlay stays mounted while it animates out. Drive it with a separate open flag, or keep the last shown data in state, so its content does not disappear mid-exit.
- Animate only transform and opacity with GSAP, using the easing and durations from `motion.ts`, and skip the animation when `reducedMotion()` is true. CSS handles hover and press feedback (120 ms). Never animate width, height, margins or position, and add no looping or decorative motion.
- Keep spacing on the 4 px scale from the `--space-*` tokens, and use the text roles (`--text`, `--muted`) instead of opacity for secondary text.

### Interface language rules

- Render every UI string through the translation function in `web/src/i18n/` by key; do not hard-code UI strings in components.
- Every new or changed UI string is added to both `en-US.json` and `zh-CN.json` in the same change.
- English is the source and key language: keys are English, and `en-US.json` is the reference text and fallback.
- Locale-dependent output (Ant Design `ConfigProvider` locale, dayjs date formatting, accessible names, `<html lang>`) follows the current locale and updates on switch without a reload.
- Server errors are displayed by mapping their stable error codes to localized messages. User data is shown as entered and never translated.
