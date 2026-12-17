---
id: ETH-139
title: "Stratum 3: The Ash Kilns (fortress, Danger 7 to 11)"
type: content
status: in-progress
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-250, ETH-254]
created: 2026-11-23
updated: 2026-12-17
---

## Summary
Stratum 3 of The Underfold, **The Ash Kilns** (fortress (`floor.fortress`, 88x44), floors 7 to 11, Danger 7 to 11): smelting cells joined by iron doors, the first place where armor matters in cramped rooms, built from Delvers, Constructs and Giants. Replaces the old "dungeon variant" placeholder; its depth, Danger and unlock come from ETH-230. Monsters: Kiln-stoker (`N`, tanky brute) and Cinder-flue (`O`, Gout of cinders area burn). Mini-boss: Kilnmaster Orsolt (`D`, hits very hard, emboldened while any flue lives; guard 2 flues, 1 to 2 stokers, 1 clinker automaton).

## Why
Part of the second dungeon (ETH-230); the page [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html) (approved 2026-12-10) holds its families, stat sketches, Codex hints and guard. `docs/DIFFICULTY_PHILOSOPHY.md` section 8 sets the stat benchmarks.

## Acceptance criteria
- [ ] The stratum def replaces the placeholder in `dungeon.underfold`: floor type fortress (`floor.fortress`, 88x44), floors 7 to 11, Danger 7 to 11, ecology (family keys in `allowTags`, edge spawns at 0.3) and the lengths on the page.
- [ ] The new monsters, with hint, description and Codex text, are built on the ability engine where the page gives an ability, and use the glyphs on the page. Names and lore are clean-room.
- [ ] The mini-boss with its guard and lesson from the page, carrying tier 3 loot, with the boss mark (ETH-254) and a Codex entry.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).
- Stratum 3 of 7. Page label "231c". Needs the fortress (ETH-250).
- Edge spawn (ETH-140, Nate 2026-12-15): when `kiln_stoker` lands here, add it to the Salt Catacombs ecology (`STRATUM_SALT_CATACOMBS` in `src/content/underfoldStrata.ts`: `allowTags` and `tagWeights` 0.3), as the design page lists it as an edge spawn from above.

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
- 2026-12-10: Re-scoped to stratum 3 of The Underfold by the M5.5 split with Nate; was an old dungeon-variant placeholder.
- 2026-12-15: Replanned to M5.5 Wave 8 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 10, was Wave 8 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 10 (branch `eth-139-ash-kilns` from `m55-wave-10`).
