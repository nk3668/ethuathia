---
id: ETH-213
title: Holding range yields to a ready ability, as hanging back does
type: bug
status: in-progress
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
- [ ] Reproduce first: a fixed-seed sim test with a hand-built map where a Back line Lorekeeper holding range skips a castable Mend or Mending Circle. If it doesn't reproduce, record why and close the item.
- [ ] `act.hold_range` yields (returns null) for a party actor with a castable ability, using the same candidate set `act.cast_ability` uses (as `act.hang_back` does since ETH-205). It still steps back first when a foe is too close and no cast fits.
- [ ] Every tactic rule that returns `wait` or an idle move ahead of `act.cast_ability` is checked for the same fault. Fix each one found, or list it here.
- [ ] Tests fail with the fix reverted and pass with it. T0: with class abilities emptied, outcomes match main.

## Notes
- Possible shared helper: one "has something better to do than wait" check used by every idle tactic rule, so the next role or range option can't miss it.
- AI fault, not balance: no numbers change.

## Log
- 2026-12-04: Created from the review of PR #164 (ETH-205), on Nate's go-ahead.
- 2026-12-05: Started (in-progress).
