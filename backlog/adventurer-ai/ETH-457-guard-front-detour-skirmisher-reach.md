---
id: ETH-457
title: Align Guard the front mid-detour unseen-ally continuation with GUARD_HOLD_REACH
type: bug
status: done
priority: P3
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-421]
created: 2026-12-26
updated: 2026-12-30
---

## Summary
Align `frontAllies`/`frontOf` mid-detour unseen-ally continuation with `GUARD_HOLD_REACH` (2 tiles) so a skirmisher stepping back 1 tile does not prematurely abort a Tank's detour.

## Why
`act.hold_front` uses `GUARD_HOLD_REACH` (2 tiles) so skirmishers that strike and step back do not shake a Tank loose, but `frontAllies` and `frontOf` (`src/sim/combat/tacticRoles.ts:59-77`) still require strict adjacency (`distance <= 1` / `adjacentEnemies > 0`). On `LANE_AND_SHAFT`, if a skirmisher steps back 1 tile while a wall hides the ally mid-detour, the Tank aborts the detour, walks back toward exploration, and restarts once the ally is seen again.

## Acceptance criteria
- [x] Align `frontAllies`/`frontOf` mid-detour continuation in `src/sim/combat/tacticRoles.ts` with `GUARD_HOLD_REACH` (2 tiles) when continuing an existing `act.guard_front` detour.
- [x] Add a `LANE_AND_SHAFT` regression test where the foe steps back 1 tile mid-detour and verify the Tank completes the detour rather than turning back.

## Spec (approved by Nate, 2026-12-30)
**In short:** a Tank walking round an ally to the front finishes the walk when the foe steps back a tile, instead of turning back.

**The bug:** halfway round, `frontOf` needs the ally to have a foe right next to them, and `frontAllies` keeps an ally hidden by a wall only if they are within 1 tile of the foe. A foe that steps back one tile fails both, so the walk is dropped.

**The change**, only while the Tank's last action was `act.guard_front`:
- `frontAllies` keeps an unseen party member within `GUARD_HOLD_REACH` (2) of the foe, not 1.
- `frontOf` accepts an ally within `GUARD_HOLD_REACH` of the foe, as well as one with a foe next to them. This applies whether or not the ally is in sight, since either case drops the walk.

**Unchanged:** starting a walk still needs a visible ally who is already fighting. The detour length limit, keeping the foe in view, the hazard rules and leaving casters alone also stay.

**Side effect to check:** `act.hold_front` also reads `frontAllies`, so just after a detour step it can count an unseen ally 2 tiles from the foe. Check that this causes no new waiting or back-and-forth.

**Tests** (`test/sim/guardHold.test.ts`):
- On `LANE_AND_SHAFT`, the foe steps back 1 tile while the wall hides Ann: no tile is revisited and the Tank reaches the fight.
- The same with the ally in sight.
- With the foe 3 tiles from the ally, the walk is dropped.
- An unseen ally 2 tiles from the foe never starts a walk.

**Runs:** 20 seeds before and after in both dungeons, solo and with `--party 4 --role tactic.damage`: stuck events, deaths and depth. Solo must match exactly.

**Saves:** no format change.

## Notes
Unseen allies still never start a new detour; this applies only to continuing an active `act.guard_front` detour.

## Log
- 2026-12-26: Filed from the [M5.7 merge review](../M5.7-REVIEW.md) (PR #415 / #416, ETH-421).
- 2026-12-28: Planned for M6.1 wave 5, Claude's lane (Nate). Moved in from `later`. Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Started in M6.1 wave 5 with ETH-372 and ETH-336 (Codex). Branch and worktree `eth-457`, from `m61-wave-5`. Nate approved the spec above with the wave plan.
- 2026-12-30: Built on cb2355f5 and opened [PR #494](https://github.com/nk3668/ethuathia/pull/494) into `m61-wave-5`. Scope and evidence checked, no blockers. 6,742 tests pass. 20 seeds in both dungeons: solo and `--party 4 --role tactic.damage` are identical, but those parties have no Tank. With four Tanks, stuck events went 10 to 6 in the Old Delve and 7 to 6 in the Underfold; deaths went 18 to 26 in the Old Delve (wipes 2 to 3) and stayed at 80 in the Underfold. The deaths were not traced, and 20 seeds can't tell the rise from chance.
- 2026-12-30: Known gaps: the walk still drops once the Tank is itself 2 tiles from a foe that stepped back 2 from the ally, and when the foe steps out of view. On generated corridor maps (4,440 cases), walks that revisited a tile fell from 2,147 to 491, and 241 cases revisited more than before. On `LANE_AND_SHAFT` a wall that hides the ally also hides a foe that stepped back, so the unseen-ally half is tested in a small room with a pillar. Filed ETH-472. High priority (AI rules): the peer review comes with the wave PR.
- 2026-12-30: Gemini approved [#496](https://github.com/nk3668/ethuathia/pull/496#issuecomment-8234232954) at bc6bee02. It traced the 12 deaths in the three wiped Old Delve runs (seeds 8, 9 and 12) and none came from this change. The other 14 of the 26 deaths were not traced.
