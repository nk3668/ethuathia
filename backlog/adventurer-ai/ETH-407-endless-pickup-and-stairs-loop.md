---
id: ETH-407
title: Stop a lone survivor stepping between an item and the stairs forever
type: bug
status: idea
priority: P1
milestone: M5.6
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
In one Underfold run, the last living adventurer steps back and forth between two tiles for the rest of the run: `act.pick_up` steps one way and `act.descend` the other. The floor net fires but does not break the loop. Find the cause and fix it.

## Why
The app has no step cap, so an unattended run never ends; only Retreat gets the survivor out. A run like this also skews the capstone's numbers. The baseline should never loop (`CLAUDE.md` §5.3).

## Acceptance criteria
- [ ] The cause is traced and written down here, including why the floor net does not break the loop.
- [ ] The seed below ends without hitting the step cap.
- [ ] A fixed-seed test on a hand-built map covers it.
- [ ] T0 in both dungeons: runs that never hit the loop end the same, or each difference is explained.

## Notes
- To see it: `npm run sim -- --from 2 --seeds 1 --dungeon underfold --preset progressed --party 4 --bonus-sections all --stuck-by-rule`. It hits the 25,000-step cap on floor 6 with 2,148 stuck events, the first on turn 3452. The survivor alternates between (71,12) and (71,13), after a pair of Soft boots; the other three lie dead beside those tiles.
- Same state hash on `main` before Wave 18. With the live section chance, or no sections, this seed plays a different run and does not loop.
- A retreat ordered at turn 5000 got the survivor out by turn 5319.
- ETH-327 is a guard against the same symptom. Decide at spec time whether this item absorbs it. ETH-389 is a similar flip under Delve.
- Not known yet: why the pickup stops applying on one of the two tiles.

## Log
- 2026-12-24: Found in ETH-296 (Wave 18). Nate wants it fixed before Wave 19.
