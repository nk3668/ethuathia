---
id: ETH-364
title: Stop auto-equip risking a curse for unidentified gear the wearer is untrained with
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
An adventurer puts unidentified gear they are not trained with into an empty slot at half its bonuses, risking a curse that locks the slot for a weak item.

## Why
The identify gate compares the known gain with a margin for curse risk, and the half-strength gain of a deep piece can still clear it. Example from the ETH-361 build: a Vanguard puts on an unidentified Fathom cleaver.

## Acceptance criteria
- [ ] The spec decides when an untrained, unidentified piece is worth an empty slot, and a test covers each case.
- [ ] Identified gear and gear the wearer is trained with behave as before.
- [ ] A held item has a log line with the reason, and hidden properties are never read.

## Notes
Options for the spec: never auto-equip such a piece, ask for a larger margin, or keep today's behavior for a slot that would otherwise stay empty. ETH-280 covers a related deadlock with the Gear first identify order; check both together. Peer review: High (AI decisions).

## Log
- 2026-12-21: Filed at Nate's request from the ETH-361 build (M5.6 Wave 2). Not placed in a wave.
