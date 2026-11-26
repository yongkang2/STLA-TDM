# STLA-TDM First-Release Architecture

This design is based on the [STLA-TDM Product Requirements Document](PRD.md). The first release is a **Windows local B/S monolith, plus local SQLite and the company SMB shared storage**. ASP.NET Core 10 serves the pages and API on each computer. SQLite persists accounts, drafts, and pending sync operations, and provides a rebuildable local query index. The project publish logs, file manifests, and original files on the shared drive form the team ledger. This approach uses the company's existing shared services and requires no central application server.

## 1. Technology Stack and Rationale

Each computer runs one local web process that serves both the browser pages and the API. Engineers collaborate through the existing SMB file share. Actual compatibility with company endpoints is accepted on standard computers according to PRD AC15.

| Layer | Choice | Rationale for this project |
| --- | --- | --- |
| Browser UI | React, TypeScript, Ant Design | The ledger, filters, Excel field mapping, and batch upload can use mature table and form components directly. TypeScript keeps field names, nullable values, and upload states consistent across pages; the server still validates input independently. |
| Frontend build | Vite | Builds pages during development and produces static files at release time, distributed with the local service. Engineer computers only need a browser and the release package. |
| Local service | C#, ASP.NET Core 10 LTS, Kestrel | One process handles authentication, business rules, and streaming of large files. The self-contained package includes the runtime, and Kestrel listens only on `127.0.0.1`, suitable for unzip-and-run on each computer. [Microsoft self-contained deployment](https://learn.microsoft.com/zh-cn/dotnet/core/deploying/) |
| Local database | SQLite, Microsoft.Data.Sqlite | Local transactions save drafts and pending sync operations together, and SQL indexes support paginated queries by VIN. Indexes can be evicted; original files stay on the shared drive. Each computer opens its own local database, and team data is exchanged through shared publish records. [SQLite over a network file system](https://www.sqlite.org/useovernet.html) |
| Team storage | Existing company SMB shared drive, Windows file permissions | Shares original files, directories, and publish records. Reuses the company's existing file access paths, coordinates publishing through a short-lived write lock per project, and lets engineers read only the target files they need from datasets of tens to hundreds of GB. |
| Local identity protection | ASP.NET Core password hashing, cookie authentication, Data Protection, and Windows DPAPI | Passwords are verified by hash, and "remember me" relies on revocable persistent sessions. Local keys are protected per Windows user, so valid sign-ins on approved devices continue after an application version change. |

## 2. Project Directory Structure

Project overview, product requirements, and architecture design live in `docs/`. The repository root holds the frontend visual specification and interaction conventions, and `AGENTS.md` provides the entry point to project documentation. The tree below also lists the code, tests, and release scripts planned for the first release.

```text
STLA-TDM/
?? AGENTS.md                   Agent entry point
?? DESIGN.md                   Frontend visual specification and theme values
?? UX-CONTRACT.md              UI interaction conventions and acceptance
?? Directory.Build.props       Product version and build options
?? StlaTdm.slnx                Backend solution
├─ web/src/
│  ├─ app/                     Browser entry, routing, layout
│  ├─ api/                     Local API types, requests, and error handling
│  ├─ i18n/                    Translation function, locale switching, and locale resources
│  │  ├─ en-US.json            English strings (source/key language)
│  │  └─ zh-CN.json            Simplified Chinese strings
│  └─ features/
│     ├─ account/              Sign-in, joining a team, and approval
│     ├─ catalog/              Projects, categories, and resource directory
│     ├─ experiments/          Ledger, details, Excel import preview
│     └─ files/                Upload, per-item retry, download, and withdrawal
├─ server/
│  ├─ StlaTdm.Api.csproj
│  ├─ Program.cs               Starts the local service, registers modules and routes
│  ├─ Features/
│  │  ├─ Identity/
│  │  ├─ Catalog/
│  │  ├─ Experiments/          Validation shared by manual registration and Excel import
│  │  ├─ Files/
│  │  └─ Sync/
│  └─ Storage/
│     ├─ Sqlite/               Parameterized queries, transactions, and Migrations/
│     └─ SharedFolder/         Shared paths, publish locks, file moves
├─ tests/
│  ├─ Api.Tests/               Business rules, SQLite, and multi-client sync
│  └─ Browser/                 End-to-end flows such as registration, lookup, and supplementary upload
├─ scripts/publish.ps1         Builds the frontend and produces the Windows release package
└─ docs/
   ├─ assets/                  Logo assets and ledger mockups
   ├─ README.md                Project overview, how to run, tech stack, and doc navigation
   ├─ PRD.md                   Product requirements and acceptance criteria
   ├─ ARCHITECTURE.md          Technical decisions, data model, and coding conventions
   └─ CONTRIBUTING.md          Development collaboration and documentation maintenance rules
```

The front-end `npm run build` outputs the pages to `server/wwwroot/` (ignored, not committed), which the local service hosts; unknown non-`/api` paths fall back to `index.html`, while unknown `/api/*` paths return a JSON `not-found` error. The `server/appsettings.json` Kestrel configuration pins the service address to `127.0.0.1:5180`, and `AllowedHosts` only admits loopback host names. The product version is maintained only in `Directory.Build.props`.

For example, to change "who can determine validity", a developer edits the business rules in `server/Features/Experiments/` and adds permission test cases in `tests/Api.Tests/`. To adjust the list filter component, they go to `web/src/features/experiments/`. To add or reword UI text, they edit both files in `web/src/i18n/`.

## 3. Core Modules

| Module | Business responsibility | Key rules |
| --- | --- | --- |
| Accounts and team (Identity) | Local registration and sign-in, "remember me", join requests, member roles, and device approval | A team member can be bound to multiple approved devices. Password verification data stays on the local computer. The approval roster is maintained by administrators; regular members can submit requests. After reconnecting, members and devices are re-verified before offline operations are published. |
| Project catalog (Catalog) | Vehicle models or projects, test category tree, and sibling folders for vehicle resources | Uses stable IDs and physical directory segments. Administrators can change display names or archive; historical projects remain viewable and downloadable. |
| Test ledger (Experiments) | Registration, filtering, editing, validity determination, Excel import | Manual entry and Excel share the same registration validation and permissions. Import previews the mapping first; rows can be completed or skipped, and unknown validity is set to pending. The registrant and the executing engineer can correct basic information, and administrators can assist with registration. Validity is maintained by the executing engineer. |
| Attachments and resources (Files) | Supplementary upload for test records, resource upload, directory manifests, on-demand download, and withdrawal | Both file types share streaming and verification. Publishing and retry are per item. After an approved withdrawal, the application state is updated and the original file stays at its original path. |
| Shared-drive sync (Sync) | Sending and receiving changes, checking permissions and versions, recovering leftover publishes | Original files are read on demand. Online clients check for publish intents they can take over after opening or reconnecting to a project; business modules reuse the same authorization and state rules. |

The call sequence for a registration is **browser → local API → test ledger → local transaction → shared-drive sync**. Lists use the local index overlaid with the current member's offline drafts, marking pending sync, conflicts, and the last sync time. For attachment downloads, Files checks permission and state before opening the original file. SQLite access, path validation, and system file operations are centralized in Storage, and business modules can call the concrete implementations directly.

**Interface language (frontend).** The browser UI supports `zh-CN` (Simplified Chinese) and `en-US` (English). All UI strings live in `web/src/i18n/en-US.json` and `web/src/i18n/zh-CN.json` and are rendered through a single translation function by key; components contain no hard-coded UI strings. On first launch the locale follows the browser language: `zh-*` maps to `zh-CN`, anything else to `en-US`. The selection is stored per local account in the SQLite user preferences (before sign-in, in browser `localStorage`) and is applied immediately without a page reload. Switching updates the Ant Design `ConfigProvider` locale, date formatting (dayjs locale), accessible names, and `<html lang>`. The server API returns stable error codes, and the frontend maps them to localized messages. User data, such as record names, VINs, file names, comments, vehicle and category names, and shared-drive paths, is never translated. Missing keys fall back to `en-US` and are flagged in development builds. Implementation status: the switch, both locale files, and the Ant Design locale are implemented; the choice is stored in `localStorage` (`stla-tdm-locale`) until local accounts exist, and a missing `zh-CN` key fails the type check.

**Accounts and sessions (implementation status, 0.4.0).** Implemented in `server/Features/Identity/` and `web/src/features/account/`: local registration (username 3–32 letters, digits, `.`, `_`, `-`; password at least 8 characters; case-insensitive unique usernames), password sign-in, "Remember me", sign-out, and a per-account interface language. Passwords are stored only as ASP.NET Core `PasswordHasher` salted hashes in `local_account`. Sessions are cookie-authenticated (`stla-tdm.session`, `HttpOnly`, `SameSite=Strict`) and backed by a `session` table, so a session ends when it is signed out, revoked, or past its server-side lifetime (12 hours, or 30 days with "Remember me"), even if the browser keeps the cookie. The Data Protection key ring is stored in `data/keys/` and protected with the current Windows user's DPAPI key, so a new package for the same user resumes a remembered session. State-changing `/api` requests must carry the antiforgery token (`X-CSRF-TOKEN`, obtained from `GET /api/session`) and, when an `Origin` header is present, match the local origin. Five consecutive failed sign-ins lock a username for five minutes. Team membership, device approval, and roles are not part of this step; they arrive with the team roster. Verified on a local Windows build and in CI; AC01 is not accepted yet because it also requires a new-Windows-user and closed-and-reopened-program run on the release package.

**Shared folder connection (implementation status, 0.5.0).** Implemented in `server/Storage/SharedFolder/`, `server/Features/Workspace/`, and `web/src/features/workspace/`. After signing in, a user with no workspace is sent to setup, where they type the team folder as a full Windows path (UNC or drive letter). `SharedPathPolicy` validates it (full path, Windows naming rules on every segment via `WindowsNameRules`, not this computer's own data directory), then `SharedFolderProbe` proves the folder exists and that this Windows user can create, write, rename, and same-volume-move files under `<folder>\.stla-tdm\`; an unreachable folder and a missing write permission return `shared-disconnected` and `shared-permission-denied`, and nothing is saved. The chosen path is stored in the `workspace` table. `SharedFolderMonitor` runs every check within the 10-second interactive budget (an overrunning check reports disconnected and its late result is dropped by generation), shares one in-flight check among callers, and a background service re-checks every 25–35 seconds. The app bar shows the state (connected, disconnected, read-only, checking, not set up); its dialog shows the path, last-checked and last-connected times, "Check now", and "Change folder". Any signed-in user can currently set the folder; restricting this to administrators arrives with the team roster. Verified on a local Windows build against a local folder and in CI; the company SMB share, permission matrix (AC16), and the IT-confirmed same-volume move are not verified yet.

## 4. Data Model Design

### Team-Shared Business Data

The table below is the logical model. The shared drive stores published registrations and file manifests; local SQLite projects only the fields needed for queries. Business entities use UUIDs generated at creation, and person fields store member IDs. Editable entities carry an incrementing `version`.

| Entity | Main fields | Relationships and constraints |
| --- | --- | --- |
| Member, DeviceBinding | `memberId, displayName, role, enabled`. A binding contains `deviceId, localAccountId, memberId, windowsSid, approvalState` | Administrators verify and bind the device, account, and Windows user SID. The shared roster is the basis for application authorization when online. |
| Project | `id, name, directoryName, archivedAt?` | One project maps to one top-level directory on the shared drive. `name` can be changed; `directoryName` stays stable after creation. |
| TrialCategory, ResourceFolder | Both have `id, projectId, name, directoryName, archivedAt?`. Test categories also have `parentId?` | Test categories can be nested; links stay within the same project and cycles are forbidden. Resource folders sit at the same level in the vehicle resource library. |
| Experiment | `id, projectId, categoryId, name, testDate, vin, vehicleModel, executorId, registeredBy, createdAt, updatedAt, validity, directoryName`. Optional `batteryConfig, comment, dataset, legacyUrl` | The category must belong to the selected project. A category has multiple test records. Same-name, same-day registrations are allowed. Executor and registrant are recorded separately, and the actual vehicle model is entered separately. Validity is one of `pending / valid / invalid`. |
| UploadBatch | `id, experimentId?, resourceFolderId?, uploadedBy, createdAt, comment?` | Each batch belongs to one test record or one resource folder; exactly one of the two ownership fields has a value. The owning object is linked by foreign key, and the uploader comes from the current session. |
| UploadItem | `id, batchId, kind, originalName, storageName, byteSize, manifestRef, state, publishedAt, withdrawnBy?, withdrawnAt?` | Shared-ledger state is `ready / withdrawn`. The physical location is `upload-<id>/<storageName>`, and the original file stays stable after a successful publish. Lists count only available items. |
| ManifestEntry | `itemId, relativePath, entryKind, byteSize?, sha256?` | Each upload item's manifest is stored on the shared drive and includes a root entry. Relative paths are rooted at the item; directories have their own entries to preserve empty directories, and files record size and checksum. |

```mermaid
erDiagram
    PROJECT ||--o{ TRIAL_CATEGORY : contains
    TRIAL_CATEGORY o|--o{ TRIAL_CATEGORY : parent
    TRIAL_CATEGORY ||--o{ EXPERIMENT : groups
    MEMBER ||--o{ EXPERIMENT : executes
    PROJECT ||--o{ RESOURCE_FOLDER : contains
    EXPERIMENT o|--o{ UPLOAD_BATCH : receives
    RESOURCE_FOLDER o|--o{ UPLOAD_BATCH : receives
    UPLOAD_BATCH ||--|{ UPLOAD_ITEM : contains
    UPLOAD_ITEM ||--|{ MANIFEST_ENTRY : describes
```

Duplicate names under the same parent directory are checked using Windows naming rules. When creating a directory hits a physical name conflict, a stable ID suffix may be appended. Upload original-name conflicts are checked within the same business directory; the published item is kept and the user is prompted to rename or cancel. Each upload item is stored in its own ID subdirectory, which keeps the original file or folder name. Receipts for basic-information edits, validity, supplementary uploads, and withdrawals record the operation ID, operator, target, action, version, and time.

### Local Accounts, Drafts, and Pending Sync Records

| Data | Identity and relationships | Write and recovery rules |
| --- | --- | --- |
| Local accounts and sessions | `localAccountId` identifies the account; a persistent session is linked to the local account, device, and expiry time. The team roster links to `memberId` through `deviceId` and `localAccountId`. | Passwords are stored as salted hashes. Signing out or a confirmed device revocation ends the corresponding sessions. |
| User preferences | Keyed by `localAccountId`. Includes the interface language `locale` (`zh-CN` or `en-US`). | Written when the user changes the setting and applied immediately. Before sign-in, the choice is kept in browser `localStorage`; with no stored value, the browser language decides (`zh-*` → `zh-CN`, otherwise `en-US`). Not published to the shared drive. |
| Draft, Outbox | Drafts are isolated by workspace, member, and target record. Each pending sync write has a unique `opId` and is linked to `targetId` and `baseVersion`. | Saving a registration writes the draft and the operation in one local transaction. Sync status is updated after a verifiable shared receipt is received; conflicts keep the draft. |
| Project query index and cursor | Stores, per `projectId`, the summary and the last contiguous shared version applied. | Summary and cursor are updated in the same cache transaction. After eviction they are rebuilt from the shared snapshot; drafts and Outbox are persisted separately. |

### Storage Locations and Lifecycle

The local data root defaults to `%LOCALAPPDATA%\STLA-TDM\data`, owned by the current Windows user. In the table, `data/` means the resolved data root. Release packages can be unzipped into different directories.

| Location | Contents | Lifecycle |
| --- | --- | --- |
| `data/state.sqlite` | Local accounts, device identity, sessions, user preferences (including interface language), the latest approval results, `Draft` and `Outbox`. Pending sync items contain `opId, workspaceId, memberId, deviceId, targetId, baseVersion, payload, status` | Registration drafts and pending sync operations are written in the same transaction. Isolated by workspace and signed-in identity; conflicting or unconfirmed operations are kept. |
| `data/keys/` | The ASP.NET Core key ring protected by DPAPI for the current Windows user. `SetApplicationName("STLA-TDM")`, the authentication scheme, and the cookie name for the same profile stay fixed across versions. | Valid sign-ins in the same browser continue with a new package. Session expiry, explicit sign-out, and device revocation still apply as before. [Microsoft Data Protection configuration](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/configuration/overview?view=aspnetcore-10.0) |
| `data/cache/<projectId>/` | Rebuildable SQLite query index, applied shared versions, resource file names, and available attachment counts | Changes and the sync cursor are committed in the same cache transaction. Evicted by least recent access; can be rebuilt from the shared ledger after deletion. |
| `data/backups/`, `data/logs/` | Backups contain only the state database, protected keys, and a checksum manifest, keeping the current user's access permissions. Diagnostic logs rotate by size. | The previous usable copy is rotated out only after a new backup verifies successfully; a copy being restored is kept. These two are counted separately from the 100 MB rebuildable index budget. |
| Test or resource directories on the shared drive | ZIP, 7z, files in original format, and complete directories. The corresponding manifests are looked up by upload item ID in the shared control directory. | Browsing and filtering use registrations and indexes; original files are read only when the user selects items to download. |

Ledger queries first scope by the current project and category, then filter by VIN, name, vehicle model, date, executor, or validity. Common first-release indexes are `(categoryId, vin)`, `(categoryId, testDate, id)`, `UploadItem(batchId, state)`, and a project resource file-name index. Lists fetch one page at a time with a stable sort. Summary counts are updated when upload items are published or withdrawn, and the corresponding manifest is read only when a test's details are opened.

### Package Upgrades and the Fixed Data Directory

**Implementation status (0.2.0):** Implemented: step 1 locating and binding (`profile.json`, `STLA_TDM_DATA_DIR` validation, refusing to start on a mismatch); step 2 the exclusive `instance.lock` (a second instance shows a message and exits; handover between old and new packages is left for the package-upgrade stage); step 3 numbered migrations with a pre-migration backup (`user_version`, `state.pre-migrate.sqlite`, which replaces the previous backup only after verification; when the database version is newer than the program, it only warns and changes nothing). Not yet implemented: copy migration of an existing data directory, the selection UI for multiple candidate directories, and a recovery entry after an interrupted migration. The code is in `server/Storage/`, migration scripts are `server/Storage/Sqlite/Migrations/NNNN_name.sql` (embedded in the assembly), and logs rotate at 5 MB keeping 5 files.

Vehicle Manager's main branch `5f8e0f6` stores account and device identity in `%LOCALAPPDATA%\VehicleManager\data`, and supports a specified directory, copy-and-verify, and backup of the original directory. It also has tests that use two actual release packages to check accounts and unsynced operations. When it finds multiple old package directories, its migration logic prefers the most recently used one. STLA-TDM selects the directory by a fixed identity marker, eliminating the risk of picking the wrong account by time when multiple test packages or backups coexist. [VM data directory implementation](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/shared/data-directory.ts#L39-L112) · [VM package upgrade acceptance](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/scripts/verify-portable-upgrade.mjs#L100-L145)

1. **Locate the data.** The release package contains only the program, runtime, and pages. On first registration, the product identifier, Windows user SID, profile ID, and actual data path are recorded in `%LOCALAPPDATA%\STLA-TDM\profile.json` outside the version directory, and the same identifiers are saved in the state database. Normal package upgrades reuse it directly. IT or isolated testing can explicitly set a local absolute path via `STLA_TDM_DATA_DIR`; after resolving mapped drives and directory junctions it must be a local location independent of the program directory. When an existing binding disagrees with the specified directory, the directory is missing, or there are multiple candidates, the paths and account summaries are shown for the user to choose, checking the STLA-TDM product identifier, the current Windows user SID, and the bound profile ID. If nothing matches, the user is prompted to restore the original profile or go through approval as a new device. When the directory really must be migrated, source writes stop, persistent state and keys are copied to a new local staging location, verified against the manifest, SHA-256, and profile ID, and only then is the locator file switched. The original directory is kept for recovery, and a target directory that already holds another identity is left intact. Regular users can view the actual location in settings. Isolated acceptance assigns each simulated client its own user profile and data root. A new computer or Windows user goes through new-device approval.
2. **Prevent double launch.** `instance.lock` is opened with an exclusive handle in the fixed user profile directory, and the writing instance for that user profile holds it until exit. The handle is acquired before changing the data location or opening the database; even if the data root is migrated, the same local lock is used. When an instance is already running, its instance ID, data directory, and control credential are verified. Double-clicking the same version reuses that instance; for a different version, the old process stops accepting new writes, flushes in-flight state, and exits, and the new package starts after acquiring the handle. When the shared drive is offline, persisted pending sync items can be handed over with the package. [VM startup and handover](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/launcher.mjs#L89-L117)
3. **Verify, then migrate.** A consistent SQLite backup is created only when the local schema needs an upgrade, covering state committed to the WAL, and the keys are preserved as well. The backup is read back to check database integrity, version, device ID, and pending operation IDs; then the migration runs in a transaction and is re-checked, and business writes open only after success. On failure, the original database is kept or a verified copy is restored. An old package facing a newer database reports the required version and stops writing. If the new version has already produced business data, the new operations are reconciled before restoring. Program version, local database version, and shared protocol version are managed separately. [SQLite backup API](https://www.sqlite.org/backup.html) · [VM pre-migration verification](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/store.ts#L164-L177)

## 5. Coding Conventions

- TypeScript enables `strict`, and C# enables nullable reference checks. Components and C# types use `PascalCase`; JSON fields of the browser API use `camelCase`. API requests/responses use DTOs with explicit fields, and the server re-validates user input. Before committing, run the frontend type check, lint, backend build, and relevant tests.
- Sign-in uses the framework's `PasswordHasher` to store salted password hashes. Session cookies are `HttpOnly` and `SameSite`; write endpoints verify origin and anti-forgery tokens, and signing out or revoking a device invalidates the corresponding persistent sessions. Remote revocation during offline periods takes effect when the device is re-verified after reconnecting. [Microsoft password storage guidance](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/consumer-apis/password-hashing?view=aspnetcore-10.0) · [Windows user-scoped key protection](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/implementation/key-encryption-at-rest?view=aspnetcore-10.0)
- The API layer handles input, identity, and HTTP responses. Business permissions, field validation, and state transitions each have a single entry point in the corresponding module, reused by manual registration, import, and offline replay. "Shared drive disconnected", "access denied", "version conflict", and "name conflict" are returned as stable error codes, which the UI handles separately and maps to localized messages; the API does not return display text for the UI to show.
- `testDate` is a local calendar date; audit timestamps are stored in UTC and converted to local time in the UI. Records and upload items are identified by UUID. Shared protocol version, project change sequence number, and business record version are named separately; ordering and conflict detection use version numbers.
- SQL uses parameter binding with foreign keys enabled. Database changes use numbered migrations. Upgrades first back up the local database, including drafts. Shared metadata carries a format version, and the user is prompted to upgrade when encountering a write format outside the supported range. Error logs include the operation ID and stage; sensitive credentials and test record content stay in controlled data files.
- File names may contain Chinese characters and spaces. The server validates each segment against Windows rules and rejects out-of-bounds paths and reparse points that escape the workspace. In-app withdrawal and auditing cover operations performed through the program. Direct access is decided by the file server based on the current Windows identity and SMB/NTFS permissions. Backup and restore cover the control directory, original files, and permissions from the same backup point.
- Test first: registering while disconnected, then clearing the cache and syncing; two people supplementing uploads to the same test record at the same time; and retrying after a file was moved but the commit receipt was lost. Then cover directory renames, withdrawal permissions, Excel skipped rows, and empty states. Test clients use separate local data directories, and exclusive writes and moves of shared files are accepted in the company's actual SMB environment.
- Code identifiers, comments, commit messages, branch names, and PRs are written in English.

Performance and consistency follow the dedicated PRD test cases. Under a normal mixed load of 50 clients, at least 95% of VIN queries on a loaded project return correctly within 1 second while reading 0 bytes of original files, and at least 95% of cross-client sync becomes visible within 60 seconds. The rebuildable local index budget is 100 MB, and uploads create 0 additional full copies of original files. Long-history reconciliation, package upgrades, lock isolation, and disconnect takeover are verified separately. [Performance acceptance](PRD.md#71-shared-drive-performance-and-local-footprint) · [Package upgrade and shared lock acceptance](PRD.md#72-package-upgrade-and-shared-lock-acceptance)

The first implementation slice validates permissions, real directory selection, and same-volume moves on two company Windows computers and a test shared drive designated by IT. It then connects offline registration through to lookup by VIN on another computer, and then validates directory supplementary upload, transfer interruption, and publish takeover. Excel import and the vehicle resource library reuse these two paths.

### Frontend Development Conventions

Avoid unnecessary helper labels and explanations; let the layout itself do the explaining.

The frontend uses the font sizes, colors, spacing, and motion from the [visual specification](../DESIGN.md), and handles lists, forms, and feedback according to the [UI interaction conventions](../UX-CONTRACT.md). The Ant Design theme and shared application styles are maintained in `web/src/app/`, and the wordmark and fonts are shipped with the local program. Before delivering UI changes, check structure, visual hierarchy, interaction states, content, and the component system against the [five-pass UI review](../UX-CONTRACT.md#five-pass-ui-review).

**Implementation status (0.3.0):** `web/src/app/theme.ts` holds the values from the DESIGN.md YAML and maps them to the Ant Design `ConfigProvider`; `web/src/index.css` holds the shared application styles and layout. Encode Sans and its license live in `web/public/fonts/` and the wordmark in `web/src/assets/`; both ship with the build output served by the local service. Routing uses `react-router`. `web/src/api/client.ts` provides `apiFetch`, which turns the server's `{ code, message }` body into an `ApiError`; the stable error codes match `ErrorCodes` in `server/ApiError.cs`, plus the browser-only `unavailable` (local service unreachable) and `unknown`. The UI renders each code through the `error.<code>` message keys, and the server `message` is an English diagnostic that is never shown directly. Front-end tests use Vitest and Testing Library (`npm test`). The login page's star-orbit entrance animation, the GSAP drawer, and the business pages are added with their features.

Interface language rules:

- Render every UI string through the translation function in `web/src/i18n/` by key; do not hard-code UI strings in components.
- Every new or changed UI string is added to both `en-US.json` and `zh-CN.json` in the same change.
- English is the source and key language: keys are English, and `en-US.json` is the reference text and fallback.
- Locale-dependent output (Ant Design `ConfigProvider` locale, dayjs date formatting, accessible names, `<html lang>`) follows the current locale and updates on switch without a reload.
- Server errors are displayed by mapping their stable error codes to localized messages. User data is shown as entered and never translated.

## 6. How Registration, Sync, and Upload Are Persisted

The shared drive continues to use the project, test, and resource hierarchy from PRD Section 5. Project physical paths are bound to stable IDs, and the ledger is updated when an administrator changes a display name. Original files and control directories are deployed on a shared path that IT has verified supports same-volume moves.

```text
.stla-tdm/team/                                             Approval roster and request directory
.stla-tdm/projects/<projectId>/                             Publish log, changes, snapshots, manifests, publish intents, and staging area
<项目>/试验/<分类…>/<试验目录>/upload-<上传项ID>/<原名>     Test original files
<项目>/资源/<资源文件夹>/upload-<上传项ID>/<原名>           Vehicle resources
```

**Registration and concurrent edits.** When a user saves offline, Experiments writes the draft together with an operation carrying a unique `opId` to the local computer. After reconnecting, Sync re-verifies permissions, acquires the project's short-lived exclusive write lock, and reads the latest version. Two test records or upload items with different IDs can be committed independently. Concurrent supplementary uploads each append their own upload items; the attachment count is a derived value, independent of the version of the test record's basic information. When editing the same registration, `baseVersion` is compared; if the version is stale, the local draft is kept and the local and published values are shown, and an authorized person confirms and resubmits. After the Excel preview is confirmed, valid rows are assigned stable IDs and published in one batch; retries reuse the same operation and record IDs.

**Snapshots and receipt index.** After a project is initialized, a versioned read-only snapshot is generated; thereafter, every ~1,000 new receipts, a new snapshot is generated outside the lock from confirmed changes. Each snapshot stores the project publish sequence number, log offset, query summary, and an `opId → receipt location and digest` index up to that sequence number. Once fully written and verified, it is published under a versioned name; an existing snapshot of the same version is kept. Receivers choose the latest valid snapshot, read the contiguous log tail after it, and update the query index and cursor in the same local transaction. Before acquiring the lock, the publisher checks the historical index by operation ID and reads the tail; after acquiring the handle, it re-checks the pre-read version and does only a bounded read of the newly added tail. If this exceeds what can be checked in the current round, it releases the handle before pre-reading. Old snapshots, committed receipts, and their references are preserved according to the backup policy, and the first release keeps the full authoritative log. The receipt index is read on demand and, when stored locally, counts against the rebuildable cache budget.

**Supplementary upload and withdrawal.** The directory picker in the company's standard browser must provide file and directory entries and explicitly record nested empty directories. The server first allocates an `uploadItemId`, writes the request stream directly to the shared staging area, and computes SHA-256. After the write is closed, the shared file, byte count, and manifest are verified outside the lock. Only verified items enter the publish flow. Failed items can be retried by reselecting the source file; published items remain available. Withdrawal uses a version check and the same publish protocol to record `withdrawn`, and the original file stays in place. Before each new download opens an original file, the latest shared-ledger state and permissions are re-checked; if that is not possible, the user is asked to retry later. Upload routes use streaming requests with separate limits on size, file count, and concurrency, calibrated against real samples. [ASP.NET Core file uploads](https://learn.microsoft.com/zh-cn/aspnet/core/mvc/models/file-uploads?view=aspnetcore-10.0)

**File promotion and takeover.** A staged upload has no publish rights by itself. After successful verification, permissions, references, and same-name conditions are checked inside the project lock using the original initiator's roster identity; a publish intent with a unique `opId` is durably written, and then a non-overwriting same-volume move places the item into its own ID subdirectory. The publish intent stores the initiating member and device, source, target, manifest digest, and version. After the file move succeeds, a receipt is written through the same log handle. Only project changes referenced by a valid receipt take effect for application readers.

When a client opens or reconnects to a project, it scans for leftover publish intents; active projects are rechecked during regular sync, and an approved client that obtains the project handle takes over. Verification of the required original files is done outside the lock; after acquiring the lock, the corresponding intent, permissions, and record version are re-checked. When writing a missing receipt, the original operator is preserved and the takeover client is recorded separately. Takeover follows these rules.

| Shared state | Takeover action |
| --- | --- |
| A complete, valid receipt exists, and the `opId` and digest match | Confirm the original result and close the corresponding intent. |
| The receipt is missing, either the staged file or the target can be verified, and the initiator's permissions and version are still valid | If the staged file exists, complete the non-overwriting move. If the target is already verified, directly write the receipt with the same `opId`. |
| The initiator's permissions were revoked, a business conflict occurred, or source and target cannot be uniquely verified | Keep the files and intent and mark them for administrator handling. Other unaffected records continue to publish. |
| The middle of the receipt log is corrupted, or contiguous versions cannot be confirmed | Preserve the state as found, pause publishing for that project, and restore from a verified backup. |

Staged content that fails full verification is handed to retry or maintenance cleanup. Only leftover staged items confirmed to have no active transfer, no publish receipt, and no pending intent may be reclaimed. Because project paths are stable and upload items have independent targets, a late move result cannot overwrite other upload items.

**Queries and capacity.** A new device first loads the current project summary; an existing index only fills in missing versions. Each computer reserves a total disk budget of 100 MB for rebuildable indexes, including the index's auxiliary files and temporary usage. When evicting by project, indexes currently being queried are skipped, and the least recently accessed projects are evicted first. When a single project's summary exceeds the budget, the shared index snapshot is sharded by category or resource folder, and relevant shards are streamed according to the query scope. Shards exceeding the disk budget are used only in memory for the current result page, and the offline UI indicates the cached range. File downloads resolve the path by upload item ID and check state; original files are streamed back through the local service.

### Shared Write Lock and Retry Settings

Vehicle Manager creates a team lease in the shared directory. Each hold has a unique token; by default it waits 3 seconds for the lock and renews every 10 seconds, and only after 120 seconds does it decide whether the lease can be reclaimed, based on shared-drive time and two file-state checks. It re-verifies the owner before publishing, refreshes the local index only after regular sync releases the lease, and records wait and hold times separately. STLA-TDM keeps these three protections, isolates routine writes per project, and lets the SMB file server arbitrate handles. [VM lease and reclamation](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/team.ts#L17-L104) · [VM out-of-lock refresh and diagnostics](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/sync.ts#L92-L139)

| Operation scope | When the lock is taken | Work outside the lock |
| --- | --- | --- |
| Single project | Registration, determination, supplementary-upload promotion, and withdrawal acquire a short-lived exclusive write handle on `.stla-tdm/projects/<projectId>/commits.log`. Only one publisher per project is scheduled on a client. | Original file transfer and verification, reading published snapshots, refreshing SQLite, list filtering. While project A is busy, project B can still commit. |
| Workspace catalog | First-time project creation and changes to display name or archive state use `.stla-tdm/catalog/commits.log`. Writes involving an existing project always take the workspace lock first, then the project lock. | Regular registration and supplementary uploads locate their project directly. The member roster is maintained separately by administrators. |
| Local instance | Only one writable instance is allowed per user profile. The handle in the fixed profile directory is reclaimed by the operating system when the process exits. | Opening a second browser tab reuses the same instance. This lock is independent of the shared-drive connection. |

**The single point of commit confirmation.** The change file is first written completely, verified, and saved as a non-overwritable candidate file. The publisher opens the fixed log for the relevant scope with `FileAccess.ReadWrite + FileShare.None`, checks permissions, base version, and operation ID inside the lock, appends through **the same handle it already holds** one record containing the length, sequence number, parent version, operation ID, change digest, and the receipt's own checksum, and calls `Flush(true)`. Clients read the corresponding changes based on complete, verifiable, contiguous receipts. Only changes referenced by a receipt enter the published ledger; orphaned candidate files or original files are reconciled as pending records. After acquiring the lock, only the tail after the pre-read version and the records involved are checked. If the index needs a large rebuild, the lock is released first, then the index is rebuilt and the operation retried. Queries use the local index directly, and the background read cursor can be deferred when busy. Inside the shared lock, only small publishes and necessary same-volume renames are performed. [Windows handle sharing modes](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew) · [FileStream flush semantics](https://learn.microsoft.com/en-us/dotnet/api/system.io.filestream.flush?view=net-10.0)

**Disconnects and reclamation.** When the outcome of any write, flush, or release is unknown, the old execution stops advancing and keeps the same operation ID and local draft. After the file server grants the handle again, historical receipts and the latest contiguous tail are looked up by operation ID, so the original result can be found even if others have committed since. If the same ID and digest already appear, success is confirmed; if missing, permissions, version, and move intent are re-checked before republishing; the same ID with different content goes to conflict handling. The taker, holding exclusive access, preserves and cleans up a tail that is certainly incomplete. If a complete record fails verification or the middle is missing, the log is preserved, writes to that project are paused, and recovery is prompted. The fixed publish log is kept long-term, and takeover depends only on the handle being granted again by the server. Client clocks, file age, and UI timeouts are used only for diagnostics. During a network interruption, SMB may keep the handle for reconnection; other clients take over only after the file server actually releases it. [Microsoft SMB disconnect handling](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-smb2/eb5bfe99-47fe-4e87-8e87-08a084dcefb6)

The following numbers are client defaults from the first round of load testing in the company environment, managed centrally by maintainers. Engineers can view the connection status, pending sync count, and last success time in the workspace and retry manually.

| Setting | First-release default and behavior |
| --- | --- |
| Foreground wait for the same-project write lock | 3-second interaction budget. Only sharing conflicts get short retries with randomized intervals; on timeout, show "Saved locally, waiting to sync". A permission denial shows a permission error; a record version change prompts conflict resolution. |
| Background probing and lock-busy backoff | Active projects are checked every 25–35 seconds. On consecutive lock-busy results, 60 and 120 seconds are used as the base with ±20% random jitter, with a final wait cap of 120 seconds; the regular interval resumes after success. Manual retry can skip the background timer and merges with the same request still in progress. [VM background scheduling](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/main.ts#L25-L30) · [VM busy backoff](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/server/sync-poll.ts#L1-L12) |
| Shared-drive connection check | 10 seconds is the UI wait budget. Valid local sessions and drafts are kept, and the user can continue registering offline. Underlying SMB calls may return later; late results are matched by request generation and operation ID, and when a write outcome is unknown, receipts are checked first. [VM connection recovery](https://github.com/yongkang2/vehicle-manager/blob/5f8e0f69525416bf209183bf64a645f95fa05874/src/App.tsx#L96-L140) |

Local diagnostics correlate `lockWaitMs`, `lockHeldMs`, retry count, error category, and index refresh duration by operation ID, project ID, and program version. `Storage/SharedFolder` implements the write lock, promotion, and receipts in one place; `Sync` schedules retries and takeover of leftover publishes; `Files` handles streaming, manifests, and integrity verification.

### Company Shared-Drive Permissions and Deployment Prerequisites

IT confirms the company shared path used by the project. If APOGEE is the name of that path, connect through that shared directory. Standard Windows accounts should access it with integrated identity; the client does not store a separate shared account or write on behalf of users with elevated privileges. The security boundary is defined by the file server configuration; application roles and device approval govern normal client business operations.

| Area | Minimum access convention |
| --- | --- |
| Approval roster | Team clients can read; administrators can write. Devices pending approval need only the permissions required to apply. |
| Request directory | Applicants can submit their own requests; administrators can review and process them. |
| Project control directory, staging area, and published original files | Project members authorized by IT have the permissions needed to run publishing, takeover, and reads; the operations actually executable directly are determined by ACL acceptance results. |

Check the permission matrix with different Windows accounts and record the effective permissions. The current choice suits internal collaboration where approved team members may have shared write permission. If the organization requires that even users with shared write permission can modify official storage only through the program, a controlled-write deployment must be separately approved and then re-reviewed. Recovery drills use a separate test directory; permissions, publish versions, and original-file checksums are verified first, and only then is client publishing enabled.

## 7. Future Extensions

| Requirement | Directly reusable | To be designed when the requirement starts |
| --- | --- | --- |
| Test progress dashboard | Experiments queries, project/category, executor, test date, validity, and uploaded count | Planned tests, milestones, deadlines, and the progress denominator. Validity expresses the test conclusion; the planned completion rate needs a separate definition. |
| Automatic template-based reports | Reading registrations and published manifests by test ID; tracing inputs by test ID, upload item ID, and original-file SHA-256 | Result rules and template versions, trigger timing, and format are defined later. Emission original files keep their original format, and parsed results are stored separately. The first phase can be triggered locally by the user; running scheduled tasks while all computers are off requires an approved runtime environment. |

Extensions fetch data from the query entry point of the relevant business module and reuse the existing permission and archive rules. The first-release directories, tables, and release package are all built for the current registration and sharing flows.
