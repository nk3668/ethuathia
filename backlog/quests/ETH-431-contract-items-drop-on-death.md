---
id: ETH-431
title: Drop the relic and building-quest items when their bearer falls
type: bug
status: done
priority: P2
milestone: M6
epic: quests
size: S
depends_on: [ETH-027]
created: 2026-12-25
updated: 2026-12-26
---

## Summary
When the adventurer carrying the Ember Reliquary or a building-quest item dies, the item should fall to the floor so a survivor can pick it up.

## Why
A fallen party member keeps their whole pack, and nobody can take anything from it. One death can therefore make a run impossible to win unless the bearer is revived, and the game doesn't clearly say so.

## Acceptance criteria
- [x] A `recover` contract’s item falls where its bearer dies, whatever the cause of death, with a log line
- [x] A survivor fetches it before the party turns home, and on the way home under the Gather rules; the contract is complete again once it is carried
- [x] It is never duplicated, including when the bearer is revived
- [x] If nobody can still walk to it, the log and status say once that the contract can’t be completed this run
- [x] Contract, item and Codex text that describes the bearer falling is true

## Spec (approved by Nate, 2026-12-26)

**Outline**
- **Adds:** the relic and building-quest items fall with their bearer, as Gather goods do.
- **Player sees:** a log line, the item on the map, survivors going to get it.
- **Out of scope:** fetching after someone has left the floor (ETH-269).

**Rules**
- A `recover` item (the Ember Reliquary or any building-quest item) falls where its bearer dies, whatever the cause, with a log line. The rest of the pack stays on the body.
- **Before the party turns home:** the existing rule fetches it at any distance on that floor.
- **On the way home with the contracts done:** the Gather rules apply. Survivors go once no threat is near and only while nobody has left the floor, and give up after two interruptions or when the floor's time is up. After those limits run out, an item underfoot is still picked up if nothing threatening is in sight or adjacent. On another kind of retreat nobody makes a detour, but an adventurer standing on the item picks it up (Nate, 2026-12-26).
- A revived bearer doesn't get a second copy; the item stays on the floor until picked up.
- If it lies on a floor nobody can still walk to, the log and status say once that the contract can't be completed this run. This is new, and matches Gather.

**Code**
- `src/sim/items/goods.ts` (`dropGoods`): widen from the `goods` tag to contract items. Both death paths already go through `settleFallen`.
- `src/sim/quests/fetchRules.ts` (`fetchContracts`, `fetchable`): add `recover`.
- `src/sim/quests/gather.ts` (`inReach`, `shortGatherContracts`): share the "can it still be had" check.
- Text: the contracts that say "If its bearer falls, the contract is no longer complete" (`contracts.ts`, `buildingQuests.ts`, `town/cartographer.ts`), log lines, Codex, `docs/GAME-DESIGN.md` §6.

**Tests:** drops from a blow, a status and a trap; fetched before and after turning home; not fetched on a retreat; one copy after a revive; the "can't be completed" line appears once; no pacing loop beside a foe that holds its ground.

## Notes
- Found by the ETH-027 builder from the code: `killActor` in `src/sim/combat/death.ts` returns early for party members, and `reapDead` has a second path for deaths with no known cause. Not reproduced in a run yet.
- ETH-027 adds the drop for Gather goods only. Extend that helper.
- Changes existing contracts, including the default relic run, so its T0 may differ from the base in runs where a bearer dies.

## Log
- 2026-12-25: Created during M6 wave 2. Nate agreed to file it.
- 2026-12-25: Moved from M6.1 to M6 (Nate). Placed in wave 3, because it builds on ETH-027 from wave 2.
- 2026-12-26: Spec approved by Nate: on the way home a dropped relic is fetched with the same care as Gather goods. Started in M6 wave 3, branch `eth-431` from `m6-wave-3`. Peer review: High, once, on the wave PR to `main` (Nate).
- 2026-12-26: Decided by Nate during review: on any other retreat nobody makes a detour, but an adventurer standing on the item picks it up.
- 2026-12-26: Built and merged into `m6-wave-3` (#427). An unseen relic is never reported as out of reach, because that would hint at where it lies; an unseen building-quest item is, once its named floor is behind the party. The status keeps saying "Can't be completed" until the item is carried, and a later loss is logged again.
- 2026-12-26: Identity runs (20 seeds): relic runs differ only where a bearer died; Cold Anvil runs with the Delve stance also gain the "can't be completed" line. Dropped items recovered with an upgraded party of 4: 3 of 6 (Cold Anvil), 4 of 9 (Chained Folio), 3 of 7 (Sealed Index). In one Chained Folio run a last survivor who used to retreat safely now dies going back for the folio.
- 2026-12-26: Independent agent review and a recheck; findings fixed. Two small side finds are filed as ETH-433. The browser check and peer review happen on the wave.
- 2026-12-26: Browser check passed on the merged wave. Nate chose to merge the wave PR (#430) first and have Codex review it afterwards.
- 2026-12-26 — [#434](https://github.com/nk3668/ethuathia/pull/434) follows up on #430. Ordered and Fall Back retreats now warn once when the last survivor climbs away from a known dropped item. Verified the warning on ascent with the Ember Reliquary and checked the unseen-relic and Gather tests. Codex self-reviewed `9e2a998e` with no further findings. `npm run check` passed (6,121 tests). Nate waived independent review for #434 and authorized the merge on 2026-12-26.
