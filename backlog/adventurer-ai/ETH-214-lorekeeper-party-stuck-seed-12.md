---
id: ETH-214
title: Find why a three-Lorekeeper party still trips stuck detection on seed 12
type: bug
status: in-progress
priority: P2
milestone: M4
epic: adventurer-ai
size: S
depends_on: [ETH-205]
created: 2026-12-04
updated: 2026-12-05
---

## Summary
With ETH-205 merged, a party of three Lorekeepers no longer hits the turn cap. On seed 12, stuck detection still fires 15 times (first on turn 2102): find out why and fix it, or show it is the stuck detector working as meant.

## Why
Found in the review of PR #164 (ETH-205). Its `act.hang_back` fix took the three-Lorekeeper party (`npm run sim -- --seeds 20 --classes lorekeeper,lorekeeper,lorekeeper`) from 7 turn-cap runs and 201 stuck events to 0 turn-cap runs and 16 stuck events: 15 on seed 12 and 1 on seed 20. Main at the time had 29 stuck events over the same seeds. Stuck detection is the baseline's safety net (`CLAUDE.md` §5.3), and repeated firing usually means a real AI fault: a goal the party can't reach, or two rules handing the turn back and forth. An all-caster party is a shape that M4's capstone (ETH-146) sweeps, so a fault here would skew its numbers.

## Acceptance criteria
- [ ] Reproduce with `npm run sim -- --from 12 --seeds 1 --classes lorekeeper,lorekeeper,lorekeeper` and read the AI trace around the first stuck event (turn 2102).
- [ ] Name the cause in the Log: which rule or goal stalls, for whom, and why.
- [ ] If it's a fault, fix it with a fixed-seed sim test on a hand-built map, and show seed 12's stuck events drop. If it's the detector working as meant (a real dead end), say so and close the item.
- [ ] T0: the default party's outcomes match main. Report the three-Lorekeeper 20-seed stuck and turn-cap counts before and after.

## Notes
- Check whether ETH-213 (holding range yields to a ready ability) is the same fault before digging further.
- AI fault, not balance.

## Log
- 2026-12-04: Created from the review of PR #164 (ETH-205), on Nate's go-ahead.
- 2026-12-05: Started (in-progress).
