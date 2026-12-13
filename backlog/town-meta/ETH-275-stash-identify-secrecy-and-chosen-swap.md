---
id: ETH-275
title: "Fix stash upgrade identify checks and equipStash chosen swap matching"
type: bug
status: idea
priority: P2
milestone: M5.4.1
epic: town-meta
size: M
depends_on: [ETH-245]
created: 2026-12-13
updated: 2026-12-13
---

## Summary
Check the adventurer's real pack for Identify scrolls and preferred weapons during stash upgrades, and deposit the exact replaced item in equipStash.

## Why
Two stash equipment issues affect Quartermaster's Cache runs (`ETH-245`): (1) `ACT_STASH_EQUIP_UPGRADE` and `runStashPass` call `bestUpgrade` on `withPack(actor, [...stashItems(state)])`, hiding Scrolls of Identify (which cannot enter the stash) and Range-preferred weapons in the adventurer's real pack from `canIdentifyFirst` and `preferredAvailable`; and (2) `equipStash` (`src/sim/items/stashActions.ts:154-164`) appends replaced gear `old` to the pack and finds it by `instanceFingerprint`, which strips `chosen`, depositing a `chosen: 'keep'` duplicate instead of `old`.

## Acceptance criteria
- [ ] Evaluate `canIdentifyFirst` and `preferredAvailable` against `actor`'s real pack when `ACT_STASH_EQUIP_UPGRADE` and `runStashPass` test stash gear.
- [ ] Deposit the exact unequipped `old` item/index in `equipStash` without matching an identical pack copy that differs only by `chosen`.
- [ ] Verify AI secrecy and `chosen: 'keep'` preservation with regression tests.

## Notes
Source: PR #231 (`ETH-245`, findings `S9-03`, `S9-05`).
- Files: `src/sim/items/stashRules.ts:69`, `src/sim/items/stashPass.ts:105`, `src/sim/items/stash.ts:193-195`, `src/sim/items/equipment.ts:294-296, 351-353, 464`, `src/sim/items/stashActions.ts:154-164`, `src/sim/items/inventory.ts:351-358`, `src/sim/items/actions.ts:328-331`.

## Log
- 2026-12-13: Created from post-M3 main merge review (PRs #157–#231 verified against origin/main 1d79bd1 and m541 ce9c58f).
- 2026-12-13: Aligned to M5.4.1 ahead of M5.5.
