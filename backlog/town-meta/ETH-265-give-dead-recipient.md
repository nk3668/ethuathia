---
id: ETH-265
title: Clear queued gives when the last recipient dies
type: bug
status: done
assignee: codex
priority: P2
milestone: M5.4.1
epic: town-meta
size: S
depends_on: [ETH-216, ETH-256]
created: 2026-12-12
updated: 2026-12-14
---

## Summary
Keep queued Give orders through a possible revival. Warn while either participant is fallen and cancel unresolved orders at the next stairs transfer, even with a single survivor.

## Why
In a two-member party, queue a Mending Draught for the other adventurer. Let the recipient die and descend. The single-survivor check skips cleanup, leaving the order queued without a drop event.

## Acceptance criteria
- [x] Reproduce the two-member case. At the next stairs transfer, cancel each queued Give whose recipient or giver remains fallen, even if only one adventurer survives. Emit one explanation per canceled order and move no items for it.
- [x] Identify the fallen participant in the queued order and warn that the order will cancel at the next stairs unless they revive. Preserve manual cancellation.
- [x] If both participants are alive again before the transfer, clear the warning and process the original order under the normal item, capacity and allowance rules. Preserve unrelated valid orders.
- [x] Verify save and reload cannot restore a canceled order or duplicate its message.

## Notes
The review covered PR #231 and reproduced this on `m54` at `ddc6f08`. Start with [src/sim/items/handover.ts](../../src/sim/items/handover.ts). At the existing stairs transfer point, check orders on fallen givers as well as living ones before skipping a single-survivor swap.

## Review decisions
1. **B.** Hold incoming orders until the next stairs transfer so the recipient can revive.
2. **B.** Show a pending warning, for example “Bram has fallen. This transfer will cancel at the next stairs unless Bram revives.”
3. **B.** Apply the same timing to outgoing orders from a fallen giver. A revival preserves the original queue position.

## Approved spec

- Keep each queued stairs Give on its original giver, in its original position, while either participant is fallen. The queued row identifies every fallen participant and says the order will cancel at the next stairs unless they revive. Compute the warning from current state, so it disappears on revival. Keep the item name subject to the giver's existing identification knowledge. Keep each row and its manual Cancel action accessible even when the giver is fallen; cancellation removes only that order.
- At the existing floor-change swap point, wait until every living party member has arrived on the destination floor, as today. Before the single-survivor shortcut and before item, allowance or capacity validation, inspect queues on all party givers, including fallen ones. Cancel each order whose giver or recipient is still fallen, with one `giveDropped` explanation identifying the fallen participant(s), and do not move its items or spend allowance. Remove it from state in the same pass. Do this on both ascent and descent; do not cancel merely because someone died, a single member used stairs before the others arrived, or the game was saved.
- Process surviving orders in their existing party and queue order using the current item matching, capacity, allowance, and deferral rules. A revived participant retains the original order and position. Unrelated valid orders and the AI and stash passes keep their existing behavior. Missing or invalid recipients continue through existing terminal handling; this fix does not create a new revival mechanic or change immediate Give orders.
- Expose warnings through the existing share snapshot and queued Give UI, including a way to reach fallen givers' queues. Keep the existing unqueueGive command, which accepts fallen party members. Do not expose fingerprints or unknown item identities. No persisted fields or save version change are needed: derive warnings from current entities and retain the existing serialized queue. A save before arrival retains the order; a save after cancellation retains its absence and does not replay the cancellation event.

## Display decisions and alternatives

The timing, warning and symmetric fallen-giver treatment are already decided in Review decisions above. One presentation detail remains:

1. **Fallen giver's queue:** show its existing queued rows and Cancel controls on the fallen member's card (recommended) or show them in a separate party-wide queue. The card keeps each order with its owner and preserves manual cancellation without adding a second queue interface.
2. **Both participants fallen:** name both in one warning and one cancellation explanation per order (recommended) or list each name on a separate line within the same warning. One sentence keeps the queue compact while making the revival condition clear.

## Verification coverage

- Reproduce the reported two-member recipient death and actual stairs transition; assert the order survives until arrival, then is removed with one explanation, no item movement, and no repeat on a later transition. Repeat for a fallen giver, both fallen with another survivor, multiple affected orders, and both ascent and descent.
- With living members split across floors, verify cleanup waits for the last arrival. Test a revival before arrival for giver and recipient, preserving queue position and normal capacity/allowance deferral. Combine canceled and valid orders, including shared stacks and stash allowance, to verify unaffected transfers and item conservation.
- Exercise snapshot and UI warnings, naming one or both fallen participants, clearing on revival, keeping item identity secret, and canceling a fallen giver's order manually. Round-trip a pending order before arrival and a canceled order afterward; verify no restored queue or duplicate cancellation message.
- Run `npm run check` and the applicable 20-seed identity comparison and short enabled smoke run after implementation; extended 200-seed runs remain on hold. Recheck the spec against the integration branch after Wave 5 merges.

## Optional thematic ideas

None proposed; this is a targeted queue cleanup fix.

## Log
- 2026-12-12: Filed for individual review with Nate in M5.4.1 on `m541`, proposed Wave 3 (ETH-265 and ETH-270).
- 2026-12-12: Nate accepted B for all three design questions. Implementation has not started.
- 2026-12-12: Ready for Codex in M5.4.1 Wave 3 on `m541`. Nate will review the item spec before implementation.
- 2026-12-13: Codex claimed M5.4.1 Wave 6 (ETH-265 and ETH-277) on m541-eth-265 in .claude/worktrees/m541-eth-265 from m541 at fb4443b. Nate authorized specs while Wave 5 remains open. Recheck after Wave 5 merges and wait for spec approval before implementation.
- 2026-12-13: Drafted spec for Nate's review; prior timing and warning decisions remain in force. Implementation awaits approval and a Wave 5 integration recheck.
- 2026-12-13: Nate approved the spec and both Wave 6 tickets' recommendations. Keep queued Give warnings and Cancel on the fallen giver's card. Name both fallen participants in a single warning and emit one explanation per canceled order. The three earlier timing and revival decisions stand. PR #248 clears possession without clearing queued Gives. Rechecked m541 at 8ca3d22. Recheck again after Wave 5 PR #249 merges before implementing.
- 2026-12-13: Nate clarified that only an actual dependency on the preceding wave warrants a callout. This item has none. Started implementation and rechecked the approved behavior after integrating m541 at 1224649. No spec or save format changes were needed.
- 2026-12-13: Tests cover both roles, both fallen, split floors, mixed orders, ascent and descent, queue order, manual cancellation, and reload before and after cleanup. In Edge at 1440 × 960 the warning cleared on revival, Cancel removed the queued order, and there was no overflow or console error. Full npm run check passed on m541 at 1224649 with the item changes (3250 tests). The 20-seed comparison against 1224649 matched all 20 state hashes. The enabled smoke run on the earlier 8ca3d22 base had 20 victories and no deaths (Bucket Brigade and party stash enabled with two adventurers). Extended 200-seed runs remain on hold.
- 2026-12-13: Opened [PR #251](https://github.com/nk3668/ethuathia/pull/251) against m541 for independent review.
- 2026-12-13: Self-reviewed the published diff at 26344f3 against m541 (1224649). Checked arrival timing, revival, manual cancellation, single-survivor cleanup, log count, and save round trips against the approved criteria. No actionable findings, review comments or CI results. The full checks and seed results above cover the published code. Independent review pending.
- 2026-12-14: Independent review of 4fac5c9 on [PR #251](https://github.com/nk3668/ethuathia/pull/251) found no blockers. Matched the pack styling with a shallow queue selector, reset both UI stores after tests, and added coverage for unknown items, Call Back, capacity and allowance deferrals, mixed-stack conservation and shared stash allowance. Edge verified warning layout, revival and cancellation without console errors. Integrated #252 at e1cdb45 before the final check. Full npm run check passed (3267 tests). Review changes leave simulation behavior unchanged, so the 20-seed results above still apply. Extended 200-seed runs remain deferred. Closing ETH-265 into m541. Wave 7 is ETH-274 and ETH-270.
