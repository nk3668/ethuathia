---
id: ETH-471
title: Let a Tank relieve a fleeing ally when the nearest foe is a caster or support
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: M
depends_on: [ETH-426]
created: 2026-12-29
updated: 2026-12-30
---

## Summary
A Tank trades places with a fleeing ally in a corridor only when the nearest foe is a melee one. Against a caster or support the ally stays shut in.

## Why
Nate wants relief against any foe that hurts the ally (2026-12-29), but the versions tried in [ETH-426](ETH-426-tank-swap-before-rush.md) looped or raised stuck events.

## Acceptance criteria
- [ ] With a caster or support nearest, a healthy Tank trades places once with a fleeing or feared ally shut in ahead of it, and stays there while they need it.
- [ ] No walk (exploring, looting, descending, heading home) takes the Tank back past the ally only for it to swap again.
- [ ] Fixed-seed tests cover both and fail without the fix.
- [ ] Over 20 seeds in both dungeons with four Vanguards, swaps undone within 3 turns and stuck events don't rise. Deaths and depth are compared.

## Notes
- The loop: Underfold, four Vanguards, seed 10, turns 3536 to 3549 on 6049a66f, against a gloomchanter. The Tank swaps in, Explore walks it back past the ally, and it swaps again. On 70962a82, Pick up does the same in Old Delve seed 8, turns 2683 to 2687.
- Waiting while a foe is within 2 tiles of the ally ends at once, because the swap moves the ally one tile further away.
- Judging the threat from the Tank's tile fixes the hand-built case, but Underfold stuck events rose to 17, mostly Flee. Their cause wasn't traced.
- Never squeezing back past the ally gave 32 stuck events in the Old Delve. Stuck detection ended 14 of 34 waits.
- The measurements are in the table in ETH-426. Both commits are on the `eth-426` branch.
- What may be missing is something for the Tank to do in front against a foe that stays back, such as closing in on it.
- Peer review: High (AI rules).

## Log
- 2026-12-29: Filed by Claude when Nate chose the smallest fix for ETH-426. Not planned into a wave; Nate decides.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Moved back to `later` while planning M6.2 (Nate). The versions tried in ETH-426 looped or raised stuck events. Check it again after ETH-470 and ETH-472, which change swaps.
