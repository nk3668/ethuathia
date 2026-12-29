---
id: ETH-447
title: Name entered alternate Underfold strata in lostChartCarrier
type: bug
status: done
priority: P2
milestone: M6.1
epic: town-meta
size: S
depends_on: [ETH-415, ETH-416]
assignee: antigravity
created: 2026-12-26
updated: 2026-12-29
---

## Summary
Update `lostChartCarrier` to inspect all strata carrying a Lost Chart instead of stopping at the first (usual) stratum, so players who visit alternate Underfold branches see accurate carrier hints.

## Why
`src/meta/lostChartHint.ts:17-21` calls `STRATA.all().find((s) => s.lostChart === chartId)`. Both `chart.bell_ledger` (`stratum.ash_kilns` and `stratum.rime_larders`) and `chart.last_page` (`stratum.petrified_grove` and `stratum.pale_orchard`) are now shared across forked branches. Reproduced: entering `Rime Larders` or `Pale Orchard` alone still shows `"carried by something deeper in the Underfold"`, and entering both branches omits the alternate stratum.

## Acceptance criteria
- [x] Update `lostChartCarrier` in `src/meta/lostChartHint.ts` to filter all strata matching `chartId` and `entered(s)` rather than calling `.find(...)`.
- [x] Name only entered strata (never leaking an unentered fork sibling): entering `Rime Larders` alone names `the Rime Larders`, entering `Pale Orchard` alone names `the Pale Orchard`, and entering both siblings names both.
- [x] Add unit tests covering `chart.bell_ledger` and `chart.last_page` with neither, usual only, alternate only, and both branches entered.

## Notes
Used by `src/meta/upgrades.ts:230` and `src/ui/codex/renderers/upgrade.tsx:46`.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #400, #407, #411).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Built on branch `eth-447-lost-chart-carrier` in worktree `.claude/worktrees/eth-447` (base `m61-swarm-a` @ `e4479f58`, PR [#455](https://github.com/nk3668/ethuathia/pull/455)).
- 2026-12-29: **PR #455** (High: hidden state; independent peer review waived by Nate, 2026-12-29). Builder verification on `a70e4e4427fc9f64a265831884c41ed87927b533`: `npm run check` typecheck + lint PASS, vitest 478/482 + `--maxWorkers=1` reruns (`forks` 10/10, `workerHost` 8/8, `sectionsBoth` 6/6, `soak` 6/6) = 482/482 files (6543/6543 tests); sim/T0 skipped (`src/sim/` untouched). Fresh `reviewer` diff review at `a70e4e44`: **clean, no blockers**. Merged to `m61-swarm-a`.
