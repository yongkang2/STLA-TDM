# Design Decisions Register

For the Glass baseline, this register owns the developer-confirmed visual and interaction choices. Each row records its exact value, reference preview, verification method and status. [UI.md](UI.md#glass-design-baseline) explains the reasoning; if a row and the prose differ, the row wins and the prose must be corrected.

## Rules for development

1. Implement every row. A row is done only when its check passes and its status is changed to `Done` in the same change. Nothing is skipped, merged or reinterpreted.
2. Values here are exact. Where a row says "about", the value is a target tuned in the browser and the measured result is recorded with the evidence; any other change needs the developer's approval and a register edit first.
3. The preview is the visual reference. Open it from [prototype/glass/previews/](../prototype/glass/previews/) and compare the running application with it side by side. Previews use synthetic data and are not application code.
4. Check types: **Auto** is a browser or unit test that reads the real computed value; **Visual** is a side-by-side comparison with the preview plus a screenshot kept with the evidence.
5. Structural validation lives in [check-docs.mjs](../scripts/check-docs.mjs) and [design-register.mjs](../scripts/design-register.mjs); it does not establish visual acceptance or the truth of evidence.
6. New decisions are added as new IDs. Never reuse or renumber an ID.
7. The current interface layout is the core and is not changed. A row changes only the material, value, behavior or element it names. If a row appears to need a layout change, or two rows conflict, stop, report it and wait for the developer; do not choose silently.
8. A new page or surface with no row follows the project standards in [UI.md](UI.md) (materials, `#243882`, 1.65 icons, Encode Sans with Microsoft YaHei, 12 px floor, bilingual copy).
9. Develop block by block (table below), with passing checks and case evidence in [ACCEPTANCE.md](ACCEPTANCE.md#verification-history) before closure. A closed block is never redeveloped; later changes need a new ID.

## Development blocks

| Block | Scope | Rows | Status |
|---|---|---|---|
| B1 | Materials, color, icons, accessibility modes | VD-001 to VD-021, VD-043, VD-044 | Done |
| B2 | Motion | VD-022 to VD-041 | Done |
| B3 | Typography and copy | VD-042, VD-045 to VD-053 | Done |
| B4 | Drag and drop, data entry, feedback | VD-054 to VD-064 | Done |
| B5 | Files, loading, accounts | VD-065 to VD-074 | Done |
| B6 | Settings, notifications, help, sound and haptics | VD-075 to VD-084, VD-090 to VD-095 | Done |
| B7 | Search, undo, content and charts | VD-085 to VD-089, VD-096 to VD-104 | Done |
| B8 | Tables and layout | VD-105 to VD-113 | Done |
| B9 | Menus, navigation, presentation, input | VD-114 to VD-129 | Done |
| B10 | Glass edge quality and scrolling cost experiment | VD-130 to VD-131 | Done |
| B11 | Desktop workflow corrections | VD-132 to VD-135 | Done |
| B12 | Local refraction | VD-136 | Done |
| B13 | Navigation and action consistency | VD-137 | Done |
| B14 | Business surfaces and scrolling optics | VD-138 | Pending |
| B15 | Fixed actions and desktop choices | VD-139 | Pending |

## Register

| ID | Decision (exact) | Preview | Check | Case | Status |
|---|---|---|---|---|---|
| VD-001 | Sidebar and drawer use level-2 glass: tint `#e6f0fa8c`, blur 10 px, saturate 125%, with the shared sheen, edge and shadow. | tdm-sidebar-glass.html, level 2 | Auto + Visual | Sidebar and drawer material | Done |
| VD-002 | Original clear toolbar, 21 px radius. Tahoe retains the radius and replaces the standard fill as described in [Overlay Levels](UI.md#overlay-levels). | tdm-sidebar-glass.html | Auto | Sidebar and drawer material | Done |
| VD-003 | Menus and dropdowns use the same level-2 glass. | tdm-sidebar-glass.html | Visual | Solid content | Done |
| VD-004 | Confirmation panels are the most opaque level, about `#f1f6faed`. | tdm-sidebar-glass.html | Auto | Solid content | Done |
| VD-005 | Tables, forms, calendars and project cards stay solid or high-opacity, never glass. | tdm-sidebar-glass.html | Auto | Solid content | Done |
| VD-006 | Team page uses the workspace materials with a solid roster; sign-in panel stays thin. | tdm-sidebar-glass.html | Visual | Team and sign-in pages | Done |
| VD-007 | Drawer motion is unchanged: panel enters over 300 ms from a 40% edge offset at 0.985 scale with a fade, exits over 220 ms, mask and foreground fade 200 ms, tab content fades in place over 100 ms and the selected block still slides. No scroll-edge softening on the drawer header. | tdm-motion-options.html, option 2 | Auto | Sidebar and drawer material | Done |
| VD-008 | `#243882` text appears only on clickable or selected items. Avatar and project icon blocks keep it. | tdm-color-contrast-options.html, option B | Auto + Visual | Deep blue meaning | Done |
| VD-009 | Text on glass uses only `#1c2940` and `#40546d`; the `#61728a` drawer label is replaced; contrast is at least 4.5:1 measured on every glass surface. | tdm-color-contrast-options.html | Auto | Text on glass | Done |
| VD-010 | Selection, validity and error states carry a second cue besides color (text, icon or weight). | tdm-color-contrast-options.html | Visual | Second cue | Done |
| VD-011 | Every interface icon uses stroke 1.65, the same size and line style. The three-dot "more" glyph is the one allowed exception: it stays three filled dots (developer decision 2026-12-11). | tdm-icon-context.html | Auto | Icon consistency | Done |
| VD-012 | Status and alert icons are line icons, not filled. | tdm-icon-context.html | Visual | Icon consistency | Done |
| VD-013 | Project icons are 12 pure line shapes with no characters. | tdm-icon-context.html | Visual | Icon consistency | Done |
| VD-014 | One action uses one icon on every page (delete trash, close cross, add plus). | tdm-icon-context.html | Visual | Icon consistency | Done |
| VD-015 | Optical centering only on icon-only asymmetric buttons (add, download, upload); buttons with text are not nudged. | tdm-icon-context.html | Visual | Icon consistency | Done |
| VD-016 | Stellantis wordmark PNG has an sRGB profile and is sharp at 200% zoom. | none | Auto | Wordmark and avatars | Done |
| VD-017 | No photo avatars or upload flow. Role avatars keep `#d6e3f2` block, 10 px radius, 1.65 line glyph in `#243882`. | tdm-avatar-context.html, R1 | Visual | Wordmark and avatars | Done |
| VD-018 | Roster initial avatars use six per-person tints `#dce5f8 #d5ebe8 #e7e0f3 #f4e4d3 #dfeadb #efdbe4` with initials `#243882 #1c5a55 #4a3680 #7a4a14 #3b5f26 #7b2f55`; a person keeps one tint; text contrast at least 4.5:1. | tdm-avatar-context.html, B2 | Auto + Visual | Wordmark and avatars | Done |
| VD-019 | Reduce transparency makes glass solid; forced colors use system colors and visible focus; reduce motion shows only the final state. | tdm-motion-ideas.html, reduce-motion switch | Auto | Reduce transparency, forced colors, reduce motion | Done |
| VD-020 | Increase contrast keeps sheen, light shadow and rounded edge; only a denser tint, darker edge and body-color secondary text change. Surfaces are never flat fills. The final look is confirmed in a preview first. | tdm-color-contrast-options.html | Visual | Increase contrast | Done |
| VD-021 | Desktop widths, Edge 200% zoom and a narrow window show readable text with no horizontal overflow; at 390 px only overflow and readability are checked. | none | Auto | 200% zoom and narrow windows | Done |
| VD-022 | M1 save success: only the "saved" text with a check mark appears and fades (about 1.4 s); the row does not flash. | tdm-motion-ideas.html, M1 B | Auto + Visual | Motion additions | Done |
| VD-023 | M2 new row: rows below move down in about 140 ms; the new row fades in about 60 ms later. | tdm-motion-ideas.html, M2 A | Visual | Motion additions | Done |
| VD-024 | M3 delete: the row fades out, rows close the gap, and a "deleted" notice toast without an undo action appears at the top right (developer decision 2026-12-11, option C in tdm-delete-conflict.html; consistent with VD-096 and VD-099, which forbid an undo toast). | tdm-motion-ideas.html, M3 A; tdm-delete-conflict.html, C | Visual | Motion additions | Done |
| VD-025 | M4 submit button: fixed width; it dims and is disabled with the in-progress label, then the label switches directly to a check mark. No spinner or pulse. | tdm-motion-ideas.html, M4 B | Visual | Motion additions | Done |
| VD-026 | M5 validation error: red edge plus one horizontal shake of 0.24 s, about 4 px each way (same shake as VD-083), with an error text line; no shake under reduce motion. | tdm-motion-ideas.html, M5 B | Visual | Motion additions | Done |
| VD-027 | M6 menu and dropdown: fade in with slight scale in about 120 ms from the trigger side; close in about 80 ms. | tdm-motion-ideas.html, M6 A | Visual | Motion additions | Done |
| VD-028 | M7 list loading: skeleton bars breathe with a cycle of about 1.6 s, no flashing. | tdm-motion-ideas.html, M7 A | Visual | Motion additions | Done |
| VD-029 | M8 progress: linear fill that turns green once at completion. | tdm-motion-ideas.html, M8 A | Visual | Motion additions | Done |
| VD-030 | M9 page switch: the content area fades in over 120 ms; the sidebar does not move. | tdm-motion-ideas.html, M9 A | Auto | Motion additions | Done |
| VD-031 | M10 switch and checkbox: thumb moves in about 140 ms while the fill turns `#243882`. | tdm-motion-ideas.html, M10 A | Visual | Motion additions | Done |
| VD-032 | M11 number change: the number rolls to the new value within 400 ms. | tdm-motion-ideas.html, M11 B | Visual | Motion additions | Done |
| VD-033 | M12 copy: label cross-fades to a check mark and returns after about 1.2 s. | tdm-motion-ideas.html, M12 A | Visual | Motion additions | Done |
| VD-034 | M13 drag to reorder: the lifted item scales slightly with a soft shadow, neighbours slide aside, and it settles in about 120 ms. | tdm-motion-ideas.html, M13 A | Visual | Motion additions | Done |
| VD-035 | M14 keyboard focus: the 3 px ring fades in over 100 ms. | tdm-motion-ideas.html, M14 A | Auto | Motion additions | Done |
| VD-036 | M15 filter and sort: remaining items slide into place and the others fade out in about 150 ms. | tdm-motion-ideas.html, M15 A | Visual | Motion additions | Done |
| VD-037 | M16 scroll entry: none. Rows and cards do not animate when scrolled into view. | tdm-motion-ideas.html, M16 B | Auto | Motion additions | Done |
| VD-038 | M17 sign-in to workspace: the sign-in panel fades out and the workspace fades in over about 260 ms. | tdm-motion-ideas.html, M17 A | Visual | Motion additions | Done |
| VD-039 | M18 language switch: text swaps with a fade of about 120 ms in total, with no layout jump. | tdm-motion-ideas.html, M18 A | Visual | Motion additions | Done |
| VD-040 | Sidebar highlight takes about 200 ms (was 320 ms) and project card hover about 160 ms (was 280 ms). Both keep a gentle overshoot and are interruptible. | none | Auto | Motion additions | Done |
| VD-041 | None of the motion items blocks input; each can be interrupted. | tdm-motion-ideas.html | Visual | Motion additions | Done |
| VD-042 | Readability floor agreed at the start: main text keeps about the current 10:1 contrast on the soft gradient, and never below 4.5:1 on any glass surface. If level-2 glass cannot hold this, development stops and reports the measured values instead of lowering the floor. | tdm-sidebar-glass.html | Auto | Text on glass | Done |
| VD-043 | Every page, including sign-in, uses the Encode Sans then Microsoft YaHei UI then Microsoft YaHei then Segoe UI stack. | none | Auto | Wordmark and avatars | Done |
| VD-044 | One deep blue `#243882` for links, selection, primary actions and the sign-in primary button, checkbox and hover; no `#244681` or `#294a7f` remains in the CSS. | none | Auto | Deep blue meaning | Done |
| VD-045 | T1 title tracking stays as it is today (about −0.045em on titles, including Chinese). No change. | tdm-typography-options.html, T1 A | Auto | Typography | Done |
| VD-046 | T2 the overview eyebrow becomes 12 px with 0.06em tracking (was 11 px, 0.12em). Its color meets 4.5:1 on its surface. | tdm-typography-options.html, T2 B | Auto | Typography | Done |
| VD-047 | T3 table headers and secondary small text are 12 px at minimum (was 11 px). Nothing in the interface is below 12 px. | tdm-typography-options.html, T3 B | Auto | Typography | Done |
| VD-048 | T4 truncated text (long file names, breadcrumb items, table cells, sidebar labels) shows its full text on hover and keyboard focus. Key identifiers such as the record number are not truncated. Also holds at Edge 200% zoom. | tdm-typography-options.html, T4 | Auto + Visual | Typography | Done |
| VD-049 | W1 terms are unified: 共享盘 / shared drive and 这台电脑 / this computer. "本机" is removed. The folder-picking step may say 共享文件夹 / shared folder. | none | Auto | Interface copy | Done |
| VD-050 | W2 actionable empty states add one action sentence; empty states with no action are unchanged. | none | Visual | Interface copy | Done |
| VD-051 | W3 errors say what to change and sit next to the field; no bare "invalid"; business status words stay. | none | Visual | Interface copy | Done |
| VD-052 | W4 unneeded possessives (你的 / Your) are removed; kept only where the owner must be distinguished. | none | Visual | Interface copy | Done |
| VD-053 | W5 English uses sentence case; Chinese buttons have no end punctuation; multi-step flows use 继续 / 下一步 / 完成 (Continue / Next / Done). zh-CN and en-US keys and placeholders stay identical. | none | Auto + Visual | Interface copy | Done |
| VD-054 | D1 while files are dragged over a valid drop area, the whole area gets a 1.5 px `#243882` border, a level-2 glass tint, and the text "松开以添加 N 项 / Release to add N items". The one-line hint bar is replaced. | tdm-drag-drop-options.html, D1 C | Auto + Visual | Drag and drop | Done |
| VD-055 | D2 when the area cannot accept the drop, it turns gray with a dashed border, shows a not-allowed cursor, and states the reason in text, for example "只读权限，不能添加。". Color is never the only signal. | tdm-drag-drop-options.html, D2 B | Auto + Visual | Drag and drop | Done |
| VD-056 | D3 project reordering in the sidebar shows a 2 px `#243882` insertion line between two items and fades the dragged item to about 30%. The row tint is not used for the drop position. Alt+ArrowUp / Alt+ArrowDown stay as the keyboard alternative. | tdm-drag-drop-options.html, D3 B | Auto + Visual | Drag and drop | Done |
| VD-057 | D4 no extra "drag files here" sentence is added; the existing drop prompt and the picker buttons stay the only guidance. | tdm-drag-drop-options.html, D4 A | Visual | Drag and drop | Done |
| VD-058 | E1 forms validate a field when the user leaves it, with the error next to the field (wording per VD-051). A field that already shows an error re-validates as the user types and clears the error as soon as it is valid. No error appears while the user is still typing a fresh field, and no format-as-you-type hint is added. Applies to the login, registration, team and rename forms. | tdm-data-entry-options.html, E1 B | Auto + Visual | Data entry | Done |
| VD-059 | E2 the save/submit button stays enabled while required fields are empty. Submitting with errors moves focus to the first invalid field and shows a summary line "还有 N 项需要修改：字段名 / N items need changes: field names". The button is never grayed out for missing input. | tdm-data-entry-options.html, E2 A | Auto + Visual | Data entry | Done |
| VD-060 | E3 the show-password icon on the login page uses the 1.65 line width like other icons (it is 1.7 today). | none | Auto | Data entry | Done |
| VD-061 | F1 in-page status banners (error, warning, success, info) use a level-2 glass surface with a 3 px left bar in the semantic color (error `#b3261e`, warning `#8a5a00`, success `#2f7d4f`, info `#243882`) and body-color text. Each has an icon (1.65 line) plus text, so color is never the only signal. An optional action link is right-aligned. Error banners say what happened and what to do. | tdm-feedback-options.html, F1 B | Auto + Visual | Feedback | Done |
| VD-062 | F2 loading shows nothing for the first 300 ms, then a skeleton of the content (3 shimmer rows). Page-level centered spinners are replaced. Under reduce motion the skeleton is static. | tdm-feedback-options.html, F2 B | Auto + Visual | Feedback | Done |
| VD-063 | F5 when an action cannot run (read-only permission, archived project), the control is aria-disabled (still focusable) and the reason is shown as permanent text under it, never only in a tooltip. | tdm-feedback-options.html, F5 B | Auto + Visual | Feedback | Done |
| VD-064 | F3 confirmation of success is kept for important outcomes (restore, publish, upload complete); routine saves use only the inline "saved" text. Warnings that interrupt (confirm dialogs) are reserved for unexpected, irreversible data loss; expected removal uses undo (VD motion). | none | Visual | Feedback | Done |
| VD-065 | G1 in the resources file list, a row whose item is pending sync shows a "⏳ 待同步 / Pending sync" tag after the file name (amber `#8a5a00` text and border, icon plus text). Synced rows show nothing extra and there is no status column. | tdm-file-management-options.html, G1 C | Auto + Visual | File management | Done |
| VD-066 | G2 the resources page file list gets row checkboxes and a select-all box. When at least one row is selected, a level-2 glass selection bar appears at the bottom center: "已选 N 项 / N selected", Download, Move, and a "取消选择 / Clear selection" link. Rows without write permission disable Move and state the reason (VD-063). Keyboard: Space toggles a row. | tdm-file-management-options.html, G2 B | Auto + Visual | File management | Done |
| VD-067 | G4 the move dialog has a "＋ 新建文件夹 / New folder" link under the folder list. It opens an inline name field and a Create button; the new folder is added to the list and selected. Name rules match the existing folder naming errors (VD-051). | tdm-file-management-options.html, G4 B | Auto + Visual | File management | Done |
| VD-068 | G3 in-browser file preview is not part of the visual refinements; it needs a backend change and a separate product decision. | none | Visual | File management | Done |
| VD-069 | L1 an upload row shows the progress bar plus "已传 X / Y MB · 剩余约 N 秒 / X of Y MB sent · about N s left", updating at most about once per second. Other parts of the page stay usable during the upload. | tdm-loading-options.html, L1 B | Auto + Visual | Loading | Done |
| VD-070 | L2 the startup wait screen shows the wordmark and one status line that steps through what is happening ("正在连接共享盘…", "正在读取团队账本…", "正在准备工作区…") instead of a bare spinner. The line is a status region for screen readers and is static text under reduce motion. | tdm-loading-options.html, L2 B | Auto + Visual | Loading | Done |
| VD-071 | L3 when returning to a page that was already viewed, the last local data shows immediately with a small "正在更新… / Updating…" note beside the title; the new data replaces it in place without a blank state. Under VD-062 the skeleton is used only when no earlier data exists. | tdm-loading-options.html, L3 B | Auto + Visual | Loading | Done |
| VD-072 | A1 the sign-in page adds no explanatory sentence about why an account is needed; it stays as it is. | tdm-account-options.html, A1 A | Visual | Accounts | Done |
| VD-073 | A2 no three-step progress indicator is added to the sign-in or waiting pages. | tdm-account-options.html, A2 A | Visual | Accounts | Done |
| VD-074 | A3 the waiting-for-approval page shows a details block (applied computer name, Windows username, application name, status "等待管理员处理 / Waiting for an administrator"), a sign-out button, and a line saying the workspace opens by itself after approval, with no refresh needed. The existing sent-time sentence stays. A "撤回申请 / Withdraw request" button is in the preview but needs a new backend operation and is a separate product decision, so it is not part of this visual change. | tdm-account-options.html, A3 B | Auto + Visual | Accounts | Done |
| VD-075 | N1 the browser tab title stays "STLA-TDM"; no progress or counts are added. | tdm-notify-multitask-options.html, N1 A | Auto + Visual | Notifications and multitasking | Done |
| VD-076 | N2 Settings has a default-off switch for background system notifications (upload finished or failed, request approved or rejected, publish failed); permission is requested only when switched on, notifications appear only while the page is in the background, and a denied permission turns the switch off with an explanation. | tdm-notify-multitask-options.html, N2 B | Auto + Visual | Notifications and multitasking | Done |
| VD-077 | M1 closing or leaving the tab during an upload or with unsaved form changes shows the browser's native leave confirmation, registered only while such a state exists. | tdm-notify-multitask-options.html, M1 B | Auto + Visual | Notifications and multitasking | Done |
| VD-078 | H1 field explanations stay as always-visible inline text; no "?" popover is added. | tdm-help-options.html, H1 A | Visual | Help and onboarding | Done |
| VD-079 | H2 no tour; the first entry into a feature with a shortcut or hidden gesture (resources drag-and-drop, project reordering, multi-select download) shows one inline one-or-two-sentence tip with "知道了 / Got it", never returning after dismissal or use, stored per Windows user, never promotional. | tdm-help-options.html, H2 B | Auto + Visual | Help and onboarding | Done |
| VD-080 | H3 icon-only buttons show name and shortcut in a tooltip on hover and keyboard focus, sharing the truncated-text tooltip, and keep their accessible names. | tdm-help-options.html, H3 B | Auto + Visual | Help and onboarding | Done |
| VD-081 | H4 Settings gets a "使用提示 / Usage tips" section listing tips with read state and a "Show all tips again" button. | tdm-help-options.html, H4 B | Auto + Visual | Help and onboarding | Done |
| VD-082 | S1/S2 the application plays no sounds; no tone switch is added and tone style is not applicable. | tdm-sound-haptics-options.html, S1 A, S2 A | Visual | Sound and haptic substitutes | Done |
| VD-083 | V1 a field that fails validation on save adds a 0.24 s, about 4 px horizontal shake to the red border and inline message; removed under reduce motion. | tdm-sound-haptics-options.html, V1 B | Auto + Visual | Sound and haptic substitutes | Done |
| VD-084 | V2 a finished upload shows only the green check; no expanding ring. | tdm-sound-haptics-options.html, V2 A | Visual | Sound and haptic substitutes | Done |
| VD-085 | R1 no search shortcut is added. | tdm-search-options.html, R1 A | Visual | Search | Done |
| VD-086 | R2 matched terms in search results get a deep-blue background with white text. | tdm-search-options.html, R2 B | Auto + Visual | Search | Done |
| VD-087 | R3 focusing the search box shows up to 5 recent searches with a Clear button, stored per Windows user on this computer only. | tdm-search-options.html, R3 B | Auto + Visual | Search | Done |
| VD-088 | R4 the results page gets an all, records, files switch with counts; display filtering only, no backend change. | tdm-search-options.html, R4 B | Auto + Visual | Search | Done |
| VD-089 | R5 the scope line and the box placeholder name the project being searched. | tdm-search-options.html, R5 B | Auto + Visual | Search | Done |
| VD-090 | P1 the account menu "设置" item opens Settings; no keyboard shortcut is added. | tdm-settings-options.html, P1 A | Auto + Visual | Settings | Done |
| VD-091 | P2 Settings is a glass dialog with a left pane list, dismissed with Esc or the close button; not a separate page. | tdm-settings-options.html, P2 A | Auto + Visual | Settings | Done |
| VD-092 | P3 Settings uses a gear icon (line weight 1.65) on the menu item and at the right of the account row. | tdm-settings-options.html, P3 A | Visual | Settings | Done |
| VD-093 | P4 panes: Shared folder, Notifications, Usage tips, This computer (computer name, Windows user, data location, version, clear recent searches, open data location). Language, task options and system-wide options stay out. | tdm-settings-options.html, P4 A | Auto + Visual | Settings | Done |
| VD-094 | P5 the account menu keeps "共享目录", opening Settings on that pane; the unavailable-storage banner links to it too. | tdm-settings-options.html, P5 A | Auto + Visual | Settings | Done |
| VD-095 | The recycle bin is reachable only from Settings: an administrator-only "回收站" pane with an Open recycle bin button to the existing page; removed from the account menu, hidden from members. Team approval stays in the account menu. | tdm-settings-options.html, user note | Auto + Visual | Settings | Done |
| VD-096 | U1 deleting a project or record keeps the confirmation dialog; no undo toast is added. | tdm-undo-options.html, U1 A | Visual | Undo | Done |
| VD-097 | U2 moving a file gets no undo toast. | tdm-undo-options.html, U2 A | Visual | Undo | Done |
| VD-098 | U3 the record edit form gets a "还原更改" action, shown only when fields changed, that restores all fields to their values at open in one step without a dialog. | tdm-undo-options.html, U3 B | Auto + Visual | Undo | Done |
| VD-099 | U4 Ctrl+Z outside text inputs performs the action of a visible undo toast; text inputs keep native undo; no redo. Nothing shows such a toast yet. | tdm-undo-options.html, U4 B | Auto | Undo | Done |
| VD-100 | C1 the four activity kinds on the overview calendar stay distinguished by color only; dots stay 6 px circles. | tdm-content-options.html, C1 A | Visual | Content and charts | Done |
| VD-101 | C2 a one-sentence month summary with the count of each kind sits under the calendar's month title. | tdm-content-options.html, C2 B | Auto + Visual | Content and charts | Done |
| VD-102 | C3 calendar day cells show no hover or focus tooltip; the accessible label stays. | tdm-content-options.html, C3 A | Visual | Content and charts | Done |
| VD-103 | C4 record numbers, shared-folder paths and error messages get a Copy button that confirms with a glass bar. | tdm-content-options.html, C4 B | Auto + Visual | Content and charts | Done |
| VD-104 | The calendar is one keyboard grid with a single tab stop on the current day: arrows move by day or week, PageUp and PageDown change month, Home and End go to the first and last day. | tdm-content-options.html, keyboard note | Auto | Content and charts | Done |
| VD-105 | The project file list and the experiment registration table sort by clicking a column heading (second click reverses) with an arrow on the active column; the registration sort needs a backend change. | tdm-layout-options.html, L1 C | Auto + Visual | Layout and organization | Done |
| VD-106 | Both tables get faint alternating row backgrounds. | tdm-layout-options.html, L2 B | Visual | Layout and organization | Done |
| VD-107 | Long file names truncate in the middle and keep the extension. | tdm-layout-options.html, L3 B | Auto + Visual | Layout and organization | Done |
| VD-108 | Table columns can be resized by dragging; widths are remembered per Windows user. | tdm-layout-options.html, L4 B | Auto + Visual | Layout and organization | Done |
| VD-109 | While the record drawer is open its row stays highlighted with a 3 px #243882 left edge and a faint blue background. | tdm-layout-options.html, L5 B | Visual | Layout and organization | Done |
| VD-110 | Table headers are sticky with a glass background while scrolling. | tdm-layout-options.html, L6 B | Visual | Layout and organization | Done |
| VD-111 | No sidebar keyboard shortcut; the toggle button stays the only control. | tdm-layout-options.html, S1 A | Auto | Layout and organization | Done |
| VD-112 | Sidebar collapse, expanded folders and the last Registration/Files view are remembered per Windows user. | tdm-layout-options.html, S2 B | Auto | Layout and organization | Done |
| VD-113 | Fixed rules: no bordered boxes nested inside a card, 1 px split lines, sidebar width within 200–360 px, disclosure arrows right when collapsed and down when expanded, existing sidebar and drawer layout unchanged. | none | Visual | Layout and organization | Done |
| VD-114 | File rows, registration rows and sidebar projects get a right-click menu with the same items as their "…" menu; multi-selected file rows offer Download selected and Move. | tdm-menus-options.html, M1 B | Auto + Visual | Menus and actions | Done |
| VD-115 | Menu items have 1.65 stroke icons, all or none within a group. | tdm-menus-options.html, M2 B | Visual | Menus and actions | Done |
| VD-116 | Menu items that need more input end with an ellipsis. | tdm-menus-options.html, M3 B | Auto | Menus and actions | Done |
| VD-117 | Toolbar icon buttons keep a 30 px look with a transparent 36 px hit area. | tdm-menus-options.html, M4 B | Auto + Visual | Menus and actions | Done |
| VD-118 | Context menu rules: about five items, at most three groups, destructive item last in red with confirmation kept, inapplicable items hidden, no shortcuts shown; "…" and account menus dim unavailable items with a reason; one deep-blue primary button per view; verb-first labels; one submenu level; account menu order unchanged; breadcrumb keeps "STLA-TDM /". | none | Visual | Menus and actions | Done |
| VD-119 | Project search runs about 0.3 s after typing stops, with a small spinner; Enter searches immediately. | tdm-nav-search-options.html, N1 B | Auto + Visual | Navigation and search | Done |
| VD-120 | A long resource folder path collapses its middle levels into a "…" menu, keeping the first and last two levels visible. | tdm-nav-search-options.html, N2 B | Auto + Visual | Navigation and search | Done |
| VD-121 | Registration/Files control stays clickable for empty or archived projects with an in-page explanation; no actions in the toolbar; account row stays at the sidebar bottom and visible in short windows; no search tokens. | none | Visual | Navigation and search | Done |
| VD-122 | The record right-click menu has no "open in new tab" item. | tdm-presentation-options.html, Q1 A | Visual | Presentation | Done |
| VD-123 | A wide table with columns hidden to the right shows a faint blue right-edge fade that disappears at the end of the scroll. | tdm-presentation-options.html, Q2 B | Auto + Visual | Presentation | Done |
| VD-124 | Returning from a record or search starts the list at the top; no scroll or page restore. | tdm-presentation-options.html, Q3 A | Auto | Presentation | Done |
| VD-125 | Presentation rules: at most three dialog buttons, Cancel left and confirm right with destructive confirm red; no startup dialog; one popover confirmation at a time; no multi-level pages in dialogs or drawers; unsaved-edit close still asks to discard; one vertical scroll per list; delete keeps its confirmation (VD-096). | none | Visual | Presentation | Done |
| VD-126 | The battery configuration field suggests the values most recently used in the project on focus or typing and still accepts free text. | tdm-input-options.html, Q1 B | Auto + Visual | Selection and input | Done |
| VD-127 | A new registration defaults the test date to today and the executor to the signed-in member; the executor select is searchable. | tdm-input-options.html, Q2 B | Auto | Selection and input | Done |
| VD-128 | Settings switches show state by color and knob position only, with no On/Off text. | tdm-input-options.html, Q3 A | Visual | Selection and input | Done |
| VD-129 | Input rules: switches only in Settings rows and checkboxes elsewhere; field widths match expected length; stacked fields share one width with visual Tab order; segmented controls switch exclusive views only. | none | Visual | Selection and input | Done |
| VD-130 | Approved B: prepend a continuous `inset 0 0 0 1px #ffffff70` highlight to the existing glass edge/shadow; retain the current level-2 tint, blur, text colors and solid content hierarchy. No layout or motion change. Developer approved production adoption on 2026-12-11. | tdm-glass-quality-live.html | Auto + Visual | Glass quality and scroll cost | Done |
| VD-131 | Approved B: sticky table cells use solid `#f4f7fa` and `backdrop-filter: none`, superseding VD-110's glass header material only; navigation retains its existing glass. Compare identical 200-row scrolling workloads and filtered-element counts without permanent per-row layer promotion. Report measured frame intervals without claiming GPU timing. | tdm-glass-quality-live.html | Auto + Visual | Glass quality and scroll cost | Done |
| VD-132 | Keep unknown, failed, stale and empty ledger states distinct. Retry reads in place. Restoring a record retires its move notice. | none | Auto + Visual | Feedback | Done |
| VD-133 | Keep the fixed identifier and keyboard target visible. Skip measurement controls. Restore row menus, file Space selection, full comment tips and first-error focus per VD-048/059/066/114. | none | Auto + Visual | Menus and actions | Done |
| VD-134 | Clear the query inside the existing search field, keeping its width and scope legible. | none | Auto + Visual | Search | Done |
| VD-135 | Team management replaces Team approval in the administrator menu and breadcrumb. Keep VD-095 access and order. | none | Auto + Visual | Settings | Done |
| VD-136 | Material Lab C (`prototype/material-lab/index.html`) supersedes earlier surface treatments and the FL-007 CSS-only approach. Keep the wide toolbar frosted without displacement. Enable refraction on the file selection bar and use Glisse project tabs and notification switch. Follow [Overlay Levels](UI.md#overlay-levels) for exact values and fallbacks. Keep layout, solid tables and fixed backdrop. | none | Auto + Visual | Local refraction | Done |
| VD-137 | Carry the C primary button through settings and team actions, including hover and press. Match the rail project menu to the navigation drawer tint and overlay filter. Use the sidebar selection treatment in the rail list. Preserve destructive actions, icon target sizes, keyboard behavior and solid fallbacks. | none | Auto + Visual | Navigation and actions | Done |
| VD-138 | Preserve invalid field cues during focus, calendar legibility and tab alignment across wrapping. Refine VD-136 by keeping the file bar tint and frost during scroll and resuming local displacement after 140 ms of inactivity. Keep the toolbar displacement off. | none | Auto + Visual | Business surfaces and scrolling | Pending |
| VD-139 | Reserve P2 for primary actions. Keep content links and tool icons unboxed, superseding the VD-137 primary gradient and FL-009 fixed action scaling. Preserve desktop glass choices and native semantics. | none | Auto + Visual | Fixed actions and desktop choices | Pending |
Decisions already shipped (toolbar glass, 21 px radius, breadcrumb wash, Encode Sans with Microsoft YaHei, single deep blue `#243882`, toolbar press 0.956 over 70 ms and 155 ms back) are owned by [UI.md](UI.md) and its existing acceptance cases; they are not repeated here.
