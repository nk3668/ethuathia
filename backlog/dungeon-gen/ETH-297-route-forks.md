---
id: ETH-297
title: Generate route forks with reliable return paths
type: feature
status: idea
priority: P2
milestone: M5.7
epic: dungeon-gen
size: M
depends_on: [ETH-166, ETH-302, ETH-377]
created: 2026-12-14
updated: 2026-12-22
---

## Summary
Generate route forks with reliable return paths.

## Why
Give a party a meaningful choice of routes through the dungeon while preserving a complete round trip.

## Acceptance criteria
- [ ] Agree a first fork and reunion layout with distinct risks and rewards. Keep mandatory objectives, boss progression and the return path reachable from either choice.
- [ ] Derive branches from the run seed. Reproduce the chosen route on reload and Rematch with the same choices. Keep unrevealed branches hidden.
- [ ] Provide a deterministic idle default. Exercise descent, retreat, ascent, surge and auto-restart on both paths. Keep the one-per-type section limit across the dungeon.

## Notes
See the M5.7 plan in [the index](../INDEX.md). Details remain open for spec review.

## Log
- 2026-12-14: Added during Nate's M5.5 scope review.
- 2026-12-14: Dependencies reviewed: also depends on ETH-302 (section placement must respect forks).
- 2026-12-22: Moved to M5.7 (Nate) with ETH-298. Needs an approved design first (ETH-377). The sim assumes a straight line of floors, so expect to resize and probably split this at the spec.
