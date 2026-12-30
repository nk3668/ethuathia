---
id: ETH-425
title: Keep fleeing other foes after giving up on a faster pursuer
type: bug
status: in-progress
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

## Spec (approved by Nate, 2026-12-29)

- At the faster pursuer give-up, ignore only the faster ranged foes still in reach. Keep the original flight and reset its chase counter if another foe is visible or freshly remembered. Otherwise end the flight. Normal calm, HP recovery and the ETH-444 pinned response still apply.
- Recheck eligible foes before applying the cornered-caster rule on the same decision. A foe already ignored cannot be added again or rushed during the kept flight.
- Keep the one futile-flee event and update its wording and the Flee help. No save fields, thresholds or rule order change.
- Test a fixed-seed Wickhound and Gloam Rat at 50% HP, including successive flee decisions, overlap with the cornered-caster counter, recovery and calm.
- Compare 20 paired seeds for Old Delve solo, Old Delve four and Underfold four against the Wave 3 base, with deaths, mean depth and stuck events by rule.

## Log
- 2026-12-25: Found by the ETH-420 builder and filed at Nate's request.
- 2026-12-28: Planned for M6.1 wave 3, Codex's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: M6.1 wave 3 started. Wave branch `m61-wave-3`, for Codex to claim and build on `eth-425`. Claude changes `tacticRoles.ts`, `frontFirst.ts` and `recover.ts` in this wave.
- 2026-12-29: Nate approved the Codex Sol spec and implementation. Claimed on `eth-425` in `.claude/worktrees/eth-425` from `m61-wave-3` at `5bc3d8bb`.
- 2026-12-29: Reproduced three failures on the wave base with the new tests. Flight ends with the rat still visible, ends when the chase and rush counters reach their limits on the same decision, and ends prematurely when the rat is freshly remembered.
