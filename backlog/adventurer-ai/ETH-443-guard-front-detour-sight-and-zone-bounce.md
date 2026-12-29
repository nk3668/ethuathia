---
id: ETH-443
title: Fix Guard the front detour pathing, live-LOS leak, and damaging-zone bounce
type: bug
status: in-progress
priority: P1
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-421]
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Fix three `act.guard_front` detour bugs introduced in ETH-421: `keepsInSight` ignoring tile costs/doorways, `keepsInSight` reading live LOS instead of `FloorMemory`, and `wayRound` inflating its detour budget on hazards and bouncing with `act.leave_zone`.

## Why
In `src/sim/combat/tacticRoles.ts:116-150`:
1. `keepsInSight` walks raw `map.get` without `paths` costs or doorway rules, diverging from `followMap` (`stepToward`). Reproduced: a `FireVent` on a short south lane tricks `keepsInSight` while `followMap` walks the Tank into a blind north lane, reintroducing silent circling.
2. `keepsInSight` calls live `canSee(state, ...)`, which peeks at live unseen walls/doors on mapped floors (e.g., Collapsed Survey) and falsely rejects valid detours through closed doors.
3. `wayRound` computes `direct + GUARD_DETOUR_MAX` using hazard-weighted costs (+12/+40), allowing long detours when an ally stands on a hazard, and `act.guard_front` (`own` rule) steps into damaging ground zones only for `act.leave_zone` to step right back out in a 10-turn loop (reproduced).

## Acceptance criteria
- [ ] Make `keepsInSight` trace `pathAlong(paths, map, actor.pos)` (respecting tile costs and doorway restrictions) instead of raw `map.get`.
- [ ] Replace live `canSee(state, ...)` in `keepsInSight` with memory-based line-of-sight so unseen mapped terrain/doors are never leaked and valid detours through closed doors are not rejected.
- [ ] Prevent `wayRound`'s `direct + GUARD_DETOUR_MAX` budget from inflating by +12/+40 when the ally ahead stands on a hazard, and stop `act.guard_front` from stepping into a damaging ground zone that `act.leave_zone` immediately exits.
- [ ] Add fixed-seed hand-built map tests covering the `FireVent` vs blind-lane divergence, closed-door / mapped-floor secrecy, and damaging-zone bounce.

## Notes
Distinct from [ETH-426](ETH-426-tank-swap-before-rush.md) (`act.rush_caster` preempting swaps) and [ETH-445](ETH-445-hold-front-zone-bounce-vent-swap-and-fear.md) (`act.hold_front` priority / vent swap / Fear).

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #415 / #416, ETH-421).
- 2026-12-28: Planned for M6.1 wave 1, Claude's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Claimed by Claude. M6.1 wave 1 (ETH-443, ETH-345; Codex has ETH-442), branch eth-443 from m61-wave-1, worktree .claude/worktrees/eth-443.
