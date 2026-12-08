---
id: ETH-210
title: Guild Hall Tier III and harder tier quests, once a deeper dungeon exists
type: feature
status: idea
priority: P2
milestone: M5.5
epic: town-meta
size: M
depends_on: [ETH-170, ETH-172, ETH-230]
created: 2026-12-04
updated: 2026-12-08
---

## Summary
Tier III of the Guild Hall (and later tiers of the Smithy and Library) needs a tier quest harder than the last. That is not possible until a dungeon deeper than 6 floors can be the shallowest one on offer.

## Why
Found while specifying ETH-207. *The Long Muster* (Guild Hall Tier II) already asks to reach floor 6, and the only dungeon, The Old Delve, is 6 to 10 floors deep.
- `checkBuildingQuests` rejects any floor quest deeper than the shallowest dungeon (`depth.min`, 6).
- `checkQuestDepths` requires each tier quest of a building to ask for a strictly deeper floor than the one before.
- So no fixed-floor quest can follow *The Long Muster*. A `recover` with no `depth` (bottom floor, 6 to 10) skips both checks and would work, but the order is then unchecked.

## Acceptance criteria
- [ ] A way to ask for something harder than floor 6: a deeper `depth.min` (a second, deeper dungeon the player can always pick) or another objective kind that is harder by design
- [ ] A Guild Hall Tier III gate and tier quest, with nodes that follow `CLAUDE.md` §4 (a numeric node sharing the tier with a capability, some pick-one rows)
- [ ] Optional: `checkQuestDepths` treats a `recover` with no `depth` as the dungeon's `depth.max`, so a bottom-floor quest is still checked for order
- [ ] Pacing: `--pacing` reports the new band, and the Guild Hall tiers still finish near the targets in `docs/DIFFICULTY_PHILOSOPHY.md` §9.3

## Notes
- ETH-207 first put Tier III at run 50 to 60 with *The Founding Charter*, a bottom-floor recover paying 500 Renown. Nate moved the talent trees to Tier I instead, so nothing urgent needs Tier III now.
- The Guild Hall tiers already finish around runs 73 to 81 for a fresh player (see ETH-146).

## Log
- 2026-12-04: Created from the ETH-207 spec and Nate's decision to drop Tier III for now.
- 2026-12-08: Moved to M5.5 (Nate): the second dungeon (ETH-230) is the deeper dungeon this waits for. Depends on ETH-230.
