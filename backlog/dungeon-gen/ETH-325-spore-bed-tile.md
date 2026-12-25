---
id: ETH-325
title: Spore beds - a slowing fungal floor tile for the Mycelial Warren
type: feature
status: idea
priority: P3
milestone: M6
epic: dungeon-gen
size: S
depends_on: [ETH-046, ETH-138]
created: 2026-12-16
updated: 2026-12-25
---

## Summary
A "spore bed" floor tile in the Mycelial Warren (Underfold stratum 1): soft fungal ground that costs extra movement (like deep water's movement cost, ETH-249) and may puff a short, mild status on whoever crosses it. It makes the page's "the floor gives under your boots" true in play.

## Why
Pitched by the ETH-138 spec agent (Wave 6); Nate liked it (2026-12-16) and wants it grouped with traps in a traps milestone. Terrain the player can plan around fits CLAUDE.md §1 (readable, risk is a choice) and the trap work in ETH-046.

## Acceptance criteria
- [ ] A terrain def with movement cost, glyph and colour (not colour alone), placed by Warren generation; the Old Delve is unchanged (T0).
- [ ] Pathing weighs the cost, and the AI avoids beds when a cheap detour exists.
- [ ] Hover tooltip, Codex entry and a log line when someone stumbles through one.
- [ ] Sim test on a hand-built map.

## Notes
- Shares placement and "known hazard" pathing with ETH-046 traps, so build it in the same milestone.

## Log
- 2026-12-16: Created from an ETH-138 spec pitch (Nate approved).
- 2026-12-25: Nate kept traps in M6, so this stays with them. M6 wave 5, beside ETH-030 (Nate approved the wave plan).
