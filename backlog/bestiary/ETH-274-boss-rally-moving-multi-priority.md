---
id: ETH-274
title: "Fix Rally on bosses standoff tracking, multi-boss splits, and rule priority"
type: bug
status: idea
priority: P2
milestone: M5.4.1
epic: bestiary
size: M
depends_on: [ETH-238]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Keep Rally on bosses working against moving foes, multiple simultaneous rally foes, and ranged/caster/rush rules.

## Why
Three interacting issues break `tactic.rally` (`src/sim/combat/rally.ts`, `src/sim/ai/engine.ts`) in real runs: (1) `rally.point` is frozen when a rally begins while `inPlace` requires `distance(member, foe) >= RALLY_STANDOFF` (7), so an advancing foe (`BASE_SIGHT_RADIUS = 8`) makes `'engaged'` impossible and stalls the party at `point`; (2) `updateRally` picks the closest `isRallyFoe` before checking if a peer already has an active `rally.boss`, splitting the party between two rally points when two bosses/tier-2+ elites are visible; and (3) `RALLY_AFTER` places `act.rally` below `act.cast_ability`, `act.shoot`, and `act.rush_caster`, so members solo-engage instead of holding back together.

## Acceptance criteria
- [ ] Recompute `rally.point` (or engage/resolve) when the tracked foe advances within `RALLY_STANDOFF` of `rally.point`.
- [ ] Adopt any peer's live active `rally.boss`, `since`, and `point` before scanning `visibleEnemies` for a new rally target.
- [ ] Order `act.rally` ahead of `act.rush_caster`, `act.shoot`, and offensive `act.cast_ability` (keeping urgent survival rules above it), and add tests with real moving foes without `act.wait` stubs.

## Notes
Source: PR #224 (`ETH-238`, findings `S8-03`, `S8-04`, `S8-05`).
- Files: `src/sim/combat/rally.ts:41-73, 118-164, 208-230`, `src/sim/ai/engine.ts:94-121, 162, 303-307`, `src/sim/stats/statIds.ts:94`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
