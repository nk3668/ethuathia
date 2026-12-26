---
id: ETH-433
title: Keep the loot rule off dropped contract items on the way home, and fix "a Ember Reliquary"
type: bug
status: idea
priority: P3
milestone: later
epic: adventurer-ai
size: S
depends_on: [ETH-431]
created: 2026-12-26
updated: 2026-12-26
---

## Summary
Two small faults in the general loot rule (`src/sim/items/rules.ts`), found while building and reviewing ETH-431.

## Why
- The rule's reason text always says "a", so the log can read "going for a Ember Reliquary".
- When the party is heading home and the walk home has no move, the loot rule can go for a dropped relic or Gather goods outside the limits of the fetch rule (ETH-027, ETH-431).

## Acceptance criteria
- [ ] Reason text uses the right article for every item name, or none
- [ ] Once the party is heading home, only the fetch and underfoot rules go for contract items, with a sim test for a blocked way home

## Log
- 2026-12-26: Created during M6 wave 3 from findings of the ETH-431 builder and reviewer.
