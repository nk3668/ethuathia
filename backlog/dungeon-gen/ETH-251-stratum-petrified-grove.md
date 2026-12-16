---
id: ETH-251
title: "Stratum 5: The Petrified Grove (vast caves, Danger 13 to 17)"
type: content
status: idea
priority: P2
milestone: M5.5
epic: dungeon-gen
size: L
depends_on: [ETH-230, ETH-232, ETH-140, ETH-254]
created: 2026-12-10
updated: 2026-12-15
---

## Summary
Stratum 5 of The Underfold, **The Petrified Grove**: `floor.caves_vast` (100x50), floors 13 to 17, Danger 13 to 17; new families Rootkin and Sapfeeders. Monsters: Heartwood sentry (`Y`), Barkreaver (`R`), Thornsower (`j`, Sow thornseed ground patch), Pollen-mites (`μ`). Mini-boss: Old Ironbole (`Y`, regenerates until burned; guard 2 barkreavers, 2 thornsowers). Deep encounter profile: budget 1.8.

## Why
Part of the second dungeon (ETH-230); families, stat sketches, Codex hints and the guard are on [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html).

## Acceptance criteria
- [ ] The stratum def replaces the placeholder in `dungeon.underfold` with the floor type, ecology, edge spawns (grave-sexton above, anvil crab below) and encounter profile from the page.
- [ ] Four new monsters with hint, description and Codex text, on the ability engine where the page gives an ability; the mini-boss with tier 3 loot and the boss mark.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Page label "231e". Size L: split (monsters and boss) or confirm size M before starting, then set `ready`. Depends on ETH-140 for the edge-spawn monsters.
- Edge spawn (ETH-140, Nate 2026-12-15): when `barkreaver` lands here, add it to the Salt Catacombs ecology (`STRATUM_SALT_CATACOMBS` in `src/content/underfoldStrata.ts`: `allowTags` and `tagWeights` 0.3), as the design page lists it as an edge spawn from below.

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
- 2026-12-14: Nate reserved Greek μ for Pollen-mites in ETH-254. Lowercase z means asleep.
- 2026-12-15: Replanned to M5.5 Wave 4 (waves now hold two items that build in parallel; Nate).
