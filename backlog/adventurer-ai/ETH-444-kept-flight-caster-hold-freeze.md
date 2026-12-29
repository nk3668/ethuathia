---
id: ETH-444
title: Stop kept flights freezing under caster fire and fix tautological ETH-420 test
type: bug
status: idea
priority: P2
milestone: M6.1
epic: adventurer-ai
size: M
depends_on: [ETH-420]
assignee: codex
created: 2026-12-26
updated: 2026-12-28
---

## Summary
Stop a cornered adventurer from standing motionless in `act.hold_position` under caster fire when another threat keeps `memory.fleeing` alive, and repair the tautological ETH-420 unit test.

## Why
After giving up on Caster A (`futile.cornered`), if Threat B keeps `memory.fleeing !== null`, `ACT_RUSH_CASTER` (`src/sim/combat/roles.ts:333-335`) skips Caster A for the entire flight. With no escape step, the hero falls through to `act.hold_position` for up to `FLEE_HOLD_TURNS + 1` (13) turns under bolts, then rushes 1 step and restarts flight (`src/sim/combat/threat.ts:132-192`). Reproduced 6 consecutive `act.hold_position` turns until the Weeping Shade ran out of MP. This likely accounts for ETH-420's unexplained Underfold stuck rise (21 -> 26) and will be amplified once [ETH-425](ETH-425-futile-flight-keeps-other-threats.md) lands. Separately, `'ends a kept flight on the decision that gives up, if HP is already back'` in `test/sim/fleeCorneredCaster.test.ts:160-169` sets HP to 60% before the first `decideAfter`, so it never reaches `rushed === 2`.

## Acceptance criteria
- [ ] In the cornered multi-threat case, prevent suppressing `act.rush_caster` from causing prolonged `act.hold_position` waits under caster fire followed by immediate flight-restart cycles.
- [ ] Preserve the ETH-420 fix against `act.flee` / `act.rush_caster` ping-pong and keep compatibility with [ETH-425](ETH-425-futile-flight-keeps-other-threats.md).
- [ ] Fix `'ends a kept flight on the decision that gives up, if HP is already back'` in `test/sim/fleeCorneredCaster.test.ts:160-169` so HP rises to 60% between the first and second `act.rush_caster` decisions and asserts `futile.foes` contains `shade.id`.
- [ ] Add a regression test for a cornered hero facing a Weeping Shade plus a second threat (`bone_gnawer` or ranged threat) verifying no prolonged `act.hold_position` freeze.

## Notes
Coordinate with [ETH-425](ETH-425-futile-flight-keeps-other-threats.md) and [ETH-336](ETH-336-zone-caster-response.md) when designing the kept-flight cornered response.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #414 / #416, ETH-420).
- 2026-12-28: Planned for M6.1 wave 2, Codex's lane (Nate). Its spec needs Nate's approval before it is built.
