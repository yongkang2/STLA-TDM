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

Before go-live, verify access permissions, browser folder upload, concurrent submissions, and takeover after disconnection on actual company computers and a test share. After an administrator changes a display name, the original shared path still works. Withdrawing closes the in-app download entry, and the original stays on the share. [Deployment prerequisites](../architecture/identity.md#company-shared-drive-permissions-and-deployment-prerequisites) · [Acceptance criteria](../PRD.md#7-first-release-acceptance-criteria)

The application runs in the background without a console window. Closing the browser leaves it running. Double-click the shortcut again to reopen the page. To stop the application before upgrading, finish active transfers and end `STLA-TDM.exe` in Task Manager. For the older release with a command window, close that window. Then launch the new executable from a permanent folder. Accounts, device identity, pending drafts, and the language preference are stored in the current Windows user's `%LOCALAPPDATA%\STLA-TDM\data`. The new package reuses this folder, and the originals stay on the share. Pending registrations with a test name that has never been published appear under that name in the original category for the account that saved them. [Upgrade acceptance](../product/acceptance.md#72-package-upgrade-and-shared-lock-acceptance)

## Isolated prototypes

The selected calendar-first overview is a sample-data demonstration; see its [run/export guide](../../prototype/overview/README.md). Production uses the application commands above.

### Earlier HTML demos

Double-click the [login demo](../../prototype/login.html), choose "Fill in demo account" (填入演示账号) and sign in, or switch to "Register" (注册) to try local registration and then sign in. Registered demo accounts only last for the current page. You can also open the [ledger prototype](../../prototype/index.html) directly. The ledger uses a left sidebar layout, and the button at the left end of the app bar hides or shows the sidebar. The login and register pages use the same full-page star-trail background with a frosted-glass card, play an entrance animation once on open, and replay it when you click empty background. The ledger, details, and dialogs share the same deep blue background and frosted-glass layers, and that background stays still. Use a recent Edge or Chrome; page resources ship with the repository. You can try category switching, search, test details, registration, Excel sample import, file selection, comments, validity decisions, withdrawing uploads, resource downloads, and clicking the shared-drive status in the app bar to view sync information. Registrations, imports, decisions, and selected files stay in the current page session; refreshing restores the synthetic data. On narrow screens, vehicle models and categories collapse into a "Vehicles & categories" (车型与分类) navigation. Prototype login uses a local demo account and form values stay in the current page. The prototype uses native browser selects and date controls. The first application release keeps the framework, account approval, SQLite, and SMB design described in the architecture.
