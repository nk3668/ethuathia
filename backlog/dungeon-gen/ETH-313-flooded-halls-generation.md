---
id: ETH-313
title: Flooded halls generation - gen.flood and the two flooded floor types
type: feature
status: ready
priority: P2
milestone: M5.5
epic: dungeon-gen
size: M
depends_on: [ETH-249]
created: 2026-12-14
updated: 2026-12-14
---

## Summary
Add `gen.flood` and the floors `floor.flooded` (80x40, 15% water) and `floor.flooded_vast` (108x54, 35% water), built on the deep water terrain from ETH-249. Split from ETH-249.

## Why
The Drowned Cisterns (ETH-137) and the Black Fathoms (ETH-252) are flooded floors. Design: `docs/design/m55-deep.html` (approved 2026-12-10).

## Acceptance criteria
- [ ] `gen.flood` lays water blobs on hewn halls, keeps **some dry floor in every room**, and guarantees a **dry path always joins the stairs**; no items are placed on water. Knobs as data: room count and size, corridor windiness, water share, blob size, dry floor per room.
- [ ] `floor.flooded` and `floor.flooded_vast` defs, always connected; exploration and stuck detection work (smoke run per size shows no new stuck or turn-cap runs).
- [ ] Sim tests on fixed seeds; the Old Delve is unchanged (T0).

## Notes
- Page label "232b" (second half).

## Log
- 2026-12-14: Split from ETH-249 with Nate.
