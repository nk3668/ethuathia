---
id: ETH-163
title: Library tree unlocks tactics and habit slots
type: feature
status: done
priority: P1
milestone: M3
epic: behavior-rules
size: M
depends_on: [ETH-162, ETH-086, ETH-197, ETH-193, ETH-194, ETH-071, ETH-151]
assignee: antigravity
created: 2026-11-24
updated: 2026-12-03
---

## Summary
The Library building's Tactics tree, spent in Renown. It unlocks tactic options (stances, formations, roles, ranges, focuses, habits) and more habit slots per adventurer.

## Why
The player starts with a small set of tactics, and the Library grows it (`CLAUDE.md` §4, §5.2).

## Acceptance criteria
- [x] A **starter set** is free from the first run. Confirmed starter set (14 free options, preserving every class default build):
  - Steady stance and Stick together formation
  - Tank, Healer and Damage roles
  - Front line and Back line ranges
  - Nearest, Weakest, Protect allies and Casters focuses
  - Treasure hunter, Quick to quaff and Sparing with potions habits

  Every class default build uses only starter options (`checkUpgradeTrees` enforces both).
- [x] Everything else (19 shipped tactics, including ETH-195's Controller role and Softens targets habit) is unlocked by Library nodes (`unlock` grants of `tactic.*` ids). `upgrade.field_habits` raises `capacity(profile, 'habitSlots', 1)` (ETH-194).
- [x] The tactics panel shows locked options with a padlock and the node that unlocks them (UI in ETH-196 automatically reads Library `{ kind: 'unlock', id: 'tactic.*' }` grants via `isAvailable` / `UPGRADES`; here `startRun` also filters locked roster picks until their nodes are owned).
- [x] The Library is a Tactics tree and can be redone for free between runs (ETH-086).
- [x] The tree follows the town-tree layout Nate reviewed (artifact "Ethuathia town trees", v4), adapted from rule vocabulary to tactics:
  - the fourth party berth (`upgrade.expedition_charter`)
  - Warding Lore I–III (`upgrade.warding_lore`: +6% status resistance and +2 max MP per rank)
  - the Teeming Dark Omen (`omen.teeming_dark`) and its node (`upgrade.teeming_dark`)
  - a reserved empty cell (row 6, col 1) for a future Library class (Hexer), and *Disruption Drills* (row 6, col 2, 1,800 Renown) unlocking ETH-195's Controller role and Softens targets habit
- [x] Codex and tooltip text for every node, `CONTRACT_SEALED_INDEX`, `ITEM_SEALED_INDEX` and `OMEN_TEEMING_DARK`. `npm run check` passes.

## Spec decisions (Nate, 2026-12-03)
- **Starter tactics (14 free) vs Library unlocks (19):** Keep all existing ETH-193 class defaults free (`tactic.steady`, `tactic.stick_together`, `tactic.damage`, `tactic.tank`, `tactic.healer`, `tactic.front_line`, `tactic.back_line`, `tactic.weakest`, `tactic.nearest`, `tactic.protect_allies`, `tactic.casters`, `tactic.treasure_hunter`, `tactic.quick_to_quaff`, `tactic.sparing_with_potions`). Library nodes unlock all remaining 19 tactics without `exclusiveGroup` so every tactic can be owned together.
- **Habit slots:** +1 habit slot total in the Library (`upgrade.field_habits`, tier 2, 600 Renown), giving 1 base + 1 Library + 1 Guild Hall `Habit Tutor` = 3 (`MAX_HABITS`) and keeping Guild Hall row 6's pick-one meaningful.
- **Warding Lore & Teeming Dark Omen:** `UPGRADE_WARDING_LORE` (3 ranks, 180 Renown × 1.5) adds `+6 statusResist` and `+2 mp` per rank (`party` bundle). `OMEN_TEEMING_DARK` (`omen.teeming_dark`, unlocked by Tier II `upgrade.teeming_dark`, 1,500 Renown) adds 3 ranks (+25%/+50%/+75% room encounter threat budget and +1/+2/+3 corridor patrols per floor for +10%/+20%/+30% reward).
- **Tier II gate & future placeholders:** `CONTRACT_SEALED_INDEX` (*The Sealed Index*, recover `item.sealed_index` from floor 6, 300 Renown, default `TIER_QUEST_SHARE` 0.5) opens Library rows 4–6 (`LIBRARY_TIER_TWO_ROW = 4`). Fourth berth uses id `upgrade.expedition_charter` (4,800 Renown) because `upgrade.fourth_berth` is reserved in `REMOVED_GUILD_HALL_NODES`. Row 6 col 1 is a reserved empty cell (comment) for Hexer; row 6 col 2 is *Disruption Drills* (upgrade.disruption_drills, Tier II, 1,800 Renown, no prerequisite), added after ETH-195 merged.

## Notes
- Habit slots go to about 3 in total, counting the Guild Hall's Rule Clerk, which becomes a habit-slot node in ETH-194. Nate (2026-11-25): "we'll have to experiment with them", so the capstone (ETH-165) measures 1, 2 and 3 slots.
- The Library's Tier II gate and tier quest come here, not in ETH-197 (Nate, 2026-11-25): with no nodes the tier share would be 0 of 0. If the tier quest recovers something from floor 6, note that floor 6 is also the shallowest possible bottom of The Old Delve (`depth.min` 6), so `checkQuestDepths` fails if a shallower dungeon is ever added.

## Log
- 2026-11-24: Created in the backlog reorganization by theme.
- 2026-11-25: Rewritten for the tactics design: unlocks tactic options and habit slots instead of rule conditions, actions and slots. Depends on the Library's building quest (ETH-197).
- 2026-11-25: Also depends on ETH-193, ETH-194, ETH-071 and ETH-151, since the tree unlocks the options those items add.
- 2026-12-03: Spec confirmed with Nate and implemented on `eth-163-library-tree` (commit `eb9f5f3`): 16-node Library Tactics tree in `src/content/town/library.ts`, `ITEM_SEALED_INDEX` / `CONTRACT_SEALED_INDEX` in `src/content/buildingQuests.ts`, `OMEN_TEEMING_DARK` in `src/content/townOmens.ts` + `src/sim/stats/omenEffects.ts` + encounter hooks, `checkUpgradeTrees` starter/class-default tactic guard in `src/content/upgrades.ts`, and `startRun` lock filtering in `src/meta/prepare/build.ts`, plus unit/UI tests and `docs/ARCHITECTURE.md` / `docs/VISUAL-DESIGN.md` updates. Verified `npm run validate:content` (no problems), `npm run typecheck`, `npm run lint`, `npm test` (151 files / 1847 tests passed), `npm run build`, and `npm run dev` probe (`HTTP 200 OK`). Sim (`eb9f5f3`): T0 identity `--seeds 20 --compare origin/main` gave 0/20 state hash diffs; 20-seed `--preset progressed --party 3 --contract sealed_index` gave 18 victory / 2 wipe (90.0% win, 19/20 reached floor 6, mean 1852 turns, mean 606.0 Renown banked, 0 turn-cap hits, 0 stalls); 20-seed `--preset progressed --party 3 --omens teeming_dark:3` gave 2 victory / 18 wipe (10.0% win vs 50.0% off, mean 172.9 kills/run vs 117.8 off, mean depth 6.3, 0 turn-cap hits, 0 stalls); `--pacing` showed Library cheapest node 0.3 progressed (0.44 fresh) runs, Tier I 7.4 progressed runs, Tier II 34.2 progressed runs (`Expedition Charter` 9.4 progressed / 14.0 fresh runs alone). Status `pending-review`.
- 2026-12-03: Merged onto main with ETH-195 and ETH-196 (`eth-163-update`). Added the Tier II node *Disruption Drills* (row 6, col 2) that unlocks `tactic.controller` and `tactic.softens_targets` (Library now 17 nodes, 19 Library-locked tactics, 14 starters; Lorekeeper's default Healer build stays starter-only). `startRun` lock filtering now reuses `playablePicks` (`src/meta/prepare/tacticPicks.ts`), so Prepare and stored-record picks share one filter; ETH-196's early return for Prepare picks is kept. Status stays `pending-review`.
- 2026-12-03: Reviewed by Claude, merged onto main with ETH-195/196/#149 (check 154 files / 1895 tests; T0 0/20). Merged in PR #148. Status done.
