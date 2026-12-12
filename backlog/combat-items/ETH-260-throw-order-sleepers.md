---
id: ETH-260
title: Match throw-order hints to awake targets
type: bug
status: ready
assignee: codex
priority: P3
milestone: M5.4
epic: combat-items
size: S
depends_on: [ETH-246, ETH-097]
created: 2026-12-11
updated: 2026-12-11
---

## Summary
Make the pack hint reflect whether an autonomous throw order has an eligible target.

## Why
With only a sleeping monster in sight, the hint omits the wait message even though nearestThrowTarget excludes sleepers.

## Acceptance criteria
- [ ] Show the hold message when the only visible in-range enemy sleeps.
- [ ] When an awake enemy enters range, the hint reflects immediate eligibility even if a sleeper is closer.
- [ ] Test actor-specific sight and range against the simulation decision. Preserve manual targeting while possessed.

## Notes
Compare enemyInThrowSight in src/ui/input/targetSight.ts with nearestThrowTarget in src/sim/ai/throwOrder.ts and visibleEnemies in src/sim/combat/rules.ts.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 3 on m54 (ETH-260). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
