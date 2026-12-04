---
id: ETH-208
title: Ranged weapons - a ranged slot, slings and bows, and a shot the Back line uses from the first floor
type: feature
status: idea
priority: P1
milestone: M4
epic: combat-items
size: M
depends_on: [ETH-043, ETH-176, ETH-193]
created: 2026-12-04
updated: 2026-12-04
---

## Summary
Adventurers can carry a ranged weapon (a sling, a shortbow, later more) and shoot foes they can see from a distance. The Back line and Keep away ranges finally have something to do from the rear at level 1 on floor 1, before any ability or spell. Class kits give the Back-line classes one.

## Why
Nate (2026-12-04): "Backline on the first floor or level 1 need to have something to do from the rear if they don't have spells/abilities available!" Today adventurers fight only in melee: there are no bows, wands or thrown weapons, only throwing flasks (`src/content/kitItems.ts`), so the Back line range (ETH-193) has no attack. Class abilities (ETH-205, ETH-198) add a few ranged spells and shots, but they have cooldowns and MP; a ranged weapon is the basic attack that is always there. See `CLAUDE.md` §5.2 (Range).

## Acceptance criteria
- [ ] Spec reviewed by Nate before building (spec gate). The default to confirm, from the M4 class design page ([`docs/design/m4-classes.html`](../../docs/design/m4-classes.html)):
  - **A separate `ranged` equipment slot** (a tenth slot, `EQUIP_SLOTS` in `src/content/itemTypes.ts`), worn alongside the melee weapon. Adjacent foes are fought with the melee weapon; foes further away are shot. No weapon swapping, so the AI stays simple.
  - **No ammunition.** Shots are unlimited, as an idle game should be.
  - **Base types:** sling (short range, weak, scales with Finesse) and shortbow (longer range, scales with Finesse). Room for more (a crossbow, thrown javelins) as content.
- [ ] **A ranged attack action** using the same hit and damage rolls as melee (`hitChance`, `rollDamage`, armor). Line of fire is sight plus range, as monster bolts use (`canSee`, `src/sim/combat/roles.ts`). It is deterministic with the sim RNG and works the same for a possessed adventurer.
- [ ] **The AI shoots** with no per-weapon code: an adventurer with a ranged weapon and no foe adjacent shoots a foe in range, picked by their Focus. Back line, Keep away and Close support hold their distance and shoot. Front line still closes in, and shoots only when it can't reach its target. The trace and log say why ("Mira shoots the gloam rat (Back line)").
- [ ] **Kits:** the Lorekeeper starts with a sling and the Outrider with a shortbow (`ClassDef.kit`, ETH-176). The Smithy's Tier-1 kit upgrades (ETH-188) get a ranged piece if the spec agrees. Ranged weapons also appear in the dungeon from floor 1, so an off-class Back-line pick can find one.
- [ ] Auto-equip (`compareGear`, `src/sim/items/equipment.ts`) handles the new slot, and the trace explains it.
- [ ] Party cards, the pack and the Prepare preview show the ranged slot. Codex, tooltip and log text for the slot, the base types and every new item.
- [ ] Sim tests with a fixed seed and a hand-built map: Back line shoots and holds distance, Front line closes in, no shot through walls, shooting at range then melee when a foe closes. T0 identity check with the kits unchanged (new items unowned), so 0 hash diffs apart from any version bump; a 20-seed smoke run with the kits on, recording the class spread.

## Seams with other items
- **ETH-206** (ability bar and possessed casting) adds the possessed *Fire* command through its target picker, next to *Throw*. This item keeps the shot a normal `ActionRequest`.
- **ETH-035** (proficiencies) adds sling and bow proficiencies and aptitudes for the new types.
- **ETH-205:** the Outrider's starting shot becomes an ability that uses the equipped ranged weapon (e.g. *Aimed Shot*), so it builds on this item.
- **ETH-038** may move the Outrider's default range to Back line once it carries a bow.
- **ETH-037** abilities can name "uses the ranged weapon" for their damage; keep the shot's damage roll reusable.

## Notes
- A new slot changes the equipment shape: plan the `STATE_VERSION` bump (README Workflow 6) and any adventurer-record or loadout code that lists slots.
- Monsters keep their bolts; this item doesn't change monsters.

## Log
- 2026-12-04: Created from Nate's request during M4 planning. P1 and in wave 1, since the Back line needs it before the abilities arrive.
