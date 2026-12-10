---
id: ETH-249
title: Flooded halls floor type and deep water terrain
type: feature
status: idea
priority: P2
milestone: M5.5
epic: dungeon-gen
size: L
depends_on: [ETH-006, ETH-229]
created: 2026-12-10
updated: 2026-12-10
---

## Summary
Add `terrain.deep_water`, the swimmer tag, `gen.flood` and the floors `floor.flooded` (80x40, 15% water) and `floor.flooded_vast` (108x54, 35% water). Used by the Drowned Cisterns and the Black Fathoms.

## Why
`CLAUDE.md` section 6. Design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10); Decision 2: deep water slows movement only.

## Acceptance criteria
- [ ] `terrain.deep_water` (state terrain code 2, so old saves need no migration): walkable, a move into it costs double energy, no drowning and no item loss, does not block sight or shots. Glyph `≈` in `#2f6fb0` (check the font covers it; see ETH-254), tooltip, Codex text, a log line on first wade, and an entry in `docs/VISUAL-DESIGN.md`.
- [ ] Swimmer-tagged monsters ignore the cost; goal maps cost deep water at 3 (routes prefer dry ground), and fleeing counts it.
- [ ] `gen.flood` lays water blobs on hewn halls, keeps **some dry floor in every room**, and guarantees a **dry path always joins the stairs**; no items are placed on water. Knobs as data: room count and size, corridor windiness, water share, blob size, dry floor per room.
- [ ] `floor.flooded` and `floor.flooded_vast` defs, always connected; exploration and stuck detection work (smoke run per size shows no new stuck or turn-cap runs).
- [ ] Sim tests on fixed seeds; the Old Delve is unchanged (T0).

## Notes
- Size L: the terrain and movement change can be split from the generation step before starting; then set `ready`.
- Page label "232b".

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
