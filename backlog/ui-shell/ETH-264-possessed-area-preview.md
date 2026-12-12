---
id: ETH-264
title: Match possessed area previews to eligible spell targets
type: bug
status: idea
priority: P2
milestone: M5.4.1
epic: ui-shell
size: M
depends_on: [ETH-206, ETH-097]
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Show the targets a possessed adventurer’s area spell will actually affect.

## Why
With only a sleeping enemy inside Taunt’s radius, the preview allows confirmation and lists one target. The simulation finds zero eligible targets and rejects the cast.

## Acceptance criteria
- [ ] For Taunt with only sleepers nearby, match the simulation’s rejection and give a clear reason.
- [ ] Compare preview and resolution for mixed awake and sleeping groups, including enemy-centered splash and caster sight limits.
- [ ] Preserve valid direct targeting of sleepers and distinguish persistent zone placement from immediate area effects.

## Notes
The review covered PRs #188, #220 and reproduced this on `m54` at `ddc6f08`. Start with [src/ui/input/targetEval.ts](../../src/ui/input/targetEval.ts).

How should the preview explain an excluded sleeper when it is the only foe in range?

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 2 (ETH-263 and ETH-264).
