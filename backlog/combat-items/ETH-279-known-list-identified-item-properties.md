---
id: ETH-279
title: "Preserve identified affixes, artifacts, enchantments, and blessed state in knownList"
type: bug
status: idea
priority: P2
milestone: later
epic: combat-items
size: S
depends_on: [ETH-045]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Copy identified affixes, artifacts, enchantments, and blessed state into KnownItem so remote floor pickup evaluation matches standing on the tile.

## Why
`knownList` (`src/sim/items/inventory.ts:262-272`) copies only `def`, `qty`, `unidentified`, `cursed`, and numeric `enchant`, dropping `affixes`, `artifact`, `enchantments`, and `blessing: 'blessed'` even when `isItemIdentified(state, item)` is true. `ACT_PICK_UP` (`src/sim/items/rules.ts:335-350`) evaluates `wantsItem` against a stripped synthetic instance, so overloaded adventurers ignore valuable identified artifacts/affixed loot across the room and log plain base item names.

## Acceptance criteria
- [ ] Extend `KnownItem`, `knownList`, and `ACT_PICK_UP` to preserve `affixes`, `artifact`, `enchantments`, and `'blessed'` when `isItemIdentified(state, item)` is true (preserving secrecy when unidentified).
- [ ] Use `itemName` when naming non-unidentified remembered pickup targets, and add a remote-pickup + secrecy test.

## Notes
Source: PR #199 (`ETH-045`, finding `S6-01`).
- Files: `src/sim/items/inventory.ts:30-39, 231-252, 262-272`, `src/sim/items/rules.ts:335-350`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
