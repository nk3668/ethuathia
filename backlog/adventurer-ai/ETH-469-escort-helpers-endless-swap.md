---
id: ETH-469
title: Stop two helpers swapping places forever on the way back to a stranded ally
type: bug
status: pending-review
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
- [ ] On the map below, the helpers settle, the escort starts and the party leaves.
- [ ] A fixed-seed test covers two and three helpers, and fails without the fix.
- [ ] A member heading somewhere else still gets past a queueing helper.
- [ ] Stuck events, deaths and depth over 20 seeds are compared before and after in both dungeons.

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
