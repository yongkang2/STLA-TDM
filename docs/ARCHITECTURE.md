# STLA-TDM Architecture

STLA-TDM is a Windows local browser/server application: one ASP.NET Core process per computer serves React pages and the local API; SQLite keeps accounts, drafts, pending operations, and a rebuildable query index. The SMB share holds published receipts, metadata, manifests, and original files. No central application server is required.

The [PRD](PRD.md) owns product requirements; the [contribution guide](DEVELOPMENT.md#current-status) records current scope and verification limits. Technical details below describe the current implementation, with retained historical APIs and replay independent of the current UI.

## Read by change

For record validity, see AC05, ExperimentDrawer.tsx and ExperimentService.cs; for recycle and restore, see AC18, the catalog feature and RecycleBinPage.tsx. File placement and download use AC08 and AC13; offline retry uses AC10 and AC18. The [acceptance cases](ACCEPTANCE.md) define expected outcomes.

| Change | Read before editing | Owning code |
| --- | --- | --- |
| Sign-in, setup, approval, or revocation | [Identity and workspace](architecture/identity.md) | `server/Features/Identity`, `Workspace`, `Team` |
| Registration, edits, validity, import, history, or search | [Ledger and search](architecture/records.md) | `server/Features/Experiments`, `Search`; corresponding `web/src/features` |
| Folders, originals, streaming, withdrawal, or material moves | [Files and catalog](architecture/records.md#files-and-catalog) · [Upload engine](architecture/records.md#upload-engine-download-and-withdrawal) | `server/Features/Catalog`, `Uploads` |
| Receipts, locks, offline queue, retry, snapshots, or takeover | [Shared publishing](architecture/sync.md) | `server/Storage/SharedFolder`, `server/Features/Sync`, `Uploads` |
| Local profile, migrations, cache, recovery, or executable | [Local data and recovery](architecture/identity.md#local-data-and-recovery) | `server/Storage`, `server/Features/Experiments/CacheBudget.cs`, `scripts/release/publish.ps1`, `scripts/release/install-desktop.ps1` |
| UI, localization, calendar, routing, layers, or motion | [Frontend conventions](#frontend-architecture) · [UI decisions](UI.md#approved-design-direction) | `web/src/app`, `web/src/features`, `web/src/i18n` |

### Regression trace

Use these code/test entry points with the owning requirements in the PRD and acceptance procedures, not as a substitute for them.

| Area / acceptance | Frontend owner | API regression files under tests/Api.Tests | Browser regression under web/e2e |
| --- | --- | --- | --- |
| Account AC01 | account | [IdentityTests.cs](../tests/Api.Tests/IdentityTests.cs) | [account.spec.ts](../web/e2e/account.spec.ts) |
| Approval AC02 | workspace, team | [WorkspaceTests.cs](../tests/Api.Tests/WorkspaceTests.cs), [TeamTests.cs](../tests/Api.Tests/TeamTests.cs) | [team-setup.spec.ts](../web/e2e/team-setup.spec.ts) |
| Project and validity AC03, AC04, AC05 | catalog, experiments | [CatalogTests.cs](../tests/Api.Tests/CatalogTests.cs), [ExperimentTests.cs](../tests/Api.Tests/ExperimentTests.cs) | [projects.spec.ts](../web/e2e/projects.spec.ts), [glass-journey.spec.ts](../web/e2e/glass-journey.spec.ts) |
| Files AC08, AC13 | resources, uploads | [FolderOrganizationTests.cs](../tests/Api.Tests/FolderOrganizationTests.cs), [RecordOriginalsTests.cs](../tests/Api.Tests/RecordOriginalsTests.cs), [UploadTests.cs](../tests/Api.Tests/UploadTests.cs) | [workspace.spec.ts](../web/e2e/workspace.spec.ts), [glass-journey.spec.ts](../web/e2e/glass-journey.spec.ts) |
| Offline AC10 | sync, workspace | [SyncTests.cs](../tests/Api.Tests/SyncTests.cs), [RegistrationRecoveryTests.cs](../tests/Api.Tests/RegistrationRecoveryTests.cs) | [glass-journey.spec.ts](../web/e2e/glass-journey.spec.ts) |
| Recycle AC18 | catalog, resources | [CatalogTests.cs](../tests/Api.Tests/CatalogTests.cs), [ExperimentTests.cs](../tests/Api.Tests/ExperimentTests.cs) | [glass-journey.spec.ts](../web/e2e/glass-journey.spec.ts) |
| Recovery and upgrade AC14, AC15 | recovery, workspace | [RecoveryTests.cs](../tests/Api.Tests/RecoveryTests.cs), [StorageTests.cs](../tests/Api.Tests/StorageTests.cs), [SnapshotTests.cs](../tests/Api.Tests/SnapshotTests.cs) | package smoke and manual company gates |

The app composition layer wires feature providers. Cross-feature coupling requires an explicit architecture decision. The [documentation check](../scripts/check-docs.mjs) enforces API/localization dependencies.

## 1. Technology Stack and Rationale

Each computer runs one local web process that serves both the browser pages and the API. Engineers collaborate through the existing SMB file share. Actual compatibility with company endpoints is accepted on standard computers according to [acceptance case AC15](ACCEPTANCE.md).

| Layer | Choice | Rationale for this project |
| --- | --- | --- |
| Browser UI | React, TypeScript, Ant Design | The ledger, forms, folder browser and upload can use mature table and form components directly. TypeScript keeps field names, nullable values, and upload states consistent across pages; the server still validates input independently. |
| Frontend build | Vite | Builds pages during development and produces static files at release time, distributed with the local service. Engineer computers only need a browser and the release package. |
| Local service | C#, ASP.NET Core 10 LTS, Kestrel | One process handles authentication, business rules, and streaming of large files. The self-contained package includes the runtime, and Kestrel listens only on `127.0.0.1`, suitable for unzip-and-run on each computer. [Microsoft self-contained deployment](https://learn.microsoft.com/zh-cn/dotnet/core/deploying/) |
| Local database | SQLite, Microsoft.Data.Sqlite | Local transactions save drafts and pending sync operations together, and SQL indexes support paginated queries by VIN. Indexes can be evicted; original files stay on the shared drive. Each computer opens its own local database, and team data is exchanged through shared publish records. [SQLite over a network file system](https://www.sqlite.org/useovernet.html) |
| Team storage | Existing company SMB shared drive, Windows file permissions | Shares original files, directories, and publish records. Reuses the company's existing file access paths, coordinates publishing through a short-lived write lock per project, and lets engineers read only the target files they need from datasets of tens to hundreds of GB. |
| Local identity protection | ASP.NET Core password hashing, cookie authentication, Data Protection, and Windows DPAPI | Passwords are verified by hash, and "remember me" relies on revocable persistent sessions. Local keys are protected per Windows user, so valid sign-ins on approved devices continue after an application version change. |

## 2. Project Directory Structure

| Path | Purpose |
| --- | --- |
| `AGENTS.md` | Repository-wide agent entry and task triggers |
| `README.md` | Project and documentation entry |
| `docs/guides/` | Running, workspace operation, and load simulation |
| `docs/ACCEPTANCE.md` | Functional, performance, upgrade, and company acceptance |
| `docs/architecture/` | Technical contracts by change area |
| `docs/DEVELOPMENT.md` | Development, issue and triage conventions |
| `server/Features/` | Business API, rules, and projections |
| `server/Storage/` | Profiles, SQLite migrations, shared persistence |
| `web/src/features/` | Browser business features |
| `tests/`, `tools/LoadSimulation/` | Automated checks and multi-client load harness |
| `scripts/`, `.github/`, `.githooks/` | Packaging, CI, PR template, and local push guard |
| `prototype/` | Glass references and isolated fluidity, material and component experiments. See [approved decisions](UI.md#approved-design-direction) for applicable selections |

The web build outputs ignored assets to `server/wwwroot/`. The local service serves those pages; non-API routes fall back to `index.html`, and unknown `/api/*` routes return JSON `not-found`. The loopback address and host policy are configured in `server/appsettings.json`. The product version is maintained in `Directory.Build.props`.

## 3. Core Modules

Registration flows through browser, local API, a local draft/outbox transaction, and shared publication. A valid receipt is the team commit point. File transfer and verification happen outside the short publish lock. Record and organization histories are projections of the same published operations.

### Current implementation and required adjustments

Project-level registration, team editing, submitter-owned validity, nested folders and logical moves, unified search, and the calendar overview are present in the current source. Categories and named tests remain server data, and browser links resolve to project Test records. The shell and project journeys use the approved glass design. See [current status](DEVELOPMENT.md#current-status) for verification limits and [record compatibility](architecture/records.md#test-definitions-and-existing-records) before changing those routes.

## 4. Data Model Design

The domain vocabulary is defined in [GLOSSARY.md](PRD.md#glossary). Projects contain independent records and nested project folders. A record's submitting member and registration time are retained through edits. An upload belongs to a record or project folder; stable IDs keep download and history links valid through logical moves.

The current representations are `Node` and `ProjectScopeState` in `server/Features/Catalog/CatalogModels.cs`, `Experiment` in `server/Features/Experiments/ExperimentModels.cs`, and `UploadItem`/`Manifest` in `server/Features/Uploads/UploadModels.cs`. Local tables are defined by the embedded numbered migrations in `server/Storage/Sqlite/Migrations/`. Read [records](architecture/records.md), [files](architecture/records.md#files-and-catalog), and [local data](architecture/identity.md#local-data-and-recovery) for the relevant invariants; the code owns the exhaustive field inventory.

## 5. Coding Conventions

- Components and C# types use `PascalCase`; JSON fields of the browser API use `camelCase`. The API owns input validation; see [engineering verification](DEVELOPMENT.md#engineering-verification) for executable checks.
- Sign-in uses the framework's `PasswordHasher` to store salted password hashes. Session cookies are `HttpOnly` and `SameSite`; write endpoints verify origin and anti-forgery tokens, and signing out or revoking a device invalidates the corresponding persistent sessions. Remote revocation during offline periods takes effect when the device is re-verified after reconnecting. [Microsoft password storage guidance](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/consumer-apis/password-hashing?view=aspnetcore-10.0) · [Windows user-scoped key protection](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/implementation/key-encryption-at-rest?view=aspnetcore-10.0)
- The API layer handles input, identity, and HTTP responses. Business permissions, field validation, and state transitions each have a single entry point in the corresponding module, reused by manual registration, import, and offline replay. "Shared drive disconnected", "access denied", "version conflict", and "name conflict" are returned as stable error codes, which the UI handles separately and maps to localized messages; the API does not return display text for the UI to show.
- `testDate` is a local calendar date; audit timestamps are stored in UTC and converted to local time in the UI. Records and upload items are identified by UUID. Shared protocol version, project change sequence number, and business record version are named separately; ordering and conflict detection use version numbers.
- SQL uses parameter binding with foreign keys enabled. Database changes use numbered migrations. Upgrades first back up the local database, including drafts. Shared metadata carries a format version, and the user is prompted to upgrade when encountering a write format outside the supported range. Error logs include the operation ID and stage; sensitive credentials and test record content stay in controlled data files.
- File names may contain Chinese characters and spaces. The server validates each segment against Windows rules and rejects out-of-bounds paths and reparse points that escape the workspace. In-app withdrawal and auditing cover operations performed through the program. Direct access is decided by the file server based on the current Windows identity and SMB/NTFS permissions. Backup and restore cover the control directory, original files, and permissions from the same backup point.
- For sync and file changes, prioritize the affected cases from [acceptance](ACCEPTANCE.md). Examples include registering while disconnected, then clearing the cache and syncing; two people supplementing uploads to the same test record at the same time; and retrying after a file was moved but the commit receipt was lost. Then cover directory renames, withdrawal permissions, Excel skipped rows, and empty states. Test clients use separate local data directories, and exclusive writes and moves of shared files are accepted in the company's actual SMB environment.

Performance, consistency, deployment, and upgrade gates are defined in [product acceptance](ACCEPTANCE.md).

## 6. How Registration, Sync, and Upload Are Persisted

[Shared publishing](architecture/sync.md) defines receipt encoding, locks, operation-ID retries, snapshots, offline sync, and takeover. [Files](architecture/records.md#record-originals-and-automatic-filing) defines stable physical filing and logical organization. [Local data](architecture/identity.md#local-data-and-recovery) distinguishes durable drafts from rebuildable indexes.

## 7. Future Extensions

Progress dashboards and template-based reports are deferred in the [PRD](PRD.md#8-open-decisions-and-deferred-features). Their planning model, progress denominator, report rules, template versions, and runtime requirements must be defined before implementation. Future features reuse the existing authorization and archive rules.

## Frontend architecture

Read this reference when changing application UI, localization, routing, layers, motion, or the activity calendar. Visual decisions belong to [UI.md](UI.md); user interaction and UI acceptance belong to [UI.md](UI.md#interaction-contract).

## Interface language

The browser UI supports `zh-CN` (Simplified Chinese) and `en-US` (English). On first launch the locale follows the browser language: `zh-*` maps to `zh-CN`, anything else to `en-US`. The selection is stored per local account in SQLite user preferences (before sign-in, in browser `localStorage`) and applies without a page reload. The account page and workspace toolbar share [LanguageToggle](../web/src/i18n/LanguageToggle.tsx). See [placement and state](UI.md#language-toggle). Switching updates the Ant Design `ConfigProvider` locale, dayjs formatting, accessible names, and `<html lang>`.

- Render visible UI strings through `web/src/i18n/`; do not hard-code strings in components. English is the source and fallback language. Locale key and placeholder parity is enforced by [copy tests](../web/src/i18n/copy.test.ts).
- Map stable API error codes to localized messages. The server's English `message` is diagnostic and is never shown directly. User data is displayed as entered and is never translated.

## Frontend development

Avoid unnecessary helper labels and explanations; let the layout itself do the explaining.

The frontend uses the font sizes, colors, spacing, and motion from the [visual specification](UI.md), and handles lists, forms, and feedback according to the [UI interaction conventions](UI.md#interaction-contract). The Ant Design theme and shared application styles are maintained in `web/src/app/`, and the wordmark and fonts are shipped with the local program. Before delivering UI changes, check structure, visual hierarchy, interaction states, content, and the component system against the [five-pass UI review](UI.md#five-pass-ui-review).

### Overview activity

`GET /api/overview/activity?from=&to=&projectId=` in `server/Features/Overview/` folds the existing published project logs into one feed: record registrations, basic edits and validity changes come from `Experiment.History` (shared-folder receipts) and uploads from the upload index (`ParentKind` experiment or folder). Record upload/withdrawal history is excluded from that record-event projection; the upload index emits each upload once, and withdrawal is not a basic edit. There is no separate audit source. `from`/`to` are ISO instants, `to` exclusive, at most 70 days; a missing or invalid window returns 400 `field-invalid`, an unknown project 404, and a device or member that is not approved is refused at the service boundary. Items are newest first with the actor, project, record or upload, and `stale` is true when the shared drive cannot be reached.

The browser buckets items by its own local date. The web feature lives in `web/src/features/overview/` (`OverviewPage`, `Calendar`, `calendarDays`) with `web/src/api/overview.ts`. The current date window and project filter identify the displayed response. Switching either cancels the superseded request and shows loading until the matching result is available. Activity leads with the record or file name and opens the source through the existing record or folder route. Project cards use the shared catalog's project order.

### Account screens

`/login` hosts sign-in and registration. Both modes use `AuthField` for persistent labels above inputs, field feedback and the keyboard-operated password visibility button. `web/src/app/glass.css` owns the shared glass surface and button treatments, including the opaque and reduced-motion variants. The light account palette and form layout are scoped to the account page. Language changes update the existing fields in place, and switching between sign-in and registration clears the password and resets its visibility.

An interrupted registration can leave an account saved even when the browser receives no confirmation. The form retains input and prompts the user to try signing in with the same credentials or retry registration. The existing account service handles both actions and still rejects duplicate usernames. Remembered sessions and protected destinations use the existing session and routing contracts.

### Workspace navigation

`AppShell` owns the glass sidebar, toolbar, account menu and responsive left navigation drawer. Its single decorative Glisse layer handles the toolbar backdrop when supported. The shell adds `shell-light` on `<html>` for portaled overlays. The desktop sidebar resizes from 200 to 360 CSS px and collapses to a 64 px icon rail. Its Projects button opens a native popover in rail mode. Dragging a project link or pressing Alt+Up or Alt+Down on its focused link changes the presentation order. The order persists in browser storage keyed by the local account ID and is independent of the catalog. An accessible separator resizes the sidebar with Left and Right, and Home and End select its limits. The current sidebar entry drives one sliding highlight. Reduced motion disables the slide and reorder animations.

`ScopePage` owns the project header, segmented switch, persistent project search and the active view/results. `ExperimentsPanel` exposes only validity filtering and service paging; record actions and History live in `ExperimentDrawer`. Legacy category/test and record-original links resolve into these views. `ResourcesPanel` owns the folder tree, breadcrumb, subfolders and file action table, reusing UploadsSection's transfer/retry path. The removed browser workflows have no navigation or components; their service contracts remain in place.

The record form keeps its Ant Design inputs mounted while an in-drawer discard confirmation takes focus. Administrators open `/recycle-bin` from Settings. Project actions use a modal, while a published-record confirmation replaces the drawer body and restores focus to its trigger on cancellation. Both keep one operation ID across retries of the same attempt. The bin shows independently deleted records under deleted projects with their restore buttons disabled until the project is restored.

### Replacement and regression boundaries

Follow the [replacement procedure](DEVELOPMENT.md#replacing-an-interface) when replacing a surface, changing navigation or retiring a workflow. Keep old URL parsing at the routing boundary and render the canonical page. Shared components may suppress retired actions, but must retain accessible pending/failed transfer recovery and stable operation identities. The PRD owns capability disposition; the UX contract owns the expected navigation and actions.

The rendered App and Resources suites assert removed controls, role/locale differences, legacy destinations and resumed item IDs. Existing RecordOriginalsTests owns real legacy/archived/name-collision and publication-retry fixtures. The [workspace regression command](DEVELOPMENT.md#workspace-regression-check) additionally runs Chromium against the real local service and saves desktop/narrow screenshots and failure traces; no fake API stands in for that service.

### Shared theme and API client

`AppProviders` applies the light theme from `web/src/app/theme.ts` once through the root Ant Design `ConfigProvider`. The setup, join and missing-page routes load on demand. `web/src/index.css` holds the shared application styles and layout. The Stellantis wordmark in `web/src/assets/` ships with the build output served by the local service. Routing uses `react-router`. `web/src/api/client.ts` provides `apiFetch`, which turns the server's `{ code, message }` body into an `ApiError`; the stable error codes match `ErrorCodes` in `server/ApiError.cs`, plus the browser-only `unavailable` (local service unreachable) and `unknown`.

The UI renders each code through the `error.<code>` message keys, and the server `message` is an English diagnostic that is never shown directly. Front-end tests use Vitest and Testing Library (`npm test`).

### Overlay and motion implementation

`web/src/app/Layers.tsx` provides `LayerDrawer` and `LayerModal`, which features use instead of Ant Design `Drawer` and `Modal` (one-line confirmations still use `Modal.confirm` or `Popconfirm`). Which one a feature uses follows the [overlay rule](UI.md#components-and-feedback), and the look follows [Overlay Levels](UI.md#overlay-levels). [motion.ts](../web/src/app/motion.ts) uses the Web Animations API. [spring.ts](../web/src/app/spring.ts) supplies spring physics. Use the approved prototype and [interaction contract](UI.md#glass-redesign-interaction-rules) as motion authorities; the shared helper does not override per-control timing or easing. `web/src/test/setup.ts` makes jsdom report reduced motion, so tests check states, not animation.

- Choose the container by how much the task holds and whether the engineer must read the page beside it: a route for long multi-step work or wide editable tables, `LayerDrawer` for details, record forms and result lists read against the page, `LayerModal` for short blocking decisions. Ant Design `Modal` is reserved for one-line `Modal.confirm` calls; other modals use the shared layer.
- Never stack overlays for one task. Forms and confirmations that need space for error and retry feedback replace the drawer content and return to it. Use `Popconfirm` next to the action for a short confirmation without that feedback.
- A drawer gives its context (for example the test) through `context` and names the record or form in `title`. A route-level page shows its parent in the breadcrumb and returns there when done.
- An overlay stays mounted while it animates out. Drive it with a separate open flag, or keep the last shown data in state, so its content does not disappear mid-exit.
- Match each control's animated properties, direction, timing, easing and reduced-motion behavior in the UI contract and its reference prototype. Reuse the existing CSS, Web Animations or spring implementation for the control. The desktop sidebar animates width and fades labels in after it starts to widen. Do not add looping or decorative motion.
- Keep spacing on the 4 px scale from the `--space-*` tokens, and use the text roles (`--text`, `--muted`) instead of opacity for secondary text.
