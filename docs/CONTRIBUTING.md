# STLA-TDM Contribution Guide

This guide applies to the repository and all subdirectories. Read the [project entry and task map](README.md) after this guide, then follow the relevant product, module, operation, or UI links. The root `AGENTS.md` gives agent-specific task triggers.

## Language Conventions

English comes first for everything in the repository and on GitHub. This applies to both collaborators and their agents.

| Item | Rule | Example |
| --- | --- | --- |
| Branch names | English, lowercase, hyphen-separated, with a type prefix such as `feature/`, `fix/`, or `docs/`. | `feature/language-switch` |
| Commit messages | English subject in the imperative mood that says what changed. Add the reason in the body when it is not obvious. | `docs: add language conventions` |
| Pull requests | Use an English title and body, following the [PR template](../.github/PULL_REQUEST_TEMPLATE.md). Format titles as `type(scope): imperative summary`; omit the scope when unnecessary. Common types are `feat`, `fix`, `docs`, `chore`, `test`, and `refactor`. Review comments are in English by default. | `feat(ui): add UI language switch` |
| Documentation | Write and update all documents in English. A short Chinese gloss in parentheses is fine where it prevents ambiguity, for example a literal UI label or a company-specific term. | `Sign in (登录)` |
| Code | Identifiers, comments, log messages, and error codes are in English. | `recordNotFound` |

The application itself is bilingual. Every user-visible string must exist in both Simplified Chinese (`zh-CN`) and English (`en-US`), and both locale files are updated in the same change. User data such as record names, VINs, file names, and comments is never translated. [Language switch requirement](PRD.md#2-core-features) · [Frontend conventions](architecture/frontend.md#frontend-development)

## GitHub Workflow

Each collaborator uses their own GitHub account, and each agent acts under its operator's identity. The workflow below applies to every change in this repository, including documentation and configuration.

1. **Branch from the latest `main`.** For every new task, run `git switch main` and `git pull --ff-only origin main`. Once in sync, create your own descriptive branch from that commit, for example `git switch --no-track -c feature/login-form origin/main` or `fix/header-bug`. When working in parallel, each person uses their own branch and working directory and keeps any existing uncommitted changes.
2. **Commit and push by logical change.** Each commit does one thing, and its message states what changed and why. Commit and push whenever a change can be reviewed on its own. Use `git push -u origin HEAD` for the first push to set up tracking, then `git push`.
3. **Prepare local acceptance before opening a PR.** After development and the relevant verification pass, generate a disposable batch of synthetic test data for changes that need application runtime acceptance. Cover the changed behavior's normal cases, empty states, and key failures. Use a separate local data directory and a simulated shared directory; keep existing accounts, business data, and company shares untouched. Give the developer launch and cleanup instructions, the data locations, and the expected results. For documentation-only or other changes that need no test data, explain why and provide the changed files for inspection instead. Keep the task branch without a PR while the developer checks the result. If changes are requested, implement them, re-verify, and refresh the acceptance data and instructions as needed.
4. **Create and merge the PR when instructed.** The developer's instruction to submit a PR (for example, "提交 PR") confirms acceptance and authorizes the agent to create a PR against `main`, wait for the existing CI, merge, and perform post-merge cleanup without separate confirmations. Explain the purpose, actual verification results and environment, and developer acceptance in the PR. Skip human and AI review; no review approval is required. `main` still only accepts changes through PRs.
5. **Sync and verify before merging.** On the task branch, run `git fetch origin` and `git merge origin/main`. Resolve conflicts locally, re-verify, and push any new commits. Fix verification or CI failures and repeat the affected checks. If a fix or conflict resolution changes behavior already accepted by the developer, return to local acceptance and wait for a renewed instruction to submit the PR before merging. Before merging, run `git fetch origin` again, confirm that `git merge-base --is-ancestor origin/main '@{upstream}'` returns 0, and confirm that the relevant verification and all existing PR CI jobs have passed for the latest commit. If `main` moves again, repeat the sync and checks.
6. **Clean up the remote branch after merging.** Once the PR status is **Merged**, GitHub deletes the task branch automatically. If the remote branch still exists, the branch author confirms it still points to the PR's last commit and then deletes it. Both clones can clear stale references with `git fetch --prune origin`.

### Interface Replacement Checks

For a replacement of UI, navigation or browser workflows, follow the [replacement procedure](agents/ui-replacement.md). Record the design authority, superseded clauses and per-layer capability disposition before coding. Each slice owns its removed entries and old-link resolution; the integration task owns the complete user path and negative assertions. Keep company deployment acceptance separate from local completion.

Use the existing rendered/API checks and the [isolated workspace browser check](guides/run-and-release.md#workspace-regression-check). Provide the actual source, failure evidence, desktop/narrow screenshots and remaining checks for developer acceptance. This adds no human or AI review requirement to the workflow above.

### Enable the Push Hook in Every Clone

In a new clone, the agent runs `git config --local core.hooksPath .githooks` the first time it works there. A clone that already uses custom hooks keeps its hook directory and adds the check from this repository's [pre-push](../.githooks/pre-push) hook to its existing push checks. The hook blocks any push whose target is `refs/heads/main`, including an accidental push from a task branch to `main`.

After a task branch created from the latest `main` has new commits, you can self-check with `git push --dry-run origin HEAD:refs/heads/main`. The message "Push your task branch and merge into main through a PR." means the hook is active. When merging through the GitHub web UI or API, the person or agent performing the merge must confirm the developer's instruction from step 4 and the sync and verification results from step 5.

## Product Versioning

When the collaborators or their agents release STLA-TDM, they use `X.Y.Z` (major.minor.patch). Compared with the previous release, decide which part to increment based on changes that users or callers can observe. When one release contains several kinds of changes, increment once at the highest level of impact.

| Kind of change | Increment rule | Example |
| --- | --- | --- |
| Backward-compatible fixes, such as correcting a calculation error or a security vulnerability, or improving performance while keeping external features and usage unchanged | Increment patch `Z` | `1.2.3` → `1.2.4` |
| Backward-compatible new features, such as an optional parameter where existing calls keep working as before | Increment minor `Y`, reset `Z` to zero | `1.2.4` → `1.3.0` |
| Breaking changes, such as removing a public function, changing a return format, or invalidating existing configuration so users must adapt | Increment major `X`, reset `Y` and `Z` to zero | `1.3.0` → `2.0.0` |

When changing the product version, state the old version, the new version, and the reasoning for the level in the PR. For breaking changes, describe which existing usages are affected and how users need to adapt.

## Ship Documentation with Project Changes

The user's explicit request for the current task takes precedence. Before delivery, check the project entry, PRD, and architecture map for impact, then update affected owning pages and their navigation in the same change. Detailed references are loaded by task rather than read in full for every change.

| Document | Changes to keep in sync |
| --- | --- |
| [Project entry](README.md) and [guides](guides/run-and-release.md) | Keep current scope and verification limits in the entry; update operational steps in the owning guide when running, configuration, release, or upgrade methods change. |
| [PRD](PRD.md) and [acceptance](product/acceptance.md) | Update requirements, user flows, fields, and permissions in the PRD; keep procedures and pass criteria in acceptance. Performance cases specify load and measurement. |
| [Architecture map](ARCHITECTURE.md) and [module references](ARCHITECTURE.md#read-by-change) | Update the affected technical contract and reasons. Change the map only when module responsibilities or reading routes change. |
| [UX contract](UX-CONTRACT.md) and [visual specification](DESIGN.md) | Keep interaction behavior and visual decisions at their respective source. |
| `AGENTS.md` and [ownership map](README.md#documentation-ownership) | When documents move or split, update triggers, navigation, and every affected relative path/heading link; preserve acceptance IDs. |

Before delivery, check affected commands, paths, configuration keys, feature status, and acceptance IDs. Distinguish designed, implemented, and accepted, update status with actual verification results, and note the verification environment, such as a local Windows machine, a simulated shared folder, or the company SMB share. When several documents are involved, check that conventions and links are consistent.

List the updated documents and verification results in the PR or delivery summary. If no update is needed, explain why in one sentence. For GitHub PRs, use the repository's documentation checklist. Purely internal changes only require documentation updates when they affect the conventions above.
