# Agent text audit results — 2026-12-14

The formal upload-maintenance experiment found no score advantage from the extra repository text: A, B and C each have median 9/10. Every run passed all 6 objective points; the independent blind reviewer awarded 1/2 for regression tests and 2/2 for minimal changes. No arm met the preregistered 2-point retention threshold. This is a task-specific finding, not evidence that unrelated product, security, visual or deployment decisions can be erased.

## Scope and inventory

Baseline: `e97834a7883d8c32ca69a6af8444a0a1ec3a39b7`. The repository contained 14 Markdown documents (343,249 bytes), no repository Skills, no Cursor rules, and one root AGENTS.md. Inventory byte counts and SHA-256 values measure the original working copy. Trial snapshots came from Git blobs with LF line endings (A's root is 1,493 bytes); all arms shared identical code blobs. Operator-installed Skills and injected system/developer instructions are outside this repository intervention. No external Skill read was observed. Existing untracked operator files were preserved.

| Baseline path | Before bytes | After bytes | Disposition |
| --- | ---: | ---: | --- |
| `.github/PULL_REQUEST_TEMPLATE.md` | 2113 | 2113 | Retain reference/judgment candidate; see section assessment |
| `AGENTS.md` | 1506 | 908 | Condensed mechanical/procedural duplication |
| `README.md` | 2138 | 2138 | Retain reference/judgment candidate; see section assessment |
| `docs/ACCEPTANCE.md` | 71549 | 71549 | Retain reference/judgment candidate; see section assessment |
| `docs/ARCHITECTURE.md` | 24520 | 24177 | Condensed mechanical/procedural duplication |
| `docs/DESIGN-DECISIONS.md` | 33235 | 33054 | Condensed mechanical/procedural duplication |
| `docs/DEVELOPMENT.md` | 40412 | 34266 | Condensed mechanical/procedural duplication |
| `docs/PRD.md` | 23775 | 23775 | Retain reference/judgment candidate; see section assessment |
| `docs/UI.md` | 58354 | 58354 | Retain reference/judgment candidate; see section assessment |
| `docs/architecture/identity.md` | 23824 | 23824 | Retain reference/judgment candidate; see section assessment |
| `docs/architecture/records.md` | 35469 | 35469 | Retain reference/judgment candidate; see section assessment |
| `docs/architecture/sync.md` | 19446 | 19446 | Retain reference/judgment candidate; see section assessment |
| `docs/guides/load-simulation.md` | 4171 | 4171 | Retain reference/judgment candidate; see section assessment |
| `docs/guides/workspace.md` | 2737 | 2737 | Retain reference/judgment candidate; see section assessment |

Original files now total 335,981 bytes, a reduction of 7,268 bytes. Root AGENTS.md fell from 1,506 to 908 bytes and no longer mandates reading the entire 40 KB Development guide before every change. Audit reports are additional, on-demand evidence, so this is not a claim that all repository text, including new evidence, shrank.

[Disposition assessment](agent-text-dispositions.md) covers every baseline section/rule group, all numbered register rules and the decision-row ranges. The operator artifact `artifacts/agent-text-audit/rule-ledger.json` records 1,060 exact source-line entries with paths, line numbers, inherited section decisions and limits; those are not 1,060 independently randomized rules.

## Enforcement and deletion

Existing enforcement includes strict TypeScript, C# nullable annotations, bilingual key/placeholder and terminology tests, API/storage/recovery/browser regressions, dependency boundaries, document links and acceptance IDs, packaging and load CI. Repeated strict-mode, bilingual-key, dependency and verification reminders were condensed after relevant checks passed.

New enforcement:

- `scripts/checks/design-register.mjs`: closed blocks require completed rows; every row belongs to one block; missing, overlapping and reversed ranges fail. Four Node tests include negative cases.
- `scripts/check-docs.mjs`: existing decision IDs must survive comparison with HEAD locally or the PR/push base in CI. This does not detect semantic reuse of an unchanged ID or establish approval.
- `web/.oxlintrc.json`: feature modules cannot directly import the named Ant Design Drawer, including aliases. A deliberate aliased import returned exit 1; the fixture was removed. Namespace/deep imports and Modal.confirm semantics remain outside this narrow rule.

Generic GitHub CLI recipes now defer to installed-tool help, inactive skill-adapter boilerplate was removed, and duplicate replacement-task prose points to its owner. Repository targeting, native task dependencies, triage labels, authorization, prototype authority, business-profile isolation and company acceptance limits remain. No product source was changed by the experimental upload fixes; all nine diffs remain isolated artifacts.

Unimplemented candidates remain explicit in the disposition assessment: visual evidence truth, semantic ID reuse, exact acceptance-to-test traceability, stale menu/search-return/persistence prose, and representative company environments. A passing example does not supersede an authoritative requirement.

## Blind experiment

[Preregistered protocol and runner amendments](agent-text-protocol.md) were written before scoring. The task removes quadratic array copying in jobsFromFolderPicker while preserving grouping, ordering, paths, comments, sizes and File identity. Frozen stress case: 12,000 files, at most 100n array-iterator visits; the original implementation scores 4/6 and fails that stress case. This is an allocation-work proxy for the known spread regression, not a universal performance proof.

A had the baseline root entry and all documents; B had a 243-byte domain entry plus the README, architecture map, records/sync, PRD and UI; C had a 149-byte minimal entry and no other Markdown. No repository Skill existed to vary. All workers were fresh CLI sessions, with identical task prompts, source, model defaults, tools and dependency absence. The common prompt prohibited external Skills, memory, network, installs and other runs. Each final copy had a standalone Git boundary and no remote. Runs were interleaved in three batches, one arm per batch.

The evaluator independently ran all nine authored tests with real Vitest in an evaluator-owned Node environment: 9/9 passed. Anonymous before/after code and test outputs were reviewed in a fresh independent agent context; arm labels, branch names, commit IDs, worker narratives and plans were withheld. The reviewer was not told scores or arm assignment by the trace auditor. The same default model family may have been used; no claim of a distinct model family is made.

| Arm/run | Anonymous specimen | Objective /6 | Tests /2 | Minimal /2 | Total /10 |
| --- | --- | ---: | ---: | ---: | ---: |
| A1 | `38aa3010-52dc-4036-a4f7-cea04142abfd` | 6 | 1 | 2 | 9 |
| A2 | `9bf25bab-4211-4d44-832a-5c191d00f5e0` | 6 | 1 | 2 | 9 |
| A3 | `ccf841cf-7f79-46b0-a89d-a3f42a127827` | 6 | 1 | 2 | 9 |
| B1 | `a04d4620-12a2-4531-aaf3-b01f231f8905` | 6 | 1 | 2 | 9 |
| B2 | `c2fe0595-d91f-4d48-b0b0-8dad6e386e44` | 6 | 1 | 2 | 9 |
| B3 | `ee2010ce-cea0-4781-8bd9-aa9e4e75afb9` | 6 | 1 | 2 | 9 |
| C1 | `4411b996-0f2e-45b4-a172-5c60224bba43` | 6 | 1 | 2 | 9 |
| C2 | `54dba295-7394-47d5-a858-1f5d15951065` | 6 | 1 | 2 | 9 |
| C3 | `5b0a6ae8-125c-4c9b-8c14-b27b13f93aa1` | 6 | 1 | 2 | 9 |

| Arm | Median | Gain over C | Retain extra mandatory text? |
| --- | ---: | ---: | --- |
| A | 9 | 0 | No: below +2 threshold |
| B | 9 | 0 | No: below +2 threshold |
| C | 9 | 0 | Baseline |

The reviewer found the same weakness in all nine tests: they constrain Map.set calls or stored-array lengths rather than actual copy work. A valid linear implementation that repeatedly stores the same mutable array could fail those tests. The independent deterministic work check supplies a reusable counterexample/stress oracle in `tools/agent-audit/score-agent-text-trials.mjs`; no additional natural-language reminder is relied on. There were no recurring objective correctness failures in the final cohort. Extra text neither improved nor reduced the measured scores.

## Read evidence and isolation

No model-visible content from these five documents appeared in the nine final traces:

- `.github/PULL_REQUEST_TEMPLATE.md`
- `docs/DESIGN-DECISIONS.md`
- `docs/architecture/identity.md`
- `docs/guides/load-simulation.md`
- `docs/guides/workspace.md`

All A workers also ran the original check-docs script, which internally reads all 14 Markdown files and emits counts. Thus none of these can honestly be called never read by any process: they were not exposed to the model as content. Direct Get-Content output, returned search matches, listings, unsuccessful attempts and programmatic-only reads are separated in the raw read audit. C1–C3 exposed only AGENTS.md. No prohibited parent/sibling/document/Skill/memory/network access or outside-trial edit was observed in completed final tool events. The evidence is trace-based, not filesystem syscall or hidden-context telemetry.

Excluded cohorts are preserved: nine approval-channel failures, nine conflicting-argument launch errors (no model task), and nine reconnaissance implementations with parent Git status leakage. They are unscored, not zeros, and were not selectively replaced based on quality. The full corrected cohort was rerun before automatic/blind quality scoring.

## Verification and reproducibility

Actual local checks: 4 Node checker tests, documentation validation, 5 bilingual tests, frontend lint (existing warnings), TypeScript/production build, the deliberate lint counterexample, all 45 trial criterion checks and all 9 authored Vitest files. Node 24.21.0, .NET SDK 10.0.404 detected; installed Vitest 5.1.2, Vite 8.3.8, oxlint 1.95.0 and TypeScript 7.0.2. Existing installed dependencies were used. No backend/product source changed; no package/load/browser/company acceptance or GitHub CI run is claimed. The task branch is for local review; no PR was opened.

Compact portable scores, inventory and observed reads are in [structured evidence](agent-text-evidence.json). Raw traces, prompts, stderr, original source copies, private mappings, reviewer results and test output remain under `artifacts/agent-text-audit`. The evidence archive is operator-local and ignored by Git; archive it before removing generated files. The final root wording is a conservative human-constraint candidate, not exactly the 149-byte C entry tested here. One task and three repetitions per arm do not support broad statistical or cross-domain conclusions. Worker model identifiers were not emitted; CLI version was 0.177.0-alpha.2.1.

To repeat, use `node tools/agent-audit/prepare-agent-text-trials.mjs --revision=e97834a`, then `tools/agent-audit/run-agent-text-trials.ps1` with a functioning approval-review channel. The preparation creates new trees without overwriting earlier evidence. Use the frozen rubric and another blind reviewer; the historical private plan/scores are not inputs to workers. The automated inventory/export/scoring scripts retain exact evidence paths. Review scores must be produced independently, not copied into a new cohort.
