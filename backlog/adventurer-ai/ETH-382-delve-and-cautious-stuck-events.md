---
id: ETH-382
title: Find out why Delve and Cautious parties trigger stuck detection so often
type: bug
status: idea
priority: P2
milestone: M5.6
epic: adventurer-ai
size: M
depends_on: []
created: 2026-12-22
updated: 2026-12-23
---

## Summary
In the headless harness, parties of three on Delve and Cautious trigger stuck detection far more often than parties on Steady, Plunder or Reckless. Find the causes and fix them, or show that they are harmless.

## Why
Found during the ETH-376 smoke runs. A stuck event means an adventurer made no progress and had a rule dropped for a while, so the player may see the party dither. The default checks use Steady, so they don't show this.

## What was measured
`npm run sim -- --seeds 10 --preset progressed --party 3 --stance NAME --stuck-by-rule`, on `eth-376-party-enters` with no bonus section:

| Stance | Stuck events | Runs with any | Runs at the turn cap | Rules most often involved |
|---|---|---|---|---|
| Delve | 265 | 9 of 10 | 0 | `act.explore` 108, Delve's own `act.descend` 100, `act.back_off` 43 |
| Cautious | 76 | 10 of 10 | 1 (seed 10) | `act.rest` while recovering 40, `act.rest` with cycle blocked 9, `act.flee` 9 |
| Plunder | 8 | 4 of 10 | 0 | |
| Steady | 2 | 2 of 10 | 0 | |

With the test section open the counts were similar (Delve 216, Cautious 74, with two runs at the turn cap), and no event named a section rule. So ETH-376 didn't cause this.

## Acceptance criteria
- [ ] The cause of the Delve explore and descend events is known, with a seed that shows it
- [ ] The cause of the Cautious rest events is known, with a seed that shows it
- [ ] Each cause is fixed, or the Log says why it is harmless
- [ ] Seed 10 on Cautious no longer reaches the turn cap, or the Log says why it should
- [ ] A test covers each fix

## Notes
- The causes above are not known yet: only the counts were read.
- An AI rule change, so it needs T0 and a careful review.

## Log
- 2026-12-22: Created from the ETH-376 smoke runs in Wave 13. Not placed in a wave yet.
- 2026-12-23: Placed in M5.6 Wave 15 by Claude (Nate left the choice): AI fixes should land well before the balance capstone. Nate allowed merging this wave's item PRs into `m56-wave-15` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. Specs still need Nate's approval, and the PR to `main` waits for Nate.
