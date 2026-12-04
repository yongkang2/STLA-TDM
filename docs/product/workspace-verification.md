# Project workspace verification

## PR #71 review fixes (2026-12-04)

The `fix/prototype-a-review` worktree starts at `983d4da` and includes integration documentation update `79d8f84`. Review regressions use the public multi-client HTTP API and the rendered application with its existing fake API.

- The complete backend run passed **272 tests, 0 failures, 0 skipped** on local Windows with .NET SDK 10.0.404 and independent temporary profiles/local simulated shares. New API cases cover archived legacy reads/download bytes without a folder receipt and concurrent collision backfill preserving ordinary folders. The subsequently extended retained-directory/poisoned-candidate case also passed in the progress-logged run; that complete repeat was still running when this record was written.
- The complete rendered suite passed **103 tests in 12 files** with `npm test -- --reporter=dot --maxWorkers=2`. The initial default-worker run had eight async rendering/wait failures and one worker-start timeout; its log is retained. Test assertions and time limits were unchanged. After the final generated-default-name localization and empty recovery refinements, all **9 Project files rendered cases** passed; lint, TypeScript project check and production build passed again. The existing large-bundle and jsdom `<search>` warnings remain.
- Persisted failed/staging folder uploads can be resumed under their original upload ID from All project files or the folder. Published rows retain the prototype A table; empty recovery sections are suppressed. Default and automatically numbered Test data labels, including destination ancestors, share identity-aware localization; custom names remain unchanged.

Local machine-readable logs and the red/green command record are in the operator workspace `outputs/review-71/`. Integrated Edge verification and developer acceptance are pending in the parent task. No company two-computer/SMB acceptance was performed. The existing PR remains draft; no main merge is authorized.

## Prototype A / 1.0.0 verification (2026-12-03)

The `feature/prototype-a-workspace` integration branch implements #61–#68 on the glossary baseline `21e1f93`; backend slice `db64f4b` adds the deterministic Test data folder and its integration coverage. The PR diff identifies the complete delivered source. The older sections below record historical 0.22.0 evidence, not the current UI.

- Local Windows, .NET SDK 10.0.404; API clients use independent temporary profiles and a local directory simulating a share. Complete backend suite: **270 passed, 0 failed, 0 skipped**. New HTTP cases cover new/old project folder creation, concurrent/repeated opens, one receipt, rename, original listing/ownership, collision checks, refused moves/archiving and identical downloaded bytes. Existing core, import/export, withdrawal, organization, search, overview, recovery and sync API regressions remain green. Existing fixtures were updated only where the extra default-folder receipt changes counts or collides with a fixture name.
- Frontend lint, TypeScript/project build and production build passed. Complete rendered suite: **99 passed, 0 failed**. Removed browser workflows and their UI-only parsers/tests were retired; replacement tests cover the shell/settings by role, archived read-only state, legacy links, project segments, folder tree/actions, search debounce/IME/abort and both locales. Record edit tests verify hidden historical values survive edits. The existing large-bundle warning remains.
- Installed Edge against the real integrated service at loopback port 5191 with an isolated profile and local simulated share: new account registration/sign-in, shared-folder setup and initial team creation; project creation; two-field record registration; upload; project search; download; submitter validity; edit; and record History. The downloaded 41-byte acceptance file matched its source SHA-256 `208CF1D1F9769E335A2D83F9032DC9F86B3F1E1632BC47B4F24BAA168E589257`.
- Edge checked 1440×1000 and 390×844, Chinese and English, folder/record backlinks, calendar and project cards. Document widths were 1440 and 390 respectively, with horizontal scrolling confined to tables. Under emulated reduced motion, calendar arrows, project disclosure, account menu, navigation Escape/focus restoration and project radio segments worked. A menu was allowed to close before testing the enclosing drawer; the native radio state was checked after the route rendered. The final loaded Overview reported zero browser errors or warnings; initial unauthenticated favicon requests produced unrelated 401/404 resource messages.
- [Desktop Overview](../assets/workspace-1.0-overview.png) and [English mobile Project files](../assets/workspace-1.0-files-mobile.png) show the integrated application with synthetic acceptance data. Additional local screenshots and machine-readable test results stay in the operator chat workspace. No sample-data generator is committed.

Company two-computer/SMB, endpoint policy, effective permissions, backup/restore, real deployment upgrades and full company load acceptance were not performed and are outside #61. Remember-login restart behavior was not repeated in this browser run; its protected automated suites passed. The PR remains a draft for another collaborator; no author-side approval or main merge is authorized.


## Scope and disposition (2026-12-03)

The operator requested resolution of specification [#45](https://github.com/yongkang2/STLA-TDM/issues/45) and acceptance task [#56](https://github.com/yongkang2/STLA-TDM/issues/56), explicitly permitting acceptance unavailable locally to be skipped. This overrides #56's requirement to keep the task open until company equipment is available. Skipped checks are not passes and do not establish deployment readiness.

Implementation slices #46–#55 were delivered in [PR #57](https://github.com/yongkang2/STLA-TDM/pull/57). Integration follow-ups were delivered in [PR #59](https://github.com/yongkang2/STLA-TDM/pull/59), merged as `dab6c0de5cfe78531c2cf58794b4349629949592` after its CI passed. The operator explicitly authorized a one-time waiver of collaborator approval for PRs #59 and #60, conditional on passing CI. This waiver is not a collaborator approval and does not change the repository's default review policy.

## Identified baseline and checks

- Source: `5328fbcc645ccd752d5281b5b003b6abab7b21a5` (`main`, version `0.22.0`).
- Environment: one local Windows computer, Node.js `24.21.0`, .NET SDK `10.0.404`, independent temporary application profiles and local directories simulating a shared drive. API test clients have separate identities/profiles, not separate physical computers.
- Fresh full backend run: `dotnet test StlaTdm.slnx` — **265 passed, 0 failed, 0 skipped**. TRX: local workspace `outputs/issue-56-acceptance/backend/local-acceptance.trx`.
- Fresh frontend run: `npm test` — **164 passed in 18 files**. JSON: local workspace `outputs/issue-56-acceptance/frontend.json`. `npm run lint` and `npm run build` passed. The existing large-bundle build warning remains.
- [Baseline CI run](https://github.com/yongkang2/STLA-TDM/actions/runs/47050752933) succeeded, including package and scaled local load checks. This is not the company load acceptance.
- Fresh installed Edge session against the real baseline application on isolated loopback port 5896 verified sign-in with Remember login selected, the calendar overview, a project card opening its ledger, the create-project action with the project group collapsed, and saving with only short vehicle identifier `A1` and a test name. The UI reported published, showed one pending record, empty optional fields and zero attachments. This run did not test persistent login after a browser restart.

## S01–S15 evidence map

The table separates automated API/storage evidence, rendered application tests and actual browser evidence. Test files are executable evidence for the named cases; their passing result does not imply every broader manual scenario has been accepted.

| Scenario | Local evidence and observed outcome | Remaining boundary |
| --- | --- | --- |
| S01 Direct registration | [ExperimentTests](../../tests/Api.Tests/ExperimentTests.cs) verifies two-field registration and a second approved client's read. Fresh Edge save published one pending record without files. | Company cross-computer visibility skipped. |
| S02 Multiple captures | ExperimentTests verifies distinct IDs for repeated values and no extra entry on retry. | Company concurrency skipped. |
| S03 Optional conditions | ExperimentTests verifies blank optional fields, short identifiers and supplied/trimmed values. Fresh browser save left optional fields empty. | No additional company check. |
| S04 Ownership/edits | ExperimentTests verifies collaborative basic edits, immutable submitter, rejected unauthorized judgments and stale writes preserving state. | Company account/permission setup skipped. |
| S05 History | ExperimentTests and [FolderOrganizationTests](../../tests/Api.Tests/FolderOrganizationTests.cs) verify record field/validity and organization history. | Record upload/withdrawal history needs PR #59; do not count baseline tests as complete history acceptance. |
| S06 Save/upload later | [RecordOriginalsTests](../../tests/Api.Tests/RecordOriginalsTests.cs) verifies later archive/folder upload, nested/empty directories, identity, uploader and downloaded bytes. | Company browser folder-upload/interruption checks skipped. |
| S07 One association | RecordOriginalsTests verifies the two browsing routes, shared item identity, counts, withdrawal and original retention. | Logical placement of linked originals is completed by PR #59 and requires that build. |
| S08 Ordinary materials | FolderOrganizationTests and [CatalogTests](../../tests/Api.Tests/CatalogTests.cs) verify nested folders, rename/move, retained bytes, history and rejected invalid/conflicting destinations. | Actual SMB move/exclusive-write semantics skipped. |
| S09 Scoped search | [SearchTests](../../tests/Api.Tests/SearchTests.cs) verifies vehicle/name/file matches, separate project scope, grouping, pagination and withdrawn-file exclusion. | Combined linked-original placement/search follows PR #59. |
| S10 Overview/navigation | [OverviewTests](../../tests/Api.Tests/OverviewTests.cs) and [rendered overview tests](../../web/src/features/overview/Overview.test.tsx) cover real activity, dates, project filters, calendar keys, branding and project disclosure. Fresh Edge confirms the calendar, project card and collapsed-group create action. | Header links and the upload/activity interaction are fixed in PR #59. |
| S11 Drawers/language | [Rendered ledger tests](../../web/src/features/experiments/Experiments.test.tsx) cover locale, stable links, form/error/conflict retention and returning to filtered context. | In-drawer language access and 390px toolbar layout are fixed in PR #59; baseline is not a full responsive pass. |
| S12 Compatibility/recovery | ExperimentTests, [RecoveryTests](../../tests/Api.Tests/RecoveryTests.cs) and [RegistrationRecoveryTests](../../tests/Api.Tests/RegistrationRecoveryTests.cs) cover legacy records/IDs/drafts, restart, safe migration and preserved source databases. | Representative release-to-release company upgrade skipped. |
| S13 Excel adaptation | ExperimentTests and [ProjectImport tests](https://github.com/yongkang2/STLA-TDM/blob/5328fbcc645ccd752d5281b5b003b6abab7b21a5/web/src/features/experiments/import/ProjectImport.test.tsx) verify required fields, repeated rows, preview/correction/skip, retry and explicit validity review with color evidence. | No company workbook imported in this run. |
| S14 Foundation | Full suite includes identity, team approval/revocation, uploader/admin withdrawal, sync, snapshot, cache, commit-log, conflict and retry cases. | The intervening-edit recovery race is fixed in PR #59; company backup/restore and full load remain untested. |
| S15 Deployment | **Skipped by the operator's instruction.** | Two company computers, real SMB/NTFS permissions, endpoint policy/firewall, company-standard browser, 50-client/100-GB load, backup/restore and real package upgrade were not accepted. |

## Follow-up evidence

PR #59 identifies source `7fc7bb45c5da27834efe5a873d53963df207ad32` and records its separate local API, rendered UI and real Edge results, including original placement/download hashes, legacy access, restored history, narrow layout and retained inputs during language switching. Its [final CI run](https://github.com/yongkang2/STLA-TDM/actions/runs/47052720410) passed build, package and load-smoke before merge. The follow-up gaps called out in the baseline table above are addressed by that merged source. These results belong to that source, not to the baseline run above. Do not infer company deployment acceptance from either source.

The [product acceptance procedures](acceptance.md) remain the source of pass criteria. A later deployment can run the skipped scenarios and attach new evidence without rewriting these historical results.
