# STLA-TDM UI Interaction Contract

This contract applies to the calibration test workspace in a local browser on Windows. [DESIGN.md](DESIGN.md) is authoritative for visuals. The conventions below guide first-release implementation and acceptance; the project is currently in the design phase.

## Business Basis

| UI scope | Basis |
| --- | --- |
| Registration, Excel import, supplementary upload and lookup | [PRD user flows](PRD.md#3-user-workflows) |
| Permissions for members, devices and file operations | [PRD test fields and permissions](PRD.md#6-test-fields-and-permissions) |
| Saved locally, shared publishing, retries and conflicts | [Architecture: how registration, sync and upload are persisted](ARCHITECTURE.md#6-how-registration-sync-and-upload-are-persisted) |

The UI supports Simplified Chinese (`zh-CN`) and English (`en-US`). The component library, dates and accessible names follow the selected locale. On first launch, the UI follows the browser language: `zh-*` uses Chinese, anything else uses English. The user's choice is remembered and applied on later visits; see [Interface Language](#interface-language). Test dates show the local calendar date, and audit times are converted from UTC to local time. The accessibility target is [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/).

## Home Page Skeleton

The home page is the project ledger that an approved engineer sees after signing in. Opening a project shows independent existing records across its categories and named tests. Its table follows spec #45: vehicle identifier, test name, date, engineer, battery configuration, validity, attachment count and shortened Comment; the full Comment is in the right-hand drawer. Closing details preserves the current filters and page. During the compatibility transition, category navigation still opens the legacy named-test list and its registration/import actions; the category/test-specific guidance below describes that retained path. Direct project registration is a subsequent slice. When there are no projects, the page points to New project.

~~~text
App bar   Stellantis │ STLA-TDM          Shared-drive status  EN  Account
Left navigation                        Main area
  Vehicle / project selector           Breadcrumb
  ├─ Test ledger                       Current category  Import Excel  Register test
  │  └─ Category › Subcategory         Search / Test date / Validity / More filters
  └─ Vehicle resource library          Result count
                                       Test record table
                                                       Page number  Page size
~~~

### Navigation Hierarchy

- **App level.** The app bar provides shared-drive status, the language toggle and the account entry. Sync details show the pending sync count and the last successful sync time, and allow a retry when one is possible.
- **Project level.** Select a project to see its tests grouped by category, or open its resource library.
- **Test level.** Select a named test to view and add its records. The breadcrumb returns to the project overview.
- **Content level.** The test ledger expands by category and subcategory; the current category opens a record list, and clicking a test name opens its details and originals. The vehicle resource library is organized by folder, and each sibling folder opens its own file list.

### Area Responsibilities

| Area | What the engineer does here |
| --- | --- |
| App bar | Confirm they are using STLA-TDM, see the current account and shared-drive status, and switch the interface language. |
| Left navigation | Confirm the vehicle and test category, or switch to that vehicle's resource library. |
| Breadcrumb, title and actions | See the current category clearly and start a registration or Excel import directly. |
| Filter bar | Narrow results within the current category by VIN, test name, date and validity, and expand further conditions as needed. |
| Test ledger | The result count above the table header shows the filter scope at a glance. Scan test name, date, VIN, vehicle, executing engineer, validity and attachment count. Click a name to open details. Loading, empty category, no filter matches and read failures are reported here. |
| Pagination | Continue to the next page or change the page size. |

### Scroll Order and Action Entry Points

From top to bottom, the page answers **"Which vehicle and category am I in" → "What can I do now" → "How do I narrow it down" → "How many records match" → "Which records are there"**. The first screen shows the result count, table header and first records; reading further down covers the rest of the page, with pagination at the end. On narrow screens, the current vehicle and the "Vehicles and categories" (车型与分类) entry appear above the title, and selecting a category returns to the ledger title. At phone width, the test name, date and validity show first; other fields are available in the test details. Returning to the list restores the previous reading position; see [Navigation and Data Lists](#navigation-and-data-lists).

| Step | Action and location |
| --- | --- |
| In a category that allows registration | **"Register test" (登记试验)** is the home page's primary button, on the right of the title row before the filter bar. The secondary button "Import Excel" (导入 Excel) is on the same row. An empty category uses the same registration entry. |
| Locating a record | Search directly in the filter bar. With no matches, the result area offers "Clear filters" (清除筛选); on a load failure, the same place offers "Retry" (重试). |
| Opening test details | Click the test name in the table. The upload entry is in that test's originals section, and downloads sit next to each available attachment. |
| Importing a spreadsheet | Start the import from the title row. "Confirm import" (确认导入) appears after field mapping and the row-by-row preview; the target is always the category from which the import started. |

### Prototype Layout

The home page uses the sidebar layout: the left side shows the vehicle and category tree, suited to browsing categories in sequence. The "Hide sidebar" (隐藏侧栏) button at the left end of the app bar collapses the sidebar so the ledger fills the main area; "Show sidebar" (显示侧栏) restores it. When collapsed, the breadcrumb still shows the current vehicle and category, and filter, list and pagination state are unchanged. Below 1024 CSS px, the "Vehicles and categories" (车型与分类) entry expands the navigation and this button is not shown.

Sign-in and registration share one page, and signing in leads directly to the ledger. The account and password fields have icons, and their labels float up when focused or filled. The language toggle is in the top-right corner of the card. The links at the bottom, "No account yet? Register" (还没有账号？注册) and "Already have an account? Sign in" (已有账号？登录), switch between the two modes. After a switch, the heading, form and page title update together and focus moves to the heading. Sign-in supports showing or hiding the password, submitting with Enter and filling in the demo account. Registration demonstrates validation of empty values, duplicate accounts and password length, and on success returns to sign-in with the account filled in. Demo registration data stays in the current page's memory and is cleared on leaving the page. Field errors appear inline, and keyboard focus returns to the related field. Production account sign-in and device approval follow the product requirements.

## Navigation and Data Lists

- The app bar holds the global shared-drive status, the language toggle and the account entry. The sidebar selects the vehicle and test category; the vehicle resource library is a parallel entry under the same vehicle. Category paths use display names, and links use stable IDs. The current category is shown as the page title, and the breadcrumb is navigable.
- The test list keeps name, date, VIN, actual vehicle, executing engineer, validity and available attachment count. Common conditions sit in the first row (VIN or test name, test date, validity); "More filters" (更多筛选) holds conditions such as vehicle and executing engineer. The resource list shows name, folder, uploader and time, and is searched by file name.
- The browser pages through the local API, 25 items per page by default, sorted by test date descending and then a stable key. Changing filters returns to page 1, and the page number is corrected after data changes. Search terms may contain VINs and are kept in the list state of the current page session. Returning from details restores the original category, filters, sort, page, scroll position and focus on the original record.
- The search box has an accessible name and a keyboard-operable clear button. Text input updates results 300 ms after typing stops, and Enter submits immediately. Requests pause while a Chinese IME is composing, and responses superseded by newer conditions are ignored.
- While waiting for the first results, the table body shows a uniform loading indicator and keeps the header and filters. During input debounce, the prototype shows "Searching" (查找中) above the table header while current results stay readable. An empty category keeps "Register test" (登记试验). No filter matches offers "Clear filters" (清除筛选). A read failure shows the cause and a retry. Offline reads state the cached scope and continue to show available records.
- Records open through their name links. Desktop uses a 480 px modal detail drawer; narrow screens use a separate detail view. Opening moves focus into the details, and closing returns it to the original record. The table area scrolls horizontally; the first name column and all actions are keyboard accessible, and truncated names, VINs and paths can be viewed in full.

## Key Flows

| Scenario | Entry and result | Failure, waiting and recovery |
| --- | --- | --- |
| Sign-in and device enrollment | Sign in, choose the shared folder, request the device and enter the team workspace. While awaiting approval, show the current status and available actions. | Keep the current position in the flow, and show retry, keep waiting or sign in again according to the cause. The server-side authorization result is authoritative. |
| Registration and editing | "Register test" (登记试验) opens the form in the record drawer, so the ledger stays readable beside it. Saving switches the same drawer to the details of the new record so the engineer can continue with uploads. "Edit" (编辑) replaces the details with the form in the same drawer; saving or cancelling returns to the details, and closing the drawer restores the ledger context. | Form errors keep the input and move to the first error. Offline registration shows "Saved locally, awaiting sync" (本机已保存，等待同步) and updates the status after publishing is confirmed. A version conflict shows the local draft and the published values side by side for an authorized person to resolve. |
| Review and validity decision | Details show basic test information and validity first, then the originals. The executing engineer makes the decision from the same place. | Waiting, successful publishing and conflicts use explicit text. For operations without access, show the server's response and keep viewable content. |
| Excel import | "Import Excel" (导入 Excel) on a test's ledger opens the import as its own page below that test (`…/import`), with the test in the breadcrumb. The page walks through file choice, field mapping, row-by-row preview and confirmation. The result shows imported and skipped rows, and "Back to test" (返回试验) returns to the test's ledger. | Field errors in the preview can be corrected in place or skipped, and repeated submit clicks process only the same batch. A failed submission keeps the mapping and retryable data. |
| Upload and download | Details or resource folders offer file selection; supplementary test uploads also offer folder selection. Test records and resources use the same upload component. Each upload batch keeps time, uploader and Comment, and each item keeps its original name and folder hierarchy. | Show transfer, verification, awaiting publishing and failure per item. Downloads are offered after shared publishing is confirmed. Published items remain available, and failed items can be re-uploaded by selecting the source file again. |
| Withdraw upload item | "Withdraw" (撤回) appears next to withdrawable items. The confirmation dialog shows the original name and the consequence: "After withdrawal, the item is removed from the download list; the original stays on the shared drive" (撤回后将从可下载列表移除，原件保留在共享盘). | On failure, keep the item and show the cause. On success, record audit information and return focus to the item or the nearest available action. |

## Components and Feedback

- Ant Design forms, selectors and calendars use the same theme and the selected locale. Calendars support keyboard entry and an operable popup. Form labels are independent of placeholders, errors are associated with fields through text, buttons keep their width during submission, and duplicate submissions are merged. Sign-in supports password managers, pasting and an accessible show/hide password control.
- **Choosing an overlay.** The form a task takes depends on how much it holds and whether the engineer needs to read the page beside it. See [Overlay Levels](DESIGN.md#overlay-levels) for the visual treatment.

  | Level | Use when | Current uses |
  | --- | --- | --- |
  | Page | Many steps or a wide editable table, with no need to read the ledger at the same time | Excel import, team, shared-folder setup |
  | Drawer (right) | Details, a record form or a result list that is read or filled in against the ledger | Test details, register and edit, project originals check, shared-drive status |
  | Modal (centered) | A short decision that blocks until answered | Name and rename, new test, approve, reject or revoke a device |

  A drawer never opens a second drawer or a modal for its own form: the form replaces the drawer's content and returns to it. Short confirmations tied to one item, such as withdrawing an upload or choosing a recovery folder, use a popover next to the action.
- Dialogs use the app component to manage focus, Escape, the backdrop and focus restoration. Withdraw, archive and discard unsaved changes use explicit action verbs, and withdrawal focuses Cancel first. A registration already saved offline can be left normally.
- Brief feedback uses the shared message component and an accessible status live region. Shared-drive disconnection, awaiting publishing, conflicts, revoked permissions and upload failures stay at the related location and show the actions available. Admin entries the user has no permission for are removed from the common action area; when an initiated operation is rejected, the reason is explained.
- Buttons, links and table pagination support the keyboard. Sortable column headers are buttons and convey the sort direction. Every file selection has a click-to-choose entry. Overlays and sticky areas keep focus visible, and with the system reduced-motion setting, the target state shows directly.

## Interface Language

- **Placement.** A compact language toggle sits on the right side of the app bar, between the shared-drive status and the account entry, and in the top-right corner of the sign-in and registration card. Styling follows [DESIGN.md Language Toggle](DESIGN.md#language-toggle).
- **Label.** The control shows only the target language: "EN" while the UI is in Chinese, "中文" while it is in English. The target language name is written in its own language.
- **Semantics.** The control is a real button with the accessible name "Switch language" (切换语言) in the current UI language. Because the visible label names the target language, the accessible name also states it (e.g. "Switch language: English"), and the label carries the matching `lang` attribute. If a later variant opens a list of languages, it uses `listbox` semantics and marks the current language with `aria-selected`.
- **Default and memory.** First launch follows the browser language (`zh-*` → Chinese, otherwise English). An explicit choice is remembered and takes precedence on later visits.
- **Switching.** Switching is instant, with no reload or new sign-in. Form input, filters, selection, focus and scroll position are kept. UI text, the page title, the `lang` attribute of the document, component library text, date formats and accessible names update together.
- **User data.** User data is never translated: test names, categories, folders, file names, VINs, comments and other stored values display as entered.
- **Text length.** Layouts tolerate English strings about 30–50% longer than Chinese. At 1024 px, button labels, table headers, filters and app-bar items are never truncated; labels wrap or the layout reflows instead.
- **Acceptance.** Verified by [PRD acceptance case AC17](PRD.md#7-first-release-acceptance-criteria) and [Browser Acceptance](#browser-acceptance).

## Canonical UI Map

Each component is established by the first frontend slice. The shared owners and business entry points are listed below.

| Capability | Canonical owner | Source of truth | Allowed variants | Verification |
| --- | --- | --- | --- | --- |
| Select/Listbox | Ant Design Select | [Components and Feedback](#components-and-feedback) | Vehicle, member, validity | Keyboard, popup, options in both languages |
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

- Compare the first-release test ledger, test details and vehicle resource library for consistent fonts, spacing and control states. The company-standard Windows browser is the primary acceptance environment. At 1440 px and 1024 px, check that the sidebar, filters, all ledger columns and the primary action are visible together, and at 200% zoom check navigation, scrolling and focus. Cover long Chinese text, full VINs and long file names.
- Following the [PRD first-release acceptance cases](PRD.md#7-first-release-acceptance-criteria), check keyboard registration, returning after a search, Excel preview, file selection and download. Cover test records without attachments, empty categories, no filter matches, clearing the search term and Chinese IME input, loading and failure. Status text matches the actual data, and pagination and focus are restored.
- Check offline saving, awaiting publishing, permission denial, version conflicts and partial upload failure. Saved and published must be distinguishable. With a partial upload failure, the other published items remain viewable by authorized members. When rapidly opening and closing the drawer and with reduced motion, the list and focus stay consistent.
- Check every page in both Chinese and English according to [PRD acceptance case AC17](PRD.md#7-first-release-acceptance-criteria). Switching from the app bar and from the sign-in card is instant and keeps form input, filters, selection, focus and scroll position. No mixed-language leftovers appear in labels, messages, component library text, dates or accessible names; user data stays untranslated. At 1024 px, no English button label is truncated.
- With external internet access turned off, open the local program and check fonts, the logo, controls and the Chinese fallback. In the browser network panel, confirm that fonts and the logo are both loaded from the local service.
