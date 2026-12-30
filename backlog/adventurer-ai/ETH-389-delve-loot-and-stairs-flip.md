---
id: ETH-389
title: Stop Delve going back and forth between loot and the stairs
type: bug
status: in-progress
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-382]
created: 2026-12-23
updated: 2026-12-30
---

## Summary
A threat in sight switches Delve off, and the baseline's looting rule walks back toward an item. Then the threat is out of sight, Delve is on again, and the adventurer turns back to the stairs.

## Why
It is the same kind of flip ETH-382 fixed for exploring. ETH-382's approved spec keeps looting ahead of heading down, so it was left alone there.

## Acceptance criteria
- [ ] The adventurer picks up the item or leaves it, without turning round again and again.
- [ ] Steady and Plunder play as before (T0).
- [ ] A fixed-seed test on a hand-built map covers it.

## Notes
- To see it: `npm run sim -- --seeds 10 --preset progressed --party 3 --stance delve --bonus-sections none --stuck-by-rule`, seeds 3 and 6.
- For the spec: whether Delve finishes going for an item it has started toward, or drops it once it is ready to head down.


## Log
- 2026-12-23: Found while tracing ETH-382 in Wave 15. Not placed in a wave yet.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-28: Planned for M6.1 wave 6, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-30: Another case, seen in the M6.1 wave 4 check on ab8c8252: Old Delve, seed 9, party of 4, `--preset progressed --stance delve --bonus-sections none`. On floor 8 the party goes back and forth between a Mending draught and the stairs from about turn 1,065, for 32 stuck events in the run.
- 2026-12-30: Started in M6.1 wave 6 with ETH-373 (Codex). Branch and worktree `eth-389`, from `m61-wave-6`. The options are measured first; the spec then goes to Nate.
