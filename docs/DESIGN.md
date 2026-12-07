---
version: alpha
name: STLA-TDM
description: "Released 1.0.1 sign-in tokens. The approved glass redesign is specified below."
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

The [glass prototype](../prototype/glass/index.html) is the visual reference for the current development interface, from sign-in and registration through team setup, project work and administration. Open the file locally and use the prototype navigator to select a screen. The navigator, sample data and layout comparison switch are demonstration controls.

| Surface | Treatment | Reading order |
| --- | --- | --- |
| Account panel, toolbar and sidebar | Translucent blue-gray fill, narrow directional highlight and soft shadow. Keep the panel edge visible against the lightest background. | Preserve the account form layout, wordmark and background orbit. Keep labels and the password visibility control legible. |
| Menu, confirmation and detail drawer | Carry the same edge lighting into the overlay. Give text and editable fields a denser backing. | Show the item or decision first, supporting context next and actions together. |
| Calendar, project cards and tables | Use light, mostly opaque surfaces, fine dividers and restrained shadows. | In activity rows lead with the record name. Follow with the action, project and actor; align times separately. In project cards lead with the name and description, then counts and last update. |

Give navigation items, folders and activity rows rounded hover and selection backgrounds. Center each icon in its collapsed hit area. A record's validity uses a localized label, icon and semantic color. A separate pending-sync label belongs to the affected record. Honor reduced transparency with solid surfaces and maintain visible boundaries and focus in forced colors.

The desktop glass sidebar starts at 238 CSS px, resizes from 200 to 360 px and collapses to a 64 px rail. Collapse and reorder apply the final layout immediately and animate the visible changes with shared GSAP transforms. Below 1024 CSS px the navigation uses a left drawer. The account pages use the light glass palette and retain the established form layout.

### Released 1.0.1 baseline

The YAML tokens above and the implementation details below describe the shipped interface. Its workspace follows [prototype A](../prototype/overview/README.md) at `59a8a04` and [specification #61](https://github.com/yongkang2/STLA-TDM/issues/61). Use this baseline when maintaining 1.0.1 and the glass reference when implementing the redesign.

## Overview

The workspace page is `#F4F5F8`, content white, sidebar `#EDF0F7`, text `#202530`, muted text `#687489`, dividers `#E7E9EE`. Toolbar translucency is restrained; content tables stay clear and stable. The dark palette in the token block above applies exclusively to sign-in and registration.

### Logo

The existing wordmark appears once in blue directly on the light sidebar, with the accessible name Stellantis. Forced colors use CanvasText. Sign-in keeps its existing white wordmark, dark star-trail background and frosted form. Do not alter its layout, animation or registration controls.

### Theme Implementation

`web/src/app/theme.ts` owns Ant Design themes and `web/src/index.css` the surfaces and geometry. `shell-light` on the document root gives portaled workspace overlays light surfaces; account pages retain the dark theme. No new component library is introduced.

## Colors

Blue marks selection, links and primary actions. Validity has text plus a status dot. Errors and offline warnings retain labels/icons. Focus must remain clearly visible; high-contrast mode uses system colors.

## Typography

Use the prototype's Segoe UI font stack with Microsoft YaHei UI/standard system fallbacks. Preserve original user names, vehicles and file names. Page titles use the prototype's responsive 26–36 px scale; body/control labels remain readable at narrow widths and browser zoom.

## Layout

Desktop sidebar: 238 px, fixed full height, wordmark above navigation and account row anchored below the scrolling project list. Toolbar: 68 px with breadcrumb, date and language. Page: 32 px vertical and 40 px horizontal padding. Calendar/activity lead Overview; project cards follow. Projects show a title/description, segmented switch with search, then the active view. Project files has a 200 px tree alongside folder content.

Below 1024 px use the left navigation drawer, 16 px page margins and wrapping project controls. The file tree stacks above contents. Constrain horizontal scrolling to table regions; drawers fit the viewport. Match the 390 px prototype hierarchy without document overflow.

## Components

### Language Toggle

Show the target language, EN or 中文, with the existing accessible name and preference behavior. Preserve forms when switched.

### Overlay Levels

Record details/forms use LayerDrawer, short name/destination decisions LayerModal. Workspace overlays use light surfaces, a subtle border and the existing level-specific scrim/shadow. The [interaction contract](UX-CONTRACT.md#components-and-feedback) owns focus, dismissal and flow.

### Motion

Keep the existing GSAP transform/opacity transitions and Ant Design focus management. With reduced motion, render end states directly. Avoid looping business-page decoration. Sign-in retains its existing entrance and replay behavior.

## Verification

Compare the development interface with the approved glass prototype at 1440 and 390 px in both locales, including keyboard and reduced motion. Use prototype A for the released 1.0.1 baseline. See the [verification record](product/workspace-verification.md) for actual results and environment limits.
