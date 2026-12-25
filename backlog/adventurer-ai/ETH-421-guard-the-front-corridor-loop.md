---
id: ETH-421
title: Stop Guard the front stepping back and forth behind an ally in a corridor
type: bug
status: idea
priority: P2
milestone: M5.7
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
In a one-tile corridor, the rear of two front-liners steps up to take the foe before the ally ahead does, can't get past, steps back, and repeats until stuck detection drops the rule.

## Why
The rear fighter wastes its turns during a fight, and the player sees it dance in place. It isn't tied to route forks: runs on the usual route have `act.guard_front` stuck events too.

## Acceptance criteria
- [ ] A front-liner that can't get past an ally holds its place or does something useful instead of stepping back and forth.
- [ ] The trace gives the reason.
- [ ] Guard the front works as before where there is room to pass.
- [ ] A fixed-seed test with two front-liners in a one-tile corridor fails without the fix.
- [ ] Stuck events over 20 seeds are compared before and after in both dungeons. No run goes over 20 seeds.

## Notes
- To see it: `npm run sim -- --from 8 --seeds 1 --dungeon underfold --forks stratum.ash_kilns:stratum.rime_larders --fork-route alternate --preset progressed --party 4`, on the ETH-415 branch. Turns 3555–3570 on floor 8 (`d8b`), against a Hanging side. Seed 5 has it against a Basalt giant. ETH-298 replaces `--fork-route` with `--route-preference`.
- Peer review: High (AI rules).

## Log
- 2026-12-24: Found by the ETH-415 builder and filed at Nate's request, in this milestone. Not yet reproduced outside that build.
