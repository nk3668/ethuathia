---
id: ETH-166
title: Foes, loot and second dungeon balance pass (M5.* capstone)
type: chore
status: idea
priority: P2
milestone: M5.5
epic: tools-balance
size: L
depends_on: [ETH-041, ETH-042, ETH-052, ETH-045, ETH-054, ETH-153, ETH-228, ETH-229, ETH-097, ETH-215, ETH-216, ETH-230, ETH-232, ETH-137, ETH-138, ETH-139, ETH-140, ETH-210, ETH-248, ETH-249, ETH-250, ETH-251, ETH-252, ETH-253, ETH-254, ETH-294, ETH-295, ETH-313, ETH-314, ETH-315, ETH-319, ETH-321, ETH-322, ETH-323, ETH-324, ETH-326, ETH-328, ETH-329, ETH-330, ETH-331]
created: 2026-11-24
updated: 2026-12-18
---

## Summary
The one balance capstone for M5, M5.1 and M5.5, run at the very end of M5.5. Balance both dungeons in one pass: first rebalance the Old Delve's danger and loot power after uniques, families, elites, affixes, artifacts and food landed, then set the second dungeon's target bands and tune it to them. (ETH-233, the separate M5.5 capstone, was merged into this item.)

## Why
The milestone balance check (`docs/DIFFICULTY_PHILOSOPHY.md` §9.1). New foes and better loot shift difficulty in both directions at once, and the second dungeon scales like the Old Delve for its first 10 floors, so tuning both together avoids tuning the second dungeon against Old Delve numbers that are about to move.

## Acceptance criteria
**The Old Delve:**
- [ ] Win rate and depth for each party size stay inside the bands set by ETH-080
- [ ] Death causes are spread across monster families, with no single outlier
- [ ] T3 acceptance sweep recorded in the Log
- [ ] The checks deferred from ETH-146: raise difficulty (M4 mixed parties win 99-100%), stalemate turn caps, the party-size ordering and 2x ratio, composition and tactics margins, and the habit-slot experiment
- [ ] Carried from ETH-153 (party-scaled return-trip surge): tune `RETURN_SURGE_PARTY_COUNT_STEP` (0.2) and `RETURN_SURGE_PARTY_TEMPLATE_STEP` (0.03) with `--party-sweep` at 200 seeds on both presets, on two seed sets (1-200 and 201-400): 1<2<3<4, party 4 wins at least 2x as often as solo, and party-of-4 return-trip lethality on relic runs moves toward solo's (set the target from data). Also check loot on the way out (surge elites carry gear, ETH-052). Fresh solo stays inside its section 2 bands. Record the baseline in `docs/DIFFICULTY_PHILOSOPHY.md` section 9.2.

**The second dungeon (from ETH-233):**
- [ ] Target bands for the second dungeon written in `docs/DIFFICULTY_PHILOSOPHY.md` §2 and agreed with Nate (win rate by party size, depth reached, return-trip lethality, currency per hour against the Old Delve).
- [ ] T3 sweep on the second dungeon recorded in §9.2, after the Old Delve is settled. Second-dungeon tuning leaves the Old Delve's numbers unchanged.
- [ ] Death causes spread across the deep families, with no single outlier; no stalemate turn caps above the Old Delve's rate.
- [ ] Recheck `DIFFICULTY_BANDS` (`src/meta/prepare/difficulty.ts`, now 12, 16, 20; ETH-295) against the measured results, so the Prepare difficulty labels still match how hard each dungeon plays.
- [ ] Deepmaw share (ETH-315): with the placeholder dangerCap off in the Black Fathoms and the Deepkin wanderers added to strata 6 and 7, check how often the Deepmaw (band 12 to 21) and the Deepkin cause wipes and kills in the Fathoms, and tune weights if the Deepmaw still dominates.

## Log
- 2026-11-24: Created in the backlog reorganization by theme.
- 2026-12-08: M5 planning: also carries the checks ETH-146 deferred (closed measure-only by Nate). Depends on ETH-228, ETH-229 and ETH-097.
- 2026-12-09: ETH-153's T3 acceptance criteria (party sweeps on two seed sets, 2x rule, lethality target, 9.2 update) moved here by Nate; ETH-153 ships the mechanism and first-guess steps.
- 2026-12-09: Nate moved this capstone to the end of M5.* and merged ETH-233 (the second dungeon balance pass) into it: one pass for both dungeons, after M5.1 and M5.5. Milestone M5 -> M5.5, size M -> L. ETH-230 no longer waits for this item.
- 2026-12-10: M5.5 split: depends_on now names the per-stratum items, the floor-type items, ETH-210, ETH-248 and ETH-254 instead of ETH-231 (dropped). Runs in wave 8, after everything else.
- 2026-12-14: Added ETH-294 (dungeon-exclusive uniques) and ETH-295 (difficulty preview) to the dependencies. The Cartographer, Chart Fragments and bonus sections moved to M5.6 and are balanced in ETH-299, not here.
- 2026-12-14: Added ETH-313 and ETH-314 (the ETH-249 split) to the dependencies.
- 2026-12-15: ETH-295 shipped the Prepare difficulty labels; added a criterion to recheck `DIFFICULTY_BANDS` (now 12, 16, 20).
- 2026-12-15: Replanned to M5.5 Wave 10, was Wave 8 (waves now hold two items that build in parallel; Nate).
- 2026-12-15: ETH-315 added a Deepmaw-share criterion (second dungeon section).
- 2026-12-16: Replanned to M5.5 Wave 12 (Nate): the loop and stall fixes ETH-319, 321, 322, 323 and 324 now come first and are added to depends_on.
- 2026-12-16: Nate likes the spore puffs being very weak (3 HP, the Elder Brightcap guard in ETH-138): keep them weak, do not buff them for the "burn down the puffs" lesson.
- 2026-12-16: depends_on gains ETH-326 (casters on Danger 1 to 3 floors, Wave 11).
- 2026-12-16: depends_on gains ETH-329 (harness step budget), ETH-330 (stuck events by rule) and ETH-331 (speed effects); moved to Wave 13 behind ETH-331's own Wave 12 (Nate).
- 2026-12-18: M5.5 Wave 13 baseline at `c68a8e0` found two pursuit loops. Nate requested a separate fix on `eth-166-ai-loops` ([ETH-349](../adventurer-ai/ETH-349-pursuit-floor-budget.md)). Balance changes still await approval.
