---
id: ETH-353
title: Add deep helms, gloves and boots so those slots drop past depth 13
type: bug
status: idea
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
- [ ] Ordinary helms, gloves and boots can drop at every depth from 1 to 25. Preferred: Tier II (depth 14) and Tier III (depth 19) bases with original names. Minimum: remove the three caps.
- [ ] A content test checks that every equipment slot has an eligible base at each depth of each dungeon.
- [ ] Loot at depth 13 and shallower is unchanged.

## Notes
Worth fixing before ETH-166's final Underfold numbers are accepted, because it changes how much gear a deep party has.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
