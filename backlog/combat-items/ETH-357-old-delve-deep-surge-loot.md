---
id: ETH-357
title: Keep Underfold gear out of Old Delve Deep Surge finds
type: bug
status: idea
priority: P2
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-166]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
The Deep Surge Omen can push an Old Delve loot roll past depth 13, into Underfold-only gear.

## Why
Deep content is separated from the Old Delve only by loot depth. `rollFind` (`src/sim/combat/risk.ts:33`) rolls at `depth + extraDepth`, and Deep Surge adds 1, 2 or 3 by rank (`src/sim/stats/omenEffects.ts:36`). Rank 3 on floor 11 or 12, or rank 2 on floor 12, rolls at depth 14 or 15. That opens the Tier II bases, deep affixes and the +4 enchant cap, and removes the starter bases capped at 13. ETH-166 intends the Old Delve to stay unchanged.

## Acceptance criteria
- [ ] Old Delve finds at every Deep Surge rank use only Old Delve bases, affix tiers and enchant caps.
- [ ] Deep Surge still improves finds inside each dungeon's range.
- [ ] A test covers every Deep Surge rank on floors 9 to 12.

## Notes
Either clamp the find depth to the dungeon's own range or gate deep content by dungeon. If Nate prefers this as a reward for a high Omen, document it and close the item.

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
