# STLA-TDM Product Requirements Document

Version v0.2 · First-release requirements and architecture finalized · 2026-11-25

## Project Workspace Transition

[Specification #45](https://github.com/yongkang2/STLA-TDM/issues/45) supersedes the category-first target where the two differ. One test record is one independent project data entry, including repeated captures with the same vehicle/name/date. Only vehicle identifier and test name will be required by the direct-registration slice; existing registration validation and permission rules remain until their own tickets implement that transition.

**Implemented compatibility slice (#46; S11/S12).** Opening a project shows its existing records across categories and named tests, without combining registrations. The default columns are vehicle identifier, test name, date, executing engineer, battery configuration, validity, available attachment count and shortened Comment. The right-hand detail drawer retains the full Comment, historical Dataset/link and vehicle model, and closing it keeps filters and pagination. Existing category/test routes and record links remain usable; the legacy registration/import route is still available from the category navigation.

Acceptance uses the real local HTTP API with isolated profiles/shared directories plus rendered application interactions in both locales: a fresh approved profile reads records from multiple historical categories in the owning project, stable IDs/metadata resolve, another project's entries are excluded, pending legacy drafts remain private/recoverable and publish once, and drawers retain list context. Original download/withdrawal and archive/maintenance regressions continue to apply. Local automated results do not establish company SMB acceptance; the two-computer run remains required. Subsequent #45 behavior is designed, not claimed implemented by this slice.

## 1. Product Positioning

STLA-TDM serves a calibration team of about 50 people. Engineers organize work in projects, open a named test to record an execution, and upload the original results when available. Team members browse tests by category and filter a test's records by VIN, date, and validity.

The current Excel ledger requires engineers to fill in entries one by one and to link data through hyperlinks. Missing fields or links make later lookups harder. The first release handles day-to-day registration with a small set of required fields, batch import, and attachment lists. Displayed content includes registration information, validity, Comment, and the file list. Emissions results are stored in the uploaded folders and archives, and engineers open the original files to view them.

Each project has a name, its own test categories, and its own resource library. The project name is independent of vehicle models and VINs. A project has at most two category levels. A test belongs to one leaf category and its name is unique within that category. Once a category contains a test, it cannot have subcategories. See the [glossary](GLOSSARY.md). A test progress board and template-based report generation are left for later versions.

## 2. Core Features

Acceptance IDs refer to [First Release Acceptance Criteria](#7-first-release-acceptance-criteria).

| Feature | First-release requirement | Acceptance ID |
| --- | --- | --- |
| Local account and device | After registering, users sign in with a password and may choose to stay signed in. Team access is decided by member and device approval; signing out ends the session on this computer. | AC01, AC02, Section 7.2 |
| Team workspace | Approved calibration team members can view and download the team's test data and vehicle resources. Members can register and upload on behalf of colleagues; the app records the actual executor and the actual uploader separately. | AC02, AC05, AC09 |
| Projects, categories, and tests | Engineers create projects, add project-specific categories, and create named tests in leaf categories. They can add a category while creating a test. Opening a project shows tests grouped by category. Opening a specific test shows its records. Administrators can change display names and archive items; existing shared-directory paths remain stable, and archived content can be viewed in the history view. | AC03, AC12, AC13 |
| Manual registration | One record belongs to the selected test and requires date, VIN, vehicle model, and executing engineer. High-voltage battery configuration and Comment are optional. Engineers register one record for one execution, including all its data captures and results. | AC04, AC05, AC13 |
| Validity | Three states are provided: pending, valid, and invalid, maintained by the executing engineer. Registration, judgment, and upload can be done at different times. | AC05 |
| Excel import | Preview the workbook in the selected test, then add one record for each accepted row. Engineers can confirm the field mapping, skip unneeded or unrecognized columns, and in the preview fill in missing required values or skip the row. | AC06 |
| Test file upload | The same test can receive multiple supplementary uploads. Users can multi-select ZIP and 7z archives, or upload existing complete folders directly. Each folder name, internal hierarchy, and original file is preserved. | AC04, AC10, AC11 |
| Upload records and corrections | Each upload records the uploader, time, files or directories, and an optional Comment. Uploaders can withdraw their own items, and administrators can assist. After withdrawal, the item is removed from the app's downloadable list, the original is kept according to the shared-drive retention policy, and the operation is logged. | AC04, AC09, AC16 |
| Test search | Within a selected test, search records by VIN, vehicle model, date, executing engineer, and validity. The list shows the number of folders and archives for each record; opening the details shows the directory and lets users download the files they need. | AC07, Section 7.1 |
| Project resource library | Each project has one resource library containing multiple sibling folders. Engineers can browse by folder or search by file name, and upload and download Excel, PDF, Word, image, and archive files in their original format. | AC08, AC09 |
| Offline field registration | Approved devices can save test records and Comments when the company network is unavailable. Registrations sync once the shared-drive connection is restored, after which original files can be uploaded. | AC02, AC10, Section 7.2 |
| Interface language switch | Users can switch the UI between Simplified Chinese (中文) and English at any time from the app bar and from the login/register card. First launch follows the browser language (zh-* → Simplified Chinese, otherwise English). The choice is remembered on this computer for the local account/browser. Switching applies immediately without reloading and keeps entered form values, filters, selection, and scroll position. All UI text, component locale (Ant Design), date display formats, accessible names, and the page `lang` attribute follow the selected language. User-entered data (record names, VIN, file names, comments, vehicle/category names) is never translated. | AC17 |

## 3. User Workflows

When using the app on the company network for the first time, an engineer starts the local program, registers a local account in the browser, selects the team shared directory, and requests to join with the device. After an administrator approves, the engineer signs in to the workspace and can check "Remember login" (记住登录). The next time the program is opened on an approved device, a valid session can be resumed; on a different computer, the device must be approved again.

### 3.1 Registering and Uploading After a Test

1. Open the project and select a named test from the category groups. To add a test, enter its name and choose an existing or new leaf category.
2. Add a record to the test and fill in date, VIN, vehicle model, and executing engineer. The date defaults to today and can be changed for late registration. When registering for a colleague, select the actual executor.
3. Save the registration. The executing engineer can judge validity immediately or save it as pending first.
4. Open the same test, select the raw folders and ZIP or 7z archives to upload, and optionally add a Comment for this upload. Each upload item shows its own result, and all supplementary uploads belong to this record.
5. Colleagues enter the test category, filter records, and expand the attachment directory to find the files they need. If engineers upload the wrong content, they can withdraw their own upload items and upload the correct content.

### 3.2 Bulk Record Creation via Excel

1. The engineer first opens the target test, then chooses to import Excel.
2. The program detects the header row and shows a preview. The engineer confirms the field mapping and can ignore Dataset, historical links, and other unneeded or unrecognized columns. If historical links are kept, they serve as a lookup entry within the record.
3. Rows missing required values can be completed or skipped in the preview. Recognizable validity states are imported as given in the sheet; empty or unrecognized states are shown as pending.
4. After confirmation, each qualifying row becomes an independent record in the selected test. The result shows imported and skipped rows so omissions can be handled.

### 3.3 Uploading and Browsing Vehicle Resources

1. The engineer enters the project's resource library and selects an existing folder or creates and names a new one.
2. Upload files in their original format; the program records the uploader and time.
3. Colleagues browse by folder or search by file name in the same project's resource library and download the originals. Reorganizing directories or correcting files is done in STLA-TDM.

### 3.4 Offline Field Registration

1. On an approved device in the field, open the program and save test information and Comments locally; the UI shows them as pending sync.
2. Once the shared-drive connection is restored, registrations sync and the UI shows the sync result. The engineer then uploads folders and archives as needed.
3. Team members can see synced records and the download status of each upload item.

## 4. Technical Requirements

STLA-TDM uses a local B/S (browser/server) architecture. React, TypeScript, and Ant Design provide the browser UI. The local web backend uses C# and ASP.NET Core 10 LTS, with Kestrel listening only on `127.0.0.1`. SQLite stores local accounts, offline drafts, pending-sync operations, and rebuildable query indexes. The company SMB shared drive stores the published team ledger and original files; published state is determined by verifiable project receipts.

| Aspect | Requirement |
| --- | --- |
| Deployment and reuse | Each engineer downloads a Windows release package that bundles the .NET runtime and page assets, and starts it locally. The browser UI can reuse common components from Vehicle Manager, and the backend follows its business flows for local accounts, team approval, and offline sync. STLA-TDM uses its own runtime identifier and local data directory, and archives by project under the selected shared directory. |
| Upgrade and data retention | Each Windows user always uses `%LOCALAPPDATA%\STLA-TDM\data`. After extracting a new program into a different directory, the existing account, device approval, workspace, and pending-sync operations remain in use. A still-valid "Remember login" in the same browser continues to work. If existing data cannot be recognized or a migration fails, a recovery entry is shown and the original data is preserved. |
| Record and original-file storage | The client syncs test records, permission-related information, and file indexes. Test originals and resource originals are stored in the corresponding shared-drive directories and read on demand when downloaded. Test filtering, file counts, and pagination are served from records and indexes. |
| File upload reliability | Files and directories are streamed directly to the shared drive, verified item by item, with progress shown. The first acceptance round uses ZIP and 7z files of about 100 MB and a complete folder containing empty subdirectories and many small files. Failed items can be retried after reselecting the source files; items that already succeeded remain available. |
| Concurrency and consistency | Tests with the same date or name each have an independent record identifier. Concurrent supplementary uploads are confirmed separately; edit conflicts must prompt for resolution; same-name uploads prompt and keep the already-saved original. Renaming a display name keeps the original ID and physical path. |
| Shared writes and retries | Publishing takes a short exclusive lock per project; file transfer, verification, and local index refresh happen outside the lock. Lock busy, disconnection, revoked permission, and version conflict are reported separately. After the shared drive recovers, online clients can take over determinable pending-publish items without the original uploader coming online. |
| Directories and permissions | Chinese characters, spaces, and original file names that comply with Windows rules are supported. The local service runs under the current Windows identity. Device approval, uploader withdrawal, and auditing are enforced by the program; direct access to the shared directory is governed by SMB/NTFS permissions. Before go-live, IT confirms whether the existing shared paths and permissions satisfy AC16. |
| Data scale | Capacity acceptance should use a sample of at least 500 tests, covering paginated filtering and attachment indexes. Estimating 500 tests with two packages of about 100 MB each, archives take about 100 GB; actual capacity must also account for files in uploaded directories and the resource libraries. |
| Retention and recovery | Published content remains viewable after archiving. Shared-drive backups cover the ledger, originals, control directories, and permissions together, and restores are verified in a separate directory. Registrations not yet synced are kept in the local data directory. |

## 5. Shared Drive Directory Structure

Top-level directories on the shared drive correspond to projects. The names below illustrate the physical archive. Published records stay in their original category directories and share the logical test association in the ledger.

~~~text
SharedFolder/
├─ byd01/
│  ├─ tests/
│  │  ├─ fighter/
│  │  └─ challenger/
│  │     ├─ 20260311/              a registered test
│  │     │  ├─ upload-<upload-item-ID>/raw-acquisition/
│  │     │  ├─ upload-<upload-item-ID>/emissions-results/
│  │     │  └─ upload-<upload-item-ID>/test-log.7z
│  │     └─ 2026 winter tests/    a subcategory created as needed
│  └─ resources/
│     ├─ test-templates/
│     └─ instructions/
├─ link08/
└─ bydsealion/
~~~

Authorized members can access the shared directory directly according to company file permissions. Registration, supplementary uploads, display-name changes, archiving, and withdrawal are done in STLA-TDM. Existing directory paths remain stable; each upload item uses its own ID subdirectory, which keeps original names and hierarchy. Publish status in the app is determined by the project ledger.

## 6. Test Fields and Permissions

| Field | Entry rule |
| --- | --- |
| Test name | Required when the named test is created. Its name is unique within its leaf category. |
| Record date | Required. The date defaults to today and can be changed. |
| VIN, vehicle model | Required. Record the VIN and vehicle model of the actual test vehicle. The project and category provide the archive location. |
| Executing engineer | Required. Defaults to the current account; when registering on behalf of someone, the actual executing engineer can be selected. |
| Validity | A new record can start as pending and be marked later by the executing engineer. |
| High-voltage battery configuration, test Comment | Optional; can be added after registration. |
| Dataset, historical link | Optional mappings during Excel import, used to find earlier data. |
| Registrant, registration time | The system records the account that actually created the record and the time. |
| Uploader, upload time, upload content | Recorded by the system per upload item. Each upload can carry one optional Comment describing what was added. |

| Operation | Permission |
| --- | --- |
| View and download | All approved members can view and download the team's tests and vehicle resources. |
| Create objects | Engineers and administrators can create and name projects, test categories, tests, and resource folders. |
| Register, edit, and judge | Members can register, register on behalf of others, and upload supplementary files. The registrant and the executing engineer can correct basic test information; the test conclusion is judged by the executing engineer. Administrators can help handle records. |
| File withdrawal | Uploaders can withdraw their own upload items; administrators can handle uploads within the team. Withdrawal updates the app's download status and history; the original stays at its original path. |
| Category renaming and archiving | Administrators maintain display names and archive status of projects, test categories, and resource folders. Existing shared-drive paths do not change when display names change. |

## 7. First Release Acceptance Criteria

This section lists the cases to execute at first-release delivery. Functional acceptance uses independent accounts, a test project, and a verifiable list of original files; each run records the version, test environment, and expected and actual results. Performance and package upgrade are covered separately in Sections 7.1 and 7.2. UI consistency, keyboard operation, and status feedback are checked against [UI acceptance](UX-CONTRACT.md#ui-acceptance).

| ID | Scenario | Procedure and pass criteria |
| --- | --- | --- |
| AC01 | Registration, password, and remember login | Register and sign in under a new Windows user; a wrong password does not grant access. After checking "Remember login" and closing the program, reopening with the same user and browser resumes the valid session. After signing out, opening a protected page again requires signing in. Inspect the local account record: the password field stores only a salted hash. |
| AC02 | Team approval and revocation | Register two independent devices on the test shared drive. A device pending approval cannot view, download, or publish team data through the program. After administrator approval, access is granted. Then revoke one of them and let it reconnect with offline drafts: publishing must be rejected, the drafts kept, and the approval status shown in the UI. Regular members cannot rewrite the administrator's approval roster. |
| AC03 | Projects, categories, and tests | Create two projects with independent categories and resource libraries. In one project, create a top-level category and a subcategory, then two tests under the subcategory. The project shows the two tests grouped by category. Only a specific test opens its records. Verify that a third category level, a duplicate test name within the same category, creating a test or record under a non-leaf category, and subdividing a category that already has tests are rejected. Include Chinese characters and spaces. |
| AC04 | Manual registration and supplementary upload | An engineer first saves a record without attachments, then uploads to the same record two folders with internal hierarchy plus ZIP and 7z files. Another member can filter to this record, find the files in their original hierarchy, and verify uploader, time, and Comment. Registering the same VIN, date, and name twice yields two records that can each receive uploads separately. |
| AC05 | Registering on behalf and validity | A registers and uploads on behalf of B; verify registrant A, executing engineer B, and uploader A separately. A new record can be pending, and B can mark it valid or invalid. When another regular member tries to judge it, the attempt is rejected and the original state is kept. |
| AC06 | Excel batch registration | For a sample sheet with unneeded columns, missing required values, and empty states, the preview allows adjusting the mapping and completing or skipping rows. Confirmed qualifying rows appear in the current test category, and empty states show as pending. Imported and skipped counts match the preview, and optional historical links are kept per the selected mapping. |
| AC07 | Search and attachment counts | Put records with the same VIN and different dates, vehicle models, executors, and validity into two tests. Filter and page within the selected test. Only records associated with that test appear, attachment counts include only available items, and expanding details allows download per upload item. |
| AC08 | Resource library | Create two resource folders in the same project and upload Excel, PDF, Word, image, and archive files. A member searches by file name and downloads; downloaded file contents match the uploaded originals. |
| AC09 | Withdrawal and audit | Verify for both test attachments and vehicle resources. Another regular member cannot withdraw via the UI or the local API; the uploader or an administrator can. After the withdrawal is published, new downloads initiated from the app must be rejected. The downloading side must also recheck the latest published status before syncing. History keeps the uploader, withdrawer, and time; the original stays at its original path, and other files remain available. |
| AC10 | Multi-user collaboration and offline | Verify on two approved Windows computers using the same shared directory. While offline, one side can save a registration, and after reconnecting the other side can find it. When two people upload supplementary files at the same time, each one's originals and upload records can be verified. Offline drafts survive closing and reopening the program, and after reconnecting the registration is published only once. |
| AC11 | File upload interruption | In the company's standard browser, directly upload a folder containing nested empty directories, and verify directory entries, byte counts, and SHA-256 against the list. When an upload is interrupted, completed items are downloadable. After reselecting the source files and retrying the failed item, that item has exactly one successful upload record. |
| AC12 | History and accumulated data | After an administrator archives a test category, members can still query and download it in history. Use several hundred synthetic records to verify pagination, filtering, attachment counts, and on-demand download. |
| AC13 | Concurrent edits, duplicate names, and renaming | When two people edit the same field based on the same version, the later submitter can compare the published value with their own draft. Uploading a file with the same name but different content to the same location prompts a conflict, and the original's hash stays the same. After an administrator changes a display name, downloading from the original registration yields the same file, and the original shared path remains valid. |
| AC14 | Shared-drive backup and restore | Restore the ledger, control directories, originals, and access permissions from a backup taken at the same point in time into a separate test directory. Compare test IDs, upload item counts, and file checksums against the pre-backup list; approved accounts can search and download, and restricted accounts remain restricted by their permissions. |
| AC15 | Startup and firewall on company computers | On a standard Windows computer that keeps the company firewall and endpoint policies, double-click the release executable as a regular user from a permanent local folder. Verify that it opens the browser without a console window, creates a desktop shortcut that reopens the page, and keeps the loopback service running after the browser tab closes. Two approved computers complete one registration, search, and download through an existing SMB shared directory, without adding inbound rules or disabling protection. |
| AC16 | Company shared-drive permission boundary | IT designates the actual shared path. Test on two regular company computers with different Windows accounts, and use an administrator account to verify permissions. Record the read, write, rename, and delete results for the approval roster, request directory, publish log and snapshots, staging area, and published originals, and compare them with the agreed permission matrix. Regular members must not modify the approval roster. In-app withdrawal permissions are verified per AC09; direct access permissions via File Explorer are recorded separately. If the company requires preventing users with shared write access from directly modifying published data, this deployment plan must be re-reviewed before go-live. |
| AC17 | Interface language switch | Switch the language on the login page and in the ledger. Check that every visible label, dialog, empty/error state, date picker, and accessible name changes language with no mixed leftovers. A partially filled registration form and active filters remain after switching. Reloading and restarting keep the chosen language. With a fresh profile, browser language zh-CN opens in Chinese and en-US opens in English. User data stays unchanged. |

### 7.1 Shared Drive Performance and Local Footprint

Create a test directory on the SMB shared drive actually used by the company. Prepare at least 500 tests, about 100 GB of originals, and a folder containing nested empty directories and many small files. Each client uses its own data directory. The steady-state mixed load uses 50 clients: 35 querying continuously, 10 saving one registration every 15 seconds, and 5 continuously uploading samples. The test report must list the number of requests of each type, failure counts, file sizes, and file counts.

| Acceptance item | Measurement method | Pass criteria or recorded items |
| --- | --- | --- |
| First project open | With no local index for the project yet, time from selecting the project until the first-screen list in the browser can be filtered. | Record the first-open time separately as a baseline for later versions. |
| VIN query on a loaded project | After the project index is ready, query different VINs while other clients keep registering and uploading. Time from submitting the filter until the browser shows results; timed-out and failed requests also count toward the query total. | At least 95% of queries show correct results within 1 second. Queries and pagination read 0 bytes of original-file content from the shared drive. |
| Cross-client sync visibility | Under the steady-state mixed load with the shared drive available, time from A saving a registration locally until B first shows the correct new registration. B relies on regular background sync and does not refresh manually. | First-release acceptance requires at least 95% of new registrations to be visible to B within 60 seconds; timeouts and failures count toward the total. Separately record the time to clear the backlog after recovering from a disconnection. |
| Local index cache | Open multiple projects in turn until cache eviction is triggered, and monitor the rebuildable index cache usage across all projects. The program itself, pending-sync drafts, and files the user actively downloaded are counted separately. | The rebuildable index cache on each computer totals no more than 100 MB. After eviction, unsynced registrations and Comments remain intact and sync normally once the connection is restored. |
| Local disk usage during upload | Upload ZIP and 7z files of about 100 MB in succession, then a multi-level directory of small files. Using pre-upload usage as the baseline, record peak usage of the program directory, the local data directory, and the Windows temp directory. | Extra complete local copies of originals: 0. Record the verified maximum single-file size, file count per directory, and concurrent upload count, plus the time and bytes for transfer and for shared verification read-back separately. Other clients can still register during uploads. |

### 7.2 Package Upgrade and Shared Lock Acceptance

Upgrade tests use two actual Windows release packages and synthetic accounts. Shared lock cases run on the company test shared drive, and each client uses its own local data directory.

| Scenario | Procedure and pass criteria |
| --- | --- |
| Replacing the package on the same computer | In the old package, approve the device, check "Remember login", and save a pending-sync registration with a Comment. Record the local account ID, device ID, workspace, and operation ID. Disconnect the shared drive, start the new executable from a different directory and verify that the desktop shortcut points to it. The same Windows user and browser can continue the valid session and open the draft in its original category, including a draft from the 0.19.0 package in a parent category with a previously unpublished test name. After reconnecting, another client sees exactly one registration with the same record and operation IDs. Extracting the same package under a brand-new Windows user leads to first-time registration. |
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
| PILOT07 | Recent and favorite vehicles | Reopen a vehicle from the recent or favorite list after restarting the browser. Another local account sees its own lists. |
