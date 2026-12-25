---
id: ETH-026
title: Slay-named-foe contract
type: feature
status: idea
priority: P2
milestone: M6
epic: quests
size: M
depends_on: [ETH-024, ETH-041, ETH-114]
created: 2026-11-17
updated: 2026-12-25
---

## Summary
A contract to find and kill a named unique on a specific floor.

## Why
A combat-focused goal with a memorable target. See `CLAUDE.md` §6 (Quests).

## Acceptance criteria
- [ ] The contract names its target unique and floor, shown on the Prepare screen and in the party cards' intent
- [ ] Dungeon gen guarantees the unique on that floor
- [ ] Killing it completes the contract, with a log line and a run-summary entry
- [ ] The contract can name a foe that lives on one side of a route fork, and says so on the Prepare screen
- [ ] The AI goes to the target floor and treats the unique as an objective when seen

## Notes
- Should the unique drop a trophy item that must also be carried out? Decide when the item is made ready.
- Built already: a `count` objective on `killed` measures it, and `isQuestTarget` (`src/sim/combat/sleepRules.ts`) makes a sleeping target worth striking. Missing: placing the foe, and going after it once seen.
- Open: naming a floor can reveal hidden stratum lengths. Recommended: name the stratum instead.
- Open: what happens when the party takes the other side of the fork. Recommended: the contract steers the default route, and the player is warned before an order that would fail it.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-114 (objective engine) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 1, beside ETH-067 (Nate approved the wave plan).
- 2026-12-25: Nate approved contracts that name a route or a foe on one side of a fork (from the M5.7 review deck). Added below.
