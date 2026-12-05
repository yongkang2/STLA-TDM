# STLA-TDM UI Interaction Contract

## Business Basis

[Specification #61](https://github.com/yongkang2/STLA-TDM/issues/61), [PRD](PRD.md) and [glossary](GLOSSARY.md) define the released workspace. Prototype A at `59a8a04` is the 1.0.1 layout baseline. The following interaction rules accompany the [glass redesign](DESIGN.md#approved-design-direction).

## Glass redesign interaction rules

- Move one selection highlight between sidebar items or tabs. Keep the labels still. When the sidebar collapses, fade its labels, align the icons and expand the content in the same transition. The collapsed Projects icon opens its submenu directly. Preserve keyboard access and an accessible name for every icon-only action.
- Expand project groups with a rotating chevron. Edge dragging resizes the desktop sidebar; when a project is reordered, adjacent rows move aside and settle into the new order.
- Pressed buttons compress slightly and settle on release. Menus open near their trigger and record drawers enter from the side. Use a short, gentle spring for controls. Use a small, quiet transition for reading content. Rapid input must settle on the last selection. With reduced motion, show the final state immediately.
- For an empty ledger, offer New record to an authorized editor. For an empty search or filter result, offer the matching clear action. Track pending synchronization on each affected record independently of its validity judgment.
- Closing a modified record form asks whether to discard changes and initially focuses Continue editing. Returning to editing preserves entered values. Closing an unmodified form returns directly to its context.
- Online administrators can move projects and published records to the recycle bin. Project confirmation uses a modal. Record confirmation replaces the drawer body, focuses Cancel, and returns focus to the action on cancellation. Restore a project before separately recycled records. Active record and activity views remove recycled content when they next refresh.

For redesign acceptance, exercise the same controls with pointer and keyboard, including rapid navigation, a collapsed project submenu and Escape from a modified form. Check the account panel, setup, a populated ledger, an empty result and an overlay at desktop and narrow widths in both locales. Verify reduced-motion behavior, focus restoration and that a long file name cannot widen the document.

## Home Page Skeleton

Overview is the signed-in landing page. A full month calendar and selected day's activity sit above project cards. The project filter affects calendar, activity and cards. Calendar arrows navigate dates with visible focus; Today and month controls remain available. Activity with a record opens that record drawer in Test records; ordinary uploads open their current folder in Project files. Cards show name, description (or the empty-description fallback), record/file counts and last update and open Test records. New project is beside the cards.

### Navigation Hierarchy

The sidebar has the Stellantis wordmark, Overview and a collapsible Projects disclosure with folder icon, chevron, independent New project action and scrolling list. Archived projects remain listed. The bottom account row settings menu offers Team approval and Recycle bin to online administrators, Shared folder and Sign out. Shared folder reuses the path, check, change and sync-status dialog. The toolbar shows `STLA-TDM / Overview` or the project name, local date `YYYY.MM.DD` and language toggle. Unavailable shared storage shows a page-top banner.

On screens narrower than 1024 CSS px, a toolbar button opens navigation in a left drawer, with a named dialog, focus containment, Escape/backdrop dismissal and focus restoration. Selecting a project closes the drawer.

### Area Responsibilities

The project page shows its name and description. One segmented switch chooses Test records or Project files; project search is on the same row. Search waits 300 ms, submits immediately on Enter, pauses for IME composition and aborts superseded requests. Grouped Test records and Project files replace the active view in the same page; Clear search or Escape returns to the originating view. Existing query links resolve here.

Test records exposes the section title, count, validity filter and New record. Columns are vehicle identifier, test name, date, engineer, battery configuration, validity (text and color), attachment count and shortened Comment. The service pages results; a single page has no pager. Horizontal scrolling is confined to a named focusable table region with the identifier column fixed. Closing a drawer preserves the ledger page/filter/scroll context.

Project files shows a folder tree with All project files, breadcrumb and Rename for the current folder, its subfolders, New folder and Upload files, and a table of name, size, uploader and time. Record originals link back to their record. File menus offer Move to… and Download. Test data is a normal root folder with a deterministic identity, localized default label and rename support; it cannot be moved or archived. Archived projects disable registration, edits, judgments, folder creation/rename, uploads and file moves; reads and downloads remain available.

### Existing Sign-in Prototype

The [1.0.1 sign-in demo](../prototype/login.html) retains the released dark theme and assets. The glass sign-in and registration screens apply a light palette to the existing account flow.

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
| `/recycle-bin` | Glass interface, online administrator only |

Replacement changes follow the [migration and completion procedure](agents/ui-replacement.md). The [PRD disposition](PRD.md#workspace-replacement-baseline) distinguishes retained service/data capabilities from offered browser controls. Old URLs resolve into the canonical map above.

## UI Acceptance

### Five-Pass UI Review

Check structure against the approved glass prototype, hierarchy and reading order, states and errors, bilingual content, and consistency of shared components. Use real integrated data flows and distinguish them from isolated sample-data previews.

### Browser Acceptance

Check installed Edge at 1440 px and 390 px: no document overflow, readable long names and Chinese labels, keyboard calendar/disclosure/segments/menus/drawers, reduced motion, unchanged sign-in and register → upload → find → download → edit/judge → history. Record source, environment and evidence. Company two-computer/SMB acceptance is outside #61.
