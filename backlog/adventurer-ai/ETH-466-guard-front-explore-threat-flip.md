---
id: ETH-466
title: Stop a Tank going back and forth between Guard the front and exploring
type: bug
status: in-progress
priority: P2
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: [ETH-443]
created: 2026-12-28
updated: 2026-12-30
---

## Summary
A Tank can alternate between two tiles, guarding the front on one and exploring from the other, until stuck detection stops it.

## Why
The nearest threat in sight differs between the two tiles, so `cond.ally_ahead` turns true on one and false on the other. Seen in the Underfold with four Tanks: seed 9, actor 36, turns 4400 to 4409, between (64,18) and (65,18). It predates ETH-443: the older code does the same from the same saved state.

To reproduce: `npm run sim -- --seeds 1 --from 9 --party 4 --role tank --dungeon underfold`.

## Acceptance criteria
- [ ] A Tank whose nearest threat changes from one tile to the next doesn't alternate between `act.guard_front` and `act.explore`.
- [ ] A fixed-seed, hand-built map test covers it and fails without the fix.
- [ ] Stuck events, deaths and depth are reported before and after in both dungeons.

## Notes
Same code as ETH-445 and ETH-457 (`tacticRoles.ts`).

## Log
- 2026-12-28: Filed from ETH-443 (M6.1 wave 1).
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, wave 1, Claude's lane, in one PR with ETH-467 and ETH-468 (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Claude claimed it on `eth-466` in `.claude/worktrees/eth-466`, M6.2 wave 1 (`m62-wave-1`), one PR for ETH-466, ETH-467 and ETH-468.
- 2026-12-30: The seed in *Why* no longer shows it (that party now wipes on turn 1077). Current cases, on cdba23ca with `--party 4 --role tank --dungeon old_delve`: seed 3 turn 1471 actor 38, (48,16) and (48,15); seed 6 turn 2496 actor 43, (42,15) and (41,15); seed 7 turn 2878 actor 32, (41,15) and (41,14). The same flip with `act.pick_up` is ETH-476.
- 2026-12-30: Nate chose that a Tank on its way to the front walks on to where it last saw the foe, which reverses part of ETH-457. Refusing steps that lose sight of the foe raised four-Tank deaths in the Old Delve from 23 to 33 over 20 seeds (measured at 0803acdc, before the ETH-467 wait was in the code).
- 2026-12-31: Nate chose that a caster coming into view doesn't end the walk to the last-seen spot, so for those turns it comes before Rush the caster.
