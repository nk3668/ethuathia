---
id: ETH-466
title: Stop a Tank going back and forth between Guard the front and exploring
type: bug
status: done
priority: P2
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: [ETH-443]
created: 2026-12-28
updated: 2027-01-01
---

## Summary
A Tank can alternate between two tiles, guarding the front on one and exploring from the other, until stuck detection stops it.

## Why
The nearest threat in sight differs between the two tiles, so `cond.ally_ahead` turns true on one and false on the other. Seen in the Underfold with four Tanks: seed 9, actor 36, turns 4400 to 4409, between (64,18) and (65,18). It predates ETH-443: the older code does the same from the same saved state.

To reproduce: `npm run sim -- --seeds 1 --from 9 --party 4 --role tank --dungeon underfold`.

## Acceptance criteria
- [x] A Tank whose nearest threat changes from one tile to the next doesn't alternate between `act.guard_front` and `act.explore`.
- [x] A fixed-seed, hand-built map test covers it and fails without the fix.
- [x] Stuck events, deaths and depth are reported before and after in both dungeons.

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
- 2026-12-31: Built (170d22ba, 8c850ba6, 8d71283b, b506ae44, 62365e87). The walk to the last-seen spot ends on arrival, once the spot is in view, when a foe that is no caster comes into view, or when any foe is next to the Tank. It never steps into a zone that hurts.
- 2026-12-31: Before and after, 20 seeds, cdba23ca to 62365e87. Four Tanks, Old Delve: deaths 23 to 23, wipes 3 to 3, stuck events 8 to 5, mean depth 10.70 to 10.65. Four Tanks, Underfold: 80 to 80, 20 to 20, 2 to 3, 8.15 to 8.80. Mixed party (vanguard, lorekeeper, reaver, outrider), Old Delve: 11 to 12, 0 to 0, 0 to 0, 10.70 to 10.70. Mixed party, Underfold: 77 to 77, 18 to 18, 0 to 4, 11.35 to 11.50. Without a Tank, solo and in a party of four: no differences.
- 2026-12-31: Nate kept the caster fix (62365e87) knowing it takes four-Tank Old Delve deaths from 20 back to 23 and wipes from 2 to 3. All of that is seed 8: one changed step on floor 7 (turn 1567) altered the order of exploring, and the run wiped on floor 11. Worth another look in the balance pass; reverting 62365e87 undoes it.
- 2026-12-31: In those runs the only flip of this kind left is the one with `act.pick_up` (ETH-476). Side finds are filed as ETH-477 and ETH-478.
- 2026-12-31: The building agent ran typecheck, lint and all 6,824 tests on 62365e87: all pass. Claude checked scope and logs, with no findings. No browser check.
- 2026-12-31: Done, [PR #509](https://github.com/nk3668/ethuathia/pull/509) into `m62-wave-1`. Peer-review priority High; the review comes with the wave PR.
- 2027-01-01: Codex's [wave review](https://github.com/nk3668/ethuathia/pull/511#issuecomment-8284194583) approved this at 07d2f9fa with no blockers.
