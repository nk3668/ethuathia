---
id: ETH-481
title: Stop an escort standing still when two members need one at once
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-469]
created: 2027-01-01
updated: 2027-01-01
---

## Summary
When two members need an escort on the same floor, the whole party can stand still until stuck detection steps in, again and again.

## Why
The helpers escort the first member to the stairs up. That member waits there for the rest of the party, the helpers wait for that member, and the second one waits elsewhere for a helper who never comes.

Seen in an ordinary run, in the Old Delve, seed 5, floor d9, from about turn 3000 to 3460. Oren waits near the stairs with Brannoc and Mira, while Tamsin waits about 20 tiles away for Brannoc. It gives 6 stuck events of 50 turns each.

To reproduce: `npm run sim -- --seeds 1 --from 5 --party 4 --preset progressed --stance delve --bonus-sections none --stuck-by-rule`.

It is older than M6.2: `escort.ts` from cdba23ca, run from the same saved state at turn 2975, stalls the same way with 7 stuck events.

## Acceptance criteria
- [ ] With two members needing an escort on one floor, the party brings both out without a stuck event.
- [ ] A fixed-seed, hand-built map test covers it and fails without the fix.
- [ ] Escorts with one stranded member work as before.
- [ ] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

## Notes
- The code is `src/sim/combat/escort.ts` (`act.escort_ally`, `act.head_out_escorted`, `patientFor`).
- Peer review: High (AI rules).

## Log
- 2027-01-01: Found by Claude while tracing stuck events for the M6.2 summary (ETH-475), on c618464a.
