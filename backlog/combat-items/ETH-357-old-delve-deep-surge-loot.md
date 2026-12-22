---
id: ETH-357
title: Keep Underfold gear out of Old Delve Deep Surge finds
type: bug
status: done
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
- [x] Old Delve finds at every Deep Surge rank use only Old Delve bases, affix tiers and enchant caps.
- [x] Deep Surge still improves finds inside each dungeon's range.
- [x] A test covers every Deep Surge rank on floors 9 to 12.

## Notes
Either clamp the find depth to the dungeon's own range or gate deep content by dungeon. If Nate prefers this as a reward for a high Omen, document it and close the item.

## Spec (approved by Nate, 2026-12-21)
**Decision (Nate, 2026-12-21):** finds are capped at the dungeon's maximum floor.

**Change** (`src/sim/combat/risk.ts`)
- `findItem` and `rollFind` take the final roll depth: `max(depth, min(depth + findDepth, runDungeon(state).depth.max))`. Both the Deep Surge and Stalker's Ledger finds use it.
- Use the dungeon's public `depth.max` (12 and 25), never the run's rolled depth, which is hidden.
- Omen ranks, carry chances, draw order and `armedGear` stay as they are. Underfold finds don't change, because no loot gate sits above depth 19.
- Elite loot (`eliteLoot.ts`) adds only 1 floor, so it reaches 13 at most. It stays unchanged, with a guard test.

**Tests**
- Old Delve floors 9 to 12 at every Deep Surge rank over many seeds: no base with `minDepth` 14 or more, and no enchant above +3. Finds roll no affixes today, so assert that too. The rank 2 and 3 cases must fail without the fix.
- The same for Stalker's Ledger and for elite loot on floor 12.
- Deep Surge still rolls deeper within range, for example on floor 2.
- Underfold finds are identical before and after on floors 11, 18 and 25.

**Docs:** one line on the cap in `docs/DIFFICULTY_PHILOSOPHY.md`. The Omen text never promised deeper finds, so it stays.

**Peer review:** High (loot is a reward value).

## Log
- 2026-12-21: Filed from the read-only review of ETH-166 (merged #308 and branch commit `e16fb50`). Found by reading the code; no tests or sims were run.
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-21: Claimed and started (Claude). Spec approved by Nate. M5.6 Wave 4 (m56-wave-4, with ETH-356), branch eth-357-deep-surge-loot-cap, worktree .claude/worktrees/eth-357.
- 2026-12-21: Built and verified. Full suite: 3,943 tests pass, with typecheck and lint clean. T0, 20 of 20 hashes match in each setup: both dungeons without Omens, and the Underfold with Deep Surge 3 and a strong party (5 victories, so return surges happened). Smoke run, Old Delve with Deep Surge 3: no errors, 7 of 20 seeds end differently, as intended. Deferred: the 200-seed runs, on hold.
- 2026-12-21: PR [#319](https://github.com/nk3668/ethuathia/pull/319) into `m56-wave-4`. Self-review of the published diff found no issues. Peer review: High.
- 2026-12-21: Done. Nate authorized merging without a peer review, for this wave.
