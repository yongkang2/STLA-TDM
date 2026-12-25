# STLA-TDM Product Requirements Document

The current glass workspace builds on the navigation and storage contracts from [specification #61](https://github.com/yongkang2/STLA-TDM/issues/61), implemented as version 1.0.0. [Current status](DEVELOPMENT.md#current-status) distinguishes implementation evidence from company acceptance.

## Workspace replacement baseline

Specification #61 superseded the UI clauses of #45 and its slices #46–#56. The [replacement procedure](DEVELOPMENT.md#replacing-an-interface) defines how the glass workspace replaces parts of that baseline.

| Capability / disposition | Current UI | Old links | Service and data contract |
| --- | --- | --- | --- |
| Workspace navigation / Replace | Overview and project records/files; one project search | Resolve through the [canonical UI map](UI.md#canonical-ui-map) | Existing project/record identities remain |
| Category/test navigation and import pages / Remove | None | Resolve into the project ledger or record drawer | Categories, imports, receipts and historical fields remain supported |
| Other retired controls / Remove | None; [release notes](#retired-ui-and-retained-contracts) list each removed feature | Preserve applicable record/file targets, not former screens | Retain endpoints, replay, original bytes and history |
| Original-file browsing / Replace | Deterministic Test data folder and record backlinks | Former originals links resolve to the new folder or record | Placement is projected; pending uploads resume with the same ID |
| Recycle and restore | Approved administrators move projects and individual records to the recycle bin and restore them | Active links stop resolving while the corresponding item is in the bin | Preserve IDs, record history, original bytes and placements. Independently deleted records require separate restoration. Pending drafts from a recycled project stay on their originating computer until retry after restoration. |
| Accounts, approval, shared storage, sync and recovery / Retain | Existing protected flows; settings entries follow the [UI contract](UI.md#interaction-contract) | Existing protected routes | No identity, lock, storage or recovery contract change |

Evidence is owned by the rendered app/Resources tests, public API upgrade cases, and [browser/acceptance procedures](DEVELOPMENT.md#workspace-regression-check). Reconcile this table and those tests when a later specification changes a row.

## 1. Product Positioning

STLA-TDM lets a calibration team register, find, organize and retrieve test records and original project materials. Each Windows computer runs a local application. Accounts and pending drafts stay local; the approved SMB share holds team data and originals. A project contains a ledger and nested project folders. Each ledger row is one Test record (一笔数据); repeated names or vehicles create independent entries.

## 2. Core Features

### Team membership

The team creator is an administrator. Applicants review an editable application name, defaulted from their local account, and the detected computer and Windows username. The application name is separate from the local account name. Administrators decline a request or explicitly select Create new member or Bind existing member. New members use the application name and default to the regular-member role. Administrators can choose the administrator role when creating a member. Binding retains the selected member's ID, roster name and role.

Online administrators can edit member names, nicknames, roles and enabled status, and revoke an individual device. A role change, disable or revoke must leave an enabled administrator with an approved device binding. Re-enabling retains the member's ID and restores access through still-approved devices. A revoked device can reapply. Known bindings of disabled or removed members cannot reapply. A different, unrecognized Windows profile or local account still requires the administrator to identify the applicant during approval.

Administrators can remove regular members with a reason and explicit confirmation. Removal hides the member from the active roster, revokes all their bindings, and retains their identity and experiment records. Existing experiments keep member IDs and display the current roster name. Nicknames are used in member management. Offline clients learn about access changes on reconnect and retain their local drafts. A queued change attributed to a known member can publish only under the same member ID.

| Feature | Requirement | Acceptance |
| --- | --- | --- |
| Accounts and devices | Preserve sign-in, registration, remember login, approval and revocation. | AC01, AC02 |
| Overview | Full month calendar with direct month and year selection, keyboard day navigation, daily activity, project filter and project cards with description, counts and last update. | AC03, AC07, AC17 |
| Projects | Approved members can create projects from the sidebar context menu or Overview with a required name, optional description and project icon. Online administrators can edit all three fields together on an active project with one version check. Existing projects default to the folder icon. Archived projects remain listed. Project pages offer Test records, Project files and one unified search. | AC03 |
| Test records | Only vehicle identifier and test name required; save without files, supplement later. Offer existing-value checklists in non-date data headings, date sorting and server paging. | AC04, AC07 |
| Editing and validity | Any approved member edits basic information; only the submitter judges validity. Record history shows operator, time and before/after values. | AC05, AC12, AC13 |
| Project files | Browse nested folders and manage them in the left pane. The right pane shows the selected folder's files or the project-wide file summary. Add files or drop onto a writable folder's file pane to upload. The summary requires a destination for Add files and prompts for a folder on drop. Move, download, retry and record links use the existing IDs and operations. | AC08, AC11 |
| Test data folder | One deterministic root folder per project, kept on disk for record originals and hidden in the interface. Move, archive and nesting of this folder refused. | AC08, AC13 |
| Project search | Search vehicle identifier, test name and file name; show grouped results in the page. | AC07 |
| Offline work | Preserve local drafts, recovery, retry identities, sync and lock handling. | AC10 |
| Recycle and restore | Online administrators recycle and restore projects and published records; permanent deletion is deferred. | AC18 |
| Languages | Simplified Chinese and English, preserving inputs and view position. | AC17 |

Excel import, withdrawal, organization history, category/test navigation and recent projects are not offered in the workspace. Excel ledger export, administrator consistency checking, independent ledger filters and local project favorites were introduced in 1.1.0; see [retired UI and retained contracts](#retired-ui-and-retained-contracts).

## 3. User Workflows

### 3.1 Registering and Uploading After a Test

Open a project, choose New record and enter vehicle identifier and test name. Optional fields may stay blank. Save shows whether the record is published or saved on this computer. Reopen the record drawer to upload files, folders or archives. Approved members edit basic data; the submitting member judges pending/valid/invalid. The History tab shows registrations, edits, validity and uploads, including historical withdrawals.

Closing a record form with unsaved changes offers a choice to continue editing or discard. Approved administrators can move a project or a published record to the recycle bin. The administrator opens the bin from Settings to restore an item. A deleted project must be restored before any of its independently deleted records. The bin supports restoration and retains original files.

### 3.3 Uploading and Browsing Project Files

Choose Project files, select a folder and upload materials. Create nested subfolders, rename the current folder, or use a file's Move to… and Download menu. Moving an original retains its owning record and original bytes. The Test data folder still exists on disk for record originals, but the interface hides it: Project files shows only user-placed materials, and record uploads stay with their record. Existing projects gain that folder on the first online writable Project files open. Archived projects are readable/downloadable and offer no writes.

### 3.4 Offline Field Registration

An approved device can save and edit local registrations while the share is unreachable. Existing sync publishes them after reconnecting with stable operation identities, permission/version rechecks and recovery. Original uploads require connectivity. The shared-folder settings retain check/change controls and sync status; the page shows a banner when unavailable.

## 4. Technical Requirements

STLA-TDM uses a local B/S (browser/server) architecture. React, TypeScript, and Ant Design provide the browser UI. The local web backend uses C# and ASP.NET Core 10 LTS, with Kestrel listening only on `127.0.0.1`. SQLite stores local accounts, offline drafts, pending-sync operations, and rebuildable query indexes. The company SMB shared drive stores the published team ledger and original files; published state is determined by verifiable project receipts.

| Aspect | Requirement |
| --- | --- |
| Deployment and reuse | Each engineer downloads a Windows release package that bundles the .NET runtime and page assets, and starts it locally. The browser UI can reuse common components from Vehicle Manager, and the backend follows its business flows for local accounts, team approval, and offline sync. STLA-TDM uses its own runtime identifier and local data directory, and archives by project under the selected shared directory. |
| Upgrade and data retention | Each Windows user always uses `%LOCALAPPDATA%\STLA-TDM\data`. After extracting a new program into a different directory, the existing account, device approval, workspace, and pending-sync operations remain in use. A still-valid "Remember login" in the same browser continues to work. If existing data cannot be recognized or a migration fails, a recovery entry is shown and the original data is preserved. |
| Record and original-file storage | The client syncs test records, permission-related information, and file indexes. Test originals and resource originals are stored in the corresponding shared-drive directories and read on demand when downloaded. Test filtering, file counts, and pagination are served from records and indexes. |
| File upload reliability | Files and directories are streamed directly to the shared drive, verified item by item, with progress shown. The first acceptance round uses ZIP and 7z files of about 100 MB and a complete folder containing empty subdirectories and many small files. Failed items can be retried after reselecting the source files; items that already succeeded remain available. |
| Concurrency and consistency | Tests with the same date or name each have an independent record identifier. Concurrent supplementary uploads are confirmed separately; edit conflicts must prompt for resolution; same-name uploads prompt and keep the already-saved original. Keep stable object identities and record-file associations through folder renaming and moves. Logical moves preserve original physical paths under the [files contract](architecture/records.md#folder-and-material-organization). |
| Shared writes and retries | Publishing takes a short exclusive lock per project; file transfer, verification, and local index refresh happen outside the lock. Lock busy, disconnection, revoked permission, and version conflict are reported separately. After the shared drive recovers, online clients can take over determinable pending-publish items without the original uploader coming online. |
| Directories and permissions | Chinese characters, spaces, and original file names that comply with Windows rules are supported. The local service runs under the current Windows identity. Device approval, uploader withdrawal, and auditing are enforced by the program; direct access to the shared directory is governed by SMB/NTFS permissions. Before go-live, IT confirms whether the existing shared paths and permissions satisfy AC16. |
| Data scale | Capacity acceptance should use a sample of at least 500 test records, covering paginated filtering and attachment indexes. Estimating 500 test records with two packages of about 100 MB each, archives take about 100 GB; actual capacity must also account for files in uploaded directories and project materials. |
| Retention and recovery | Published content remains viewable after archiving. Shared-drive backups cover the ledger, originals, control directories, and permissions together, and restores are verified in a separate directory. Registrations not yet synced are kept in the local data directory. |

## 5. Shared Drive Directory Structure

The team selects a new empty shared root. Each project contains a ledger and project materials. The following is a logical view used to explain the business scope. The [files contract](architecture/records.md#files-and-catalog) defines physical filing and logical moves; [shared publishing](architecture/sync.md) defines the control directories and publish protocol.

```text
Shared workspace
  STLA_m
    Test ledger
      Data entry A -> uploaded original files
      Data entry B -> uploaded original files
    Project files
      ECU_coding
        A version folder
      Tutorials
      FIGHTER
      CHALLENGER
```

Folder names and nesting are chosen by the team. Battery configuration is also an optional record field. Automatic filing uses stable record/upload identities; it requires no date-folder structure. Original files enter through the program, and record associations are established automatically. Direct Windows access continues to follow the company SMB/NTFS permissions.

## 6. Test Fields and Permissions

| Field | Entry rule |
| --- | --- |
| Vehicle identifier | Required. Trimmed and uppercased, 1–32 letters, digits, `.`, `_`, or `-`; short team identifiers such as `F1_051111` and full VINs are supported. |
| Test name | Required on each data entry. Names can repeat across records and dates. |
| Record date | Optional. Initially empty; a supplied date must be `yyyy-MM-dd`. Ledger order is date descending, then record ID. |
| Executing engineer | Optional. Initially empty; when supplied, identifies an active team member. Separate from the submitting member. |
| Vehicle model, HV battery configuration, Comment | Optional. Comment can describe changes to calibration and other conditions. |
| Validity | Pending, valid, or invalid. Initially pending, changed only by the submitting member. |
| Submitting member and registration time | Recorded automatically and retained through edits. |
| Files and folders | Optional at registration. Upload immediately or supplement later. A record can contain several files or archives. |
| Uploader, upload time, upload Comment | Recorded for each upload, with an optional Comment. |
| Dataset and historical link | Historical source metadata retained by the server; not offered as form fields in 1.0.0. |

Blank date, vehicle model, and executor are stored as empty strings. Blank battery configuration, Comment, Dataset, and historical link are stored as null. Test names are trimmed and contain 1–200 characters. Registration does not apply prototype sample values.

| Operation | Permission |
| --- | --- |
| Register | Any approved team member can register, including on behalf of a colleague. |
| View and download | All approved team members. |
| Edit basic record information | All team members, with field-level before/after history. |
| Change validity | Only the submitting member of that record. The executing engineer field and administrator role grant no additional validity permission. |
| Create/rename project folders and move materials | All approved team members; the server retains the operation audit. |
| Create projects | Keep the existing approved-member capability. |
| Archived data | Projects remain listed, readable and downloadable; all browser writes are disabled. Historical withdrawals keep their retained originals and audit. |

## 7. First Release Acceptance Criteria

See [product acceptance](ACCEPTANCE.md#7-first-release-acceptance-criteria). Retired IDs are kept without renumbering; mixed IDs apply only to the remaining UI. Server regression tests still cover retained endpoint and replay behavior.

## 8. Open Decisions and Deferred Features

Progress dashboards, planning and automated reports remain deferred. The [PILOT01–PILOT07 status table](ACCEPTANCE.md#pilot-candidate-status) records existing capabilities and deferred decisions; it is not a committed roadmap. Company two-computer/SMB, endpoint policy, permissions, backup/restore and full-load acceptance are outside #61's completion scope. They remain deployment acceptance requirements.

## Glossary

STLA-TDM organizes calibration records and their original data.

## Language

**Project**:
A named space containing a test-data ledger and related materials, including test data, ECU coding files, and tutorials. Its ledger registers individual **Test records** and associates them with their original data.
_Avoid_: Vehicle model, VIN

**Project folder**:
A user-named folder within a **Project** for organizing materials, independent of test registration. It may contain subfolders without a fixed category-depth limit; its logical location and stable original-file storage identity are separate. It can also contain a logical placement of a record original: the upload remains owned by its Test record and uses the same bytes and identity from either route.
_Avoid_: Test category, required battery taxonomy

**Test records (试验登记)**:
A **Project**'s ledger: the list of its **Test records**, where new entries are registered. Together with **Project files**, it is one of the project's two views.
_Avoid_: Test Ledger as a workspace-wide page, test registration as a separate object

**Project files (项目文件)**:
A **Project**'s materials, organized in **Project folders**. Together with **Test records**, it is one of the project's two views.
_Avoid_: Project Resources

**Test data folder (试验数据)**:
The **Project folder** that every **Project** has from the start, where a **Test record**'s uploaded originals are stored. The interface hides it from **Project files**, so originals are reached through their **Test record**.
_Avoid_: Record originals view, date folder

**Test category**:
A historical classification of **Tests**, with up to two levels, still carried by some older **Test records**. It is kept as record data only: nobody creates categories or browses by them.
_Avoid_: Battery configuration, required folder taxonomy, navigation tree

**Test**:
An activity named on **Test records**. The same test can produce multiple data entries across dates.

**Test record**:
One registered data entry (一笔数据) in a **Project**, with required vehicle identifier and test name, optional conditions and files, a **Submitting member**, and **Data validity**. A direct registration needs no category or test; optional fields left blank stay empty. Registering another data entry adds another record, and each entry may contain several files or archives.

**HV battery configuration**:
The high-voltage battery configuration associated with a **Test record**, recorded as a condition of that data entry. Changes to calibration or other conditions can be described in its Comment.

**Data validity**:
The judgment for an individual **Test record**, with three distinct states: pending, valid, and invalid. A newly registered entry starts as pending, and only its **Submitting member** can change its validity.

**Submitting member**:
The team member who creates a **Test record**, retained as its submission identity through later edits. The submitting member can differ from the optional executing engineer.

**Record history**:
The sequence of registration, field edits, **Data validity** changes, and file upload events for a **Test record**, identifying the operator and time and retaining field values before and after each edit. It is the only history people read; folder and file organization has no separate history view.
_Avoid_: Organization history, audit log

## Domain rules

STLA-TDM uses a single domain context.

## Before exploring or changing domain behavior

Read [the project glossary](#glossary) and use its terms in issues, code discussions, and tests. `docs/PRD.md#glossary` is the canonical glossary for all engineering skills, including skills whose default instructions refer to a root-level `GLOSSARY.md`.

Read decisions under `docs/adr/` that concern the task when that directory exists. Create an ADR there when a decision needs to be recorded. Surface conflicts with an existing ADR before changing the decision.

When domain-modeling resolves a term, update `docs/PRD.md#glossary`. Keep implementation details in [the architecture](ARCHITECTURE.md) and product requirements in [the PRD](#1-product-positioning). Feature specs belong in the [issue tracker](DEVELOPMENT.md#issue-tracker).

## Retired UI and retained contracts

| Removed UI | Replacement/adaptation |
| --- | --- |
| Global Test Ledger / Project Resources | Open a project, then Test records / Project files |
| Category tree, New category/subcategory/test, test-scoped ledger | One project ledger; legacy record links resolve into its drawer |
| Favorites and recent projects | Scrolling Projects list and Overview cards |
| Legacy archive and show-archived controls | Archived projects remain readable. Online administrators can edit active projects and use the recycle and restore controls. |
| Shell search, legacy ledger filters, file-area search | One project search for vehicle, test or file name. The independent ledger filter applies record criteria before pagination and also applies to Excel export. |
| Excel import and export | Excel export is available on the ledger toolbar with field selection, ordering, languages and local templates. Excel import has no workspace entry. |
| Vehicle model, Dataset and historical-link fields in record forms/details | None; existing values remain stored and are preserved when editing |
| Consistency check | Administrators can run a quick file-size check or a full content check for a selected project in Data maintenance. Both report issues and support cancellation. The same pane creates a local workspace ZIP and shows a reminder after seven days. This supplementary copy excludes file permissions and unsynced data. |
| Upload withdrawal | None; historical withdrawals remain in record history |
| Folder move | None; files still have Move to… |
| Organization-history panel | None; record history remains |
| Virtual record-originals view | Deterministic Test data folder plus record backlinks |
| Permanent shared-status control and top account controls | Settings gear, Shared drive pane and unavailable-drive banner |

The Test data folder is created through existing folder-create publication for new projects and backfilled on the first writable online Project files open for existing projects. Unplaced record originals are projected into it without changing storage or record ownership. The folder can be renamed through the API but not moved, nested or archived; the interface hides it. Ordinary materials may be uploaded there; collision checks include unplaced originals.

Account sign-in/registration, device approval, shared-folder setup/monitoring, roster and project locks, outbox, sync and recovery retain their contracts. Removed browser features' server endpoints, reducers, receipt formats and storage remain available. Company two-computer/SMB and deployment acceptance are outside this implementation scope.

The load simulation still calls the retained project experiment import API. Preserve its contract and receipt replay when retiring UI.
