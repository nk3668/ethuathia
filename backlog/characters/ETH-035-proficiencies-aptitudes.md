---
id: ETH-035
title: Class equipment proficiencies and race aptitudes
type: feature
status: idea
priority: P2
milestone: M4
epic: characters
size: M
depends_on: [ETH-033, ETH-043, ETH-208]
created: 2026-11-17
updated: 2026-12-04
---

## Summary
Classes set which weapon and armor types they use well. Races add aptitudes, such as good with bows or bad with heavy armor.

## Why
Makes class and race choices matter for gear. See `CLAUDE.md` §5.

## Acceptance criteria
- [ ] Proficiencies and aptitudes are data on class and race defs, validated at load
- [ ] Using a non-proficient item applies a visible penalty, shown in the tooltip
- [ ] Auto-equip prefers proficient gear and the trace says why

## Notes
- **Where it plugs in:** gear types are `GEAR_TYPES` and `GEAR_TYPE_INFO` (`src/content/itemTypes.ts`). Auto-equip is `compareGear`, `evaluateUpgrade` and `bestUpgrade` (`src/sim/items/equipment.ts`). The trace detail is built in `act.equip_upgrade` (`src/sim/items/rules.ts`). There is no proficiency code yet.
- **Race traits that change rules** ("can't use healing potions", "consumes corpses") are not part of this item. They moved to ETH-179 (Gemini), which builds on the race aptitude shape added here. Keep that shape easy to extend.
- Check the class kits and the Smithy's Tier-1 kit upgrades (ETH-188) stay proficient for their class.
- Cover the ranged weapon types from ETH-208 (sling, shortbow), which lands first.

## Log
- 2026-11-17: Created from a design discussion on quests, depth and extra features.
- 2026-11-24: Moved from M2 to M4 in the backlog reorganization by theme.
- 2026-12-04: M4 plan with Nate: rule-changing race traits moved to ETH-179. Added notes on where it plugs in.
- 2026-12-04: Depends on ETH-208, so proficiencies cover the new ranged weapon types.
