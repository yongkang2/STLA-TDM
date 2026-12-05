# STLA-TDM Glass Frontend Implementation Specification

Status: Scope and product decisions approved

Design authority: [Approved visual specification](../DESIGN.md#approved-design-direction) and [interaction contract](../UX-CONTRACT.md#glass-redesign-interaction-rules), with the approved interactive prototype linked from both.

Implementation baseline: [Journey inventory at 842e24c](glass-migration.md). Terminology follows the [project glossary](../GLOSSARY.md).

## Problem statement

The approved glass prototype defines the desired experience, while the runnable application still uses the 1.0.1 interface. Engineers need a consistent path from first sign-in to finding, editing and sharing test data. Administrators need to recover accidentally deleted projects and records. Future features need shared components and observable acceptance criteria so new pages fit the same interface.

## Solution

Implement the approved design in the real application. Carry each journey through its actual routes, authorization, persistence and feedback. Reuse working account, shared-folder, upload and synchronization capabilities. Extend the product contracts for project descriptions and recoverable deletion. Acceptance starts with an empty, disposable workspace because the project has no historical business data to migrate.

## User stories

1. As a returning engineer, I want to sign in and land on Overview so that I can resume my work.
2. As a new engineer, I want to register and recover from an interrupted registration so that I can finish setting up my account.
3. As an engineer entering a password, I want a named eye control that works with the keyboard so that I can verify my entry.
4. As a bilingual user, I want to change language without losing form values or selection so that I can work in either locale.
5. As a first-time user, I want to check a shared-folder path and see why it is unavailable so that I can correct it.
6. As a team initiator, I want to create a team in a suitable empty shared folder so that others can request access.
7. As an applicant, I want to request access to an existing team and see the result of the request so that I know when I can work.
8. As an administrator, I want to approve or reject requests and revoke device access so that I can manage participation.
9. As an engineer, I want a calendar, daily changes and project cards on Overview so that I can see recent work and reach its source.
10. As an engineer using a small window, I want to collapse or resize navigation and open projects from the icon rail so that I can give content more room.
11. As an engineer managing several projects, I want to reorder my sidebar entries so that frequently used projects are easy to reach.
12. As an approved member, I want to create a project with an optional description so that I can organize related test data.
13. As an administrator, I want to rename a project so that its title reflects current work.
14. As an engineer, I want Test records and Project files within the same project so that I can switch context without finding the project again.
15. As an engineer, I want to filter records and search for records or files, with a clear action when there are no results, so that I can recover from a narrow query.
16. As an engineer, I want to register a test record with a vehicle identifier, test name and optional files so that I can share the result.
17. As an authorized editor, I want to edit a record and review its history so that I can correct its details and trace changes.
18. As an editor, I want to confirm before discarding unsaved changes so that an accidental dismissal cannot erase my input.
19. As the submitting member, I want to judge a record's validity so that others can interpret the recorded result.
20. As an engineer working offline, I want pending synchronization shown on the affected record so that I know which work still needs publishing.
21. As an engineer organizing materials, I want to create or rename folders, upload, move and download files, and open an original's test record so that I can find the data in context.
22. As an engineer with an interrupted upload, I want to see its state and retry it so that I can finish the transfer once.
23. As an administrator, I want to move a populated project or individual test record to the recycle bin so that I can remove it from daily work and recover it when needed.
24. As an administrator, I want to restore items with their contents and original identities so that the team can open the same records and files again.
25. As an engineer using keyboard navigation or reduced motion, I want clear focus and usable controls so that I can complete the same journeys.
26. As a maintainer, I want reusable components and clear design rules so that future pages use the same hierarchy, feedback and motion.

## Implementation decisions and journey acceptance

| Journey | Service and permission contract | Local acceptance |
| --- | --- | --- |
| Sign in, registration and recovery | Reuse account registration, session, remembered login, registration recovery and locale preferences. Apply the approved light account design to real forms. | Register a fresh user, recover an interrupted registration, sign in again and reach Overview as an approved member. Verify password visibility by keyboard, server errors near their controls and form values across a language switch. |
| Shared folder and team | Reuse path validation, team creation, join requests, approval, rejection and device revocation. Team administration follows service authorization. Show actual connection and approval state. | Run both first-use branches on simulated shares. Try an unreachable path, create a team on an empty share, request entry on an existing team, approve and reopen as the applicant. Exercise rejection and revocation with disposable accounts. |
| Overview and navigation | Reuse the activity feed and project context. Maintain date navigation, project filtering and record or file destinations. Keep sidebar presentation order independent of project identity and shared catalog order. | Change date and filter, open a record-related event and a regular upload event, open a project card, collapse, resize and reorder the desktop sidebar. Reopen the workspace and check the presentation order. |
| Projects | Reuse project creation and version-checked rename. Add an optional description across create, persistent storage and read projection. Use the existing create authorization. Show Rename only to administrators and keep the existing administrator check on the API. | Create with and without a description, restart and verify the description on the card and project page. Rename as an administrator, verify that a regular member is denied even if they created the project, and check that a stale edit receives a clear conflict response. |
| Test records and sync | Reuse registration, authorized collaborative edits, history, pending operations and file ownership. Only the submitting member judges validity. Track publication separately from validity. Preserve form input on failure or on choosing Continue editing. | Register with and without files, edit and inspect history, verify a second member cannot change validity. Press Escape on a modified form and confirm that Continue editing keeps the input. Disconnect, save, restart and reconnect. Verify one published record and removal of its pending label. |
| Project files and search | Reuse stable folder and file identities, logical moves, transfer retries and project search. Originals remain associated with their source records when moved. Preserve the behavior of the Test data folder and user-renamed labels. | Rename the Test data folder, move and download an original, open its source record, compare the downloaded contents and retry an interrupted transfer. Verify empty ledger, filtered results and search states offer their relevant next action. |
| Shared-folder status and local recovery | Use real status and existing recovery. Reuse stable operation IDs and actionable error feedback. When the project is in the recycle bin, retain offline drafts on their originating device and explain why they cannot publish. Allow retry after the administrator restores the project. | Interrupt and resume work using an isolated profile. Verify statuses and next actions against actual queued data and check that retries have one result. |
| Recycle bin | Add persistent administrator-only operations to move projects and individual records to the bin, list deleted items and restore them. Enforce permissions at the API and ensure active reads, search, activity links and direct access agree on item visibility. Keep stable identities, file references and receipts. Restore a parent before separately deleted children, which stay in the bin until explicitly restored. | As an administrator, delete a populated project, verify that its active routes and content are unavailable, restart, restore it and open its records and download its files. Repeat for a single record. Verify direct API denial for members, repeated requests, a stale version and recovery after an interrupted operation. |

New publication operations should use existing operation identities, version checks and replay. A completed recycle operation has a consistent result after an index rebuild. Reconcile the PRD, route contract, visual specification and relevant tests as each journey ships. Remove retired controls and associated styles or translations after their last use is accounted for.

## Observable visual and interaction criteria

| Area | Pass condition |
| --- | --- |
| Material and text | On the lightest part of the background, the panel edge remains visible as a soft highlight and shadow. Account surfaces, navigation and overlays use the same blue-gray material. Table and form text remains legible where an overlay covers content. |
| Reading order | Titles precede supporting copy. Activity shows the test or item name before the action, with the timestamp aligned separately. Project cards present name, description, counts and last update. Validity uses a label and icon as well as color. Pending sync appears separately on the affected record. |
| Sidebar | The collapse control, Overview and Projects icons center in their hit areas on the collapsed rail. The content expands as labels fade. Projects opens its submenu from the rail. Expanded groups show a rotating chevron. Resizing and reordering settle without obscuring the current selection. |
| Selection and motion | The highlight slides to the selected navigation item or tab. Rapid switching settles on the last selection. Hovering navigation or folder links adds rounded feedback with no underline. Press and release give subtle compression and rebound. Menus open near their trigger and the record drawer enters from the side. |
| Keyboard and accessibility | Icon-only actions have names. Focus is visible. Escape and focus restoration work for menus and drawers. A discard confirmation initially focuses Continue editing. Reduced motion shows the final state immediately and reduced transparency gives floating surfaces a solid backing. |
| Responsive and bilingual | Check 1440 and 390 CSS px in zh-CN and en-US with long project and file names. Navigation and drawers stay usable, labels stay readable and horizontal scrolling stays within the intended table region. |
| Future features | Use shared surface, button, navigation, table, menu, drawer, focus and motion patterns. Reuse the same empty, pending and error feedback for new workflows. |

## Testing decisions

- Use the existing integrated browser check as the main acceptance path. Run against the local application, with a separate profile and simulated share, following the [workspace regression guide](../guides/run-and-release.md#workspace-regression-check). Capture desktop and narrow evidence for account, setup, workspace and overlays. Use real account roles and verify user-visible results.
- Extend existing rendered tests for roles, locale, focus, dirty form dismissal and page destinations. Use the existing API and storage suites for direct authorization, operation retry, restart, replay, read visibility and file identity. These checks cover boundaries a screenshot or a browser-only assertion cannot establish.
- The minimum end-to-end run starts from a fresh workspace. Create a team and approve a second account, create a project, register a record, upload and download an original, interrupt synchronization, restore connectivity, then delete and restore the populated project. Record actual results and environment alongside the [product acceptance cases](acceptance.md).

### Local review walkthrough

1. Open the application with an empty test profile and a simulated shared folder. Register the first account, create a team, then register a second account and approve its join request from the administrator session. Verify that the approved account reaches Overview.
2. Create a project with a description. Add two test records and attach an original to each. Verify that Overview links to the right record and that Project files can download the original. Rename its folder, move one original, then follow its link back to the same record.
3. Edit a record, press Escape and choose Continue editing. Verify the changed value is still in the form. Repeat and discard, then reopen the record to check its saved value. Switch tabs rapidly and confirm that the final visible content matches the last selected tab.
4. Interrupt the simulated share connection, save a record and restart the local application. Verify that the affected record still shows pending sync. Reconnect and verify that it publishes once and the pending label clears.
5. As an administrator, move one record to the bin first, then move the populated project. Check that the project disappears from navigation and search and that its direct link cannot expose its contents. Restore the project and download the remaining record's original. Check that the separately deleted record stays in the bin until restored. Repeat a delete or restore as a regular member through the local API and verify authorization denies it.
6. Compare the running application with the approved prototype at 1440 and 390 CSS px in both locales. Check sidebar icon alignment, rounded hover feedback, reading order and the panel edge over the light background. Repeat navigation and dialog dismissal using the keyboard and the reduced-motion setting.

For implementation acceptance, run `npm run test:browser` from the web application directory using the linked workspace regression guide. Keep the expected outcomes above with the test evidence. Include a two-profile check where an offline draft survives project deletion, then publishes once after restoration and retry.

## Out of scope

- Permanent deletion. The first release supports moving to the recycle bin and restoring.
- Migration of historical business data or archived projects. Use disposable development data and a fresh workspace.
- Company two-computer and SMB deployment acceptance, which needs the company environment.
- Prototype navigation, role switches, simulated connection buttons and in-memory demo data as application features.

## Confirmed product decisions

- Only administrators may rename projects, including projects created by another member. Apply the same authorization in the menu and API.
- The initial recycle bin supports moving projects and records to the bin and restoring them. Permanent deletion is deferred.
- When a project is in the bin, keep its offline drafts on the originating device and show why publication is blocked. After an administrator restores the project, the originating user can retry. A retry publishes the record once with the original operation identity.
