---
id: ETH-469
title: Stop two helpers swapping places forever on the way back to a stranded ally
type: bug
status: done
priority: P2
milestone: M6.2
epic: adventurer-ai
size: S
depends_on: [ETH-374]
created: 2026-12-29
updated: 2026-12-31
---

## Summary
Two helpers going back for a stranded ally (`act.go_back_for_ally`) can trade places forever where a corridor turns, so the escort never starts.

## Why
`approach` in `src/sim/combat/escort.ts` queues behind the member ahead only if that member is strictly nearer the ally in a straight line. Where a corridor turns, two neighboring tiles can be equally near, so each helper takes the other's tile in turn. The party doesn't leave while it lasts.

## Acceptance criteria
- [x] On the map below, the helpers settle, the escort starts and the party leaves.
- [x] A fixed-seed test covers two and three helpers, and fails without the fix.
- [x] A member heading somewhere else still gets past a queueing helper.
- [x] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

## Notes
- To see it: a one-tile corridor on row 1 from the stairs up at (1,1) to (12,1), then south to (12,5). The stranded ally is at (3,1) and the helpers at (12,5) and (12,4), in that party order, both 9 tiles from it. Stick together, no monsters, the party leaving (`run.leaving`), the ally at 27% HP with `fleeCycle.blocked` set. Result: 200 swaps in 100 turns, and no escort. The same with a third helper at (12,3).
- ETH-374 fixed the same loop in `act.wait_for_ally` by queueing behind a member whose last decision was the same rule, whatever the distance (`helperAhead` in `recover.ts`). The same check may do here.
- Not yet seen in an ordinary run.
- Peer review: High (AI rules).

## Log
- 2026-12-29: Reproduced on a hand-built map by the ETH-374 builder on `m61-wave-3` (5bc3d8bb), and filed by Claude. Not planned into a wave yet; Nate decides.
- 2026-12-30: Moved from `later` to M6.2 (Nate).
- 2026-12-30: Planned for M6.2, wave 1, Codex's lane (Nate). Nate approved the acceptance criteria as written; a new design question goes back to Nate.
- 2026-12-30: Codex claimed ETH-469 on eth-469 in .claude/worktrees/eth-469, M6.2 wave 1 (m62-wave-1, Codex items ETH-469 and ETH-462). Acceptance criteria approved.
- 2026-12-31: [#510](https://github.com/nk3668/ethuathia/pull/510) into m62-wave-1, implementation 948dfb66. Scope and evidence checked, no findings or review comments. Resolved only the index row conflict against ddb2881d. High for AI rules, peer review on the wave PR.
- 2026-12-31: Done in #510. The fixed-seed two- and three-helper cases went from 200 swaps in 100 turns to an escort and exit. A retreating member still passes. All 26 focused tests passed. Typecheck and lint passed. First check 6,790/6,801 under load, two-worker check 6,799/6,801 with two timeouts, then headless 26/26 and soak 6/6 passed separately at unchanged limits. Logs under %TEMP%/eth469-m62, including recovery.log. T0 against cdba23ca and four-member comparisons matched every hash for 20 seeds per dungeon. Stuck events / deaths / mean depth unchanged in Old Delve solo 4 / 17 / 9.20 and four 6 / 28 / 10.45, Underfold solo 2 / 20 / 4.00 and progressed four 2 / 80 / 9.20. Extended runs on hold. Peer review on the wave PR.
- 2026-12-31: [Wave review](https://github.com/nk3668/ethuathia/pull/511#issuecomment-8270323478) approved fc1b2e07 and suggested extending the fix to helpers separated during an active escort. Fixed in c5e93287 on m62-wave-1. On BEND, two and three helpers exchanged places 110 and 200 times before the fix. Both now queue for the same ally after at most one swap and leave. All 28 escort tests and the full three-worker npm run check passed (6,928 tests, 501 files).
- 2026-12-31: Four-member comparison against fc1b2e07 with npm run sim -- --seeds 20 --party 4 --jobs 3 --compare fc1b2e07 --stuck-by-rule, adding --dungeon underfold --preset progressed for the second run. All 20 hashes matched per dungeon. Stuck events / deaths / mean depth unchanged at 2 / 32 / 10.25 in Old Delve and 7 / 80 / 9.45 in Underfold. Logs in %TEMP%/eth469-m62/active-{before,after,check,old-delve,underfold}.log. The follow-up awaits a peer recheck on #511.
