---
id: ETH-208
title: Ranged weapons - slings and bows in the main hand, and a shot the Back line uses from the first floor
type: feature
status: in-progress
priority: P1
milestone: M4
epic: combat-items
size: M
depends_on: [ETH-043, ETH-176, ETH-193]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
Adventurers can wield a ranged weapon (a sling, a shortbow, later more) in the main hand and shoot foes they can see from a distance. The Back line and Keep away ranges finally have something to do from the rear at level 1 on floor 1, before any ability or spell. Class kits give the Back-line classes one.

## Why
Nate (2026-12-04): "Backline on the first floor or level 1 need to have something to do from the rear if they don't have spells/abilities available!" Today adventurers fight only in melee: there are no bows, wands or thrown weapons, only throwing flasks (`src/content/kitItems.ts`), so the Back line range (ETH-193) has no attack. Class abilities (ETH-205, ETH-198) add a few ranged spells and shots, but they have cooldowns and MP; a ranged weapon is the basic attack that is always there. See `CLAUDE.md` §5.2 (Range).

## Decided (Nate, 2026-12-04)
- **Ranged weapons go in the main hand**, in place of a melee weapon (not a separate slot). Choosing a bow is a real trade: it is weaker up close, and a two-handed bow leaves no hand for a shield.
- **No ammunition.** Shots are unlimited.

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate): the base types and numbers, the up-close rule, the auto-equip rule and the kits. See the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html), "Ranged weapons").
- [ ] **Base types** in `GEAR_TYPES` / `GEAR_TYPE_INFO` (`src/content/itemTypes.ts`), both main hand and scaling with Finesse: a **sling** (one-handed, so a shield still fits; short range, weak) and a **shortbow** (two-handed: it also takes the off hand; longer range). "Two-handed" is a new gear-type flag that blocks the off hand, enforced by equipping and shown in the tooltips. Room for more (a crossbow, javelins) as content.
- [ ] **A shot action** using the same hit and damage rolls as melee (`hitChance`, `rollDamage`, armor). Line of fire is sight plus range, as monster bolts use (`canSee`, `src/sim/combat/roles.ts`). Deterministic with the sim RNG, and the same for a possessed adventurer.
- [ ] **Up close:** a ranged weapon still works against an adjacent foe, at a penalty set in the spec (default: a point-blank shot at −2 accuracy). Back line and Keep away step back first when they can. No weapon swapping in this item.
- [ ] **The AI shoots** with no per-weapon code: an adventurer wielding a ranged weapon shoots a foe in range, picked by their Focus. Back line, Keep away and Close support hold their distance and shoot. The trace and log say why ("Mira shoots the gloam rat (Back line)").
- [ ] **Auto-equip** (`compareGear`, `evaluateUpgrade`, `src/sim/items/equipment.ts`) never trades a ranged weapon for a melee one, or the reverse, on raw stats. It keeps the kind that fits the adventurer's Range pick (Back line and Keep away: ranged; Front line: melee; Close support and neutral: what they hold), and the trace explains it.
- [ ] **Kits:** the Back-line classes start with a ranged weapon (`ClassDef.kit`, ETH-176). The default to confirm in the spec: the **Lorekeeper** wields a sling instead of its staff (the staff's +2 MP moves to its trinket, so it keeps its MP), and the **Outrider** a shortbow instead of its knife. The Smithy's Tier-1 kit upgrades (ETH-188) get a ranged piece to match. Ranged weapons also appear in the dungeon from floor 1, so an off-class Back-line pick can arm itself.
- [ ] Party cards, the pack and the Prepare preview show a ranged weapon's range and that it is two-handed. Codex, tooltip and log text for the types, the two-handed rule and every new item.
- [ ] Sim tests with a fixed seed and a hand-built map: Back line shoots and holds distance, a point-blank shot takes the penalty, no shot through walls, a two-handed bow unequips the shield, and auto-equip keeps a bow on a Back-line adventurer. T0 identity check with the kits unchanged (new items unowned), so 0 hash diffs apart from any version bump; a 20-seed smoke run with the kits on, recording the class spread.

## Seams with other items
- **ETH-206** (ability bar and possessed casting) adds the possessed *Fire* command through its target picker, next to *Throw*. This item keeps the shot a normal `ActionRequest`.
- **ETH-035** (proficiencies) adds sling and bow proficiencies and aptitudes for the new types.
- **ETH-205:** the Outrider's *Aimed Shot* uses the equipped bow, so it builds on this item.
- **ETH-038** may move the Outrider's default range to Back line once it carries a bow.
- **ETH-037** abilities can name "uses the wielded weapon" for their damage; keep the shot's damage roll reusable.

## Notes
- A sidearm (a melee weapon carried in the pack and swapped in when a foe closes) is a possible later habit; it is out of scope here.
- Monsters keep their bolts; this item doesn't change monsters.

## Log
- 2026-12-04: Created from Nate's request during M4 planning. P1 and in wave 1, since the Back line needs it before the abilities arrive.
- 2026-12-04: Nate chose ranged weapons in the main hand (not a separate slot) and no ammunition. Rewritten for it: two-handed bows, a point-blank penalty, an auto-equip rule by Range pick, and kit swaps for the Lorekeeper and Outrider.
- 2026-12-04: Started (wave 1 of M4), branch `eth-208-ranged-weapons`. A Sonnet agent writes the implementation spec first for Nate's spec gate.
