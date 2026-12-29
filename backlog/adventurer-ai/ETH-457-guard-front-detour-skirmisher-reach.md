---
id: ETH-457
title: Align Guard the front mid-detour unseen-ally continuation with GUARD_HOLD_REACH
type: bug
status: ready
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-421]
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Align `frontAllies`/`frontOf` mid-detour unseen-ally continuation with `GUARD_HOLD_REACH` (2 tiles) so a skirmisher stepping back 1 tile does not prematurely abort a Tank's detour.

## Why
`act.hold_front` uses `GUARD_HOLD_REACH` (2 tiles) so skirmishers that strike and step back do not shake a Tank loose, but `frontAllies` and `frontOf` (`src/sim/combat/tacticRoles.ts:59-77`) still require strict adjacency (`distance <= 1` / `adjacentEnemies > 0`). On `LANE_AND_SHAFT`, if a skirmisher steps back 1 tile while a wall hides the ally mid-detour, the Tank aborts the detour, walks back toward exploration, and restarts once the ally is seen again.

## Acceptance criteria
- [ ] Align `frontAllies`/`frontOf` mid-detour continuation in `src/sim/combat/tacticRoles.ts` with `GUARD_HOLD_REACH` (2 tiles) when continuing an existing `act.guard_front` detour.
- [ ] Add a `LANE_AND_SHAFT` regression test where the foe steps back 1 tile mid-detour and verify the Tank completes the detour rather than turning back.

## Notes
Unseen allies still never start a new detour; this applies only to continuing an active `act.guard_front` detour.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #415 / #416, ETH-421).
- 2026-12-28: Planned for M6.1 wave 5, Claude's lane (Nate). Moved in from `later`. Nate approved the acceptance criteria as written; a new design question goes back to Nate.
