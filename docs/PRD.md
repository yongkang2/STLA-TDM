# STLA-TDM Product Requirements Document

The current glass workspace builds on the navigation and storage contracts from [specification #61](https://github.com/yongkang2/STLA-TDM/issues/61), implemented as version 1.0.0. [Current status](README.md#current-status) distinguishes implementation evidence from company acceptance.

## Workspace replacement baseline

Specification #61 superseded the UI clauses of #45 and its slices #46–#56. The [replacement procedure](agents/ui-replacement.md) defines how the glass workspace replaces parts of that baseline.

| Capability / disposition | Current UI | Old links | Service and data contract |
| --- | --- | --- | --- |
| Workspace navigation / Replace | Overview and project records/files; one project search | Resolve through the [canonical UI map](UX-CONTRACT.md#canonical-ui-map) | Existing project/record identities remain |
| Category/test navigation and import pages / Remove | None | Resolve into the project ledger or record drawer | Categories, imports, receipts and historical fields remain supported |
| Other retired controls / Remove | None; [release notes](product/release-1.0.0.md) list each removed feature | Preserve applicable record/file targets, not former screens | Retain endpoints, replay, original bytes and history |
| Original-file browsing / Replace | Deterministic Test data folder and record backlinks | Former originals links resolve to the new folder or record | Placement is projected; pending uploads resume with the same ID |
| Recycle and restore | Approved administrators move projects and individual records to the recycle bin and restore them | Active links stop resolving while the corresponding item is in the bin | Preserve IDs, record history, original bytes and placements. Independently deleted records require separate restoration. Pending drafts from a recycled project stay on their originating computer until retry after restoration. |
| Accounts, approval, shared storage, sync and recovery / Retain | Existing protected flows; settings entries follow UX-CONTRACT | Existing protected routes | No identity, lock, storage or recovery contract change |

Evidence is owned by the rendered app/Resources tests, public API upgrade cases, and [browser/acceptance procedures](guides/run-and-release.md#workspace-regression-check). Reconcile this table and those tests when a later specification changes a row.

## 1. Product Positioning

STLA-TDM lets a calibration team register, find, organize and retrieve test records and original project materials. Each Windows computer runs a local application. Accounts and pending drafts stay local; the approved SMB share holds team data and originals. A project contains a ledger and nested project folders. Each ledger row is one Test record (一笔数据); repeated names or vehicles create independent entries.

## 2. Core Features

| Feature | Requirement | Acceptance |
| --- | --- | --- |
| Accounts and devices | Preserve sign-in, registration, remember login, approval and revocation. | AC01, AC02 |
| Overview | Full month calendar, keyboard day navigation, daily activity, project filter and project cards with description, counts and last update. | AC03, AC07, AC17 |
| Projects | Approved members can create projects with an optional description from the sidebar or Overview. The description appears on the project page and Overview card. Administrators can rename a project with a version check. Archived projects remain listed. Project pages offer Test records, Project files and one unified search. | AC03 |
| Test records | Only vehicle identifier and test name required; save without files, supplement later. Expose validity filter and server paging. | AC04, AC07 |
| Editing and validity | Any approved member edits basic information; only the submitter judges validity. Record history shows operator, time and before/after values. | AC05, AC12, AC13 |
| Project files | Browse nested folders; create/rename folders, upload, move files and download. Originals link to their record. | AC08, AC11 |
| Test data folder | One deterministic root folder per project. Unplaced record originals appear here without storage migration. Rename permitted; move, archive and nesting of this folder refused. | AC08, AC13 |
| Project search | Search vehicle identifier, test name and file name; show grouped results in the page. | AC07 |
| Offline work | Preserve local drafts, recovery, retry identities, sync and lock handling. | AC10 |
| Languages | Simplified Chinese and English, preserving inputs and view position. | AC17 |

Excel import/export, consistency checking, advanced ledger filters, withdrawal, folder moves, organization history, category/test navigation, favorites, recent projects and project management are not offered from 1.0.0. The server retains historical operations and endpoints; see [release notes](product/release-1.0.0.md).

## 3. User Workflows

### 3.1 Registering and Uploading After a Test

Open a project, choose New record and enter vehicle identifier and test name. Optional fields may stay blank. Save shows whether the record is published or saved on this computer. Reopen the record drawer to upload files, folders or archives. Approved members edit basic data; the submitting member judges pending/valid/invalid. The History tab shows registrations, edits, validity and uploads, including historical withdrawals.

Closing a record form with unsaved changes offers a choice to continue editing or discard. Approved administrators can move a project or a published record to the recycle bin. The administrator opens the bin from Settings to restore an item. A deleted project must be restored before any of its independently deleted records. The bin supports restoration and retains original files.

### 3.3 Uploading and Browsing Project Files

Choose Project files, select a folder and upload materials. Create nested subfolders, rename the current folder, or use a file's Move to… and Download menu. Moving an original retains its owning record and original bytes. Record uploads first appear in Test data until placed elsewhere. Existing projects gain that folder on the first online writable Project files open. Archived projects are readable/downloadable and offer no writes.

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
| Concurrency and consistency | Tests with the same date or name each have an independent record identifier. Concurrent supplementary uploads are confirmed separately; edit conflicts must prompt for resolution; same-name uploads prompt and keep the already-saved original. Keep stable object identities and record-file associations through folder renaming and moves. Logical moves preserve original physical paths under the [files contract](architecture/files.md#folder-and-material-organization). |
| Shared writes and retries | Publishing takes a short exclusive lock per project; file transfer, verification, and local index refresh happen outside the lock. Lock busy, disconnection, revoked permission, and version conflict are reported separately. After the shared drive recovers, online clients can take over determinable pending-publish items without the original uploader coming online. |
| Directories and permissions | Chinese characters, spaces, and original file names that comply with Windows rules are supported. The local service runs under the current Windows identity. Device approval, uploader withdrawal, and auditing are enforced by the program; direct access to the shared directory is governed by SMB/NTFS permissions. Before go-live, IT confirms whether the existing shared paths and permissions satisfy AC16. |
| Data scale | Capacity acceptance should use a sample of at least 500 test records, covering paginated filtering and attachment indexes. Estimating 500 test records with two packages of about 100 MB each, archives take about 100 GB; actual capacity must also account for files in uploaded directories and project materials. |
| Retention and recovery | Published content remains viewable after archiving. Shared-drive backups cover the ledger, originals, control directories, and permissions together, and restores are verified in a separate directory. Registrations not yet synced are kept in the local data directory. |

## 5. Shared Drive Directory Structure

The team selects a new empty shared root. Each project contains a ledger and project materials. The following is a logical view used to explain the business scope. The [files contract](architecture/files.md) defines physical filing and logical moves; [shared publishing](architecture/sync.md) defines the control directories and publish protocol.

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

See [product acceptance](product/acceptance.md#7-first-release-acceptance-criteria). Retired IDs are kept without renumbering; mixed IDs apply only to the remaining UI. Server regression tests still cover retained endpoint and replay behavior.

## 8. Open Decisions and Deferred Features

Progress dashboards, planning and automated reports remain deferred. Company two-computer/SMB, endpoint policy, permissions, backup/restore and full-load acceptance are outside #61's completion scope. They remain deployment acceptance requirements.
