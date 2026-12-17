---
id: ETH-329
title: Give the headless harness a step budget that fits a full Underfold run
type: chore
status: in-progress
priority: P2
milestone: M5.5
epic: tools-balance
size: S
depends_on: []
created: 2026-12-16
updated: 2026-12-17
---

## Summary
The headless harness stops every run at 25000 steps and reports it as a turn cap. A full Underfold run to the exit already takes about 23500 steps, so a slower but healthy seed reads as a cap. Give the harness a budget that fits the dungeon being run (or judge caps by game turns to the exit), so a "cap" in a report means a stalled run again.

## Why
Found in ETH-323 (2026-12-16): Underfold seed 14 flipped from a base victory to a "cap" at 24967 steps. The party was climbing out steadily, about 10 steps from the exit, with no loop and no stuck events after floor 20; base seed 14 exits at about step 23500, only ~1500 under the budget. ETH-166 balances the Underfold on these reports, so false caps would read as stalls. Design: `docs/DIFFICULTY_PHILOSOPHY.md` §9.

## Acceptance criteria
- [ ] The step budget is set per dungeon (or derived from its depth), or the report separates a real stall from a run that simply ran out of steps while progressing. Old Delve reports are unchanged.
- [ ] Underfold seed 14 on the ETH-323 code reads as a victory (or as "out of steps while progressing", not a cap).
- [ ] The harness docs (`docs/DIFFICULTY_PHILOSOPHY.md` §9 and the harness help text) say what a cap means.
- [ ] T0 identity on the Old Delve (harness-only change).

## Notes
- Options: a per-dungeon budget (e.g. scaled by max depth), a higher global budget, or a progress test at the budget (floor and explored share still moving in the last N steps).
- A higher budget slows the 100- and 200-seed suites; measure the cost.
- Needed before ETH-166.

## Log
- 2026-12-16: Created from the ETH-323 seed 14 diagnosis (Nate: file it for M5.5).
- 2026-12-16: Placed in M5.5 Wave 9 lane C beside ETH-248 and ETH-294; ETH-166 depends on it (Nate). Peer-review priority: Low (harness-only).
- 2026-12-17: Started in Wave 9 (branch `eth-329-step-budget` from `m55-wave-9`), alongside ETH-248 and ETH-294. It merges first, because ETH-248's final measurements need the new budget.
