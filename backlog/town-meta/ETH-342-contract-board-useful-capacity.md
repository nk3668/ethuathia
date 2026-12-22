---
id: ETH-342
title: Explain when extra contract slots cannot add another objective
type: chore
status: done
priority: P2
milestone: M5.6
epic: town-meta
size: S
depends_on: [ETH-210]
created: 2026-12-17
updated: 2026-12-22
---

## Summary
A player can spend 7,500 Renown on the Third Contract Board and give up the Council of Habits without gaining another playable objective. Explain when the current contract pool limits the benefit.

## Why
`src/content/town/guildHall.ts:509–526` grants capacity even when the player already has two slots. The only repeatable non-building contract is Recover the relic. `src/meta/prepare/contracts.ts:63–73` permits one building quest and no duplicates, so at most two slots can be filled today.

## Acceptance criteria
- [x] Show the difference between owned capacity and currently usable choices before purchase and in Prepare. Account for completed building quests and the selected dungeon.
- [x] Test a profile with two slots, an eligible building quest and a third board offer, and a profile with no remaining building quests.
- [x] Keep slot grants, respec, saved profiles and the one-building-quest limit intact. Let the explanation adapt when the M6 pool expands.

## Spec
Explanation only; buying stays allowed (approved by Nate, 2026-12-22).

- `contractRoom(profile, dungeonId?)` (`src/meta/prepare/contractRoom.ts`) works out the most contracts one run could hold, ignoring slots, from the Prepare rules: every available contract once, at most one building quest. Without a dungeon it takes the best over the open dungeons. It also says whether a building quest not offered yet could fill a slot later.
- Town: every node that grants a `contractSlots` slot has a "Right now" fact (tooltip and detail card) saying how many contracts a run could take, how many slots there are, whether the slot would be used (or, when owned, how many stay empty), and why.
- Prepare: a note under the contracts list, only when the slots outnumber what the picked dungeon can fill. It names another open dungeon that would fill more.
- Unchanged: slot grants, purchase and respec rules, saved profiles, the one-building-quest limit and content numbers.

## Notes
This is feedback on how the purchase is explained. Preserve Nate’s four-slot design. ETH-028 covers the broader M6 contract picker and slot feature.

## Log
- 2026-12-17: Filed in the [M5.5 merge review](../M5.5-REVIEW.md) at `b9199e5` from [#292](https://github.com/nk3668/ethuathia/pull/292).
- 2026-12-21: Moved from M5.5.1 to M6.1 (Nate).
- 2026-12-21: Moved from M6.1 to M5.6, to be done before M6 starts (Nate).
- 2026-12-22: Wave 6 on m56-wave-6 with ETH-355. Nate approved the spec and chose to explain the limit rather than block the purchase.
- 2026-12-22: Done. npm run typecheck and lint clean; npm test 319 files, 3991 tests passed. Town and Prepare checked in the dev server with no console errors. No sim runs (UI and meta text only). Peer review: Low to Medium (UI reads new derived data; no saves or economy values).
- 2026-12-22: PR [#324](https://github.com/nk3668/ethuathia/pull/324) into `m56-wave-6`. Self-review of `c0756ab9` asked for an import space and a test of the two-dungeon wording, both fixed in `e5d16693` (46 focused tests pass). Nate authorized merging this wave's item PRs into the wave branch.
