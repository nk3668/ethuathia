---
id: ETH-190
title: Cartographer Tier I node that raises the quality of dungeon loot
type: feature
status: done
priority: P2
milestone: M5.6
epic: town-meta
size: S
depends_on: [ETH-301]
created: 2026-11-25
updated: 2026-12-22
---

## Summary
A Tier I node in the Cartographer tree that gives a flat, modest increase in the quality of the loot found on dungeon floors. No current node touches dungeon loot.

## Why
Nate spotted the gap (2026-11-25): the Guild Hall and Smithy trees improve the party and its starting kit, but nothing improves what the party finds. A Cartographer knows where the good finds lie, so the node fits that building.

## Decisions (Nate, 2026-11-25)
- **Building:** the Cartographer (ETH-174), so it waits for that building.
- **Tier I node.** A flat increase, nothing game-breaking, so it suits an early node.
- **Not an Omen.** It adds no danger and has no reward multiplier; it is an ordinary tree node (ranked or single).

## How loot works today
- **Floor loot only.** `GEN_LOOT` (`src/sim/items/loot.ts`) places 3–6 items per floor. Each is one weighted pick from `lootTable(depth)` (every item def whose `loot.minDepth`/`maxDepth` allows that depth, by `loot.weight`).
- **Properties:** `rollItemProperties` rolls 10% blessed and 10% cursed, a 25% enchant chance (+1 mostly, up to a cap of 1/2/3 by depth 1/3/6), and a special enchantment at 12% rising 2 points per floor to 25%.
- **Monsters drop nothing** except what an Omen gives them (Stalker's Ledger finds, Armed Warbands gear) through the overlay's `carries`. Elite and mini-boss drops from a better table are ETH-052; affixes and artifacts are ETH-045.
- **Omens already pay in loot:** Cursed Hoards raises the curse chance and cuts the item count (its enchant bonuses are 0 at every rank); Stalker's Ledger and Deep Surge add finds.

## Possible levers (Nate picked 1 and 4, plus the affix chance)
1. **Enchant chance:** +N points to `LOOT_ENCHANT_CHANCE` (per rank, if ranked).
2. **Enchant level:** a higher share of +2/+3 rolls (a lower `ENCHANT_MILD_CHANCE`), within today's cap.
3. **Richer table:** rarer defs weighted up a little.
4. **Special enchantments:** +N points to the special chance.

Keep it flat and small: no cap raise and no change to the curse rate, so Cursed Hoards stays the way to trade curse risk for power.

## Spec (approved by Nate, 2026-12-22)
Named *Prospector’s Eye* (Nate).

- Cartographer Tier I, 3 ranks, `cost: { fragments: 4 }`, `costGrowth: 2` (28 in all). No Lost Chart. It applies from the next run, and a respec refunds it.
- Each rank adds **+5 points to the enchant chance (25%), +5 to the affix chance (15%) and +3 to the special chance (12–25%, added after its cap)**.
- For gear that can roll all three and isn't blessed or cursed, the chance of something magical on floors 1–2 goes from about 44% to 67% at rank 3.
- Unchanged: item count, curse rate, enchantment caps and monster drops. Loot rolled inside sections benefits, since it uses the same risk object.
- The AI's estimate of unidentified gear doesn't count the bonus, as it already ignores Omens. Hidden rolls stay secret.
- It counts towards the upgrade share like any ordinary node.

**Build**
- `src/content/upgrades.ts`: a new capacity in `CAPACITY_INFO`. Also list it in `RUN_CAPACITIES` in `TownPanel.tsx`.
- `src/content/town/cartographer.ts`: the node, registered by `registerCartographer()` only when a section type exists, so it stays hidden until then.
- `src/meta/prepare/build.ts`: capacity to a validated `RunConfig` field, following the `eliteBonus` pattern.
- `floorRisk` (`omenEffects.ts`) and `FloorRisk` (`gen/types.ts`): fill the existing `enchantBonus` (added to any Omen's) and add affix and special bonuses. Read them in `src/sim/items/loot.ts`. An affix chance of 0 stays 0.
- Correct the item file: Cursed Hoards no longer raises enchants (0 at every rank).

**Tests:** unowned loot is identical; each rank's rates; walls and the list of monsters don't change (a few monsters and caches stand elsewhere, see the Log); cursed share unchanged; hidden without a section type; prices, respec and config checks; the ETH-142 secrecy guard.

## Acceptance criteria
- [x] A Cartographer Tier I node improves floor loot, with a tooltip that gives the numbers
- [x] Loot rolls with the node unowned replay exactly as before (T0, 0 hash diffs)
- [x] Cursed gear stays secret and the AI's hidden-gear choices don't change when only the hidden roll changes (ETH-142 secrecy guard)
- [x] Codex and log text describe the bonus
- [x] It costs Chart Fragments only, no Lost Chart, so a newly opened Cartographer always has something to sell (ETH-292). Its lever, size and price are settled with Nate at the spec.
- [x] It stays hidden with the rest of the Cartographer until the first section type ships (ETH-301)

## Log
- 2026-11-25: Created from Nate's suggestion during the M2.2 review.
- 2026-11-25: Nate: a Cartographer Tier I node, a flat increase, not an Omen. Moved to M8 with the Cartographer (ETH-174); dropped the ETH-052 dependency.
- 2026-12-14: ETH-174 was dropped; now depends on ETH-301, which builds the Cartographer in M5.6. Whether this node joins that first tier is open in ETH-301.
- 2026-12-22: Nate, at the Wave 12 planning: moved from M8 into M5.6 as its own item, not part of ETH-301. Planned for Wave 13 beside ETH-376. ETH-299 balances it.
- 2026-12-22: Started in M5.6 Wave 13 (with ETH-376) on `eth-190-loot-node`, from `m56-wave-13`; worktree `.claude/worktrees/eth-190`. Sonnet builder, Opus review. Spec approved by Nate: enchants, affixes and special enchantments, 3 ranks at 4, 8 and 16 Fragments. Peer review: High (economy). Nate allowed merging both item PRs into `m56-wave-13` after Claude’s checks and a fresh-context Claude review, as this wave’s waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Done in [#354](https://github.com/nk3668/ethuathia/pull/354). With the node unowned, T0 over 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready` matches the base in every state hash. 4,265 tests pass.
- 2026-12-22: A fresh-context Claude review found no blockers; its fixes are in. It corrected the spec: a roll that now succeeds draws again from the loot stream, so later items land on other tiles, and mini-bosses, caches and gates placed around them can shift. At rank 3, monsters stood elsewhere on 17 of 852 floors, always the same monsters. Cursed Hoards works the same way, so the mechanic stays.
- 2026-12-22: Beyond the spec: the Codex group “Access charts” is now “Cartography”, the run logs the bonus once at the start, and `npm run sim` has `--loot-magic N` for ETH-299.
