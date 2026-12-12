---
id: ETH-256
title: Prevent oversized transfers from waiting forever at stairs
type: bug
status: in-progress
assignee: codex
priority: P1
milestone: M5.4
epic: town-meta
size: M
depends_on: [ETH-216, ETH-245]
created: 2026-12-11
updated: 2026-12-12
---

## Summary
Handle stacks larger than the per-adventurer limit for queued gives and stash withdrawals.

## Why
Queue three potions for an ally with ample capacity. Each floor allows only two incoming items, so retrying the whole stack can never succeed.

## Acceptance criteria
- [ ] Reproduce with a three-potion stack on both transfer paths and a two-item limit.
- [ ] Let the player request a legal quantity. Split oversized requests across floors or reject them up front with an actionable explanation.
- [ ] Respect the shared allowance when gives and withdrawals compete. A temporary lack of room can still defer a legal order.
- [ ] Test consecutive floor changes, cancellation and an oversized order loaded from a save. Account for every copy, including mixed stacks.

## Notes
Check GiveControls.tsx and StashControls.tsx alongside src/sim/items/handover.ts and stashPass.ts. Both controls currently request the entire stack.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 2 on m54 (ETH-256 and ETH-259). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-12: Codex claimed M5.4 Wave 2 (ETH-256 and ETH-259) for reproduction and spec review on m54-eth-256 in .claude/worktrees/m54-eth-256, targeting m54. Implementation awaits Nate’s spec approval.
