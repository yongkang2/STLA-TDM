# STLA-TDM

Windows test data management for calibration teams. Each engineer runs a local browser application; published records and originals live on the approved SMB share.

The current development baseline is the approved [Glass prototype](prototype/glass/index.html) and the working application. Released versions are available in Git history. Double-click [Start.cmd](Start.cmd) to open the current source using the existing local profile. Double-click [Create-Desktop-Shortcut.cmd](Create-Desktop-Shortcut.cmd) once to add a development shortcut. See [development](docs/DEVELOPMENT.md#run-from-source) for preview and stop instructions.

Run relevant local checks with the pinned development tools. [GitHub CI is the authoritative complete automated acceptance gate](docs/DEVELOPMENT.md#engineering-verification) before merging; company deployment and human visual acceptance remain separate.

## Documentation ownership

| Question | Owner |
| --- | --- |
| Features, fields, permissions, compatibility and terms | [PRD](docs/PRD.md) |
| Appearance, navigation, interaction and routes | [UI](docs/UI.md) |
| Confirmed Glass visual and motion decisions, one numbered row each | [Design decisions](docs/DESIGN-DECISIONS.md) |
| Phase 3 fluidity upgrade decisions, Motion Design System and implementation spec | [Fluidity specification](docs/FLUIDITY-SPEC.md) |
| Phase 4 plan, batch status, evidence and review gates | [Material and detail refinement](docs/MATERIAL-PLAN.md) |
| Phase 5 inventory, shared controls and two review gates | [Shared controls](docs/COMPONENT-PLAN.md) |
| Phase 6 desktop polish, batches and review gates | [Desktop polish](docs/POLISH-PLAN.md) |
| Module boundaries and technical contracts | [Architecture](docs/ARCHITECTURE.md#read-by-change) |
| Setup, contribution, issues, release and replacement procedure | [Development](docs/DEVELOPMENT.md) |
| Verification procedures, results and environment limits | [Acceptance](docs/ACCEPTANCE.md) |
| Daily usage | [Workspace guide](docs/guides/workspace.md) |

Read the owner for the task. Source and tests define the implemented behavior; approved product and UI requirements define intended behavior. Resolve disagreements explicitly before editing. Use Git history for retired design and planning records.

## Current status

Glass is implemented in the development branch. Company two-computer SMB, endpoint policy, effective permissions, backup/restore and full load acceptance remain pending. See [verification history](docs/ACCEPTANCE.md#verification-history).
