# STLA-TDM Test Data Management

## 1. Project Overview

STLA-TDM serves a calibration team of about 50 people. Engineers can register a test first and upload ZIP, 7z, or complete folders later in several batches. Colleagues find registrations by vehicle model, test category, VIN, and other criteria, and download originals on demand. Each vehicle model also has its own resource library for sharing templates, instructions, and other materials.

The first release uses a local B/S architecture. Each engineer starts an ASP.NET Core service on their own Windows computer and works in a browser. SQLite stores local accounts, offline drafts, pending sync operations, and a limited query index. The company SMB share stores the official ledger and the originals, which are read on demand. A test progress dashboard and template-based reports belong to later releases. The interface can be switched between Simplified Chinese and English at any time. [Product requirements and acceptance criteria](PRD.md)

## 2. How to Run

**The repository currently provides an interactive front-end prototype and the engineering skeleton of the first application release (currently 0.17.0).** The skeleton contains the local service health-check endpoint, the local data root, local accounts (register, sign in, "Remember me", sign out), shared-folder setup with a live connection status in the app bar, team creation and device approval (join request, administrator approve/decline/revoke), a local queue for changes saved while offline with background sync, vehicles with nested test categories and resource folders (create, rename, archive, history), test registration with details, edits, and the validity judgement (registration also works offline and syncs later), uploading files and folders to a published test (streamed to the shared drive, verified, then published), downloading them, withdrawing them (uploader or administrator), automatic takeover of unfinished publishes by another approved computer, Excel import (match columns, fix or skip rows in a preview, then register the rest), the vehicle resource library (upload, download, withdraw, and search by file name in resource folders), a recovery screen when the local data cannot be opened (choose another data directory, put back the copy taken before an upgrade, copy the data to a new place, or start as a new device), and the page shell: a dark glass theme, an app bar with a hideable sidebar, the Test Ledger and Vehicle Resources entries (a narrow window folds them into the "Vehicle and category" entry), and a Chinese/English language switch (top right of the app bar and on the sign-in card). The first visit follows the browser language, and a signed-in account keeps its own choice. Opening the app shows the sign-in page first: register an account, sign in, then enter the team shared folder (for example `\\server\share\TDM`) on the setup page; the first person to connect a new folder creates the team and becomes its administrator, and everyone else sends a join request that an administrator approves before the ledger opens. Shared-folder setup, team approval, upload, and other features are added one by one according to the development plan.

**Running the skeleton.** Requires the .NET 10 SDK and Node.js 24. Run the following commands from the repository root, then open `http://127.0.0.1:5180` in a browser. For front-end development, run `npm run dev` in the `web` folder; it forwards `/api` to the local service. On startup the service creates `profile.json`, `instance.lock`, and `data\` (`state.sqlite`, `keys`, `cache`, `backups`, `logs`) under `%LOCALAPPDATA%\STLA-TDM`. Only one instance can run per Windows user; starting another shows a message and exits with code 2. For isolated testing, set the environment variable `STLA_TDM_DATA_DIR` to a local absolute path; UNC paths, mapped drives, and locations inside the program directory are rejected. If it differs from the bound directory, the service refuses to start and leaves both directories unchanged.

```powershell
cd web; npm ci; npm run lint; npm test; npm run build; cd ..
dotnet run --project server
dotnet test StlaTdm.slnx
```

**Building the release package.** Run `.\scripts\publish.ps1` from the repository root (the .NET 10 SDK and Node.js 24 are needed only on the build computer). It builds the pages, publishes the program self-contained for `win-x64` (the .NET runtime is inside, nothing else needs installing), adds `Start STLA-TDM.cmd`, a first-run note in English and Chinese, `version.txt`, and a checksum list, then starts the package from a different working directory with a throwaway profile and checks it: the version on `/api/health`, the application page, that it listens on `127.0.0.1` only, that a second instance is refused, that its data is created outside the package folder, and that running it did not change a single file of the package. The result is `artifacts\STLA-TDM-<version>-win-x64.zip` with a `.sha256` file; `-SkipWeb` reuses the pages already built and `-SkipSmokeTest` only builds. CI runs the same script in a separate job and keeps the zip as a build artifact for 14 days. A person extracts the zip anywhere writable and double-clicks `Start STLA-TDM.cmd`: the program starts, opens the page in the default browser, and keeps its console window open (closing it stops the program); starting it again only brings the open page to the front. If the address `127.0.0.1:5180` is taken by another program it says so and can be started with `--Kestrel:Endpoints:Http:Url=http://127.0.0.1:5181`. The package has not been tried yet on the company's standard computers with their firewall and endpoint policy (AC15).

**Front-end prototype.** Double-click the [login demo](../prototype/login.html), choose "Fill in demo account" (填入演示账号) and sign in, or switch to "Register" (注册) to try local registration and then sign in. Registered demo accounts only last for the current page. You can also open the [ledger prototype](../prototype/index.html) directly. The ledger uses a left sidebar layout, and the button at the left end of the app bar hides or shows the sidebar. The login and register pages use the same full-page star-trail background with a frosted-glass card, play an entrance animation once on open, and replay it when you click empty background. The ledger, details, and dialogs share the same deep blue background and frosted-glass layers, and that background stays still. Use a recent Edge or Chrome; page resources ship with the repository. You can try category switching, search, test details, registration, Excel sample import, file selection, comments, validity decisions, withdrawing uploads, resource downloads, and clicking the shared-drive status in the app bar to view sync information. Registrations, imports, decisions, and selected files stay in the current page session; refreshing restores the synthetic data. On narrow screens, vehicle models and categories collapse into a "Vehicles & categories" (车型与分类) navigation. Prototype login uses a local demo account and form values stay in the current page. The prototype uses native browser selects and date controls. The first application release keeps the framework, account approval, SQLite, and SMB design described in the architecture.

You can read the first-release specifications with PowerShell from the repository root.

```powershell
Get-Content -Encoding utf8 -LiteralPath .\docs\PRD.md
Get-Content -Encoding utf8 -LiteralPath .\docs\ARCHITECTURE.md
```

**Startup after the first release**

1. On the company network, access the team shared folder confirmed by IT with your own Windows account. Extract the Windows release package to a local folder and run `Start STLA-TDM.cmd` in the package (it opens the page for you).
2. Open the local address shown by the launcher in a browser. Register a local account the first time, choose the team shared folder, and submit a device request. After an administrator approves it, you can enter the workspace. On a regular computer you can check "Remember login".
3. Choose a vehicle model and test category, then register a test. Once sync succeeds, another approved computer should find the record by VIN. When you need to add files, select the original files or folders.

Before go-live, verify access permissions, browser folder upload, concurrent submissions, and takeover after disconnection on actual company computers and a test share. After an administrator changes a display name, the original shared path still works. Withdrawing closes the in-app download entry, and the original stays on the share. [Deployment prerequisites](ARCHITECTURE.md#company-shared-drive-permissions-and-deployment-prerequisites) · [Acceptance criteria](PRD.md#7-first-release-acceptance-criteria)

To switch versions, close the old program and extract the new package to a different folder. Accounts, device identity, pending drafts, and the language preference are stored in the current Windows user's `%LOCALAPPDATA%\STLA-TDM\data`. The new package reuses this folder, and the originals stay on the share. [Upgrade acceptance](PRD.md#72-package-upgrade-and-shared-lock-acceptance)

## 3. Tech Stack

| Purpose | First-release choice |
| --- | --- |
| Browser UI | React, TypeScript, and Ant Design, built with Vite and shipped with the package. Chinese and English locale resources. |
| Local web service | C#, ASP.NET Core 10 LTS, Kestrel, listening only on `127.0.0.1`. |
| Local database | SQLite and Microsoft.Data.Sqlite, storing persistent state and a rebuildable query index. |
| Team storage | The existing SMB share stores the team ledger and originals, using per-project short locks and verifiable publish receipts. |
| Login protection | ASP.NET Core password hashing and cookie authentication; Windows DPAPI protects local keys. |

## 4. Documentation Map

| Category | Entry points |
| --- | --- |
| Project and running | [Project overview](#1-project-overview) · [How to run](#2-how-to-run) · [Tech stack](#3-tech-stack) |
| Product requirements | [Product positioning](PRD.md#1-product-positioning) · [Core features](PRD.md#2-core-features) · [User workflows](PRD.md#3-user-workflows) |
| Technical design | [Technology choices](ARCHITECTURE.md#1-technology-stack-and-rationale) · [Directory structure](ARCHITECTURE.md#2-project-directory-structure) · [Core modules](ARCHITECTURE.md#3-core-modules) · [Data model](ARCHITECTURE.md#4-data-model-design) · [Coding conventions](ARCHITECTURE.md#5-coding-conventions) |
| Upgrade and sync | [Package upgrade and local data](ARCHITECTURE.md#package-upgrades-and-the-fixed-data-directory) · [Shared write lock and retries](ARCHITECTURE.md#shared-write-lock-and-retry-settings) · [Share permissions](ARCHITECTURE.md#company-shared-drive-permissions-and-deployment-prerequisites) |
| Acceptance criteria | [First-release acceptance](PRD.md#7-first-release-acceptance-criteria) · [Share performance and local footprint](PRD.md#71-shared-drive-performance-and-local-footprint) · [Package upgrade and shared lock acceptance](PRD.md#72-package-upgrade-and-shared-lock-acceptance) |
| Front-end design | [Visual guidelines and ledger mockup](../DESIGN.md) · [Home skeleton](../UX-CONTRACT.md#home-page-skeleton) · [Interaction contract](../UX-CONTRACT.md) |
| Collaboration | [Language conventions](CONTRIBUTING.md#language-conventions) · [GitHub branch and review workflow](CONTRIBUTING.md#github-workflow) · [Product versioning](CONTRIBUTING.md#product-versioning) · [Documentation sync rules](CONTRIBUTING.md#ship-documentation-with-project-changes) |

## Documentation Maintenance

Update the README when running or release methods change, the PRD when features or acceptance change, and the architecture document when the technical design changes. Deliver affected documents together with the project changes, written in English, and record in the commit message which documents were updated or why none needed updating. [Documentation sync rules](CONTRIBUTING.md#ship-documentation-with-project-changes)
