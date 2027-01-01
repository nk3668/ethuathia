---
id: ETH-468
title: Stop a Tank bouncing between Guard the front and Explore short of a damaging zone beyond GUARD_HOLD_REACH
type: bug
status: done
priority: P3
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: [ETH-443, ETH-445]
created: 2026-12-29
updated: 2027-01-01
---

## Summary
When a Tank's nearest visible threat sits behind a damaging ground zone and the only ally fighting ahead is further than `GUARD_HOLD_REACH` (2) tiles from that threat, `act.guard_front` and `act.explore` bounce back and forth in front of the zone until stuck detection drops `act.guard_front` and `act.back_off` steps into the fire.

## Why
From the ETH-443 second note tracked in [ETH-445](ETH-445-hold-front-zone-bounce-vent-swap-and-fear.md) (reproduced during the PR #475 review follow-up):
- `frontOf` (`src/sim/combat/tacticRoles.ts`) checks `distance(a.pos, enemy.pos) < mine && adjacentEnemies(state, a).length > 0` without requiring `distance(a.pos, enemy.pos) <= GUARD_HOLD_REACH`, so an ally fighting a second foe further down the corridor still triggers `act.guard_front`.
- `act.guard_front` returns `null` when the next step is a damaging zone (`zoneEntered`).
- `act.hold_front` returns `null` when no ally is within `GUARD_HOLD_REACH` (2) tiles of `enemy`.
- On a hand-built corridor `['################', '#@.............#', '#.##############', '#.##############', '################']` with an unseen tile at `(1, 3)`, Tank `Rear` at `(4, 1)`, Tank ally `Ann` at `(10, 1)` fighting a second bone gnawer at `(11, 1)`, a rooted bone gnawer at `(7, 1)` (`distance(Ann, rat) === 3 > GUARD_HOLD_REACH`), and `Pyre Fire` at `(5, 1)`:
  - Turns 0–9 alternate `(3, 1)` (`act.explore`) and `(4, 1)` (`act.guard_front`).
  - Turn 10 emits `stuck` on `act.guard_front`, and `act.back_off` steps onto the `Pyre Fire` at `(5, 1)`.

## Acceptance criteria
- [x] In the two-foe corridor above, the Tank does not bounce between `act.guard_front` and `act.explore` in front of the damaging zone, and does not trigger `stuck` on `act.guard_front`.
- [x] A fixed-seed, hand-built map test covers it and fails without the fix.
- [x] Existing `GUARD_HOLD_REACH`, detour, and single-foe fire-wait tests continue to pass.

## Notes
Code is in `src/sim/combat/tacticRoles.ts` (`frontOf`, `ACT_GUARD_FRONT`, `ACT_HOLD_FRONT`). Adjacent to [ETH-466](ETH-466-guard-front-explore-threat-flip.md) and [ETH-467](ETH-467-tank-zone-bounce-against-support.md).

## Log
- 2026-12-29: Reproduced while repairing the tautological ETH-443 second-note test from the PR #475 independent review (Antigravity / Gemini) and filed per ETH-445's design.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, wave 1, Claude's lane, in one PR with ETH-466 and ETH-467 (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Claude claimed it on `eth-466` in `.claude/worktrees/eth-466`, M6.2 wave 1 (`m62-wave-1`), one PR for ETH-466, ETH-467 and ETH-468.
- 2026-12-31: Built in 170d22ba. The Tank waits short of the zone for an ally in a fight who is no farther from the foe than it is, however far that is.
- 2026-12-31: The building agent ran typecheck, lint and all 6,824 tests on 62365e87: all pass. Claude checked scope and logs, with no findings. No browser check.
- 2026-12-31: Done, [PR #509](https://github.com/nk3668/ethuathia/pull/509) into `m62-wave-1`. Peer-review priority High; the review comes with the wave PR.
- 2027-01-01: Codex's [wave review](https://github.com/nk3668/ethuathia/pull/511#issuecomment-8284194583) approved this at 07d2f9fa with no blockers.
