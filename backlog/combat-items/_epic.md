---
epic: combat-items
title: Combat, items and statuses
status: active
milestones: [M1, M1.6, M4, M5, M5.1, M5.4, M5.4.1, M5.5, M5.6, M6, M6.1, M6.2, M7, later]
---

## Goal
Fights, gear and consumables that are all built from the same modifiers, effects and triggers.

## Scope
**In:**
- Stat system with sourced modifiers
- Effect interpreter and triggers
- Melee and ranged combat, death
- Inventory, equipment, consumables, identification
- Status effects

**Out (later or elsewhere):**
- Heirlooms (see `lineage`)
- Blessings (see `deities`)

## Design refs
- `CLAUDE.md` §5.3: Baseline behavior (combat, inventory)
- `docs/ARCHITECTURE.md` §2.2, §2.3

## Items
- [x] [ETH-331 Speed effects and pursuit of retreating foes](ETH-331-speed-effects-and-kiting-foes.md)
- [x] [ETH-294 Add dungeon-exclusive unique gear, gated by drop depth](ETH-294-depth-exclusive-loot.md)
- [x] [ETH-043 Equipment slots and base item types](ETH-043-equipment-slots-base-items.md)
- [x] [ETH-044 Enchantment, blessed and cursed items, and identification](ETH-044-enchant-curse-identify.md)
- [ ] [ETH-045 Light affixes and named artifacts](ETH-045-affixes-artifacts.md)
- [ ] [ETH-050 Summons and pets](ETH-050-summons-pets.md)
- [ ] [ETH-054 Food as consumables that grant short-term buffs](ETH-054-food-buffs.md)

More items are added when M1 becomes the current milestone.
- [x] [ETH-057 Bundles (modifiers, effects, triggers), stats with sources and timed statuses](ETH-057-bundles-stats-statuses.md)
- [x] [ETH-060 Monsters, melee combat and death](ETH-060-monsters-melee-combat.md)
- [x] [ETH-061 Items on the floor, inventory, pickup and drop, and in-run gold](ETH-061-items-inventory-core.md)
- [x] [ETH-075 Name the killer in the death log line and the wipe summary](ETH-075-killer-named-death-line.md)
- [x] [ETH-082 Each weapon type scales damage off its own attribute](ETH-082-weapon-attribute-scaling.md)
- [ ] [ETH-096 Wands that recharge on each new floor](ETH-096-rechargeable-wands.md)
- [ ] [ETH-106 Pets that persist and level up](ETH-106-pets-that-level.md)
- [x] [ETH-111 Ring and neck equipment slots](ETH-111-ring-neck-slots.md)
- [ ] [ETH-112 Weighted gear score so auto-equip can take trade-offs](ETH-112-weighted-gear-score.md)
- [x] [ETH-118 Item properties: per-instance layers that feed gearBundles, value, names and stacking](ETH-118-item-properties.md)
- [ ] [ETH-123 Allied non-party creatures: actors that fight with the party without being members](ETH-123-allied-creatures.md)
- [ ] [ETH-130 Expand the enchantment pool with additional effects and triggers](ETH-130-more-enchantments.md)
- [x] [ETH-142 Identification secrecy and curse safety for the idle player](ETH-142-identify-secrecy-and-curse-safety.md)
- [x] [ETH-147 Known-type potions and scrolls stop giving away a hidden blessing or curse](ETH-147-consumable-hidden-property-leak.md)
- [ ] [ETH-155 Smarter Scroll of Identify use: better targets, optionally skip consumables](ETH-155-smarter-identify-scrolls.md)
- [x] [ETH-208 Ranged weapons - slings and bows in the main hand, and a shot the Back line uses from the first floor](ETH-208-ranged-weapons.md)
- [ ] [ETH-209 Ground zones - lasting effects on floor tiles that act on whoever stands in them](ETH-209-ground-zones.md)
- [x] [ETH-211 Tradeoff gear: the AI weighs mail and plate, plate joins the loot, the Vanguard kit gets body armor](ETH-211-tradeoff-gear.md)
- [x] [ETH-215 Equip gear from an adventurer's pack without possessing them](ETH-215-equip-from-pack-without-possessing.md)
- [ ] [ETH-244 Use items from an adventurer's pack without possessing them](ETH-244-use-orders-without-possessing.md)
- [ ] [ETH-246 Throw items from an adventurer's pack without possessing them](ETH-246-throw-orders-without-possessing.md)
- [x] [ETH-260 Match throw-order hints to awake targets](ETH-260-throw-order-sleepers.md)
- [x] [ETH-261 Keep ground-zone alerts on the correct floor and report wakes](ETH-261-ground-zone-alerts.md)
- [x] [ETH-262 Credit kills from damage over time](ETH-262-status-kill-credit.md)
- [ ] [ETH-266 Compare stacking and ramping damage over time](ETH-266-dot-stacking.md)
- [x] [ETH-278 Attribute Barbed monster trigger.struck kills to the monster](ETH-278-barbed-monster-kill-attribution.md)
- [ ] [ETH-279 Preserve identified affixes, artifacts, enchantments, and blessed state in knownList](ETH-279-known-list-identified-item-properties.md)
- [x] [ETH-280 Resolve Gear first vs canIdentifyFirst deadlock on unidentified untrained upgrade gear](ETH-280-gear-first-untrained-identify-deadlock.md)
- [x] [ETH-351 Unique-effect legendaries and artifacts beyond stat bundles](ETH-351-unique-legendary-effects.md)
- [x] [ETH-353 Add deep helms, gloves and boots so those slots drop past depth 13](ETH-353-deep-helm-glove-boot-loot.md)
- [x] [ETH-357 Keep Underfold gear out of Old Delve Deep Surge finds](ETH-357-old-delve-deep-surge-loot.md)
- [x] [ETH-361 Let auto-equip put on clearly better unidentified gear that gives no armor](ETH-361-unidentified-evasion-gear-gate.md)
- [x] [ETH-362 Account for weight when an overloaded adventurer drops items](ETH-362-drop-order-ignores-weight.md)
- [x] [ETH-363 Let auto-equip compare gear when a stat has no weight](ETH-363-unweighable-gear-stats.md)
- [x] [ETH-364 Stop auto-equip risking a curse for unidentified gear the wearer is untrained with](ETH-364-untrained-unidentified-gear.md)
- [x] [ETH-372 Decide whether an untrained wearer keeps an item's full Speed bonus](ETH-372-untrained-speed-bonus.md)
- [x] [ETH-375 Split equipment.ts into smaller modules](ETH-375-split-equipment-module.md)
- [x] [ETH-385 Give gear from encounters the same Wits identify roll as floor pickups](ETH-385-encounter-gear-identify-roll.md)
- [ ] [ETH-404 Decide whether a one-turn damaging status caught on your own turn should still bite](ETH-404-short-burns-caught-on-own-turn.md)
- [ ] [ETH-411 Give valuable gear from a chest its chronicle moment](ETH-411-chronicle-chest-finds.md)
- [ ] [ETH-439 Fix "its The Long Patience" in lines about named gear](ETH-439-articles-before-the-names.md)
- [ ] [ETH-434 Make Regenerating heal as many turns as its text says](ETH-434-regeneration-heals-one-turn-less.md)
- [x] [ETH-441 Gate pulled event and combat log on party visibility](ETH-441-unseen-pull-secrecy-leak.md)
- [ ] [ETH-453 Tighten hatch doorway geometry, visible-brood discovery and section 11.6 guards](ETH-453-hatch-geometry-discovery-and-guards.md)
- [x] [ETH-461 More unique-effect legendaries for the Old Delve and Underfold](ETH-461-more-unique-legendaries.md)
- [ ] [ETH-463 Tempting cursed items and artifacts with trade-off effects](ETH-463-tempting-cursed-items.md)
- [ ] [ETH-479 Test Tripwright's Gloves in the hands slot and Candlemother on a shared heal](ETH-479-legendary-test-gaps.md)
