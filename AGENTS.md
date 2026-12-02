# STLA-TDM Agent Entry Point

When starting a task, locate `docs/` from the repository root. Read the [contribution guide](docs/CONTRIBUTING.md) first, then read the body of [README.md](docs/README.md), [PRD.md](docs/PRD.md), and [ARCHITECTURE.md](docs/ARCHITECTURE.md) in that order. Before delivery, use the contribution guide to check that the documents were updated along with the actual changes.

Both collaborators and their agents must follow the [GitHub workflow](docs/CONTRIBUTING.md#github-workflow). The first time you use a clone, enable the repository's push hook. Start each task on its own branch from the latest `main`, and merge every change through a PR after the other collaborator approves the current commit.

Follow the [language conventions](docs/CONTRIBUTING.md#language-conventions): branch names, commits, PRs, and documents are in English first. Every user-visible string in the application exists in both Chinese and English.

When releasing or changing the product version, assess the compatibility impact according to the [product versioning rules](docs/CONTRIBUTING.md#product-versioning) and explain the reason for the version bump in the PR.

## Agent skills

### Issue tracker

Before creating or working from issues or feature specs, read [the GitHub Issues conventions](docs/agents/issue-tracker.md).

### Triage labels

Before triaging incoming issues, read [the label mapping](docs/agents/triage-labels.md).

### Domain docs

Before exploring domain behavior or updating terms and decisions, read [the single-context domain rules](docs/agents/domain.md). The canonical glossary is `docs/GLOSSARY.md`.
