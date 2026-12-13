---
id: ETH-256
title: Prevent oversized transfers from waiting forever at stairs
type: bug
status: done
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
- [x] Reproduce with a three-potion stack on both transfer paths and a two-item limit.
- [x] Let the player request a legal quantity. Split oversized requests across floors or reject them up front with an actionable explanation.
- [x] Respect the shared allowance when gives and withdrawals compete. A temporary lack of room can still defer a legal order.
- [x] Test consecutive floor changes, cancellation and an oversized order loaded from a save. Account for every copy, including mixed stacks.

## Notes
Check GiveControls.tsx and StashControls.tsx alongside src/sim/items/handover.ts and stashPass.ts. Both controls currently request the entire stack.

## Reproduction

Two temporary Vitest cases used seed 3, two hand-built floors without monsters, and an empty receiving pack with capacity for all three Mending Draughts. With the stairs allowance set to two, the default-quantity `queueGive` and `orderStash: queueWithdraw` commands each accepted a quantity of three. After descending, ascending, and descending again with both members, each arrival logged “can take no more this time.” Both cases still had all three potions at the source, none in the receiving pack, and a three-item order in the queue. Both cases passed against the current behavior and the temporary tests were removed.

## Approved spec

- Give and stash withdrawal each get a quantity picker beside the stairs action when there is a choice. Offer whole numbers from 1 to the lesser of the stack size and the current stairs allowance, defaulting to that maximum. Show the quantity that will be queued and explain the per-adventurer allowance. For queued gives, calculate the existing carry hint from the selected quantity using the per-copy weight. Use the run's allowance, including Brigade Drill ranks. Turn-cost actions and stairs deposits keep their current quantity behavior.
- Validate the bound when accepting either stairs command. If an explicit or default quantity exceeds the allowance, reject it and tell the player how many may be queued. At execution, a legal order waits intact when the receiving pack lacks room or earlier transfers have used too much allowance. The existing order of passes stays in effect. Gives and stash withdrawals share the same per-receiver count on each arrival, and the next arrival starts a fresh count. Existing queue cancellation continues to remove the selected order.
- Existing saves can contain orders above the current allowance. Load them as-is so players can still cancel them. On the next eligible stairs pass, remove an oversized order and log the requested quantity, allowance, and instruction to queue a smaller amount. Leave the contents in place. Handle this before checks for temporarily full packs or spent allowance so an impossible order gets one terminal message. Keep the serialized shape and version.
- Change the two controls, the stash snapshot's allowance, the queue command validators, and the two stairs passes. Reuse the existing item transfer helpers for partial stacks and their seeded loot draws. Keep fingerprints internal and use the player's known item names. A successful partial transfer consumes the queued order and leaves the other copies at the source. It creates no remainder order.

## Options for Nate

1. **Oversized requests.** Require the player to select a legal amount (recommended), automatically move batches until the whole request completes, or offer both. Explicit quantities make the next transfer predictable and retain the approved whole-order deferral behavior when room or allowance runs short. Automatic batching would require tracking remainders and re-identifying mixed stacks after their composition changes.
2. **Oversized orders in existing saves.** Remove each on its first eligible arrival with a requeue message (recommended), clear it when loading, or convert it to a capped transfer or a batch sequence. Logging at the stairs preserves the inventory and makes the recovery visible. Conversion could move fewer copies than intended or authorize multiple transfers.

## Verification coverage

- Cover both controls and command paths with three potions and a two-item allowance, including explicitly selecting one or two, rejecting an oversized raw request, and reading a raised allowance. Check that Give's carry hint uses the selected quantity.
- With two legal orders competing for the same receiver, prove the combined intake stays within the cap and the deferred order can complete on a later floor. Also test deferral when a pack is temporarily full.
- Round-trip oversized saved gives and withdrawals, verify cancellation and one-time cleanup on separate paths, and check conservation across consecutive arrivals. Test partial transfers from mixed stacks and verify the sum of each variant across source and receiver, along with seeded repeatability and no hidden item data in messages.

## Log
- 2026-12-11: Captured from the M3 through M5.5 review of main at 22a576d. Static finding awaiting reproduction.
- 2026-12-11: Reassigned to M5.4 ahead of the second dungeon.
- 2026-12-11: Ready for M5.4 Wave 2 on m54 (ETH-256 and ETH-259). Reproduce before spec approval.
- 2026-12-11: Nate assigned implementation to Codex for M5.4.
- 2026-12-12: Codex claimed M5.4 Wave 2 (ETH-256 and ETH-259) for reproduction and spec review on m54-eth-256 in .claude/worktrees/m54-eth-256, targeting m54. Implementation awaits Nate’s spec approval.
- 2026-12-12: Confirmed both paths with two temporary Vitest cases and drafted the spec for Nate's review.
- 2026-12-12: Nate approved the bounded quantity picker with oversized request rejection and a one-time stairs message for oversized orders in existing saves.
- 2026-12-12: Implemented the approved behavior without changing the save shape. Focused handover, stash, stairs transfer, Give controls, and stash pack suites passed (68 tests).
- 2026-12-12: [PR #235](https://github.com/nk3668/ethuathia/pull/235) targets m54. npm run check passed on 8be457f (3,130 tests). All 20 simulation hashes matched bb4d7f5. A local Edge check confirmed both selectors sent two by default and one when selected, with no overflow at 260px or 200px and no console errors. Extended 200-seed runs remain on hold. Awaiting independent review.
- 2026-12-12: Nate directed Codex review and merge in place of separate independent review. Codex signed off e47a64c for PR #235 into m54. Verified selected quantities, shared intake, saved-order recovery and mixed-stack conservation. Full check passed (3,130 tests), browser checks passed and all 20 hashes matched. Next after the Wave 2 context reset is Wave 3 (ETH-260).
- 2026-12-12: Nate requested a fix for the [shared-stack finding on #238](https://github.com/nk3668/ethuathia/pull/238#issuecomment-7656852459). [PR #239](https://github.com/nk3668/ethuathia/pull/239) from m54-eth-256-shared-stack into m54 keeps valid queued gives and withdrawals attached to the remaining copies after a partial transfer. Six regression cases failed before the fix. On e16ac4e all 23 stairs transfer tests and the full check (3,149 tests) passed, and all 20 simulation hashes matched aec7c86. Extended 200-seed checks remain on hold. Nate requested Codex review and merge into m54. Codex signed off on 0d2f937 after 78 focused tests passed and a four-member encounter confirmed that all three recipients received one mixed-stack potion each on both paths.
- 2026-12-12: Addressed the [PR #238](https://github.com/nk3668/ethuathia/pull/238) review findings on `m54`. Cross-queue pack stairs orders (`queueGive` and `queueDeposit`, including deferred gives) and destination-stack merges (deposit-to-stash and give-to-pack) now stay attached via `moveQueuedCopies` and `packStairsOrders`, while stale orders remain rejected; single-item stairs tooltips in `GiveControls.tsx` and `StashControls.tsx` omit `1 ×`; and the garbled apostrophe in `backlog/bestiary/ETH-259-lethal-spell-wake.md:86` is fixed. Verified with 30 stairs transfer tests, 41 focused tests, `npm run typecheck`, `npm run lint`, all 3,158 tests across 264 files (`--maxWorkers=4`), 20/20 matching T0 simulation hashes against `ddc6f08`, and `git diff --check`.
