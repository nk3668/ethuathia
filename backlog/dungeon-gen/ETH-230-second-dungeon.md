---
id: ETH-230
title: The second dungeon skeleton - The Underfold on placeholder strata, unlock, picker, per-stratum encounters and area-scaled turn cap
type: feature
status: ready
priority: P1
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-229]
created: 2026-12-08
updated: 2026-12-10
---

## Summary
The first half of the second dungeon, **The Underfold** (21 to 25 floors, hidden): a `DungeonDef` with seven placeholder strata on `floor.halls` using existing monsters, unlocked by the first Old Delve victory, offered in a dungeon picker, with a per-stratum `encounters` override, an area-scaled floor turn cap, a `--dungeon` option for `npm run sim`, and a first long-run report. The real themes, floor types and monsters arrive in later items; the long-run close-out is ETH-248.

## Why
Nate (2026-12-08): two dungeons, the first easier (about 10 floors) and the second about 20 to 25 floors and much harder. Building the skeleton first (design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10)) shows cap and surge problems seven waves before the capstone and gives every theme item a place to plug in (`CLAUDE.md` section 1, "Risk is a choice").

## Acceptance criteria
- [ ] A clean-room `DungeonDef` `dungeon.underfold` (name, description, hint, Codex) with seven placeholder strata on `floor.halls`, ecologies built from existing monster families, lengths 3 to 4 summing to 21 to 25, Danger start 1 and +1 per floor. Stratum ids and theme names match the page so the theme items replace them in place.
- [ ] Unlocked by the first Old Delve victory (a milestone); the Cartographer takes the unlock over later (ETH-174). The Prepare screen's dungeon picker lists it once unlocked, with its depth range and a Danger note.
- [ ] `StratumDef.encounters`: an optional partial encounter profile merged over the dungeon's and read where the encounter code reads the dungeon's profile today.
- [ ] Area-scaled floor turn cap (1,000 x floor area / 2,048, rounded to 100); `floorCapPercent` still applies on top. The Old Delve's cap is unchanged.
- [ ] `npm run sim -- --dungeon <id>` runs a chosen dungeon.
- [ ] A first long-run report (party 1 and 4) recorded in the Log: turns per floor and per run, caps hit, return-trip wipe share, level by floor, currency per hour, harness speed.
- [ ] The Old Delve is unchanged (T0 identity, 20 seeds, 0 hash diffs); a short smoke run on the Underfold.

## Notes
- The ETH-231 and ETH-232 dependencies were removed (2026-12-10): the skeleton uses halls and existing monsters, so it can go first.
- Anything that changes difficulty is for ETH-166; this item only reports and raises caps where a run cannot finish.
- Whether the time-away simulation (ETH-128) needs a per-run time budget for long runs: only record how long a headless run takes.

## Log
- 2026-12-08: Created in M5 planning with Nate (M5.5 split agreed).
- 2026-12-09: No longer depends on ETH-166: Nate moved that capstone to the end of M5.* (merged with ETH-233), so this dungeon is built on the untuned Old Delve and both are balanced together in ETH-166.
- 2026-12-10: Re-scoped to the skeleton ("230a" on the design page) by the M5.5 split with Nate. The long-run close-out moved to ETH-248, the deep bestiary to the per-stratum items; dependencies reduced to ETH-229.
