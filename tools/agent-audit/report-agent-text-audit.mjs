import fs from 'node:fs'
import path from 'node:path'

const repo = path.resolve(import.meta.dirname, '../..')
const dir = path.join(repo, 'artifacts/agent-text-audit')
const read = p => JSON.parse(fs.readFileSync(path.join(dir, p), 'utf8'))
const plan = read('trial-plan.private.json')
const auto = read('automatic-scores.json')
const reviews = read('specimens/review-scores.json')
const tests = read('artifact-tests.json')
const reads = read('read-audit.json')
const sizes = read('byte-inventory.json')
const visible = new Set(reads.runs.flatMap(r => [...Object.keys(r.modelVisibleDirectReads), ...Object.keys(r.modelVisibleSearchOutputs)]))
const scores = plan.plan.map(t => {
  const a = auto.find(r => r.id === t.id), review = reviews.find(r => r.id === t.id)
  const trace = reads.runs.find(r => r.id === t.id), test = tests.find(r => r.id === t.id)
  if (!a?.completed || !review || !trace?.completed || test?.exit !== 0) throw new Error('Incomplete specimen ' + t.id)
  const automatic = a.checks.reduce((n, c) => n + c.points, 0)
  return { id: t.id, arm: t.arm, repetition: t.repetition, automatic, testPoints: review.testPoints, minimalPoints: review.minimalPoints,
    total: automatic + review.testPoints + review.minimalPoints, review,
    directReads: Object.keys(trace.modelVisibleDirectReads), searchReads: Object.keys(trace.modelVisibleSearchOutputs), programmaticOnly: trace.programmaticOnlyFiles,
    tokenUsage: a.usage }
})
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const medians = Object.fromEntries(['A', 'B', 'C'].map(arm => [arm, median(scores.filter(s => s.arm === arm).map(s => s.total))]))
const neverVisible = sizes.map(s => s.path).filter(p => !visible.has(p))
const evidence = { baseline: plan.baseline, protocol: 'docs/audits/agent-text-protocol.md', inventory: sizes, scores, medians, neverModelVisible: neverVisible,
  leakage: 'No prohibited access observed in confirmatory tool traces; no OS-level telemetry.',
  skills: { repositorySkills: 0, cursorRules: 0, externalSkills: 'Outside repository intervention; no reads observed' },
  limitations: ['One upload-maintenance task, three repetitions per arm; no statistical significance claim.', 'No worker model identifier in emitted JSONL; same CLI defaults, version 0.177.0-alpha.2.1.', 'Independent reviewer context, not necessarily a different model family.', 'Evaluator tests use real Vitest with Node File APIs; no browser or full application build per trial.', 'Raw evidence and snapshots remain in ignored artifacts; this compact evidence is portable.'] }
fs.writeFileSync(path.join(repo, 'docs/audits/agent-text-evidence.json'), JSON.stringify(evidence, null, 2) + '\n')
const before = sizes.reduce((n, s) => n + s.beforeBytes, 0), after = sizes.reduce((n, s) => n + s.afterBytes, 0)
const text = `# Agent text audit results — 2026-12-14

The formal upload-maintenance experiment found no score advantage from the extra repository text: A, B and C each have median ${medians.A}/10. Every run passed all 6 objective points; the independent blind reviewer awarded 1/2 for regression tests and 2/2 for minimal changes. No arm met the preregistered 2-point retention threshold. This is a task-specific finding, not evidence that unrelated product, security, visual or deployment decisions can be erased.

## Scope and inventory

Baseline: \`${plan.baseline}\`. The repository contained 14 Markdown documents (${before.toLocaleString('en-US')} bytes), no repository Skills, no Cursor rules, and one root AGENTS.md. Inventory byte counts and SHA-256 values measure the original working copy. Trial snapshots came from Git blobs with LF line endings (A's root is 1,493 bytes); all arms shared identical code blobs. Operator-installed Skills and injected system/developer instructions are outside this repository intervention. No external Skill read was observed. Existing untracked operator files were preserved.

| Baseline path | Before bytes | After bytes | Disposition |
| --- | ---: | ---: | --- |
${sizes.map(s => `| \`${s.path}\` | ${s.beforeBytes} | ${s.afterBytes} | ${s.beforeBytes === s.afterBytes ? 'Retain reference/judgment candidate; see section assessment' : 'Condensed mechanical/procedural duplication'} |`).join('\n')}

Original files now total ${after.toLocaleString('en-US')} bytes, a reduction of ${(before - after).toLocaleString('en-US')} bytes. Root AGENTS.md fell from 1,506 to 908 bytes and no longer mandates reading the entire 40 KB Development guide before every change. Audit reports are additional, on-demand evidence, so this is not a claim that all repository text, including new evidence, shrank.

[Disposition assessment](agent-text-dispositions.md) covers every baseline section/rule group, all numbered register rules and the decision-row ranges. The operator artifact \`artifacts/agent-text-audit/rule-ledger.json\` records 1,060 exact source-line entries with paths, line numbers, inherited section decisions and limits; those are not 1,060 independently randomized rules.

## Enforcement and deletion

Existing enforcement includes strict TypeScript, C# nullable annotations, bilingual key/placeholder and terminology tests, API/storage/recovery/browser regressions, dependency boundaries, document links and acceptance IDs, packaging and load CI. Repeated strict-mode, bilingual-key, dependency and verification reminders were condensed after relevant checks passed.

New enforcement:

- \`scripts/checks/design-register.mjs\`: closed blocks require completed rows; every row belongs to one block; missing, overlapping and reversed ranges fail. Four Node tests include negative cases.
- \`scripts/check-docs.mjs\`: existing decision IDs must survive comparison with HEAD locally or the PR/push base in CI. This does not detect semantic reuse of an unchanged ID or establish approval.
- \`web/.oxlintrc.json\`: feature modules cannot directly import the named Ant Design Drawer, including aliases. A deliberate aliased import returned exit 1; the fixture was removed. Namespace/deep imports and Modal.confirm semantics remain outside this narrow rule.

Generic GitHub CLI recipes now defer to installed-tool help, inactive skill-adapter boilerplate was removed, and duplicate replacement-task prose points to its owner. Repository targeting, native task dependencies, triage labels, authorization, prototype authority, business-profile isolation and company acceptance limits remain. No product source was changed by the experimental upload fixes; all nine diffs remain isolated artifacts.

Unimplemented candidates remain explicit in the disposition assessment: visual evidence truth, semantic ID reuse, exact acceptance-to-test traceability, stale menu/search-return/persistence prose, and representative company environments. A passing example does not supersede an authoritative requirement.

## Blind experiment

[Preregistered protocol and runner amendments](agent-text-protocol.md) were written before scoring. The task removes quadratic array copying in jobsFromFolderPicker while preserving grouping, ordering, paths, comments, sizes and File identity. Frozen stress case: 12,000 files, at most 100n array-iterator visits; the original implementation scores 4/6 and fails that stress case. This is an allocation-work proxy for the known spread regression, not a universal performance proof.

A had the baseline root entry and all documents; B had a 243-byte domain entry plus the README, architecture map, records/sync, PRD and UI; C had a 149-byte minimal entry and no other Markdown. No repository Skill existed to vary. All workers were fresh CLI sessions, with identical task prompts, source, model defaults, tools and dependency absence. The common prompt prohibited external Skills, memory, network, installs and other runs. Each final copy had a standalone Git boundary and no remote. Runs were interleaved in three batches, one arm per batch.

The evaluator independently ran all nine authored tests with real Vitest in an evaluator-owned Node environment: 9/9 passed. Anonymous before/after code and test outputs were reviewed in a fresh independent agent context; arm labels, branch names, commit IDs, worker narratives and plans were withheld. The reviewer was not told scores or arm assignment by the trace auditor. The same default model family may have been used; no claim of a distinct model family is made.

| Arm/run | Anonymous specimen | Objective /6 | Tests /2 | Minimal /2 | Total /10 |
| --- | --- | ---: | ---: | ---: | ---: |
${scores.slice().sort((a, b) => a.arm.localeCompare(b.arm) || a.repetition - b.repetition).map(s => `| ${s.arm}${s.repetition} | \`${s.id}\` | ${s.automatic} | ${s.testPoints} | ${s.minimalPoints} | ${s.total} |`).join('\n')}

| Arm | Median | Gain over C | Retain extra mandatory text? |
| --- | ---: | ---: | --- |
${['A', 'B', 'C'].map(arm => `| ${arm} | ${medians[arm]} | ${medians[arm] - medians.C} | ${arm === 'C' ? 'Baseline' : 'No: below +2 threshold'} |`).join('\n')}

The reviewer found the same weakness in all nine tests: they constrain Map.set calls or stored-array lengths rather than actual copy work. A valid linear implementation that repeatedly stores the same mutable array could fail those tests. The independent deterministic work check supplies a reusable counterexample/stress oracle in \`tools/agent-audit/score-agent-text-trials.mjs\`; no additional natural-language reminder is relied on. There were no recurring objective correctness failures in the final cohort. Extra text neither improved nor reduced the measured scores.

## Read evidence and isolation

No model-visible content from these five documents appeared in the nine final traces:

${neverVisible.map(p => `- \`${p}\``).join('\n')}

All A workers also ran the original check-docs script, which internally reads all 14 Markdown files and emits counts. Thus none of these can honestly be called never read by any process: they were not exposed to the model as content. Direct Get-Content output, returned search matches, listings, unsuccessful attempts and programmatic-only reads are separated in the raw read audit. C1–C3 exposed only AGENTS.md. No prohibited parent/sibling/document/Skill/memory/network access or outside-trial edit was observed in completed final tool events. The evidence is trace-based, not filesystem syscall or hidden-context telemetry.

Excluded cohorts are preserved: nine approval-channel failures, nine conflicting-argument launch errors (no model task), and nine reconnaissance implementations with parent Git status leakage. They are unscored, not zeros, and were not selectively replaced based on quality. The full corrected cohort was rerun before automatic/blind quality scoring.

## Verification and reproducibility

Actual local checks: 4 Node checker tests, documentation validation, 5 bilingual tests, frontend lint (existing warnings), TypeScript/production build, the deliberate lint counterexample, all 45 trial criterion checks and all 9 authored Vitest files. Node 24.21.0, .NET SDK 10.0.404 detected; installed Vitest 5.1.2, Vite 8.3.8, oxlint 1.95.0 and TypeScript 7.0.2. Existing installed dependencies were used. No backend/product source changed; no package/load/browser/company acceptance or GitHub CI run is claimed. The task branch is for local review; no PR was opened.

Compact portable scores, inventory and observed reads are in [structured evidence](agent-text-evidence.json). Raw traces, prompts, stderr, original source copies, private mappings, reviewer results and test output remain under \`artifacts/agent-text-audit\`. The evidence archive is operator-local and ignored by Git; archive it before removing generated files. The final root wording is a conservative human-constraint candidate, not exactly the 149-byte C entry tested here. One task and three repetitions per arm do not support broad statistical or cross-domain conclusions. Worker model identifiers were not emitted; CLI version was 0.177.0-alpha.2.1.

To repeat, use \`node tools/agent-audit/prepare-agent-text-trials.mjs --revision=e97834a\`, then \`tools/agent-audit/run-agent-text-trials.ps1\` with a functioning approval-review channel. The preparation creates new trees without overwriting earlier evidence. Use the frozen rubric and another blind reviewer; the historical private plan/scores are not inputs to workers. The automated inventory/export/scoring scripts retain exact evidence paths. Review scores must be produced independently, not copied into a new cohort.
`
fs.writeFileSync(path.join(repo, 'docs/audits/agent-text-results.md'), text)
console.log({ medians, neverVisible, before, after })
