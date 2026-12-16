---
id: ETH-137
title: "Stratum 2: The Drowned Cisterns (flooded halls, Danger 4 to 7)"
type: content
status: in-progress
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-230, ETH-313, ETH-314, ETH-254]
created: 2026-11-23
updated: 2026-12-16
---

## Summary
Stratum 2 of The Underfold, **The Drowned Cisterns** (flooded halls (`floor.flooded`, 80x40, 15% water), floors 4 to 7, Danger 4 to 7): cut stone under a slow black tide, with ranged spitters and things that swim, built from Bogkin, Vermin and Tunnel beasts. Replaces the old "dungeon variant" placeholder; its depth, Danger and unlock come from ETH-230. Monsters: Sluice-eel (`e`, fast swimmer) and Basin snapper (`u`, hits hard). Mini-boss: The Sump Matron (`T`, caster boss, Flood-burst area blast; guard 3 to 4 mire toads and 1 to 2 tarn spitters).

## Why
Part of the second dungeon (ETH-230); the page [`docs/design/m55-deep.html`](../../docs/design/m55-deep.html) (approved 2026-12-10) holds its families, stat sketches, Codex hints and guard. `docs/DIFFICULTY_PHILOSOPHY.md` section 8 sets the stat benchmarks.

## Acceptance criteria
- [ ] The stratum def replaces the placeholder in `dungeon.underfold`: floor type flooded halls (`floor.flooded`, 80x40, 15% water), floors 4 to 7, Danger 4 to 7, ecology (family keys in `allowTags`, edge spawns at 0.3) and the lengths on the page.
- [ ] The new monsters, with hint, description and Codex text, are built on the ability engine where the page gives an ability, and use the glyphs on the page. Names and lore are clean-room.
- [ ] The mini-boss with its guard and lesson from the page, carrying tier 3 loot, with the boss mark (ETH-254) and a Codex entry.
- [ ] Content validation passes, every def is reachable (ETH-143) and the section 11.6 guards hold; sim test on a fixed seed with a hand-built map for any new behavior.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- Design note (ETH-314 review): act.tether_wander sends a swimmer pulled outside its room back to Floor-only goals, so swimmers leave the water after a chase. Keep in mind when tuning this stratum's water encounters.
- ETH-314 limits this stratum's ecology to the Silt lamprey and Reedwhip by monster key (not the Floodborn family), so the Deepmaw (max Danger 21) cannot fill the return surge here.
- Sluice-eel stays distinct from the Floodborn (Nate, 2026-12-15, ETH-314 Q1 B): the eel is the pure-speed ripple with no status; the Silt lamprey (ETH-314, already in this stratum's ecology) is the bleeding latcher, and the Reedwhip the hobbling caster. Keep the eel as planned.
- Reachability (ETH-143): the check counts only a dungeon's own floors, not return-trip `depthShift` or out-of-depth boosts. With a second dungeon, decide whether those paths should count, so a monster reachable only through them is not flagged (or is, deliberately).
- All names, descriptions, and monsters must be 100% original (clean-room, `CLAUDE.md` §9).
- Stratum 2 of 7. Page label "231b". Needs flooded halls (ETH-249). The swimmer tag comes with ETH-249.
- ETH-313 (Nate, Q4 B, 2026-12-14) already points this stratum at `floor.flooded`, so the first acceptance item is half done: only the ecology, lengths and floor numbers are left. Until this item and ETH-314 land the stratum is unbalanced: monsters cannot spawn on water yet (`newMonster` rejects any non-Floor tile, `monsters.ts`), so swimmers need that widened or an edge placement rule.

- Mini-boss placement on flooded floors (ETH-313 review): `combat/miniBoss.ts` searches only dry tiles within `POST_RADIUS` (6) of the down stairs and silently stops when it runs out of tiles, so on a flooded floor a big guard may be cut short. Check the boss guard placement here (or raise `dryPerRoom` for the boss room, or widen the search).

## Log
- 2026-11-23: Created as a future themed dungeon placeholder leveraging ETH-133's extensible Danger schema.
- 2026-11-24: Added a note from the M1.5/M1.6 fan-out (Nate approved).
- 2026-11-24: Moved from M6 to M8 in the backlog reorganization by theme.
- 2026-12-08: M5 planning: now a stratum theme (3-4 floors with a themed mini-boss) in the second dungeon (ETH-230), not a dungeon of its own. Its depth, Danger and unlock come from ETH-230; this item keeps the theme, its floor look and its families (with ETH-231).
- 2026-12-10: Re-scoped to stratum 2 of The Underfold by the M5.5 split with Nate; was an old dungeon-variant placeholder.
- 2026-12-14: Now depends on ETH-313 (flooded floors, split from ETH-249) and ETH-314 (the Floodborn, which join this stratum's ecology).
- 2026-12-15: ETH-313 wired `floor.flooded` into this stratum now (Nate, Q4 B); the stratum is unbalanced until this item and ETH-314 land (monsters cannot spawn on water yet).
- 2026-12-15: Replanned to M5.5 Wave 5 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Started in M5.5 Wave 5 (lane B, branch eth-137-drowned-cisterns off m55-wave-5).
