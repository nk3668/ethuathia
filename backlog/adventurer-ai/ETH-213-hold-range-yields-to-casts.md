---
id: ETH-213
title: Holding range yields to a ready ability, as hanging back does
type: bug
status: done
priority: P2
milestone: M4
epic: adventurer-ai
size: S
depends_on: [ETH-205]
created: 2026-12-04
updated: 2026-12-05
---

## Summary
`act.hold_range` (`src/sim/combat/tacticRoles.ts`) steps a Back line or Keep away adventurer back and waits for a shot, but it does not yield when an ability fits right now. A Back line caster can lose a heal or a spell to it, the same fault ETH-205 fixed in `act.hang_back`.

## Why
Found in the review of PR #164 (ETH-205). There, a Healer's `act.hang_back` returned `wait` ahead of the baseline's `act.cast_ability`, so rear Lorekeepers never cast Mending Circle at 60–69% HP and three-Lorekeeper parties ran into the turn cap. The fix makes hanging back yield when `canShootNow(ctx)` holds or `candidatesOf(ctx)` is not empty. ETH-208 gave `act.hold_range` the shot check (`canShootNow`) but not the cast check. M4 relies on Back line casters: the Lorekeeper's heals and curses, the Outrider's Aimed Shot, and the Mistcaller (ETH-198). The capstone (ETH-146) can only judge the Back line and Healer options fairly once those options cast. See `CLAUDE.md` §5.2 and §5.3.

## Acceptance criteria
- [x] Reproduce first: a fixed-seed sim test with a hand-built map where a Back line Lorekeeper holding range skips a castable Mend or Mending Circle. If it doesn't reproduce, record why and close the item. **Result:** it does not reproduce through the full rule order: `act.cast_ability` is the first baseline rule and `act.hold_range` comes after it, so a Back line or Keep away caster already casts first (test: `test/sim/idleYieldsToCasts.test.ts`). The fault is real only for the rule on its own (a rule set that puts it ahead of casting), and for the roles' rows below, which run ahead of the baseline. Fixed rather than closed, as the guard is cheap and the Scout case is real.
- [x] `act.hold_range` yields (returns null) for a party actor with a castable ability, using the same candidate set `act.cast_ability` uses (as `act.hang_back` does since ETH-205). It still steps back first when a foe is too close and no cast fits.
- [x] Every tactic rule that returns `wait` or an idle move ahead of `act.cast_ability` is checked for the same fault. Fix each one found, or list it here. **Audit:**
  - Fixed: `act.hold_range` (Back line, Keep away, Close support); `act.avoid_fight` (the Scout role and the Avoids combat habit: backing away from a fight beat a ready heal or spell). Both and `act.hang_back` share `canCastNow` (`src/sim/combat/idle.ts`); `act.hang_back` also yields to a shot (`hasBetterToDo`). `act.avoid_fight` does not yield to a shot, to keep a Scout with a sling slipping away.
  - Already fine: `act.hang_back` (ETH-205), so the Healer and Warden rows; Skirmisher's `cond.shot_clear` rows (they cast, then shoot, and say nothing when no shot is clear); the baseline's own waits and rests, which come after `act.cast_ability`.
  - Not idle, left as is: `act.guard_front` (Tank, Bulwark) and `act.scout_ahead` walk, and `act.charge` (Berserker, Reckless) closes in. A Tank steps up ahead of a ready Mend on purpose, and a Scout only ranges ahead with no enemy in sight. Listed for the capstone (ETH-146) if heals then look late.
- [x] Tests fail with the fix reverted and pass with it. T0: with class abilities emptied, outcomes match main.

## Notes
- Possible shared helper: one "has something better to do than wait" check used by every idle tactic rule, so the next role or range option can't miss it.
- AI fault, not balance: no numbers change.

## Log
- 2026-12-04: Created from the review of PR #164 (ETH-205), on Nate's go-ahead.
- 2026-12-05: Started (in-progress).
- 2026-12-05: Done. The fault does not show through the full rule order (casting is baseline rule 0), so it was fixed where it can: `act.hold_range` and `act.avoid_fight` now yield to a castable ability via the shared `canCastNow` / `hasBetterToDo` checks in `src/sim/combat/idle.ts`, which `act.hang_back` uses too. The Scout role and Avoids combat habit were the real losers (a ready heal lost to backing away). T0 (20 seeds, hashes included) matches main with class abilities emptied (party 1, and party 3 Lorekeeper, Outrider, Vanguard) and with them on (party 1). Party 3 of three Lorekeepers and of three Outriders are also unchanged from main (Lorekeepers: 18 of 20 reach the bottom, seeds 8 and 13 hit the turn cap; Outriders: 20 of 20).
