---
id: ETH-426
title: Let a Tank relieve a fleeing ally when a caster is in range
type: bug
status: done
priority: P2
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-421]
created: 2026-12-25
updated: 2026-12-29
---

## Summary
A Tank behind a fleeing ally in a corridor should trade places with them (ETH-421). With an enemy caster in range it doesn't, because Rush the caster takes the turn first.

## Why
The hurt ally is shut in between the foe and a healthy Tank, and dies there. Nate chose the swap in ETH-421 to prevent that.

## Acceptance criteria
- [x] In a one-tile corridor with a caster in range, a healthy Tank trades places with a fleeing ally in its way.
- [x] The two don't trade back, and a rooted or possessed ally is still held behind.
- [x] Rush the caster works as before when no ally in the way is fleeing.
- [x] A fixed-seed test covers it and fails without the fix.
- [x] Deaths, depth and stuck events over 20 seeds are compared before and after in both dungeons, for four Vanguards and a mixed party.

## Design (final, chosen by Nate, 2026-12-29)

- **Adds:** a Tank's place swap (ETH-421, ETH-445) now goes ahead of Rush the caster.
- **When:** exactly when the swap happens today. The nearest foe is no caster and no support that stays back, an ally is within `GUARD_HOLD_REACH` tiles of it, the ally in the way is fleeing or feared, there is no short way round, and the swap is safe.
- **How:** in `src/sim/combat/frontFirst.ts`, `act.rush_caster` gives way when the hold resolves to a swap. If the hold only waits, or stuck detection has dropped it, Rush the caster is unchanged.
- **Out of scope:** relief when the nearest foe is a caster or support. That is [ETH-471](ETH-471-tank-relief-against-casters.md).
- No row moves in `BASELINE_RULES`, and no `STATE_VERSION` bump.

### What was tried first
Nate first chose relief against any kind of foe. It looped: nothing holds a Tank in place against a support or a caster out of range, so a later walk took it back past the ally and it swapped again. Four Vanguards, 20 seeds:

| Version | Deaths, Old Delve | Stuck events, Old Delve / Underfold | Swaps undone within 3 turns |
|---|---|---|---|
| Before (5bc3d8bb) | 27 | 8 / 7 | 1 / 1 |
| Any foe, and today's swaps (70962a82) | 24 | 13 / 13 | 7 / 8 |
| ...and the Tank waits while the ally is under threat | not run | not run / 11 | not run / 5 |
| ...with the threat judged from the Tank's tile | not run | not run / 17 | not run / 2 |
| ...and a Tank never squeezes back past such an ally | 32 | 32 / not run | 1 / not run |
| **The final design** | 29 | 10 / 10 | 1 / 1 |

## Notes
- To see it: `npm run sim -- --from 2 --seeds 1 --party 4` on ETH-421's branch (a99fef2f). On floor 8, turns 1922 to 1949, Tamsin waits behind Oren with `act.rush_caster` while Oren drops to 10 HP and dies. The party wipes.
- The swap is part of `act.hold_front` (`src/sim/combat/tacticRoles.ts`), evaluated just before `act.hold_position`. Rush the caster comes much earlier in `BASELINE_RULES`. Moving only the swap up is one option.
- The hold also does nothing when the nearest foe is a caster or a support. Decide in the spec whether the swap should apply there.
- Peer review: High (AI rules).

## Log
- 2026-12-25: Found while checking ETH-421's review fix and filed at Nate's request.
- 2026-12-28: Planned for M6.1 wave 3, Claude's lane (Nate). Its spec needs Nate's approval before it is built.
- 2026-12-29: Nate chose relief against any kind of foe and approved the spec. Claimed by Claude for M6.1 wave 3 with ETH-374, wave branch `m61-wave-3`, branch `eth-426`, worktree `.claude/worktrees/eth-426`.
- 2026-12-29: First build, 6049a66f. The runs showed a swap loop against supports (Underfold, four Vanguards, seed 10, turns 3536 to 3549: relief swap, then Explore back past the ally). Swaps undone within 3 turns went from 1 to 10 over 20 seeds, and stuck events from 7 to 13. Nate chose to have the Tank stay in front, and to keep today's swaps where no foe is near the ally. Not merged; back with the builder.
- 2026-12-29: Second build, 70962a82, kept today's swaps. The Tank staying in front wasn't committed: the swap itself moves the ally out of the threat's reach, so the wait ended at once, and the other versions raised stuck events (table above). Nate chose the smallest fix. Relief against casters and supports is filed as ETH-471.
- 2026-12-29: Final build, 85aedaad, PR [#487](https://github.com/nk3668/ethuathia/pull/487). Typecheck, lint and 6,709 tests pass, and three of the new tests fail without the fix. With no Tanks, all 20 state hashes are equal in both dungeons. Four Vanguards, 20 seeds: Old Delve deaths 27 to 29, depth 10.40 to 10.65, stuck events 8 to 10; Underfold deaths 80 to 80, depth 8.70 to 8.65, stuck events 7 to 10. Mixed party: deaths 10 and 80 unchanged, stuck events 0 to 0 and 8 to 7. The new stuck events were traced, and none has a relief swap in the turns leading up to it.
- 2026-12-29: The original case (Old Delve seed 2) no longer showed the bug on 5bc3d8bb, and the runs show no clear gain from the fix. The hand-built corridor does show it.
- 2026-12-29: Browser check on 85aedaad: one swap in 40 turns on a staged corridor, with the right trace line and no console errors.
- 2026-12-29: Claude checked scope and evidence, no findings. High, so its peer review comes with the wave 3 PR (Gemini).
- 2026-12-29: Peer-reviewed by Gemini on [#488](https://github.com/nk3668/ethuathia/pull/488#issuecomment-8208631263) at bb4cb870; approved with no blockers.
