---
id: ETH-431
title: Drop the relic and building-quest items when their bearer falls
type: bug
status: idea
priority: P2
milestone: M6
epic: quests
size: S
depends_on: [ETH-027]
created: 2026-12-25
updated: 2026-12-25
---

## Summary
When the adventurer carrying the Ember Reliquary or a building-quest item dies, the item should fall to the floor so a survivor can pick it up.

## Why
A fallen party member keeps their whole pack, and nobody can take anything from it. One death can therefore make a run impossible to win unless the bearer is revived, and the game doesn't clearly say so.

## Acceptance criteria
- [ ] A `recover` contract's item falls where its bearer dies, whatever the cause of death, with a log line
- [ ] A survivor fetches it, and the contract is complete again once it is carried
- [ ] It is never duplicated, including when the bearer is revived
- [ ] Contract, item and Codex text that describes the bearer falling is still true

## Notes
- Found by the ETH-027 builder from the code: `killActor` in `src/sim/combat/death.ts` returns early for party members, and `reapDead` has a second path for deaths with no known cause. Not reproduced in a run yet.
- ETH-027 adds the drop for Gather goods only. Extend that helper.
- Changes existing contracts, including the default relic run, so its T0 may differ from the base in runs where a bearer dies.

## Log
- 2026-12-25: Created during M6 wave 2. Nate agreed to file it.
- 2026-12-25: Moved from M6.1 to M6 (Nate). Placed in wave 3, because it builds on ETH-027 from wave 2.
