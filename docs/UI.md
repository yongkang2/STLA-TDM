# STLA-TDM Frontend Visual Specification

## Approved Design Direction

The team management page uses the approved expandable roster (variant A) from the team management comparison. It replaces the two stacked approval panels with Members & devices and Join requests tabs on `/team`. The first tab is the default. Device actions remain under their member. The `/join` entry panel adds an editable application name and read-only device details before submission. Existing account-menu placement, other routes, local sign-in and shared-folder selection are carried forward. The team API extends role selection and roster editing while preserving member IDs and published record attribution. See AC02 for verification.

The [glass prototype](../prototype/glass/index.html) is the visual reference for the current development interface, from sign-in and registration through team setup, project work and administration. Open the file locally and use the prototype navigator to select a screen. The navigator, sample data and layout comparison switch are demonstration controls.

The approved refinements here govern account fields, the Projects header, sidebar label transitions, and the signed-in avatar, focus and hover treatments, drawer corners, and the language switch. They supersede those details in the prototype. Existing routes, account and project actions, permissions, and stored data follow the same contracts.

The approved project editing and file-pane decisions supersede the project Rename dialog, right-pane folder controls and cards, and implicit Test data upload destination on the Glass baseline at `ede8587`. The [PRD](PRD.md#2-core-features) owns permissions and the storage and publication contracts.

| Capability / disposition | UI entry and links | Data and API | Evidence |
| --- | --- | --- | --- |
| Create and edit project / replace Rename | New project and Edit project share three fields. Project paths retain their IDs. | Versioned catalog mutation adds icon and description editing. Older name requests and receipts remain readable. | Create, edit, permission and version checks |
| Folder management / relocate | Left tree toolbar. Folder and record links retain their IDs. | Use existing folder operations and access checks. | Top-level and child creation, rename, narrow layout |
| File list and add / replace and extend | Right pane shows files with a browse summary and explicit upload destination. Drag feedback appears in the active folder. | Use existing upload, retry, move and download operations. | File drop, summary destination, record link and retry |

| Surface | Treatment | Reading order |
| --- | --- | --- |
| Account panel, toolbar and sidebar | Translucent blue-gray fill, narrow directional highlight and soft shadow. Keep the panel edge visible against the lightest background. | Put persistent labels above the rounded, outlined account fields. Keep the leading icon, value and password visibility control in separate inline spaces. The wordmark and background orbit frame the form. |
| Menu, confirmation and detail drawer | Carry the same edge lighting into the overlay. Give text and editable fields a denser backing. | Show the item or decision first, supporting context next and actions together. |
| Calendar, project cards and tables | Use light, mostly opaque surfaces, fine dividers and restrained shadows. | In activity rows lead with the record name. Follow with the action, project and actor; align times separately. In project cards lead with the name and description, then counts and last update. |

Give navigation items, folders and activity rows rounded hover and selection backgrounds. Center each icon in its collapsed hit area. A record's validity uses a localized label, icon and semantic color. A separate pending-sync label belongs to the affected record. Honor reduced transparency with solid surfaces and maintain visible boundaries and focus in forced colors.

The desktop glass sidebar starts at 238 CSS px, resizes from 200 to 360 px and collapses to a 64 px rail. Keep the prototype's separate sidebar width, selection and reorder transitions. Below 1024 CSS px the navigation uses a left drawer. The account pages use the light glass palette.

## Theme implementation

The current appearance is owned by the approved Glass prototype and implemented in `web/src/app/glass.css`, `web/src/app/theme.ts` and relevant feature styles. Keep the light account and workspace surfaces and accessible overlay boundaries.

## Colors

Blue marks selection, links and primary actions. Validity has text plus a status dot. Errors and offline warnings retain labels/icons. Focus must remain clearly visible; high-contrast mode uses system colors.

## Typography

Use the prototype's Segoe UI font stack with Microsoft YaHei UI/standard system fallbacks. Preserve original user names, vehicles and file names. Page titles use the prototype's responsive 26–36 px scale; body/control labels remain readable at narrow widths and browser zoom.

## Layout

Desktop sidebar: 238 px, fixed full height, wordmark above navigation and account row anchored below the scrolling project list. Toolbar: 51 px with breadcrumb, date and language. The workspace gap adapts to the viewport. Calendar/activity lead Overview; project cards follow. Projects show a title/description, segmented switch with search, then the active view. Project files has a 200 px tree alongside folder content.

Below 1024 px use the left navigation drawer and wrapping project controls. At 680 px and below, open the file tree from the Folders button. Constrain horizontal scrolling to table regions; drawers fit the viewport. Match the 390 px prototype hierarchy without document overflow.

## Components

### Language Toggle

Show a globe and the target language, EN or 中文, in the signed-in workspace toolbar. Account, team entry and drawer views follow the active language. Preserve workspace state when switched.

### Overlay Levels

The exposed drawer edges share the rounded shape of the drawer surface and its shadow. Record details/forms use LayerDrawer, short name/destination decisions LayerModal. Workspace overlays use light surfaces, a subtle border and the existing level-specific scrim/shadow. The [interaction contract](#components-and-feedback) owns focus, dismissal and flow.

The approved toolbar material is variant A, a continuous blue-gray frosted surface with 6 px backdrop blur, 110% saturation, a quiet edge highlight and a soft shadow. The local comparison is captured on `prototype/toolbar-glass` at `781657a`, in `prototype/glass/toolbar-prototype.html`. Reuse that material for navigation and floating controls. Keep tables, calendars and forms on solid or denser surfaces. Light drawers and confirmations use the same 19% blue-gray scrim, with the confirmation panel more opaque. Reduced transparency uses solid surfaces, and forced colors use system borders and foregrounds.

The shared material values live in `web/src/app/glass.css`. The header is a single 51 px surface with a 16 px radius. At rest its background uses `--glass-glint`, `--glass-wash` and `--glass-tint`, and its edge and shadow use `--glass-edge` and `--glass-lift`. These repository values make the accepted style reproducible independently of the local comparison branch.

### Motion

Match the approved prototype's transitions and reduced-motion behavior where this specification leaves them in effect. Keep sign-in entrance and replay behavior.

Follow the [Apple HIG motion guidance](https://developer.apple.com/design/human-interface-guidelines/motion). Brief feedback follows the action and remains interruptible. Drawers move from their anchor, and populated file results fade in place. The toolbar gains a denser tint when content scrolls beneath it while the controls stay in place. With reduced motion, show the final state immediately. These durations and visual effects are choices for this web application.

| Interaction | Existing implementation | Observable acceptance |
| --- | --- | --- |
| Drawer and short modal | `LayerDrawer` and `LayerModal` in `web/src/app/Layers.tsx`. Panel movement is 220 ms and mask/foreground fade is 150 ms. | Drawers enter from their opening edge. Rapid close and reopen settles on the final request. Escape closes the eligible layer and focus returns to its trigger. |
| Sidebar and project order | Sidebar width settles over 220 ms. Sibling rows settle over 150 ms. | Labels do not jump, the active marker reaches the selected row, and both pointer dragging and Alt+arrow ordering work. |
| Content and file results | Section reveal is 170 ms. Populated file results fade over 160 ms. | The current route and context remain correct during rapid switching. Loading and empty file states retain their compact region. |
| Reduced motion | CSS and `reducedMotion()` select the final state. | Controls remain usable with no positional transition or fade. |

## Verification

Compare the development interface with the approved glass prototype at 1440 and 390 px in both locales, including keyboard and reduced motion. See the [verification record](ACCEPTANCE.md#verification-history) for actual results and environment limits.

## Interaction contract

The PRD owns business rules. Apply the refinements below and use the approved Glass prototype for the remaining visual and transition decisions.

## Glass redesign interaction rules

- Move one selection highlight between sidebar items or tabs. Keep the labels still. Fade sidebar labels early during collapse and reveal them after the panel starts to widen during expansion. Align the icons and move the content in the same transition. The collapsed Projects icon opens its submenu directly. Preserve keyboard access and an accessible name for every icon-only action.
- Expand project groups with a rotating chevron. Edge dragging resizes the desktop sidebar; when a project is reordered, adjacent rows move aside and settle into the new order.
- Pressed buttons compress slightly and settle on release. Menus open near their trigger and record drawers enter from the side. Keep the brief spring response on controls and the quiet reveal on reading content as shown in the prototype. Rapid input must settle on the last selection. With reduced motion, show the final state immediately.
- For an empty ledger, offer New record to an authorized editor. For an empty search or filter result, offer the matching clear action. Track pending synchronization on each affected record independently of its validity judgment.
- Closing a modified record form asks whether to discard changes and initially focuses Continue editing. Returning to editing preserves entered values. Closing an unmodified form returns directly to its context.
- Online administrators can move projects and published records to the recycle bin. Project confirmation uses a modal. Record confirmation replaces the drawer body, focuses Cancel, and returns focus to the action on cancellation. Restore a project before separately recycled records. Active record and activity views remove recycled content when they next refresh.

For redesign acceptance, exercise the same controls with pointer and keyboard, including rapid navigation, a collapsed project submenu and Escape from a modified form. Check the account panel, setup, a populated ledger, an empty result and an overlay at desktop and narrow widths in both locales. Verify reduced-motion behavior, focus restoration and that a long file name cannot widen the document.

## Home Page Skeleton

Overview is the signed-in landing page. A full month calendar and selected day's activity sit above project cards. The project filter affects calendar, activity and cards. Calendar arrows navigate dates with visible focus; Today and month controls remain available. Activity with a record opens that record drawer in Test records; ordinary uploads open their current folder in Project files. Cards show name, description (or the empty-description fallback), record/file counts and last update and open Test records. New project is beside the cards.

### Navigation Hierarchy

The sidebar has the Stellantis wordmark, Overview and a collapsible Projects group. Its title button shows a folder and a chevron beside the title. The title and the trailing New project button share one rounded hover surface with separate click areas. Child rows, including their icons and selection highlight, are indented beneath Projects. In the scrolling list and rail flyout, project names use one line with a trailing ellipsis at the available width. Truncated names show the full value on hover or keyboard focus. Drag the project row to reorder it, or focus its link and press Alt+Up or Alt+Down. The folder icon and archive tag retain their space. The account row shows the name and localized role beside a fixed person avatar for members and a person with a shield for administrators. The account menu offers Team approval and Recycle bin to online administrators, Shared folder and Sign out. Shared folder reuses the path, check, change and sync-status dialog. The toolbar shows `STLA-TDM / Overview` or the project name, local date `YYYY.MM.DD` and language toggle. Unavailable shared storage shows a page-top banner.

On screens narrower than 1024 CSS px, a toolbar button opens navigation in a left drawer, with a named dialog, focus containment, Escape/backdrop dismissal and focus restoration. Escape dismisses an open project-name tooltip first. Selecting a project closes the drawer.

### Area Responsibilities

The project page shows its icon, name and description. Use the same icon in the project list, Overview cards and page header. New project and Edit project use one name and description form with a four-column grid of twelve single-select glyphs. Both expose localized icon names to assistive technology. Edit project also shows the localized name on hover or keyboard focus. Mark the selected glyph with a check. One segmented switch chooses Test records or Project files; project search is on the same row. Search waits 300 ms, submits immediately on Enter, pauses for IME composition and aborts superseded requests. Grouped Test records and Project files replace the active view in the same page; Clear search or Escape returns to the originating view. Existing query links resolve here.

Test records exposes the section title, count, validity filter and New record. Columns are vehicle identifier, test name, date, engineer, battery configuration, validity (text and color), attachment count and shortened Comment. The service pages results; a single page has no pager. Horizontal scrolling is confined to a named focusable table region with the identifier column fixed. Closing a drawer preserves the ledger page/filter/scroll context.

Project files pairs the left folder tree and its New folder and Rename folder controls with a right-hand breadcrumb, Add files and a file table. The All project files summary includes a folder column. Select a destination when adding files from the summary. A writable folder's file pane highlights the destination only during a file drag and starts the existing upload on release. Record originals link back to their record. File menus offer Move to… and Download. Test data is a normal root folder with a deterministic identity, localized default label and rename support; it cannot be moved or archived. Archived projects disable registration, edits, judgments, folder creation/rename, uploads and file moves; reads and downloads remain available.

All project files is a separate summary entry above the tree. Hide the untouched default Test data row until it has files, unfinished uploads or child folders, or is opened directly. Renamed folders remain visible. When the summary has no files or visible folders, Add files and dropping files open New folder with an explanation. After creation, the user can add or drop items into the new folder. Test data receives record originals. On desktop, the tree scrolls independently and caps the indentation of deep paths. Use a middle ellipsis for folder names that exceed the available width and show their full value on hover or keyboard navigation. The right breadcrumb shows the full path. At 680 CSS px and below, a Folders button opens a floating panel. Selecting a folder or saving a folder change closes it. Creation opens the new folder and expands its ancestors while retaining the other branches. Loaded file results fade in within the right pane and honor reduced motion.


## Navigation and Data Lists

Project file reads use the same compact region for pending, empty and failed results. A failed read identifies the affected folders and offers Retry. Successfully read files remain accessible in the summary. File rows take their natural height when available. Keep feedback in the file region and retain the surrounding navigation and toolbar.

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

Replacement changes follow the [migration and completion procedure](DEVELOPMENT.md#replacing-an-interface). The [PRD disposition](PRD.md#workspace-replacement-baseline) distinguishes retained service/data capabilities from offered browser controls. Old URLs resolve into the canonical map above.

## UI Acceptance

### Five-Pass UI Review

Check structure against the approved glass prototype, hierarchy and reading order, states and errors, bilingual content, and consistency of shared components. Use real integrated data flows and distinguish them from isolated sample-data previews.

### Browser Acceptance

Check installed Edge at 1440 px and 390 px: no document overflow, readable long names and Chinese labels, keyboard calendar/disclosure/segments/menus/drawers, reduced motion, sign-in and register → upload → find → download → edit/judge → history. Record source, environment and evidence. Company two-computer/SMB acceptance is outside #61.
