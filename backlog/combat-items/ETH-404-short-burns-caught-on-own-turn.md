---
id: ETH-404
title: Decide whether a one-turn damaging status caught on your own turn should still bite
type: spike
status: idea
priority: P3
milestone: later
epic: combat-items
size: S
depends_on: []
created: 2026-12-24
updated: 2026-12-24
---

## Summary
A status that deals damage each turn does nothing if it lasts one turn and its holder catches it during their own turn. Decide whether that is wanted.

## Why
Burning bites at the start of its holder's turn, and durations run down at the end of it. A one-turn burn caught mid-turn is gone before it can bite. Status resistance of 25% or more cuts a two-turn burn to one, so it becomes immunity in those cases, which no tooltip says.

## Acceptance criteria
- [ ] A decision, with the statuses and sources it affects listed.
- [ ] If the rule changes: tests at 0%, 25% and 50% resistance, and a T0 comparison showing what moves.

## Notes
- Found in ETH-311. Fire vents avoid it by ignoring status resistance.
- Measured there: a Cinder Flare set off by the hero's own blow does no damage at 25% or more if the hero steps away at once. Ember-touched blows always bite, since they land on the monster's turn.
- A general change moves existing content, so it belongs with a balance pass.

## Log
- 2026-12-24: Filed by Claude from the ETH-311 review.
