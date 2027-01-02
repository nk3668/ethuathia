---
epic: town-meta
title: Town, currencies and upgrades
status: active
milestones: [M2, M2.1, M3, M4, M5.1, M5.4, M5.4.1, M5.5, M5.6, M5.7, M6, M6.1, M7, M8, later]
---

## Goal
Between runs the player spends three currencies on branching upgrade trees that change the next run.

## Scope
**In:**
- Profile state and pure update functions
- Currency trackers and run rewards
- Generic upgrade engine with pick-one tiers and respec
- Guild Hall, Smithy and Cartographer trees
- Town screen and Prepare screen

**Out (later or elsewhere):**
- Library tree (see `behavior-rules`)
- Temple (see `deities`)
- Ossuary and Tavern (see `lineage`)

## Design refs
- `CLAUDE.md` §3: Currencies
- `CLAUDE.md` §4: The Town
- `docs/ARCHITECTURE.md` §6
- `docs/VISUAL-DESIGN.md` §5.2, §6.1

## Items
- [x] [ETH-298 Add route preferences and stance choices at forks](ETH-298-advanced-exploration.md)
- [x] [ETH-417 Add Cartographer scouting for route forks](ETH-417-fork-scouting.md)
- [x] [ETH-300 Earn and bank Chart Fragments](ETH-300-underfold-currency-rewards.md)
- [x] [ETH-301 Open the Cartographer and sell the bonus-section access charts](ETH-301-cartographer-first-tier.md)
- [x] [ETH-379 Guild Hall Tier III names The Far Muster before the Underfold is open](ETH-379-guild-hall-names-far-muster.md)
- [x] [ETH-403 Remove the spare Lost Chart rule, which no mini-boss uses any more](ETH-403-retire-spare-lost-chart.md)
- [x] [ETH-023](ETH-023-at-risk-run-currency.md) Track run earnings as at-risk currency and lose 25% on a wipe
- [x] [ETH-048 Run history list](ETH-048-run-history.md)

More items are added when M2 becomes the current milestone.
- [x] [ETH-063 Upgrade engine and the Town screen with a Guild Hall](ETH-063-upgrade-engine-town.md)
- [x] [ETH-071 Party stances - Steady, Cautious, Reckless, Delve, Plunder and Fall back](ETH-071-doctrine-clear-or-stairs.md)
- [ ] [ETH-197 The Library building and its building quest](ETH-197-library-building-quest.md)
- [x] [ETH-074 Town buildings unlocked by milestones](ETH-074-locked-buildings.md)
- [x] [ETH-083 Leftover gold converts to Trophies when the party exits](ETH-083-gold-to-trophies.md)
- [x] [ETH-085 Depth-weighted Renown rewards](ETH-085-depth-weighted-renown.md)
- [x] [ETH-086 Split upgrade trees into permanent Foundations and free Tactics](ETH-086-foundations-and-tactics-trees.md)
- [x] [ETH-093 Unlock town buildings by finishing a quest for each](ETH-093-building-unlock-quests.md)
- [ ] [ETH-108 Guild trophy room](ETH-108-guild-trophy-room.md)
- [ ] [ETH-124 Retire veterans to Tavern jobs for permanent passive bonuses](ETH-124-tavern-veterans-retirement.md)
- [ ] [ETH-127 Achievements tracked with the objective engine](ETH-127-achievements.md)
- [x] [ETH-129 Unquiet Halls - an Omen that keeps floors from staying cleared](ETH-129-guild-hall-constant-respawn.md)
- [ ] [ETH-132 Rebuild the Guild Hall tree deeper, with ranked nodes and tiered costs](ETH-132-rescale-guild-hall-renown-costs.md)
- [ ] [ETH-159 Smithy upgrade tree spent in Trophies](ETH-159-smithy-tree.md)
- [ ] [ETH-187 Guild Hall nodes that need new mechanics](ETH-187-guild-hall-mechanic-nodes.md)
- [ ] [ETH-188 Smithy nodes that need new mechanics](ETH-188-smithy-mechanic-nodes.md)
- [x] [ETH-170 Building-tier quests open each building's next tier](ETH-170-building-tier-quests.md)
- [x] [ETH-171 Items carried out of the dungeon sell for Trophies](ETH-171-sell-carried-items.md)
- [x] [ETH-172 Upgrade engine supports ranked nodes and quest-locked tiers](ETH-172-upgrade-ranks-and-tiers.md)
- [x] [ETH-180 Stat tooltips name a ranked upgrade once, with its rank count](ETH-180-ranked-tooltip-stacking.md)
- [ ] ~~[ETH-174 The Cartographer building](ETH-174-cartographer.md)~~ dropped, superseded by ETH-292, ETH-293, ETH-298 and ETH-301 (M5.6)
- [x] [ETH-292 Plan Chart Fragments, the Cartographer's currency, and its later third-dungeon unlock](ETH-292-underfold-currency.md)
- [x] [ETH-190 Cartographer Tier I node that raises the quality of dungeon loot](ETH-190-better-loot-nodes.md)
- [x] [ETH-207 Guild Hall: Field Instructors, and the Training Grounds placement for ETH-088](ETH-207-guild-hall-tier-three.md)
- [x] [ETH-210 Guild Hall Tier III and harder tier quests, once a deeper dungeon exists](ETH-210-guild-hall-tier-three-deeper-dungeon.md)
- [x] [ETH-216 Town unlock for a shared party inventory](ETH-216-shared-inventory-unlock.md)
- [ ] [ETH-245 Party stash, a deeper shared-inventory node](ETH-245-party-stash.md)
- [x] [ETH-256 Prevent oversized transfers from waiting forever at stairs](ETH-256-stairs-transfer-cap.md)
- [x] [ETH-257 Count stack weight once in Give controls](ETH-257-give-stack-weight.md)
- [x] [ETH-265 Clear queued gives when the last recipient dies](ETH-265-give-dead-recipient.md)
- [x] [ETH-272 Allow stash-backed Trophies on wipes in checkRunResult](ETH-272-stash-wipe-trophies-validation.md)
- [x] [ETH-275 Fix stash upgrade identify checks and equipStash chosen swap matching](ETH-275-stash-identify-secrecy-and-chosen-swap.md)
- [x] [ETH-342 Explain when extra contract slots cannot add another objective](ETH-342-contract-board-useful-capacity.md)
- [x] [ETH-366 Show upgrade names in full in the town trees](ETH-366-tree-node-names-cut-off.md)
- [x] [ETH-368 Give the Supplies card room in the Town panel](ETH-368-supplies-card-cramped.md)
- [ ] [ETH-405 Locked tier tooltips call the tier by its row number](ETH-405-tier-gate-says-row-number.md)
- [x] [ETH-447 Name entered alternate Underfold strata in lostChartCarrier](ETH-447-lost-chart-carrier-forked-strata.md)
- [x] [ETH-448 Validate fork config fields in checkRunConfig and gate undiscovered route choices](ETH-448-check-run-config-fork-validation.md)
- [ ] [ETH-483 Ossuary - building, quest and Tier I](ETH-483-ossuary-tier-one.md)
- [ ] [ETH-484 Tavern - building and Tier I](ETH-484-tavern-tier-one.md)
- [ ] [ETH-485 Ossuary Tier II and its quest](ETH-485-ossuary-tier-two.md)
- [ ] [ETH-486 Tavern Tier II and its quest](ETH-486-tavern-tier-two.md)
- [ ] [ETH-489 Vigil Candles - a currency for victories, spent at the Ossuary](ETH-489-vigil-candles.md)
