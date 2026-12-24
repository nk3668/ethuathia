---
id: ETH-297
title: Build route forks with a final choice and one way home
type: feature
status: idea
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-166, ETH-302, ETH-377]
created: 2026-12-14
updated: 2026-12-24
---

## Summary
Let a dungeon fork into two strata and rejoin: the graph, the two staircases, the final choice and the way home.

## Why
Give a party a meaningful choice of routes through the dungeon while preserving a complete round trip. The approved design is `docs/design/m57-route-forks.html` (ETH-377).

## Acceptance criteria
- [ ] A middle stratum may name an alternate. The run then has both branches between the mini-boss floor above and the first floor of the stratum below, at the same depths. Content validation enforces the placement rules on the page.
- [ ] The fork floor has two staircases down in one room. When the first member takes one, the choice is recorded, the other collapses, and every member uses the chosen one, fleeing members included.
- [ ] The rejoin floor's one working staircase up leads to the branch taken. Retreat, the return surge, respawns and "deepest floor" follow the party's route. The branch not taken is never built.
- [ ] Contract items, Reaches, caches, exclusive artifacts, rare uniques and Lost Charts follow "What sits on a branch" on the page, with today's odds.
- [ ] Every row of the page's "Straight-line assumptions" tables is handled, or moved to a named item.
- [ ] A simple fixed choice (the usual stratum) stands in until ETH-298. Rematch and a mid-run save and load reproduce the route. `STATE_VERSION` is bumped with a migration, and older runs keep their straight line.
- [ ] Forks are off in live runs. With forks off, 20 seeds match today's runs exactly. Tests cover both routes of a hand-built dungeon, split parties and hidden information.

## Notes
Wave 1, alone: it touches state, saves and AI (peer review: High). About 60 files use main-line floor ids, most of them tests, so keep `d<depth>` ids for the main line. Route types and signs are ETH-413.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Dependencies reviewed: also depends on ETH-302 (section placement must respect forks).
- 2026-12-22: Moved to M5.7 (Nate) with ETH-298. Needs an approved design first (ETH-377). The sim assumes a straight line of floors, so expect to resize and probably split this at the spec.
- 2026-12-24: Rewritten to the design Nate approved in ETH-377. Route types split off as ETH-413. Wave 1.
