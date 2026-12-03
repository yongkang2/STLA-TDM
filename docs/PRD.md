# STLA-TDM Product Requirements Document

Requirements baseline reviewed on 2026-12-01 and refined by [specification #45](https://github.com/yongkang2/STLA-TDM/issues/45). This document owns business scope, workflows, fields, permissions, and unresolved product decisions. [Current status](README.md#current-status) records implementation and verification limits; [product acceptance](product/acceptance.md) defines the pass criteria.

## 1. Product Positioning

STLA-TDM serves a calibration team of about 50 people. The current shared-folder and Excel workflow makes files difficult to browse, registrations easy to omit or enter incorrectly, changes hard to trace, and loosely organized folders difficult to search. The product provides a clear, visually polished frontend for registering, finding, uploading, and downloading test data and other project materials.

A **project**, such as `STLA_m`, is a named space containing a test-data ledger and related files, including ECU coding, tutorials, and test materials. A team starts with a new empty shared folder and adds data through the program. The program stores uploaded originals on the share and associates them with their registration or project folder.

Each ledger row is one **test record**, representing one data entry (一笔数据). A test can produce several entries across dates. Its name is entered on each record and can repeat. Each entry can have several files or archives. Vehicle, battery configuration, and Comment describe the entry's conditions, including calibration changes. See the [glossary](GLOSSARY.md).

The project has independent registration and project-file entry points. Engineers can save a record before uploading its data, then supplement it later. Project folders can be named and nested as needed. Unified project search covers registrations and materials by vehicle identifier, test name, or file name, alongside folder browsing.

The product covers business workflows and business-page UI/UX. Existing account sign-in and registration, device approval, local storage, sync, and locking mechanisms retain their current contracts. The ledger is the preliminary default project view. The interaction contract defines navigation and behavior; remaining visual decisions are listed in Section 8. Progress dashboards and template-based automated reports are deferred until their requirements are clarified.

## 2. Core Features

Acceptance IDs refer to [First Release Acceptance Criteria](#7-first-release-acceptance-criteria). These are product requirements. Implementation scope and company acceptance limits are recorded in the [project entry](README.md#current-status).

| Feature | Requirement | Acceptance ID |
| --- | --- | --- |
| Local account and device | Keep existing password sign-in, remember login, sign-out, and member/device approval. | AC01, AC02, [upgrade and lock acceptance](product/acceptance.md#72-package-upgrade-and-shared-lock-acceptance) |
| Project workspace | Approved team members can access a project's ledger and materials. Registration and ordinary file browsing have independent entry points. | AC02, AC03, AC08 |
| Direct registration | Add one entry directly to the project's ledger. Vehicle identifier and test name are the only required user-entered fields. Save without attachments or upload immediately, with later supplements supported. | AC04, AC05 |
| Validity | Each entry has pending, valid, or invalid status. Only the record's submitting member can change validity. | AC05 |
| Editing and traceability | All team members can edit basic record information. Show who changed each field, when, and its previous and new values. Preserve registration, upload, and withdrawal history. | AC05, AC09, AC13 |
| Project files | Create folders and nested subfolders, upload ordinary materials, browse, and download. All team members can create and rename folders and move folders and materials, with an operation history of operator, time, and old and new locations. Record originals appear in a "Test record originals" view that shares the record's single upload association; approved members can place them in project folders and move them again without changing the owning record or physical originals. | AC03, AC08, AC13 |
| Unified project search | Search registrations and materials by vehicle identifier, test name, or file name. Results lead to the corresponding record or file. Keep folder browsing available. | AC07 |
| Original data upload | Select local files, archives, or complete folders in the program. Preserve original names and internal hierarchy. The program associates record uploads with that entry automatically. | AC04, AC10, AC11 |
| Withdrawal | Keep the existing uploader/administrator withdrawal rule and original retention policy. Log uploader, withdrawer, and time. | AC09, AC16 |
| Excel import | Retain the existing preview, mapping, correction, and skip workflow, adapted to the project ledger and current required fields (test name and vehicle identifier). Row color is shown as evidence and never decides validity silently; unresolved validity is confirmed by the person before import. | AC06 |
| Offline registration | Keep existing approved-device local drafts and background sync. Upload original files after shared connectivity returns. | AC02, AC10, [upgrade and lock acceptance](product/acceptance.md#72-package-upgrade-and-shared-lock-acceptance) |
| Interface language | Retain Chinese/English switching, locale memory, component locale, accessible names, and preservation of entered data and navigation state. | AC17 |

## 3. User Workflows

First-time account registration, shared-folder setup, team creation or join request, and device approval follow the existing implementation. The first team member initializes the new empty share through the program. Other devices join that workspace through the existing approval flow.

### 3.1 Registering and Uploading After a Test

1. Open a project and choose its registration entry.
2. Enter vehicle identifier and test name. Add optional date, executing engineer, vehicle model, battery configuration, and Comment as needed.
3. Save the data entry. Its initial validity is pending. The program records the submitting member and registration time.
4. Upload local files, archives, or complete folders now, or reopen the record later to supplement them. The program stores and associates the uploaded data automatically.
5. Search or browse the ledger, open a record, and download its data. All team members can edit its basic information, and only its submitter can change validity. Open its history to trace changes.

Registration is available at project level. Reusing a test name adds another data entry. Ordinary project folder navigation is independent of record creation. Record attachments are accessible through project-file browsing as the same data, with access back to the associated registration. Stable attachment filing and record association follow the [files contract](architecture/files.md#record-originals-and-automatic-filing).

### 3.2 Bulk Record Creation via Excel

The existing import workflow remains a compatibility requirement. Adapt its destination to the project ledger, map vehicle identifier and test name, allow optional fields to remain empty, and preview, correct, or skip rows before creating records. Stable batch/row identities keep retries idempotent. Project-level import is implemented; its protocol and row-color handling are described in [ledger and import](architecture/records.md#project-import-and-row-color-evidence).

Historical Dataset text and links may be retained as source metadata. The reference Excel uses row color to indicate valid data, while uncolored rows can be invalid or pending. Because exact colors are not specified, the import shows each row's color as evidence, proposes colored rows without a validity text as valid, never marks uncolored rows invalid automatically, and asks the person to confirm every unresolved row. Imported historical links are source references. New originals enter the new shared folder through program uploads.

### 3.3 Uploading and Browsing Project Files

1. Open a project's file area, open a folder through the child-folder list or breadcrumb, and create a named folder at the root or within the current folder. Examples include ECU coding, tutorials, FIGHTER, and CHALLENGER. Folders support Chinese names, spaces, and nesting without a fixed category-depth limit.
2. Upload ordinary materials independently of test records, as original files or complete folders; the program records uploader/time and preserves original names, nested contents, and empty directories (drag the folder to include empty directories; the browser picker cannot report them).
3. Team members can rename folders and move materials between folders. Their history records the operator, time, and affected locations. (Implemented: #51.)
4. Use unified project search to find a file or related registration. File moves must preserve existing record associations and download access. (Implemented: #52.)

Acceptance for nested ordinary materials (issue #49): two approved local API clients create a project with no records, create nested folders, upload a document/image/archive or folder, and download identical bytes and a ZIP preserving nested/empty paths. Repeating completion after a lost answer returns the existing publication. An archived ancestor rejects new folders/uploads/publication while published originals stay downloadable; withdrawal and revocation still reject access. The rendered browser tests cover child navigation, naming, bilingual controls, dropped folder structure, and visible source-read failures. A real company-share run remains required by AC02/AC16.

### 3.4 Offline Field Registration

Keep the existing offline workflow. Approved devices save registrations and Comments locally with pending-sync status. On reconnection, permissions and versions are rechecked and each operation publishes once. Originals can then be uploaded. Retain drafts through restart, conflict, or revocation. A registration still waiting to sync can be corrected, and edits and validity judgements made offline queue in order; each waiting change shows whether it is waiting for the drive, a busy log, an unapproved computer, or a conflict needing attention. Drafts queued before an upgrade keep their IDs and publish once.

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
| Dataset and historical link | Optional source metadata retained by import and shown in record details. |

Blank date, vehicle model, and executor are stored as empty strings. Blank battery configuration, Comment, Dataset, and historical link are stored as null. Test names are trimmed and contain 1–200 characters. Registration does not apply prototype sample values.

| Operation | Permission |
| --- | --- |
| Register | Any approved team member can register, including on behalf of a colleague. |
| View and download | All approved team members. |
| Edit basic record information | All team members, with field-level before/after history. |
| Change validity | Only the submitting member of that record. The executing engineer field and administrator role grant no additional validity permission. |
| Create/rename project folders and move materials | All team members, with operation history. |
| Create projects | Keep the existing approved-member capability. |
| Project renaming/archiving and file withdrawal | Keep the existing administrator project maintenance and uploader/administrator withdrawal rules pending any separate change. Originals remain retained after withdrawal. |

## 7. First Release Acceptance Criteria

[Product acceptance](product/acceptance.md) owns AC01–AC17, performance and local-footprint criteria, package/lock cases, and PILOT01–PILOT07. Use its procedures to record the version, environment, expected result, actual result, and evidence. Company two-computer/SMB acceptance remains pending.



## 8. Open Decisions and Deferred Features

- Project selection on the left, registration/files entries above the main area, the default project ledger, right-hand record drawers, default ledger columns, and main-area grouped search results are confirmed in the UX contract. The workspace Overview with activity calendar and project cards is also confirmed. Exact layout dimensions, density, and file-browser interactions require further discussion.
- The Apple design guide and Stellantis website blue `#243882` are the approved business-page direction, recorded in [the visual specification](DESIGN.md#approved-design-direction). Light glass on navigation/toolbars with stable content backgrounds is confirmed as the prototype direction. Glass intensity, the overall light/dark palette, and component migration remain under discussion.
- Exact row-color codes remain unspecified; the import keeps them reviewable instead of mapping them.
- Progress dashboards and template-based automated reports are future work. Define their planning model, progress calculation, report templates, inputs, and generation timing before development.
