---
id: ETH-252
title: "Stratum 6: The Black Fathoms (vast flooded halls, Danger 16 to 21)"
type: content
status: done
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-313, ETH-314, ETH-251, ETH-254]
created: 2026-12-10
updated: 2026-12-16
---

## Summary
Stratum 6 of The Underfold, **The Black Fathoms**: `floor.flooded_vast` (108x54), floors 16 to 21; new families Fathomkin and Tidewrights, all swimmers. Monsters: Anvil crab (`Q`), Needlefin school (`ξ`), Harpooner (`Ψ`), Trench-gulper (`Ω`), Dread-psalmist (`Φ`, Drowning dread fear). Mini-boss: The Tidemarshal (`Ψ`, hits very hard; guard 2 harpooners, 2 psalmists, 1 anvil crab). Deep encounter profile: budget 2.0.

## Why
Part of the second dungeon (ETH-230); see [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html).

## Acceptance criteria
- [x] The stratum def replaces the placeholder in `dungeon.underfold` with the floor type, ecology, edge spawns (thornsower above, oathshield below) and encounter profile from the page. (The Oathshield edge below waits for ETH-253, which builds the Oathshield; noted on ETH-253.)
- [x] Five new monsters with hint, description and Codex text (the page's glyphs, Greek ones from ETH-254) and Drowning dread as an ability that applies the existing `status.feared` (added in M4 by ETH-199; check that adventurers react to it the way the page expects); the mini-boss with tier 3 loot and the boss mark.
- [x] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [x] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Design note (ETH-314 review): act.tether_wander sends a swimmer pulled outside its room back to Floor-only goals, so swimmers leave the water after a chase. Keep in mind when tuning this stratum's water encounters.
- Trench-gulper stays distinct from the Deepmaw (Nate, 2026-12-15, ETH-314 Q1 B): the gulper is the fast skirmisher at 17+; the Deepmaw (ETH-314, Danger 12 / 17 / 21, already in this stratum's ecology) is the slow brute. ETH-314 left the stratum's `dangerCap` alone (Deepmaw min 12 so it spawns under it); removing the cap is this item's or ETH-315's.
- Page label "231f". Needs the Grove (ETH-251) for its edge spawns. The Floodborn (ETH-314) join its ecology; the Deepmaw is the deep one.
- ETH-313 (Nate, Q4 B, 2026-12-14) already points this stratum at `floor.flooded_vast` (108x54, 35% water). It is unbalanced until this item and ETH-314 land: monsters cannot spawn on water yet (`newMonster` rejects any non-Floor tile, `monsters.ts`).

- Mini-boss placement on flooded floors (ETH-313 review): `combat/miniBoss.ts` searches only dry tiles within `POST_RADIUS` (6) of the down stairs and silently stops when it runs out of tiles, so on a flooded floor a big guard may be cut short. Check the boss guard placement here (or raise `dryPerRoom` for the boss room, or widen the search).

- ETH-315 review (2026-12-15): xi and Xi (Needlefin school, Deepkin Unraveller) and Omega and omega (Trench-gulper, Deepkin Wickhound) will share the Fathoms and differ only by case, so give them a non-colour cue or pick other glyphs at spec time. The Deepkin Vault-shell (beta, HP 62, armor 6, speed 75) nearly duplicates the planned Anvil crab, so differentiate them (stats, behaviour or drop one).
- Deepkin (ETH-315, Nate 2026-12-15): ETH-315 added six shared Deepkin wanderers (family.deepkin) to this stratum's ecology at weight 1 and removed its dangerCap. When you replace the ecology, keep deepkin as a 0.3 edge family (or your own monsters must cover every Danger 16 to 21 with at least 4 drawable); test/content/deepkin.test.ts enforces the coverage. The Deepmaw no longer has the pool to itself.
## Spec
Drafted 2026-12-16 (phase 1, before any build). Items marked Q# wait on the Questions below.

### Findings from reading the code
- **Adventurers ignore `status.feared` today.** `rulesOf()` in `src/sim/ai/engine.ts` prepends `MONSTER_STATUS_RULES` (`cond.feared` -> `act.flee_fear`, ETH-199) only when `actor.adventurer === undefined`. The status text says "creatures only". So Drowning dread would apply the status and nothing would happen, while the page's boss lesson (the Tidemarshal loses the party's fleeing members as targets) needs the party to scatter. See Q1.
- Flooded floors keep a dry network, so the mini-boss hook's dry-only search (`stepsFrom` walks `Terrain.Floor` only, `POST_RADIUS` 6, anchor = stairs down) should usually find room for the boss and 5 guards, but nothing proves it on a 108x54 floor with 35% water. See Q4.
- `allowTags` accepts monster keys and family keys; an unbuilt key is simply left out (the Salt stratum's comment does this for kiln_stoker). `oathshield` does not exist until ETH-253 (Wave 6), so it is NOT added here; ETH-253 adds it to this stratum's edge list.
- `test/content/bestiary.test.ts` caps regular (non handPlaced) monsters at 50, which is exactly the count now. Five new regulars need a bump (to 55). ETH-137 edits the same line; whichever merges second rebases.

### Stratum def (`src/content/underfoldStrata.ts`, STRATUM_BLACK_FATHOMS only)
- `ecology.allowTags`: `['fathomkin', 'tidewrights', 'floodborn', 'thornsower', 'deepkin']`; `tagWeights`: fathomkin 1.5, tidewrights 1.5, floodborn 1.0 (only the Deepmaw can draw at Danger 12-21; lamprey and reedwhip top out at 8 and 9), thornsower 0.3 (edge from above), deepkin 0.3 (ETH-315 coverage rule: at least 4 drawable at every Danger 16-21, tested).
- Drops the placeholder families (bogkin, restless_dead, tunnel_beasts). `floorType` stays `FLOOR_FLOODED_VAST.id`; `encounters` stays `deepEncounters(2.0, 0.55, 0.17, 0.07)`. No `dangerCap` remains (ETH-315 removed it).
- `miniBoss`: `monster.tidemarshal`, guards harpooner x2, dread_psalmist x2, anvil_crab x1 (fixed counts, like the Reliquarian).
- Header comments in the file updated. The page lists the anvil crab as a Grove edge spawn from below; the Grove def's comment says it joins when this item builds it, so add `anvil_crab: 0.3` to the Grove's allowTags and tagWeights (a one-line change to the Grove def, flagged here because it touches another stratum; drop it if you prefer).
- Two new families in `src/content/families.ts`, next to the Rootkin and Sapfeeders: `family.fathomkin` (plural Fathomkin, glyph Q) and `family.tidewrights` (plural Tidewrights, glyph Psi). Original description and hint text.

### Monsters (`src/content/fathomsMonsters.ts`, new, exported from `src/content/index.ts`)
All five carry the `swimmer` tag, so they ignore the water cost and start in water when the room has any (ETH-314 placement). Stats follow section 8.1 (+8-10 HP, +1-2 damage per +3 Danger over the 9-11 row of 25-36 / 4-6 / 3) and the 8.2 role offsets; the page's sketches are kept except where noted. Threat is a first guess (ETH-166 tunes).

| Monster | Glyph | Family / role | Danger min / peak / max | HP / dmg / acc / ev / arm / spd | Notes |
|---|---|---|---|---|---|
| Anvil crab | Q | fathomkin, brute | 16 / 17 / 23 | 56 / 7 / 3 / 0 / 5 / 70 | see Q3. weight 3, threat 17 |
| Needlefin school | Q2 (page: xi) | fathomkin, swarm, sharesTile | 16 / 18 / 24 | 22 / 5 / 2 / 3 / 0 / 120 | passive bleed on hit like the Pollen-mites. weight 4, threat 12 |
| Harpooner | Psi | tidewrights, brute | 17 / 18 / 24 | 40 / 10 / 4 / 1 / 2 / 100 | no tricks, hits hard. weight 3, threat 18 |
| Trench-gulper | Q2 (page: Omega) | fathomkin, skirmisher | 17 / 19 / 25 | 40 / 8 / 3 / 2 / 0 / 125 | stock skirmisher rules, no ability; 125 is inside the 130 test cap. weight 3, threat 14 |
| Dread-psalmist | Phi | tidewrights, caster | 18 / 19 / 25 | 34 / 3 / 2 / 1 / 1 / 90, mp 6 | `ability.m_drowning_dread` via `hexAbility`: `status.feared`, 3 turns, range 5, mp 2, cooldown 6, tags control + ranged, aimed with statusWouldLand (opt-in `skipBlocked` on HexSpec) so a Resolved hero is never a wasted cast. weight 3, threat 14 |

Each has `hint` and `description` (what it does, what it lacks, how it is beaten), original wording (water, bone, brine; nothing from Roguathia), and the default Codex tiers (1 / 3 / 10). Only the psalmist has an ability, matching the variety rule. `status.feared` ends into 6 turns of `status.resolved`, so no chain-fear; 3 turns is enough to lose a rank on a 108-wide floor without being a lock.

### The Tidemarshal (`src/content/uniqueMonsters.ts`, appended)
`monster.tidemarshal`, family tidewrights, glyph Psi with the boss mark, tags swimmer + small_folk, brute, stats 100 / 13 / 4 / 1 / 3 / 90, danger 19 / 20 / 21, weight 1, threat 34, `handPlaced`, `unique`, `boss`, `codexTiers: UNIQUE_KILL_TIERS`, no ability. "Huge harpooner that hits very hard": 2.5x a Harpooner's HP, 1.3x its damage, in line with Old Ironbole (110 / 8) one tier up. Tier 3 loot comes from `MINI_BOSS_LOOT_TIER` through the hook, nothing to add.

### Glyph look-alikes, Anvil crab, boss placement
See Q2, Q3, Q4. A glyph test like the Deepkin one (unique, not in any reserved list, present in both bundled weights of the Greek font via `coveredCodePoints`).

### Tests
- `test/content/fathoms.test.ts` (new): the five monsters in the two new families, all swimmers; roles; only the psalmist has an ability and it applies `status.feared`; Danger bands (min >= 16, peaks set); stat ordering vs the Deepkin and Grove; glyph uniqueness and font coverage; the Tidemarshal is handPlaced, unique, boss; the stratum's miniBoss guards (2 harpooner, 2 psalmist, 1 crab); no bogkin, restless_dead or tunnel_beasts in the ecology; at least 4 drawable at every Danger 16-21; Deepkin and thornsower stay at 0.3.
- `test/sim/fathoms.test.ts` (new, fixed seed, hand-built map, `withoutClassAbilities()` and `monsters: false` as in `floodborn.test.ts`): (a) a psalmist in range casts Drowning dread at range 5 and not again until the cooldown; (b) per Q1 A, a feared adventurer flees the psalmist, resumes when it ends and is not re-feared during Resolved; (c) swimmers start in water on a generated Fathoms floor; (d) the last floor places the Tidemarshal and all 5 guards on 40 seeds, with non-swimmers never in water.
- Section 11.6 guards: the Codex probes and `tools/content-reachability.ts` (ETH-143) cover new monsters by kind, so no new probe unless a status is added (none is); the unique-once guard covers the Tidemarshal. If Q1 A, extend `test/sim/statusEffects.test.ts` for the adventurer fear rule and its trace line.
- `test/content/bestiary.test.ts`: cap 50 -> 55.

### Files touched (planned)
`src/content/fathomsMonsters.ts` (new), `uniqueMonsters.ts`, `families.ts`, `index.ts`, `underfoldStrata.ts` (Fathoms def, plus the Grove's crab edge), `src/sim/ai/engine.ts` and `src/sim/combat/statusAi.ts` (only if Q1 A; one line in `rulesOf`), `src/sim/combat/miniBoss.ts` (only if Q4 B), the two new test files, `bestiary.test.ts` (one number), `docs/design/m55-deep.html` (glyphs if Q2 A, crab text if Q3 A, Tidemarshal numbers), `backlog/INDEX.md`, this file. No save-state change expected, so no STATE_VERSION bump (currently 58); I will ask first if one turns up.

### Verification plan
1. `npm run check` green.
2. T0: `npm run sim -- --seeds 20` on the Old Delve vs m55-wave-5: 0 hash diffs. New families appear only in the Fathoms ecology. With Q1 A, the adventurer fear rule only matters when an adventurer is feared, and Old Delve monsters apply no fear to them, so I expect 0 diffs.
3. Underfold smoke, 20 seeds, with the spawn report: all five monsters spawn, the Tidemarshal appears on any run that reaches the last floor, and no new stuck or turn-cap runs beyond the known ETH-320 ones (ETH-315 smoke seeds 3 and 10).
4. Balance past T0 and the smoke waits for ETH-166.

## Answers (Nate accepted every recommendation, 2026-12-16)
- Q1 A: adventurers now react to Feared (one rule in `rulesOf()`: cond.feared -> act.flee_fear, ahead of their own rules; possessed ones are skipped; the AI log line reads "fleeing in fear (status #1)"). Status and Codex text updated.
- Q2 A: iota for the Needlefin school and rho for the Trench-gulper (page, VISUAL-DESIGN section 4.6, GREEK_PROBE, deepkin and rankMarks tests updated).
- Q3 A: Anvil crab 56 / 7 / armor 5 / speed 70 with a passive claw-clamp (on hit: hobbled, 2 turns).
- Q4: ETH-137 owns the `miniBoss.ts` change (step count crosses deep water, placement stays dry, nearest-dry fallback); this item only measures placement (test/sim/fathoms.test.ts, 40 seeds: boss plus 5 guards placed on every one, no walker in water). Rebase and re-measure after ETH-137 merges.
- Grove: `anvil_crab: 0.3` edge added.

## Questions (asked in phase 1)
1. **Fear on adventurers.** Today only monsters react to `status.feared`. How do we make Drowning dread real?
   - A. Add the reaction for adventurers here: one more entry in `rulesOf()` for adventurers (cond.feared -> act.flee_fear, ahead of their own rules, reusing the monster implementation; the trace reads "fleeing in fear"). Bounded by `status.resolved` and resist; it never retreats the run, only that adventurer, for 3 turns. Possessed adventurers are unaffected.
   - B. Split it into its own item and ship the psalmist with an inert ability meanwhile.
   - C. Use an existing status the party already reacts to (hobbled, exposed) instead of fear.
   Recommendation: A. About 30 lines, the page's Tidemarshal lesson depends on it, and the monster side already exists. I will check it does not collide with ETH-320's flee changes (a different rule, the same flee-map helper).
2. **Look-alike glyphs (xi vs Xi, Omega vs omega).**
   - A. Pick other Greek letters for the two new monsters and edit the page: Needlefin school gets iota (thin sliver), Trench-gulper gets rho (head and trailing tail). Both have no case-pair in use; I confirm they are in the bundled font in both weights before building.
   - B. Keep xi and Omega and add a non-colour cue (an underline like the elite mark), an engine change.
   - C. Change the Deepkin letters (reopens merged ETH-315).
   Recommendation: A. Cheapest, no engine change, and a distinct shape beats any cue. The reserved lists in the page and `deepkin.test.ts` update in the same change.
3. **Anvil crab vs Vault-shell** (beta: HP 62, dmg 6, armor 6, speed 70, Danger 16 to 25; the page's crab is 56 / 7 / 6 / 70).
   - A. Crab: HP 56, dmg 7, armor 5, speed 70, plus a passive claw-clamp (on hit: `status.hobbled`, 2 turns, a crab pins the wader). The Vault-shell stays the pure armor wall.
   - B. Keep the page's numbers and rely on the swimmer tag and glyph.
   - C. Drop the crab and give Fathomkin another brute.
   Recommendation: A. The two then behave differently with no new status; the crab gets one passive effect and still no ability.
4. **Boss guard placement on the flooded floor.**
   - A. Keep the dry-only search, add the 40-seed test, change the hook only if a seed comes up short.
   - B. Let swimmer guards stand on deep water within the radius (`canStandOn`): more thematic, a small change in `miniBoss.ts`, no effect on the Old Delve or Cisterns (no swimmer guards there).
   - C. Raise `POST_RADIUS` on flooded floors only.
   Recommendation: A first, then B only if the test finds a shortfall. The dry route and the 8-tile dry patches argue the dry search is enough, and a measured result beats a guess.

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-14: Sizing with Nate: the planned split was to move the feared status out, but `status.feared` already exists (ETH-199), so nothing is left to split. Confirmed size M and ready. If the spec finds adventurers don't respond to feared properly, split that fix out then.
- 2026-12-15: ETH-313 wired `floor.flooded_vast` into this stratum now (Nate, Q4 B); unbalanced until this item and ETH-314 land.
- 2026-12-15: Replanned to M5.5 Wave 5 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Started in M5.5 Wave 5 (lane A, branch eth-252-black-fathoms off m55-wave-5).
- 2026-12-16: Phase 1 spec committed (1ae89aa); Nate accepted all answers; phase 2 build started.
- 2026-12-16: Built (c6aa5bc). Review fixes: Drowning dread skips Resolved targets, FEARED_STATUS_RULE exported, Needlefin school sharesTile, hobbled text source-neutral, BOMs stripped, integrated fear test. Diagnosis: seed 17 cap is the ETH-320 kiter loop (elite hexspitting Cinder-gnats, a Deepkin); seed 3 cap is the old Grove floor 13 loop (6733 to 21412). Neither is Fathoms content or the fear rule.
- 2026-12-16: Done. Verified by the orchestrator at 6170324, after merging m55-wave-5 (ETH-137 and ETH-320):
  - npm run check: green; workerHost and soak timed out under load and pass alone.
  - T0 on the Old Delve (20 seeds): identical, with no spawn change.
  - Underfold smoke (20 seeds) against m55-wave-5: turn caps 1 -> 1 (seed 8, the ETH-319 pickup loop), victories 14 -> 14, wipes 5 -> 5, stuck events +2.9%.
  - Every new monster spawns: gulper 657, needlefin 568, psalmist 246, crab 209, harpooner 170, Tidemarshal 14.
  - The Tidemarshal and all 5 guards were placed dry and inside the post box on 40 seeds.
  These figures replace the earlier smoke figures, which came from an output file another builder overwrote. The Oathshield edge is noted on ETH-253.
