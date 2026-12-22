---
id: ETH-361
title: Let auto-equip put on clearly better unidentified gear that gives no armor
type: bug
status: done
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
- [x] Every class's default role puts plain unidentified Dusk treads on bare feet and over Soft boots at floor 19.
- [x] A test covers every slot and default role: into an empty slot, the deepest ordinary bases are not refused by the identify gate, or the exception is listed with its reason.
- [x] The gate still reads only known stats, the def and the depth, and the ETH-142 secrecy and curse-safety tests still pass.
- [x] A held item's log line still explains the refusal with numbers that match the rule.

## Notes
- Check whether other gear is affected: gloves (accuracy and damage) and jewelry also have value outside armor. ETH-353 measured only Dusk treads.
- Options for the spec: scale the margin with the same role weights as the gain; use a lower margin for an empty slot, where only the curse lock is at stake; or stop counting a positive expected hidden value as a hurdle.
- Some identified, affixed Dusk treads also stayed in the pack in the ETH-353 smoke runs. The cause was not checked. A stat with no gear weight, such as Status Resistance, may make the comparison unweighable.
- This changes AI behavior in both dungeons, so Old Delve hashes will probably change. Peer review: High.
- Land it before ETH-299 and ETH-360, since it changes how much gear a deep party wears.
- Affixed Dusk treads left in the pack (checked with a throwaway probe, floor 19, all six classes): the suspect mechanism is real. `weighTotals` returns null when a differing stat has no weight, so a comparison that is also `mixed` is never an upgrade. That takes a worn pair with something the treads lack, for example identified Soft boots with Bearing (Carry) or Windstride (Speed multiplier): identified Dusk treads, plain or affixed, then stay in the pack. The same happens the other way round (Windstride treads over +1 Soft boots). Into bare feet, or over plain Soft or Rootsole boots, identified treads with any boot affix equipped in every case tried. The items from the ETH-353 smoke runs were not recorded, so this may not be what happened there. A fix would be a separate item.

## Spec (approved by Nate, 2026-12-21)
**Rule.** An unidentified piece's known gain is measured twice: with the wearer's role weights, and with the normal weights (`BASE_GEAR_WEIGHTS`). The larger number is compared with the margin. The role's weights still decide whether the piece is an upgrade at all (`gearBeats`), and the margin itself doesn't change.

Hand-calculated for a Vanguard and plain Dusk treads at floor 19 (margin 2.74), to be confirmed by tests:

| Wearing | Before | After |
|---|---|---|
| Bare feet | +2.27, refused | +3.67, equips |
| Soft boots | +1.96, refused | +3.0, equips |
| Rootsole boots | +0.96, refused | +1.67, still refused |

No wearer's gain gets smaller, so nothing equipped today is refused. A piece that changes only its base stat (a +1 Armor jerkin) measures the same as before.

- **Code:** `knownGainPoints` in `src/sim/items/equipment.ts`, so `evaluateUpgrade` and `passesIdentifyGate` agree. Reuse `weighTotals` (`gearValue.ts`). The unweighable fallback and `hiddenGearMargin` stay as they are, so the Scroll of Identify order doesn't change.
- **Log lines:** the held and equip lines print the gain actually used, and say so when the normal weights were used.
- **Tests:** `test/sim/identifyGate.test.ts` covers the criteria. Existing gate tests keep their expected values.
- **Also check:** why some identified, affixed Dusk treads stayed in the pack in ETH-353. Record the cause; a fix would be a separate item.
- **Saves:** no version bump. **Peer review:** High (AI decisions in both dungeons).

Not chosen: counting only the curse risk (unidentified +1 armor would go on from floor 1, against an ETH-142 test), and scaling the margin by role (the Lorekeeper would get pickier).

## Log
- 2026-12-21: Filed at Nate's request from the ETH-353 build (PR #311).
- 2026-12-21: Started in M5.6 Wave 2 (with ETH-337) on `eth-361-unidentified-gear-gate`, from `m56-wave-2`. Nate chose the fair measure over the two other options and approved the spec.
- 2026-12-21: Built and verified on `b5733cd`: 3,911 tests, typecheck, lint and content validation pass. Old Delve, 20 seeds, solo and party of four: 3 hashes moved, only in held-gear wording. Underfold, 20 seeds: 11 runs changed, wins 12 to 10, no turn caps; too few runs to judge, and Nate left tuning to the balancing item.
- 2026-12-21: PR [#313](https://github.com/nk3668/ethuathia/pull/313) into `m56-wave-2`. Self-review against the spec found no issues. Peer review: High.
- 2026-12-21: Done. Nate authorized merging this wave's item PRs without waiting for a peer review. Merged into `m56-wave-2` in PR #313.
