---
id: ETH-211
title: "Tradeoff gear: the AI weighs mail and plate, plate joins the loot, the Vanguard kit gets body armor"
type: feature
status: done
priority: P2
milestone: M4
epic: combat-items
size: M
depends_on: [ETH-035]
created: 2026-12-04
updated: 2026-12-08
---

## Summary
Auto-equip weighs gear that has a tradeoff (more armor but less evasion) with a simple stat value, so medium and heavy armor, and the proficiencies for them (ETH-035), mean something to the AI. Plate joins the loot, and the Vanguard's kit gets body armor.

## Why
Found while specifying ETH-035:
- **The baseline never wears mail.** `compareGear` of riveted mail (+2 armor, -1 evasion) against nothing is `mixed`, so `act.equip_upgrade` never equips it, whoever the wearer. Medium and heavy armor families are moot for the AI today.
- **No `heavyArmor` item exists** in content, so the Vanguard's heavy training and the Stonekin's gifted heavy armor have nothing to act on.
- **The Vanguard kit has no body armor**, odd for a plate-and-shield tank. The Smithy `defense` upgrade swaps the shield, not body armor.

## Acceptance criteria
- [x] Spec reviewed by Nate before building (spec gate): the stat value, the plate items and their numbers, the Vanguard kit change. Nate approved 2026-12-07: all gear weighed; weights armor 3, evasion 1, accuracy 1, damage 1.5, HP 0.2, MP 0.1; Vanguard body armor is the Smithy piece (jerkin to riveted mail), banded shield joins loot; Forged breastplate +3/-2 floor 5. Plus role-based weights (Nate, 2026-12-07): a Role option may override the weights (Tank armor 4, HP 0.3; Damage damage 2, accuracy 1.5; Healer MP 0.3, HP 0.3; Controller accuracy 1.5, MP 0.2; Scout evasion 2); class roles use their nearest base role's weights
- [x] Auto-equip weighs a mixed item with a simple stat value (one armor is worth +11 to +18 wins per 100, ETH-182), and the trace shows the weighing
- [x] At least one heavy armor item in the loot table, and body armor in the Vanguard kit (with its Smithy upgrade, per ETH-188)
- [ ] Measured in ETH-146 (the M4 balance pass): armor is a strong lever, so kit changes need the T2 check there

## Notes
- Depends on ETH-035: the proficiency penalty and the held-reason trace are what the new weighing builds on.
- Mind the class kit checks (`smithyKitProblems`): a kit with body armor needs its `kitUpgrade.defense`, and the Vanguard's `defense` today is the shield.

## Log
- 2026-12-04: Filed from the ETH-035 spec findings (Nate: becomes an M4 item).
- 2026-12-07: Built on branch eth-211-tradeoff-gear. `gearBeats` (equipment.ts) treats a mixed pair as an upgrade when its weighed net (`gearValue.ts`, weights in `src/content/gearWeights.ts`, Role overrides via `TacticDef.gearWeights`) is above zero; unweighted stats, multipliers and triggers keep the item held back; the trace line shows the weighing and names the Role when its weights mattered. Added Forged breastplate (heavy, +3 armor / -2 evasion, loot from floor 5), the Vanguard kit is now cudgel, quilted jerkin, round shield with riveted mail as its Smithy defense piece, and the banded shield joined the loot (weight 0.3, floor 3). Status pending-review. The ETH-146 box stays open: armor is a strong lever, so the weights and the kit change need the T2 check there.
- 2026-12-08: Review fixes. The unidentified-gear gate (`knownGainPoints`) now counts a weighable pair in weighed units (the weighed net over the base stat's weight, with the wearer's Role weights), so unidentified Forged breastplate or Riveted mail is no longer held back at gain 0 while `gearBeats` would take it; single-stat upgrades give the same numbers. A multiplier or non-`add` key now makes a pair unweighable explicitly. The Role tooltip and the Codex tactic entry show a role's gear weights (HP/MP in capitals, shared `weighedStatLabel`) and no longer say Damage "changes nothing by itself". Stale wording fixed (ARCHITECTURE, `act.equip_upgrade` description, `bestUpgrade` doc, a test comment and title). T0 check, 20 seeds: turns, depth and outcomes identical to before; 9 of 20 end-state hashes differ (the gate changed some equip choices). Status stays pending-review.
- 2026-12-08: Merged on Nate's go-ahead (PR #196). Done.
