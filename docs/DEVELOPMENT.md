# STLA-TDM Contribution Guide

This guide applies to the repository and all subdirectories. Read the [project entry and task map](../README.md) after this guide, then follow the relevant product, module, operation, or UI links. The root `AGENTS.md` gives agent-specific task triggers.

## Language Conventions

English comes first for everything in the repository and on GitHub. This applies to both collaborators and their agents.

| Item | Rule | Example |
| --- | --- | --- |
| Branch names | English, lowercase, hyphen-separated, with a type prefix such as `feature/`, `fix/`, or `docs/`. | `feature/language-switch` |
| Commit messages | English subject in the imperative mood that says what changed. Add the reason in the body when it is not obvious. | `docs: add language conventions` |
| Pull requests | Use an English title and body, following the [PR template](../.github/PULL_REQUEST_TEMPLATE.md). Format titles as `type(scope): imperative summary`; omit the scope when unnecessary. Common types are `feat`, `fix`, `docs`, `chore`, `test`, and `refactor`. Review comments are in English by default. | `feat(ui): add UI language switch` |
| Documentation | Write and update all documents in English. A short Chinese gloss in parentheses is fine where it prevents ambiguity, for example a literal UI label or a company-specific term. | `Sign in (登录)` |
| Code | Identifiers, comments, log messages, and error codes are in English. | `recordNotFound` |

The application itself is bilingual. Every user-visible string must exist in both Simplified Chinese (`zh-CN`) and English (`en-US`), and both locale files are updated in the same change. User data such as record names, VINs, file names, and comments is never translated. [Language switch requirement](PRD.md#2-core-features) · [Frontend conventions](ARCHITECTURE.md#frontend-development)

## GitHub Workflow

Each collaborator uses their own GitHub account, and each agent acts under its operator's identity. The workflow below applies to every change in this repository, including documentation and configuration.

1. **Branch from the latest `main`.** For every new task, run `git switch main` and `git pull --ff-only origin main`. Once in sync, create your own descriptive branch from that commit, for example `git switch --no-track -c feature/login-form origin/main` or `fix/header-bug`. When working in parallel, each person uses their own branch and working directory and keeps any existing uncommitted changes.
2. **Commit and push by logical change.** Each commit does one thing, and its message states what changed and why. Commit and push whenever a change can be reviewed on its own. Use `git push -u origin HEAD` for the first push to set up tracking, then `git push`.
3. **Prepare local acceptance before opening a PR.** After development and the relevant available local verification, record any environment-blocked checks for CI and generate a disposable batch of synthetic test data for changes that need application runtime acceptance. Cover the changed behavior's normal cases, empty states, and key failures. Use a separate local data directory and a simulated shared directory; keep existing accounts, business data, and company shares untouched. Give the developer launch and cleanup instructions, the data locations, and the expected results. For documentation-only or other changes that need no test data, explain why and provide the changed files for inspection instead. Keep the task branch without a PR while the developer checks the result. If changes are requested, implement them, re-verify, and refresh the acceptance data and instructions as needed.
4. **Create and merge the PR when instructed.** The developer's instruction to submit a PR (for example, "提交 PR") confirms acceptance and authorizes the agent to create a PR against `main`, wait for the complete automated acceptance in GitHub CI, merge, and perform post-merge cleanup without separate confirmations. Explain the purpose, actual verification results and environment, and developer acceptance in the PR. Skip human and AI review; no review approval is required. `main` still only accepts changes through PRs.
5. **Sync and verify before merging.** On the task branch, run `git fetch origin` and `git merge origin/main`. Resolve conflicts locally, re-verify, and push any new commits. Fix verification or CI failures and repeat the affected checks. If a fix or conflict resolution changes behavior already accepted by the developer, return to local acceptance and wait for a renewed instruction to submit the PR before merging. Before merging, run `git fetch origin` again, confirm that `git merge-base --is-ancestor origin/main '@{upstream}'` returns 0, and confirm that the relevant verification and all existing PR CI jobs have passed for the latest commit. If `main` moves again, repeat the sync and checks.
6. **Clean up the remote branch after merging.** Once the PR status is **Merged**, GitHub deletes the task branch automatically. If the remote branch still exists, the branch author confirms it still points to the PR's last commit and then deletes it. Both clones can clear stale references with `git fetch --prune origin`.

### Interface Replacement Checks

For a replacement of UI, navigation or browser workflows, follow the [replacement procedure](#replacing-an-interface). Record the design authority, superseded clauses and per-layer capability disposition before coding. Each slice owns its removed entries and old-link resolution; the integration task owns the complete user path and negative assertions. Keep company deployment acceptance separate from local completion.

Use the existing rendered/API checks and the [isolated workspace browser check](#workspace-regression-check). Provide the actual source, failure evidence, desktop/narrow screenshots and remaining checks for developer acceptance. This adds no human or AI review requirement to the workflow above.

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

The user's explicit request for the current task takes precedence. Before delivery, check the project entry, PRD, and architecture map for impact, then update affected owning pages and their navigation in the same change. Detailed references are loaded by task rather than read in full for every change.

| Document | Changes to keep in sync |
| --- | --- |
| [Project entry](../README.md) and [guides](#run-and-release) | Keep current scope and verification limits in the entry; update operational steps in the owning guide when running, configuration, release, or upgrade methods change. |
| [PRD](PRD.md) and [acceptance](ACCEPTANCE.md) | Update requirements, user flows, fields, and permissions in the PRD; keep procedures and pass criteria in acceptance. Performance cases specify load and measurement. |
| [Architecture map](ARCHITECTURE.md) and [module references](ARCHITECTURE.md#read-by-change) | Update the affected technical contract and reasons. Change the map only when module responsibilities or reading routes change. |
| [UX contract](UI.md#interaction-contract) and [visual specification](UI.md) | Keep interaction behavior and visual decisions at their respective source. |
| `AGENTS.md` and [ownership map](../README.md#documentation-ownership) | When documents move or split, update triggers, navigation, and every affected relative path/heading link; preserve acceptance IDs. |

Before delivery, run `node scripts/check-docs.mjs` from the repository root. CI runs the same check for local Markdown links, heading anchors, and acceptance IDs. Check affected commands, paths, configuration keys, and feature status manually. Distinguish designed, implemented, and accepted, update status with actual verification results, and note the verification environment, such as a local Windows machine, a simulated shared folder, or the company SMB share. When several documents are involved, check that conventions and links are consistent.

List the updated documents and verification results in the PR or delivery summary. If no update is needed, explain why in one sentence. For GitHub PRs, use the repository's documentation checklist. Purely internal changes only require documentation updates when they affect the conventions above.

## Run and release

Use this guide to develop, package, install, or upgrade STLA-TDM. For product scope and documentation navigation, start with the [project entry](../README.md).

## Engineering verification

The repository pins Node in [the version file](../.node-version) and the .NET SDK feature band in [global.json](../global.json). CI and release setup use these files. Run the environment check before starting work:

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-environment.ps1

GitHub CI is the authoritative complete automated acceptance gate for the exact PR head revision. Local and agent checks are fast feedback, not an additional requirement to duplicate the full CI suite. Run relevant checks locally when available; use the following full local verifier when a normal Windows environment is available or when diagnosing CI failures:

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify.ps1 -InstallDependencies

Omit the install switch for a faster local rerun using installed dependencies. The verifier reports pass, fail and skipped stages and returns nonzero if any automated stage is incomplete. The required CI jobs in [the CI workflow](../.github/workflows/ci.yml) are build (environment, documentation, dependency/lint checks, frontend tests and build, API tests, Chromium integration), package (self-contained executable and startup smoke), and load-smoke (isolated simulated-share load). All three must pass on the latest PR head before merge. Inspect actual job results; failed, cancelled, skipped, or missing jobs do not count as acceptance. An agent environment may block sockets, test-host communication or online restores: record the exact error and defer the affected automated checks to CI without weakening assertions. A real local failure must still be investigated. Do not claim full automated acceptance until CI passes. The verifier does not install SDKs, change global PATH, install the application, or target company data. Its package output is isolated under ignored artifacts/verify-*; retain needed evidence and remove completed generated output. Company SMB, dual-PC, endpoint policy, and human visual acceptance remain separate gates.

Do not revive retired features without an explicit product change, treat old code as intended requirements, weaken assertions to conceal regressions, or refactor unrelated modules. Record any accepted design/implementation disagreement and its acceptance IDs. Use the architecture task map to trace affected code and tests; run relevant checks during iteration and require the complete CI verification for integration.

For visual acceptance use the approved Glass prototype and existing browser captures at desktop/narrow sizes in both locales. Do not promote generated screenshots into approved pixel baselines without human approval. Keep unique failure evidence; do not retain duplicate generated logs, old packages, or scratch worktrees in the source tree. Features involving persisted state must exercise existing migration, replay, retry, permissions and recovery cases.

For local synthetic data, run the demo script with -Scenario Empty or -Scenario Standard (default); add -FromSource for a source build, otherwise it uses the installed executable. The root is unique by default; stop the printed process before deleting only that synthetic root. Use the [load harness](guides/load-simulation.md) for stress scenarios. Never point tests at business profiles or company shares.

For a multi-project local data set, choose `-Scenario MultiProject` or `-Scenario MultiProjectLarge` with a free port and a new root. These seed 12 projects with 30 registrations and 90 published files each, or 24 projects with 50 registrations and 250 published files each. Each registration receives an original. The generated `manifest.json` records completed projects, item counts and bytes. This local fixture provides small synthetic files and one 1 MiB file; representative large originals, nested directories and simultaneous client activity require separate load runs. The script prints the service PID and disposable root for cleanup.

With the synthetic service running, use `node scripts/measure-multi-project.cjs http://127.0.0.1:PORT ROOT` to verify counts and download hashes and record sequential Edge timings in `ROOT/measure-report.json`. This browser sample complements the concurrent load harness.

For a cross-client check, start the same source service with a second, new profile on another loopback port. Run `node scripts/measure-multi-client.cjs PRIMARY_URL PEER_URL ROOT`. It registers and approves a synthetic peer, checks a registration and its retry while an 8 MiB upload is in progress, and verifies the downloaded bytes. It also injects a folder read failure and checks that other files stay visible and retry targets the failed folder. It adds a registration, an upload and an empty folder to the first project. Run the read-only benchmark before this check or regenerate the fixture to restore the original counts.

## Run from source

Double-click `Create-Desktop-Shortcut.cmd` once to create the STLA-TDM development shortcut (STLA-TDM 开发版). The shortcut runs this checkout's `Start.cmd`. You can also double-click `Start.cmd` in the repository. After the frontend and API start, the launcher opens the browser and closes its console. Opening it again reuses the running preview. Closing the browser leaves the preview running. After finishing active work and transfers, double-click `Stop.cmd` to stop the frontend and backend and see the result.

If a previously working preview is unreachable, opening it again gives the API time to finish rebuilding. If the API has exited and released the profile, the launcher restarts the preview. A process still using the profile requires an explicit stop after active work finishes.

Save frontend edits to see them through Vite. `dotnet watch` applies backend edits and rebuilds or restarts when necessary. The preview uses the repository's .NET SDK and Node.js versions. It installs frontend dependencies on first use, after a lockfile change or when the expected tools are missing. Startup and update logs are in `artifacts/source-preview-logs`.

The browser normally opens `http://127.0.0.1:5184`. If another program occupies 5184, Vite selects the next free port. A different browser address has its own browser-local state. The API prefers 5183 and can use any available loopback port. The preview uses `%LOCALAPPDATA%\STLA-TDM` and its configured shared folder. If the installed app is using that profile, finish transfers and save work before confirming the switch. When switching from an earlier source preview, press Enter in its console to stop it. The repository's older `Install STLA-TDM.cmd` entry also opens the development preview. The preview keeps its .NET build files under `artifacts/source-preview-build` for reuse.

For isolated local acceptance, run `Start.cmd -ProfileDir C:\path\to\disposable-profile`. Optionally add `-NoBrowser` to print the URL without opening it. Stop it with `Stop.cmd -ProfileDir C:\path\to\disposable-profile`. Use a separate simulated share when exercising data flows.

For a manual start, run the following commands from the repository root, then open `http://127.0.0.1:5180`. For front-end development, run `npm run dev` in the `web` folder; it forwards `/api` to that local service. The manual start creates `profile.json`, `instance.lock`, and `data\` (`state.sqlite`, `keys`, `cache`, `backups`, `logs`) under `%LOCALAPPDATA%\STLA-TDM`. Starting a second instance with the same profile exits with code 2. To bind a custom data directory, set `STLA_TDM_DATA_DIR` to a local absolute path. UNC paths, mapped drives, and locations inside the program directory are rejected. If the path differs from the bound directory, the service refuses to start and leaves both directories unchanged.

```powershell
cd web; npm ci; npm run lint; npm test; npm run build; cd ..
dotnet run --project server
dotnet test StlaTdm.slnx
```

### Build and update the desktop app

For a packaged desktop build, run `scripts\install-desktop.ps1` from the repository. It builds and smoke-checks the source before updating the installed executable and desktop shortcut. The build log is `%TEMP%\STLA-TDM-install.log` and `.log.err`. The command file in a release ZIP installs its packaged executable.

## Get the Windows application

GitHub Releases offers two downloads, each with a `.sha256` file:

- `STLA-TDM.exe`: verify the hash, save the executable in a permanent local folder, and double-click it.
- `STLA-TDM-<version>-win-x64.zip`: contains the same `STLA-TDM.exe`, `Install STLA-TDM.cmd`, and `install-desktop.ps1`. Extract it and either double-click `Install STLA-TDM.cmd`, which installs the executable for the current Windows user as described above (without building) so the extracted folder can be deleted, or keep the folder and double-click `STLA-TDM.exe` directly.

GitHub Actions → Release package → Run workflow builds, checks and publishes the files. Re-running it for the same version replaces the assets.

After the new package is available at the team's approved distribution location, the release maintainer updates `<shared-folder>\.stla-tdm\latest-version.txt` with the exact `X.Y.Z` value from `Directory.Build.props`. This marker makes connected clients show the update notice; the release workflow does not write it. If a release is withdrawn, change the marker to the latest package that is still available, or remove it if no update should be advertised.

## Build the release package

Run `.\scripts\publish.ps1` from the repository root with the .NET 10 SDK and Node.js 24. It builds the pages and publishes a self-contained Windows x64 executable in `artifacts\STLA-TDM.exe`. It also creates `artifacts\STLA-TDM-<version>-win-x64.zip` containing the same executable with the desktop installer, and SHA-256 files for both downloads. The smoke check starts the executable from another directory with a throwaway profile and verifies the Windows GUI subsystem, version, web page and JavaScript, loopback-only listener, single-instance behavior, and data location. `-SkipWeb` uses an existing page build, and `-SkipSmokeTest` only builds. CI attempts to upload the executable, ZIP, and checksums with a 14-day retention period. The browser evidence, checked package, and load report uploads are optional. Check the upload step logs if an artifact is missing.

## Start and upgrade the installed application

1. On the company network, access the team shared folder confirmed by IT with your own Windows account. Double-click `STLA-TDM.exe` from its permanent local folder. It opens the default browser and creates or updates the **STLA-TDM** desktop shortcut when Windows permits it. If the shortcut is missing, right-click the executable and use **Send to → Desktop (create shortcut)**.
2. Open the local address shown by the launcher in a browser. Register a local account the first time, choose the team shared folder, and submit a device request. After an administrator approves it, you can enter the workspace. On a regular computer you can check "Remember login".
3. Open a project from Overview. In its ledger, register an entry with vehicle identifier and test name; other fields are optional. Once sync succeeds, another approved computer should find the record by VIN. When you need to add files, select the original files or folders.

Before go-live, verify access permissions, browser folder upload, concurrent submissions, and takeover after disconnection on actual company computers and a test share. After an administrator changes a display name, the original shared path still works. Historical withdrawals retain their existing download restriction and original-file retention. [Deployment prerequisites](architecture/identity.md#company-shared-drive-permissions-and-deployment-prerequisites) · [Acceptance criteria](PRD.md#7-first-release-acceptance-criteria)

Before using the glass recycle bin on a shared folder, stop older running clients and upgrade all client installations that use that folder. The first recycle operation raises the roster format to 2 and writes a receipt that older clients cannot replay. Older clients with cached approval may still show cached data locally. After activation, use a client that supports the new format to read and publish on the share.

The application runs in the background without a console window. Closing the browser leaves it running. Double-click the shortcut again to reopen the page. To stop the application before upgrading, finish active transfers and end `STLA-TDM.exe` in Task Manager. For the older release with a command window, close that window. Then launch the new executable from a permanent folder. Accounts, device identity, pending drafts, and the language preference are stored in the current Windows user's `%LOCALAPPDATA%\STLA-TDM\data`. The new package reuses this folder, and the originals stay on the share. Pending registrations with a test name that has never been published appear under that name in the original category for the account that saved them. [Upgrade acceptance](ACCEPTANCE.md#72-package-upgrade-and-shared-lock-acceptance)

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

Reports, key-surface screenshots (1440×1000 and 390×844), service logs and failure traces are written to ignored web/test-results and web/playwright-report. CI attempts to upload this evidence even when the browser check fails. Compare account and setup screens with the approved glass prototype, and the existing workspace with the accepted 1.0.0 references. Intentional reference updates require accepted UI changes because rendering varies by environment.

Run npm test for rendered/API-fake interactions; it uses at most two workers. Preserve the first failure log and only repeat affected checks after changes. The browser runner uses one worker and no automatic retries. These checks do not accept company two-computer/SMB deployment or replace the existing package/load checks. Business sample-data generators for developer acceptance remain local.

## Isolated prototypes

The selected calendar-first overview is a sample-data demonstration; see its [run/export guide](https://github.com/yongkang2/STLA-TDM/blob/842e24c529e5438eab5fbf4a4398dea1bdb9a0ee/prototype/overview/README.md). Production uses the application commands above.

### Sign-in HTML demo

The [login demo](https://github.com/yongkang2/STLA-TDM/blob/842e24c529e5438eab5fbf4a4398dea1bdb9a0ee/prototype/login.html) and its styles, font and star-trail script remain available in the historical revision for isolated sign-in reference. Round-one business prototype pages were removed in 1.0.0. Use the integrated application for records and files; see [workspace guide](guides/workspace.md) and [release notes](PRD.md#retired-ui-and-retained-contracts).

## Replacing an interface

Use this procedure when a design replaces an existing interface, changes navigation, or retires browser workflows. The PRD owns product scope; UI.md owns appearance, interaction and route behavior. Keep those meanings at their existing owners.

## Resolve the change before splitting tasks

Record the following in the specification and link to the relevant owning pages:

- Authority: specification, selected prototype variant and immutable commit.
- Supersedes: the exact earlier clauses and decisions this change replaces.
- Protected contracts: name the account, permission, data, publication and recovery behavior that remains.
- Disposition: for every affected capability, choose Add, Replace, Remove or Retain and complete the table below. An empty cell is an unresolved decision.

| Capability / disposition | New UI entry or none | Old URL resolution | API / receipt behavior | Historical data and pending work | Evidence |
| --- | --- | --- | --- | --- | --- |
| Example: remove workbook UI | None | Project ledger | Retained | Imported records remain readable | Rendered absence + legacy URL + API regression |

Resolve conflicts between the selected design and a retained feature before implementing that feature. A statement such as "preserve existing behavior" must identify its layer; preserving data or service operations does not require preserving their former browser screens. The current disposition is owned by the [PRD](PRD.md#workspace-replacement-baseline), not by this example.

## Give every task a migration boundary

Each UI task identifies the entries it replaces, removed components and locale keys, old links it resolves, shared mechanisms it reuses, and its evidence. Reuse stable upload, retry, authorization and publishing behavior behind the new presentation. Treat unfinished transfers and offline work as user-visible responsibilities even when a published-item list is replaced.

The task graph includes an integration closeout task blocked by every affected UI slice. Its completion criteria are:

1. Every disposition row has evidence for the new surface and the removed surface.
2. All navigation, toolbar and direct legacy-URL paths reach the new experience.
3. A representative old project and unfinished operation survive through that experience.
4. The real-browser desktop/narrow checks, documentation reconciliation and local developer acceptance are recorded.

Company equipment/SMB deployment acceptance is a separate task with its own environment and blockers. A deployment exception does not mark an untested local UI case as passed.

## Carry decisions across context boundaries

At task start, read explicitly invoked skills and the repository task pointers. For work spanning sessions, keep one short task note in the operator workspace or issue; refer to source documents instead of copying their bodies. Carry these fields:

~~~text
Authority / prototype commit:
Superseded clauses and disposition table:
Protected contracts and exclusions:
Branch / worktree / last verified commit:
Completed evidence and failed or pending checks:
Unresolved decisions / next action:
Latest developer acceptance and PR authorization:
~~~

Update it at integration and handoff boundaries. On resume, verify the current branch, working tree, owning specification and pending checks. A summary saying "tests passed" applies only to its recorded commit and is not completion of missing scope.

## Verify both sides of the replacement

Extend the existing tests instead of introducing a second product implementation:

- Rendered app tests assert the complete expected navigation and action menus, one project search, obsolete controls absent, both locales and administrator/member behavior.
- Direct legacy URLs are tested for their destination and the absence of the former screen. Keep their resolver while retiring their UI.
- Public HTTP/storage tests cover real legacy records, archived reads/downloads, ordinary-name collisions, immutable failed publication candidates and same-ID transfer recovery. Keep the existing fixtures in RecordOriginalsTests and the rendered Resources tests.
- The integrated browser check uses the real local service and an isolated temporary profile/share. It exercises navigation, record/file links, download bytes and persisted upload recovery, and captures the key surfaces at 1440 and 390 CSS px.

Use explicit route/control assertions for mechanical constraints. Human judgement concerns design intent, visual hierarchy and whether the selected design is the right product experience; additional approval stages are not part of this procedure.

## Visual evidence and delivery

Browser screenshots are evidence of the tested source, not automatic approval of a new design. Compare the generated desktop/narrow images with the selected prototype and accepted screenshots before recording acceptance. Update a visual reference only with an intentional, accepted UI change; a CI rerun cannot approve it.

Keep commands at their [run-guide owner](#workspace-regression-check). The browser runner owns its temporary service/profile/share and removes them on completion. Business sample-data generators used for developer acceptance remain in the operator workspace.

Run relevant checks once after the final change. Bound test workers on local machines; keep the original failure log and distinguish a functional failure from a test-runner startup failure. Re-run affected checks when a fix changes their input, and run a complete suite when integration or cross-cutting changes require it.

Keep secondary worktrees outside the main repository directory; never remove a registered worktree by deleting its directory. Verify its status, unique commits and ignored evidence before using Git worktree removal. Parallel worktrees use independent dependency directories. Check for an active installer before rebuilding dependencies; a junction to another worktree's node_modules makes npm ci destructive to that worktree's running checks. Leave processes owned by other tasks alone.

Verification records identify source, environment and an as-of status. Current acceptance/merge status belongs in the PR; label earlier pending statements as historical rather than presenting them as current status. Delivery follows the GitHub workflow above: developer local acceptance, instruction to submit the PR, existing CI, merge and cleanup.

## Issue tracker

Issues and feature specs live in GitHub Issues at `yongkang2/STLA-TDM`. Run `gh` from the repository root. Connected GitHub tools may perform the equivalent operations when available. Use the repository explicitly when working outside the clone.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. For multi-line bodies, write a temporary UTF-8 Markdown file and pass `--body-file <path>`.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (database id, as in **Blocking** below). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>` (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Count open blockers**: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by` (open blockers only; 0 means startable). `gh issue view <n> --json blockedBy` also lists closed blockers, so filter it: `--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: post the explanation with `gh issue comment <number> --body "..."`, then `gh issue close <number>`. On an already-closed issue, `gh issue close --comment` drops the comment and still exits 0.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

File issues only into the user's own repo. Never file into `mattpocock/skills` (the repo these skills come from) unless the user owns it. In a fork, `gh` can default to the upstream parent, so before the first `gh issue create` of a session, check the target with `gh repo view --json nameWithOwner` and confirm it with the user if it is not their repo.

## Replacement specifications and tasks

For changes to an existing UI, use the [replacement procedure](#replacing-an-interface). A specification names its authority and the exact clauses it supersedes, and accounts for Add/Replace/Remove/Retain decisions across UI, old links, APIs and stored/pending data.

Each child task declares which old entries it retires and which mechanisms it preserves. Add one integration closeout task blocked by all affected slices, with complete navigation, absence and upgrade evidence. Company equipment/SMB acceptance has a separate task and environment; skipping it does not waive locally executable UI criteria.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number>`, then `gh pr view <number> --comments` (off a TTY, `--comments` prints only the comments, not the body), and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (see **Count open blockers**, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.

## Triage labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.
