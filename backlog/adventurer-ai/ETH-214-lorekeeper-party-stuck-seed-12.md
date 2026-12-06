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
- 2026-12-05: Investigation on main at 77fbb66 (after ETH-213 and the Warden default). Three-Lorekeeper party, 20 seeds: 18 reach the bottom (17 victories, 1 wipe), 2 turn caps (seeds 8 and 13), stuck events on seed 14 (126) and seed 20 (1). **Seed 12 no longer fires stuck detection at all** (the ETH-205 and later changes removed it), so the original symptom is gone. Causes found from the AI trace:
  - **Seed 14, 126 stuck events:** 1 is `act.descend` (turn 1961, floor d8): a Lorekeeper over its carry limit drops a Trail biscuit (`act.drop_lowest`) and picks one up again (`act.pick_up`), so the descent makes no progress for 10 turns. 2 are `act.hang_back` and `act.hold_range` waiting 50 turns (turn ~2000, floor d9). The other 123 are `act.rest` events from `cond.boxed_in` ("wounded with no healing and threats on every way forward"), turns 2070 to 3048, floor d9: the rest is re-announced every 3 to 5 turns as an event with `turns: 0`, so it is event spam from the rest rule, not 123 separate stalls. The run still ends in victory.
  - **Seed 20, 1 stuck event:** `act.pick_up` of a Mending draught on floor d4, turn 1094: same carry-limit loop as above (pick up, drop, pick up).
  - **Seed 13, turn cap (floor 10, 35% explored), no stuck events:** a party fight against a basalt giant at a corridor mouth that never ends (turns ~2500 to 6000, 330 shots per 500 turns). Brannoc shoots it point-blank with a Sling (-2 accuracy) while Mira and Oren queue behind him. The giant stays at about 17 HP, so Back line Lorekeepers on slings cannot out-damage it plus whatever heals it. On top of that, Mira and Oren **swap places every turn**: the one behind wants the relic (`act.recover_contract_item`), the one in front is shooting (an idle rule, so willing to swap), and the swap puts the shooter at the back where it cannot shoot.
  - **Seed 8, turn cap (floor 10, 99% explored), no stuck events:** the same shape against a tarn spitter: from turn ~2500 two Lorekeepers alternate `act.rush_caster` swap and wait ("squeezing past Mira" / "waiting for Brannoc to get out of the way") while the third shoots.
  - A second oscillation sits under the first (seen when the swap was suppressed): a Back line hero at the visibility edge steps east toward the relic (`act.recover_contract_item`), sees the foe, `act.hold_range` backs it off, it loses sight, and steps east again.
  Tried and not kept: making the follower hold instead of swapping when the tile behind the swap target is held by a non-swappable blocker. As a `wait` it made more stuck events (7 seeds, seed 20 211 events, 3 turn caps); as a `null` (fall through) the party started retreating from the bottom floor (17 of 20 retreats). Neither is an improvement, so no code change is in this branch. Open design calls: whether the swap in `followMap` should refuse a swap that goes nowhere (and what the follower does instead), whether shooting should keep a Back line hero off errands while a fight is on, and whether `act.rest` / the carry-limit loop should count as stuck at all. The item stays in-progress until these are decided.
