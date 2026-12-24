---
id: ETH-408
title: Stop the hunt before the Trial Hall challenge chasing a foe that keeps backing away
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
Before striking the challenge stone, the party clears the foes in sight. When one keeps backing away, the hunt follows it out of the hall and across the floor.

## Why
In the run it was seen in, it cost about 100 turns and two extra fights before the trial. The party recovers by itself.

## Acceptance criteria
- [ ] A foe that keeps its distance does not hold up the challenge or draw the party across the floor.
- [ ] Foes that threaten the party are still dealt with first.
- [ ] A fixed-seed test on a hand-built map covers it.

## Notes
- To see it: `npm run sim -- --seeds 20 --dungeon old_delve --open-sections --stuck-by-rule`, seed 11, floor 6. A lone Vanguard follows a slate hound with 1 HP from turn 1840 to about 1911, and strikes the stone at 1953.
- The code is `holdStrike` in `src/sim/floors/sectionChallenge.ts`, which calls `huntForSection`. One idea: in `holdStrike` only, don't hunt a foe that is fleeing and not adjacent.
- Two other callers use `huntForSection` (`ambushHold.ts` and `sectionLock.ts`): check whether they can do the same.

## Log
- 2026-12-24: Found in ETH-296 (Wave 18), filed at Nate's request. Not placed in a wave.
