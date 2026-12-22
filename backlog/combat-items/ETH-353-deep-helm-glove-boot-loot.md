---
id: ETH-353
title: Add deep helms, gloves and boots so those slots drop past depth 13
type: bug
status: done
priority: P1
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
From loot depth 14 down, the Underfold drops no ordinary head, hands or feet gear at all.

## Why
`e16fb50` sets `maxDepth: 13` on `item.iron_cap`, `item.grip_gloves` and `item.soft_boots` (`src/content/starterItems.ts:328`, `:343`, `:358`). `src/content/deepItems.ts` adds Tier II and III bases for the other gear types but none of type `helm`, `gloves` or `boots`. The remaining helm and boots (`kitItems.ts`) have no `loot` entry. `lootTable(depth)` (`src/sim/items/loot.ts:41`) therefore offers nothing for three slots on roughly the bottom half of the dungeon, and deep affixes and +4/+5 enchants can never roll on them. Only artifacts can still fill them.

## Acceptance criteria
- [x] Ordinary helms, gloves and boots can drop at every depth from 1 to 25. Preferred: Tier II (depth 14) and Tier III (depth 19) bases with original names. Minimum: remove the three caps.
- [x] A content test checks that every equipment slot has an eligible base at each depth of each dungeon.
- [x] Loot at depth 13 and shallower is unchanged.

## Notes
Worth fixing before ETH-166's final Underfold numbers are accepted, because it changes how much gear a deep party has.

## Spec (approved by Nate, 2026-12-21)
Six new bases in `src/content/deepItems.ts`, with original names, descriptions and hints. The three Tier I bases keep `maxDepth: 13`.

| Id | Name | Type | Modifiers | Weight | Value | Loot |
|---|---|---|---|---|---|---|
| `item.catacomb_sallet` | Catacomb sallet | helm | armor +2, hp +6 | 4 | 100 | 0.4, floor 14+ |
| `item.brinehide_gloves` | Brinehide gloves | gloves | accuracy +2, damage +1 | 1 | 95 | 0.4, floor 14+ |
| `item.rootsole_boots` | Rootsole boots | boots | evasion +2, hp +4 | 3 | 95 | 0.4, floor 14+ |
| `item.oathwatch_helm` | Oathwatch helm | helm | armor +3, hp +10 | 5 | 175 | 0.35, floor 19+ |
| `item.fathom_gauntlets` | Fathom gauntlets | gloves | accuracy +3, damage +2 | 2 | 170 | 0.35, floor 19+ |
| `item.dusk_treads` | Dusk treads | boots | evasion +4, hp +6 | 2 | 170 | 0.35, floor 19+ |

- **Coverage test:** for every dungeon and every floor from 1 to its `depth.max`, each equipment slot has at least one eligible ordinary base in `lootTable`. The one stated exception is the amulet slot on floor 1, where amulets start at floor 2 today.
- **Unchanged shallow loot:** `lootTable(d)` for floors 1 to 13 lists exactly what it did before. The Old Delve's T0 check has 0 hash diffs. Underfold runs may differ only from floor 14 down.
- **Known overlap:** Old Delve Deep Surge finds can already roll deep gear (ETH-357) and will be able to roll these too. ETH-357 fixes that for all deep gear.
- **Saves:** no version bump; new content ids only.
- **Peer review:** High (changes deep loot rolls, an economy and power value).

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: M5.6 Wave 1 (ETH-353 and ETH-354) started by Claude. Nate approved the spec above. Branch `eth-353-deep-armor-slots`, PR into `m56-wave-1`.
- 2026-12-21: PR [#311](https://github.com/nk3668/ethuathia/pull/311) opened into `m56-wave-1`. Self-review of `ff3fea6` against the spec: one hint spelling and one comment fixed. Typecheck, lint, all 3,820 tests and content validation pass. Old Delve T0 against `deff76a`: 20 of 20 hashes match, solo and with a mixed party of four. Underfold smoke, 10 seeds: no errors; all six pieces picked up, all but Dusk treads seen equipped. Peer review: High. Deferred: 200-seed suites (on hold).
- 2026-12-21: Two findings for Nate. (1) Stronger elites roll loot one floor deeper, so floor-13 elites can drop the Tier II pieces, as they already do for other deep gear; the spec said floor 14 down. (2) The baseline often refuses unidentified Dusk treads (a Vanguard does even with bare feet), because its hidden-risk margin outweighs evasion and HP for armor-minded roles. Existing AI rule, not changed here.
- 2026-12-21: Done. Nate told Claude to merge PR #311 into `m56-wave-1` with no peer review posted (waiver). Claude's own review and gates stand in for it. The third criterion holds for ordinary floor loot; floor-13 elites can roll the Tier II pieces, as with other deep gear. Follow-up: ETH-361. Deferred: 200-seed suites (on hold).
