---
id: ETH-109
title: Ethan, an extremely rare and very weak boss
type: content
status: done
priority: P3
milestone: M5
epic: bestiary
size: S
depends_on: [ETH-041, ETH-045, ETH-117, ETH-118]
created: 2026-11-18
updated: 2026-12-09
---

## Summary
Ethan is an extremely rare boss with a big name and tiny HP. He always drops the holy longsword "Ethan's Apology", whose flavor text says he never really wanted to fight.

## Why
Nate's idea in Nate's interview answers (2026-11-18).

## Acceptance criteria
- [x] Unique definition with a very low spawn chance
- [x] Artifact "Ethan's Apology": a radiant holy longsword, top tier
- [x] Codex hint and log line

## Notes
Just weak: no special fleeing or surrender behavior.
Possible follow-up (not filed): a bonus against undead on Ethan's Apology, to make "holy" mechanical. It needs a new bundle condition.

## Log
- 2026-11-18: Created from Nate's interview answers (2026-11-18).
- 2026-11-19: Added ETH-117 (monster templates), ETH-118 (item properties) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M5 in the backlog reorganization by theme.
- 2026-12-09: Started (Wave 5, branch eth-109-ethan, after ETH-041 merged). Spec and questions written; waiting for the go-ahead.
- 2026-12-09: Built. Answers recorded; check, T0 (chance forced to ~0, identical hashes) and smoke (chance 1: one Ethan per run) done.
- 2026-12-09: Merged into m5-wave-5 (PR #218). Done.

## Spec

### Design
- **What already exists.** `ArtifactDef.weight: 0` means "never placed in a cache: dropped by one boss only", and `rollArtifact` / `runArtifact` skip weight 0, so a weight-0 artifact can never show up through a cache or another monster's roll. A monster can carry gear through `MonsterOverlay.carries` (an `ItemInstance[]`), which `death.ts` drops on death through `secretGear` (unidentified, like all loot). `makeArtifact(def)` builds the instance. ETH-041 gave us `MonsterDef.unique` (needs `handPlaced`), proper-name text, the `combat.uniques` once-per-run invariant and the reachability check ("a unique that no stratum places").
- **Ethan.** `monster.ethan` in `src/content/uniqueMonsters.ts`: family `family.delvers` (a lost delver; the schema requires a family); name "Ethan" (Nate: just Ethan) (grammars.ts already uses that example), glyph `E`, role brute, stats HP 2, damage 0, accuracy 0, evasion 0, armor 0, speed 90 (it walks at the party and fights, nothing else: no flee, no surrender), threat 2, `unique`, `handPlaced`, `codexTiers: UNIQUE_KILL_TIERS` (1/2/3).
- **Rare-spawn data on the def.** `MonsterDef.rare?: { chance, depth: { min, max? }, drop?: string }`: a unique that turns up on its own, with a per-run chance, the floors it may stand on, and an artifact it always drops. Validated: needs `unique`; `chance` in (0, 1]; `drop` names an artifact whose `weight` is 0 (so it cannot also be a cache or drop item). The mini-bosses leave `rare` unset.
- **The second hook.** `bestiary.rare_unique` is a `FloorPlanHook` in the combat domain (appended after `RISK_PLAN_HOOK`, so Omen overlays never touch him). `rareUniqueRun(seed, def)` is a pure function: one roll per run from `Rng.seeded(seed, 'bestiary/rare/<id>')` for the chance, then one floor depth in range, so the answer is the same in any floor build order (same trick as `artifactFloor`). On that floor the hook adds him on a free floor tile away from the arrival stairs (3+ steps), carrying `makeArtifact(drop)` in his overlay `carries`. Skipped when `monsters: false` and on hand-built floors.
- **The artifact.** `artifact.ethans_apology` in `artifacts.ts`: `weight: 0`, a new base item `item.longsword` (gear, a weapon, no `loot` entry so it never lies on the floor), top tier among the artifacts (bigger numbers than the Delve cache pieces): enchant +3, `damage +3`, `accuracy +2`, and a trigger on hit that mends the wielder a little (`trigger.hit` heal 1), which is the "radiant holy" part; no new damage type. Description (flavor): the sword was never meant to be taken from him and he says he never really wanted to fight. Hint for its Codex entry: a sword said to be given up, not won.
- **Text.** Codex hint on `monster.ethan` (a rumor, shown before the first sighting): "A very polite voice somewhere in the Delve, apologizing." Log lines: new optional `MonsterDef.sighting?` and `deathNote?` strings used by the existing sighting and `died` text in place of the default mini-boss wording, so Ethan reads "Brannoc spots Ethan, who looks as though he would rather not." and "Ethan dies, still apologizing, dropping Longsword." The default sighting line ("a named foe that keeps its post") becomes the fallback only for uniques with a `stratum` post; the existing mini-boss tests keep passing.
- **Not touched.** Sleeping (ETH-097 skips every `unique` def), the boss flag (ETH-238: Ethan is `unique` and not a boss), and ETH-052's elite loot (weight 0 keeps the sword out of it).

### Files to touch
- `src/content/monsters.ts` (`rare`, `sighting`, `deathNote`, schema + check), `src/content/uniqueMonsters.ts` (Ethan), `src/content/artifacts.ts` (Ethan's Apology), the item file for `item.longsword` (a small weapon in the existing gear style, e.g. `src/content/kitItems.ts` or `starterItems.ts`), `src/content/grammars.ts` only if a name is needed.
- `src/sim/combat/rareUnique.ts` (new: `rareUniqueRun`, the hook), `src/sim/combat/index.ts` (register it), `src/ui/shell/logText/combat.ts` (sighting and death text), `tools/content-reachability.ts` (a unique with `rare` counts as placed), the Codex monster renderer ("Found on" for a rare unique: "Very rarely, on any floor").
- Docs: ARCHITECTURE §11.6 row (extend the unique-once guard note), `docs/design/m5-foes.html` only if a decision changes.

### Tests (fixed seeds)
- `test/sim/ethan.test.ts`: schema (`rare` needs `unique`; drop must be a weight-0 artifact); `rareUniqueRun` is pure and order independent and hits at about the chance over a few thousand seeds (a scan, cheap since it is one roll); on a seed that hits, building every floor gives exactly one Ethan on the chosen floor, carrying the artifact; misses give none; `monsters: false` gives none; the `combat.uniques` invariant holds; he never appears in a pool, respawn or surge (already covered by `handPlaced`, one assertion added).
- Fight on a hand-built map: he walks at the hero, deals 0 damage, dies in one blow, never flees; the drop is the artifact, unidentified (name hidden until identified), is the base longsword, and shows as Ethan's Apology once identified with the bundle in effect; the sighting and death lines read as specced.
- No cache, no other monster's roll and no `rollArtifact` ever yields it, across many seeds (weight 0 guard).
- Codex: sighting marks the entry seen; kill recorded.

### Save and STATE_VERSION impact
- No new run-state fields: Ethan is an ordinary monster entity and the artifact is an ordinary item instance. No STATE_VERSION bump (stays at the current value), no meta slice change. A mid-run save keeps working: built floors are unchanged, unbuilt floors may include him when built.

### T0 and smoke plan
- T0 (`npm run sim -- --seeds 20 --compare <base ref>`) with `rare.chance` set to a tiny value that misses the 20 seeds (or removed): identical hashes expected, because the hook draws only from its own stream and adds nothing on a miss. Smoke: temporarily force `chance: 1`, run 20 seeds, and use the per-monster spawn report to confirm one Ethan per run and (from the kill count and the items picked up) that the artifact drops. No balance conclusions.

## Questions
Nate answered on 2026-12-09: (1) approved, 2% of runs, one floor from 2 to the bottom. (2) approved, Codex 1/2/3 tiers, plus a chronicle moment when the party meets him. (3) approved: flavor plus heal on hit, no undead bonus. (4) the name is just "Ethan".

1. **Spawn chance and where he can stand.** Recommendation: 2% of runs (about 1 in 50, "extremely rare"), on one floor drawn uniformly from floor 2 to the dungeon's bottom floor (not floor 1, so a fresh run is not carried by it, and Danger does not matter since he is hand-placed). Alternative: 1%, or only the middle strata.
2. **Does he count for the Codex and milestones?** Recommendation: the Codex yes, with the unique's 1/2/3 kill tiers (a rumor hint before the first sighting, the entry on first sighting, the kill recorded). Milestones: none for now (no milestone keys on a named kill today); his threat is 2, so the Trophies for the kill stay tiny. A chronicle moment for meeting him is cheap and I can add one if wanted.
3. **How does the artifact identify, and can it appear any other way?** Recommendation: it drops unidentified like every other gear (the log says "dropping Longsword", hidden until identified, exactly like cache artifacts), and `weight: 0` keeps it out of caches and every other drop roll, so Ethan is the only source. Like all gear it is sold or lost at the end of the run (heirlooms come with M7), so each win is a fresh one-run find.
4. **What makes it "holy" with no radiant damage type in the game?** Recommendation: no new damage type for a P3 item. "Radiant holy" is its flavor plus the strongest numbers of any artifact (enchant +3, damage +3, accuracy +2) and a small heal on hit. Alternative: a bonus against undead, which would need a new bundle condition (an extra mechanic, so a separate item).

## Result (Phase 2)
- `MonsterDef.rare` / `sighting` / `deathNote`, `monster.ethan` (HP 2, damage 0, name "Ethan"), base item `item.longsword` (no loot entry), `artifact.ethans_apology` (weight 0, enchant +3, damage +3, accuracy +2, heal 1 on hit), `src/sim/combat/rareUnique.ts` (`rareUniqueRun`, hook `bestiary.rare_unique`), chronicle kind `rareMet` and its text, Codex "Found on" for rare uniques.
- Tests: `test/sim/ethan.test.ts` (9). Adjusted: corpse count 21 to 22, the chronicle kind list, the Stalker's Ledger carrier count (skips Ethan), the glyph table in docs/VISUAL-DESIGN.md (longsword colour), reachability (an artifact's base needs no loot entry).
- T0 (20 seeds, chance 1e-9, vs c325aa4): identical state hashes and spawn counts. Smoke (chance 1): Ethan spawns in 20 of 20 runs (killed in 19), all runs still win. The unidentified drop is asserted in the arena test.
- No STATE_VERSION change.
