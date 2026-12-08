---
id: ETH-229
title: Dungeon strata - themed bands of 3-4 floors, each ending in a mini-boss floor
type: feature
status: idea
priority: P1
milestone: M5
epic: dungeon-gen
size: M
depends_on: [ETH-133]
created: 2026-12-08
updated: 2026-12-08
---

## Summary
A dungeon becomes an ordered list of **strata**: themed bands of 3–4 floors each. A stratum has a theme (monster families and ecology weights, floor type, name and flavor text). Its last floor holds a slot for the stratum's mini-boss, which guards the stairs down. The Old Delve becomes 3 strata, about 9–11 floors.

## Why
Nate (2026-12-08): floor themes should span 3–4 floors, and the last floor of each theme should have a mini-boss that fits it. Strata give the dungeon a shape the player can feel: a new stratum looks and fights differently, and its mini-boss is a peak before the next one. They are also the frame for the second dungeon (M5.5, ETH-230). This replaces "a mini-boss every 3 floors (default)" in `CLAUDE.md` §6.

## Acceptance criteria
- [ ] `DungeonDef` lists strata. Each stratum has a theme id, a length range (3–4 by default), an ecology (families and tag weights, the existing `DungeonEcology`), a floor type, and an optional mini-boss slot. Validated at load time.
- [ ] Each stratum's length is rolled from the run seed. The dungeon's depth is the sum, and it stays hidden as today (`docs/DIFFICULTY_PHILOSOPHY.md` §5). The Danger curve runs across the whole dungeon, not per stratum.
- [ ] The last floor of each stratum calls a mini-boss placement hook near the stairs down. ETH-041 and ETH-052 fill it; until then the slot is empty, or holds the floor's strongest template.
- [ ] Entering a new stratum logs a line with its name and shows it in the HUD floor readout ("Floor 5 · The Flooded Galleries"). Each stratum has a Codex entry, filled in on discovery.
- [ ] The Old Delve becomes 3 strata (about 9–11 floors, Nate 2026-12-08). Until ETH-042 adds the themes' own monster families, the three strata split today's ecology by Danger band.
- [ ] The return trip, surge and out-of-depth spawns still work across strata. Content validation (ETH-143 reachability) counts a monster as reachable if any stratum can spawn it.
- [ ] Sim tests: seeded stratum lengths, depth hidden from the UI snapshot, the mini-boss hook fires on each last floor. Smoke run on the new Old Delve shape. T0 can't match main, because depth changes by design: record the T1 shift instead (50 seeds).

## Notes
- The themes' names and monster mixes for the Old Delve go on the M5 design page (`docs/design/m5-foes.html`) for Nate before ETH-042 builds them.
- The Danger curve (`start + (depth - 1) * perFloor`) stays as it is. Spreading it over 9–11 floors instead of 6–10 makes the bottom floors harder, which is the direction ETH-146 asks for.

## Log
- 2026-12-08: Created in M5 planning from Nate's feedback (themes span 3–4 floors, with a themed mini-boss on the last floor).
