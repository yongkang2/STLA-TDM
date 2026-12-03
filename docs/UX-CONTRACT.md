# STLA-TDM UI Interaction Contract

The existing application has working business pages. This document aligns their intended behavior with the [requirements reviewed on 2026-12-01](PRD.md). The user-adopted Apple design guide and Stellantis website blue establish the [approved visual direction](DESIGN.md#approved-design-direction). Detailed layout and glass treatment remain under discussion. [DESIGN.md](DESIGN.md) also records existing runtime tokens separately from that direction. Account registration/sign-in, team approval, local persistence, synchronization, and locking retain their current contracts.

## Business Basis

| UI scope | Basis |
| --- | --- |
| Registration, project files, upload, and search | [PRD user flows](PRD.md#3-user-workflows) |
| Fields and operation permissions | [PRD fields and permissions](PRD.md#6-test-fields-and-permissions) |
| Current code and planned changes | [Implementation gaps](ARCHITECTURE.md#current-implementation-and-required-adjustments) |
| Saved locally, publishing, retries, and conflicts | [Persistence protocol](ARCHITECTURE.md#6-how-registration-sync-and-upload-are-persisted) |

The UI supports Simplified Chinese and English. Component locale, date presentation, accessible names, and the document language follow the selection. Test dates are local calendar dates when provided, and audit timestamps display in local time. The accessibility target remains WCAG 2.2 AA.

## Home Page Skeleton

Opening a project shows its existing records across all categories and named tests as independent entries. The table shows vehicle identifier, test name, date, engineer, battery configuration, validity, attachment count and shortened Comment; the full Comment is in the right-hand drawer. Closing details preserves the current filters and page. During the compatibility transition, category navigation still opens the legacy named-test list and its import action. **Direct registration (#47).** The project ledger's Register action opens the right-hand drawer with only vehicle identifier and test name required; date, executor, vehicle model, HV battery configuration and Comment are optional and start empty. Errors keep every entered value and name the invalid field. After saving, the drawer closes back to the ledger and a notice says either 'Saved and published to the shared drive' or 'Saved on this computer only; not yet published to the shared drive'. Retrying a failed save reuses the same operation id, so it never creates a duplicate. Optional-field normalization: the vehicle identifier is trimmed and uppercased and must be 1-32 characters of letters, digits, '.', '_' or '-' (short IDs and full VINs both qualify); the test name is trimmed, 1-200 characters. A blank date, vehicle model or executor is stored as empty (no prototype sample value is applied); a blank battery configuration, Comment, dataset or legacy URL is stored as null. A non-empty date must be yyyy-MM-dd, and an executor must be an active member.

A project is the scope for a test-data ledger and ordinary project files. On 2026-12-02, the user confirmed project selection on the left, with Test registration and Project files entries above the main area and the ledger as the default project view. Registration and details use a right-hand drawer, with adjusted width, field layout, and attachments. Detailed spacing, density, and file-browser interactions require further discussion.

The project heading now includes a named Project workspace navigation region with Test registration and Project files links scoped to the selected project. The current section is marked with `aria-current`; these links remain in the main content when the sidebar is hidden or collapsed on narrow screens. Test registration opens the project ledger and its existing Add record action.

### Navigation Hierarchy

- Select a project, such as STLA_m.
- The registration entry opens its ledger. Add a data entry directly, entering the test name on that record.
- The project-file entry opens materials and folders. Engineers choose folder names and can create nested subfolders.
- Unified search finds registrations and materials within the current project by vehicle identifier, test name, or file name. Results open the corresponding record or material in context.
- Registration and file browsing have independent entry points. Record uploads are also accessible through project-file browsing as the same data, and file access can lead back to the associated registration. Physical attachment filing remains a technical design decision.

### Area Responsibilities

| Area | Purpose |
| --- | --- |
| Existing app bar | Account, language, shared-drive status, and existing team controls |
| Project navigation | Confirm and switch the project and its ledger/file views |
| Ledger | Browse individual entries, register, filter, and open records |
| Project files | Browse folders, upload ordinary files, rename folders, move folders and materials, and read the organization history; the "Test record originals" view lists record originals with an Open record link |
| Search | Find project registrations and materials and identify each result's context |
| Record details | View entry fields, validity, originals, and history; edit information or supplement data |
| History | Show registration, field before/after changes, validity, upload/withdrawal, and folder organization events with operator and time |

### Layout Decisions to Discuss

The user confirmed Overview as the workspace entry before choosing a project. Its calendar selects a day of registration, upload, edit, and validity events; daily activity opens the associated content. The bottom cards represent projects such as STLA_m, and each opens that project's default ledger and file entry. **Implemented (#53):** `/overview` is the default route. A full-month Monday-first calendar and the selected day's activity sit above the project cards. The calendar shows one dot per event type, a roving-tabindex day grid with arrow-key navigation (±1 day, ±7 days; crossing a month edge changes the month), Today and previous/next-month buttons, and a project filter that scopes the calendar, the activity and the cards. Activity items link to the record (`/experiments/{project}?test={record}`), its originals (`/resources/{project}/records?record={record}`) or the receiving folder (`/resources/{project}/{folder}`); a card opens the project's ledger. The calendar reports what was done; it is not a planning or progress view. The sidebar holds a collapsible Projects group (folder icon, chevron, an independent new-project button, and a keyboard-focusable scrolling list) above the category tree. Sign-in is unchanged.

Use concrete engineer tasks to compare designs for registration, returning to search results, locating files, and supplementing data. Evaluate the current sidebar, table, drawer, and upload components as reuse candidates. Preserve the current account screens and foundation mechanisms within this review scope. See [PRD open decisions](PRD.md#8-open-decisions-and-deferred-features).

### Existing Sign-in Prototype

Sign-in and registration share one page, and signing in leads directly to the ledger. The account and password fields have icons, and their labels float up when focused or filled. The language toggle is in the top-right corner of the card. The links at the bottom, "No account yet? Register" (还没有账号？注册) and "Already have an account? Sign in" (已有账号？登录), switch between the two modes. After a switch, the heading, form and page title update together and focus moves to the heading. Sign-in supports showing or hiding the password, submitting with Enter and filling in the demo account. Registration demonstrates validation of empty values, duplicate accounts and password length, and on success returns to sign-in with the account filled in. Demo registration data stays in the current page's memory and is cleared on leaving the page. Field errors appear inline, and keyboard focus returns to the related field. Production account sign-in and device approval follow the product requirements.

## Navigation and Data Lists

- Show the current project and the location of a record or folder. Navigable breadcrumbs and stable object links should preserve context through renames and moves.
- Ledger entries have required vehicle identifier and test name, optional conditions, validity, and associated files. Confirmed default columns are vehicle identifier, test name, date, engineer, battery configuration, validity, attachment count, and a shortened Comment with full text in details. Optional-field defaults remain under discussion.
- Unified search is placed at the top of the project. Show its results in the main area, grouped as Test records and Project files, with links to the corresponding content. Keep folder browsing available.
- Paginate data through the local API. Page-size controls, default sort, and treatment of empty optional dates require a decision during UI design. Preserve filters, page, scroll, and focus when returning from details.
- Search has an accessible label and keyboard-operable clear control. Debounce typing by 300 ms, submit Enter immediately, pause during Chinese IME composition, and ignore superseded responses.
- Keep existing results readable during refresh. Distinguish an empty project/folder, no search matches, loading, failed reads, cached offline data, and pending local changes. Show retry or clear-search actions where relevant.
- Long vehicle identifiers, file names, and paths can be inspected in full. Constrain horizontal overflow to the data area and maintain keyboard access.

## Key Flows

| Scenario | Entry and result | Failure, waiting, and recovery |
| --- | --- | --- |
| Sign-in and device enrollment | Keep the existing sign-in, workspace setup, and device approval flow. | Preserve the current authentication and team authorization behavior. |
| Register a data entry | Enter the project's registration flow, fill required vehicle identifier and test name, optionally add other fields, then save. The record can remain without files and pending validity. Upload immediately or reopen it later to supplement originals. | Retain form input on error, identify the invalid field, and distinguish local save from confirmed publishing. |
| Edit record information | Any team member can edit basic fields. Show the resulting record and its field-change history. | Keep drafts on conflict and show published and local values for resolution using existing version checks. |
| Judge validity | Only that entry's submitting member can change pending/valid/invalid. Show status in text as well as color. | Enforce the submitter rule in the service, retain the original state on rejection, and show the reason. |
| View history | Open history from the record or affected folder/material. Show operator/time, field before/after values, and relevant file or folder events. | Retain history through renames, moves, and later edits. A record's history sits in its own details; the project's "Organization history" section in Project files lists folder and material renames and moves (operator, time, old and new location). |
| Browse and organize files | Open project files, create nested folders, upload/download, rename folders, and move folders and materials as a team member. "Rename folder" and "Move folder" act on the open folder, "Move" on a file. Moving opens a dialog with a radio list of destination folder paths (the folder itself and its descendants are left out; the current location is disabled). A conflict or illegal target shows an error in the dialog and changes nothing. Archived folders offer neither. | Preserve record associations and history. Originals attached to a test record have no Move. |
| Excel import | Retain preview, mapping, correction/skip, and result workflow, adapted to project-level entries and current required fields. | Preserve retryable data and batch identity. Each row shows its color evidence ("Colored (...)" or "Not colored"); rows with unresolved validity block the import until set per row or in bulk. |
| Upload and download | In record details, upload original data linked to that entry. In project files, upload ordinary materials to the selected folder. | Show transfer, verification, publishing, and per-item failure states. Keep successful items available and permit failed-item retry. Record details link to the same originals in Project files; unfinished items can be reselected. |
| Withdraw upload item | Keep the existing uploader/administrator withdrawal rule and retained-original behavior. Show the affected original name and the consequence. | Record the operation, preserve the item on failure, and restore focus after completion. |

## Components and Feedback

- Ant Design forms, selectors and calendars use the same theme and the selected locale. Calendars support keyboard entry and an operable popup. Form labels are independent of placeholders, errors are associated with fields through text, buttons keep their width during submission, and duplicate submissions are merged. Sign-in supports password managers, pasting and an accessible show/hide password control.
- **Choosing an overlay.** The form a task takes depends on how much it holds and whether the engineer needs to read the page beside it. See [Overlay Levels](DESIGN.md#overlay-levels) for the visual treatment.

  | Level | Use when | Current uses |
  | --- | --- | --- |
  | Page | Many steps or a wide editable table, with no need to read the ledger at the same time | Excel import, team, shared-folder setup |
  | Drawer (right) | Details, a record form or a result list that is read or filled in against the ledger | Existing record details, register and edit, project originals check, shared-drive status |
  | Modal (centered) | A short decision that blocks until answered | Name and rename, approve, reject or revoke a device |

  Business-page container choices remain under discussion. The existing shared-layer interaction rules apply when reusing these components.

  A drawer never opens a second drawer or a modal for its own form: the form replaces the drawer's content and returns to it. Short confirmations tied to one item, such as withdrawing an upload or choosing a recovery folder, use a popover next to the action.
- Dialogs use the app component to manage focus, Escape, the backdrop and focus restoration. Withdraw, archive and discard unsaved changes use explicit action verbs, and withdrawal focuses Cancel first. A registration already saved offline can be left normally.
- Brief feedback uses the shared message component and an accessible status live region. Shared-drive disconnection, awaiting publishing, conflicts, revoked permissions and upload failures stay at the related location and show the actions available. Admin entries the user has no permission for are removed from the common action area; when an initiated operation is rejected, the reason is explained.
- Buttons, links and table pagination support the keyboard. Sortable column headers are buttons and convey the sort direction. Every file selection has a click-to-choose entry. Overlays and sticky areas keep focus visible, and with the system reduced-motion setting, the target state shows directly.

## Interface Language

- **Drawer access.** The same language toggle is also present in every shared drawer header, beside any existing actions, so the modal drawer does not block language switching. Changing language keeps the mounted form, entered values and focused toggle; the page toolbar is allowed to wrap on narrow screens so status, language, account and sign-out remain reachable.
- **Placement.** A compact language toggle sits on the right side of the app bar, between the shared-drive status and the account entry, and in the top-right corner of the sign-in and registration card. Styling follows [DESIGN.md Language Toggle](DESIGN.md#language-toggle).
- **Label.** The control shows only the target language: "EN" while the UI is in Chinese, "中文" while it is in English. The target language name is written in its own language.
- **Semantics.** The control is a real button with the accessible name "Switch language" (切换语言) in the current UI language. Because the visible label names the target language, the accessible name also states it (e.g. "Switch language: English"), and the label carries the matching `lang` attribute. If a later variant opens a list of languages, it uses `listbox` semantics and marks the current language with `aria-selected`.
- **Default and memory.** First launch follows the browser language (`zh-*` → Chinese, otherwise English). An explicit choice is remembered and takes precedence on later visits.
- **Switching.** Switching is instant, with no reload or new sign-in. Form input, filters, selection, focus and scroll position are kept. UI text, the page title, the `lang` attribute of the document, component library text, date formats and accessible names update together.
- **User data.** User data is never translated: test names, folders, file names, vehicle identifiers, comments and other stored values display as entered.
- **Text length.** Layouts tolerate English strings about 30–50% longer than Chinese. At 1024 px, button labels, table headers, filters and app-bar items are never truncated; labels wrap or the layout reflows instead.
- **Acceptance.** Verified by [PRD acceptance case AC17](PRD.md#7-first-release-acceptance-criteria) and [Browser Acceptance](#browser-acceptance).

## Canonical UI Map

Each component is established by the first frontend slice. The shared owners and business entry points are listed below.

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
| --- | --- | --- | --- | --- |
| Select/Listbox | Ant Design Select | [Components and Feedback](#components-and-feedback) | Member, validity; vehicle-identifier input remains under discussion | Keyboard, popup, options in both languages |
| Date | Ant Design DatePicker | [Navigation and Data Lists](#navigation-and-data-lists) | Single date, date range | Keyboard, local date, narrow screen |
| Form | Ant Design Form with shared feature-specific validation | [Key Flows](#key-flows) | Register, edit, import | Value retention, field focus, duplicate submission |
| Scrollbar | Shared app styles | [Visual specification](DESIGN.md#elevation--depth) | Page, table, drawer | Horizontal and vertical overflow, keyboard and high-contrast mode |
| Toast | Shared app message component | [Components and Feedback](#components-and-feedback) | Success, info, warning, failure | Status is announced; persistent failures stay visible |
| CRUD | Ledger and resource routes with operation feedback | [Key Flows](#key-flows) | Details after registration, back to list, per-item withdrawal | Context restoration, permission and failure branches |
| Language switch | Shared language toggle and app locale provider | [Interface Language](#interface-language) | App bar, sign-in and registration card | Accessible name and state, instant switch keeps state, no mixed-language text, PRD AC17 |

## UI Acceptance

### Five-Pass UI Review

When adding a page or changing an existing UI, review in the order of the table below. In each pass, check the affected pages against the pass criteria and fix the issues found before the next pass.

| Pass | Checks | Pass criteria |
| --- | --- | --- |
| Pass 1 · Structure | Module order, redundant areas, placement of key information | Areas follow the order in which users complete the task. The first screen confirms the current scope and shows the next step; important actions and statuses sit near their content. Duplicate areas are removed. |
| Pass 2 · Visual hierarchy | Heading sizes, whitespace rhythm, card density, button weight, image placement | Titles, body text and supporting information have a clear hierarchy. Related content is grouped, and spacing between areas is regular. The primary action is easy to identify. Where cards or images exist, their density, placement and size support the reading order. |
| Pass 3 · Interaction states | Hover, keyboard focus, loading, empty states, errors, switch feedback, motion | Interactive controls give clear feedback. Real waits are indicated. Empty states distinguish no data from no matches, and errors state the cause and an actionable next step. After a switch, position and state are clear, and motion respects the reduced-motion setting. |
| Pass 4 · Content | Empty phrases, clichés, templated copy, target-user vocabulary | Titles, buttons and feedback use terms familiar to calibration engineers. Actions state what they do and which record they affect; errors state how to recover. Repeated explanations and modifiers without real information are removed. |
| Pass 5 · Component system | Reusable components, spacing, corner radius, font size, color, shadow, state logic | Similar filters, tables, drawers and feedback use the shared components and visual values. Each overlay uses the level the [overlay rule](#components-and-feedback) assigns, and overlays are not stacked for one task. The same action has consistent naming and state logic across pages. |

### Browser Acceptance

- After implementation, verify direct project registration with only vehicle identifier and test name, unified registration/file search, nested folders and team organization, basic edits by team members, validity changes only by the submitting member, and readable record/folder history. Check target behavior against the reviewed PRD before accepting the adjusted UI.

- Compare the first-release test ledger, record details and project files for consistent fonts, spacing and control states. The company-standard Windows browser is the primary acceptance environment. At 1440 px and 1024 px, check that the sidebar, filters, all ledger columns and the primary action are visible together, and at 200% zoom check navigation, scrolling and focus. Cover long Chinese text, vehicle identifiers and long file names.
- Following the [PRD first-release acceptance cases](PRD.md#7-first-release-acceptance-criteria), check keyboard registration, returning after a search, Excel preview, file selection and download. Cover test records without attachments and later supplementary uploads, empty projects/folders, no filter matches, clearing the search term and Chinese IME input, loading and failure. Status text matches the actual data, and pagination and focus are restored.
- Check offline saving, awaiting publishing, permission denial, version conflicts and partial upload failure. Saved and published must be distinguishable. With a partial upload failure, the other published items remain viewable by authorized members. When rapidly opening and closing the drawer and with reduced motion, the list and focus stay consistent.
- Check every page in both Chinese and English according to [PRD acceptance case AC17](PRD.md#7-first-release-acceptance-criteria). Switching from the app bar and from the sign-in card is instant and keeps form input, filters, selection, focus and scroll position. No mixed-language leftovers appear in labels, messages, component library text, dates or accessible names; user data stays untranslated. At 1024 px, no English button label is truncated.
- With external internet access turned off, open the local program and check fonts, the logo, controls and the Chinese fallback. In the browser network panel, confirm that fonts and the logo are both loaded from the local service.
