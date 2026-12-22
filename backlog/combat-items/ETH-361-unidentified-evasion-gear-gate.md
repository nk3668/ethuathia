---
id: ETH-361
title: Let auto-equip put on clearly better unidentified gear that gives no armor
type: bug
status: idea
priority: P2
milestone: M5.6
epic: combat-items
size: S
depends_on: [ETH-353]
created: 2026-12-21
updated: 2026-12-21
---

## Summary
The baseline refuses strong unidentified gear whose value is in evasion and HP rather than armor. A Vanguard won't put unidentified Dusk treads (evasion +4, HP +6) even on bare feet.

## Why
An unidentified piece is equipped only if its known gain beats a margin for what it may be hiding (`identifyGate`, `src/sim/items/equipment.ts`). `knownGainPoints` turns the gain into points of the item's base enchantment, which for boots is +1 Armor, at the wearer's armor weight. The more a role values armor, the smaller the gain looks, while the margin stays the same for everyone.

Measured during ETH-353: plain unidentified Dusk treads, floor 19, each class's default role, against a margin of 2.74.

| Wearer (role) | Bare feet | Soft boots | Rootsole boots |
|---|---|---|---|
| Vanguard (Bulwark) | +2.27, refused | +1.96, refused | +0.96, refused |
| Lorekeeper (Warden) | +13.5, equips | +11, equips | +6.17, equips |
| Reaver (Berserker) | +4.71, equips | +3.86, equips | +2.14, refused |
| Outrider (Skirmisher) | +4.71, equips | +3.86, equips | +2.14, refused |

Identified plain Dusk treads equip in all 12 cases. The refusals waste deep loot and look like a mistake to the player (`CLAUDE.md` §5.3: auto-equip clear upgrades).

## Acceptance criteria
- [ ] Every class's default role puts plain unidentified Dusk treads on bare feet and over Soft boots at floor 19.
- [ ] A test covers every slot and default role: into an empty slot, the deepest ordinary bases are not refused by the identify gate, or the exception is listed with its reason.
- [ ] The gate still reads only known stats, the def and the depth, and the ETH-142 secrecy and curse-safety tests still pass.
- [ ] A held item's log line still explains the refusal with numbers that match the rule.

## Notes
- Check whether other gear is affected: gloves (accuracy and damage) and jewelry also have value outside armor. ETH-353 measured only Dusk treads.
- Options for the spec: scale the margin with the same role weights as the gain; use a lower margin for an empty slot, where only the curse lock is at stake; or stop counting a positive expected hidden value as a hurdle.
- Some identified, affixed Dusk treads also stayed in the pack in the ETH-353 smoke runs. The cause was not checked. A stat with no gear weight, such as Status Resistance, may make the comparison unweighable.
- This changes AI behavior in both dungeons, so Old Delve hashes will probably change. Peer review: High.
- Land it before ETH-299 and ETH-360, since it changes how much gear a deep party wears.

## Log
- 2026-12-21: Filed at Nate's request from the ETH-353 build (PR #311).
