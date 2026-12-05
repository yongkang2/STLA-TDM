# STLA-TDM Architecture

STLA-TDM is a Windows local browser/server application: one ASP.NET Core process per computer serves React pages and the local API; SQLite keeps accounts, drafts, pending operations, and a rebuildable query index. The SMB share holds published receipts, metadata, manifests, and original files. No central application server is required.

The [PRD](PRD.md) owns product requirements; the [project entry](README.md#current-status) records current scope and verification limits. Technical details below describe the current implementation, with retained historical APIs and replay independent of the current UI.

## Read by change

| Change | Read before editing | Owning code |
| --- | --- | --- |
| Sign-in, setup, approval, or revocation | [Identity and workspace](architecture/identity.md) | `server/Features/Identity`, `Workspace`, `Team` |
| Registration, edits, validity, import, history, or search | [Ledger and search](architecture/records.md) | `server/Features/Experiments`, `Search`; corresponding `web/src/features` |
| Folders, originals, streaming, withdrawal, or material moves | [Files and catalog](architecture/files.md) | `server/Features/Catalog`, `Uploads` |
| Receipts, locks, offline queue, retry, snapshots, or takeover | [Shared publishing](architecture/sync.md) | `server/Storage/SharedFolder`, `server/Features/Sync`, `Uploads` |
| Local profile, migrations, cache, recovery, or executable | [Local data and recovery](architecture/local-data.md) | `server/Storage`, `server/Features/Experiments/CacheBudget.cs`, `scripts/publish.ps1`, `scripts/install-desktop.ps1` |
| UI, localization, calendar, routing, layers, or motion | [Frontend conventions](architecture/frontend.md), [interaction contract](UX-CONTRACT.md), [visual direction](DESIGN.md) | `web/src/app`, `web/src/features`, `web/src/i18n` |

## 1. Technology Stack and Rationale

Each computer runs one local web process that serves both the browser pages and the API. Engineers collaborate through the existing SMB file share. Actual compatibility with company endpoints is accepted on standard computers according to PRD AC15.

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
| `docs/README.md` | Project and documentation entry |
| `docs/guides/` | Running, workspace operation, and load simulation |
| `docs/product/` | Functional, performance, upgrade, and company acceptance |
| `docs/architecture/` | Technical contracts by change area |
| `docs/agents/` | Issue, triage, and domain conventions |
| `server/Features/` | Business API, rules, and projections |
| `server/Storage/` | Profiles, SQLite migrations, shared persistence |
| `web/src/features/` | Browser business features |
| `tests/`, `tools/LoadSimulation/` | Automated checks and multi-client load harness |
| `scripts/`, `.github/`, `.githooks/` | Packaging, CI, PR template, and local push guard |
| `prototype/` | Isolated sample-data demonstrations |

The web build outputs ignored assets to `server/wwwroot/`. The local service serves those pages; non-API routes fall back to `index.html`, and unknown `/api/*` routes return JSON `not-found`. The loopback address and host policy are configured in `server/appsettings.json`. The product version is maintained in `Directory.Build.props`.

## 3. Core Modules

Registration flows through browser, local API, a local draft/outbox transaction, and shared publication. A valid receipt is the team commit point. File transfer and verification happen outside the short publish lock. Record and organization histories are projections of the same published operations.

### Current implementation and required adjustments

Project-level registration, team editing, submitter-owned validity, nested folders and logical moves, unified search, and the calendar overview are present in the current source. Categories and named tests remain server data, and browser links resolve to project Test records. The shell and Overview use the approved glass design. The project pages retain the prototype A layout. See [current status](README.md#current-status) for verification limits and [record compatibility](architecture/records.md#test-definitions-and-existing-records) before changing those routes.

## 4. Data Model Design

The domain vocabulary is defined in [GLOSSARY.md](GLOSSARY.md). Projects contain independent records and nested project folders. A record's submitting member and registration time are retained through edits. An upload belongs to a record or project folder; stable IDs keep download and history links valid through logical moves.

The current representations are `Node` and `ProjectScopeState` in `server/Features/Catalog/CatalogModels.cs`, `Experiment` in `server/Features/Experiments/ExperimentModels.cs`, and `UploadItem`/`Manifest` in `server/Features/Uploads/UploadModels.cs`. Local tables are defined by the embedded numbered migrations in `server/Storage/Sqlite/Migrations/`. Read [records](architecture/records.md), [files](architecture/files.md), and [local data](architecture/local-data.md) for the relevant invariants; the code owns the exhaustive field inventory.

## 5. Coding Conventions

- TypeScript enables `strict`, and C# enables nullable reference checks. Components and C# types use `PascalCase`; JSON fields of the browser API use `camelCase`. API requests/responses use DTOs with explicit fields, and the server re-validates user input. Before committing, run the frontend type check, lint, backend build, and relevant tests.
- Sign-in uses the framework's `PasswordHasher` to store salted password hashes. Session cookies are `HttpOnly` and `SameSite`; write endpoints verify origin and anti-forgery tokens, and signing out or revoking a device invalidates the corresponding persistent sessions. Remote revocation during offline periods takes effect when the device is re-verified after reconnecting. [Microsoft password storage guidance](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/consumer-apis/password-hashing?view=aspnetcore-10.0) · [Windows user-scoped key protection](https://learn.microsoft.com/zh-cn/aspnet/core/security/data-protection/implementation/key-encryption-at-rest?view=aspnetcore-10.0)
- The API layer handles input, identity, and HTTP responses. Business permissions, field validation, and state transitions each have a single entry point in the corresponding module, reused by manual registration, import, and offline replay. "Shared drive disconnected", "access denied", "version conflict", and "name conflict" are returned as stable error codes, which the UI handles separately and maps to localized messages; the API does not return display text for the UI to show.
- `testDate` is a local calendar date; audit timestamps are stored in UTC and converted to local time in the UI. Records and upload items are identified by UUID. Shared protocol version, project change sequence number, and business record version are named separately; ordering and conflict detection use version numbers.
- SQL uses parameter binding with foreign keys enabled. Database changes use numbered migrations. Upgrades first back up the local database, including drafts. Shared metadata carries a format version, and the user is prompted to upgrade when encountering a write format outside the supported range. Error logs include the operation ID and stage; sensitive credentials and test record content stay in controlled data files.
- File names may contain Chinese characters and spaces. The server validates each segment against Windows rules and rejects out-of-bounds paths and reparse points that escape the workspace. In-app withdrawal and auditing cover operations performed through the program. Direct access is decided by the file server based on the current Windows identity and SMB/NTFS permissions. Backup and restore cover the control directory, original files, and permissions from the same backup point.
- Test first: registering while disconnected, then clearing the cache and syncing; two people supplementing uploads to the same test record at the same time; and retrying after a file was moved but the commit receipt was lost. Then cover directory renames, withdrawal permissions, Excel skipped rows, and empty states. Test clients use separate local data directories, and exclusive writes and moves of shared files are accepted in the company's actual SMB environment.
- Code identifiers, comments, commit messages, branch names, and PRs are written in English.

Performance, consistency, deployment, and upgrade gates are defined in [product acceptance](product/acceptance.md).

## 6. How Registration, Sync, and Upload Are Persisted

[Shared publishing](architecture/sync.md) defines receipt encoding, locks, operation-ID retries, snapshots, offline sync, and takeover. [Files](architecture/files.md#record-originals-and-automatic-filing) defines stable physical filing and logical organization. [Local data](architecture/local-data.md) distinguishes durable drafts from rebuildable indexes.

## 7. Future Extensions

Progress dashboards and template-based reports are deferred in the [PRD](PRD.md#8-open-decisions-and-deferred-features). Their planning model, progress denominator, report rules, template versions, and runtime requirements must be defined before implementation. Future features reuse the existing authorization and archive rules.
