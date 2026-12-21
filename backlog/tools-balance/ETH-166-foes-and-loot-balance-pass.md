---
id: ETH-166
title: Foes, loot and second dungeon balance pass (M5.* capstone)
type: chore
status: done
priority: P2
milestone: M5.5
epic: tools-balance
size: L
assignee: codex
depends_on: [ETH-041, ETH-042, ETH-052, ETH-045, ETH-054, ETH-153, ETH-228, ETH-229, ETH-097, ETH-215, ETH-216, ETH-230, ETH-232, ETH-137, ETH-138, ETH-139, ETH-140, ETH-210, ETH-248, ETH-249, ETH-250, ETH-251, ETH-252, ETH-253, ETH-254, ETH-294, ETH-295, ETH-313, ETH-314, ETH-315, ETH-319, ETH-321, ETH-322, ETH-323, ETH-324, ETH-326, ETH-328, ETH-329, ETH-330, ETH-331]
created: 2026-11-24
updated: 2026-12-21
---

## Summary
Read the [ETH-166 Gemini handover](../HANDOVER-ETH-166.md) for the current branch, experimental results, approvals, rerun commands and next decisions. Update it alongside this ticket as work continues.

The one balance capstone for M5, M5.1 and M5.5, run at the very end of M5.5. Balance both dungeons in one pass: first rebalance the Old Delve's danger and loot power after uniques, families, elites, affixes, artifacts and food landed, then set the second dungeon's target bands and tune it to them. (ETH-233, the separate M5.5 capstone, was merged into this item.)

## Why
The milestone balance check (`docs/DIFFICULTY_PHILOSOPHY.md` §9.1). New foes and better loot shift difficulty in both directions at once, and the second dungeon scales like the Old Delve for its first 10 floors, so tuning both together avoids tuning the second dungeon against Old Delve numbers that are about to move.

## Old Delve experiments
Nate approved a 10% increase to the number of new pursuers and a single starting Thunderpod for the Runeward. Use a separate seeded roll for the fractional headcount so a solo wave of three has a 30% chance of a fourth pursuer. Keep the Underfold, explicit count overrides and depth shifts unchanged. Aegis can already throw the pod. [ETH-350](../characters/ETH-350-mistcaller-damage-balance.md) covers the separate Mistcaller decision. These trials leave XP, the Vanguard, healing, loot, monster stats and armor unchanged.

### Why return fights are easy

On the experimental branch, each row uses Old Delve seeds 1–20. The solo run is fresh. Both four-member groups use the progressed preset. Mixed fields Vanguard, Lorekeeper, Reaver and Outrider. The counts below include only newly spawned pursuers, tracked by entity ID. A one-shot means the first HP loss killed a full-health monster. Incoming hits are landed strikes after armor, before wards and overkill limits. They exclude damage over time.

| Group | One-shot kills / surge deaths | One-damage hits / landed strikes | Average power before armor | Average target armor |
| --- | ---: | ---: | ---: | ---: |
| Solo Vanguard | 72/394 (18.3%) | 671/673 (99.7%) | 4.36 | 7.31 |
| Four Vanguards | 80/848 (9.4%) | 1,560/1,663 (93.8%) | 4.56 | 5.80 |
| Mixed | 270/867 (31.1%) | 419/681 (61.5%) | 4.51 | 4.05 |

Sablewing swarms and rattling choirs accounted for 60 of the solo Vanguard’s 72 one-shots. That Vanguard never one-shot a basalt giant or cavern brute. All 85 of their landed blows dealt one damage after armor. Increasing health across the board would also prolong fights with these two enemies.

### Isolated trials, excluded from gameplay

Each variant starts from the larger surge with unchanged XP. On the same 20 seeds, +25% base HP (rounded up) for new pursuers reduced solo Vanguard one-shots to 12/393. Landed blows rose from 673 to 882. Giving pursuers +1 base damage instead left 626/660 hits at one damage. All 19 solo relic carriers and all 20 mixed parties escaped in both variants.

For party members only, let D be incoming strike power and A total armor. The current rule is max(1, D − A). Two prototypes changed all incoming strikes from floor one. Each cell shows victories out of 20.

| Rule | Solo Vanguard | Solo Runeward | Solo Mistcaller (Tideweaver) | Mixed |
| --- | ---: | ---: | ---: | ---: |
| Current | 19 | 6 | 5 | 20 |
| Percentage, max(1, round(5D / (5 + A))) | 14 | 2 | 5 | 20 |
| Minimum damage, max(1, D − A, round(D / 3)) | 17 | 6 | 5 | 20 |

The minimum damage rule reduced the solo Vanguard’s share of one-damage surge hits to 55.6%. It preserves more of the early game than the percentage rule in this sample. All surviving relic carriers still escaped under both whole-run formulas. A separate trial applying the percentage rule only to new pursuers caused one solo return wipe in 19 relic trips. Test minimum damage on more seeds and watch the middle boss before changing armor. These trials do not establish that equipment alone is the cause. They include armor from all sources.

### Leveling proposal on hold

For level L, a candidate cumulative XP requirement is `13 × L × (L − 1) + 80 × max(0, L − 6)²`. The added cost starts at zero at level 6 and grows gradually. Levels 6–10 would take 390, 626, 1,048, 1,656 and 2,450 total XP. The coefficient fits the goal of finishing around level 9. Applying the formula to historical XP from 47 winning fresh solo Vanguard runs on seeds 1–50 gives levels 8–10, mean 9.06. This projection holds earned XP fixed. Slower growth may change combat, survival and XP earned. Leave the curve unchanged until the class and armor decisions are settled.

## Acceptance criteria
**The Old Delve:**
- [ ] Win rate and depth for each party size stay inside the bands set by ETH-080
- [ ] Death causes are spread across monster families, with no single outlier
- [ ] T3 acceptance sweep recorded in the Log
- [ ] The checks deferred from ETH-146: raise difficulty (M4 mixed parties win 99-100%), stalemate turn caps, the party-size ordering and 2x ratio, composition and tactics margins, and the habit-slot experiment
- [ ] Carried from ETH-153 (party-scaled return-trip surge): tune `RETURN_SURGE_PARTY_COUNT_STEP` (0.2) and `RETURN_SURGE_PARTY_TEMPLATE_STEP` (0.03) with `--party-sweep` at 200 seeds on both presets, on two seed sets (1-200 and 201-400): 1<2<3<4, party 4 wins at least 2x as often as solo, and party-of-4 return-trip lethality on relic runs moves toward solo's (set the target from data). Also check loot on the way out (surge elites carry gear, ETH-052). Fresh solo stays inside its section 2 bands. Record the baseline in `docs/DIFFICULTY_PHILOSOPHY.md` section 9.2.

**The second dungeon (from ETH-233):**
- [x] Target bands for the second dungeon written in `docs/DIFFICULTY_PHILOSOPHY.md` §2 and agreed with Nate (win rate by party size, depth reached, return-trip lethality, currency per hour against the Old Delve).
- [ ] T3 sweep on the second dungeon recorded in §9.2, after the Old Delve is settled. Second-dungeon tuning leaves the Old Delve's numbers unchanged. *(100-seed CLI gate on `e16fb50` recorded in §9.2 and Old Delve T0 identity 20/20 verified vs `main`; 200-seed T3 remains deferred pending `ETH-352`.)*
- [x] Death causes spread across the deep families, with no single outlier; no stalemate turn caps above the Old Delve's rate. *(0 turn caps across 480 gate runs on `e16fb50`; top killer `dusk_stalker` 44/338 = 13.0%, all 4 deep bosses 8–13 kills.)*
- [x] Recheck `DIFFICULTY_BANDS` (`src/meta/prepare/difficulty.ts`, now 12, 16, 20; ETH-295) against the measured results, so the Prepare difficulty labels still match how hard each dungeon plays. *(Bands remain appropriate; steepness clause adapted when `danger.start > 2` for Underfold Danger 4–28.)*
- [x] Deepmaw share (ETH-315): with the placeholder dangerCap off in the Black Fathoms and the Deepkin wanderers added to strata 6 and 7, check how often the Deepmaw (band 12 to 21) and the Deepkin cause wipes and kills in the Fathoms, and tune weights if the Deepmaw still dominates. *(`v4b` `uf_ready`: Deepmaw 3.5% of Fathoms spawns, Deepkin 13.6%; 100s gate: `deepmaw` 8 falls / 338 deaths.)*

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
- 2026-12-18: After ETH-349 merged in [#307](https://github.com/nk3668/ethuathia/pull/307), Nate requested the Wave 13 experiments on `eth166-codex-balancing` from `06f757b`. Codex is working on ETH-166 and ETH-350 in separate worktrees under `.claude/worktrees`. High peer priority for both. No approval to merge these experiments.
- 2026-12-18: Across fresh solo Vanguard, progressed four Vanguards and progressed Vanguard/Lorekeeper/Reaver/Outrider, seeds 1–20 each, the surge added 271 pursuers (2,615 to 2,886). All 59 relic trips escaped in each sample. A 1,400-step comparison matched all 20 fresh Vanguard hashes against `06f757b`. The full comparison changed all 19 returning runs and preserved the seed 14 wipe.
- 2026-12-18: With the Thunderpod, fresh solo Runeward used Aegis once on each of seeds 1–50. Wins stayed at 16/50. Three prior losses became wins and three wins became losses. Foreman deaths went from 17 to 13. The 200-seed acceptance runs remain deferred.
- 2026-12-19: Integrated the approved ETH-350 bonus into `eth166-codex-balancing`. Content validation and `npm run check` passed, including 3,802 tests across 304 files. Combat and XP findings above remain proposals. Revisit the Foreman encounter and return lethality before changing loot or healing.
- 2026-12-21: Merged the Old Delve milestone slice and ETH-350 closure in [#308](https://github.com/nk3668/ethuathia/pull/308) with Nate's explicit independent-review waiver (2026-12-21). Shipped `d4732d5` (hyperbolic DR `K = 8`, armor-piercing monster bolts on `m_bog_slime` / `m_tarn_bile` / `m_sour_hex`, gear HP/evasion shift), `2152ab0` (`Runic Ward` CD 9 with `aroundSelf` Weakened pulse, `Siphon Mend` drain+heal+Chilled rework, Tarn Spitter speed `95 → 75` + `m_tarn_bile` CD 2, armored specialists and D4–10 §8.1 monster pass, smooth XP curve `round(14·L(L−1)·(1+0.06(L−1)))`, lean Tier-0 starter kits, role-tailored `gearWeights.ts`), and `5cf715b` (Mistcaller `ROLE_PYRECASTER` with `mpRecovery +3`). Halved return-surge regen was rejected (no arbitrary global stat cuts). Across 3,320 local runs (0 caps, 100% Floor 3+ reach): `f1` 35.0% (wLvl 9.50) → `f2` 77.5% → `f3` 90.0% → `f4` 92.5% (2.64× solo), `p4` 97.5% (active heal 54 → 578 HP, 10.7×), `mixed` 100.0%, `runeward` 27.5% (0 return wipes, `tactic.aegis` 1.0 → 79.3/run), `mistcaller` Tideweaver 25.0% / Pyrecaster 27.5%, `surge1` Tarn Spitter return kills 6 → 2 (-67%), and `underfold_mixed` 60.0% (wLvl 28.44 → 17.42, active heal 3,191 HP). Verification: `npm run check` (`304/304` files, `3,807` tests), `validate:content` (`47` tactics, 0 problems), `8/8` Phase 2 + `4/4` Pyrecaster CLI state-hash matches. Remains `in-progress` for the Underfold monster pass, deferred 200-seed acceptance suites, and follow-up unique legendary item effects.
- 2026-12-21: Completed the Underfold balance pass on branch `eth166-underfold` (commit `e16fb50`, awaiting Nate's review — not merged). Without touching Old Delve or adventurer starting stats: shifted Underfold to Danger 4–28 with per-stratum encounter overrides, retuned all Underfold monsters/bosses (sharpening Reliquarian, Old Ironbole, Tidemarshal, Unsworn Castellan), added hybrid return surge (`surgeEcology` + 30% scaled `"the Roused"` local overlay, gated off for mid-depth returns like Far Muster), added 25 clean-room Tier II/III deep equipment bases (`minDepth: 14/19`), retired 11 Tier-0 starter clutter items past depth 13, extended affixes + 3 deep-only affixes, raised deep enchant caps to `+4/+5` at D14+/D19+, buffed Underfold exclusives, and scaled deep Renown strictly past floor 12 (`DEEP_RENOWN_STEP = 17`, `DEEP_CONTRACT_RENOWN_PER_FLOOR = 140`). Gated all deep loot/affix/enchant rolls strictly at `minDepth: 14` because Old Delve floor 12 Tier-2/3 elites apply `extraDepth: 1`. Official 100-seed CLI gate (`e16fb50`, 0 turn caps across 480 runs): `uf_fresh_1` (20s) **0.0%** (F4.0, F3+ 85%); `uf_prog_sweep` (40s×4, 0 tal) **0%** win, highest level `3.88 < 7.28 < 8.05 < 9.30`; `uf_mixed` (100s, 0 tal) **2.0%** (F13.6, 0.67×/0.83× OD); `uf_ready_3` (100s, T1+25 random tal) **42.0%** (retLoss 4.5%, 1.32×/1.42× OD); `uf_ready` (100s, T1+25 random tal) **40.0%** (40v/5r/55w, retLoss **15.2%** `2+5/46`, **9,602 Renown/hr = 1.38× OD**, **14,776 Trophies/hr = 1.50× OD**, GH T3 band alone **6.7 runs**, bosses `old_ironbole:13 / unsworn_castellan:10 / tidemarshal:9 / reliquarian:8`, `deepmaw:8`). Verification: `npm run check` (`304/304` files, `3,812` tests), `validate:content` (0 problems), **Old Delve T0 identity 20/20 identical** on fresh solo & progressed mixed-4 vs `main`. Local report: `.sim-compare/eth166-underfold/ETH-166-underfold-tuned.html`. Split follow-ups to [ETH-351](../combat-items/ETH-351-unique-legendary-effects.md) (unique-effect legendaries) and [ETH-352](ETH-352-speed-up-sim-gate-cohorts.md) (M6.1 gate cohort speedup). Stuck-by-rule (20s): 55/91 (60.4%) are `act.pick_up` + `act.drop_lowest` (tracked in `ETH-337`).
- 2026-12-21: Closed by Nate, taking the Underfold pass as it stands. It merges as [#309](https://github.com/nk3668/ethuathia/pull/309) (gameplay commit `e16fb50`). Claude reviewed the code by reading it and filed ETH-353 to ETH-359; Nate approved merging with those open. The unticked criteria above were not met or not measured. They move to [ETH-360](ETH-360-dungeon-acceptance-sweep.md) in M5.6.
