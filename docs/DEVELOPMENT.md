# STLA-TDM Contribution Guide

## Documentation ownership

Start with the row for the change. Follow additional links only for affected contracts.

| Task | Start here |
| --- | --- |
| Features, permissions, compatibility, terms | [Requirements](PRD.md#2-core-features) · [Retired UI and retained contracts](PRD.md#retired-ui-and-retained-contracts) · [Glossary](PRD.md#glossary) |
| Code, storage, sync, API or tests | [Module map](ARCHITECTURE.md#read-by-change) · [Test coverage](ARCHITECTURE.md#regression-trace) |
| UI, motion or navigation | [Design authority](UI.md#approved-design-direction) · [Interaction](UI.md#interaction-contract) · [Routes](UI.md#canonical-ui-map) · [Interface replacement](#replacing-an-interface) |
| Verification | [Local checks and CI](#engineering-verification) · [Acceptance cases](ACCEPTANCE.md#7-first-release-acceptance-criteria) · [Browser](#workspace-regression-check) · [Load](guides/load-simulation.md) |
| Run, package or release | [Run and release](#run-and-release) · [Cleanup](#generated-files-and-cleanup) · [Versioning](#product-versioning) · [Workspace guide](guides/workspace.md) |
| Contribute | [Language](#language-conventions) · [Workflow](#github-workflow) · [Documentation](#ship-documentation-with-project-changes) · [Issues](#issue-tracker) |

## Current status

Company two-computer SMB, endpoint policy, effective permissions, backup/restore and full load acceptance remain pending. See [deployment prerequisites](architecture/identity.md#company-shared-drive-permissions-and-deployment-prerequisites).

## Language Conventions

Use English for engineering work. Provide English and Simplified Chinese versions of the README, workspace guide and release notes.

| Item | Rule | Example |
| --- | --- | --- |
| Branch names | English, lowercase, hyphen-separated, with an operator or type prefix such as `yongkang/`, `fix/`, or `docs/`. | `feature/language-switch` |
| Commit messages | English subject in the imperative mood that says what changed. Add the reason in the body when it is not obvious. | `docs: add language conventions` |
| Pull requests | Use an English title and body, following the [PR template](../.github/PULL_REQUEST_TEMPLATE.md). Format titles as `type(scope): imperative summary`; omit the scope when unnecessary. Common types are `feat`, `fix`, `docs`, `chore`, `test`, and `refactor`. Review comments are in English by default. | `feat(ui): add UI language switch` |
| Documentation | Keep user instructions in both languages aligned with the labels in the app. Write technical documentation in English. | `Sign in (登录)` |
| Code | Identifiers, comments, log messages, and error codes are in English. | `recordNotFound` |

The application is bilingual (`zh-CN` and `en-US`); [copy tests](../web/src/i18n/copy.test.ts) enforce locale key and placeholder parity. User data such as record names, VINs, file names, and comments is never translated. [Language switch requirement](PRD.md#2-core-features) · [Frontend conventions](ARCHITECTURE.md#frontend-development)

## GitHub Workflow

Each collaborator uses their own GitHub account, and each agent acts under its operator's identity. The workflow below applies to every change in this repository, including documentation and configuration.

1. **Start from the latest main.** Inspect `git status --short --branch` and `git worktree list`. Resume an existing task on its branch. For a new task, run `git fetch origin main` and branch from the updated `origin/main` with `git switch --no-track -c fix/header-bug origin/main`. If the checkout has other work, use `git worktree add --no-track -b fix/header-bug ../header-bug origin/main` instead. Use independent dependency directories and leave other tasks' processes alone.
2. **Keep commits focused.** Commit and push logical changes within the operator's authorization. For the first authorized push use `git push -u origin HEAD`.
3. **Prepare local acceptance before opening a PR.** After development and the relevant available local verification, record any environment-blocked checks for CI and generate a disposable batch of synthetic test data for changes that need application runtime acceptance. Cover the changed behavior's normal cases, empty states, and key failures. Use a separate local data directory and a simulated shared directory; keep existing accounts, business data, and company shares untouched. Give the developer launch and cleanup instructions, the data locations, and the expected results. For documentation-only or other changes that need no test data, explain why and provide the changed files for inspection instead. Keep the task branch without a PR while the developer checks the result. If changes are requested, implement them, re-verify, and refresh the acceptance data and instructions as needed.
4. **Create and merge the PR when instructed.** The developer's instruction to submit a PR (for example, "提交 PR") confirms acceptance and authorizes the agent to create a PR against `main`, wait for the complete automated acceptance in GitHub CI, merge, and perform post-merge cleanup without separate confirmations. Explain the purpose, actual verification results and environment, and developer acceptance in the PR. Skip human and AI review; no review approval is required. `main` still only accepts changes through PRs.
5. **Sync and verify before merging.** On the task branch, run `git fetch origin` and `git merge origin/main`. Resolve conflicts locally, re-verify, and push any new commits. Fix verification or CI failures and repeat the affected checks. If a fix or conflict resolution changes behavior already accepted by the developer, return to local acceptance and wait for a renewed instruction to submit the PR before merging. Before merging, run `git fetch origin` again, confirm that `git merge-base --is-ancestor origin/main '@{upstream}'` returns 0, and confirm that the relevant verification and all existing PR CI jobs have passed for the latest commit. If `main` moves again, repeat the sync and checks.
6. **Clean up the remote branch after merging.** Once the PR status is **Merged**, GitHub deletes the task branch automatically. If the remote branch still exists, the branch author confirms it still points to the PR's last commit and then deletes it. Both clones can clear stale references with `git fetch --prune origin`.

Keep secondary worktrees outside the repository. Check for running installers before rebuilding dependencies. Sharing `node_modules` through a junction lets `npm ci` remove another checkout's dependencies. Before removing a worktree, check its status, unique commits and ignored evidence. Use Git worktree removal.

### Enable the Push Hook in Every Clone

In a new clone, the agent runs `git config --local core.hooksPath .githooks` the first time it works there. A clone that already uses custom hooks keeps its hook directory and adds the check from this repository's [pre-push](../.githooks/pre-push) hook to its existing push checks. The hook blocks any push whose target is `refs/heads/main`, including an accidental push from a task branch to `main`.

After a task branch created from the latest `main` has new commits, you can self-check with `git push --dry-run origin HEAD:refs/heads/main`. The message "Push your task branch and merge into main through a PR." means the hook is active. When merging through the GitHub web UI or API, the person or agent performing the merge must confirm the developer's instruction from step 4 and the sync and verification results from step 5.

## Product Versioning

When the collaborators or their agents release STLA-TDM, they use `X.Y.Z` (major.minor.patch). Compared with the previous release, decide which part to increment based on changes that users or callers can observe. When one release contains several kinds of changes, increment once at the highest level of impact.

| Kind of change | Increment rule | Example |
| --- | --- | --- |
| Backward-compatible fixes, such as correcting a calculation error or a security vulnerability, or improving performance while keeping external features and usage unchanged | Increment patch `Z` | `1.2.3` → `1.2.4` |
| Backward-compatible new features, such as an optional parameter where existing calls keep working as before | Increment minor `Y`, reset `Z` to zero | `1.2.4` → `1.3.0` |
| Breaking changes, such as removing a public function, changing a return format, or invalidating existing configuration so users must adapt | Increment major `X`, reset `Y` and `Z` to zero | `1.3.0` → `2.0.0` |

When changing the product version, state the old version, the new version, and the reasoning for the level in the PR. For breaking changes, describe which existing usages are affected and how users need to adapt.

## Ship Documentation with Project Changes

Update affected sections in the [task map](#documentation-ownership) in the same change. Keep behavior in the PRD, technical contracts in the module references, interaction in UI and pass criteria in acceptance. Update both languages when setup or user instructions change. Preserve acceptance IDs and repair affected links when moving sections.

Run `node scripts/check-docs.mjs` from the root. Check changed commands, paths, settings and status against their sources. List changed docs or explain why none changed. Record current results and environment limits in the delivery summary or PR. Keep dated evidence separate from instructions.

## Run and release

[Source preview](#run-from-source) · [Build](#build-the-release-package) · [Publish and update the shared marker](#get-the-windows-application) · [Upgrade](#start-and-upgrade-the-installed-application)

## Engineering verification

Run `node scripts/checks/feature-map.mjs AC04 AC11` from the repository root to list related test commands and manual checks. The [feature map](../scripts/checks/feature-map.json) links acceptance IDs to API methods and browser suites. CI compares these references with the current TRX and Playwright JSON reports. Mapped tests provide partial evidence for each workflow. Manual checks stay open until separately recorded.

After editing server error codes, run `node scripts/checks/error-codes.mjs` and update both locale files. The documentation check rejects stale generated codes.

The repository pins Node in [the version file](../.node-version) and the .NET SDK feature band in [global.json](../global.json). CI and release setup use these files. Before building or testing the application, check the environment with

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/checks/check-environment.ps1

Run relevant checks locally. For a full Windows run or CI diagnosis, use

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify.ps1 -InstallDependencies

Omit `-InstallDependencies` when dependencies are ready. Incomplete stages return nonzero. Package output stays under ignored `artifacts/acceptance/verify-*`. Keep unique failure evidence. Diagnose failures and repeat affected checks after a fix. Record environment blocks and defer only the blocked automation to CI. Never weaken assertions to get a pass.

[GitHub CI](../.github/workflows/ci.yml) is the full automated gate. On the latest PR head, verify that build, package and load-smoke all passed. Missing, skipped, cancelled or failed jobs leave acceptance open. Separate [company checks](#current-status) and developer acceptance still apply.

- Persisted state changes need applicable migration, replay, retry, permission and recovery checks.
- For UI changes compare the [approved references](UI.md#approved-design-direction) at matching desktop and narrow sizes in both locales. Generated captures require explicit approval to become baselines.
- Record accepted deviations with affected acceptance IDs. Retired features need an explicit product decision to return.

### Disposable test data

For local synthetic data, run [scripts/test/seed-local-demo.ps1](../scripts/test/seed-local-demo.ps1) with -Scenario Empty or -Scenario Standard (default); add -FromSource for a source build, otherwise it uses the installed executable. The root is unique by default; stop the printed process before deleting only that synthetic root. Use the [load harness](guides/load-simulation.md) for stress scenarios. Never point tests at business profiles or company shares.

For a multi-project local data set, choose `-Scenario MultiProject` or `-Scenario MultiProjectLarge` with a free port and a new root. These seed 12 projects with 30 registrations and 90 published files each, or 24 projects with 50 registrations and 250 published files each. Each registration receives an original. The generated `manifest.json` records completed projects, item counts and bytes. This local fixture provides small synthetic files and one 1 MiB file; representative large originals, nested directories and simultaneous client activity require separate load runs. The script prints the service PID and disposable root for cleanup.

With the synthetic service running, use `node scripts/test/measure-multi-project.cjs http://127.0.0.1:PORT ROOT` to verify counts and download hashes and record sequential Edge timings in `ROOT/measure-report.json`. This browser sample complements the concurrent load harness.

For a cross-client check, start the same source service with a second, new profile on another loopback port. Run `node scripts/test/measure-multi-client.cjs PRIMARY_URL PEER_URL ROOT`. It registers and approves a synthetic peer, checks a registration and its retry while an 8 MiB upload is in progress, and verifies the downloaded bytes. It also injects a folder read failure and checks that other files stay visible and retry targets the failed folder. It adds a registration, an upload and an empty folder to the first project. Run the read-only benchmark before this check or regenerate the fixture to restore the original counts.

## Generated files and cleanup

Use [scripts/clean.ps1](../scripts/clean.ps1) from the repository root. The default lists compiler caches older than seven days. Select `-Group Preview`, `Package` or `Verification` and change the minimum age with `-Days`. Stop running builds and previews before applying the same selection with `-Apply`.

~~~powershell
.\scripts\clean.ps1 -Group Package
.\scripts\clean.ps1 -Group Package -Apply
~~~

| Location | Contents |
| --- | --- |
| `artifacts/build/preview/<key>` | Reusable preview compiler output per checkout and profile |
| `artifacts/preview/` | Source launcher logs and generated component lab pages |
| `artifacts/acceptance/` | Verification packages, API results and load reports |
| `artifacts/release/` | EXE, installer ZIP, checksums and packaging cache |

Only preview compiler folders and the `.build` caches in release and verifier outputs qualify. Profiles, shared folders, reports, archives, packages and dependencies stay outside the cleanup list. Keep disposable data roots separate from compiler output. Stop a preview with its original launcher before upgrading across a log path change.

The repository keeps `scripts/check-docs.mjs`, `scripts/*.test.mjs` and `scripts/verify.ps1` as stable verification entry points. Find development launchers in `scripts/dev`, fixtures and browser checks in `scripts/test`, validation helpers in `scripts/checks` and packaging in `scripts/release`. The [agent text experiment](audits/agent-text-results.md) lives in `tools/agent-audit` and retains its separate evidence directory.

## Run from source

For isolated tests, use the [disposable fixtures](#disposable-test-data) or the explicit `-ProfileDir` command below. Default launchers use the configured profile and share.

Double-click `scripts/dev/Create-Desktop-Shortcut.cmd` once to create the STLA-TDM development shortcut (STLA-TDM 开发版). The shortcut runs this checkout's `Start.cmd`. You can also double-click `Start.cmd` in the repository. After the frontend and API start, the launcher opens the browser and closes its console. Opening it again reuses the running preview. Closing the browser leaves the preview running. After finishing active work and transfers, double-click `Stop.cmd` to stop the frontend and backend and see the result.

The `-NoBrowser` and `-ProfileDir` options are available on `Start.cmd`.

If a previously working preview is unreachable, opening it again gives the API time to finish rebuilding. If the API has exited and released the profile, the launcher restarts the preview. A process still using the profile requires an explicit stop after active work finishes.

Save frontend edits to see them through Vite. `dotnet watch` applies backend edits and rebuilds or restarts when necessary. The preview uses the repository's .NET SDK and Node.js versions. It installs frontend dependencies on first use, after a lockfile change or when the expected tools are missing. Startup and update logs are in `artifacts/preview/logs`.

The browser normally opens `http://127.0.0.1:5184`. If another program occupies 5184, Vite selects the next free port. A different browser address has its own browser-local state. The API prefers 5183 and can use any available loopback port. The preview uses `%LOCALAPPDATA%\STLA-TDM` and its configured shared folder. If the installed app is using that profile, finish transfers and save work before confirming the switch. When switching from an earlier source preview, press Enter in its console to stop it. The preview keeps its .NET build files under `artifacts/build/preview` for reuse.

For isolated local acceptance, run `Start.cmd -ProfileDir C:\path\to\disposable-profile`. Optionally add `-NoBrowser` to print the URL without opening it. Stop it with `Stop.cmd -ProfileDir C:\path\to\disposable-profile`. Use a separate simulated share when exercising data flows.

For a manual start, run the following commands from the repository root, then open `http://127.0.0.1:5180`. For front-end development, run `npm run dev` in the `web` folder; it forwards `/api` to that local service. The manual start creates `profile.json`, `instance.lock`, and `data\` (`state.sqlite`, `keys`, `cache`, `backups`, `logs`) under `%LOCALAPPDATA%\STLA-TDM`. Starting a second instance with the same profile exits with code 2. To bind a custom data directory, set `STLA_TDM_DATA_DIR` to a local absolute path. UNC paths, mapped drives, and locations inside the program directory are rejected. If the path differs from the bound directory, the service refuses to start and leaves both directories unchanged.

```powershell
cd web; npm ci; npm run lint; npm test; npm run build; cd ..
dotnet run --project server
dotnet test StlaTdm.slnx
```

### Build and update the desktop app

For a packaged desktop build, run `scripts\release\install-desktop.ps1` from the repository. It builds and smoke-checks the source before updating the installed executable and desktop shortcut. The build log is `%TEMP%\STLA-TDM-install.log` and `.log.err`. The command file in a release ZIP installs its packaged executable.

## Get the Windows application

GitHub Releases offers two downloads, each with a `.sha256` file:

- `STLA-TDM.exe`: verify the hash, save the executable in a permanent local folder, and double-click it.
- `STLA-TDM-<version>-win-x64.zip`: contains the same `STLA-TDM.exe`, `Install STLA-TDM.cmd`, and `install-desktop.ps1`. Extract it and either double-click `Install STLA-TDM.cmd`, which installs the executable for the current Windows user as described above (without building) so the extracted folder can be deleted, or keep the folder and double-click `STLA-TDM.exe` directly.

When bumping the version, add a short bilingual summary in `docs/releases/X.Y.Z.md` and link it from both READMEs. Follow [1.0.3](releases/1.0.3.md). Describe what users can do differently and any action they need to take. The release script adds download and upgrade instructions automatically. Without a matching file, it publishes only those instructions.

After explicit release authorization, run **Release package** on the latest `main` after its push CI completes. The workflow checks the commit and all three required jobs, rejects existing tags and releases, and compares the downloaded draft assets with the local files using SHA-256. It checks main and CI again before publishing and verifies the published tag. Never replace a published asset or move its tag. Advance the version for changed binaries. If a run stops after creating a draft, inspect the draft and tag before deciding how to recover. A failed post-publication check requires investigation of the live release.

After the new package is available at the team's approved distribution location, the release maintainer updates `<shared-folder>\.stla-tdm\latest-version.txt` with the exact `X.Y.Z` value from `Directory.Build.props`. This marker makes connected clients show the update notice; the release workflow does not write it. If a release is withdrawn, change the marker to the latest package that is still available, or remove it if no update should be advertised.

## Build the release package

Run `.\scripts\release\publish.ps1` from the repository root with the .NET 10 SDK and Node.js 24. It builds the pages and publishes a self-contained Windows x64 executable in `artifacts\release\STLA-TDM.exe`. It also creates `artifacts\release\STLA-TDM-<version>-win-x64.zip` containing the same executable with the desktop installer, and SHA-256 files for both downloads. The smoke check starts the executable from another directory with a throwaway profile and verifies the Windows GUI subsystem, version, web page and JavaScript, loopback-only listener, single-instance behavior, and data location. `-SkipWeb` uses an existing page build, and `-SkipSmokeTest` only builds. CI attempts to upload the executable, ZIP, and checksums with a 14-day retention period. The browser evidence, checked package, and load report uploads are optional. Check the upload step logs if an artifact is missing.

## Start and upgrade the installed application

1. On the company network, access the team shared folder confirmed by IT with your own Windows account. Double-click `STLA-TDM.exe` from its permanent local folder. It opens the default browser and creates or updates the **STLA-TDM** desktop shortcut when Windows permits it. If the shortcut is missing, right-click the executable and use **Send to → Desktop (create shortcut)**.
2. Register a local account the first time, choose the team shared folder, and submit a device request. After an administrator approves it, you can enter the workspace. On a regular computer you can check "Remember login".
3. Open a project from Overview. Choose **Test records → New record**, enter the vehicle identifier and test name, then save. Once sync succeeds, another approved computer should find the record by VIN. When you need to add files, select the original files or folders.

Before go-live, verify access permissions, browser folder upload, concurrent submissions, and takeover after disconnection on actual company computers and a test share. After an administrator changes a display name, the original shared path still works. Historical withdrawals retain their existing download restriction and original-file retention. [Deployment prerequisites](architecture/identity.md#company-shared-drive-permissions-and-deployment-prerequisites) · [Acceptance criteria](PRD.md#7-first-release-acceptance-criteria)

Stop older clients and upgrade every installation on the share before using the recycle bin or [editing or removing members](architecture/identity.md#team-roster-and-device-approval). Membership changes of those types write roster format 3. The first recycle operation requires at least roster format 2 and writes a receipt that older clients cannot replay. Older clients with cached approval may still show cached data locally. After activation, use a client that supports the new format to read and publish on the share.

The application runs in the background without a console window and shows a Windows system tray icon (showing the version, idle/sync status, **Open STLA-TDM**, and **Exit STLA-TDM**). After the last browser tab closes, the desktop service waits 3 minutes for refreshes or active uploads/sync to finish, then exits automatically (double-click the shortcut or tray icon to reopen before it exits). To stop the application immediately before upgrading, finish active transfers and choose **Exit STLA-TDM** from the tray icon (or end `STLA-TDM.exe` in Task Manager for older releases without a tray icon). Launching a newer executable while an older version is still running also prompts to close the old instance and start the new version. For the older release with a command window, close that window. Then launch the new executable from a permanent folder. Accounts, device identity, pending drafts, and the language preference are stored in the current Windows user's `%LOCALAPPDATA%\STLA-TDM\data`. The new package reuses this folder, and the originals stay on the share. Pending registrations with a test name that has never been published appear under that name in the original category for the account that saved them. [Upgrade acceptance](ACCEPTANCE.md#72-package-upgrade-and-shared-lock-acceptance)

## Workspace regression check

Requires the existing .NET 10 SDK, Node.js 24 and Windows PowerShell 5.1. From the repository root, restore the solution once; from web, install dependencies and the pinned Chromium browser:

~~~powershell
dotnet restore StlaTdm.slnx
cd web
npm ci
npx playwright install chromium
npm run test:browser
~~~

The npm command invokes scripts/test/check-workspace.ps1 through the system Windows PowerShell path. The script builds the current pages and places its API output inside the temporary run directory. It starts two hidden services on loopback ports with independent profiles and a common simulated share. It clears inherited application-data overrides for the child processes and restores them afterward. Cleanup stops only the test processes and removes the bounded temporary run directory.

The browser cases use the actual HTTP API and application. They cover sign-in, shared-folder setup and recovery, team decisions across independent devices, canonical navigation, project search, legacy links, record drawers, resumed uploads, and identical downloaded bytes. The glass journey also tests restoring a project, a separately deleted record, and a draft blocked by the project's deletion. It uses a temporary directory junction to disconnect only the originating profile. API tests cover upgrade, archived items, collisions, and replay after a service restart.

Reports, key-surface screenshots (1440×1000 and 390×844), service logs and failure traces are written to ignored web/test-results and web/playwright-report. CI attempts to upload this evidence even when the browser check fails. Compare affected screens against the [approved UI references](UI.md#approved-design-direction) at matching states and viewports. Intentional reference updates require accepted UI changes because rendering varies by environment.

Run npm test for rendered/API-fake interactions; it uses at most two workers. Preserve the first failure log and only repeat affected checks after changes. The browser runner uses one worker and no automatic retries. These checks do not accept company two-computer/SMB deployment or replace the existing package/load checks. Business sample-data generators for developer acceptance remain local.

Historical calendar and sign-in demos are available in [Git history](https://github.com/yongkang2/STLA-TDM/tree/842e24c529e5438eab5fbf4a4398dea1bdb9a0ee/prototype).

## Replacing an interface

Use this procedure when a design replaces an existing interface, changes navigation, or retires browser workflows. The PRD owns product scope; UI.md owns appearance, interaction and route behavior. Keep those meanings at their existing owners.

### Resolve the change before splitting tasks

Record the following in the specification and link to the relevant owning pages:

- Authority: specification, selected prototype variant and immutable commit.
- Supersedes: the exact earlier clauses and decisions this change replaces.
- Protected contracts: name the account, permission, data, publication and recovery behavior that remains.
- Disposition: for every affected capability, choose Add, Replace, Remove or Retain and complete the table below. An empty cell is an unresolved decision.

| Capability / disposition | New UI entry or none | Old URL resolution | API / receipt behavior | Historical data and pending work | Evidence |
| --- | --- | --- | --- | --- | --- |
| Example: remove workbook UI | None | Project ledger | Retained | Imported records remain readable | Rendered absence + legacy URL + API regression |

Resolve conflicts between the selected design and a retained feature before implementing that feature. A statement such as "preserve existing behavior" must identify its layer; preserving data or service operations does not require preserving their former browser screens. The current disposition is owned by the [PRD](PRD.md#workspace-replacement-baseline), not by this example.

### Give every task a migration boundary

Each UI task identifies the entries it replaces, removed components and locale keys, old links it resolves, shared mechanisms it reuses, and its evidence. Reuse stable upload, retry, authorization and publishing behavior behind the new presentation. Treat unfinished transfers and offline work as user-visible responsibilities even when a published-item list is replaced.

The task graph includes an integration closeout task blocked by every affected UI slice. Its completion criteria are:

1. Every disposition row has evidence for the new surface and the removed surface.
2. All navigation, toolbar and direct legacy-URL paths reach the new experience.
3. A representative old project and unfinished operation survive through that experience.
4. The real-browser desktop/narrow checks, documentation reconciliation and local developer acceptance are recorded.

Company equipment/SMB deployment acceptance is a separate task with its own environment and blockers. A deployment exception does not mark an untested local UI case as passed.

For cross-session replacements, keep one handoff note in the operator workspace or authorized issue. Link the authority, disposition and protected contracts. Record branch, worktree, verified commit, evidence, open checks, decisions, next action and PR authorization. Recheck those facts on resume.

### Verify both sides of the replacement

Extend the existing tests instead of introducing a second product implementation:

- Rendered app tests assert the complete expected navigation and action menus, one project search, obsolete controls absent, both locales and administrator/member behavior.
- Direct legacy URLs are tested for their destination and the absence of the former screen. Keep their resolver while retiring their UI.
- Public HTTP/storage tests cover real legacy records, archived reads/downloads, ordinary-name collisions, immutable failed publication candidates and same-ID transfer recovery. Keep the existing fixtures in RecordOriginalsTests and the rendered Resources tests.
- The integrated browser check uses the real local service and an isolated temporary profile/share. It exercises navigation, record/file links, download bytes and persisted upload recovery, and captures the key surfaces at 1440 and 390 CSS px.

Use explicit route/control assertions for mechanical constraints. Human judgement concerns design intent, visual hierarchy and whether the selected design is the right product experience; additional approval stages are not part of this procedure.

For developer acceptance, identify the source and compare desktop and narrow [browser captures](#workspace-regression-check) against the approved references. Include failures and outstanding checks.

## Issue tracker

Issues and feature specifications belong in `yongkang2/STLA-TDM`. Target that repository explicitly when using GitHub tools, especially from a fork or outside this clone. Create or change issues only within the task's authorization.

Use GitHub's native sub-issues and issue dependencies for task structure and blocking. An open blocker keeps a task blocked. The triage labels are `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`; choosing a label requires interpreting the request. PRs are not a feature-request surface.

Use the installed tool's help for command syntax. For multiline bodies, supply a UTF-8 file to `--body-file`. Explicitly invoked external Skills use this repository's tracker and the [PRD glossary](PRD.md#glossary).

Interface specifications and child tasks use the [replacement procedure](#replacing-an-interface). Delivery and PR authorization follow the [GitHub workflow](#github-workflow).
