---
id: ETH-374
title: Check whether two helpers can swap places forever while waiting for an ally
type: bug
status: done
priority: P2
milestone: M6.1
epic: adventurer-ai
size: S
depends_on: []
created: 2026-12-22
updated: 2026-12-29
---

## Summary
`act.wait_for_ally` may let two helpers trade places forever in a corridor on the way to a resting ally.

## Why
Each helper wants the other's tile, and waiting members agree to swap. This was read from the code and has not been reproduced.

## Acceptance criteria
- [x] A hand-built corridor map with two helpers and a resting ally shows whether the loop happens.
- [x] If it does, the helpers settle, and a fixed-seed test covers it. If it doesn't, the test stays and the item is closed with the finding.

## Notes
See `willingToSwap` (`src/sim/ai/navigate.ts`) and `src/sim/combat/escort.ts`. Found in the ETH-370 build (M5.6 Wave 8). Peer review: High if AI code changes.

## Log
- 2026-12-22: Filed at Nate's request while planning M5.6 Wave 9.
- 2026-12-25: Reproduced in ordinary runs on `main` (e436c120) during ETH-421, and raised to P2. Two helpers undid each other's `act.wait_for_ally` swap within 6 turns 399 times in one run (Old Delve, party of 4, seed 5) and 420 times in another (Underfold, `--preset progressed --party 4`, seed 9). On the ETH-421 branch (7ab6186f) the total was higher, because parties wait for a resting ally more often. Nate agreed to have it fixed.
- 2026-12-28: Planned for M6.1 wave 3, Claude's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-29: Claimed by Claude for M6.1 wave 3 with ETH-426, wave branch `m61-wave-3`, branch `eth-374`, worktree `.claude/worktrees/eth-374`. Planned fix: in `act.wait_for_ally`, queue behind a member whose last decision was also `act.wait_for_ally` instead of swapping with them. `willingToSwap` doesn't change.
- 2026-12-29: Built in 61892a78, PR [#485](https://github.com/nk3668/ethuathia/pull/485). `act.wait_for_ally` queues behind a member whose last decision was the same rule. Typecheck, lint and 6,703 tests pass, and the 4 new tests in `test/sim/waitForAlly.test.ts` fail without the fix. Solo runs are identical over 20 seeds in both dungeons. Party of 4, 20 seeds: swaps undone within 6 turns 624 to 0 (Old Delve) and 1160 to 0 (Underfold), deaths 27 and 80 unchanged, depth 10.40 unchanged and 8.70 to 8.65, stuck events 8 to 8 and 7 to 9. Both new stuck events are in Underfold seed 14 (Explore and Flee), about 2,500 turns after its last queueing decision, and were not investigated. The two runs logged on 2026-12-25 no longer showed the loop, even before the fix.
- 2026-12-29: Known limits: a queued helper can stay outside its own close distance until the rest ends, further with mixed formations. With two allies resting in a winding corridor, two helpers could queue for each other until one rest ends (read from the code, not reproduced).
- 2026-12-29: Claude checked scope and evidence, no findings. The same loop in `act.go_back_for_ally` is filed as [ETH-469](ETH-469-escort-helpers-endless-swap.md). High, so its peer review comes with the wave 3 PR.
- 2026-12-29: Peer-reviewed by Gemini on [#488](https://github.com/nk3668/ethuathia/pull/488#issuecomment-8208631263) at bb4cb870; approved with no blockers.
