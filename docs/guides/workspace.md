# Use the Project Workspace

After [sign-in, setup, and device approval](run-and-release.md#start-and-upgrade-the-installed-application), the workspace opens on Overview. Current scope and verification limits are recorded in the [project entry](../README.md#current-status).

## Register, find, and edit a record

Select a project from Overview or the project navigation. Its ledger includes existing records across historical categories and named tests. Register directly in the project with vehicle identifier and test name; optional fields start empty and originals can be uploaded later. Each save creates a separate data entry even when vehicle, name, and date repeat.

The ledger shows vehicle identifier, test name, date, executing engineer, battery configuration, validity, available attachment count, and a shortened Comment. Open the right-hand drawer for the complete fields, originals, and history. Closing it preserves filters and pagination. Approved team members can edit basic fields; only the submitting member can change validity. See [fields and permissions](../PRD.md#6-test-fields-and-permissions).

Use the project search to find records by vehicle identifier or test name and originals/materials by file name. Results are grouped as records and project files. Excel import maps and previews the first sheet, supports correction and skipping, and asks for unresolved validity to be confirmed.

## Work offline

Registrations, corrections to waiting registrations, edits, and validity decisions are kept locally and sync after reconnection. The pending status explains a disconnected drive, a busy publish log, a device awaiting approval, or a conflict. Originals can be uploaded once the record is published. Preserve the local data directory until pending work is resolved.

## Browse nested project files

Project Resources now supports named project folders and subfolders without a category-depth limit. Open folders from the content area or breadcrumb, create a child in the current location, and upload ordinary files or complete folders independently of test records. Dragging a complete folder preserves empty directories; the browser folder picker only reports files. Existing resource-folder links and original paths continue to work. This slice is verified on a local Windows machine with simulated shared storage; company two-PC/SMB acceptance remains pending.

## Supplement record originals

Files, archives and complete folders can be attached to a test record right after registration or later; both are the same upload on the same stable record. Project files now has a "Test record originals" view (all records, or one record via the record's "Show in Project files" link) that lists the same upload items shown in record details, with uploader, time, Comment, and an "Open record" link back. Withdrawal and download behave identically from both routes. Record history includes each upload and withdrawal with operator, time, file name and Comment. An unfinished or failed item of yours can be reselected and continues under the same upload identity without touching published items. Automatic filing keeps the existing record-derived location; no date-folder structure is required (see the [files contract](../architecture/files.md#record-originals-and-automatic-filing)). Verified on a local simulated share only; company SMB acceptance remains pending.

## Organize folders and materials

Any approved team member can rename the current project folder ("Rename folder") and move a folder under another folder or to the project root ("Move folder"), and can move a material to another folder ("Move" on the file). The destination is chosen from an accessible list of folder paths that leaves out the folder itself and everything below it. A move or rename never copies or rewrites originals: folder and upload IDs, record associations, links, and downloads stay valid. A folder cannot move into itself, below itself, or stay where it is; same-name conflicts at the destination (names compare case-insensitively) are refused with a message and nothing changes; archived folders and withdrawn files cannot be renamed or moved.

Record originals can be placed in project folders and moved again while keeping their owning record and one upload identity; folder rows link back to that record. The "Organization history" section below the folder lists folder creation, rename and move and material addition, move and withdrawal, newest first, with operator, time, and the old and new names or locations. Archiving folders and projects, and renaming projects, remain administrator actions. Verified on a local simulated share only; company SMB acceptance remains pending.

## Export, share, and diagnose

The ledger exports the active filters to Excel. Copy a record link from its drawer for an approved colleague; both computers need their local service running at the address in the link. The attachment list can stream up to 50 selected items as one ZIP. Recent and favorite projects are saved per signed-in account in the browser.

The shared-drive status panel offers local diagnostics. An administrator can check originals from a project ledger. To check a restored backup, connect a test client to the restored test workspace first. Maintainers can put the latest distributed numeric version in `.stla-tdm/latest-version.txt` on the share.
