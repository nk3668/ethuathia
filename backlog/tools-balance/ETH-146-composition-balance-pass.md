---
id: ETH-146
title: Composition and tactics balance pass (M4 capstone, with ETH-165 Stage 2)
type: chore
status: idea
priority: P2
milestone: M4
epic: tools-balance
size: M
depends_on: [ETH-080, ETH-165, ETH-182, ETH-035, ETH-037, ETH-038, ETH-088, ETH-173, ETH-179, ETH-198, ETH-199, ETH-200, ETH-201, ETH-202, ETH-203, ETH-204, ETH-205, ETH-206, ETH-207, ETH-208, ETH-209, ETH-211, ETH-212, ETH-213, ETH-214, ETH-217, ETH-218]
created: 2026-11-23
updated: 2026-12-05
---

## Summary
M4's balance check. Once the classes have their abilities, class fit and talent builds, check that party composition and tactics spread outcomes as `docs/DIFFICULTY_PHILOSOPHY.md` §2 describes. It also carries M3's deferred tactics balance pass (ETH-165 Stage 2, folded in by Nate on 2026-12-04): tactics can only be judged fairly once every class has abilities for the roles to use.

## Why
ETH-080 originally asked for a spread between naive mono-melee stacks (~35–40%) and composed parties with matching tactics (~55–65%). That couldn't be measured with one class and no tactics. ETH-165 Stage 2 (tactics margins, habit slots, the Controller) was tabled at the end of M3 because the Healer, Back line and Controller options had little to work with until M4 adds class abilities.

## Harness
ETH-165 Stage 1 (PR #155) built what this item needs: `--classes`, `--loadout`, `--tactics none|defaults`, the per-axis flags, `--habit` lists with `--habit-slots`, `--tactics-sweep` (with `--party-sweep` for the grid), and per-option hit counts, flee, control, isolated-death and lone-survivor metrics. M4 adds talent builds: ETH-088 adds a harness flag to field a build per member.

## Checks
**Composition (from ETH-080):**
- Progressed 4-party sweeps (200 seeds): mono-melee on class defaults ~35–40% victory; a frontline + ranged/support party with a matching loadout ~55–65%.
- The party-size ordering from ETH-145 still holds.
- Principle 8: each class makes at least one mixed party stronger than the same-size Vanguard party, and no single composition is best in every dungeon (Principle 13).
- The class spread narrows. M2 baseline at party size 3: Outrider 57%, Reaver 54.5%, Vanguard 39.5%, Lorekeeper 36.5%.

**Tactics (from ETH-165 Stage 2):**
- The full §9.1 sweep at T3 (both presets × party 1–4, 200 seeds) against the last recorded baseline. Explain every target that moved, and record the M4 row in §9.2.
- The tactics matrix (`--tactics-sweep --party-sweep`): T1 to explore, then T3 for acceptance.
- Class default builds play sensibly.
- Good tactic choices beat class defaults by a visible margin with a set limit, and no single loadout or stance is best at every party size.
- The habit-slot experiment (1, 2 and 3 slots). Nate picks the cap and costs.
- Every role is worth taking in at least one party shape, the Controller and Healer included.
- Retunes in content and shared constants, in the doc's lever order (AI faults first).

## Open questions for Nate (carried from ETH-165)
- The margin target. Starting proposal: +8 to +15 points of win rate for the best loadout over class defaults.
- The fixed party for the matrix. Proposal: Vanguard, Lorekeeper, Reaver and Outrider, with `--recruits` as a cross-check.
- Whether the two M2 misses (return-trip lethality 2.6%, progressed ×4 at 47.5%) wait for ETH-153 and M5. Proposal: re-measure and report them, don't fix them here.

## Known suspects from M3
Re-check each once M4's abilities are in; several should be fixed by them.
- The Healer can't heal allies without an ally-reaching source (M4 class heals).
- Back line has no ranged attack (ranged weapons, ETH-208, and M4 ranged abilities).
- The Lorekeeper's supplies are the only `control` and `debuff` source, so the Controller and *Softens targets* need a Lorekeeper (M4 abilities).
- A solo Tank's role never fires.
- Scout, *Avoids combat* and *Bodyguard* are weak.
- A lone survivor can sit at a floor guard they can't beat until the turn cap (seeds 14, 4 and 95). There is no auto-retreat (retreat is the player's call).
- ETH-154 costs about 1 win in 20 at party 3.
- *Spread out* has more stuck runs at party 4.

## Carried from M4 items
- **Finesse (ETH-182):** about 1.75 times a point of Brawn before ranged weapons. Re-measure after ETH-208; if it still leads, trim accuracy and evasion from 0.3 to 0.25 a point.
- **Armor (ETH-182):** one point is worth +11 to +18 wins in 100. Grit gives 0.125 a point above 14 (1 at Grit 18). The solo Stonekin Vanguard went from 16% to 36% in a 50-seed smoke run, above the 15–25% band; run the T2 check for the races and classes, then retune `budgetMul` (1.4), the rate, or cap armor from Grit. Also measure Fortified, Exposed and the shields (ETH-199, ETH-205).
- **Guild Hall pacing (ETH-207):** the Guild Hall tiers finish around runs 73 to 77 for a fresh player, at the edge of the `docs/DIFFICULTY_PHILOSOPHY.md` §9.3 target of 45 to 75. Field Instructors adds 1,140 Renown to Tier I, and Training Grounds (ETH-088) 1,500 more, so Tier I moves from about 26 to 34 fresh runs and both tiers to about 81. Re-check the town pacing here and decide whether to retune or accept.
- **Lorekeeper and the Smithy Enchant perk (ETH-208):** with a sling, the perk gives Honed (+1 damage) where the staff's Channeled gave +2 MP. Accepted by Nate for now; look again once MP has costs.

## Acceptance criteria
- [x] The harness can build mixed-class parties and attach tactics per adventurer (ETH-165 Stage 1, #155).
- [ ] The harness can field a talent build per member (built in ETH-088). There are no class default builds (Nate, 2026-12-05): composition runs use ETH-217's seeded random builds at a set Mastery, and report the spread across builds as well as the mean.
- [ ] Composition targets above met, or each miss explained and accepted by Nate.
- [ ] Target tactics margins written down in `docs/DIFFICULTY_PHILOSOPHY.md` and met: the best loadout beats class defaults by the agreed margin, and no loadout is best at every party size.
- [ ] The habit-slot experiment (1, 2 and 3 slots) is reported to Nate, with the cap and costs he picks.
- [ ] Every role, the Controller and Healer included, is worth taking in at least one party shape.
- [ ] T3 acceptance sweep recorded in the Log and the M4 baseline in §9.2.
- [ ] Before/after tables in the PR, with `npm run check` passing.

## Log
- 2026-11-23: Created. Composition-spread criterion moved here from ETH-080.
- 2026-11-24: Moved from M3 to M4 in the backlog reorganization by theme.
- 2026-12-04: ETH-165 Stage 2 folded in (Nate). Rewritten for tactics (the rules editor was replaced in M3), with Stage 2's checks, open questions and known suspects. The harness from ETH-165 Stage 1 ticks the first box. Depends on the M4 class items.
- 2026-12-04: Carried in the follow-ups from ETH-182 (Finesse, armor and the Stonekin Vanguard) and ETH-208 (the Lorekeeper's Smithy Enchant perk).
- 2026-12-04: Depends on every M4 item, including the new class, statuses and talent-tree content.
- 2026-12-04: Also depends on ETH-205, ETH-206 and ETH-207 (split out of ETH-037 or added in the M4 plan). The per-member talent-build harness flag moved to ETH-088.
- 2026-12-04: Depends on ETH-213 and ETH-214 (AI faults found in the ETH-205 review): Back line and all-caster parties must play right before their outcomes are judged.
- 2026-12-05: Depends on ETH-217 (random recruit builds replace class default builds, Stage 2 decision).
- 2026-12-05: Also depends on ETH-212 (review fixes to the ability resolver and gear swaps) and ETH-218 (talent mechanics), from the rest-of-M4 plan.
