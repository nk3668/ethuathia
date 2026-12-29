---
id: ETH-445
title: Fix Hold the front corridor bounce with helpful zones, fire-vent swaps, and Feared allies
type: bug
status: in-progress
priority: P2
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-421]
created: 2026-12-26
updated: 2026-12-29
---

## Summary
Stop `act.hold_front` from bouncing with `act.seek_helpful_zone` (or `act.ambush` / `act.hunt_zone_owner`) in corridors, stop it swapping a fleeing ally onto a fire vent, and let it relieve a `status.feared` ally cowering at the front.

## Why
1. `FRONT_BEFORE` in `src/sim/ai/engine.ts:210` places `act.hold_front` below `act.seek_helpful_zone`, `act.ambush`, and `act.hunt_zone_owner`. A hurt Tank blocked behind an ally steps back into a helpful zone on turn 1, then `act.guard_front` (`own` rule) steps forward on turn 2 until hitting `STUCK_TURNS` (reproduced).
2. `ACT_HOLD_FRONT` (`src/sim/combat/tacticRoles.ts:196-200`) swaps with a fleeing ally without checking whether the Tank stands on a `FireVent` (or lethal hazard tile), scorching/killing the ally (reproduced).
3. `fleeingNow` ignores healthy `status.feared` allies cowering at the front, so the Tank waits behind them until stuck (reproduced).

## Acceptance criteria
- [ ] Prevent a hurt Tank holding behind an ally from bouncing between `act.seek_helpful_zone` (or `act.ambush` / `act.hunt_zone_owner`) and `act.guard_front` in a 1-tile corridor.
- [ ] In `ACT_HOLD_FRONT`, do not swap a fleeing ally onto a `FireVent` (or lethal hazard tile) where the Tank is standing.
- [ ] Relieve a `status.feared` ally cowering at the front (not just HP / `memory.fleeing` allies) when the Tank can safely swap past them.
- [ ] Add regression tests in `test/sim/guardHold.test.ts` for all three cases.

## Design (approved by Nate, 2026-12-29)

**Decision (Nate, 2026-12-29): heal in the zone first.**
- **Healing zone:** a Tank below `HELPFUL_ZONE_HP_PERCENT`, with an ally in the way and no short way round, goes to a healing zone in reach. It stays until its HP is back to that level or the zone ends, then steps up. `act.guard_front` yields for that long, which stops the bounce.
- **Relief comes first:** if the ally in the way is fleeing or feared and the Tank can swap safely, it takes their place rather than heal.
- **Other cases:** holding wins over a zone that helps but doesn't heal, `act.ambush` and `act.hunt_zone_owner`.
- **Swap safety:** no swap that puts the ally on a fire vent or lethal tile, or that puts the Tank into a damaging zone (`damagingZoneAt`, the first ETH-443 note).
- **Feared allies:** `status.feared` counts as needing relief, in the swap only. `fleeingNow` itself doesn't change, since many rules use it.
- **Second ETH-443 note:** add a test for the wait short of a damaging zone with no ally near the foe. If it shows a bug, file it rather than fix it.
- **Files:** `src/sim/combat/tacticRoles.ts`, `zoneAi.ts`, row order in `ai/engine.ts` only if needed (saved rule indexes must not move), help text, `test/sim/guardHold.test.ts`. It stays out of `threat.ts` and `roles.ts`, which are Codex's.

## Notes
Adjacent to [ETH-426](ETH-426-tank-swap-before-rush.md), which covers `act.rush_caster` preempting the swap.

From ETH-443 (read in the code, not reproduced):
- `act.hold_front` can still swap with a fleeing ally that stands in a damaging zone, which moves the Tank into it. `damagingZoneAt` in `zoneAi.ts` tests for one.
- `act.hold_front` now also waits short of a damaging zone, but only with an ally within `GUARD_HOLD_REACH` tiles of the foe. With none that near, the Tank falls through to later rules. Not tested.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #415 / #416, ETH-421).
- 2026-12-28: Planned for M6.1 wave 2, Claude's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Added two notes from ETH-443.
- 2026-12-29: Claimed by Claude for M6.1 wave 2, wave branch `m61-wave-2`, branch `eth-445-hold-front`, worktree `.claude/worktrees/eth-445`. Nate chose healing in the zone first over holding behind the ally.
