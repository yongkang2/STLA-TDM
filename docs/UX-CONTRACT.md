# STLA-TDM UI Interaction Contract

## Business Basis

[Specification #61](https://github.com/yongkang2/STLA-TDM/issues/61), [PRD](PRD.md) and [glossary](GLOSSARY.md) define the workspace. Prototype A at `59a8a04` is the sole layout authority. Account sign-in/registration, device approval, shared-folder setup, locks, sync and recovery retain their contracts.

## Home Page Skeleton

Overview is the signed-in landing page. A full month calendar and selected day's activity sit above project cards. The project filter affects calendar, activity and cards. Calendar arrows navigate dates with visible focus; Today and month controls remain available. Activity with a record opens that record drawer in Test records; ordinary uploads open their current folder in Project files. Cards show name, description (or the empty-description fallback), record/file counts and last update and open Test records. New project is beside the cards.

### Navigation Hierarchy

The sidebar has the Stellantis wordmark, Overview and a collapsible Projects disclosure with folder icon, chevron, independent New project action and scrolling list. Archived projects remain listed. The bottom account row settings menu offers Team approval to online administrators, Shared folder and Sign out. Shared folder reuses the path, check, change and sync-status dialog. The toolbar shows `STLA-TDM / Overview` or the project name, local date `YYYY.MM.DD` and language toggle. Unavailable shared storage shows a page-top banner.

On screens narrower than 1024 CSS px, a toolbar button opens navigation in a left drawer, with a named dialog, focus containment, Escape/backdrop dismissal and focus restoration. Selecting a project closes the drawer.

### Area Responsibilities

The project page shows its name and description. One segmented switch chooses Test records or Project files; project search is on the same row. Search waits 300 ms, submits immediately on Enter, pauses for IME composition and aborts superseded requests. Grouped Test records and Project files replace the active view in the same page; Clear search or Escape returns to the originating view. Existing query links resolve here.

Test records exposes the section title, count, validity filter and New record. Columns are vehicle identifier, test name, date, engineer, battery configuration, validity (text and color), attachment count and shortened Comment. The service pages results; a single page has no pager. Horizontal scrolling is confined to a named focusable table region with the identifier column fixed. Closing a drawer preserves the ledger page/filter/scroll context.

Project files shows a folder tree with All project files, breadcrumb and Rename for the current folder, its subfolders, New folder and Upload files, and a table of name, size, uploader and time. Record originals link back to their record. File menus offer Move to… and Download. Test data is a normal root folder with a deterministic identity, localized default label and rename support; it cannot be moved or archived. Archived projects disable registration, edits, judgments, folder creation/rename, uploads and file moves; reads and downloads remain available.

### Existing Sign-in Prototype

The [sign-in demo](../prototype/login.html), its dark theme and assets remain. Round-one business pages are removed. Production sign-in/registration uses the existing account components unchanged.

## Navigation and Data Lists

Old category/test record links resolve to the project ledger and optional record drawer; category data is not shown. Old record-originals links with a record resolve to that drawer, otherwise to Test data. Removed import links resolve to the project ledger. Server endpoints and historical receipts remain available independently of UI navigation.

## Key Flows

New record opens a right drawer. Vehicle identifier and test name are required; optional fields and files may remain empty. A save distinguishes published data from a local pending draft. Open a record to edit, judge (submitter only), supplement originals or inspect the History tab. Non-submitters receive the existing explanation. A transfer shows actual queued/uploading/verifying/failed states and supports retry without a duplicate.

## Components and Feedback

Use existing Ant Design components and shared LayerDrawer/LayerModal. Details and record forms use the right drawer; short blocking name/destination choices use a modal. A form replaces details in the same drawer. Keep action/error feedback near the affected field or item. Never lose entered values after failure or language switching. Stable service codes map to localized messages. Existing lock-busy, offline, approval and recovery behavior stays intact.

## Interface Language

Every visible label and accessible name exists in zh-CN and en-US. User data is never translated. Switching preserves form values, filters and position. Default Test data is localized by deterministic identity and its unchanged default name; a user rename is shown verbatim.

## Canonical UI Map

| Route | View |
| --- | --- |
| `/overview` | Calendar and project cards |
| `/experiments/{project}` | Test records and optional `?test=` drawer |
| `/resources/{project}/{folder?}` | Project files |
| `/search/{project}?q=` | In-page grouped project results |
| `/team`, `/setup`, `/join` | Existing protected-core flows |

Replacement changes follow the [migration and completion procedure](agents/ui-replacement.md). The [PRD disposition](PRD.md#workspace-replacement-baseline) distinguishes retained service/data capabilities from offered browser controls. Old URLs resolve into the canonical map above.

## UI Acceptance

### Five-Pass UI Review

Check structure against prototype A, hierarchy and reading order, states and errors, bilingual content, and consistency of shared components. Use real integrated data flows and distinguish them from isolated sample-data previews.

### Browser Acceptance

Check installed Edge at 1440 px and 390 px: no document overflow, readable long names and Chinese labels, keyboard calendar/disclosure/segments/menus/drawers, reduced motion, unchanged sign-in and register → upload → find → download → edit/judge → history. Record source, environment and evidence. Company two-computer/SMB acceptance is outside #61.
