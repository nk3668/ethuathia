---
id: ETH-230
title: The second dungeon - 20 to 25 floors of new themes, unlocked by the first Old Delve victory
type: feature
status: idea
priority: P1
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-229, ETH-231, ETH-232]
created: 2026-12-08
updated: 2026-12-09
---

## Summary
A second, much harder dungeon of 6–7 strata (about 20–25 floors, hidden as usual). All its themes are its own, none shared with the Old Delve. Floors 1–10 scale like the Old Delve; below that, harder themes bring new monsters (ETH-231).

## Why
Nate (2026-12-08): two dungeons, the first easier (about 10 floors) and the second about 20–25 floors and much harder. It gives players who have outgrown the Old Delve somewhere to go that pays for the risk (`CLAUDE.md` §1 "Risk is a choice").

## Acceptance criteria
- [ ] A clean-room `DungeonDef` (name, description, hint, Codex) with 6–7 strata. Their themes include the four placeholders ETH-137 to ETH-140, plus 2–3 more set on the M5.5 design page.
- [ ] Unlocked by the first Old Delve victory (Nate, 2026-12-08). The unlock moves to the Cartographer once that building exists (ETH-174). The Prepare screen's dungeon picker offers it once unlocked, with its depth range and danger described.
- [ ] **Long runs work:** the relic sits on the bottom floor, so check the run length, turn caps, `FLOOR_TURN_CAP`, the return-trip surge over 20+ floors, level growth past floor 10, and currency per hour. Adjust caps where a run can't finish in reasonable time; anything that changes difficulty is for ETH-166.
- [ ] Rewards scale with depth (Renown already does; see ETH-141 for contract rewards).
- [ ] Smoke runs at party 1 and 4 on the new dungeon; the Old Delve is unchanged (T0 matches).

## Notes
- Open for the M5.5 design page: whether Delve contracts (ETH-027) suit this dungeon better than the relic, and whether the time-away simulation (ETH-128) needs a per-run time budget for long runs.

## Log
- 2026-12-08: Created in M5 planning with Nate (M5.5 split agreed).
- 2026-12-09: No longer depends on ETH-166: Nate moved that capstone to the end of M5.* (merged with ETH-233), so this dungeon is built on the untuned Old Delve and both are balanced together in ETH-166.
