---
id: ETH-388
title: Stop a Delve party waiting at the stairs for a member who rests far away
type: bug
status: in-progress
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-382]
created: 2026-12-23
updated: 2026-12-29
---

## Summary
On Delve, when one member rests far from the stairs after giving up on a foe, the others wait at the stairs for them. The wait is dropped as stuck after 50 turns, they back off, come back and wait again.

## Why
It is most of what is left of Delve's stuck events after ETH-382. One loop on floor 11 lasted from turn 1,943 to turn 2,485.

## Acceptance criteria
- [ ] A Delve party with a member resting far off goes to them, or waits without being counted as stuck.
- [ ] It can't lock up if the resting member never recovers or dies.
- [ ] Steady and Plunder play as before (T0).
- [ ] A fixed-seed test on a hand-built map covers it.

## Notes
- To see it: `npm run sim -- --seeds 10 --preset progressed --party 3 --stance delve --bonus-sections none --stuck-by-rule`, seeds 5 and 8.
- Cause: Delve's own `act.gather` row sits above the baseline's "wait for a resting ally" row, so they never go to the resting member, and waiting at the stairs counts as stuck.


## Log
- 2026-12-23: Found while tracing ETH-382 in Wave 15. Not placed in a wave yet.
- 2026-12-24: Moved to M6.1, which holds the M5.6 follow-ups, when Nate closed M5.6.
- 2026-12-28: Planned for M6.1 wave 4, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-29: Started in M6.1 wave 4 with ETH-335 and ETH-436 (Codex). Branch and worktree `eth-388`, from `m61-wave-4`. The options are measured first; the spec then goes to Nate.
