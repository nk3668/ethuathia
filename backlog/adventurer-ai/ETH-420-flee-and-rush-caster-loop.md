---
id: ETH-420
title: Stop a hurt adventurer switching between fleeing and rushing a caster
type: bug
status: idea
priority: P2
milestone: M5.7
epic: adventurer-ai
size: S
depends_on: [ETH-298]
created: 2026-12-24
updated: 2026-12-24
---

## Summary
A hurt adventurer facing a caster flees one step, rushes it one step, and repeats until stuck detection drops Flee. It starts again about every 50 turns until they are back to 60% HP.

## Why
In the run it was traced in, it went on for about 300 turns. The adventurer neither gets away nor reaches the caster. It is a baseline AI loop, not tied to route forks: 20 Old Delve seeds had 18 stuck events on either route (all causes together).

## Acceptance criteria
- [ ] A hurt adventurer facing a caster settles on fleeing or rushing, and doesn't switch back and forth in place.
- [ ] The trace gives the reason for the one it picks.
- [ ] Fleeing from a melee foe, and rushing a caster at healthy HP, work as before.
- [ ] A fixed-seed test on a hand-built map fails without the fix.
- [ ] Stuck events over 20 seeds are compared before and after in both dungeons. No run goes over 20 seeds.

## Notes
- To see it: Old Delve, seed 4, with the alternate stratum preferred, on the ETH-298 branch. On floor 8, turns 2595–2608, `act.flee` and `act.rush_caster` step between (52,12) and (51,12) against a weeping shade. It repeats at (24,11) during turns 2646–2946.
- Read ETH-320 (done) first: it analyzed the same flip between Flee and Rush the caster, against a fast kiter. Find out why its fix doesn't cover a weeping shade, which is not faster than the party.
- Also related: ETH-189 (done) fixed fleeing from a ranged foe and walking back, and ETH-336 is about which casters the rule recognizes.
- Peer review: High (AI rules).

## Log
- 2026-12-24: Traced by the ETH-298 builder and filed at Nate's request, in this milestone. Not yet reproduced outside that build.
