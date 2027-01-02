---
id: ETH-480
title: Stop a wounded Delve member going back and forth between exploring and the stairs
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-473]
created: 2027-01-01
updated: 2027-01-01
---

## Summary
A badly hurt Delve member steering round a threat can step back and forth between exploring and the stairs until stuck detection steps in. First seen on staged maps, and since then in one ordinary run.

## Why
Exploring gives way to the stairs when only a threat in sight holds Delve back (ETH-382), but not while the adventurer is steering round a threat it avoids when wounded (ETH-148). On one tile the threat counts as avoided and exploring wins. On the next it doesn't, and the stairs win.

It is older than ETH-473's review fix, but that fix makes one staged case more common. A walk to the fountain used to end the flip, and during the cooldown it no longer does.

## Acceptance criteria
- [ ] How often it happens in ordinary Delve runs is measured.
- [ ] If it is worth fixing, a member in this state makes steady progress, with a fixed-seed test on a hand-built map that fails without the fix.
- [ ] A wounded member is still steered round a threat it avoids.

## Notes
- The code is `exploreYieldsToStairs` in `src/sim/ai/stanceRules.ts`. Letting exploring give way here could walk a wounded member past a threat, so the choice goes to Nate.
- To stage it: the hall of `test/sim/delveFountain.test.ts` with unexplored ground east of the fountain, a Vanguard at 40% HP, and the baseline fountain walk dropped. It alternates at x=17 and x=18.
- 90 staged layouts per line, runs with two or more turns back, before and after e46842a5:

| Dropped walk | 40% HP | 25% HP |
|---|---|---|
| baseline's | 14 → 29 | 53 → 27 |
| Delve's own | 26 → 26 | 27 → 27 |
| none | 2 → 2 | 53 → 53 |

Not all of the 25% cases are this flip: some are fleeing and then turning back to the fountain.

## Log
- 2027-01-01: Found by the agent that fixed Codex's finding on ETH-473, filed by Claude.
- 2027-01-01: Seen in an ordinary run while writing the M6.2 summary (ETH-475), on c618464a: Old Delve, seed 5, floor d11, turns 1885 to 2148, 6 stuck events, actor 43 between (34,7) and (35,7). To reproduce: npm run sim -- --seeds 1 --from 5 --party 4 --preset progressed --stance delve --bonus-sections none --stuck-by-rule.
