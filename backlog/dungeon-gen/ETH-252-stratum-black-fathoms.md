---
id: ETH-252
title: "Stratum 6: The Black Fathoms (vast flooded halls, Danger 16 to 21)"
type: content
status: idea
priority: P2
milestone: M5.5
epic: dungeon-gen
size: L
depends_on: [ETH-230, ETH-249, ETH-251, ETH-254]
created: 2026-12-10
updated: 2026-12-10
---

## Summary
Stratum 6 of The Underfold, **The Black Fathoms**: `floor.flooded_vast` (108x54), floors 16 to 21; new families Fathomkin and Tidewrights, all swimmers. Monsters: Anvil crab (`Q`), Needlefin school (`ξ`), Harpooner (`Ψ`), Trench-gulper (`Ω`), Dread-psalmist (`Φ`, Drowning dread fear). Mini-boss: The Tidemarshal (`Ψ`, hits very hard; guard 2 harpooners, 2 psalmists, 1 anvil crab). Deep encounter profile: budget 2.0.

## Why
Part of the second dungeon (ETH-230); see [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html).

## Acceptance criteria
- [ ] The stratum def replaces the placeholder in `dungeon.underfold` with the floor type, ecology, edge spawns (thornsower above, oathshield below) and encounter profile from the page.
- [ ] Five new monsters with hint, description and Codex text (the page's glyphs, Greek ones from ETH-254) and `status.feared` for Drowning dread; the mini-boss with tier 3 loot and the boss mark.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Page label "231f". Size L: split or confirm size M before starting, then set `ready`. Needs the Grove (ETH-251) for its edge spawns.

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
