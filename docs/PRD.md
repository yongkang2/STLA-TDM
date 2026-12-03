# STLA-TDM Product Requirements Document

Requirements baseline reviewed on 2026-12-01. Confirmed business requirements below govern the planned adjustment. [Current implementation and gaps](ARCHITECTURE.md#current-implementation-and-required-adjustments) describe the existing application. Detailed UI/UX and the open decisions in Section 8 remain under discussion.

## Project Workspace Transition

[Specification #45](https://github.com/yongkang2/STLA-TDM/issues/45) supersedes the category-first target where the two differ. One test record is one independent project data entry, including repeated captures with the same vehicle/name/date. Direct registration (#47) is implemented: only vehicle identifier and test name are required, and an entry is registered in a project without a category or test. Its initial validity is always pending, and the submitting member and registration time are immutable. Optional-field normalization: the vehicle identifier is trimmed and uppercased and must be 1-32 characters of letters, digits, '.', '_' or '-' (short IDs and full VINs both qualify); the test name is trimmed, 1-200 characters. A blank date, vehicle model or executor is stored as empty (no prototype sample value is applied); a blank battery configuration, Comment, dataset or legacy URL is stored as null. A non-empty date must be yyyy-MM-dd, and an executor must be an active member. Other permission rules remain until their own tickets.

**Implemented overview (#53).** The workspace opens on a calendar-first Overview. Daily activity is derived from the published project logs (registrations, uploads, basic edits and validity changes), with no separate audit store, and links back to the source records and files. See [UX contract](UX-CONTRACT.md#layout-decisions-to-discuss).

**Implemented compatibility slice (#46; S11/S12).** Opening a project shows its existing records across categories and named tests, without combining registrations. The default columns are vehicle identifier, test name, date, executing engineer, battery configuration, validity, available attachment count and shortened Comment. The right-hand detail drawer retains the full Comment, historical Dataset/link and vehicle model, and closing it keeps filters and pagination. Existing category/test routes and record links remain usable; the legacy registration/import route is still available from the category navigation.

Acceptance uses the real local HTTP API with isolated profiles/shared directories plus rendered application interactions in both locales: a fresh approved profile reads records from multiple historical categories in the owning project, stable IDs/metadata resolve, another project's entries are excluded, pending legacy drafts remain private/recoverable and publish once, and drawers retain list context. Original download/withdrawal and archive/maintenance regressions continue to apply. Local automated results do not establish company SMB acceptance; the two-computer run remains required. Subsequent #45 behavior is designed, not claimed implemented by this slice.

## 1. Product Positioning

STLA-TDM serves a calibration team of about 50 people. The current shared-folder and Excel workflow makes files difficult to browse, registrations easy to omit or enter incorrectly, changes hard to trace, and loosely organized folders difficult to search. The product provides a clear, visually polished frontend for registering, finding, uploading, and downloading test data and other project materials.

A **project**, such as `STLA_m`, is a named space containing a test-data ledger and related files, including ECU coding, tutorials, and test materials. A team starts with a new empty shared folder and adds data through the program. The program stores uploaded originals on the share and associates them with their registration or project folder.

Each ledger row is one **test record**, representing one data entry (一笔数据). A test can produce several entries across dates. Its name is entered on each record and can repeat. Each entry can have several files or archives. Vehicle, battery configuration, and Comment describe the entry's conditions, including calibration changes. See the [glossary](GLOSSARY.md).

The project has independent registration and project-file entry points. Engineers can save a record before uploading its data, then supplement it later. Project folders can be named and nested as needed. Unified project search covers registrations and materials by vehicle identifier, test name, or file name, alongside folder browsing.

This adjustment covers business workflows and business-page UI/UX. Existing account sign-in and registration, device approval, local storage, sync, and locking mechanisms retain their current contracts. The ledger is the preliminary default project view. Detailed layout, interaction, and glass treatment require further discussion. Progress dashboards and template-based automated reports are deferred until their requirements are clarified.

## 2. Core Features

Acceptance IDs refer to [First Release Acceptance Criteria](#7-first-release-acceptance-criteria). These are target requirements. Implementation and company acceptance status are recorded separately in [the architecture](ARCHITECTURE.md#current-implementation-and-required-adjustments) and [the README](README.md).

| Feature | Requirement | Acceptance ID |
| --- | --- | --- |
| Local account and device | Keep existing password sign-in, remember login, sign-out, and member/device approval. | AC01, AC02, Section 7.2 |
| Project workspace | Approved team members can access a project's ledger and materials. Registration and ordinary file browsing have independent entry points. | AC02, AC03, AC08 |
| Direct registration | Add one entry directly to the project's ledger. Vehicle identifier and test name are the only required user-entered fields. Save without attachments or upload immediately, with later supplements supported. | AC04, AC05 |
| Validity | Each entry has pending, valid, or invalid status. Only the record's submitting member can change validity. | AC05 |
| Editing and traceability | All team members can edit basic record information. Show who changed each field, when, and its previous and new values. Preserve registration, upload, and withdrawal history. | AC05, AC09, AC13 |
| Project files | Create folders and nested subfolders, upload ordinary materials, browse, and download. All team members can create and rename folders and move folders and materials, with an operation history of operator, time, and old and new locations. Record originals appear in a "Test record originals" view that shares the record's single upload association; approved members can place them in project folders and move them again without changing the owning record or physical originals. | AC03, AC08, AC13 |
| Unified project search | Search registrations and materials by vehicle identifier, test name, or file name. Results lead to the corresponding record or file. Keep folder browsing available. | AC07 |
| Original data upload | Select local files, archives, or complete folders in the program. Preserve original names and internal hierarchy. The program associates record uploads with that entry automatically. | AC04, AC10, AC11 |
| Withdrawal | Keep the existing uploader/administrator withdrawal rule and original retention policy. Log uploader, withdrawer, and time. | AC09, AC16 |
| Excel import | Retain the existing preview, mapping, correction, and skip workflow, adapted to the project ledger and current required fields (test name and vehicle identifier). Row color is shown as evidence and never decides validity silently; unresolved validity is confirmed by the person before import. | AC06 |
| Offline registration | Keep existing approved-device local drafts and background sync. Upload original files after shared connectivity returns. | AC02, AC10, Section 7.2 |
| Interface language | Retain Chinese/English switching, locale memory, component locale, accessible names, and preservation of entered data and navigation state. | AC17 |

The organization follow-up is verified by local multi-client HTTP/file tests and rendered application interactions: an approved colleague places a record original in a nested folder, moves it again, follows its record link, and downloads the same bytes; collisions and withdrawal permissions remain enforced, search counts the item once, and receipt-derived upload/withdrawal history survives replay. Company two-PC/SMB acceptance (#56) remains pending.

## 3. User Workflows

First-time account registration, shared-folder setup, team creation or join request, and device approval follow the existing implementation. The first team member initializes the new empty share through the program. Other devices join that workspace through the existing approval flow.

### 3.1 Registering and Uploading After a Test

1. Open a project and choose its registration entry.
2. Enter vehicle identifier and test name. Add optional date, executing engineer, vehicle model, battery configuration, and Comment as needed.
3. Save the data entry. Its initial validity is pending. The program records the submitting member and registration time.
4. Upload local files, archives, or complete folders now, or reopen the record later to supplement them. The program stores and associates the uploaded data automatically.
5. Search or browse the ledger, open a record, and download its data. All team members can edit its basic information, and only its submitter can change validity. Open its history to trace changes.

Registration is available at project level. Reusing a test name adds another data entry. Ordinary project folder navigation is independent of record creation. Record attachments are accessible through project-file browsing as the same data, with access back to the associated registration. Physical attachment filing remains an open design decision in Section 8.

### 3.2 Bulk Record Creation via Excel

The existing import workflow remains a compatibility requirement. Adapt its destination to the project ledger, map vehicle identifier and test name, allow optional fields to remain empty, and preview, correct, or skip rows before creating records. Stable batch/row identities keep retries idempotent. Import adaptation is pending implementation.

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
| Concurrency and consistency | Tests with the same date or name each have an independent record identifier. Concurrent supplementary uploads are confirmed separately; edit conflicts must prompt for resolution; same-name uploads prompt and keep the already-saved original. Keep stable object identities and record-file associations through folder renaming and moves. Physical path behavior for those operations remains to be designed with the existing publish protocol. |
| Shared writes and retries | Publishing takes a short exclusive lock per project; file transfer, verification, and local index refresh happen outside the lock. Lock busy, disconnection, revoked permission, and version conflict are reported separately. After the shared drive recovers, online clients can take over determinable pending-publish items without the original uploader coming online. |
| Directories and permissions | Chinese characters, spaces, and original file names that comply with Windows rules are supported. The local service runs under the current Windows identity. Device approval, uploader withdrawal, and auditing are enforced by the program; direct access to the shared directory is governed by SMB/NTFS permissions. Before go-live, IT confirms whether the existing shared paths and permissions satisfy AC16. |
| Data scale | Capacity acceptance should use a sample of at least 500 test records, covering paginated filtering and attachment indexes. Estimating 500 test records with two packages of about 100 MB each, archives take about 100 GB; actual capacity must also account for files in uploaded directories and project materials. |
| Retention and recovery | Published content remains viewable after archiving. Shared-drive backups cover the ledger, originals, control directories, and permissions together, and restores are verified in a separate directory. Registrations not yet synced are kept in the local data directory. |

## 5. Shared Drive Directory Structure

The team selects a new empty shared root. Each project contains a ledger and project materials. The following is a logical view used to explain the business scope. Physical paths for attachments, folder moves, and the shared control directories are defined during technical design using the existing locking and publish protocol.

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

Folder names and nesting are chosen by the team. Battery configuration is also an optional record field. Date-folder creation and automatic filing rules remain open. Original files enter through the program, and record associations are established automatically. Direct Windows access continues to follow the company SMB/NTFS permissions.

## 6. Test Fields and Permissions

| Field | Entry rule |
| --- | --- |
| Vehicle identifier | Required. Supports the team's vehicle identifiers, such as `F1_051111`. Identifier validation and its relationship to full VIN remain to be confirmed. |
| Test name | Required on each data entry. Names can repeat across records and dates. |
| Record date | Optional. Default value and sorting of empty dates remain to be confirmed. |
| Executing engineer | Optional. Separate from the submitting member. |
| Vehicle model, HV battery configuration, Comment | Optional. Comment can describe changes to calibration and other conditions. |
| Validity | Pending, valid, or invalid. Initially pending, changed only by the submitting member. |
| Submitting member and registration time | Recorded automatically and retained through edits. |
| Files and folders | Optional at registration. Upload immediately or supplement later. A record can contain several files or archives. |
| Uploader, upload time, upload Comment | Recorded for each upload, with an optional Comment. |
| Dataset and historical link | Existing import metadata, with adaptation rules still to be reviewed. |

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

This section defines acceptance for the adjusted business requirements. Updated cases require implementation and verification. Account, deployment, recovery, sync, and lock cases retain their existing contracts. Existing test results apply to the implementation they exercised. Functional acceptance uses independent accounts, a test project, and a verifiable list of original files; each run records the version, test environment, and expected and actual results. Performance and package upgrade are covered separately in Sections 7.1 and 7.2. UI consistency, keyboard operation, and status feedback are checked against [UI acceptance](UX-CONTRACT.md#ui-acceptance).

| ID | Scenario | Procedure and pass criteria |
| --- | --- | --- |
| AC01 | Registration, password, and remember login | Register and sign in under a new Windows user; a wrong password does not grant access. After checking "Remember login" and closing the program, reopening with the same user and browser resumes the valid session. After signing out, opening a protected page again requires signing in. Inspect the local account record: the password field stores only a salted hash. |
| AC02 | Team approval and revocation | Register two independent devices on the test shared drive. A device pending approval cannot view, download, or publish team data through the program. After administrator approval, access is granted. Then revoke one of them and let it reconnect with offline drafts: publishing must be rejected, the drafts kept, and the approval status shown in the UI. Regular members cannot rewrite the administrator's approval roster. |
| AC03 | Projects and nested folders | Create two projects. Verify separate ledgers and materials, independent registration and file entry points, repeatable test names, and nested project folders with Chinese names and spaces. Team members can create and rename folders and move materials. Record creation requires only vehicle identifier and test name. |
| AC04 | Direct registration and supplementary upload | Save a project-level entry with only vehicle identifier and test name, leaving optional fields and attachments empty. Upload two folders and ZIP/7z files later. Verify file hierarchy, uploader, time, and Comment. Repeated vehicle/name/date values create separate data entries, each with independent attachments. |
| AC05 | Basic edits and submitter-owned validity | A submits a record with B as optional executing engineer. A, B, and other team members can edit its basic information with before/after history. Only A can change pending/valid/invalid status. Attempts by B or another member, including an administrator who did not submit it, preserve the original validity. Record successful state changes with operator and time. |
| AC06 | Excel registration adaptation | Preview a sample workbook into the selected project ledger, map vehicle identifier and test name, leave optional fields blank, and correct or skip invalid rows. Verify imported/skipped totals and retry idempotency. Verify that colored and uncolored rows are shown with their evidence and that unresolved validity must be confirmed before import. |
| AC07 | Unified project search | Prepare records with repeated names across dates and vehicles, record attachments, and nested project materials. Search by vehicle identifier, test name, and file name. Verify relevant registrations and materials are reachable, results stay in the chosen project, pagination is correct, and attachment counts exclude withdrawn items. |
| AC08 | Project file management | In a project, create ECU coding and tutorial folders with nested subfolders. Upload Excel, PDF, Word, images, and archives directly. Browse, search, and download originals. Rename a folder and move materials as a regular team member. Verify contents, record associations, and operation history. |
| AC09 | Withdrawal and audit | Verify for both test attachments and vehicle resources. Another regular member cannot withdraw via the UI or the local API; the uploader or an administrator can. After the withdrawal is published, new downloads initiated from the app must be rejected. The downloading side must also recheck the latest published status before syncing. History keeps the uploader, withdrawer, and time; the original stays at its original path, and other files remain available. |
| AC10 | Multi-user collaboration and offline | Verify on two approved Windows computers using the same shared directory. While offline, one side can save a registration, and after reconnecting the other side can find it. When two people upload supplementary files at the same time, each one's originals and upload records can be verified. Offline drafts survive closing and reopening the program, and after reconnecting the registration is published only once. |
| AC11 | File upload interruption | In the company's standard browser, directly upload a folder containing nested empty directories, and verify directory entries, byte counts, and SHA-256 against the list. When an upload is interrupted, completed items are downloadable. After reselecting the source files and retrying the failed item, that item has exactly one successful upload record. |
| AC12 | History and accumulated data | Use several hundred synthetic data entries to verify filtering, pagination, counts, and on-demand downloads in the project ledger. Existing archive/history access remains usable. Reopen records and folders to review registration, field changes, validity, uploads, withdrawals, renames, and moves with operator and time. |
| AC13 | Concurrent edits and material organization | Two members edit the same record version. The later submitter can compare their draft with published values and resolve the conflict. Same-name uploads preserve existing originals and prompt for resolution. Rename folders and move materials while verifying file hashes, valid associations, and downloadable originals. Verify field before/after values and folder-operation history. |
| AC14 | Shared-drive backup and restore | Restore the ledger, control directories, originals, and access permissions from a backup taken at the same point in time into a separate test directory. Compare test IDs, upload item counts, and file checksums against the pre-backup list; approved accounts can search and download, and restricted accounts remain restricted by their permissions. |
| AC15 | Startup and firewall on company computers | On a standard Windows computer that keeps the company firewall and endpoint policies, double-click the release executable as a regular user from a permanent local folder. Verify that it opens the browser without a console window, creates a desktop shortcut that reopens the page, and keeps the loopback service running after the browser tab closes. Two approved computers complete one registration, search, and download through an existing SMB shared directory, without adding inbound rules or disabling protection. |
| AC16 | Company shared-drive permission boundary | IT designates the actual shared path. Test on two regular company computers with different Windows accounts, and use an administrator account to verify permissions. Record the read, write, rename, and delete results for the approval roster, request directory, publish log and snapshots, staging area, and published originals, and compare them with the agreed permission matrix. Regular members must not modify the approval roster. In-app withdrawal permissions are verified per AC09; direct access permissions via File Explorer are recorded separately. If the company requires preventing users with shared write access from directly modifying published data, this deployment plan must be re-reviewed before go-live. |
| AC17 | Interface language switch | Switch the language on the login page and in the ledger. Check that every visible label, dialog, empty/error state, date picker, and accessible name changes language with no mixed leftovers. A partially filled registration form and active filters remain after switching. Reloading and restarting keep the chosen language. With a fresh profile, browser language zh-CN opens in Chinese and en-US opens in English. User data stays unchanged. |

### 7.1 Shared Drive Performance and Local Footprint

Create a test directory on the SMB shared drive actually used by the company. Prepare at least 500 test records, about 100 GB of originals, and a folder containing nested empty directories and many small files. Each client uses its own data directory. The steady-state mixed load uses 50 clients: 35 querying continuously, 10 saving one registration every 15 seconds, and 5 continuously uploading samples. The test report must list the number of requests of each type, failure counts, file sizes, and file counts.

| Acceptance item | Measurement method | Pass criteria or recorded items |
| --- | --- | --- |
| First project open | With no local index for the project yet, time from selecting the project until the first-screen list in the browser can be filtered. | Record the first-open time separately as a baseline for later versions. |
| Vehicle-identifier query on a loaded project | After the project index is ready, query different registered vehicle identifiers while other clients keep registering and uploading. Time from submitting the filter until the browser shows results; timed-out and failed requests also count toward the query total. | At least 95% of queries show correct results within 1 second. Queries and pagination read 0 bytes of original-file content from the shared drive. |
| Cross-client sync visibility | Under the steady-state mixed load with the shared drive available, time from A saving a registration locally until B first shows the correct new data entry. B relies on regular background sync and does not refresh manually. | First-release acceptance requires at least 95% of new registrations to be visible to B within 60 seconds; timeouts and failures count toward the total. Separately record the time to clear the backlog after recovering from a disconnection. |
| Local index cache | Open multiple projects in turn until cache eviction is triggered, and monitor the rebuildable index cache usage across all projects. The program itself, pending-sync drafts, and files the user actively downloaded are counted separately. | The rebuildable index cache on each computer totals no more than 100 MB. After eviction, unsynced registrations and Comments remain intact and sync normally once the connection is restored. |
| Local disk usage during upload | Upload ZIP and 7z files of about 100 MB in succession, then a multi-level directory of small files. Using pre-upload usage as the baseline, record peak usage of the program directory, the local data directory, and the Windows temp directory. | Extra complete local copies of originals: 0. Record the verified maximum single-file size, file count per directory, and concurrent upload count, plus the time and bytes for transfer and for shared verification read-back separately. Other clients can still register during uploads. |

### 7.2 Package Upgrade and Shared Lock Acceptance

Upgrade tests use two actual Windows release packages and synthetic accounts. Shared lock cases run on the company test shared drive, and each client uses its own local data directory.

| Scenario | Procedure and pass criteria |
| --- | --- |
| Replacing the package on the same computer | In the old package, approve the device, check "Remember login", and save a pending-sync registration with a Comment. Record the local account ID, device ID, workspace, and operation ID. Disconnect the shared drive, start the new executable from a different directory and verify that the desktop shortcut points to it. The same Windows user and browser can continue the valid session and recover the same draft through the project ledger. Include a 0.19.0 draft originating in a parent category with a previously unpublished test name. Preserve its original category as migration-source information while adapting access to the reviewed registration flow. After reconnecting, another client sees exactly one registration with the same record and operation IDs. Extracting the same package under a brand-new Windows user leads to first-time registration. |
| Startup and migration failures | When the new and old packages are started at the same time, at most one writing instance exists per data directory. Simulate an interrupted schema migration or insufficient disk space on the target; recovery is possible from the original database or a verified pre-migration backup. When two candidate directories with different identities are offered, the UI shows the paths for selection, and both source databases remain intact. |
| Parallel across projects, queued within a project | Have client A hold the publish lock for project X until the test explicitly releases it. Client B must successfully publish a registration for project Y before the release. Client C submits to project X; when the 3-second interactive wait budget is exhausted, it can continue registering locally and the UI keeps the pending-sync item. After release and retry, neither X nor Y has omissions or duplicates. |
| Upload and registration in the same project | Pause client A's transfer of a large file to the staging area, keeping the upload unfinished. Client B must be able to publish another registration in the same project, and client C must be able to find it, before A's upload is resumed. |
| Disconnection, partial writes, and lost receipts | Interrupt separately before the published file is moved, after the move but before the receipt is written, with a half-written receipt, and after the receipt is written but its acknowledgment is lost, keeping the original client closed. Another approved client opens the project and automatically takes over determinable pending-publish items. Each authorized operation has exactly one valid receipt, and original hashes match. When permission is lost or a conflict occurs, materials are kept and shown as pending, and already successful items remain downloadable. The outcome is the same when the two computers' clocks differ. |
| Long history and retrying old operations | Prepare at least 10,000 publish receipts for one project, generate a snapshot, then append new changes. A new client catches up from the snapshot to the latest version, matching the result of a full replay. Retry an original operation older than the snapshot; the foreground still returns a result within the existing wait budget or saves it as pending sync. Reconciliation reads only the receipt index and the uncovered log tail, does not scan history from the beginning while holding the lock, and published items are not duplicated. |

Using the 50-client load from Section 7.1, on the same shared drive with the same client version and operation mix, compare a single team-wide write lock against per-project locks. Fix one hotspot project while another project keeps registering, and repeat three rounds for each approach. Record P95 lock wait and hold times, lock-busy counts, time from local save to visibility for others, and counts of omissions, duplicates, and overwrites. With per-project locks, the median across three rounds of the P95 lock wait for publishing in the other project should be lower than the team-wide lock baseline, and both data sets must be complete.


## Planned Pilot Extensions

| ID | Feature | Acceptance |
| --- | --- | --- |
| PILOT01 | Diagnostic bundle | A signed-in operator downloads a ZIP with the version, sanitized events and publish-lock timing samples during an interrupted publish. |
| PILOT02 | Administrator consistency check | On a project in the active workspace, compare published manifests and the original files' SHA-256. Report missing or mismatching entries without changing them. Use the same check after configuring the restored test workspace for AC14. |
| PILOT03 | Version notice | After sign-in, a client older than the version recorded by the maintainer on the share displays the new version and where to obtain it. Opening the workspace succeeds offline. |
| PILOT04 | Excel ledger export | Export all matches for the active filters to an XLSX workbook, including records beyond the current page. Verify the row count and contents against the ledger. |
| PILOT05 | Experiment link | Copy a link on one computer and open the same experiment on a second approved computer. Verify that sign-in returns to the experiment and unauthorized access cannot display its data. |
| PILOT06 | Batch download | Download selected published upload items in one streamed ZIP preserving their layouts. Verify that withdrawn and unavailable items are identified and never served. |
| PILOT07 | Recent and favorite projects | Reopen a project from the recent or favorite list after restarting the browser. Another local account sees its own lists. |

## 8. Open Decisions and Deferred Features

- Project selection on the left, registration/files entries above the main area, the default project ledger, right-hand record drawers, default ledger columns, and main-area grouped search results are confirmed in the UX contract. The workspace Overview with activity calendar and project cards is also confirmed. Exact layout dimensions, density, and file-browser interactions require further discussion.
- The Apple design guide and Stellantis website blue `#243882` are the approved business-page direction, recorded in [the visual specification](DESIGN.md#approved-design-direction). Light glass on navigation/toolbars with stable content backgrounds is confirmed as the prototype direction. Glass intensity, the overall light/dark palette, and component migration remain under discussion.
- Date defaults, optional-field behavior, exact vehicle identifier rules, and full-VIN support remain to be specified.
- Automatic attachment filing and date folders remain to be designed. Record attachments must also be accessible through project-file browsing, with links back to their registration.
- Existing schema/routes, migration of old categories and named tests, and physical folder move/rename behavior require technical design and compatibility checks.
- Exact row-color codes remain unspecified; the import keeps them reviewable instead of mapping them.
- Progress dashboards and template-based automated reports are future work. Define their planning model, progress calculation, report templates, inputs, and generation timing before development.
