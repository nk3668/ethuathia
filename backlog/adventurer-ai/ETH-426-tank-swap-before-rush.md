---
id: ETH-426
title: Let a Tank relieve a fleeing ally when a caster is in range
type: bug
status: in-progress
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
- [ ] In a one-tile corridor with a caster in range, a healthy Tank trades places with a fleeing ally in its way.
- [ ] The two don't trade back, and a rooted or possessed ally is still held behind.
- [ ] Rush the caster works as before when no ally in the way is fleeing.
- [ ] A fixed-seed test covers it and fails without the fix.
- [ ] Deaths, depth and stuck events over 20 seeds are compared before and after in both dungeons, for four Vanguards and a mixed party.

## Design (approved by Nate, 2026-12-29)

**Decision (Nate, 2026-12-29): relieve an ally whatever kind of foe is hurting them**, casters and supports included.

- **Adds:** the Tank's place swap also happens with a caster in range, and against casters and supports.
- **Player sees:** the healthy Tank steps past the hurt ally ("Tank: taking Oren's place at the front"), and the ally can run.
- **Out of scope:** adventurers who don't guard the front, `fleeingNow`, plain holding behind an ally, ETH-467 and ETH-468.

### When the Tank swaps
All of these must hold:
1. It guards the front, isn't fleeing itself, and has no enemy next to it.
2. The next tile toward the nearest threat holds a party member who `needsRelief` (fleeing or feared), with no short way round (`wayRound`).
3. A threat in sight is within `GUARD_HOLD_REACH` (2) tiles of that ally, or can hit them from range (`reachesWithOffence`).
4. `swapSafe` and `validateAction` allow it. A rooted or possessed ally is still held behind, and nobody is put onto a vent, a trap or a harmful zone.

### Changed during the build (Nate, 2026-12-29)
- **The Tank stays in the front it took.** While a fleeing or feared ally right behind it is still under threat (point 3), it waits there, whatever the nearest foe is. Fighting, shooting, rushing a caster, going for a zone's owner and leaving a harmful zone still come first. Exploring and looting don't. Without this, Explore walked it back past the ally and it swapped again.
- **The new rule only adds swaps.** Point 3 is met too if today's swap would happen: the nearest foe is no caster or support, and another ally is within `GUARD_HOLD_REACH` tiles of it.

### How
- `src/sim/combat/tacticRoles.ts`: split the swap out of `ACT_HOLD_FRONT.resolve` into one relief function, checked before the exits for a caster or support as the nearest foe. Those exits still apply to plain holding.
- `src/sim/combat/frontFirst.ts`: when the hold resolves to a swap, `act.rush_caster` gives way, as `act.hunt_zone_owner` and `act.seek_helpful_zone` do. If the hold only waits, Rush the caster is unchanged. `inTheWay` and `healFirst` must agree with the new rule, since relief comes before healing.
- No row moves in `BASELINE_RULES`, so saved rule indexes hold. No `STATE_VERSION` bump. `roles.ts` and `threat.ts` are Codex's in this wave.
- Update the help text of Hold behind the front and Guard the front, and `docs/ARCHITECTURE.md`.
- As today, urgent actions, shooting and a pre-fight meal come before the swap.

### Tests (`test/sim/guardHold.test.ts`, fixed seed)
- Corridor with a melee foe and a caster behind it: one swap, no trading back over 80 steps. Fails without the fix.
- The nearest foe is a caster, and the nearest is a support: swaps. Ally out of every foe's reach, where today's rule wouldn't swap either: no swap.
- Rooted or possessed ally, and an unsafe tile: no swap.
- Ally not fleeing: Rush the caster chooses what it did before.
- The relieved ally is a caster or shooter, or another Tank: no swap loop.

### Gates
- `npm run check` once, on the commit handed over.
- 20 seeds before and after in both dungeons, for four Vanguards and a mixed party: deaths, depth and stuck events by rule.
- T0 with `--party 4 --role tactic.damage` is identical in both dungeons.
- Peer review: **High** (AI rules), on the wave PR.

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
