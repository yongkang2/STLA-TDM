---
version: alpha
name: STLA-TDM
description: "Existing STLA-TDM visual baseline for the test ledger and project files."
colors:
  primary: "#3860C7"
  primary-hover: "#2F52AD"
  primary-pressed: "#26438F"
  background: "#0A1334"
  link: "#B4C8FF"
  selected: "rgba(255,255,255,0.14)"
  text: "#F2F5FC"
  text-secondary: "#B9C3DC"
  surface: "rgba(255,255,255,0.07)"
  surface-subtle: "rgba(255,255,255,0.07)"
  surface-overlay: "rgba(15,25,68,0.88)"
  surface-modal: "rgba(19,31,80,0.97)"
  scrim-drawer: "rgba(3,7,28,0.32)"
  scrim-modal: "rgba(3,7,28,0.64)"
  divider: "rgba(255,255,255,0.14)"
  control-border: "rgba(255,255,255,0.45)"
  focus: "#A9C1FF"
  success: "#7FDCAA"
  warning: "#F0C36B"
  danger: "#FF9EA6"
typography:
  ui:
    fontFamily: "Encode Sans, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, sans-serif"
  page-title:
    fontSize: "1.75rem"
    lineHeight: "2.25rem"
    fontWeight: 600
  panel-title:
    fontSize: "1.25rem"
    lineHeight: "1.75rem"
    fontWeight: 600
  section-title:
    fontSize: "1rem"
    lineHeight: "1.5rem"
    fontWeight: 600
  body:
    fontSize: "0.875rem"
    lineHeight: "1.25rem"
    fontWeight: 400
  meta:
    fontSize: "0.75rem"
    lineHeight: "1.125rem"
    fontWeight: 400
rounded:
  control: "0.25rem"
  overlay: "0.5rem"
spacing:
  xxs: "0.25rem"
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2rem"
  app-bar-height: "4rem"
  navigation-width: "14.5rem"
  control-height: "2.25rem"
  table-header-height: "2.5rem"
  table-row-min-height: "2.75rem"
  detail-width: "30rem"
components:
  primary-button:
    backgroundColor: "{colors.primary}"
    textColor: "#FFFFFF"
    rounded: "{rounded.control}"
  primary-button-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "#FFFFFF"
  primary-button-pressed:
    backgroundColor: "{colors.primary-pressed}"
    textColor: "#FFFFFF"
  selected-category:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.link}"
  detail-drawer:
    backgroundColor: "{colors.surface-overlay}"
    textColor: "{colors.text}"
    rounded: "{rounded.overlay}"
  table-header:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.text}"
  data-table:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
  table-divider:
    backgroundColor: "{colors.divider}"
  search-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
  control-outline:
    backgroundColor: "{colors.control-border}"
  focus-ring:
    backgroundColor: "{colors.focus}"
  status-pending:
    textColor: "{colors.text-secondary}"
  status-valid:
    textColor: "{colors.success}"
  status-warning:
    textColor: "{colors.warning}"
  status-invalid:
    textColor: "{colors.danger}"
---

# STLA-TDM Frontend Visual Specification

## Approved Design Direction

On 2026-12-02, the user adopted `Apple设计系统_AI使用指南.doc` as the business-page design guide and requested blue extracted from the Stellantis website. Apply this direction to the reviewed project, registration, search, history, and file workflows in the [PRD](PRD.md). Existing account screens and foundation mechanisms retain their current scope.

### Design Reference and Brand Color

Use Apple's Human Interface Guidelines, with macOS Tahoe 26 application interfaces as the visual reference for this Windows-browser product. Preserve the reviewed product workflows, clear information hierarchy, and actual desktop-browser keyboard behavior. The user-supplied guide provides the design criteria; ui-ux-pro-max supplies supporting platform and usability checks.

The selected Stellantis website blue is **`#243882`**, RGB **36, 56, 130**, observed on 2026-12-02 in the official page stylesheet. The stylesheet uses it for links (`p a`), headings (`h2,h3`), selected navigation, and blue call-to-action backgrounds (`.cta-c44 a`). Its use as the business UI brand color is confirmed. Semantic roles, accessible contrast, hover/pressed variants, and the overall light/dark palette require design verification. The YAML above records the dark sign-in and historical shell palette; the signed-in shell uses the light theme described below. Keep shared tokens synchronized with visual changes. [Official website](https://www.stellantis.com/en) · [Inspected page stylesheet](https://www.stellantis.com/etc.clientlibs/stellantis-corporate/clientlibs/clientlib-site-page.min.2aec8d0a39dc247d845456262e3da505.css)

### Typography, Controls, and Materials

- Use clear system sans-serif typography for Chinese headings, body, and controls, with a stack such as `system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`. Check rendering on the actual Windows target. Use fonts and icons with verified web distribution rights.
- Give content, navigation, and controls distinct visual roles. Tables, forms, and file lists prioritize legibility and useful density. Color is accompanied by labels or icons for validity and operation states.
- Glass is a material treatment for selected floating navigation, toolbars, and control layers. Keep the main content clear. The user confirmed a prototype direction with light glass on navigation/toolbars and clear, stable table/content backgrounds. Translucency, blur, and background details remain to be compared in prototypes. The old full-page frosted-glass treatment is an existing implementation reference.
- When transparent material is chosen, validate foreground contrast, edge separation, and the background visible through it. Provide solid-surface fallbacks for reduced transparency and static states for reduced motion.
- Keep real controls, immediate feedback, field labels, validation, empty states, keyboard dismissal, and focus restoration. Map existing business components to the selected implementation before migration and preserve their functions.

[Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) · [Apple materials guidance](https://developer.apple.com/design/human-interface-guidelines/materials) · [macOS Tahoe reference](https://www.apple.com/newsroom/2025/06/macos-tahoe-26-makes-the-mac-more-capable-productive-and-intelligent-than-ever/)

### Implementation and Verification

The guide identifies [applecn](https://github.com/STiXzoOR/applecn) as a community React implementation reference. Component-library selection and migration mapping require assessment against the existing React/Ant Design application. When a library is selected, use its actual components and theme and describe any composed adaptations accurately. Preserve the source license requirements. Keep a consistent macOS reference across the product's business views, including narrow layouts.

Before implementing a representative page, inspect the official reference and the guide's [complete example](https://heydreamie.com/style-explore/assets/apple-style/homepage.html) and [file-organization example](https://heydreamie.com/style-explore/assets/apple-style/components.html?sheet=4&mode=interactive). Use them to assess structure, controls, typography, and material placement. Compare actual rendered pages with the agreed reference, check computed styles, and test desktop and 390 px layouts, Chinese text, long file names, overflow, keyboard, reduced motion, and reduced transparency. Retain screenshots and report the actual verification scope. Business data operations continue through the real application flow; isolated design demonstrations use test data.

## Existing Implementation Baseline

The YAML palette and dark surfaces below describe the sign-in theme and the earlier dark business shell. The signed-in application now uses the light business shell and calendar overview; see [current frontend implementation](architecture/frontend.md#frontend-development). The approved direction above governs further visual changes. Detailed layout and material decisions are resolved through the [interaction discussion](UX-CONTRACT.md).

## Overview

About 50 calibration engineers use a Windows browser to register individual data entries, find originals, and organize project materials. The [reviewed PRD](PRD.md) defines independent registration and project-file entry points, unified project search, nested folders, and traceable edits. Vehicle identifier is a record field. Business-page layout and interactions remain under discussion in the [interaction contract](UX-CONTRACT.md).

The values and components below document the existing visual baseline. The approved business-page direction is recorded above; detailed layout and glass treatment remain under discussion. Account registration/sign-in and existing shared styling retain their current behavior within this requirements review.

The brand follows the Stellantis website's **Encode Sans and dark-blue palette**, with a dark-blue base and a frosted-glass finish: `#0A1334` dark-blue background, translucent white interface layers, `#F2F5FC` body text, `#B9C3DC` secondary text, `#3860C7` primary-action blue and `#B4C8FF` link blue. Status colors and sizes are STLA-TDM workspace values. Illustrations use synthetic records. [Stellantis website](https://www.stellantis.com/en) · [Website page styles](https://www.stellantis.com/etc.clientlibs/stellantis-corporate/clientlibs/clientlib-site-page.min.acb18945266d6d08c0f3ee5e660d057e.css)

![STLA-TDM winter-test ledger, with the vehicle and category tree on the left and filters, the test record table and registration actions on the right](assets/experiment-workbench.png)

This image illustrates the existing layout and earlier business hierarchy. The reviewed project/record/file workflow is described in the PRD; its new layout awaits discussion.

**Signed-in shell (calendar-first overview, #53).** After sign-in the shell uses approved light content surfaces: page `#F4F5F8`, white content cards, a light `#EDF0F7` sidebar and a restrained translucent white toolbar with background blur; Stellantis blue `#243882` is the primary and link color and the wordmark color. The existing wordmark appears once, at the top of the sidebar, rendered in brand blue (it follows `CanvasText` in forced-colors mode) with the text alternative `Stellantis`. The toolbar shows `STLA-TDM` in place of any workspace label, with no top-right avatar and no comparison bar. Dot colors on the calendar pair with text and are never the only signal. The dark glass values below remain the sign-in and registration treatment.

### Logo

The left end of the app bar uses the [Stellantis wordmark](assets/stellantis-wordmark.png). Because the app bar is dark, the UI uses a [white, transparent-background version](assets/stellantis-wordmark-light.png) generated from the original, which stays unchanged. A thin divider separates the wordmark from the app name `STLA-TDM` on its right. Sign-in and registration use the same wordmark. The sign-in and registration page uses one full-page star-trail background: several tilted rings of star points, scattered stardust and a soft central glow on a dark-blue base, echoing the star-point language of the Stellantis wordmark. The form sits in a centered frosted-glass card that shows a blurred view of the background. Inside the card, in order: the wordmark, a short centered title "Sign in" (登录) or "Register" (注册), account and password fields with icons, the primary button, and a toggle link at the bottom, "No account yet? Register" (还没有账号？注册) or "Already have an account? Sign in" (已有账号？登录). The language toggle sits in the top-right corner of the card. Fields keep only an underline; the label floats up and stays visible when the field is focused or filled. The background has no left/right split. The animation plays once when the page opens, lasts about 2.8 s and stops on a static frame. Clicking an empty area of the background replays it once; the UI has no play button. When the system reduced-motion setting is on, the static frame shows directly. The wordmark's desktop reference width is 144 px and may shrink to 120 px on narrow screens. It scales proportionally, keeps its full text and star points, and has at least 12 px of clear space on every side. The docs keep the original image; the UI crops it proportionally to the wordmark's content bounds. The wordmark, app name and title each appear once, and the sidebar provides scope navigation. When rendered as an image, the wordmark has the text alternative `Stellantis`. [Official wordmark example](https://www.stellantis.com/en/news/press-releases/2020/november/a-logo-to-express-the-spirit-of-stellantis)

### Theme Implementation

The YAML in this file records the visual values. The static prototype centralizes common spacing, control heights, table density, drawer width and motion in `:root` of `prototype/styles.css`. The ledger and details share validity styles, and drawers and confirmation dialogs share shadows and scrims derived from the brand colors. When the frontend is initialized, one runtime theme is created in `web/src/app/` and mapped to Ant Design `ConfigProvider` and the app styles. Brand default, hover and pressed states map to `colorPrimary`, `colorPrimaryHover` and `colorPrimaryActive`. Text, backgrounds and borders map to `colorText`, `colorTextSecondary`, `colorBgContainer` and `colorBorder`. Statuses map to `colorSuccess`, `colorWarning` and `colorError`. Typography and control height map to `fontFamily`, `fontSize`, `controlHeight` and `borderRadius`; the same theme supplies table density, selection and focus styles to shared components. Developers who change a value check the docs and the theme together, and pages use semantic values.

## Colors

- The page base is the same dark-blue abstract background as the sign-in page, shown statically without animation. The app bar, sidebar, ledger, drawers and modals are all translucent frosted-glass layers that show a blurred view of the background. `surface-subtle` is used for table headers and the sidebar, `divider` for separators, and `control-border` for input boundaries that must be identifiable. Drawers use the more opaque `surface-overlay` and modals the near-solid `surface-modal` to keep text legible; see [Overlay Levels](#overlay-levels).
- `primary` blue is for primary action buttons; `link` light blue is for record links, breadcrumb hover, the current location and emphasized text. The selected navigation item has a translucent white background and a 2 px left border. Focus uses a 2 px `focus` ring with an offset. Normal text has a contrast ratio of at least 4.5:1; control boundaries and focus indicators at least 3:1.
- Validity is shown as a small status dot with text. Pending uses the secondary text color, valid uses `success` and invalid uses `danger`. The warning color marks states that need attention, such as awaiting sync. Validity, shared-drive connection and file status each display their own meaning.
- The first release uses a dark glass theme, and browser controls render with the dark color scheme. In high-contrast mode, system focus and scrollbar colors apply so that text states remain distinguishable.

## Typography

Latin letters, Vehicle identifiers, dates and numbers use **Encode Sans**; Chinese falls back to Microsoft YaHei UI / Microsoft YaHei. The English UI uses Encode Sans throughout. The regular-width Encode Sans WOFF2 and its license ship with the Windows release package and are loaded by the local service. Pages use a fixed type scale and line heights and respect browser zoom. Titles, table headers and actions use weight 600, body text 400. Fixed-format dates and numbers prefer tabular figures. Vehicle identifiers and file names keep their original characters and can be viewed in full. [Encode Sans font and license](https://github.com/google/fonts/tree/main/ofl/encodesans)

## Layout

- On desktop, a 64 px app bar and a 232 px navigation area fix the structural boundaries. The workspace has 32 px side margins on desktop and 16 px on narrow screens. Common spacing values are 4, 8, 12, 16, 24 and 32 px, increasing with the information hierarchy.
- From top to bottom, the page shows the breadcrumb, the current view title and actions, filters, result count, ledger and pagination. The title, first filter, table and footer share one left edge. The current project-file view uses the same structure, with filtering by file name. Detailed revised layouts remain open.
- Common controls are 36 px high, table headers 40 px, and table rows at least 44 px, growing with content. File names, dates and vehicle identifiers each use a stable column alignment. Opening details preserves the list position; the desktop drawer reference width is 480 px.
- On Windows PCs, the left navigation area and all ledger columns take priority. A button at the left end of the app bar hides the sidebar so the ledger fills the main area. From 1024 to 1199 CSS px, the sidebar is 192 px and the main area has 24 px margins. Below 1024 CSS px, project navigation moves into an expandable navigation, and details open in a separate view. Filters and actions may wrap. Horizontal table scrolling is confined to the table area, and the page scrolls vertically as normal. The page header and loading and error feedback preserve the layout.

## Elevation & Depth

On the dark background, translucent white layers and background blur separate areas; solid fills are not used. Thin dividers and 1 px light edges organize lists, the sidebar and form sections. Overlays are set apart by light edges, one shared shadow and a distinguishable scrim; lists and forms are laid out flat. App styles define scrollbars uniformly: the track is transparent, the thumb uses `control-border`, and hover and pressed states use the secondary and body text colors.

## Shapes

Controls use a 4 px corner radius and overlays 8 px. Tables and the sidebar keep straight edges with 1 px borders. Dots are reserved for meaningful markers such as status and file transfer.

## Components

The same action always uses the same button, label, position and feedback. Each page region has one primary button; secondary buttons are outlined or text-only. Tables stay flat and easy to scan. Record names are marked as links in light blue at weight 600 and gain an underline on hover or keyboard focus. Form labels are always visible, and errors appear next to their fields. Buttons have distinguishable hover, focus, pressed, disabled and waiting states, and keep a stable size while waiting. Icons use Ant Design outlined icons, usually at 16 px. Icon buttons have accessible names; add text or a tooltip when the meaning is ambiguous.

### Language Toggle

The language toggle matches the other app-bar controls: a frosted-glass `surface` fill with a 1 px light edge, `rounded.control` corners and the same height as the other app-bar buttons (`control-height`). Its label uses `body` size at weight 600 in `text` and shows only the target language: "EN" while the UI is in Chinese, "中文" while it is in English. The target language name is written in its own language. Hover, pressed and focus states follow the other app-bar buttons, including the 2 px `focus` ring. The toggle keeps a fixed width so switching never shifts neighboring app-bar items. On the sign-in and registration card, the same control sits in the top-right corner inside the card padding.

### Overlay Levels

Overlays are chosen by how much they hold and whether the page must stay readable beside them; the rule and the current uses are in the [interaction contract](UX-CONTRACT.md#components-and-feedback). Each level looks different so the engineer can tell at a glance how far they are from the ledger.

| Level | Surface | Scrim | Header |
| --- | --- | --- | --- |
| Page | Frosted-glass `surface` on the page background | None | Breadcrumb ending in the parent, for example the project a ledger import belongs to, then the page title |
| Drawer | `surface-overlay`, 1 px light left edge, shared shadow | Light `scrim-drawer`, the ledger stays readable | Muted `meta` context line (the project) above a `panel-title` heading (the record, such as vehicle identifier · test name, or the form) |
| Modal | Near-solid `surface-modal`, 1 px light edge, shared shadow | Dark `scrim-modal` | `section-title` heading only |

A drawer's form keeps its Cancel and Save actions on a bar fixed to the bottom edge. Final business-form layout remains under discussion. Vehicle identifier and test name are required; other fields are optional. Reused forms should keep labels, grouping, and errors legible. Implemented as `LayerDrawer` and `LayerModal` in `web/src/app/Layers.tsx`, with the values in `web/src/index.css`.

### Motion

| Scenario | Behavior |
| --- | --- |
| Hover, press | CSS, about 120 ms, in place. Keyboard focus appears instantly. |
| Open a drawer | About 200 ms, `power2.out`; the panel moves 12 px from the right into place while the scrim fades in. Closing takes about 150 ms. |
| Open a modal | About 200 ms, `power2.out`; the dialog rises 8 px and fades in while the scrim fades in. Closing takes about 150 ms. |
| Change page | The page body fades in and rises 8 px over about 200 ms. The app bar and sidebar stay still. |
| Select a navigation item | One highlight with the 2 px `link` left border slides to the new item over about 200 ms. |
| Hide or show the sidebar | The sidebar slides 16 px and fades out (about 150 ms) before the ledger takes its width; showing it slides it back in (about 200 ms). |
| Shared drive, pending sync and upload progress | Text updates promptly to reflect the actual state. Progress follows real transfer and switches to the matching text while awaiting verification or publishing. |

GSAP Core drives these transitions through `web/src/app/motion.ts`: one easing curve (`power2.out`) and three durations (120, 150, 200 ms). Only transform and opacity are animated, never width, height or position, so the table never reflows. Ant Design's own motion is turned off inside the shared layers, and it keeps managing keyboard, scrim and focus. The layer stays mounted until its exit finishes, and callers keep the last content on screen meanwhile. Rapid open and close cancels the previous tween and continues from the current state. Each layer's tweens are collected in a `gsap.context()` and reverted on unmount. When `prefers-reduced-motion: reduce` applies, the target state shows directly and focus and actions are available immediately. Front-end tests run with reduced motion. [GSAP context and cleanup](https://gsap.com/docs/v3/GSAP/gsap.context()/)

## Do's and Don'ts

- The ledger conveys project scope and record relationships through region position and alignment. Text serves orientation, actions, status and error recovery. See the [frontend development guidelines](architecture/frontend.md#frontend-development).
- Titles identify the project view, folder, or record; buttons use verbs such as "Register test" (登记试验), "Upload files" (上传文件) and "Retry failed items" (重试失败项). Important status information stays next to the related object.
- Brand expression is concentrated in the wordmark, the blue palette and the type scale. Data areas use uniform neutral colors, simple tables and real data.


## Reviewed overview direction (2026-12-02)

The user selected calendar-first variant A in the isolated [overview prototype](../prototype/overview/README.md), captured in PR #44. Use the current prototype as the basis for the other project and record screens. Keep the existing Stellantis wordmark artwork, render it in brand blue directly on the light sidebar without a blue badge, and omit the top-right avatar. The default preview hides variant comparison controls. The signed-in application now implements the light shell and calendar overview; the isolated prototype remains a sample-data design reference. The dark palette is retained for sign-in and historical comparison.

The selected prototype places STLA-TDM in the toolbar breadcrumb in place of Workspace. The sidebar retains only the Stellantis wordmark above navigation. Its project section uses a native expandable disclosure with a folder icon and chevron; the separate create-project button remains available when the list is collapsed. Project navigation scrolls within the sidebar when needed.
