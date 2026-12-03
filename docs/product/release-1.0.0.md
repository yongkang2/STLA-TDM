# Version 1.0.0

Version changes from **0.22.0 → 1.0.0**. This is a major release because existing user-visible workflows are removed. The signed-in UI now follows only prototype A. No original files, accounts, record IDs, upload IDs, pending drafts or historical receipt formats are migrated or deleted. Update collaborating clients together to obtain consistent default-folder listing and collision checks.

| Removed UI | Replacement/adaptation |
| --- | --- |
| Global Test Ledger / Project Resources | Open a project, then Test records / Project files |
| Category tree, New category/subcategory/test, test-scoped ledger | One project ledger; legacy record links resolve into its drawer |
| Favorites and recent projects | Scrolling Projects list and Overview cards |
| Project rename/archive/restore, show-archived switch | None; archived projects are always listed and read-only |
| Shell search, ledger text/advanced date/executor/model filters, file-area search | One project search for vehicle, test or file name; ledger keeps validity filtering |
| Excel import and export | None |
| Vehicle model, Dataset and historical-link fields in record forms/details | None; existing values remain stored and are preserved when editing |
| Consistency check | None |
| Upload withdrawal | None; historical withdrawals remain in record history |
| Folder move | None; files still have Move to… |
| Organization-history panel | None; record history remains |
| Virtual record-originals view | Deterministic Test data folder plus record backlinks |
| Permanent shared-status control and top account controls | Account settings menu, shared-folder dialog and unavailable-drive banner |
| Round-one static business prototypes | Selected prototype A; sign-in demo/assets retained |

The Test data folder is created through existing folder-create publication for new projects and backfilled on the first writable online Project files open for existing projects. Unplaced record originals are projected into it without changing storage or record ownership. The folder can be renamed but not moved, nested or archived. Ordinary materials may be uploaded there; collision checks include unplaced originals.

Account sign-in/registration, device approval, shared-folder setup/monitoring, roster and project locks, outbox, sync and recovery retain their contracts. Removed browser features' server endpoints, reducers, receipt formats and storage remain available. Company two-computer/SMB and deployment acceptance are outside this implementation scope.
