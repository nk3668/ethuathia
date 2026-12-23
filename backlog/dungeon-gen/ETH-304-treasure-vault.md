---
id: ETH-304
title: Add the guarded Treasure Vault
type: content
status: done
priority: P2
milestone: M5.6
epic: dungeon-gen
size: M
depends_on: [ETH-303, ETH-376, ETH-294, ETH-383]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Add the guarded Treasure Vault.

## Why
Reward a dangerous detour with the strongest equipment offer of the three sections.

## Acceptance criteria
- [x] Build a guarded approach and a strongroom with a route back. Reserve traps for ETH-046.
- [x] Guarantee a magical equipment reward appropriate to drop depth and a currency award once per vault. It can roll the dungeon's exclusive uniques (ETH-294), and never the other dungeon's.
- [x] Test guards, gear eligibility, reward collection and repeat visits. Explain discovery and rewards in the log and Codex.
- [x] Its own themed gate (ETH-303): a riveted strongroom door with a heavy lock plate.
- [x] Add a loot-table roll at the floor's depth to ETH-116's encounter outcomes, and use it for the chest (used from an adjacent tile).
- [x] Live in normal runs once merged: placed once per dungeon until ETH-296 sets the live rates, with its chart on sale (ETH-301).

## Spec (approved by Nate, 2026-12-22)
- **Type:** `section.treasure_vault`, 40x18 beside the smallest floor to 54x26 beside the largest. The Vault Plans chart already names it.
- **Layout:** a ring passage around an inner block that holds the sentry gallery and, at its far end, the strongroom. The passage meets the gallery at both ends. The strongroom has one door, off the gallery, so the chest is always guarded (Nate, changed from the approved sketch). The entrance can be anywhere on the left or top edge, so the strongroom goes at the end farther from it.
- **Guards:** from the floor's own pool, counts multiplied by `draft.scale`. Six sentries in small groups, with the gallery as `homeRoom`, and a patrol of two walking the ring.
- **Item:** mini-boss quality, loot tier 3 (Nate): rolled one floor deeper, 2 affixes, at least +2, a special enchantment from floor 5, a 30% chance of a named artifact, and the 50% exclusive chance on that exclusive's drop floor. One weapon or armor, never cursed, unidentified. Prospector's Eye counts.
- **`loot` outcome:** rolled when the floor is built and kept in the encounter's hidden `data`, so a reload never changes it. The roll is extracted from `rollEliteCarries` without changing its draws.
- **Chest:** used once, from an adjacent tile. It pays the item, into the opener's pack, and 6 Fragments. The hand-over rules pass the item on.
- **Tests:** guards on both sides and at several sizes; no way to the chest but through the gallery; depth and quality; no duplicate exclusive and never the other dungeon's; an overloaded opener; reload and repeat visits; nothing hidden in the snapshot, log or Codex.

## Notes
See [ETH-292](../town-meta/ETH-292-underfold-currency.md) and [ETH-293](../dungeon-gen/ETH-293-cartographer-bonus-sections.md) for the shared design. The spec above settles the details.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Moved to M5.6 (M5.5 split).
- 2026-12-14: Nate: every section has a gate in its own theme, not a shared gate.
- 2026-12-17: ETH-294 (dungeon-exclusive gear) note: the vault can offer an exclusive only on that item's seeded drop floor (`exclusiveDropFloor`) and must share its once-per-run claim (the `claimed` check in `rollExclusive`), so a boss, an elite and a vault never give the same item. Pass the vault floor's depth and the run's dungeon id.
- 2026-12-22: Criteria added from the approved [bonus sections page](../../docs/design/m56-bonus-sections.html) (ETH-293).
- 2026-12-22: M5.6 replan with Nate: planned for Wave 14. Also depends on ETH-376, split from ETH-303.
- 2026-12-22: Wave 14 spec approved by Nate. To be built on `eth-304-treasure-vault`, from `m56-wave-14`, once ETH-383 is merged there. Sonnet builder, Opus review. Peer review: High. Nate allowed merging this wave's item PRs into `m56-wave-14` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. The PR to `main` waits for Nate.
- 2026-12-22: Done in [#358](https://github.com/nk3668/ethuathia/pull/358). 4,415 tests pass. T0 with sections off, 20 seeds each on the Old Delve solo, a progressed party of four and `uf_ready`, matches the wave branch in every state hash.
- 2026-12-22: A fresh-context Claude review found no blocker. Fixed from it: the Codex named the wrong sources for exclusives, the exclusive roll didn't get the sibling floors (`SectionDraft.siblings`, needed once routes fork), and a weak test. The orchestrating session checked the fixes; there was no second review round.
- 2026-12-22: "Weapon or armor" rules out named rings and amulets, so Pickwright's Eye, Flueglass and Hushcord never come from the chest. The Codex says "guarded strongroom chest" rather than naming the section.
- 2026-12-22: For the balance item (ETH-299): in 10-seed runs on the Old Delve every party that went in reached the chest and nobody died inside, a fresh solo adventurer included. The Underfold was not measured.
