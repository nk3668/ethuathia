---
id: ETH-382
title: Find out why Delve and Cautious parties trigger stuck detection so often
type: bug
status: done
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
- [x] The cause of the Delve explore and descend events is known, with a seed that shows it
- [x] The cause of the Cautious rest events is known, with a seed that shows it
- [x] Each cause is fixed, or the Log says why it is harmless
- [x] Seed 10 on Cautious no longer reaches the turn cap, or the Log says why it should
- [x] A test covers each fix

## Spec (approved by Nate, 2026-12-23)
**Findings** (10 seeds per stance, party of three, sections off; the counts above reproduce exactly)
- **Delve, 183 of 265 events:** with an enemy in sight that nobody needs to fight, Delve isn't ready to head down, so the adventurer explores instead. One step later the enemy is out of sight, Delve is ready, and it steps back. The two rules undo each other until stuck detection drops one. Seed 1, turn 339 shows it. In all but 3 of the 183, a threat in sight was what blocked Delve.
- **Delve, the rest:** 82 events. Many are "back off" events that follow a flip; the others weren't traced one by one.
- **Cautious, 40 of 76:** resting after three or more flights without recovering (ETH-189). The rule works as designed and is only reported as stuck. Another 9 are the same rule once it has given up on getting past a foe.
- **Cautious, seed 10:** two members need an escort at once on the way out. Brannoc waits for Oren, the escort, while Oren stays with Mira until Mira recovers. Brannoc's wait is dropped and retried seven times. The run isn't locked, but it loses about 600 turns there and meets the 6,000-turn cap on floor 9, still climbing.
- **Wrong number in the log:** the rest message says "until HP is back to 60%", but a Cautious adventurer rests to 75%.

**Changes**
1. **Exploring gives way to the stairs.** Where a stance's share of the floor is seen, the stairs are known and only a threat in sight holds the stance back, `act.explore` stands down and the baseline's own `act.descend` runs. No rule is added and no rule's index moves. Fighting, fleeing, healing and looting still come first. It applies to Delve and Reckless.
2. **Two hurt members wait together.** An escorted member no longer waits for someone who is staying with another resting member. It rests beside them until both can go.
3. **Resting is not stuck (Nate).** The rest after repeated flights becomes its own `recovering` event, with its own log line and trace, and leaves the stuck counts, as `zoneTolerated` did in ETH-323. Giving up on getting past a foe stays a stuck event.
4. **The rest message gives the stance's own number.**

**Checks**
- T0 on Steady and Plunder: play must match the base in every seed. Any hash that moves is explained by the renamed event or the corrected text.
- The table above is run again after the change, on the same seeds. Expected: no explore and descend flips, and seed 10 doesn't stand waiting. If seed 10 still meets the cap, the Log says why.
- Events left over on Delve after change 1 are traced, and fixed or explained.
- Tests: a hand-built map for the flip, for Delve and for Reckless; two members who both need an escort; the new event in the log, trace and harness.
- **Save impact:** none expected.

## Notes
- The causes above are not known yet: only the counts were read.
- An AI rule change, so it needs T0 and a careful review.

## Log
- 2026-12-22: Created from the ETH-376 smoke runs in Wave 13. Not placed in a wave yet.
- 2026-12-23: Placed in M5.6 Wave 15 by Claude (Nate left the choice): AI fixes should land well before the balance capstone. Nate allowed merging this wave's item PRs into `m56-wave-15` after Claude's checks and a fresh-context Claude review, as this wave's waiver of an outside review. Specs still need Nate's approval, and the PR to `main` waits for Nate.
- 2026-12-23: Causes traced and spec drafted. Nate decided: a recovery rest gets its own notice and no longer counts as stuck.
- 2026-12-23: Spec approved by Nate. To be built on `eth-382-stuck-events`, from `m56-wave-15`, beside ETH-306 and ETH-307. Sonnet builder, Opus review. Peer review: High (AI rules), waived for this wave's item PRs (above).
- 2026-12-23: Started on `eth-382-stuck-events`, from `m56-wave-15` with ETH-387 (#361) merged; worktree `.claude/worktrees/eth-382`.
- 2026-12-23: Done in [#363](https://github.com/nk3668/ethuathia/pull/363). 4,557 tests pass with ETH-306 merged in. Stuck events over the same 10 seeds: Delve 265 to 54, Cautious 76 to 23.
- 2026-12-23: T0 over 20 seeds each on Steady solo, a Steady and a Plunder party of four and `uf_ready`: 77 of 80 runs match in every hash. The other three (solo 18, four 8, Plunder 20) differ only by the renamed event and its missing "stuck" chronicle entry.
- 2026-12-23: A fresh-context Claude review found no blockers. Its main finding: a wounded Delve adventurer with no healing walked into a threat that exploring steers clear of (ETH-148). Exploring no longer gives way for them. That raised Delve from 28 events to 54: 4 are the old flip for the wounded, kept as the price of avoiding the threat, and most of the rest are the two faults below. The orchestrating session checked the fixes; there was no second review round.
- 2026-12-23: Left over on Delve and filed: a party waiting at the stairs for a member resting far off (ETH-388, seeds 5 and 8), and a flip between looting and the stairs (ETH-389, seeds 3 and 6). The rest are a few single events, among them Bulwark's guard rule against exploring, and one intended give-up.
- 2026-12-23: Cautious seed 10 still meets the turn cap. The repeated escort wait is gone. The party turns for home on turn 5,110 from floor 12, and then rests on floor 10 beside Mira, whose escorts failed (the ETH-370 rule).
