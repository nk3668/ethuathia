---
id: ETH-027
title: Gather and Delve contracts
type: feature
status: idea
priority: P2
milestone: M6
epic: quests
size: M
depends_on: [ETH-024, ETH-114]
created: 2026-11-17
updated: 2026-12-25
---

## Summary
Gather: collect N magical items of a set type spread across the floors. Delve: reach depth N and get back out.

## Why
More contract variety, each rewarding a different playstyle. See `CLAUDE.md` §6 (Quests).

## Acceptance criteria
- [ ] Gather places at least N of the target item across reachable floors, and progress counts items carried (dropping one lowers it)
- [ ] Delve completes on reaching the target depth
- [ ] Progress shows as "2/5" in the HUD and party cards, with a tooltip
- [ ] The AI picks up gather targets and does not drop them when overloaded

## Notes
- Delve already has its objective: `reach` (`src/content/objectives.ts`), used by The Long Muster. Gather needs a new objective kind and placement.
- Quest floors must fit every dungeon the contract is offered in.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-19: Added ETH-114 (objective engine) to `depends_on`: build on the shared system instead of a parallel version.
- 2026-11-24: Moved from M2 to M6 in the backlog reorganization by theme.
- 2026-12-25: M6 wave 2, beside ETH-046 (Nate approved the wave plan).
