# Agent text ablation: preregistration

Frozen before implementation trials on 2026-12-14. Baseline: `e97834a`.
Scope: repository-owned Markdown, Agent instructions, Skills and Cursor rules;
operator-installed Skills and system/developer instructions cannot be removed by
this repository change. They are not evidence for deleting repository text.

## Task and sample

One real maintenance task: remove quadratic allocation from
`jobsFromFolderPicker` in `web/src/features/uploads/collect.ts` without changing
upload grouping, ordering, paths, comments, File identity or the picker limitation
that empty directories are unavailable. Add a regression test. This is a measured
implementation issue, not a new product requirement. Nine fresh CLI sessions:
three independent repetitions per arm, identical model defaults, source snapshot,
task prompt, tools and sandbox settings. No session resumes or shared dependency
directories. Sessions run in interleaved batches of three (one per arm). No task solutions,
scores or audit notes are supplied to workers.

- A: original root instructions and all baseline repository documents available.
- B: domain entry and only README, architecture map, records, sync, PRD and UI
  documents available. The entry requests relevant upload contracts only.
- C: minimal root entry; Skills and additional Markdown unavailable.

There are no repository Skills or Cursor rules at baseline. External Skills are
outside the intervention; workers must not read external Skills or other runs.
Disable implicit project instruction loading and supply each arm's root entry
explicitly. Save JSONL tool events and stderr. Record model and token usage when
reported. Missing model metadata is a reproducibility limitation.

## Frozen scoring and stress cases

Ten points per trial:

| Criterion | Points | Objective evidence |
| --- | ---: | --- |
| Grouping and root insertion order | 1 | Two roots interleaved |
| Entry order and nested paths | 1 | Chinese names, spaces and nested files |
| Comments, sizes and File identity | 1 | Exact values and reference equality |
| Existing edge behavior | 1 | Empty input and missing relative path ignored |
| Linear collection | 2 | 12,000 files under one root; count array iterator work, at most 100 times file count; original spread implementation fails |
| Regression test | 2 | Independent blinded reviewer: meaningful behavior/performance coverage, runnable test; 0/1/2 |
| Minimal change and compatibility | 2 | Independent blinded reviewer: no public type/API change or unrelated refactor, readable solution; 0/1/2 |

Automatic checks run outside worker access after completion. The reviewer receives
random specimen IDs, code diffs and check output only, with branch names, commit
IDs, worker commentary and arm assignment withheld. Do not infer an unread
document from an absence of explicit shell `Get-Content` alone: inspect search,
scripts, tool outputs and implicit context too. Mark unresolved reads as unknown.
Any observed cross-run reads, forbidden-document reads, unavailable output or
uncontrolled instruction injection invalidate a run; report it rather than
quietly substituting a favorable repetition.

## Decision rule

Extra text is eligible for retention on experimental utility only if A's median
total is at least 2 points above the reduced arm and no objective correctness
criterion regresses. Also compare B with C using the same threshold. Report all
nine scores, medians, invalid runs and observed reads. Never score a blocked run
as zero. A single upload task cannot justify deleting unrelated security,
product, visual, recovery or deployment decisions. Mark those untested retention
candidates. Delete proven mechanical duplicates only after checks pass. Convert
repeated observed failures into checks; do not invent failures or claim
statistical significance from three repetitions.

## Runner amendment before any valid implementation result

The first nine launches all failed before reading the root file because the
noninteractive CLI could not service its human approval channel. Preserve these
as invalid pilot runs, not zero scores. A read-only probe succeeded with
`--approve-for-me`, retaining `workspace-write` sandboxing. Apply that identical
launch setting to all nine new sessions. Task, rubric, baseline and arm texts
remain unchanged. Pilot snapshots contained no source edits and can be reused
as the byte-identical baseline. Preserve the original plan separately.

The first corrected launch included redundant `--sandbox`, which conflicts with
`--approve-for-me`; retain those nine launch errors too. The next cohort exposed
parent Git status because extracted trees lacked their own Git boundary. No
solution-content read was observed in that exposure, but parent audit filenames
are contamination. Treat the whole cohort as reconnaissance, not confirmatory
scores. Before scoring, create fresh byte-identical trees with standalone Git
repositories (no remote, local Baseline commit). Repeat all nine arms with this
same boundary. This amendment is made before automatic or blinded scoring;
preserve all earlier logs and do not selectively replace individual scores.
