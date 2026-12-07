# STLA-TDM Agent Entry Point

Read [Development](docs/DEVELOPMENT.md) and the [project entry](README.md) before making changes.

- Product behavior, fields, permissions and terminology: [PRD](docs/PRD.md).
- Implementation: [architecture map](docs/ARCHITECTURE.md#read-by-change) and relevant [acceptance cases](docs/ACCEPTANCE.md).
- UI: [UI contract](docs/UI.md) and [frontend architecture](docs/ARCHITECTURE.md#frontend-architecture).
- UI replacement: [replacement procedure](docs/DEVELOPMENT.md#replacing-an-interface).
- Run, package or upgrade: [run and release](docs/DEVELOPMENT.md#run-and-release); load: [load harness](docs/guides/load-simulation.md).
- Issues and triage: [issue tracker](docs/DEVELOPMENT.md#issue-tracker).
- Documentation changes: [ownership map](README.md#documentation-ownership).

Follow the [GitHub workflow](docs/DEVELOPMENT.md#github-workflow), [language conventions](docs/DEVELOPMENT.md#language-conventions), [versioning](docs/DEVELOPMENT.md#product-versioning) and [documentation check](docs/DEVELOPMENT.md#ship-documentation-with-project-changes). Use the [engineering verification](docs/DEVELOPMENT.md#engineering-verification) gate: run relevant available local checks, report environment-blocked checks, and require all GitHub CI jobs to pass on the latest PR head before merging. Do not revive retired features, weaken tests or present historical results as current acceptance. Report actual checks and environment; retain company acceptance limits.
