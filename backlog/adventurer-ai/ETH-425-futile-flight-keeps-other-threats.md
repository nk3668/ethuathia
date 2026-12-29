---
id: ETH-425
title: Keep fleeing other foes after giving up on a faster pursuer
type: bug
status: ready
priority: P2
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: [ETH-420]
assignee: codex
created: 2026-12-25
updated: 2026-12-29
---

## Summary
When a hurt adventurer gives up running from a faster ranged pursuer (ETH-320), the flight ends for every other foe too. It should keep running from the others.

## Why
Flight starts below 35% HP and goes on until 60%. If the give-up comes between the two, no new flight starts, so the adventurer stops running from foes it could get away from. Codex found the same mistake in ETH-420, where it is fixed.

## Acceptance criteria
- [ ] After the give-up, the flight goes on against any other threat, and ends if there is none.
- [ ] A fixed-seed test covers a faster ranged pursuer and a second foe at 50% HP, and fails without the fix.
- [ ] The adventurer doesn't switch back and forth between the two foes.
- [ ] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

## Notes
- The code is the `fleeing.chased` check in `updateThreatMemory` (`src/sim/combat/threat.ts`). ETH-420's `fleeing.rushed` check beside it shows the fix.
- In ETH-420 that fix alone brought loops back, until Rush the caster also skipped foes already given up on. Measure for the same here.
- Seen in a probe: a faster hexing wickhound and a gloam rat at 50% HP left `fleeing` null with the rat still in `fleeThreats`.
- Peer review: High (AI rules).

## Log
- 2026-12-25: Found by the ETH-420 builder and filed at Nate's request.
- 2026-12-28: Planned for M6.1 wave 3, Codex's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: M6.1 wave 3 started. Wave branch `m61-wave-3`, for Codex to claim and build on `eth-425`. Claude changes `tacticRoles.ts`, `frontFirst.ts` and `recover.ts` in this wave.
