---
id: ETH-426
title: Let a Tank relieve a fleeing ally when a caster is in range
type: bug
status: idea
priority: P2
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-421]
created: 2026-12-25
updated: 2026-12-28
---

## Summary
A Tank behind a fleeing ally in a corridor should trade places with them (ETH-421). With an enemy caster in range it doesn't, because Rush the caster takes the turn first.

## Why
The hurt ally is shut in between the foe and a healthy Tank, and dies there. Nate chose the swap in ETH-421 to prevent that.

## Acceptance criteria
- [ ] In a one-tile corridor with a caster in range, a healthy Tank trades places with a fleeing ally in its way.
- [ ] The two don't trade back, and a rooted or possessed ally is still held behind.
- [ ] Rush the caster works as before when no ally in the way is fleeing.
- [ ] A fixed-seed test covers it and fails without the fix.
- [ ] Deaths, depth and stuck events over 20 seeds are compared before and after in both dungeons, for four Vanguards and a mixed party.

## Notes
- To see it: `npm run sim -- --from 2 --seeds 1 --party 4` on ETH-421's branch (a99fef2f). On floor 8, turns 1922 to 1949, Tamsin waits behind Oren with `act.rush_caster` while Oren drops to 10 HP and dies. The party wipes.
- The swap is part of `act.hold_front` (`src/sim/combat/tacticRoles.ts`), evaluated just before `act.hold_position`. Rush the caster comes much earlier in `BASELINE_RULES`. Moving only the swap up is one option.
- The hold also does nothing when the nearest foe is a caster or a support. Decide in the spec whether the swap should apply there.
- Peer review: High (AI rules).

## Log
- 2026-12-25: Found while checking ETH-421's review fix and filed at Nate's request.
- 2026-12-28: Planned for M6.1 wave 3, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
