---
id: ETH-265
title: Clear queued gives when the last recipient dies
type: bug
status: in-progress
assignee: codex
priority: P2
milestone: M5.4.1
epic: town-meta
size: S
depends_on: [ETH-216, ETH-256]
created: 2026-12-12
updated: 2026-12-13
---

## Summary
Keep queued Give orders through a possible revival. Warn while either participant is fallen and cancel unresolved orders at the next stairs transfer, even with a single survivor.

## Why
In a two-member party, queue a Mending Draught for the other adventurer. Let the recipient die and descend. The single-survivor check skips cleanup, leaving the order queued without a drop event.

## Acceptance criteria
- [ ] Reproduce the two-member case. At the next stairs transfer, cancel each queued Give whose recipient or giver remains fallen, even if only one adventurer survives. Emit one explanation per canceled order and move no items for it.
- [ ] Identify the fallen participant in the queued order and warn that the order will cancel at the next stairs unless they revive. Preserve manual cancellation.
- [ ] If both participants are alive again before the transfer, clear the warning and process the original order under the normal item, capacity and allowance rules. Preserve unrelated valid orders.
- [ ] Verify save and reload cannot restore a canceled order or duplicate its message.

## Notes
The review covered PR #231 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/items/handover.ts](../../src/sim/items/handover.ts). At the existing stairs transfer point, check orders on fallen givers as well as living ones before skipping a single-survivor swap.

## Review decisions
1. **B.** Hold incoming orders until the next stairs transfer so the recipient can revive.
2. **B.** Show a pending warning, for example “Bram has fallen. This transfer will cancel at the next stairs unless Bram revives.”
3. **B.** Apply the same timing to outgoing orders from a fallen giver. A revival preserves the original queue position.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 3 (ETH-265 and ETH-270).
- 2026-12-12: Nate accepted B for all three design questions. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 3 on `m541`. Nate will review the item spec before implementation.
- 2026-12-13: Codex claimed M5.4.1 Wave 6 (ETH-265 and ETH-277) on m541-eth-265 in .claude/worktrees/m541-eth-265 from m541 at fb4443b. Nate authorized specs while Wave 5 remains open. Recheck after Wave 5 merges and wait for spec approval before implementation.
