# STLA-TDM Contribution Guide

This guide applies to the STLA-TDM repository and all of its subdirectories. Before starting a task, read the three project documents in `docs/`.

1. [README.md](README.md) describes the project stage, how to run it, and the deliverables.
2. [PRD.md](PRD.md) defines user flows, permissions, and the first-release acceptance criteria.
3. [ARCHITECTURE.md](ARCHITECTURE.md) covers the technology choices, data model, shared-write protocol, and coding conventions.

## Language Conventions

English comes first for everything in the repository and on GitHub. This applies to both collaborators and their agents.

| Item | Rule | Example |
| --- | --- | --- |
| Branch names | English, lowercase, hyphen-separated, with a type prefix such as `feature/`, `fix/`, or `docs/`. | `feature/language-switch` |
| Commit messages | English subject in the imperative mood that says what changed. Add the reason in the body when it is not obvious. | `docs: add language conventions` |
| Pull requests | Use an English title and body, following the [PR template](../.github/PULL_REQUEST_TEMPLATE.md). Format titles as `type(scope): imperative summary`; omit the scope when unnecessary. Common types are `feat`, `fix`, `docs`, `chore`, `test`, and `refactor`. Review comments are in English by default. | `feat(ui): add UI language switch` |
| Documentation | Write and update all documents in English. A short Chinese gloss in parentheses is fine where it prevents ambiguity, for example a literal UI label or a company-specific term. | `Sign in (登录)` |
| Code | Identifiers, comments, log messages, and error codes are in English. | `recordNotFound` |

The application itself is bilingual. Every user-visible string must exist in both Simplified Chinese (`zh-CN`) and English (`en-US`), and both locale files are updated in the same change. User data such as record names, VINs, file names, and comments is never translated. [Language switch requirement](PRD.md#2-core-features) · [Frontend conventions](ARCHITECTURE.md#frontend-development-conventions)

## GitHub Workflow

Each collaborator uses their own GitHub account, and each agent acts under its operator's identity. The workflow below applies to every change in this repository, including documentation and configuration.

1. **Branch from the latest `main`.** For every new task, run `git switch main` and `git pull --ff-only origin main`. Once in sync, create your own descriptive branch from that commit, for example `git switch --no-track -c feature/login-form origin/main` or `fix/header-bug`. When working in parallel, each person uses their own branch and working directory and keeps any existing uncommitted changes.
2. **Commit and push by logical change.** Each commit does one thing, and its message states what changed and why. Commit and push whenever a change can be reviewed on its own. Use `git push -u origin HEAD` for the first push to set up tracking, then `git push`.
3. **Review each other through PRs.** Open a PR against `main` that explains the purpose of the change and the actual verification results. Ask the other collaborator to review the diff under **Files changed** and submit a review. `main` only accepts changes through PRs. Neither the author nor an agent acting for the author may approve on the other person's behalf. Keep the PR open while waiting for review.
4. **Sync and confirm approval before merging.** On the task branch, run `git fetch origin` and `git merge origin/main`. Resolve any conflicts locally. Re-verify before pushing new commits, and ask the other person to review again after pushing. Before merging, run `git fetch origin` again, confirm that `git merge-base --is-ancestor origin/main '@{upstream}'` returns 0, and confirm that the other collaborator's valid review of the PR's latest commit is **Approve**. If `main` moves again, repeat the sync and checks.
5. **Clean up the remote branch after merging.** Once the PR status is **Merged**, GitHub deletes the task branch automatically. If the remote branch still exists, the branch author confirms it still points to the PR's last commit and then deletes it. Both clones can clear stale references with `git fetch --prune origin`.

### Enable the Push Hook in Every Clone

In a new clone, the agent runs `git config --local core.hooksPath .githooks` the first time it works there. A clone that already uses custom hooks keeps its hook directory and adds the check from this repository's [pre-push](../.githooks/pre-push) hook to its existing push checks. The hook blocks any push whose target is `refs/heads/main`, including an accidental push from a task branch to `main`.

After a task branch created from the latest `main` has new commits, you can self-check with `git push --dry-run origin HEAD:refs/heads/main`. The message "Push your task branch and merge into main through a PR." means the hook is active. When merging through the GitHub web UI or API, the person or agent performing the merge must confirm the review record from step 4.

## Product Versioning

When the collaborators or their agents release STLA-TDM, they use `X.Y.Z` (major.minor.patch). Compared with the previous release, decide which part to increment based on changes that users or callers can observe. When one release contains several kinds of changes, increment once at the highest level of impact.

| Kind of change | Increment rule | Example |
| --- | --- | --- |
| Backward-compatible fixes, such as correcting a calculation error or a security vulnerability, or improving performance while keeping external features and usage unchanged | Increment patch `Z` | `1.2.3` → `1.2.4` |
| Backward-compatible new features, such as an optional parameter where existing calls keep working as before | Increment minor `Y`, reset `Z` to zero | `1.2.4` → `1.3.0` |
| Breaking changes, such as removing a public function, changing a return format, or invalidating existing configuration so users must adapt | Increment major `X`, reset `Y` and `Z` to zero | `1.3.0` → `2.0.0` |

When changing the product version, state the old version, the new version, and the reasoning for the level in the PR. For breaking changes, describe which existing usages are affected and how users need to adapt.

## Ship Documentation with Project Changes

The user's explicit request for the current task takes precedence. Before delivering any change, check the three documents against the actual changes and update the affected content in the same change.

| Document | Changes to keep in sync |
| --- | --- |
| [README.md](README.md) | Project stage, prerequisites, installation and running, configuration, release or upgrade method. When a new runnable entry point is added, update the project status and the actual commands. |
| [PRD.md](PRD.md) | Product scope, features, user flows, permissions, and acceptance criteria. Every new or updated PRD states how acceptance is performed and when it passes. Performance cases specify the test load and how measurements are taken. |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Technology choices and reasons, directories and modules, interfaces and data model, storage and sync, migration approach, and coding conventions. |

Before delivery, check affected commands, paths, configuration keys, feature status, and acceptance IDs. Distinguish designed, implemented, and accepted, update status with actual verification results, and note the verification environment, such as a local Windows machine, a simulated shared folder, or the company SMB share. When several documents are involved, check that conventions and links are consistent.

List the updated documents and verification results in the PR or delivery summary. If no update is needed, explain why in one sentence. For GitHub PRs, use the repository's documentation checklist. Purely internal changes only require documentation updates when they affect the conventions above.
