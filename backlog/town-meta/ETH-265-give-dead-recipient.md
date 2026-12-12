---
id: ETH-265
title: Clear queued gives when the last recipient dies
type: bug
status: idea
priority: P2
milestone: M5.4.1
epic: town-meta
size: S
depends_on: [ETH-216, ETH-256]
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Resolve stale Give orders when only the giver survives to use the stairs.

## Why
In a two-member party, queue a Mending Draught for the other adventurer. Let the recipient die and descend. The single-survivor check skips cleanup, leaving the order queued without a drop event.

## Acceptance criteria
- [ ] Reproduce the two-member case. Clear the order once by the next stairs, explain why and leave the item with the giver.
- [ ] Check revival before departure under the agreed timing, and preserve valid orders for other living recipients.
- [ ] Verify save and reload cannot restore a canceled order or duplicate its message.

## Notes
The review covered PRs #231 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/items/handover.ts](../../src/sim/items/handover.ts).

Should cancellation happen on death or at the next stairs, allowing a revival before departure?

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 3 (ETH-265).
