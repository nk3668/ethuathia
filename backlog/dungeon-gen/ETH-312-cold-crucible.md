---
id: ETH-312
title: Add the Cold Crucible, a guarded forge section that tempers equipped gear
type: feature
status: idea
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376]
created: 2026-12-22
updated: 2026-12-22
---

## Summary
A bonus section (ETH-293) opened by the **Crucible Seal** chart (proposed for ETH-292's open slot 6, with Lost Chart **The Quench-Master's Stamp** carried by **The Tidemarshal** in the Black Fathoms). Behind an iron-banded pressure bulkhead lies a cruciform deep-brine cold-quench forge hall flanked by quench troughs and pillared side alcoves. A **Quench-Bound Guardian** holds the central dais and locks the **Quench Anvil** until defeated; once it falls, the party picks one of two permanent-for-run gear-tempering blessings (weapons or armor), purifying and enhancing every survivor's equipped gear, plus Chart Fragments.

## Why
Gives the Reach set its first **tethered boss-lock encounter** and its first **party-wide gear-upgrading** reward. Where the Treasure Vault rolls one new magic item and the Trial Hall lets the party optionally summon a pursuing champion for XP and Mastery, the Cold Crucible forces a contained forge fight to upgrade, identify and uncurse the gear the party is already wearing.

## Layout
About **36 × 22** tiles in the Old Delve, scaling up to **50 × 30** on the largest Underfold floors. Added to the right of or below the main floor (ETH-302).

```
     ##############
     #..t..w...t..#
######............######
+.....~~...G....~~.....#
#.....~~...A....~~.....#
######............######
     #..t..w...t..#
     ##############
```
- `+` iron-banded pressure bulkhead stamped with quench-marks (gate)
- `~` twin small deep-water quench troughs (`Terrain.DeepWater`) flanking the central dais
- `t` stone pillars sheltering the north and south side alcoves
- `G` the **Quench-Bound Guardian** (tethered to the Crucible hall; blocks use of the Anvil while alive)
- `w` Ward-Tenders in the pillared north and south alcoves (preferring `support` or `caster` monsters)
- `A` the **Quench Anvil** (`ETH-116` encounter, `reach: 'adjacent'`, 1 use total, 2 choices)

*(Sketch shows the arrangement, not the final scale; the built hall loops cleanly around the central dais so parties can flank or fall back out the open bulkhead.)*

## Acceptance criteria
- [ ] **Cruciform forge layout & scaling:** Build a narrow entry throat opening into a stepped cruciform forge chamber with twin small `Terrain.DeepWater` quench troughs flanking a central raised Anvil Dais holding the Quench Anvil, plus pillared north and south side alcoves. The hall loops around the dais for flanking and clean retreat back out the open bulkhead. Size starts around 36 × 22 in the Old Delve and grows up to 50 × 30 on the largest Underfold floors (ETH-302).
- [ ] **Themed gate (ETH-303):** An iron-banded pressure bulkhead stamped with quench-marks, with its own glyph, silhouette, name and Codex text (never told apart by color alone).
- [ ] **Tethered Guardian & alcove tenders:**
  - Place a **Quench-Bound Guardian** on the dais: a floor-appropriate brute drawn at `floor Danger + 1` (preferring heavy, armored or construct brutes from the floor's pool so it scales cleanly from Old Delve floor 2 to Underfold floor 24 and stays compliant with ETH-143 reachability), carrying a bespoke **`template.quench_bound`** elite template (high HP and Armor, slower speed, and an on-hit or triggered **Quench-Chill** ground zone via `createZone` that chills/damages foes around the dais).
  - The Guardian is **tethered to the Crucible chamber** (`homeRoom` = the forge hall) and does not chase a retreating party onto the main floor.
  - Place **2 Ward-Tenders** in the north and south pillared alcoves (preferring `support` or `caster` monsters from the floor's pool, scaling up to 3–4 on larger Underfold floors).
- [ ] **Anvil lock:** The Quench Anvil cannot be used while the Quench-Bound Guardian is alive. Enforce this as an encounter requirement/check with a clear refusal reason and log line, so fast scouts cannot claim the reward and flee without winning the fight.
- [ ] **Two-choice Quench Anvil encounter (ETH-116):** Once the Guardian is dead, the Anvil (`reach: 'adjacent'`, 1 use total, 2 `choices`) offers one permanent-for-run party-wide tempering, plus **10 Chart Fragments** (proposed; ETH-292 owns final pricing):
  1. **Temper Weapons:** Raises the base enchantment rank by **+1** (up to `maxLevel`, currently +5) on each living party member's equipped weapon via `baseEnchantmentFor` (`enchant.honed` +1 Damage on melee/ranged weapons; `enchant.channeled` +2 Max MP on staves), and **identifies and uncurses** that piece.
  2. **Temper Armor:** Raises the base enchantment rank by **+1** (up to `maxLevel`, currently +5) on each living party member's equipped body armor (or shield if body armor is absent or already capped) via `baseEnchantmentFor` (`enchant.reinforced` +1 Armor), and **identifies and uncurses** that piece.
  - **Fallback when empty or capped:** If a member has no eligible item in the chosen category or it is already at `maxLevel`, fall back to another worn gear piece under cap (e.g. shield or jewelry `enchant.attuned`); if every worn piece is empty or capped, still identify and uncurse worn gear and award a small gold salvage bonus so no survivor gets nothing.
  - **New ETH-116 outcome kind:** Add a gear-tempering outcome kind to `EncounterOutcome` (with handler, schema, §11.6 guard updates and tests).
- [ ] **AI choice & possession:** The AI picks automatically by stance and party gear (*Cautious* prefers **Temper Armor**; *Reckless*, *Plunder* and *Steady* prefer **Temper Weapons**; switches to the other choice if the preferred one has zero upgrade targets), and logs the reason in the trace. A possessing player picks freely via ETH-116's choice picker. Entry follows standard ETH-293 / ETH-303 stance rules (*Delve* and *Fall back* skip; retreat always wins).
- [ ] **One-time claim & Codex/log/tooltips:** Once either choice is claimed, the Anvil is spent for the run and cannot be refreshed by revisiting, leaving or reloading. Add Codex entries for the Cold Crucible, the Crucible Seal chart and `template.quench_bound`, plus clear log lines and tooltips for the bulkhead, locked Anvil, Guardian tether and tempering outcome.
- [ ] **Tests:** Fixed-seed tests with hand-built maps verifying: Anvil is locked while the Guardian lives and unlocks on its death; the Guardian is tethered and does not follow a fleeing party onto the main floor; `template.quench_bound` stats and Quench-Chill zone trigger; **Temper Weapons** adds +1 `enchant.honed` on melee/ranged weapons and +1 `enchant.channeled` on staves; **Temper Armor** adds +1 `enchant.reinforced` on armor (falling back to shield); unidentified/cursed tempered items are identified and uncursed; `maxLevel` cap and empty-slot fallback (other worn slot, then identify/uncurse + gold); AI stance-driven choice and zero-target switch; one-time claim, reload and Rematch.
- [ ] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Notes
- **Proposed ETH-292 / ETH-293 slot 6 assignment** (approved by Nate 2026-12-22):
  - **Chart:** Crucible Seal — **25 Chart Fragments** to open, pays **10 Chart Fragments** per run (3 runs to repay).
  - **Lost Chart:** *The Quench-Master's Stamp*, carried by **The Tidemarshal** (Stratum 6: The Black Fathoms).
- **Distinct from existing Reaches:**
  - *vs. Trial Hall:* Tethered, pre-placed boss that physically locks an objective on the dais (you can retreat past the bulkhead to reset and regroup), rather than an opt-in summoned champion that chases you out for XP and Mastery.
  - *vs. Treasure Vault:* Upgrades, identifies and uncurses every survivor's equipped gear across a 2-choice forge, rather than dropping one new magic item from a chest.
  - *vs. ETH-311 (Ember Glassworks):* Permanent-for-run equipment upgrade via a 2-choice forge behind a tethered boss fight, rather than a timed offensive/sight buff and purge in a fire-vented glassworks gauntlet.
- **Clean-room naming & theme:** No word overlap with *Ash Kilns* or any other stratum or Reach. Thematic tie to the Black Fathoms: deep cold-brine quenching rather than kiln fire.
- `baseEnchantmentFor` already handles `enchant.honed`, `enchant.reinforced`, `enchant.attuned`, and `enchant.channeled` (staves), so weapons, staves, armor, shields and jewelry all work through one shared path.
- `ETH-292` owns final Chart Fragment prices/payouts and `ETH-299` tunes the numbers (Guardian stats, zone damage/duration, gold fallback, guard counts).

## Log
- 2026-12-22: Drafted for Nate's review as the reserved ETH-312 Reach proposal (slot 6: Black Fathoms Lost Chart).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 17. Also depends on ETH-376, split from ETH-303. The design, chart names and prices still need Nate's approval. Check the size at the spec: a new template, a zone, a gear-tempering outcome and an AI choice may be more than M.
- 2026-12-22: Nate approved the design, chart names and prices (Crucible Seal 25, pays 10). ETH-292 and the bonus sections page updated. Still planned for Wave 17.
