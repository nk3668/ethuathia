---
epic: dungeon-gen
title: Dungeon generation
status: active
milestones: [M0, M1.5, M2, M5, M5.5, M5.6, M5.7, M6, M6.1, M8, later]
---

## Goal
Varied, always-connected floors built from reusable generation steps, linked into a dungeon with stairs and, later, forks.

## Scope
**In:**
- GenStep pipeline and step registry
- Floor types as data
- Dungeon graph, stairs, route forks
- Gravestone and altar placement

**Out (later or elsewhere):**
- Monster and item definitions (see `content`)

## Design refs
- `CLAUDE.md` §6: Floor variety and routing
- `docs/ARCHITECTURE.md` §3.6
- `docs/DIFFICULTY_PHILOSOPHY.md`

## Items
- [x] [ETH-377 Design route forks and the changes they need in the sim](ETH-377-route-fork-design.md)
- [x] [ETH-297 Build route forks with a final choice and one way home](ETH-297-route-forks.md)
- [x] [ETH-413 Add the five route types and the signs that name them](ETH-413-route-types.md)
- [x] [ETH-414 Add the Chandlery, an alternate stratum for the Lampless Galleries](ETH-414-the-chandlery.md)
- [x] [ETH-415 Add the Rime Larders, an alternate stratum for the Ash Kilns](ETH-415-the-rime-larders.md)
- [x] [ETH-416 Add the Pale Orchard, an alternate stratum for the Petrified Grove](ETH-416-the-pale-orchard.md)
- [x] [ETH-302 Expand selected floors with seeded bonus sections](ETH-302-seeded-bonus-sections.md)
- [x] [ETH-303 Seal bonus sections behind gates that charts open](ETH-303-chart-access.md)
- [x] [ETH-376 Let the party decide when to enter, explore and leave a bonus section](ETH-376-party-enters-bonus-sections.md)
- [x] [ETH-383 Let the party use a bonus section's reward, and ready the game for live section types](ETH-383-section-rewards.md)
- [x] [ETH-304 Add the guarded Treasure Vault](ETH-304-treasure-vault.md)
- [x] [ETH-305 Add the Elder Grove and its keepers](ETH-305-elder-grove.md)
- [x] [ETH-306 Add the Silent Bellfoundry and its protective ward](ETH-306-silent-bellfoundry.md)
- [x] [ETH-006 Dungeon gen pipeline: rooms-and-corridors floor](ETH-006-dungeon-gen-pipeline.md)
- [x] [ETH-046 Traps and searching](ETH-046-traps-searching.md)
- [ ] [ETH-049 Dungeon merchants](ETH-049-dungeon-merchants.md)
- [x] [ETH-072 Fountains with a documented effect table and a drink action](ETH-072-fountains.md)
- [ ] [ETH-098 Hand-made room vaults](ETH-098-hand-made-vaults.md)
- [ ] [ETH-102 A rival guild party in the dungeon](ETH-102-rival-guild.md)
- [ ] [ETH-107 Rare floor-wide dungeon events](ETH-107-dungeon-events.md)
- [x] [ETH-116 Dungeon encounters: placed interactive features with an interact action, choices and outcomes](ETH-116-dungeon-encounters.md)
- [x] [ETH-133 Extensible Danger scale, innate monster Bundles, and variable hidden dungeon depth](ETH-133-extensible-danger-and-hidden-depth.md)
- [x] [ETH-135 Threat-budget room encounters, cohesive group engagement, and corridor patrols](ETH-135-density-encounters-groups-and-patrols.md)
- [ ] [ETH-137 Stratum 2: The Drowned Cisterns (flooded halls, Danger 4 to 7)](ETH-137-themed-dungeon-drowned-cisterns.md)
- [x] [ETH-138 Stratum 1: The Mycelial Warren (caves, Danger 1 to 3)](ETH-138-themed-dungeon-mycelial-warren.md)
- [x] [ETH-139 Stratum 3: The Ash Kilns (fortress, Danger 7 to 11)](ETH-139-themed-dungeon-ash-kilns.md)
- [ ] [ETH-140 Stratum 4: The Salt Catacombs (wide halls, Danger 10 to 14)](ETH-140-themed-dungeon-salt-catacombs.md)
- [ ] [ETH-229 Dungeon strata - themed bands of 3-4 floors, each ending in a mini-boss floor](ETH-229-dungeon-strata.md)
- [x] [ETH-230 The second dungeon skeleton - The Underfold on placeholder strata, unlock, picker, per-stratum encounters and area-scaled turn cap](ETH-230-second-dungeon.md)
- [x] [ETH-232 Caves floor type - cellular-automata caves in two sizes](ETH-232-new-floor-types.md)
- [x] [ETH-248 The Underfold long-run close-out - full measurements and cap fixes](ETH-248-second-dungeon-long-run-close-out.md)
- [ ] [ETH-249 Deep water terrain and the swimmer tag](ETH-249-flooded-halls-floor-type.md)
- [ ] [ETH-250 Fortress and wide halls floor types](ETH-250-fortress-and-wide-halls-floor-types.md)
- [ ] [ETH-251 Stratum 5: The Petrified Grove (vast caves, Danger 13 to 17)](ETH-251-stratum-petrified-grove.md)
- [ ] [ETH-252 Stratum 6: The Black Fathoms (vast flooded halls, Danger 16 to 21)](ETH-252-stratum-black-fathoms.md)
- [x] [ETH-253 Stratum 7: The Hollow Court (vast fortress, Danger 19 to 25, the relic floor)](ETH-253-stratum-hollow-court.md)
- [ ] [ETH-255 More dungeon layout families - mines, crypts, great halls, towns](ETH-255-more-layout-families.md)
- [x] [ETH-293 Design bonus sections that expand dungeon floors and open through Cartographer charts](ETH-293-cartographer-bonus-sections.md)
- [x] [ETH-307 Add the Collapsed Survey, a bonus section that reveals the next floor](ETH-307-collapsed-survey.md)
- [x] [ETH-308 Add the Trial Hall, a bonus section with a champion fight for XP and Mastery](ETH-308-trial-hall.md)
- [x] [ETH-311 Add the Ember Glassworks, a fire-vented bonus section with a temporary lantern-fire buff](ETH-311-ember-glassworks.md)
- [x] [ETH-312 Add the Cold Crucible, a guarded forge section that tempers equipped gear](ETH-312-cold-crucible.md)
- [ ] [ETH-310 Turn the Elder Grove keepers into neutral or friendly creatures](ETH-310-grove-keepers-as-creatures.md)
- [ ] [ETH-313 Flooded halls generation - gen.flood and the two flooded floor types](ETH-313-flooded-halls-generation.md)
- [ ] [ETH-316 The Stone Remembers](ETH-316-the-stone-remembers.md)
- [ ] [ETH-339 Retire six unreachable Underfold floor types from discovery](ETH-339-retire-placeholder-halls.md)
- [x] [ETH-387 Scale a section's own monsters to the floor's Danger](ETH-387-section-monster-scaling.md)
- [x] [ETH-386 Split encounterSurge.ts and sectionVisit.ts into smaller modules](ETH-386-split-surge-and-section-visit.md)
- [x] [ETH-406 Give each bonus section type its live 40% chance per run](ETH-406-live-section-rates.md)
- [ ] [ETH-430 Traps in the Treasure Vault](ETH-430-treasure-vault-traps.md)
