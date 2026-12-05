# STLA-TDM Test Data Management

STLA-TDM helps a calibration team register, find, and share test data and project materials. Each engineer runs a Windows application with a local browser interface. Local accounts and pending work stay on that computer; the team ledger and originals live on the approved SMB share.

## Start here

| I need to… | Read |
| --- | --- |
| Install, run, develop, package, or upgrade | [Run and release](guides/run-and-release.md) |
| Register, import, search, upload, or organize materials | [Use the workspace](guides/workspace.md) |
| Understand product scope, workflows, fields, or permissions | [Product requirements](PRD.md) |
| Change a module or understand persistence | [Architecture map](ARCHITECTURE.md#read-by-change) |
| Verify behavior, performance, upgrades, or company deployment | [Product acceptance](product/acceptance.md); [load harness](guides/load-simulation.md) |
| Change navigation, feedback, keyboard behavior, or UI layout | [Interaction contract](UX-CONTRACT.md) |
| Change colors, typography, surfaces, or visual hierarchy | [Visual specification](DESIGN.md) |
| Migrate the released workspace to the glass design | [Journey inventory, legacy decisions and delivery sequence](product/glass-migration.md) |
| Resolve a business term | [Glossary](GLOSSARY.md) |
| Contribute code or documentation | [Contribution guide](CONTRIBUTING.md) |
| Replace UI or retire workflows | [Replacement procedure](agents/ui-replacement.md) |
| Run real-browser workspace regressions | [Workspace regression check](guides/run-and-release.md#workspace-regression-check) |

## Current status

The development branch implements the approved glass interface from sign-in through team setup, Overview, project work and administration. See the [implementation specification](product/glass-implementation-spec.md), [standalone prototype](../prototype/glass/index.html), [visual specification](DESIGN.md#approved-design-direction) and [interaction rules](UX-CONTRACT.md#glass-redesign-interaction-rules). The version descriptions below refer to the released app.

Version 1.0.1 uses [prototype A](../prototype/overview/README.md), as specified in [#61](https://github.com/yongkang2/STLA-TDM/issues/61). Overview leads with the activity calendar and project cards. Each project has Test records, Project files and one in-page search. Record registration, collaborative editing, submitter-owned validity, supplementary uploads and history use the right drawer. Project files provides a folder tree, renamed folders, file moves and downloads, with unplaced record originals shown in the project's deterministic Test data folder.

The account-row settings menu opens Team approval (online administrators), Shared folder and Sign out. Account registration/sign-in, device approval, shared-folder monitoring, local recovery, background sync and publishing/roster locks retain their contracts. Archived projects remain listed and readable. Removed browser features and adaptation guidance are listed in the [1.0.0 release notes](product/release-1.0.0.md); their server APIs, replay and storage remain supported. The sign-in theme stays dark; the workspace is light. The old static business prototype has been removed; its sign-in demo and assets remain.

Local API tests, rendered browser interactions, and simulated shared folders provide implementation evidence. **Company two-computer/SMB acceptance, endpoint policy, effective share permissions, and the full company load run have not been performed.** The 1.0.0 implementation scope excludes company acceptance; the earlier #56 disposition is retained as historical evidence. The [workspace verification record](product/workspace-verification.md) identifies the tested source, local results, known follow-ups and skipped checks. Implemented, locally verified, and accepted on company equipment remain separate states; [product acceptance](product/acceptance.md) retains the deployment pass criteria.

The 1.0.1 patch corrects direct sign-in's default destination to Overview and uses Test records for registration context and the ledger's accessible region. Replacement workflow checks and the isolated Chromium regression command are described in the entry links above. [Patch notes](product/release-1.0.1.md).

Progress dashboards and automated template reports are deferred; see [open decisions](PRD.md#8-open-decisions-and-deferred-features).

## Documentation ownership

| Information | Authoritative location |
| --- | --- |
| Project entry and current verification limits | This page |
| Ordered operational steps | `guides/` |
| Product requirements and domain words | `PRD.md`, `GLOSSARY.md` |
| Acceptance procedures and pass criteria | `product/acceptance.md` |
| System map and module contracts | `ARCHITECTURE.md`, `architecture/` |
| Interaction and visual decisions | `UX-CONTRACT.md`, `DESIGN.md` |
| Collaboration and documentation maintenance | `CONTRIBUTING.md` |
| Agent task conventions | `agents/`, reached from the root `AGENTS.md` |

Read the entry first, then follow the relevant task link. Keep a rule at its owning location and link to it from other pages. Source files, migrations, build manifests, and configuration own exhaustive implementation inventories; docs explain the contracts and reasons needed to change them safely.
