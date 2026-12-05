---
id: ETH-211
title: "Tradeoff gear: the AI weighs mail and plate, plate joins the loot, the Vanguard kit gets body armor"
type: feature
status: idea
priority: P2
milestone: M4
epic: combat-items
size: M
depends_on: [ETH-035]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
Auto-equip weighs gear that has a tradeoff (more armor but less evasion) with a simple stat value, so medium and heavy armor, and the proficiencies for them (ETH-035), mean something to the AI. Plate joins the loot, and the Vanguard's kit gets body armor.

## Why
Found while specifying ETH-035:
- **The baseline never wears mail.** `compareGear` of riveted mail (+2 armor, -1 evasion) against nothing is `mixed`, so `act.equip_upgrade` never equips it, whoever the wearer. Medium and heavy armor families are moot for the AI today.
- **No `heavyArmor` item exists** in content, so the Vanguard's heavy training and the Stonekin's gifted heavy armor have nothing to act on.
- **The Vanguard kit has no body armor**, odd for a plate-and-shield tank. The Smithy `defense` upgrade swaps the shield, not body armor.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): the stat value, the plate items and their numbers, the Vanguard kit change
- [ ] Auto-equip weighs a mixed item with a simple stat value (one armor is worth +11 to +18 wins per 100, ETH-182), and the trace shows the weighing
- [ ] At least one heavy armor item in the loot table, and body armor in the Vanguard kit (with its Smithy upgrade, per ETH-188)
- [ ] Measured in ETH-146 (the M4 balance pass): armor is a strong lever, so kit changes need the T2 check there

## Notes
- Depends on ETH-035: the proficiency penalty and the held-reason trace are what the new weighing builds on.
- Mind the class kit checks (`smithyKitProblems`): a kit with body armor needs its `kitUpgrade.defense`, and the Vanguard's `defense` today is the shield.

## Log
- 2026-12-04: Filed from the ETH-035 spec findings (Nate: becomes an M4 item).
