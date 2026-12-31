---
epic: bestiary
title: Bestiary: monsters, uniques and elites
status: active
milestones: [M1, M1.5, M2, M5, M5.4, M5.4.1, M5.5, M6.1, M7, later]
---

## Goal
Monsters are varied and readable: they fight by role, belong to families, and include named uniques, elites and regular mini-bosses with better loot.

## Scope
**In:**
- Monster roles and behaviors
- Monster families and floor themes
- Named uniques
- Elites and mini-bosses

**Out (later or elsewhere):**
- Monster stat numbers and balance passes (see `tools-balance`)
- Summons and pets (see `combat-items`)

## Design refs
- `CLAUDE.md` §6: Run modifiers and goals
- `docs/DIFFICULTY_PHILOSOPHY.md` §8

## Items
- [x] [ETH-040 Monster roles and role behaviors](ETH-040-monster-roles.md)
- [ ] [ETH-041 Named uniques and bosses](ETH-041-named-uniques.md)
- [ ] [ETH-042 Monster families and the new monster actions (foundation for the stratum rosters)](ETH-042-monster-families-floor-themes.md)
- [ ] [ETH-052 Elite monsters and mini-bosses with better loot](ETH-052-elites-mini-bosses.md)
- [ ] [ETH-097 Sleeping monsters and stealth](ETH-097-sleeping-monsters-stealth.md)
- [ ] [ETH-100 Scavenger monster family](ETH-100-scavenger-family.md)
- [ ] [ETH-101 Nemesis system](ETH-101-nemesis-system.md)
- [ ] [ETH-109 Ethan, an extremely rare and very weak boss](ETH-109-ethan-rare-boss.md)
- [x] [ETH-117 Monster templates: prefixes, traits and named overrides layered on a base MonsterDef](ETH-117-monster-templates.md)
- [x] [ETH-134 Expand The Old Delve bestiary and templates across Danger bands](ETH-134-expand-old-delve-bestiary-and-templates.md)
- [ ] [ETH-228 Monster abilities on the ability engine, with MP and cooldowns so monster healing runs out](ETH-228-monster-abilities-engine.md)
- [ ] [ETH-235 Stratum: The Weeping Outworks - theme, families and three new monsters](ETH-235-stratum-weeping-outworks.md)
- [ ] [ETH-236 Stratum: The Lampless Galleries - theme, families and five new monsters](ETH-236-stratum-lampless-galleries.md)
- [ ] [ETH-237 Stratum: The Buried Vigil - theme, families and five new monsters](ETH-237-stratum-buried-vigil.md)
- [ ] ~~[ETH-231 Deep bestiary - families, casters and mini-bosses for the second dungeon's deeper strata (Danger 11 and up)](ETH-231-deep-bestiary.md)~~ dropped, split into the per-stratum items (ETH-137 to ETH-140, ETH-251 to ETH-253)
- [x] [ETH-258 Roll sleeper noise checks for missed strikes and abilities](ETH-258-combat-noise-wake.md)
- [x] [ETH-259 Wake sleeping packmates on lethal spell damage](ETH-259-lethal-spell-wake.md)
- [x] [ETH-274 Fix Rally on bosses standoff tracking, multi-boss splits, and rule priority](ETH-274-boss-rally-moving-multi-priority.md)
- [x] [ETH-277 Fix sleeper wake/noise on thrown flasks and exclude sleepers from awake monster supports](ETH-277-sleeper-flask-wakes-and-support-targets.md)
- [x] [ETH-314 The Floodborn - three native water monsters for flooded floors](ETH-314-floodborn-monsters.md)
- [x] [ETH-315 Monsters for the deep Underfold (Danger 15 to 25)](ETH-315-deep-underfold-monsters.md)
- [x] [ETH-326 Let caster monsters spawn on Danger 1 to 3 floors](ETH-326-early-caster-spawns.md)
- [x] [ETH-474 Let a Hexspitting monster keep using its own support spells](ETH-474-hexspitting-keeps-own-spells.md)
- [ ] [ETH-423 Correct the text that says monster MP never comes back](ETH-423-monster-mp-text.md)
