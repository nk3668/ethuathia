---
epic: characters
title: Characters: attributes, classes and races
status: active
milestones: [M1, M2, M4, M5.4.1, M5.5, M5.5.1, M5.6, M7, later]
---

## Goal
Adventurers have attributes, grow by class when they level, have race aptitudes and class equipment proficiencies, and play to their class.

## Scope
**In:**
- Attributes and derived stats
- XP and leveling
- Proficiencies and aptitudes
- Class and race unlocks
- Class abilities and class-aware AI

**Out (later or elsewhere):**
- Roster and lineage (see `lineage`)
- Items themselves (see `combat-items`)

## Design refs
- `CLAUDE.md` §4: Guild Hall
- `CLAUDE.md` §5: The idle player
- `docs/ARCHITECTURE.md` §2.2: Modifiers
- `docs/ROGUELIKE-SURVEY.md`: clean-room ideas from other roguelikes

## Class and race roster plan (placeholders)
Nate (2026-11-24): leave room in the town trees for future classes and races; no reveal rules for the future ones yet. Each is trained or admitted by one building, picked by theme. Names and themes are placeholders.

| Class or race | Kind | Building | Status |
|---|---|---|---|
| Vanguard | class | — (start) | built |
| Outrider | class | Guild Hall | built (ETH-160), sold in town (ETH-036) |
| Lorekeeper | class | Guild Hall | built (ETH-160), sold in town (ETH-036) |
| Reaver | class | Smithy | built (ETH-160), sold in town (ETH-036) |
| Tinker (traps and gadgets) | class | Smithy | placeholder |
| Hexer (curses) | class | Library | placeholder |
| Mistcaller (heals over time, fire and water) | class | Guild Hall | built (ETH-198, trees ETH-204) |
| Runeward (melee ward-tank spellcaster) | class | Guild Hall | in progress (ETH-221) |
| ~~Mender (healer, can raise the fallen)~~ | class | Temple | dropped 2026-12-04: resurrection is the Lorekeeper's healing-tree capstone (ETH-173) |
| Wayfinder (ranged tracker) | class | Cartographer | placeholder |
| Gravecaller (calls on the dead) | class | Ossuary | placeholder |
| Chanter (party buffs) | class | Tavern | placeholder |
| Human | race | — (start) | built |
| Fenling | race | Guild Hall | built (ETH-160), sold in town (ETH-036) |
| Stonekin | race | Smithy | built (ETH-160), sold in town (ETH-036) |
| Ashborn (fire-touched) | race | Temple | placeholder |
| Tidefolk (flooded floors) | race | Cartographer | placeholder |
| Woodland race (consumes the fallen) | race | Ossuary, which doesn't exist yet: settle in ETH-179 | planned for M4 (ETH-179) |

## Items
- [x] [ETH-033 Four attributes and the stats derived from them](ETH-033-attributes-derived-stats.md)
- [x] [ETH-034 XP, leveling and per-class attribute growth](ETH-034-xp-leveling-class-growth.md)
- [x] [ETH-035 Class equipment proficiencies and race aptitudes](ETH-035-proficiencies-aptitudes.md)
- [x] [ETH-036 Milestone-gated class and race unlocks bought at the Guild Hall](ETH-036-milestone-unlocks-guild-hall.md)
- [x] [ETH-037 Ability engine - class abilities with targeting, cooldowns, MP and use-when conditions](ETH-037-class-signature-abilities.md)
- [ ] [ETH-038 Class fit for tactics - class-only options and bonuses for a good fit](ETH-038-class-aware-ai-roles.md)
- [x] [ETH-039 Survey ideas from DCSS and NetHack with clean-room notes](ETH-039-survey-roguelike-ideas.md)
- [x] [ETH-081 Give each attribute a second job](ETH-081-attribute-secondary-jobs.md)
- [x] [ETH-087 Class Mastery XP: every run banks XP toward a guild-wide level per class](ETH-087-class-mastery-levels.md)
- [x] [ETH-088 Talent tree engine: three trees per class and a build per adventurer](ETH-088-class-mastery-trees.md)
- [ ] [ETH-104 Personality quirks](ETH-104-personality-quirks.md)
- [x] [ETH-110 Rolled growth, shared kill XP and uncapped levels](ETH-110-leveling-followup.md)
- [x] [ETH-160 Starter set of unlockable classes and races](ETH-160-starter-classes-and-races.md)
- [x] [ETH-176 Classes start each run with a kit of gear](ETH-176-class-starting-kits.md)
- [x] [ETH-177 Reprice Finesse so classes can share one point budget](ETH-177-reprice-finesse.md)
- [ ] [ETH-179 A woodland race that heals by consuming the fallen but can't drink healing potions](ETH-179-corpse-eating-race.md)
- [x] [ETH-182 Revisit attributes and derived stats, starting with Grit](ETH-182-attribute-stat-revisit.md)
- [x] [ETH-184 Run-scope kill and identify counts, so the Reaver and Lorekeeper get their intended reveals](ETH-184-kill-identify-reveal-conditions.md)
- [x] [ETH-173 Resurrection - the capstone of the Lorekeeper's healing tree](ETH-173-resurrection-class.md)
- [x] [ETH-198 The Mistcaller: a fifth class, an elemental caster with heal-over-time, fire and water trees](ETH-198-elemental-caster-class.md)
- [x] [ETH-199 Status effects for class abilities](ETH-199-ability-status-effects.md)
- [ ] [ETH-200 Vanguard talent trees: Bulwark, Warlord and Breaker](ETH-200-vanguard-talent-trees.md)
- [ ] [ETH-201 Outrider talent trees: Marksman, Pathfinder and Skirmisher](ETH-201-outrider-talent-trees.md)
- [ ] [ETH-202 Reaver talent trees: Carnage, Bloodrage and Dread](ETH-202-reaver-talent-trees.md)
- [ ] [ETH-203 Lorekeeper talent trees: Mending, Hexcraft and Insight](ETH-203-lorekeeper-talent-trees.md)
- [x] [ETH-204 Mistcaller talent trees: Wellspring, Pyre and Undertow](ETH-204-mistcaller-talent-trees.md)
- [x] [ETH-205 Starting abilities for the Vanguard, Outrider, Reaver and Lorekeeper](ETH-205-class-starting-abilities.md)
- [x] [ETH-206 Ability bar on the party card, and casting and throwing while possessed](ETH-206-ability-bar-possessed-casting.md)
- [x] [ETH-217 Talent builds without class defaults - a new slot starts blank and keeps its build, random recruits roll one](ETH-217-recruit-talent-builds.md)
- [ ] [ETH-218 Talent mechanics: conditional modifiers, self would-fall, kill hooks that cut cooldowns, and status removal](ETH-218-talent-mechanics.md)
- [ ] [ETH-221 The Runeward: melee ward-tank spellcaster class and its three talent trees (Aegis, Sigilcraft, Spellblade)](ETH-221-runeward-class-and-trees.md)
- [x] [ETH-273 Clamp surviving party vitals when a max-HP or max-MP aura bearer falls](ETH-273-clamp-party-vitals-on-aura-loss.md)
- [x] [ETH-282 Clear ai.possessed on adventurer death so Call Back revival does not stall the run](ETH-282-clear-possessed-on-death-before-revive.md)
- [ ] [ETH-283 Gate Runeward Interpose Ward on active combat and align Guarded range](ETH-283-interpose-ward-combat-gate-and-range.md)
- [x] [ETH-332 Respect both distance limits when reviving an ally in deep water](ETH-332-flooded-revive-search.md)
- [x] [ETH-350 Improve the Mistcaller's Damage role](ETH-350-mistcaller-damage-balance.md)
- [x] [ETH-356 Make the AI see Siphon Mend as a self-heal and retune its talents](ETH-356-siphon-mend-heal-and-talents.md)
