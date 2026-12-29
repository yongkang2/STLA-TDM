# STLA-TDM Frontend Visual Specification

## Approved Design Direction

Apply the approved prototype for the affected surface and any explicit replacements below. The [Glass register](DESIGN-DECISIONS.md) supplies baseline values. A later confirmed change replaces only the details it names. Preserve other behavior. Resolve any remaining conflict with the developer before changing that detail.

| Change | Applicable reference |
| --- | --- |
| Motion | [Current transitions](#motion) and [interaction rules](#glass-redesign-interaction-rules). For other FL decisions, use the [selection matrix](FLUIDITY-SPEC.md#1-confirmed-selection-register-and-supersession-matrix). |
| Materials and controls | [Overlay levels](#overlay-levels) and [action roles](COMPONENT-PLAN.md#acceptance-rules). VD-136 replaces the FL-007 surface treatment. VD-139 updates VD-137 and FL-009 for primary actions. |
| Project switching, sign-in and locale | [Desktop polish](POLISH-PLAN.md) updates FL-006 and VD-038/039. Preserve the workspace frame and isolate project-specific edits and rows. |

Phase batch lists and review gates record those deliveries. Use them for the named decisions or to reproduce a check. Current PR authorization follows the [delivery workflow](DEVELOPMENT.md#github-workflow).

The team management page uses the approved expandable roster (variant A) from the team management comparison. It replaces the two stacked approval panels with Members & devices and Join requests segments on `/team`. The first tab is the default. Device actions remain under their member. The `/join` entry panel adds an editable application name and read-only device details before submission. Existing account-menu placement, other routes, local sign-in and shared-folder selection are carried forward. The team API extends role selection and roster editing while preserving member IDs and published record attribution. See AC02 for verification.

The [glass prototype](../prototype/glass/index.html) is the visual reference for the current development interface, from sign-in and registration through team setup, project work and administration. Open the file locally and use the prototype navigator to select a screen. The navigator, sample data and layout comparison switch are demonstration controls.

The approved refinements here govern account fields, the Projects header, sidebar label transitions, and the signed-in avatar, focus and hover treatments, drawer corners, and the language switch. They supersede those details in the prototype. Existing routes, account and project actions, permissions, and stored data follow the same contracts.

The approved project editing and file-pane decisions supersede the project Rename dialog, right-pane folder controls and cards, and implicit Test data upload destination on the Glass baseline at `ede8587`. The [PRD](PRD.md#2-core-features) owns permissions and the storage and publication contracts.

Material Lab C (VD-136) retains the existing layout, navigation and business flows. The shared light theme owns input and button states. See [Motion](#motion) for the separate drawer and tab decisions.

| Capability / disposition | UI entry and links | Data and API | Evidence |
| --- | --- | --- | --- |
| Create and edit project / replace Rename | New project and Edit project share three fields. Project paths retain their IDs. | Versioned catalog mutation adds icon and description editing. Older name requests and receipts remain readable. | Create, edit, permission and version checks |
| Folder management / relocate | Left tree toolbar. Folder and record links retain their IDs. | Use existing folder operations and access checks. | Top-level and child creation, rename, narrow layout |
| File list and add / replace and extend | Right pane shows files with a browse summary and explicit upload destination. Drag feedback appears in the active folder. | Use existing upload, retry, move and download operations. | File drop, summary destination, record link and retry |

| Surface | Treatment | Reading order |
| --- | --- | --- |
| Sign-in, registration and team setup | The account panel bends the orbit at its perimeter through regular Glisse glass. Team setup uses frosted glass. Inputs and primary actions have solid backing. | Put persistent labels above outlined fields. Keep the leading icon, value and password visibility control in separate spaces. |
| Workspace toolbar, sidebar and floating file actions | The toolbar uses a single frosted Glisse pane. The desktop sidebar bends its ambient background. The floating file selection bar uses a compact lens. | Keep navigation, breadcrumb, date and actions on top of the optical layer. |
| Record details, registration, settings and file previews | Use a dense frosted shell with a lit edge. Keep the drawer tint stable during entry and exit. Record details, forms, settings sections and preview content have solid backing. | Show the title first, then text or edits and the relevant actions. |
| Menus, compact folder navigation and confirmations | Menus and floating pickers use a frosted surface with a lit perimeter. Narrow navigation and confirmations use denser tint. | Keep selection, keyboard focus and disabled states legible over the underlying page. |
| Overview, projects, test records, project files, search, team and recycle bin | Keep calendars, cards, trees, lists, tables and their headers on solid surfaces. Use fine dividers and restrained shadows. Use the same treatment for reports and other content pages. | Lead rows with the object name. Align dates and other metadata separately. |

Give navigation items, folders and activity rows rounded hover and selection backgrounds. Center each icon in its collapsed hit area. A record's validity uses a localized label, icon and semantic color. A separate pending-sync label belongs to the affected record. Honor reduced transparency with solid surfaces and maintain visible boundaries and focus in forced colors.

The desktop glass sidebar starts at 238 CSS px, resizes from 200 to 360 px and collapses to a 64 px rail. Align the collapsed navigation glyphs, settings gear and account avatar on the rail's centerline. Match the settings and account row spacing to consecutive navigation rows. Keep the prototype's separate sidebar width, selection and reorder transitions. Below 1024 CSS px the navigation uses a left drawer. The account pages use the light glass palette.

## Theme implementation

The Glass prototype governs layout and interaction. The current Tahoe materials and light control states are implemented in `web/src/app/glass.css`, `web/src/app/theme.ts` and relevant feature styles. Keep the light account and workspace surfaces and accessible overlay boundaries.

### Desktop workflow corrections (2026-12-17)

VD-132 to VD-135 refine the baseline. Only a successful empty ledger read offers the first entry. Failed reads offer retry and keep any cached records marked as stale. Restore clears the corresponding move notice. The fixed vehicle header stays above scrolling columns. Keyboard focus skips measurement rows and reveals the focused control. The record row menu offers details, files and permitted editing or recycling with confirmation. The project search clear button is inside the field. Team management identifies the existing administrator entry.

### Tahoe interaction refinements (2026-12-17)

- Page titles use the responsive 26–36 px scale and weight 670. Dialog and drawer titles retain their own level. Workspace section headings use 18 px at weight 600, body and primary action labels 15 px, and ledger headers, data and settings help 14 px. Compact metadata and badges use 13 px.
- Standard workspace actions use a 36 px height, 10 px radius and 600 weight. Filled blue marks the primary action. Secondary actions have a light outline. Compact row actions, icon controls, links, destructive actions and account entry controls retain distinct treatments. Keep settings actions at the lower right with the primary action last.
- VD-139 replaces the VD-137 primary gradient with P2. Primary fill moves from #2852a2 to #4267ad on hover and #22468a on press. Use an inset shadow with no translation or scaling. Project actions, settings and sidebar tools change foreground color and preserve their hit area. No underline or button shadow on data links or utility icons. The collapsed project menu uses 89% navigation tint, 10 px blur, 117% saturation and the sidebar selected row treatment.
- The team search icon expands to a focused field. Clear empties the query. Escape clears text first and closes the empty field on the next press. An empty field closes on blur.
- Preserve the complete wordmark at the minimum expanded sidebar width. Project names in cards, navigation, headings and breadcrumbs use single-line ellipsis and reveal the full name on focus or hover.
- The record drawer keeps the action row and three equal tabs stationary. Only tab content scrolls. Put the form and the active pane on solid surfaces. Keep upload progress separate from the list of original files. Align checkboxes, file icons, names, metadata and actions in columns. Preserve the extension when truncating. One selected item uses its normal download. Multiple items use the checked ZIP download.

## Colors

One deep blue, `#243882`, marks selection, links and primary actions in the signed-in workspace; selected backgrounds are lighter tints of it (for example `#dce5f8`). Business status colors are unchanged. Validity has text plus a status dot. Errors and offline warnings retain labels/icons. Focus must remain clearly visible; high-contrast mode uses system colors.

## Typography

Use Encode Sans (bundled in `web/public/fonts`) for Latin letters and digits, then Microsoft YaHei UI and Microsoft YaHei for Chinese, with Segoe UI as a system fallback. Keep the heading hierarchy and use the desktop text sizes above. Preserve original user names, vehicles and file names. Page titles use the prototype's responsive 26–36 px scale; body/control labels remain readable at narrow widths and browser zoom.

## Layout

Desktop sidebar: 238 px, fixed full height, wordmark above navigation and account row anchored below the scrolling project list. Toolbar: 51 px with breadcrumb, date and language. The workspace gap adapts to the viewport. Calendar/activity lead Overview; project cards follow. Projects show a title/description, segmented switch with search, then the active view. Project files has a 200 px tree alongside folder content.

Below 1024 px use the left navigation drawer and wrapping project controls. At 680 px and below, open the file tree from the Folders button. Constrain horizontal scrolling to table regions; drawers fit the viewport. Match the 390 px prototype hierarchy without document overflow.

## Components

### Language Toggle

Show one globe and target language (EN or 中文) at the top right of sign-in and registration, and in the toolbar after sign-in. Team entry and drawers inherit the active language. Preserve input and view state when switching.

### Overlay Levels

The exposed drawer edges share the rounded shape of the drawer surface and its shadow. Record details/forms use LayerDrawer, short name/destination decisions LayerModal. Workspace overlays use light surfaces, a subtle border and the existing level-specific scrim/shadow. The [interaction contract](#components-and-feedback) owns focus, dismissal and flow.

The toolbar uses one regular Glisse pane beneath the breadcrumb and actions. Its frost softens the shapes of passing search fields and view switches so their labels stay visually separate. Keep tables, calendars and forms on solid or denser surfaces. Light drawers and confirmations use the same 19% blue-gray scrim, with the confirmation panel more opaque. Reduced transparency and increased contrast use solid panels and unblurred scrims. Forced colors use system borders and foregrounds.

The 51 px toolbar uses 46% tint and 10 px blur in light mode, and 56% tint, 14 px blur and 74% backdrop brightness in dark mode. Keep the same tint, frost and lit perimeter during scroll and record drawer motion. Use the toolbar height as page scroll padding for keyboard focus. The desktop sidebar uses 34% light tint or 52% dark tint with a dedicated, marked ambient backdrop. The compact file selection bar suspends displacement during scroll and restores it after 140 ms of inactivity. Use Glisse for the project view selector and notification switch. Reduced transparency, increased contrast and forced colors remove the optical layers and use standard controls. Login language controls, selection popups and filter popovers follow the same accessibility preferences. Tables and file lists keep opaque headers, stable row geometry and distinct hover and selection treatments.

Use [Phase 5](COMPONENT-PLAN.md#acceptance-rules) roles for all actions. Action, DownloadAction and WidgetButton own fixed actions, downloads and composite parts respectively. Ant-generated actions share the same CSS. Use 32/36/44 px for compact, standard and identity actions, with existing toolbar and inline space constraints. ViewChoice and PreferenceSwitch use the desktop A2 lens allowance. Retain semantic native controls for form submission, password managers, selection and file picking.

The record drawer switches among Details, Files and Record history using a labeled segmented choice. Keep visited panels mounted through section changes and accessibility preference changes. Recent project searches support Down from the input, arrows, Enter and Escape. Preserve input focus on selection. The overview calendar indicates today with a red ring, selected days with a filled disk and events with separate dots. Month and year grids use directional keys, Home and End. Keep keyboard focus visible throughout. Settings use a single tab stop with directional selection.

VD-138 keeps the error border visible while an invalid input has focus. Hover and focus keep the input surface within the current theme, and focus adds a visible ring. Adjacent calendar dates use `#586980` on white. Settings track the active tab on both axes when labels wrap or the dialog resizes.

### Glass quality and scrolling cost

Developer rationale (2026-12-11, retained verbatim as requested):

> “玻璃拟态”显得灰蒙蒙像廉价塑料，核心是只堆了半透明底色和模糊，却漏掉了三个决定质感的小细节：一是卡片边缘那道 1px 的微弱高光内描边（撑起玻璃折射厚度），二是模糊底图之上的文字对比度底线，三是 `backdrop-filter` 在列表高频滚动时对 GPU 合成层的开销控制。

Apply the principle within the existing material hierarchy: project cards, tables and forms remain solid; do not turn them into glass cards. The current implementation already has localized glints, a dark inner edge and the 4.5:1 text floor. VD-130 adds a continuous faint 1 px light inner edge, preserving the tint, text colors, layout and motion. Contrast must be checked against the actual composited background, including content passing beneath a toolbar; blur alone does not guarantee legibility.

In dark mode the toolbar and sidebar use a subdued Glisse rim. Keep the highlight close to the graphite surface so the perimeter does not compete with navigation labels.

Limit backdrop filtering to the surfaces that benefit from it. Do not apply a filter independently to scrolling rows or add permanent `will-change`/`translateZ(0)` to every item. VD-131 replaces per-cell sticky-heading filtering with an opaque `#f4f7fa` header and `backdrop-filter: none`, while retaining level-2 glass on navigation. Count filtered elements and measure identical scroll workloads; fewer filtered elements alone is not proof of lower GPU time or a faster frame rate. See [MDN backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter) for backdrop-root behavior and [WebKit's rendering explanation](https://webkit.org/blog/3632/introducing-backdrop-filters/) for the additional rendering passes.

The developer approved B from the [project comparison](../prototype/glass/previews/tdm-glass-quality-live.html) on 2026-12-11 and requested its application with existing layout and motion unchanged. VD-130 adds `inset 0 0 0 1px #ffffff70` before the existing edge and lift on shared glass surfaces, including the toolbar, sidebar, drawer and dropdown menus. VD-131 supersedes only B8's header material. B10 retained the earlier tints, blur strengths, data surfaces, dimensions, sticky positioning and motion. A in the comparison preserves the earlier edge for reference. Completion evidence belongs to [B10 acceptance](VERIFICATION-HISTORY.md#glass-quality-experiment-b10-2026-12-11); B1 to B9 remain closed.

### Motion

Match the approved prototype's transitions and reduced-motion behavior where this specification leaves them in effect. The sign-in background plays on entry and replays on a single click outside the form and language control. With reduced motion, show the settled background.

When the workspace changes between light and dark, blend the ambient background over 220 ms. Use the target theme's text colors and a temporary tint under the desktop navigation labels during the blend. With reduced motion, switch the background immediately.

Follow the [Apple HIG motion guidance](https://developer.apple.com/design/human-interface-guidelines/motion). Brief feedback follows the action and remains interruptible. Drawers move from their anchor, and populated file results fade in place. The toolbar shadow changes over 160 ms when content scrolls underneath. Keep toolbar buttons fixed on press. Follow the [action feedback rules](#glass-redesign-interaction-rules). With reduced motion, show the final state immediately. These durations and visual effects are choices for this web application.

| Interaction | Existing implementation | Observable acceptance |
| --- | --- | --- |
| Drawer and short modal | `LayerDrawer` and `LayerModal` in `web/src/app/Layers.tsx`. FL-005 supersedes the fixed VD-007 tween. Use the [drawer and modal springs](FLUIDITY-SPEC.md#32-per-component-specification-26-components). | Drawers enter from their opening edge. Settings, ledger column and export dialogs, file preview and project recycle confirmations stay mounted through the exit fade. Scrims stay transparent from the end of the exit animation until removal. The fixed toolbar and sidebar keep their backdrop filters throughout record drawer motion. Rapid close and reopen settles on the final request. Escape closes the eligible layer and focus returns to its trigger. |
| Sidebar and project order | Sidebar width settles over 220 ms and the selection highlight slides over 200 ms. Sibling rows settle over 150 ms. | Labels do not jump, the active marker reaches the selected row, and both pointer dragging and Alt+arrow ordering work. |
| Content and file results | New route content settles over 170 ms with the workspace frame visible. Record tabs use directional feedback. See the FL-011 note below. Populated file results fade over 160 ms. | The current route and context remain correct during rapid switching. Loading and empty file states retain their compact region. |
| Reduced motion | CSS and `reducedMotion()` select the final state. | Controls remain usable with no positional transition or fade. |

**Record tab discrepancy.** FL-011 replaced the VD-007 in-place fade with a 140 ms directional transition over 12 px. The [record-tab-in animation](../web/src/styles/scope.css) uses 130 ms and 6 px. Preserve the implementation during unrelated work. Confirm the intended values before changing this transition or its acceptance baseline.

## Glass design baseline

The [Design Decisions Register](DESIGN-DECISIONS.md) records block status and the [reference previews](../prototype/glass/previews/). The following rationale preserves those decisions. The current Tahoe toolbar material is specified under [Overlay Levels](#overlay-levels). Other confirmed values remain in effect.

**Material by surface**

- The sidebar and sign-in panel use 48% tint, 9 px blur and 123% saturation. Drawers use 74% tint, 10 px blur and 117% saturation, with 89% tint on the narrow navigation drawer.
- Drawer and tab motion follow the [later selections](#motion).
- Toolbar: retain the 21 px radius and controls from VD-002. The Glisse layer replaces the original clear fill in standard contrast.
- Menus and dropdowns use the drawer material. Confirmation panels increase the tint to 91%.
- Tables, forms, calendars and project cards: solid or high-opacity surfaces, never glass.
- Team page: uses the workspace sidebar, toolbar and drawer materials; the roster table stays solid.
- No scroll-edge softening on the drawer header for now.

**Color use**

- Text in `#243882` means only "clickable or selected". Titles, static values and descriptions do not use it. Decorative avatar and project icon blocks keep the deep blue as brand identification.
- Text on glass uses only the body color `#1c2940` and the secondary color `#40546d`. The drawer's gray-blue label `#61728a` is replaced; the final value is set by measured contrast during development.
- State, selection and errors always carry a second cue besides color, such as text, an icon or font weight.

**Icons**

- Stroke width stays at 1.65 (the current value). Existing icons drawn at 1.6, 1.7 and 1.8 (language button, file area, sign-in page) move to 1.65, so every interface icon shares one weight, size and line style.
- Status and alert icons are line icons, not filled ones, so they match the rest of the set. A status still carries its text.
- Project icons are 12 pure line shapes with no characters, so they need no localization.
- One action always uses one icon everywhere (delete is the trash, close is the cross, add is the plus). Existing icons stay; new pages reuse them rather than introducing another.
- Optical centering nudges only icon-only buttons with asymmetric glyphs (add, download, upload). A button with a text label keeps its icon aligned to the text, never shifted.

**Images and avatars**

- The Stellantis wordmark PNG (1199×848) is the only bitmap. It stays a mask that takes the brand color of its surface. During development, confirm it carries an sRGB profile and stays sharp at Edge 200% zoom.
- Avatars are generated graphics and initials only. There are no uploaded photos, so no upload, crop or photo-privacy flow exists.
- Avatars come in two kinds, both chosen by the developer from the 2026-12-10 preview. Role avatars (administrator, member) in the sidebar account area keep the current style: a 10 px-radius light-blue block (`#d6e3f2`) with a 1.65 line glyph in `#243882`. Initial avatars in the team roster use a name initial on one of six low-saturation tints, assigned per person. The tints are `#dce5f8`, `#d5ebe8`, `#e7e0f3`, `#f4e4d3`, `#dfeadb` and `#efdbe4`, with initials in `#243882`, `#1c5a55`, `#4a3680`, `#7a4a14`, `#3b5f26` and `#7b2f55`. These extra hues appear only in avatars and are an exception to the single deep blue. A person keeps the same tint, and the initial plus the name keep identity from relying on color alone.

**Typography (chosen from the 2026-12-10 typography preview)**

- Titles keep their current tracking. The overview eyebrow uses 13 px with 0.06em tracking. Use 13 px or larger for secondary text. The font stack and weights do not change. Truncated text (long file names, breadcrumb items, table cells, sidebar labels) shows its full text on hover and keyboard focus; record numbers and other key identifiers are not truncated, including at Edge 200% zoom. One global tip shows the full text of any other ellipsized label; project links and folder names keep their own tooltips. Empty states with an action end with one action sentence.

**Selection and input (chosen from the 2026-12-10 input preview)**

- The battery configuration field offers the values most recently used in the project as suggestions on focus or typing, and still accepts any free text.
- A new registration defaults the test date to today and the executor to the signed-in member; the executor select can be searched by typing.
- Switches in Settings show state by color and knob position only, with no On/Off text (the user chose this over adding text; the knob position and the row label remain the non-color cues).
- Fixed rules: switches only in Settings list rows and checkboxes elsewhere; field widths match expected length; multiple fields stack vertically at one width with Tab following visual order; segmented controls only switch mutually exclusive views and carry no actions.

**Presentation (chosen from the 2026-12-10 presentation preview)**

- The experiment record right-click menu does not get an "open in new tab" item.
- A wide table that has more columns to the right shows a faint blue fade on its right edge, which disappears once scrolled to the end.
- Returning from a record or from search to a list starts at the top again (no scroll or page restore).
- Fixed rules: dialog buttons are at most three, Cancel on the left and confirm on the right, destructive confirm in red; no dialog at startup (use the in-page status line); one popover confirmation at a time; no multi-level pages inside a dialog or drawer; closing a drawer with unsaved edits still asks "Discard changes?"; one vertical scroll per list, wide tables scroll horizontally only inside the table area. Delete keeps its confirmation dialog (VD-096).

**Navigation and search (chosen from the 2026-12-10 navigation preview)**

- Project search runs automatically about 0.3 s after typing stops, shows a small spinner while it runs, and Enter searches at once.
- A long resource folder path collapses its middle levels into a "…" button that opens a menu of the hidden parent folders; the first and the last two levels stay visible.
- Fixed rules: the Registration/Files segmented control stays clickable when a project is empty or archived, with the page explaining why there is no content; the toolbar holds no action buttons; the account row stays at the sidebar bottom and stays visible in short windows; no search tokens.

**Menus and actions (chosen from the 2026-12-10 menus preview)**

- File and registration rows get a right-click menu with the same items as their "…" menu (multi-selected file rows get Download selected and Move). Items have 1.65 stroke icons, all or none within a group. Items that need more input end with an ellipsis (Move…, Rename…, Move to recycle bin…).
- Toolbar icon buttons keep their 30 px look but get a transparent 36 px hit area.
- Fixed rules: a context menu has about five items at most and no more than three groups; the destructive item (Move to recycle bin) comes last in red and keeps its confirmation dialog; the context menu hides items that do not apply, while "…" and account menus dim unavailable items and state why; context menus show no shortcuts; each view has one deep-blue primary button and Cancel is secondary; menu labels start with a verb and submenus go one level deep; the avatar opens Personal account. The breadcrumb keeps "STLA-TDM /" despite Apple's advice not to title with the app name.

**Layout and organization (chosen from the 2026-12-10 layout preview)**

- Project files retain sortable headings. The registration table initially shows all validity states and sorts by test date descending. Only the date heading reverses the order. Both tables get faint alternating row backgrounds, resizable columns (widths remembered per Windows user) and a sticky solid header while scrolling (VD-131 supersedes the original glass material). Long file names truncate in the middle and keep the extension.
- While the record drawer is open, its row stays highlighted with a 3 px #243882 left edge and a faint blue background.
- Sidebar collapse state, expanded folders and the last Registration/Files view are remembered per Windows user. There is no Ctrl+B shortcut; the desktop wordmark collapses the sidebar and the double chevron restores it.
- Fixed rules: no bordered boxes nested inside a card (use spacing and hairline dividers); split lines are 1 px; sidebar width stays within 200–360 px; every disclosure arrow points right when collapsed and down when expanded; the existing sidebar and drawer layout does not change.

**Content and charts (chosen from the 2026-12-10 content preview)**

- The overview activity calendar is the only chart. Its four kinds stay in the existing colors; the dots stay 6 px circles, with no shapes added.
- Select the calendar title to choose a month. Select the year to choose a year directly. The calendar omits monthly totals.
- A day cell shows no hover or focus tooltip; its accessible label stays "date, N changes".
- Keyboard: the calendar is one grid with a single tab stop on the current day. Arrow keys move by day or week, PageUp and PageDown change month, Home and End go to the first and last day of the month.
- Record numbers, shared-folder paths and error messages stay selectable and get a "复制 / Copy" button beside them; copying shows a glass bar "已复制 {value} / Copied {value}".
- Text over the login-page canvas keeps the contrast requirement. No embedded web views or image previews are added.

**Undo (chosen from the 2026-12-10 undo preview)**

- Deleting a project or record keeps its confirmation dialog "移入回收站？"; no undo toast is added to deletion or to moving files.
- The record edit form gets a "还原更改 / Revert changes" action that returns all fields to their values at open in one step. It is visible only when something changed, and it does not ask for confirmation because it only reverts unsaved edits.
- Ctrl+Z, outside text inputs, performs the action of a visible "撤销 / Undo" toast. Text inputs always keep the browser's own Ctrl+Z. Because no action shows an undo toast after this round, the shortcut has nothing to trigger until one does. It is recorded so any later undo toast follows it. No redo.

**Settings (chosen from the 2026-12-10 settings preview)**

- Open Settings from the gear beside the account or above it on the collapsed rail.
- Form: a glass dialog (level-2 material) with a left list of panes and one pane shown at a time; Esc and the close button dismiss it and return to the task. It is not a separate page.
- Panes for everyone: Shared folder (status, path, Check now, Change folder; the existing dialog's content moves here), Notifications (VD-076 switch), Usage tips (VD-081), This computer (computer name, Windows user, data location, version, Clear recent searches, Open data location).
- Recycle bin: the account menu no longer lists it. Administrators get a "回收站 / Recycle bin" pane in Settings, below the common panes, that states what is kept and has an "Open recycle bin" button to the existing recycle bin page; members do not see the pane. Team management appears below Projects in the sidebar.
- Open Shared drive from Settings. The page-top banner for unavailable shared storage links to the same pane.
- Language stays in the toolbar. Task options such as sorting, filtering and view stay on their own pages. System-wide options (dark mode, zoom) are not repeated.

**Search (chosen from the 2026-12-10 search preview)**

- No search shortcut is added.
- Matched terms in the results are marked with a deep-blue (`#243882`) background and white text, with the same contrast requirement as other text on blue.
- Focusing the search box shows up to 5 recent searches with a "清除 / Clear" button. They are stored only on this computer per Windows user, never on the shared drive, and are cleared with that button.
- The results page gets a switch "全部 / 试验记录 / 项目文件" with counts. It only filters what is shown; no backend change.
- The scope line names the project, for example "在「整车冷启动项目」中搜索"; the box placeholder names it too.

**Sound and haptic substitutes (chosen from the 2026-12-10 sound-haptics preview)**

- The application plays no sounds: no notification tones and no settings switch for them. The tone style choice (S2) therefore does not apply.
- A field that fails validation on save gets the red border and the inline message plus a 0.24 s horizontal shake of about 4 px. Under reduce motion the shake is removed and the border and message remain.
- A finished upload shows only the green check; no expanding ring is added.

**Help and onboarding (chosen from the 2026-12-10 help preview)**

- Field explanations stay as always-visible inline text under the field; no "?" popovers are added.
- No prerequisite onboarding flow or multi-step tour. Instead, the first time a person enters a feature that has a shortcut or hidden gesture (resources drag-and-drop, project reordering with Alt+Up/Down, multi-select download), one inline tip of one or two sentences shows in context with a "知道了 / Got it" button. Once dismissed, or once the feature has been used, it never returns. Tip state is stored per Windows user in the browser, and tips are never promotional.
- Icon-only buttons show their name, and the shortcut where one exists, in a tooltip on hover and keyboard focus (same tooltip as truncated text). Every icon-only button keeps its accessible name.
- Settings gets a "使用提示 / Usage tips" section that lists the tips with read or unread state and a "重新显示全部提示 / Show all tips again" button.

**Notifications and multitasking (chosen from the 2026-12-10 notify-multitask preview)**

- The browser tab title stays "STLA-TDM"; no status or counts are added to it.
- Settings gets a switch, off by default, labeled "上传完成或失败、申请被批准或拒绝、发布失败时通知我 / Notify me when an upload finishes or fails, a request is approved or rejected, or publishing fails". The browser permission is requested only when the switch is turned on. Notifications appear only while the page is in the background, only for these events, and clicking one returns to the related record. If permission is denied the switch turns off and a line beside it explains how to allow it.
- Closing or leaving the tab while an upload is running or a form has unsaved changes triggers the browser's native leave confirmation (`beforeunload`); it is registered only while one of those conditions holds and removed afterwards. The text is browser-controlled.

**Accounts (chosen from the 2026-12-10 accounts preview)**

- The sign-in page stays as it is: no explanatory sentence and no step indicator.
- The waiting-for-approval page keeps the sent-time sentence and adds a details block (applied computer name, Windows username, application name, status), a sign-out button, and a line saying the workspace opens by itself after approval. Withdrawing a request needs a new backend operation and is a separate product decision. Account deletion stays out of scope; administrators remove members and revoke devices as the PRD describes.

**Loading (chosen from the 2026-12-10 loading preview)**

- Upload rows show the progress bar plus "sent / total · about N s left", refreshed at most about once per second.
- The startup wait screen shows the wordmark and one status line that steps through connecting to the shared drive, reading the team ledger and preparing the workspace; it is a status region and static under reduce motion.
- A page that was already viewed shows its last local data at once with a small "Updating…" note beside the title and replaces it in place; the 300 ms skeleton (see Feedback) is used only when no earlier data exists.

**File management (chosen from the 2026-12-10 file-management preview)**

- Pending-sync rows show an amber "Pending sync" tag after the file name (icon plus text); synced rows show nothing extra and there is no status column.
- The resources file list gets row checkboxes and select-all. With a selection, a level-2 glass bar at the bottom center shows the count, Download, Move and Clear selection. Move is disabled with a stated reason where the user lacks write permission.
- The move dialog has an inline "New folder" link that adds and selects the folder.
- In-browser file preview needs a backend change and is a separate product decision.

**Feedback (chosen from the 2026-12-10 feedback preview)**

- Banners (error, warning, success, info) sit next to the content they describe: semantic tinted translucent glass with a uniform 1 px hairline border, a 1.65 line icon in the semantic color (error `#c82838` / `#ff6961`, warning `#9a6200` / `#ffd60a`, success `#1f7a4d` / `#30d158`, info `#243882` / `#5882e8`), and body-color text. Color is never the only signal.
- Loading shows nothing for the first 300 ms, then a skeleton of the content; it is static under reduce motion. Centered page spinners go away.
- A disabled action stays focusable (aria-disabled) and its reason is permanent text under it, not only a tooltip.
- Success is confirmed only for important outcomes (restore, publish, upload complete); routine saves use the inline "saved" text. Interrupting confirmations are only for unexpected, irreversible data loss.
- Implemented in web/src/app/feedback.css (banners, summary, reason text), LoadingSkeleton.tsx and FormSummary.tsx. The skeleton uses the slow breathing from the motion rules, not a shimmer sweep.

**Data entry (chosen from the 2026-12-10 data-entry preview)**

- Validation runs when the user leaves a field, with the message next to the field. A field that already shows an error re-validates while typing and clears the message once valid. There is no format-as-you-type hint.
- The save or submit button is never disabled for missing input. Submitting with errors focuses the first invalid field and shows a summary line listing the fields to change. The show-password icon uses the 1.65 line width.

**Drag and drop (chosen from the 2026-12-10 drag-and-drop preview)**

- File drop area: a valid drag outlines the whole area in `#243882` with a level-2 glass tint and the text "release to add N items", replacing the hint bar. An area that cannot accept shows gray, a dashed border, a not-allowed cursor and a text reason such as "read-only permission, cannot add". Color is never the only signal.
- Project reordering: a 2 px `#243882` insertion line between items and the dragged item at about 30% opacity. Alt+ArrowUp / Alt+ArrowDown remain the keyboard alternative. The picker buttons remain the alternative for file drop; no extra hint sentence is added.

**Files, loading and accounts (chosen from the 2026-12-10 previews, B5)**

- File list: a file that is verified but not yet published shows an amber `#8a5a00` "Pending sync" tag with a line clock icon after its name; synced rows show nothing and there is no status column. Row checkboxes and a select-all box add a bottom-center level-2 glass selection bar ("N selected", Download, Move, Clear selection; Space toggles a focused row). Move is `aria-disabled` with a permanent reason line when any chosen file sits in a folder without write access.
- Move dialog: a "+ New folder" link opens an inline name field and Create button; the new folder joins the list and is selected. Name errors use the folder-name messages.
- Upload rows add "X of Y MB sent · about N s left", refreshed at most once a second.
- Startup waits show the wordmark and one `role="status"` line that follows the stage (connecting, reading, preparing); it is static text. Returning to a viewed list or ledger shows the earlier data with an "Updating…" note beside the title, and the skeleton only appears when nothing was seen before. The cache is in memory and cleared on sign-out (`web/src/app/viewCache.ts`).
- Waiting for approval shows computer name, Windows username, application name, the status "Waiting for an administrator", a sign-out button and a line that the workspace opens by itself. Withdraw request and file preview are not built (they need backend work and a product decision).

**Settings, notifications and help (chosen from the 2026-12-10 previews, B6)**

- Settings is a level-2 glass dialog with a left pane list (`role="tablist"`), opened by the gear (stroke 1.65) at the right of the account row, and closed with Esc or the close button. No shortcut. Panes include Shared drive, Notifications, Usage tips, This computer and Personal account. Administrators also see Recycle bin and Data maintenance. The avatar is informational. Open Personal account in Settings to sign out. Team management follows Projects in the administrator sidebar. The unavailable-drive banner links to the Shared drive pane. Language, task options and system-wide options stay out.
- Notifications: a default-off switch. Permission is requested only when it is turned on; a refusal turns it off and shows an explanation. Windows notices appear only while the page is in the background (`document.hidden`): upload finished or failed, request approved or declined. A failed publish is reported through the upload failure notice. State is per browser profile, which is per Windows user (`web/src/app/preferences.ts`, `notify.ts`).
- Leave confirmation: the native `beforeunload` prompt is registered only while an upload is running or a record form has unsaved changes (`useLeaveGuard`).
- Usage tips: no tour and no "?" popovers. One inline tip with "Got it" appears the first time resources drag-and-drop, project reordering or multi-select download is reachable, and never returns after dismissal or use (`InlineTip`). The Usage tips pane lists them with read state and "Show all tips again". No sounds are played; the only finish cue is the green check.
- Icon-only buttons show their accessible name and `aria-keyshortcuts` in the shared tooltip on hover and keyboard focus (`TruncationTips`).
- This computer shows computer name, Windows user, data location and version (`GET /api/computer`), opens the data folder (`POST /api/computer/open-data`) and clears recent searches. Recent searches are the last five terms submitted with Enter in the project search.

**Search, undo, content and charts (chosen from the 2026-12-10 previews, B7)**

- Search: no shortcut. The box placeholder and a scope line on the results page name the project ("Search in {project}", "Searching in {project} · N matches"). Matched terms in record names and file names get a `#243882` background with white text (`<mark>`). A segmented All / Test records / Project files switch with counts filters the display only (`show` query parameter, no backend change). Focusing an empty box opens a level-2 glass panel with up to five recent searches and a Clear button; choosing one searches it.
- Undo: deleting keeps its confirmation dialog and moves have no undo. Editing an existing record shows "Revert changes" at the left of the form actions only while a field differs from its value at open; one click restores every field with no dialog. A toast may carry an undo button (8 s); Ctrl+Z outside text inputs runs the newest visible one and text inputs keep native undo. No redo. Nothing shows such a toast yet.
- Calendar: the four kinds stay distinguished by colour with 6 px dots; the month title opens month and year selection; day cells show no tooltip. The grid has one tab stop (the selected day, today at first): arrows move by day or week, PageUp and PageDown change month, Home and End go to the first and last day of the month.
- Copy: the vehicle identifier in record details, shared-drive and data paths, and every error alert carry a Copy button; a toast confirms ("Copied {value}", just "Copied" for long text). The record-link button keeps its own label confirmation.

**Tables and layout (chosen from the 2026-12-10 previews, B8)**

- Sorting: the ledger date starts descending and toggles order. Project file headings start ascending when selected. The active column shows an arrow and `aria-sort`. Registration sorts on the service across pages (`sort` and `dir` query parameters, whitelisted keys); offline waiting records stay on top of page 1; Excel export ignores the sort. File sorting is local.
- Rows: odd rows get a faint `#f6f9fd` background. The record whose drawer is open keeps `aria-current`, a `#eaf0fb` background and a 3 px `#243882` left edge.
- Columns: drag the handle on a heading edge, or press Alt+Left and Alt+Right on a focused heading (16 px steps). Double-click the divider to reset. File columns allow 72–640 px. Ledger bounds in px are vehicle 120–320, name 140–400, date 120–180, executor 110–240, battery 120–320, validity 110–160, attachments 80–120 and comment 140–480. Widths are remembered per Windows user and per table (`stla-tdm-column-widths`).
- Sticky header: the table body scrolls inside a container capped at the viewport height and the heading row stays on top. VD-131 supersedes B8's glass header background with solid `#f4f7fa` and no backdrop filter; forced colors use system colors, and the existing container, stacking and scrolling stay unchanged.
- File names: long names shorten in the middle and keep the extension; hovering or focusing a clipped name shows the full text, and assistive technology reads the whole name.
- Remembered per Windows user: sidebar collapse, expanded folders of each project, and the last Registration or Files view (the sidebar project link opens it). The sidebar has no keyboard shortcut; the wordmark and rail chevrons share one toggle.

**Menus, navigation, presentation and input (B9)**

- Record and file rows share their context actions with their ellipsis menu. Sidebar projects keep right-click actions. The visible project actions menu lives in the project header. Right-click focuses the row; a file outside the current selection becomes the selection, while an already selected file keeps the batch selection. Context menus hide unavailable actions; ordinary menus state why an action is unavailable. Destructive actions stay last and keep confirmation. Menu groups use consistent 1.65 line icons, input actions end in an ellipsis, and Escape or Tab dismisses the menu and restores focus.
- Long folder paths collapse only when their measured full width exceeds the available area: keep the root and last two folders, and list hidden parents in order in the middle menu. Project search keeps the 300 ms debounce and shows a small spinner during the request without replacing the focused input.
- Wide tables show a faint blue right-edge fade only while columns remain hidden to the right. Closing a record and returning from search reset the list to the top and page 1 (VD-124, confirmed 2026-12-11). Toolbar icon controls have a 30 px appearance and a transparent 36 px target.
- New registrations default to local today and the signed-in member. The executor select supports search and clearing. Battery configuration offers up to five distinct recent project values on focus and while typing, while accepting arbitrary free text. Settings switches retain their existing knob/color state with no On/Off text. Existing layout, dialog safeguards and exclusive-view segmented controls remain the baseline.
- The developer accepted `prototype/glass/previews/tdm-b9-live.html` in the browser on 2026-12-11. Final block closure and automated evidence are recorded in [acceptance](VERIFICATION-HISTORY.md#visual-refinements-block-b9-2026-12-11).

**Interface copy (from the Apple Writing guidance, confirmed 2026-12-10)**

- Terms: "共享盘 / shared drive" everywhere; "这台电脑 / this computer" everywhere, never "本机". The folder-picking step may say "共享文件夹 / shared folder" because it names a concrete path. Record, entry and test wording follows the PRD terminology.
- Empty states that the user can act on add one action sentence, for example "此文件夹还没有文件。添加或拖入文件。". Empty states with no possible action stay as they are.
- Errors say what to change and sit next to the field. No bare "invalid" or "该值无效". Business status words such as the ledger "Invalid / 无效" state stay.
- Possessives ("你的 / Your") are removed where the meaning holds; they stay only when the owner must be distinguished, such as request status.
- English uses sentence case for buttons, titles and hints except proper nouns. Chinese buttons have no end punctuation; sentences keep the full stop.
- Multi-step flows use the same labels: 继续 / Continue, 下一步 / Next, 完成 / Done.
- The tone is plain and direct: no "我们 / we", no blame, no "oops". Zh-CN and en-US keep the same keys, and every `{placeholder}` is unchanged.

**Motion additions (chosen from the 2026-12-10 motion preview)**

Principle from the Apple motion guidance: motion is brief, never the only carrier of information, never blocks input, and is avoided on high-frequency interactions. All items below show only the final state under reduce motion.

- Save success: only the "saved" text with a check mark appears and fades away (about 1.4 s); the row does not flash.
- New row: the row appears, the rows below move down in about 140 ms and the new row fades in about 60 ms later.
- Delete: the row fades out and the rows below close the gap, with a "deleted" notice toast at the top right. The toast has no undo action (developer decision 2026-12-11); the confirmation dialog stays and the item can be restored from the recycle bin.
- Submit button: width stays fixed; it dims and is disabled with the in-progress label, then the label switches directly to a check mark. No spinner or pulse.
- Validation error: red edge plus one small horizontal shake of 0.24 s (about 4 px each way), with an error text line. The text line carries the meaning; the shake is only emphasis and is skipped under reduce motion.
- Menu and dropdown: fade in with a slight scale in about 120 ms from the trigger side; close in about 80 ms.
- List loading: skeleton bars breathe slowly (cycle about 1.6 s, no flashing).
- Progress: a linear fill that turns green once at completion.
- Page switch follows the [route transition](#motion). Keep the sidebar in place.
- Switch and checkbox: the thumb moves in about 140 ms while the fill turns deep blue.
- Number change: the number rolls to the new value within 400 ms.
- Copy and icon state: the label cross-fades to a check mark, then returns after about 1.2 s.
- Drag to reorder: the lifted item scales slightly with a soft shadow, neighbours slide aside, and it settles in about 120 ms.
- Keyboard focus: the 3 px ring fades in over 100 ms.
- Filter and sort: items that stay slide smoothly into place and the others fade out in about 150 ms.
- Scroll entry: none. List rows and cards do not animate as they scroll into view.
- Sign-in to workspace: keep the submitted form inert and visible until navigation commits. Introduce the workspace over 300 ms with no fixed login delay.
- Language switch: update immediately, then soften selected labels over 140 ms. Never hide the application root.

Phase 6 retains the interruptible sidebar spring and uses a 160 ms shadow transition without lifting project cards.

**Fallbacks (apply to every glass surface)**

1. Reduce transparency: glass surfaces become solid.
2. Forced colors: system borders and foregrounds.
3. Reduce motion: show the final state with no movement or fade.
4. Edge 200% zoom and narrow windows: text stays readable with no document-level horizontal overflow. The developer uses the product in a desktop browser and rarely on a phone, so refinements confirmed here are accepted at desktop widths, at 200% zoom and in a narrow window. At 390 px they only need to avoid horizontal overflow and keep text readable; they are not compared item by item with the 390 px prototype. Existing narrow-width features stay.
5. Text contrast is at least 4.5:1 on every glass surface.
6. Increase contrast: keep the glass texture (surface sheen, light shadow and rounded edge) and change only three things: a denser tint, a darker edge and secondary text in the body color. Do not flatten surfaces to plain solid fills; the developer rejected that look in the 2026-12-10 preview. Confirm the final look in a preview before accepting it.

## Verification

Compare the development interface with the approved glass prototype at 1440 and 390 px in both locales, including keyboard and reduced motion. See the [verification record](VERIFICATION-HISTORY.md) for actual results and environment limits.

## Interaction contract

The PRD owns business rules. Apply the refinements below and use the approved Glass prototype for the remaining visual and transition decisions.

## Glass redesign interaction rules

- Use solid dark blue glyphs for active sidebar sections and outlines for inactive sections and a moving highlight for tabs. Keep the labels still. Fade sidebar labels early during collapse and reveal them after the panel starts to widen during expansion. Align the icons and move the content in the same transition. The collapsed Projects icon opens its submenu directly. Preserve keyboard access and an accessible name for every icon-only action.
- Expand project groups with a rotating chevron. Edge dragging resizes the desktop sidebar; when a project is reordered, adjacent rows move aside and settle into the new order.
- Fixed actions hold their bounds. On primary actions only, P2 applies inset shading over 45 ms and releases over 135 ms. Menus open near their trigger and record drawers enter from the side. Keep the brief spring response on moving selectors and the quiet reveal on reading content as shown in the prototype. Rapid input must settle on the last selection. With reduced motion, show the final state immediately.
- For an empty ledger, offer New record to an authorized editor. For an empty search or filter result, offer the matching clear action. Track pending synchronization on each affected record independently of its validity judgment.
- Closing a modified record form asks whether to discard changes and initially focuses Continue editing. Returning to editing preserves entered values. Closing an unmodified form returns directly to its context.
- Online administrators can move projects and published records to the recycle bin. Project confirmation uses a modal. Record confirmation replaces the drawer body, focuses Cancel, and returns focus to the action on cancellation. Restore a project before separately recycled records. Active record and activity views remove recycled content when they next refresh.

For redesign acceptance, exercise the same controls with pointer and keyboard, including rapid navigation, a collapsed project submenu and Escape from a modified form. Check the account panel, setup, a populated ledger, an empty result and an overlay at desktop and narrow widths in both locales. Verify reduced-motion behavior, focus restoration and that a long file name cannot widen the document.

## Home Page Skeleton

Overview is the signed-in landing page. A full month calendar and selected day's activity sit above project cards. The project filter affects calendar, activity and cards. Calendar arrows navigate dates with visible focus; Today and month controls remain available. Activity with a record opens that record drawer in Test records; ordinary uploads open their current folder in Project files. Cards show name, description (or the empty-description fallback), record/file counts and last update and open Test records. New project is beside the cards.

### Navigation Hierarchy

The sidebar has the Stellantis wordmark, Overview and a collapsible Projects group. Selecting Projects fills its folder icon and opens its list without leaving the current view. Subsequent presses toggle the list. The trailing chevron toggles it directly. Scroll the selected child into view when opening the list. Choosing a child keeps only the group icon dark and marks the current project with a short blue bar instead of another raised surface. The folder and label align left and the chevron aligns right. Right-click the heading or a project to create a project. In the scrolling list and rail flyout, project names use one line with a trailing ellipsis at the available width. Truncated names show the full value on hover or keyboard focus. Drag the project row to reorder it, or focus its link and press Alt+Up or Alt+Down. The folder icon and archive tag retain their space. The account row shows the name and localized role beside a fixed person avatar for members and a person with a shield for administrators. Team management follows Projects for administrators. The avatar and name are informational. Sidebar hover changes the label and glyph color without a raised background or shadow. Sidebar icons, including the gear, remain stationary on press without scaling or rotating. The gear opens Settings with Shared drive and, for administrators, Recycle bin. The toolbar shows `STLA-TDM / Overview` or the project name, local date `YYYY.MM.DD` and language toggle. Unavailable shared storage shows a page-top banner.

On screens narrower than 1024 CSS px, a toolbar button opens navigation in a left drawer, with a named dialog, focus containment, Escape/backdrop dismissal and focus restoration. Escape dismisses an open project-name tooltip first. Selecting a project closes the drawer.

### Area Responsibilities

The project page shows its icon, name and description. Use the same icon in the project list, Overview cards and page header. New project and Edit project use one name and description form with a four-column grid of twelve single-select glyphs. Both expose localized icon names to assistive technology. Edit project also shows the localized name on hover or keyboard focus. Mark the selected glyph with a check. One segmented switch chooses Test records or Project files; project search is on the same row. Search waits 300 ms, submits immediately on Enter, pauses for IME composition and aborts superseded requests. Grouped Test records and Project files replace the active view in the same page; Clear search or Escape returns to the originating view. Existing query links resolve here.

The project view switch remains a single-selection control. The ledger groups favorite filtering, column settings and Excel export on one light surface. Only the star toggles. New record and Add files use the filled primary treatment. Secondary commands use neutral rounded surfaces. Keep data links and navigation icons flat.

The project view switch keeps a single, sharp-edged selection marker below the labels while it moves. The track retains a light frost and the labels remain sharp throughout the gesture.

Test records and Project files share the same header tint, 14 px labels, medium weight, dividers and visually hidden action title. File headers retain sorting. On Chromium the scroll thumb has a 10 px draggable area and a transparent track without end arrows. Forced colors retain the browser's native scrollbar.

Settings prepares Data maintenance once per open administrator session. Switching panes retains the check mode and avoids refetching the last backup. Reopening refreshes the status. The backup response has reserved space to avoid a second layout change.

Test records exposes the section title, count, favorites toggle, Column settings, Export to Excel and New record. Date sorts only. Each other data heading offers checkboxes for existing values across all pages under the other active filters. Selections combine by union within a column and intersection across columns. The row menu offers details, administrator recycling and favorite toggling. Open attachments via the count and edit from details. Columns are vehicle identifier, test name, date, engineer, battery configuration, validity (text and color), attachment count and shortened Comment. The service pages results; a single page has no pager. Horizontal scrolling is confined to a named focusable table region with the identifier column fixed. VD-124 supersedes the earlier position-preservation rule: closing a record or returning from search starts the list at the top and page 1; the validity filter is retained (developer confirmed 2026-12-11).

Project files pairs the left folder tree and its New folder and Rename folder controls with a right-hand breadcrumb, Add files and a file table. The folder disclosure hover stays within the arrow column and clear of the selected folder label. The All project files summary includes a folder column. Select a destination when adding files from the summary. A writable folder's file pane highlights the destination only during a file drag and starts the existing upload on release. Record originals link back to their record. File menus offer Move to… and Download. The Test data root folder (deterministic identity) is never shown in Project files; record originals are reached from their record. Archived projects disable registration, edits, judgments, folder creation/rename, uploads and file moves; reads and downloads remain available.

All project files is a separate summary entry above the tree. The Test data folder is always hidden from the tree and summary. When the summary has no files or visible folders, Add files and dropping files open New folder with an explanation. After creation, the user can add or drop items into the new folder. On desktop, the tree scrolls independently and caps the indentation of deep paths. Use a middle ellipsis for folder names that exceed the available width and show their full value on hover or keyboard navigation. The right breadcrumb shows the full path. At 680 CSS px and below, a Folders button opens a floating panel. Selecting a folder or saving a folder change closes it. Creation opens the new folder and expands its ancestors while retaining the other branches. Loaded file results fade in within the right pane and honor reduced motion.


## Navigation and Data Lists

Project file reads use the same compact region for pending, empty and failed results. A failed read identifies the affected folders and offers Retry. Successfully read files remain accessible in the summary. File rows take their natural height when available. Keep feedback in the file region and retain the surrounding navigation and toolbar.

Old category/test record links resolve to the project ledger and optional record drawer; category data is not shown. Old record-originals links with a record resolve to that drawer, otherwise to the project ledger. Removed import links resolve to the project ledger. Server endpoints and historical receipts remain available independently of UI navigation.

## Key Flows

New record opens a right drawer. Vehicle identifier and test name are required; optional fields and files may remain empty. A save distinguishes published data from a local pending draft. Open a record to edit, judge (submitter only), supplement originals or inspect the History tab. Non-submitters receive the existing explanation. A transfer shows actual queued/uploading/verifying/failed states and supports retry without a duplicate.

## Components and Feedback

Use existing Ant Design components and shared LayerDrawer/LayerModal. Details and record forms use the right drawer; short blocking name/destination choices use a modal. A form replaces details in the same drawer. Keep action/error feedback near the affected field or item. Never lose entered values after failure or language switching. Stable service codes map to localized messages. Existing lock-busy, offline, approval and recovery behavior stays intact.

## Interface Language

Every visible label and accessible name exists in zh-CN and en-US. User data is never translated. Switching preserves form values, filters and position. Default Test data is hidden in the interface; a folder the user renamed is not special-cased.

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
