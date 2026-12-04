# Replacing an interface

Use this procedure when a design replaces an existing interface, changes navigation, or retires browser workflows. The PRD owns product scope, UX-CONTRACT owns interaction and route behavior, and DESIGN owns appearance. Keep those meanings at their existing owners.

## Resolve the change before splitting tasks

Record the following in the specification and link to the relevant owning pages:

- Authority: specification, selected prototype variant and immutable commit.
- Supersedes: the exact earlier clauses and decisions this change replaces.
- Protected contracts: name the account, permission, data, publication and recovery behavior that remains.
- Disposition: for every affected capability, choose Add, Replace, Remove or Retain and complete the table below. An empty cell is an unresolved decision.

| Capability / disposition | New UI entry or none | Old URL resolution | API / receipt behavior | Historical data and pending work | Evidence |
| --- | --- | --- | --- | --- | --- |
| Example: remove workbook UI | None | Project ledger | Retained | Imported records remain readable | Rendered absence + legacy URL + API regression |

Resolve conflicts between the selected design and a retained feature before implementing that feature. A statement such as "preserve existing behavior" must identify its layer; preserving data or service operations does not require preserving their former browser screens. The current disposition is owned by the [PRD](../PRD.md#workspace-replacement-baseline), not by this example.

## Give every task a migration boundary

Each UI task identifies the entries it replaces, removed components and locale keys, old links it resolves, shared mechanisms it reuses, and its evidence. Reuse stable upload, retry, authorization and publishing behavior behind the new presentation. Treat unfinished transfers and offline work as user-visible responsibilities even when a published-item list is replaced.

The task graph includes an integration closeout task blocked by every affected UI slice. Its completion criteria are:

1. Every disposition row has evidence for the new surface and the removed surface.
2. All navigation, toolbar and direct legacy-URL paths reach the new experience.
3. A representative old project and unfinished operation survive through that experience.
4. The real-browser desktop/narrow checks, documentation reconciliation and local developer acceptance are recorded.

Company equipment/SMB deployment acceptance is a separate task with its own environment and blockers. A deployment exception does not mark an untested local UI case as passed.

## Carry decisions across context boundaries

At task start, read explicitly invoked skills and the repository task pointers. For work spanning sessions, keep one short task note in the operator workspace or issue; refer to source documents instead of copying their bodies. Carry these fields:

~~~text
Authority / prototype commit:
Superseded clauses and disposition table:
Protected contracts and exclusions:
Branch / worktree / last verified commit:
Completed evidence and failed or pending checks:
Unresolved decisions / next action:
Latest developer acceptance and PR authorization:
~~~

Update it at integration and handoff boundaries. On resume, verify the current branch, working tree, owning specification and pending checks. A summary saying "tests passed" applies only to its recorded commit and is not completion of missing scope.

## Verify both sides of the replacement

Extend the existing tests instead of introducing a second product implementation:

- Rendered app tests assert the complete expected navigation and action menus, one project search, obsolete controls absent, both locales and administrator/member behavior.
- Direct legacy URLs are tested for their destination and the absence of the former screen. Keep their resolver while retiring their UI.
- Public HTTP/storage tests cover real legacy records, archived reads/downloads, ordinary-name collisions, immutable failed publication candidates and same-ID transfer recovery. Keep the existing fixtures in RecordOriginalsTests and the rendered Resources tests.
- The integrated browser check uses the real local service and an isolated temporary profile/share. It exercises navigation, record/file links, download bytes and persisted upload recovery, and captures the key surfaces at 1440 and 390 CSS px.

Use explicit route/control assertions for mechanical constraints. Human judgement concerns design intent, visual hierarchy and whether the selected design is the right product experience; additional approval stages are not part of this procedure.

## Visual evidence and delivery

Browser screenshots are evidence of the tested source, not automatic approval of a new design. Compare the generated desktop/narrow images with the selected prototype and accepted screenshots before recording acceptance. Update a visual reference only with an intentional, accepted UI change; a CI rerun cannot approve it.

Keep commands at their [run-guide owner](../guides/run-and-release.md#workspace-regression-check). The browser runner owns its temporary service/profile/share and removes them on completion. Business sample-data generators used for developer acceptance remain in the operator workspace.

Run relevant checks once after the final change. Bound test workers on local machines; keep the original failure log and distinguish a functional failure from a test-runner startup failure. Re-run affected checks when a fix changes their input, and run a complete suite when integration or cross-cutting changes require it.

Parallel worktrees use independent dependency directories. Check for an active installer before rebuilding dependencies; a junction to another worktree's node_modules makes npm ci destructive to that worktree's running checks. Leave processes owned by other tasks alone.

Verification records identify source, environment and an as-of status. Current acceptance/merge status belongs in the PR; label earlier pending statements as historical rather than presenting them as current status. Delivery follows CONTRIBUTING: developer local acceptance, instruction to submit the PR, existing CI, merge and cleanup.
