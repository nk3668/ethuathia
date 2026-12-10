---
id: ETH-246
title: Throw items from an adventurer's pack without possessing them
type: feature
status: idea
priority: P3
milestone: M5.1
epic: combat-items
size: S
depends_on: [ETH-244]
created: 2026-12-09
updated: 2026-12-09
---

## Summary
Extend the gear and Use orders (ETH-215, ETH-244) to Throw: the player orders an adventurer to throw a flask or other thrown item from their pack on their next turn, without possessing them.

## Why
Nate (2026-12-09, ETH-244 spec) kept Throw out of ETH-244 as a follow-up. Use orders cover only self-effect items; thrown items need a target.

## Acceptance criteria
- [ ] A throw order on the `orderGear` path. Spec decision: aimed at the nearest visible enemy, or a target the player picks on the map.
- [ ] Validated like a possessed Throw, carried out as the next action, refused or dropped with a reason when no target is in range.
- [ ] Secrecy: throwing an unidentified item reveals only what a possessed throw would (`docs/ARCHITECTURE.md` §11.6).
- [ ] Log line and trace text name the order; Codex and tooltip text.
- [ ] Fixed-seed sim tests on a hand-built map. T0: with no orders given, outcomes match main.

## Log
- 2026-12-09: Created as ETH-244's follow-up for Throw, on Nate's answer in the ETH-244 spec.
