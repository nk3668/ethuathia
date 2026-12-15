---
id: ETH-140
title: "Stratum 4: The Salt Catacombs (wide halls, Danger 10 to 14)"
type: content
status: idea
priority: P2
milestone: M5.5
epic: dungeon-gen
size: L
depends_on: [ETH-230, ETH-250, ETH-254]
created: 2026-11-23
updated: 2026-12-15
---

## Summary
Stratum 4 of The Underfold, **The Salt Catacombs** (wide halls (`floor.halls_wide`, 96x48), floors 10 to 14, Danger 10 to 14): the dead cured in brine and stacked in niches, with keepers who still walk the aisles. First deep stratum: it also brings the deep encounter profile (`StratumDef.encounters`, budget 1.6) and the new `status.salted`. Replaces the old "dungeon variant" placeholder; its depth, Danger and unlock come from ETH-230. Monsters: new families Saltbound and Sextons: Cured husk (`Z`), Brineveil (`v`, Salting), Grave-sexton (`Σ`), Thurifer (`a`, smothering censer). Mini-boss: The Reliquarian (`Z`, controller with Salting; guard 2 husks, 2 thurifers, 1 sexton).

## Why
Part of the second dungeon (ETH-230); the page [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html) (approved 2026-12-10) holds its families, stat sketches, Codex hints and guard. `docs/DIFFICULTY_PHILOSOPHY.md` section 8 sets the stat benchmarks.

## Acceptance criteria
- [ ] The stratum def replaces the placeholder in `dungeon.underfold`: floor type wide halls (`floor.halls_wide`, 96x48), floors 10 to 14, Danger 10 to 14, ecology (family keys in `allowTags`, edge spawns at 0.3) and the lengths on the page.
- [ ] The new monsters, with hint, description and Codex text, are built on the ability engine where the page gives an ability, and use the glyphs on the page. Names and lore are clean-room.
- [ ] The mini-boss with its guard and lesson from the page, carrying tier 3 loot, with the boss mark (ETH-254) and a Codex entry.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).
- Stratum 4 of 7. Page label "231d". Size L (four monsters, a new status and the deep profile): before starting, split it or confirm size M, then set `ready`. Uses the new glyph `Σ` (ETH-254).

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
- 2026-12-10: Re-scoped to stratum 4 of The Underfold by the M5.5 split with Nate; was an old dungeon-variant placeholder. Status idea because of size L.
- 2026-12-15: Replanned to M5.5 Wave 3 (waves now hold two items that build in parallel; Nate).
