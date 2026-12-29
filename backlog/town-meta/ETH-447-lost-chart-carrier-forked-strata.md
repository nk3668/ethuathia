---
id: ETH-447
title: Name entered alternate Underfold strata in lostChartCarrier
type: bug
status: pending-review
priority: P2
milestone: M6.1
epic: town-meta
size: S
depends_on: [ETH-415, ETH-416]
assignee: antigravity
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Update `lostChartCarrier` to inspect all strata carrying a Lost Chart instead of stopping at the first (usual) stratum, so players who visit alternate Underfold branches see accurate carrier hints.

## Why
`src/meta/lostChartHint.ts:17-21` calls `STRATA.all().find((s) => s.lostChart === chartId)`. Both `chart.bell_ledger` (`stratum.ash_kilns` and `stratum.rime_larders`) and `chart.last_page` (`stratum.petrified_grove` and `stratum.pale_orchard`) are now shared across forked branches. Reproduced: entering `Rime Larders` or `Pale Orchard` alone still shows `"carried by something deeper in the Underfold"`, and entering both branches omits the alternate stratum.

## Acceptance criteria
- [ ] Update `lostChartCarrier` in `src/meta/lostChartHint.ts` to filter all strata matching `chartId` and `entered(s)` rather than calling `.find(...)`.
- [ ] Name only entered strata (never leaking an unentered fork sibling): entering `Rime Larders` alone names `the Rime Larders`, entering `Pale Orchard` alone names `the Pale Orchard`, and entering both siblings names both.
- [ ] Add unit tests covering `chart.bell_ledger` and `chart.last_page` with neither, usual only, alternate only, and both branches entered.

## Notes
Used by `src/meta/upgrades.ts:230` and `src/ui/codex/renderers/upgrade.tsx:46`.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #400, #407, #411).
- 2026-12-28: Planned for M6.1 swarm A, Gemini's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Built on branch `eth-447-lost-chart-carrier` in worktree `.claude/worktrees/eth-447` (base `m61-swarm-a` @ `e4479f58`); pending PR link and peer review (High: hidden state).
