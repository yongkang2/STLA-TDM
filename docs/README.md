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
| Resolve a business term | [Glossary](GLOSSARY.md) |
| Contribute code or documentation | [Contribution guide](CONTRIBUTING.md) |

## Current status

The current source implements the project workspace from specification #45 (slices #46–#55): a calendar-first Overview, direct project ledger registration, team edits with submitter-owned validity, record and organization history, nested project folders, shared record-original access, logical folder/material moves, unified search, project Excel import with row-color evidence, and offline registration/edit recovery. Legacy category/test routes, stable record and upload IDs, originals, and pending drafts remain supported.

Existing account registration/sign-in, device approval, local recovery, background sync, per-project publishing locks, and Windows packaging remain in place. The signed-in workspace uses the light business theme; sign-in retains its dark theme. Isolated [overview prototypes](../prototype/overview/README.md) use sample data and are separate from the running application.

Local API tests, rendered browser interactions, and simulated shared folders provide implementation evidence. **Company two-computer/SMB acceptance, endpoint policy, effective share permissions, and the full company load run have not been performed.** On 2026-12-03 the operator allowed checks unavailable locally to be skipped for #56. The [workspace verification record](product/workspace-verification.md) identifies the tested source, local results, known follow-ups and skipped checks. Implemented, locally verified, and accepted on company equipment remain separate states; [product acceptance](product/acceptance.md) retains the deployment pass criteria.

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
