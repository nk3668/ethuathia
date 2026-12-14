---
id: ETH-232
title: Caves floor type - cellular-automata caves in two sizes
type: feature
status: ready
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
assignee: codex
depends_on: [ETH-006, ETH-229]
created: 2026-12-08
updated: 2026-12-14
---

## Summary
Add `floor.caves` (72x36) and `floor.caves_vast` (100x50) built from a new `gen.cave` GenStep: random fill, cellular-automata smoothing, keep the largest region, carve loop links, publish pockets as rooms. Used by the Mycelial Warren and the Petrified Grove.

## Why
`CLAUDE.md` section 6 (floor variety). Every floor is `floor.halls` today, so a theme only changes the monsters. Design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10). Flooded halls and the fortress are ETH-249 and ETH-250.

## Acceptance criteria
- [ ] `gen.cave` and the two floor defs are data in `src/content/floors.ts`, validated at load time, always connected; stairs on the two farthest ends by walking distance; no doors.
- [ ] Pockets (flood-filled regions of 30 to 120 tiles) are published as rooms so threat-budget encounters, patrols and group engagement keep working.
- [ ] Knobs exposed as data so a stratum can tune its cave: initial wall share, smoothing passes (openness), minimum pocket size, loop links and pocket count target.
- [ ] Exploration and stuck detection work: a smoke run on each size shows no new stuck or turn-cap runs. Check the map canvas fit at 100 columns.
- [ ] Sim tests on fixed seeds; the Old Delve is unchanged (T0).

## Notes
- 2026-12-10 split: this item is "232a" on the page; the flooded halls ("232b") are ETH-249 and the fortress and wide halls ("232c") are ETH-250.

## Log
- 2026-12-08: Created in M5 planning with Nate (M5.5).
- 2026-12-10: Re-scoped to caves only by the M5.5 split with Nate (flooded halls and fortress/wide halls became ETH-249 and ETH-250). Title, summary and acceptance criteria rewritten.
