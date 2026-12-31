---
id: ETH-443
title: Fix Guard the front detour pathing, live-LOS leak, and damaging-zone bounce
type: bug
status: done
priority: P1
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-421]
created: 2026-12-26
updated: 2026-12-30
---

## Summary
Fix three `act.guard_front` detour bugs introduced in ETH-421: `keepsInSight` ignoring tile costs/doorways, `keepsInSight` reading live LOS instead of `FloorMemory`, and `wayRound` inflating its detour budget on hazards and bouncing with `act.leave_zone`.

## Why
In `src/sim/combat/tacticRoles.ts:116-150`:
1. `keepsInSight` walks raw `map.get` without `paths` costs or doorway rules, diverging from `followMap` (`stepToward`). Reproduced: a `FireVent` on a short south lane tricks `keepsInSight` while `followMap` walks the Tank into a blind north lane, reintroducing silent circling.
2. `keepsInSight` calls live `canSee(state, ...)`, which peeks at live unseen walls/doors on mapped floors (e.g., Collapsed Survey) and falsely rejects valid detours through closed doors.
3. `wayRound` computes `direct + GUARD_DETOUR_MAX` using hazard-weighted costs (+12/+40), allowing long detours when an ally stands on a hazard, and `act.guard_front` (`own` rule) steps into damaging ground zones only for `act.leave_zone` to step right back out in a 10-turn loop (reproduced).

## Acceptance criteria
- [x] Make `keepsInSight` trace `pathAlong(paths, map, actor.pos)` (respecting tile costs and doorway restrictions) instead of raw `map.get`.
- [x] Replace live `canSee(state, ...)` in `keepsInSight` with memory-based line-of-sight so unseen mapped terrain/doors are never leaked and valid detours through closed doors are not rejected.
- [x] Prevent `wayRound`'s `direct + GUARD_DETOUR_MAX` budget from inflating by +12/+40 when the ally ahead stands on a hazard, and stop `act.guard_front` from stepping into a damaging ground zone that `act.leave_zone` immediately exits.
- [x] Add fixed-seed hand-built map tests covering the `FireVent` vs blind-lane divergence, closed-door / mapped-floor secrecy, and damaging-zone bounce.

## Notes
Distinct from [ETH-426](ETH-426-tank-swap-before-rush.md) (`act.rush_caster` preempting swaps) and [ETH-445](ETH-445-hold-front-zone-bounce-vent-swap-and-fear.md) (`act.hold_front` priority / vent swap / Fear).

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #415 / #416, ETH-421).
- 2026-12-28: Planned for M6.1 wave 1, Claude's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-28: Claimed by Claude. M6.1 wave 1 (ETH-443, ETH-345; Codex has ETH-442), branch eth-443 from m61-wave-1, worktree .claude/worktrees/eth-443.
- 2026-12-28: Built at `79630fea` (Sonnet builder). Sight on the way round follows `pathAlong` and the party's memory (`knownSightBlockers`). The direct walk is measured without hazard surcharges. Guard the front never steps into a damaging zone (`damagingZoneAt`, the test `act.leave_zone` uses).
- 2026-12-28: Decision (Claude, reported to Nate): `act.hold_front` waits short of the zone, against a `support` monster too, with the reason "holding short of <zone>". Without a wait, a later rule walks the Tank off.
- 2026-12-28: Checks on `79630fea`: typecheck and lint pass; 6543 of 6551 tests passed. The 8 failures (6 timeouts, 2 wall-clock counts in `workerHost.test.ts`) pass when their 7 files are rerun alone (122 of 122). 6 of the new tests fail on the old code. The closed-door detour test passes on both and is a regression guard.
- 2026-12-28: T0 against `ca03eedd`, 20 seeds, default party: identical in both dungeons. Four Tanks (`--party 4 --role tank`): Old Delve 2 hashes differ, stuck 7 to 7, deaths 33 to 32, depth 10.30 to 10.30. Underfold 10 differ, stuck 11 to 11 in 6 to 8 runs, deaths 80 to 80, depth 8.70 to 8.80. Mean gold 286 to 251 and flights 47.6 to 52.75, cause not established. The new wait lasted at most 4 turns in the traced seeds and led to no stuck event.
- 2026-12-28: Opened [#461](https://github.com/nk3668/ethuathia/pull/461) into `m61-wave-1`. Scope and evidence checked. No browser check: only rule text changes in the UI. High (AI rules, hidden state): peer review is owed and listed in INDEX.md. Filed [ETH-466](ETH-466-guard-front-explore-threat-flip.md), and added two notes to [ETH-445](ETH-445-hold-front-zone-bounce-vent-swap-and-fear.md).
- 2026-12-28: M6.1 wave 1 complete (ETH-443, ETH-345, ETH-442). Next is wave 2: ETH-445 and ETH-375 for Claude, ETH-444 for Codex (its spec needs approval from Nate first).
- 2026-12-29: Independent Gemini peer review on [#463](https://github.com/nk3668/ethuathia/pull/463#issuecomment-8190178481) found a Medium bug (`wayRound` left `enemy.pos` hazard-charged while `withoutHazards` stripped it from `direct`, disabling detours when the foe stands on a vent, trap or harmful zone), a Low robustness issue (`withoutHazards` subtraction could underflow `Uint16Array` if `cost < VENT_PATH_COST`), and a non-blocking `zoneEntered` `swap` note. Fixed on `m61-wave-1-review-fixes` at `74ca119` (new tests failed before the fix, passed after). `npm run check`: typecheck, lint, 486 files / 6,636 tests pass. 20-seed comparisons against `2219daf7`: Old Delve T0 and 4-Tank 20/20 identical; Underfold T0 20/20 identical; Underfold 4-Tank 19/20 identical (seed 2 changed; stuck 11 to 11 in 8 to 8 runs, deaths 80 to 80, mean depth 8.80 to 8.90, gold 250.7 to 260.6, flights 52.75 to 55.20, 0 turn caps). Claude or Codex to recheck the follow-up diff.
- 2026-12-30: Nate waived the review still owed on the follow-up fix ([#466](https://github.com/nk3668/ethuathia/pull/466)). Nate also confirmed that a Tank waiting short of a damaging patch stays as it is.
