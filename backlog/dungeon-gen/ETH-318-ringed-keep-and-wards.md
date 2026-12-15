---
id: ETH-318
title: Ringed keep with gates, and cell wards, for fortress floors
type: feature
status: idea
priority: P3
milestone: later
epic: dungeon-gen
size: M
depends_on: [ETH-250]
created: 2026-12-14
updated: 2026-12-14
---

## Summary
Two layout additions for the fortress floor types from ETH-250: the central keep gets its own ring wall with gates, and the small cells are grouped into wards (3 or 4 cells around a shared antechamber).

## Why
`CLAUDE.md` section 6 (floor variety). ETH-250 ships the keep as a plain central hall and the cells as uniform small rooms. A ringed keep makes the stairs a place the party has to break into, and wards make the Hollow Court and the Ash Kilns read as built places rather than a grid of cells.

## Acceptance criteria
- [ ] Ringed keep: a wall ring around the keep hall with 1 to 3 gates, as data knobs on the fortress floor defs (ring on or off, gate count). The keep stays reachable on every seed.
- [ ] Wards: cells clustered in groups of 3 or 4 around a shared antechamber, as data knobs (ward size, share of cells in wards).
- [ ] Decided in the spec: whether a gate can be locked and opened by a lever or a key item found in a cell (the "find the foreman's key" beat for the Ash Kilns). A locked gate needs new mechanics (keys, levers, the AI fetching a key) and may become its own item.
- [ ] Exploration, doors, stuck detection and group engagement still work (smoke run per fortress type shows no new stuck or turn-cap runs).
- [ ] Codex and tooltip text for gates; a log line if gates do anything new.
- [ ] Sim tests on fixed seeds; the Old Delve unchanged (T0).

## Notes
- Pitched by the ETH-250 spec agent ("gated keep" and "wards"); Nate liked the ringed keep with wards (2026-12-14).
- Natural homes: the Ash Kilns (ETH-139, Wave 4) and the Hollow Court (ETH-253, Wave 6), both fortress floors. Milestone open: could join M5.5 before those waves, or wait for later.

## Log
- 2026-12-14: Created as an idea at Nate's request, from the ETH-250 spec pitches.
