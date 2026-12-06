---
id: ETH-214
title: Find why a three-Lorekeeper party still trips stuck detection on seed 12
type: bug
status: done
priority: P2
milestone: M4
epic: adventurer-ai
size: S
depends_on: [ETH-205]
created: 2026-12-04
updated: 2026-12-06
---

## Summary
With ETH-205 merged, a party of three Lorekeepers no longer hits the turn cap. On seed 12, stuck detection still fires 15 times (first on turn 2102): find out why and fix it, or show it is the stuck detector working as meant.

## Why
Found in the review of PR #164 (ETH-205). Its `act.hang_back` fix took the three-Lorekeeper party (`npm run sim -- --seeds 20 --classes lorekeeper,lorekeeper,lorekeeper`) from 7 turn-cap runs and 201 stuck events to 0 turn-cap runs and 16 stuck events: 15 on seed 12 and 1 on seed 20. Main at the time had 29 stuck events over the same seeds. Stuck detection is the baseline's safety net (`CLAUDE.md` §5.3), and repeated firing usually means a real AI fault: a goal the party can't reach, or two rules handing the turn back and forth. An all-caster party is a shape that M4's capstone (ETH-146) sweeps, so a fault here would skew its numbers.

## Acceptance criteria
- [x] Reproduce with `npm run sim -- --from 12 --seeds 1 --classes lorekeeper,lorekeeper,lorekeeper` and read the AI trace around the first stuck event (turn 2102). (Seed 12 no longer fires; the live storms were on seeds 8, 13, 14 and 20, read instead.)
- [x] Name the cause in the Log: which rule or goal stalls, for whom, and why.
- [x] If it's a fault, fix it with a fixed-seed sim test on a hand-built map, and show seed 12's stuck events drop. If it's the detector working as meant (a real dead end), say so and close the item. (Three decisions of 2026-12-06: a hero blocked by a fighting ally holds or joins; a rest with HP rising is not stuck; the drop/pick-up rule. See the Log.)
- [x] T0: the default party's outcomes match main. Report the three-Lorekeeper 20-seed stuck and turn-cap counts before and after.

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
  Tried and not kept: making the follower hold instead of swapping when the tile behind the swap target is held by a non-swappable blocker. As a `wait` it made more stuck events (7 seeds, seed 20 211 events, 3 turn caps); as a `null` (fall through) the party started retreating from the bottom floor (17 of 20 retreats). Neither is an improvement, so no code change is in this branch. Open design calls: whether the swap in `followMap` should refuse a swap that goes nowhere (and what the follower does instead), whether shooting should keep a Back line hero off errands while a fight is on, and whether `act.rest` / the carry-limit loop should count as stuck at all.
- 2026-12-06: Nate decided all three (see the PR). Built:
  1. **Blocked hero: join or hold.** `willingToSwap` never trades places with an adventurer whose last decision was to attack, shoot, cast or tend (`isFighting`, `src/sim/ai/navigate.ts`). Such an ally in the way makes the follower hold: a `wait` from the same rule, with the fight named in the trace ("holding behind Brannoc, who is fighting the basalt giant", or "...held up behind Oren, who is fighting..." down a queue, `fightAhead`). Shooting or casting at the foe when it can is already the baseline's job and comes first (`act.shoot`, `act.cast_ability` run ahead of every errand). Holding behind a fight is not counted by stuck detection (`checkProgress`). It is an action, not a fall-through, so it can't set off the bottom-floor retreat the `null` variant did. The hold-range back-off / step-forward flip-flop on seed 13 does not show up any more in the fixed runs (no sustained pattern: at most 18 transitions from `act.hold_range` to an errand per whole run).
  2. **Rest and stuck detection.** A boxed-in rest (`cond.boxed_in`) sends its `stuck` line only when a stretch of `STUCK_TURNS` turns of resting has not raised HP (`AiMemory.boxedCheck`, `src/sim/ai/engine.ts`); a fight in the middle starts the count again. A rest at full HP never latches. The flee/return cycle line (ETH-189) is unchanged: it reports a loop, not a rest.
  3. **Drop/pick-up.** No fault found in the rule: `wantsItem` already refuses an item that `act.drop_lowest` would drop first (checked on every pick-up over 20 seeds of three Lorekeepers and of a mixed party). The churn that looked like a loop is by design: a hero over the carry limit drops its lowest item, reads or equips something, then has room and picks the dropped item up again (the sling on seed 13), and an unidentified cursed item picked up is revealed, found worthless and dropped (ETH-142). Neither is a mismatch between the two rules, so there is no code change and no test for it. With the swap fix none of this reaches the stuck detector any more.
  PR review (2026-12-06): a regression showed on `--classes reaver,vanguard,outrider` seed 20 (a wipe, 4 deaths to basalt giants and poison against 1 on main). Cause, from the trace: on main the Reaver at turn 89 "squeezed past" the shooting Outrider (a shooter's `act.shoot` is an idle rule, so it was willing to swap) and took the front; with the blanket refusal the Vanguard held behind the Outrider, who then shot a basalt giant point-blank (-2 accuracy) at a corridor mouth until it died. Refined: a fighter still refuses a swap, except that a melee hero (no ranged weapon in the main hand) may trade places with a shooting or casting ally (`wieldsRanged` in `navigate.ts`), who fires on from behind. Two ranged heroes still never trade places (the seed 13 case). `STATE_VERSION` is 48 for `AiMemory.boxedCheck`. After: Reaver, Vanguard, Outrider 20 victories, 0 deaths (main 20 victories, 1 death); three Lorekeepers 19 victories, 0 turn caps, 0 stuck events.
  Seed 13 (turns ~2500 to the cap): three Back line Lorekeepers on slings could not out-damage a basalt giant. That is balance and goes to ETH-146.
  Results (20 seeds, main 77fbb66 against this change): three Lorekeepers, 17 victories, 1 wipe, 2 turn caps, 2 seeds with stuck events (127 events) before; 19 victories, 1 wipe, 0 turn caps, 0 stuck events after. Vanguard, Outrider, Lorekeeper, 20 victories, 0 turn caps, 0 stuck events both before and after. Default party of one: every row matches main (turns, depth, explored, result); the state hashes of seeds 7 and 20 differ only in the new `boxedCheck` memory field.
