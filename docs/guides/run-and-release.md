# Run and Release

Use this guide to develop, package, install, or upgrade STLA-TDM. For product scope and documentation navigation, start with the [project entry](../README.md).

## Run from source

Requires the .NET 10 SDK and Node.js 24. Run the following commands from the repository root, then open `http://127.0.0.1:5180` in a browser. For front-end development, run `npm run dev` in the `web` folder; it forwards `/api` to the local service. On startup the service creates `profile.json`, `instance.lock`, and `data\` (`state.sqlite`, `keys`, `cache`, `backups`, `logs`) under `%LOCALAPPDATA%\STLA-TDM`. Only one instance can run per Windows user; starting another shows a message and exits with code 2. For isolated testing, set the environment variable `STLA_TDM_DATA_DIR` to a local absolute path; UNC paths, mapped drives, and locations inside the program directory are rejected. If it differs from the bound directory, the service refuses to start and leaves both directories unchanged.

```powershell
cd web; npm ci; npm run lint; npm test; npm run build; cd ..
dotnet run --project server
dotnet test StlaTdm.slnx
```

### Put the current source on the desktop

Double-click `Install STLA-TDM.cmd` in the repository root. Its window hides at once, a tray icon shows while it builds the current source with `scripts\publish.ps1 -SkipSmokeTest` (a few minutes; the .NET 10 SDK and Node.js 24 must be installed), and a message box reports the result. It copies the executable to `%LOCALAPPDATA%\Programs\STLA-TDM\STLA-TDM.exe` and points the **STLA-TDM** desktop shortcut, with the application logo, at it; the message box can start it right away. If that installed copy is running, the installer asks before closing it; other copies are left alone. The build log is `%TEMP%\STLA-TDM-install.log` and `.log.err`.

## Get the Windows application

GitHub Releases offers two downloads, each with a `.sha256` file:

- `STLA-TDM.exe`: verify the hash, save the executable in a permanent local folder, and double-click it.
- `STLA-TDM-<version>-win-x64.zip`: contains the same `STLA-TDM.exe`, `Install STLA-TDM.cmd`, and `install-desktop.ps1`. Extract it and either double-click `Install STLA-TDM.cmd`, which installs the executable for the current Windows user as described above (without building) so the extracted folder can be deleted, or keep the folder and double-click `STLA-TDM.exe` directly.

GitHub Actions → Release package → Run workflow builds, checks and publishes the files. Re-running it for the same version replaces the assets.

## Build the release package

Run `.\scripts\publish.ps1` from the repository root with the .NET 10 SDK and Node.js 24. It builds the pages and publishes a self-contained Windows x64 executable in `artifacts\STLA-TDM.exe`. It also creates `artifacts\STLA-TDM-<version>-win-x64.zip` containing the same executable with the desktop installer, and SHA-256 files for both downloads. The smoke check starts the executable from another directory with a throwaway profile and verifies the Windows GUI subsystem, version, web page and JavaScript, loopback-only listener, single-instance behavior, and data location. `-SkipWeb` uses an existing page build, and `-SkipSmokeTest` only builds. CI retains the executable, ZIP, and checksums for 14 days.

## Start and upgrade the installed application

1. On the company network, access the team shared folder confirmed by IT with your own Windows account. Double-click `STLA-TDM.exe` from its permanent local folder. It opens the default browser and creates or updates the **STLA-TDM** desktop shortcut when Windows permits it. If the shortcut is missing, right-click the executable and use **Send to → Desktop (create shortcut)**.
2. Open the local address shown by the launcher in a browser. Register a local account the first time, choose the team shared folder, and submit a device request. After an administrator approves it, you can enter the workspace. On a regular computer you can check "Remember login".
3. Open a project from Overview. In its ledger, register an entry with vehicle identifier and test name; other fields are optional. Once sync succeeds, another approved computer should find the record by VIN. When you need to add files, select the original files or folders.

Before go-live, verify access permissions, browser folder upload, concurrent submissions, and takeover after disconnection on actual company computers and a test share. After an administrator changes a display name, the original shared path still works. Historical withdrawals retain their existing download restriction and original-file retention. [Deployment prerequisites](../architecture/identity.md#company-shared-drive-permissions-and-deployment-prerequisites) · [Acceptance criteria](../PRD.md#7-first-release-acceptance-criteria)

Before using the glass recycle bin on a shared folder, stop older running clients and upgrade all client installations that use that folder. The first recycle operation raises the roster format to 2 and writes a receipt that older clients cannot replay. Older clients with cached approval may still show cached data locally. After activation, use a client that supports the new format to read and publish on the share.

The application runs in the background without a console window. Closing the browser leaves it running. Double-click the shortcut again to reopen the page. To stop the application before upgrading, finish active transfers and end `STLA-TDM.exe` in Task Manager. For the older release with a command window, close that window. Then launch the new executable from a permanent folder. Accounts, device identity, pending drafts, and the language preference are stored in the current Windows user's `%LOCALAPPDATA%\STLA-TDM\data`. The new package reuses this folder, and the originals stay on the share. Pending registrations with a test name that has never been published appear under that name in the original category for the account that saved them. [Upgrade acceptance](../product/acceptance.md#72-package-upgrade-and-shared-lock-acceptance)

## Workspace regression check

Requires the existing .NET 10 SDK, Node.js 24 and Windows PowerShell 5.1. From the repository root, restore the solution once; from web, install dependencies and the pinned Chromium browser:

~~~powershell
dotnet restore StlaTdm.slnx
cd web
npm ci
npx playwright install chromium
npm run test:browser
~~~

The npm command invokes scripts/check-workspace.ps1 through the system Windows PowerShell path. The script builds the current pages and places its API output inside the temporary run directory. It starts two hidden services on loopback ports with independent profiles and a common simulated share. It clears inherited application-data overrides for the child processes and restores them afterward. Cleanup stops only the test processes and removes the bounded temporary run directory.

The browser cases use the actual HTTP API and application. They cover sign-in, shared-folder setup and recovery, team decisions across independent devices, canonical navigation, project search, legacy links, record drawers, resumed uploads, and identical downloaded bytes. The glass journey also tests restoring a project, a separately deleted record, and a draft blocked by the project's deletion. It uses a temporary directory junction to disconnect only the originating profile. API tests cover upgrade, archived items, collisions, and replay after a service restart.

Reports, key-surface screenshots (1440×1000 and 390×844), service logs and failure traces are written to ignored web/test-results and web/playwright-report. CI runs this command and retains these artifacts even on failure. Compare account and setup screens with the approved glass prototype, and the existing workspace with the accepted 1.0.0 references. Intentional reference updates require accepted UI changes because rendering varies by environment.

Run npm test for rendered/API-fake interactions; it uses at most two workers. Preserve the first failure log and only repeat affected checks after changes. The browser runner uses one worker and no automatic retries. These checks do not accept company two-computer/SMB deployment or replace the existing package/load checks. Business sample-data generators for developer acceptance remain local.

## Isolated prototypes

The selected calendar-first overview is a sample-data demonstration; see its [run/export guide](../../prototype/overview/README.md). Production uses the application commands above.

### Sign-in HTML demo

The [login demo](../../prototype/login.html) and its styles, font and star-trail script remain for isolated sign-in reference. Round-one business prototype pages were removed in 1.0.0. Use the integrated application for records and files; see [workspace guide](workspace.md) and [release notes](../product/release-1.0.0.md).
