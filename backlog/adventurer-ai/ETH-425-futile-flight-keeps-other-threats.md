---
id: ETH-425
title: Keep fleeing other foes after giving up on a faster pursuer
type: bug
status: done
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
- [x] After the give-up, the flight goes on against any other threat, and ends if there is none.
- [x] A fixed-seed test covers a faster ranged pursuer and a second foe at 50% HP, and fails without the fix.
- [x] The adventurer doesn't switch back and forth between the two foes.
- [x] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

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
- 2026-12-29: Implemented at `7e37d30a`. Three regressions failed before the fix and all 44 focused tests passed afterward. Edge checked Flee help and both one-time log messages with no overflow or console errors.
- 2026-12-29: `npm.cmd run check` at `7e37d30a` passed typecheck and lint. Vitest passed 6,702/6,703 with one ETH-145 timeout at 60 s. The full headless.test.ts file passed 26/26 alone with one worker and the original timeout in 35.40 s.
- 2026-12-29: Compared seeds 1–20 with `--stuck-by-rule` against `5bc3d8bb`. Old Delve solo, Old Delve four and Underfold four kept 5, 8 and 7 stuck events with identical rule counts, 16, 27 and 80 deaths and no caps. Mean depths stayed 9.15 and 10.40 and rose from 8.70 to 8.75. Changed hashes were Old Delve four seed 20 and Underfold seeds 4 and 16. The first two continued fleeing. The last held once at 1 HP and died the next turn. No alternating rushes.
- 2026-12-29: Opened [#486](https://github.com/nk3668/ethuathia/pull/486) into `m61-wave-3`. Verified scope and evidence at `7e37d30a`. No scope findings, comments, reviews or CI checks listed. Merged wave base `ff81dd3d` into the item branch to reconcile adjacent index rows after ETH-374 closed. High for AI rules, with peer review on the wave PR.
- 2026-12-29: Claude checked scope and evidence for the wave, no findings, and merged [#486](https://github.com/nk3668/ethuathia/pull/486) into `m61-wave-3`. High, so its peer review comes with the wave 3 PR (Gemini).
- 2026-12-29: Peer-reviewed by Gemini on [#488](https://github.com/nk3668/ethuathia/pull/488#issuecomment-8208631263) at bb4cb870; approved with no blockers. Added a live-step regression test in test/sim/fleeKiter.test.ts and closed wave 3 records on m61-wave-3.
