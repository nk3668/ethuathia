---
id: ETH-363
title: Let auto-equip compare gear when a stat has no weight
type: bug
status: idea
priority: P2
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-361]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
Clearly better gear stays in the pack when the worn piece has a stat the AI cannot weigh, such as Carry or Speed.

## Why
`weighTotals` (`src/sim/items/gearValue.ts`) returns null when a differing stat has no weight or a multiplier differs. A comparison that is also a tradeoff is then never an upgrade. Confirmed at floor 19: identified Dusk treads, plain or affixed, are not put on over identified Soft boots with Bearing (Carry) or Windstride (Speed). ETH-353 saw identified treads left in packs; those items were not recorded, so this may not be the cause there.

## Acceptance criteria
- [ ] A stated rule covers every stat gear can roll: weighed, or deliberately left to the player with the reason shown.
- [ ] Identified Dusk treads replace Soft boots with Bearing, or the log explains why they were held.
- [ ] Two items never swap back and forth.
- [ ] Hidden properties of unidentified gear are never read.

## Notes
Options for the spec: give the remaining stats weights, or ignore a small unweighed loss when the weighed gain is large. Today the piece is held without a log line. Peer review: High (AI decisions).

## Log
- 2026-12-21: Filed at Nate's request from the ETH-361 build (M5.6 Wave 2). Not placed in a wave.
