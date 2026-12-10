---
id: ETH-244
title: Use items from an adventurer's pack without possessing them
type: feature
status: idea
priority: P2
milestone: M5.1
epic: combat-items
size: S
depends_on: [ETH-215]
created: 2026-12-09
updated: 2026-12-09
---

## Summary
Extend ETH-215's gear orders to Use: the player orders an adventurer to drink a potion or read a scroll from their pack on their next turn, without possessing them.

## Why
Nate (2026-12-09, ETH-215 spec) kept Use out of ETH-215 as a follow-up. Use is more tactical than equipping and overlaps habits such as *Quick to quaff* and *Sparing with potions*, so it needs its own look. ETH-215's `orderGear` command was built so another order kind can be added without changing its shape.

## Acceptance criteria
- [ ] A Use order on ETH-215's order path: validated like a possessed Use, carried out as the next action, refused with a reason in a tooltip and the log.
- [ ] Targeted items (a scroll or wand that needs a target) are either refused or get a target picker; decide in the spec.
- [ ] Secrecy: using an unidentified item reveals only what a possessed use would (`docs/ARCHITECTURE.md` §11.6).
- [ ] Log line and trace text name the order; Codex and tooltip text.
- [ ] Fixed-seed sim tests on a hand-built map. T0: with no orders given, outcomes match main.

## Notes
- Check how it interacts with the habits that govern potion use: an order is the player's choice and runs regardless of them.

## Log
- 2026-12-09: Created as ETH-215's follow-up for Use, on Nate's answer in the ETH-215 spec.
- 2026-12-09: Moved to M5.1 (P2), Nate.
