---
id: ETH-268
title: Review monster access to the stairs action
type: spike
status: idea
priority: P3
milestone: later
epic: sim-core
size: S
depends_on: []
created: 2026-12-12
updated: 2026-12-12
---

## Summary
Decide whether the simulation should explicitly restrict stair traversal to party members.

## Why
Monster AI has no stair traversal rule. A direct stairs request for a Gloam Rat standing on the down stairs passed validation and moved it to the next floor in a test.

## Acceptance criteria
- [ ] Distinguish ordinary AI behavior from direct action validation and cover both stair directions.
- [ ] Decide whether to reject non-party actors and document exceptions for any future companions.
- [ ] Check that normal party travel, stair blocking and dungeon exit behavior remain intact.

## Notes
Inspect src/sim/floors/index.ts and src/sim/combat/monsters.ts. No player-accessible way to order a monster down the stairs was observed.

## Log
- 2026-12-12: Filed during the [ETH-262 review](../combat-items/ETH-262-status-kill-credit.md) for later consideration.
