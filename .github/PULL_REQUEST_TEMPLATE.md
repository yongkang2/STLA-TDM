## Changes and Verification

<!-- Title: type(scope): short imperative English summary. Omit scope when unnecessary. Example: feat(ui): add a runnable ledger prototype. -->

<!-- Summarize the changes, the actual verification results, and the environment. Write the PR in English. Create the PR only after the developer instructs you to submit it; follow docs/DEVELOPMENT.md#github-workflow. -->

<!-- When changing the product version, state old version → new version and the reasoning for the level. For breaking changes, list the affected usages and how to migrate. -->

<!-- For a UI replacement: link the authority/supersedes/disposition table; account for retired controls, legacy routes and protected recovery. Include negative-control, upgrade and desktop/narrow browser evidence. For other changes, state that this is not a UI replacement. See docs/DEVELOPMENT.md#replacing-an-interface. -->

## Documentation Check

- [ ] Checked `README.md`, `docs/PRD.md`, and `docs/ARCHITECTURE.md` against the actual changes; affected documents are updated in this PR.
- [ ] New or changed user-visible strings exist in both Chinese and English.

<!-- List the updated documents. If none need updating, explain why. When features or permissions change, include the related acceptance IDs and results. -->

## Pre-merge Check

- [ ] The developer accepted the result and instructed the agent to submit the PR, authorizing merge and cleanup without human or AI review.
- [ ] Disposable local acceptance data and launch/cleanup instructions were provided, or the reason no test data was needed is recorded.
- [ ] Relevant local checks and any environment-blocked checks are recorded with their actual results.
- [ ] The task branch includes the latest `main`, and all required GitHub CI jobs (build, package, load-smoke) have passed for the latest PR head.

<!-- Record developer acceptance and the test-data locations or exemption reason. If later fixes or conflict resolution change accepted behavior, obtain renewed local acceptance and an instruction to submit the PR before merging. -->
