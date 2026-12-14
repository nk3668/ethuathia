---
id: ETH-250
title: Fortress and wide halls floor types
type: content
status: ready
priority: P2
milestone: M5.5
epic: dungeon-gen
size: S
assignee: codex
depends_on: [ETH-006, ETH-229]
created: 2026-12-10
updated: 2026-12-14
---

## Summary
Add `floor.fortress` (88x44), `floor.fortress_vast` (112x56) and `floor.halls_wide` (96x48), mostly data on the existing GenStep pipeline.

## Why
`CLAUDE.md` section 6. Design: the M5.5 design page (`docs/design/m55-deep.html`, approved by Nate 2026-12-10). Used by the Ash Kilns, the Hollow Court and the Salt Catacombs.

## Acceptance criteria
- [ ] Fortress: many small rooms (3x3 to 6x5) packed tight with thick walls, short corridors and a door on nearly every mouth (90%, mostly closed), an optional central keep holding the stairs; the room cap raised if needed. Wide halls: the halls steps with 22 rooms and extra caches along the corridors (burial niches).
- [ ] Knobs as data: room count and size range, wall thickness, door chance and closed share, keep on or off, cache count.
- [ ] Always connected; exploration, doors and stuck detection work (smoke run per type shows no new stuck or turn-cap runs); group engagement still behaves in small rooms.
- [ ] Sim tests on fixed seeds; the Old Delve is unchanged (T0).

## Notes
- Page label "232c".

## Log
- 2026-12-10: Created in the M5.5 split of the second dungeon page with Nate.
