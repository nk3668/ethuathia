---
id: ETH-069
title: Gravestones and heirlooms in the dungeon
type: feature
status: idea
priority: P2
milestone: M7
epic: lineage
size: M
depends_on: [ETH-068, ETH-058, ETH-043, ETH-116, ETH-118, ETH-119, ETH-122, ETH-482]
created: 2026-11-17
updated: 2027-01-01
---

## Summary
A fallen adventurer's grave appears on the floor where they died in later runs, holding their heirloom (best item).

## Why
See `CLAUDE.md` §7 (Gravestones). ETH-051 and ETH-032 build on it.

## Acceptance criteria
- [ ] Graveyard entries record the dungeon depth and heirloom item instance
- [ ] A gen step places graves (feature) on matching depths, a capped number per floor, seeded
- [ ] Interacting with a grave takes the heirloom; the Ossuary slot count limits how many graves hold one
- [ ] Map glyph, inspect tooltip, Codex and log text
- [ ] Hand-map sim tests for placement and taking the heirloom

## Notes
Acceptance criteria to be refined against the real code before starting (planning gate). Ghosts stay out of scope.

## Log
- 2026-11-17: Created as part of the backlog fan-out plan.
- 2026-11-19: Added ETH-116 (dungeon encounters), ETH-118 (item properties), ETH-119 (adventurer records), ETH-122 (seeded text generator) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M5 to M7 in the backlog reorganization by theme.
- 2027-01-01: M7 planning with Nate. Wave 2, Claude lane. This item ships a base number of heirlooms kept; the Ossuary (ETH-483) raises it.
- 2027-01-01: Nate: a recovered heirloom belongs to its finder until they die (it goes to their grave) or retire (they pass it on). One each. Full rules on the [design page](../../docs/design/m7-lineage.html).
