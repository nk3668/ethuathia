---
id: ETH-210
title: Guild Hall Tier III and harder tier quests, once a deeper dungeon exists
type: feature
status: in-progress
priority: P2
milestone: M5.5
epic: town-meta
size: M
depends_on: [ETH-170, ETH-172, ETH-230]
created: 2026-12-04
updated: 2026-12-17
---

## Summary
Tier III of the Guild Hall (and later tiers of the Smithy and Library) needs a tier quest harder than the last. That is not possible until a dungeon deeper than 6 floors can be the shallowest one on offer.

## Why
Found while specifying ETH-207. *The Long Muster* (Guild Hall Tier II) already asks to reach floor 6, and the only dungeon, The Old Delve, is 6 to 10 floors deep.
- `checkBuildingQuests` rejects any floor quest deeper than the shallowest dungeon (`depth.min`, 6).
- `checkQuestDepths` requires each tier quest of a building to ask for a strictly deeper floor than the one before.
- So no fixed-floor quest can follow *The Long Muster*. A `recover` with no `depth` (bottom floor, 6 to 10) skips both checks and would work, but the order is then unchecked.

## Acceptance criteria
- [ ] Contracts get an optional `dungeon` field (the dungeon the contract is offered in, only once that dungeon is unlocked). `checkBuildingQuests` compares a floor quest against **that** dungeon's `depth.min` instead of the shallowest dungeon of all (today the Old Delve's 9); the order check (`checkQuestDepths`) and the milestone and `opens` checks are unchanged.
- [ ] *The Far Muster*: the Guild Hall Tier III gate quest, reach floor 14 in the Underfold (the Catacombs' last floor, inside every roll of depth 21 to 25) and walk back out. Approved by Nate 2026-12-10; the Underfold and its unlock come from ETH-230.
- [ ] Guild Hall Tier III nodes that follow `CLAUDE.md` section 4 (a numeric node sharing its tier with a capability, some pick-one rows).
- [ ] Optional: `checkQuestDepths` treats a `recover` with no `depth` as the dungeon's `depth.max`, so a bottom-floor quest is still checked for order.
- [ ] Pacing: `--pacing` reports the new band, and the Guild Hall tiers still finish near the targets in `docs/DIFFICULTY_PHILOSOPHY.md` section 9.3.

## Notes
- ETH-207 first put Tier III at run 50 to 60 with *The Founding Charter*, a bottom-floor recover paying 500 Renown. Nate moved the talent trees to Tier I instead, so nothing urgent needs Tier III now.
- The Guild Hall tiers already finish around runs 73 to 81 for a fresh player (see ETH-146).

## Log
- 2026-12-04: Created from the ETH-207 spec and Nate's decision to drop Tier III for now.
- 2026-12-08: Moved to M5.5 (Nate): the second dungeon (ETH-230) is the deeper dungeon this waits for. Depends on ETH-230.
- 2026-12-10: M5.5 page approved by Nate: the `dungeon` contract field and *The Far Muster* (floor 14 in the Underfold) are the chosen route. Acceptance criteria rewritten, status ready. Depends on ETH-230 (the skeleton: dungeon and unlock); can run in any free lane after wave 1.
- 2026-12-15: Replanned to M5.5 Wave 8 (waves now hold two items that build in parallel; Nate).
- 2026-12-16: Replanned to M5.5 Wave 10, was Wave 8 (Nate: loop and stall fixes first).
- 2026-12-17: Started in Wave 10 (branch `eth-210-guild-hall-tier-three` from `m55-wave-10`).
