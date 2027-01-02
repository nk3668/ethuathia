# Backlog Index

**Next ID: ETH-490**

**Current milestone: M7 (Lineage). M6.2 (M6 content expansion) closed 2027-01-01 (Nate) with a [written summary](M6.2-SUMMARY.md).**

This file holds open work only. Finished and dropped items, and the wave history of closed milestones, are in [DONE.md](DONE.md). An ID that is not listed here is there.

**Next: M7 wave 1.**

<a id="m7"></a>
**M7 plan** (Nate, 2027-01-01): adventurers last between runs. Survivors return, the dead leave graves, heirlooms and ghosts, and veterans retire to the Tavern. Every spec needs Nate's approval before it is built.

| M7 wave | Claude | Codex |
|---|---|---|
| 1 | [ETH-068](lineage/ETH-068-roster-lineage-core.md) roster and graveyard; [ETH-482](lineage/ETH-482-lineage-design-page.md) design page | [ETH-123](combat-items/ETH-123-allied-creatures.md) allied creatures; [ETH-108](town-meta/ETH-108-guild-trophy-room.md) trophy room |
| 2 | [ETH-069](lineage/ETH-069-gravestones-heirlooms.md) graves and heirlooms; [ETH-484](town-meta/ETH-484-tavern-tier-one.md) Tavern Tier I | [ETH-104](characters/ETH-104-personality-quirks.md) quirks; [ETH-271](lineage/ETH-271-historical-career-stats.md) career statistics with [ETH-460](lineage/ETH-460-curse-marked-graveyard-epitaphs.md) curse epitaphs, in one PR |
| 3 | [ETH-483](town-meta/ETH-483-ossuary-tier-one.md) Ossuary Tier I with [ETH-489](town-meta/ETH-489-vigil-candles.md) Vigil Candles, in one PR; [ETH-124](town-meta/ETH-124-tavern-veterans-retirement.md) retirement jobs | [ETH-101](bestiary/ETH-101-nemesis-system.md) nemesis (its spec covers ETH-099 too); [ETH-089](lineage/ETH-089-rare-dungeon-recruits.md) dungeon recruits |
| 4 | [ETH-125](lineage/ETH-125-ghost-allies.md) ghosts; [ETH-032](quests/ETH-032-rescue-contract.md) Rescue contract | [ETH-099](lineage/ETH-099-unique-carrying-heirloom.md) nemesis carries the heirloom; [ETH-126](lineage/ETH-126-descendants.md) descendants |
| 5 | [ETH-485](town-meta/ETH-485-ossuary-tier-two.md) Ossuary Tier II; [ETH-486](town-meta/ETH-486-tavern-tier-two.md) Tavern Tier II | [ETH-103](lineage/ETH-103-bards-ballads.md) ballads; [ETH-487](quests/ETH-487-nobody-dies-bounty.md) "nobody dies" and grave bounties |
| 6 | [ETH-488](ETH-488-m7-milestone-review.md) milestone review | none |

**Effort levels** (Nate asked for these, 2027-01-01). Nate sets the session's effort before the item starts. Anything not listed runs at the normal setting. Recheck later waves once their specs exist.

| Wave | Item | Lane | Raise effort for | Why |
|---|---|---|---|---|
| 1 | ETH-068 | Claude | spec, build and Codex's review | Changes existing saves, and the rest of M7 builds on it |
| 1 | ETH-123 | Codex | spec and build | Separates "on the party's side" from "party member" across the sim |
| 2 | ETH-069 | Claude | spec and build | Real items pass between runs for the first time |
| 2 | ETH-104 | Codex | spec and build | Changes AI choices, where back-and-forth loops come from |
| 3 | ETH-101 | Codex | mainly the spec | Also designs ETH-099, and carries a monster between runs |
| 3 | ETH-089 | Codex | spec and build | Joins companions, locked classes, talents, Mastery and the roster |
| 4 | ETH-125 | Claude | spec and build | New AI behavior on top of ETH-123 |
| 4 | ETH-032 | Claude | spec only | Where a lost adventurer comes from is still open |

If only one item per lane is raised, make it ETH-068 for Claude and ETH-123 for Codex.

M7 rules, on top of the wave rules below:
- The milestone branch is `m7`, cut from `main` once this plan is merged. Waves use `m7-wave-N`. `m7` goes to `main` once, after ETH-488.
- Claude and Codex review each other's work. Peer review is High for every item except ETH-482 and ETH-488 (Low), because the rest change saves, AI rules, shared engines or rewards. Recheck each against its finished diff.
- No building node is sold before it does something: ETH-124 and ETH-125 add their own nodes to the Tavern and the Ossuary.
- Shared files to watch: the `adventurers` slice version (ETH-069 and ETH-271 in wave 2), `STATE_VERSION`, and the share of owned nodes that offers the next building quest.
- There is no balance pass. ETH-168 moved to `later`, so lineage numbers are provisional.

**Wave rules** (carried over from the M5.5 plan; see also [the wave workflow](WORKFLOW.md)):
- Each wave has its own branch, and its items branch from and merge into it. It then goes to the [milestone branch](WORKFLOW.md#branches) in one PR. (M6 waves went to `main`.)
- A wave starts once the previous wave has merged, and its branch is always cut from the [milestone branch](WORKFLOW.md#branches) (Nate, 2026-12-29).
- No item in a wave depends on another item in the same wave, and a lane never takes a second item mid-wave: no mini-waves inside a wave (Nate, 2026-12-15).
- Two items per wave is the plan, not a cap. If an item splits at spec time, its parts stay in the same wave side by side (Nate, 2026-12-15). A part that needs another part goes to the next wave instead.
- Watch the shared hot spots when lanes or waves overlap: `STATE_VERSION` bumps (rebase and keep both migrations), the bestiary count bounds in `bestiary.test.ts`, the Underfold `DungeonDef` strata list and INDEX.md rows.
- No sim run goes over 20 seeds until the milestone's balancing item.
- All items merge into the wave branch once their checks are clean. The wave PR is peer-reviewed before it merges into the milestone branch (Nate, 2026-12-29).

Sorted by milestone, then priority. See [README.md](README.md) for conventions.

## Milestones

From M2 on, each milestone is one theme (roadmap in [`../docs/GAME-DESIGN.md`](../docs/GAME-DESIGN.md) §10). Each ends with a balance capstone.

| Milestone | Theme | Capstone |
|---|---|---|
| M0–M1.6 | Skeleton, a full run, living dungeon, review follow-ups | done |
| M2 | Meta loop: town economy, unlocks, records, desktop saves | ETH-161 |
| M2.1 | Town trees: the Guild Hall and Smithy trees from the town-tree page (v4) | ETH-161 |
| M2.2 | Minimal Omens: ranks, one reward multiplier, unlocked by town nodes | ETH-161 |
| M3 | Tactics and AI | ETH-165 |
| M4 | Classes and roles | ETH-146 |
| M5 | Foes and loot: monster abilities, strata and themed mini-bosses, families, elites, affixes | ETH-166 (at the end of M5.5) |
| M5.1 | Miscellaneous changes after M5 | ETH-166 (at the end of M5.5) |
| M5.4 | Review fixes for transfers, sleeping monsters and throw orders | None |
| M5.4.1 | Merge review follow-ups for combat, loadouts, targeting, transfers and run statistics | None |
| M5.5 | The Underfold, dungeon-exclusive uniques and the difficulty preview | ETH-166, both dungeons through M5.5 |
| M5.5.1 | [M5.5 merge review follow-ups](M5.5-REVIEW.md) | None |
| M5.6 | Pre-M6 fixes from the M5.5 and ETH-166 reviews, then the Cartographer, Chart Fragments and bonus sections | None (ETH-299 moved to `later`) |
| M5.7 | Route forks, scouting and route preferences | done: milestone review ETH-424 (ETH-378 moved to `later`) |
| M6 | Quests and risk (contracts, bounties, encounters, Omens, traps) | done: milestone review ETH-428 (ETH-167 moved to `later`) |
| M6.1 | Follow-ups from the M5.5 and M5.6 reviews and the [M5.7 merge review](M5.7-REVIEW.md), in seven waves and two Gemini swarms | done: [closing summary](M6.1-SUMMARY.md) ETH-464 |
| M6.2 | M6 content expansion: more unique legendaries, bounty objective types and tempting cursed items (ETH-461 to ETH-463), and the known problems left from M6.1 (ETH-465 to ETH-469, ETH-472, ETH-473), in three waves and one Gemini swarm | done: [closing summary](M6.2-SUMMARY.md) ETH-475 |
| M7 | Lineage | milestone review ETH-488 (ETH-168 moved to `later`) |
| M8 | Gods and world | ETH-169 |

## Epics

| Epic | Title | Status | Milestones |
|---|---|---|---|
| [project-setup](project-setup/_epic.md) | Project setup and tooling | active | M0, M5 |
| [sim-core](sim-core/_epic.md) | Simulation core | active | M0, M1, M2, M6.1, later |
| [dungeon-gen](dungeon-gen/_epic.md) | Dungeon generation | active | M0, M1.5, M2, M5, M5.5, M5.6, M5.7, M6, M6.1, M8, later |
| [adventurer-ai](adventurer-ai/_epic.md) | Decision engine and baseline AI | active | M0, M1, M1.6, M3, M4, M5.5, M5.5.1, M5.6, M5.7, M6, M6.1, M6.2, later |
| [behavior-rules](behavior-rules/_epic.md) | Tactics (formerly behavior rules) | active | M2, M3, M5.4.1, later |
| [combat-items](combat-items/_epic.md) | Combat, items and statuses | active | M1, M1.6, M4, M5, M5.1, M5.4, M5.4.1, M5.5, M5.6, M6, M6.1, M6.2, M7, later |
| [content](content/_epic.md) | Content definitions | active | M0, M7 |
| [town-meta](town-meta/_epic.md) | Town, currencies and upgrades | active | M2, M2.1, M3, M4, M5.1, M5.4, M5.4.1, M5.5, M5.6, M5.7, M6, M6.1, M7, M8, later |
| [saves-platform](saves-platform/_epic.md) | Saves, desktop packaging and time-away | active | M2, M6.1, M8, later |
| [risk-omens](risk-omens/_epic.md) | Omens and conducts | active | M2, M2.2, M5.6, M6, M8, later |
| [lineage](lineage/_epic.md) | Lineage | active | M2, M7, M8 |
| [deities](deities/_epic.md) | Deities and altars | active | M8 |
| [ui-shell](ui-shell/_epic.md) | UI shell and kit | active | M0, M1, M2, M4, M5.4.1, M5.5, M5.6, M5.7, M6, M6.1, later |
| [map-renderer](map-renderer/_epic.md) | Map renderer | active | M0, M1, M5.6, M6.2, later |
| [codex-tooltips](codex-tooltips/_epic.md) | Codex and tooltips | active | M1.6, M2, M5, M5.5.1, M5.6, M6.1, later |
| [tools-balance](tools-balance/_epic.md) | Test and balance tooling | active | M0, M1, M1.5, M1.6, M2, M3, M4, M5, M5.5, M5.6, M5.7, M6, M6.1, M8, later |
| [quests](quests/_epic.md) | Quests: contracts and bounties | active | M1, M1.5, M2, M5.6, M6, M6.2, M7, later |
| [characters](characters/_epic.md) | Characters: attributes, classes and races | active | M1, M2, M4, M5.4.1, M5.5, M5.5.1, M5.6, M7, later |
| [bestiary](bestiary/_epic.md) | Bestiary: monsters, uniques and elites | active | M1, M1.5, M2, M5, M5.4, M5.4.1, M5.5, M6.1, M7, later |

## Open items

| ID | Title | Epic | Milestone | Priority | Status | Size |
|---|---|---|---|---|---|---|
| [ETH-123](combat-items/ETH-123-allied-creatures.md) | Allied non-party creatures: actors that fight with the party without being members | combat-items | M7 | P1 | pending-review | M |
| [ETH-068](lineage/ETH-068-roster-lineage-core.md) | Persistent roster, graveyard and Graveyard tab | lineage | M7 | P2 | done | M |
| [ETH-271](lineage/ETH-271-historical-career-stats.md) | Preserve historical run breakdowns and adventurer career statistics | lineage | M7 | P3 | idea | M |
| [ETH-069](lineage/ETH-069-gravestones-heirlooms.md) | Gravestones and heirlooms in the dungeon | lineage | M7 | P2 | idea | M |
| [ETH-124](town-meta/ETH-124-tavern-veterans-retirement.md) | Retire veterans to Tavern jobs for permanent passive bonuses | town-meta | M7 | P2 | idea | M |
| [ETH-482](lineage/ETH-482-lineage-design-page.md) | Lineage design page - the Ossuary and Tavern trees, heirloom rules and where traits come from | lineage | M7 | P2 | done | M |
| [ETH-483](town-meta/ETH-483-ossuary-tier-one.md) | Ossuary - building, quest and Tier I | town-meta | M7 | P2 | idea | M |
| [ETH-484](town-meta/ETH-484-tavern-tier-one.md) | Tavern - building and Tier I | town-meta | M7 | P2 | idea | M |
| [ETH-485](town-meta/ETH-485-ossuary-tier-two.md) | Ossuary Tier II and its quest | town-meta | M7 | P2 | idea | M |
| [ETH-486](town-meta/ETH-486-tavern-tier-two.md) | Tavern Tier II and its quest | town-meta | M7 | P2 | idea | M |
| [ETH-489](town-meta/ETH-489-vigil-candles.md) | Vigil Candles - a currency for victories, spent at the Ossuary | town-meta | M7 | P2 | idea | S |
| [ETH-488](ETH-488-m7-milestone-review.md) | M7 milestone review - what was built, how it plays, and a demo | none | M7 | P2 | idea | S |
| [ETH-032](quests/ETH-032-rescue-contract.md) | Rescue contract | quests | M7 | P3 | idea | M |
| [ETH-089](lineage/ETH-089-rare-dungeon-recruits.md) | Rare adventurers met in the dungeon who join the party | lineage | M7 | P3 | idea | M |
| [ETH-099](lineage/ETH-099-unique-carrying-heirloom.md) | A monster that killed an adventurer returns carrying their heirloom | lineage | M7 | P3 | idea | M |
| [ETH-101](bestiary/ETH-101-nemesis-system.md) | Nemesis system | bestiary | M7 | P3 | idea | M |
| [ETH-103](lineage/ETH-103-bards-ballads.md) | Bard's ballads from run highlights | lineage | M7 | P3 | idea | M |
| [ETH-104](characters/ETH-104-personality-quirks.md) | Personality quirks | characters | M7 | P3 | idea | M |
| [ETH-108](town-meta/ETH-108-guild-trophy-room.md) | Guild trophy room | town-meta | M7 | P3 | done | M |
| [ETH-125](lineage/ETH-125-ghost-allies.md) | Ghosts at graves, hostile or allied with the Ossuary | lineage | M7 | P3 | idea | M |
| [ETH-126](lineage/ETH-126-descendants.md) | Descendant recruits inherit a trait from a fallen adventurer | lineage | M7 | P3 | idea | S |
| [ETH-460](lineage/ETH-460-curse-marked-graveyard-epitaphs.md) | Record accepted mid-run curses in Graveyard epitaphs | lineage | M7 | P3 | idea | S |
| [ETH-487](quests/ETH-487-nobody-dies-bounty.md) | Two lineage bounties - bring everyone home alive, and visit a guild grave | quests | M7 | P3 | idea | M |
| [ETH-051](lineage/ETH-051-gravestone-interactions.md) | Gravestone interactions: minor loot, a patron boon and an epitaph | lineage | M8 | P2 | idea | M |
| [ETH-070](deities/ETH-070-deity-core.md) | Patron deities with a blessing, a taboo and Favor | deities | M8 | P2 | idea | M |
| [ETH-128](saves-platform/ETH-128-time-away-catch-up.md) | Time-away catch-up simulation and summary | saves-platform | M8 | P2 | idea | M |
| [ETH-169](tools-balance/ETH-169-gods-and-world-balance-pass.md) | Deities, merchants and themed dungeons balance pass (M8 capstone) | tools-balance | M8 | P2 | idea | M |
| [ETH-429](risk-omens/ETH-429-conduct-tracking.md) | Conducts tracked each run, paying Favor | risk-omens | M8 | P2 | idea | M |
| [ETH-049](dungeon-gen/ETH-049-dungeon-merchants.md) | Dungeon merchants | dungeon-gen | M8 | P3 | idea | M |
| [ETH-098](dungeon-gen/ETH-098-hand-made-vaults.md) | Hand-made room vaults | dungeon-gen | M8 | P3 | idea | M |
| [ETH-107](dungeon-gen/ETH-107-dungeon-events.md) | Rare floor-wide dungeon events | dungeon-gen | M8 | P3 | idea | M |
| [ETH-459](deities/ETH-459-purification-shrine-shed-curse.md) | Purification shrine to shed a mid-run curse | deities | M8 | P3 | idea | S |
| [ETH-279](combat-items/ETH-279-known-list-identified-item-properties.md) | Preserve identified affixes, artifacts, enchantments, and blessed state in knownList | combat-items | later | P2 | idea | S |
| [ETH-281](adventurer-ai/ETH-281-stance-block-yield-corpse-and-heals.md) | Make stanceBlock yield to Briarfolk corpses and ready class healing abilities | adventurer-ai | later | P2 | idea | S |
| [ETH-283](characters/ETH-283-interpose-ward-combat-gate-and-range.md) | Gate Runeward Interpose Ward on active combat and align Guarded range | characters | later | P2 | idea | S |
| [ETH-284](ui-shell/ETH-284-run-summary-history-talents-and-stash.md) | Persist and render member talents and run.stash sales in RunSummary, Run History, and Trophies tooltip | ui-shell | later | P2 | idea | M |
| [ETH-285](ui-shell/ETH-285-talents-panel-stale-selection-on-class-change.md) | Clear stale selectedNode in TalentsPanel when switching slot class in PartyPanel | ui-shell | later | P2 | idea | S |
| [ETH-286](ui-shell/ETH-286-vfx-ability-tags-stairs-bleed-and-toast-cap.md) | Fix ability VFX tags, cross-floor tookStairs VFX bleed, and ChronicleToast cap stall | ui-shell | later | P2 | idea | M |
| [ETH-287](ui-shell/ETH-287-monster-ability-and-hexspitting-log-attribution.md) | Attribute non-bolt monster ability kills and templated Hexspitting attacks in logs | ui-shell | later | P2 | idea | M |
| [ETH-050](combat-items/ETH-050-summons-pets.md) | Summons and pets | combat-items | later | P3 | idea | M |
| [ETH-096](combat-items/ETH-096-rechargeable-wands.md) | Wands that recharge on each new floor | combat-items | later | P3 | idea | M |
| [ETH-100](bestiary/ETH-100-scavenger-family.md) | Scavenger monster family | bestiary | later | P3 | idea | M |
| [ETH-102](dungeon-gen/ETH-102-rival-guild.md) | A rival guild party in the dungeon | dungeon-gen | later | P3 | idea | M |
| [ETH-240](combat-items/ETH-240-xp-bonus-food.md) | A meal that grants bonus XP | combat-items | later | P3 | idea | S |
| [ETH-241](behavior-rules/ETH-241-food-habits.md) | Food habits and a Library unlock for the pre-fight meal | behavior-rules | later | P3 | idea | S |
| [ETH-242](town-meta/ETH-242-buy-food.md) | Buy food in town and from dungeon merchants | town-meta | later | P3 | idea | S |
| [ETH-106](combat-items/ETH-106-pets-that-level.md) | Pets that persist and level up | combat-items | later | P3 | idea | M |
| [ETH-127](town-meta/ETH-127-achievements.md) | Achievements tracked with the objective engine | town-meta | later | P3 | idea | M |
| [ETH-247](town-meta/ETH-247-flasks-in-party-stash.md) | Flasks in the party stash and throws from it | town-meta | later | P3 | idea | S |
| [ETH-255](dungeon-gen/ETH-255-more-layout-families.md) | More dungeon layout families - mines, crypts, great halls, towns | dungeon-gen | later | P3 | idea | M |
| [ETH-266](combat-items/ETH-266-dot-stacking.md) | Compare stacking and ramping damage over time | combat-items | later | P3 | idea | S |
| [ETH-267](sim-core/ETH-267-fallen-floor-scheduling.md) | Review monster turns on floors with only fallen adventurers | sim-core | later | P2 | idea | S |
| [ETH-268](sim-core/ETH-268-monster-stairs.md) | Review monster access to the stairs action | sim-core | later | P3 | idea | S |
| [ETH-269](sim-core/ETH-269-party-stairs-experiment.md) | Compare group and separate stair travel as a possible Omen | sim-core | later | P3 | idea | M |
| [ETH-289](codex-tooltips/ETH-289-codex-self-would-fall-food-potency-and-ethan.md) | Fix Codex text for selfWouldFall tooltips, food buff potency, and Ethan / Ethan's Apology drop sources | codex-tooltips | later | P3 | idea | S |
| [ETH-290](ui-shell/ETH-290-hud-metrics-exit-bonus-log-filter-and-strip-overlap.md) | Fix live HUD metrics, Exit Bonus parity, log actor filters/pill, and narrow strip overlap | ui-shell | later | P3 | idea | M |
| [ETH-291](ui-shell/ETH-291-possessed-ui-stash-command-export-and-cleanup.md) | Fix possessed UI status/floor-use parity, export OrderStashCommand, and clean up dead code/tooltips | ui-shell | later | P3 | idea | S |
| [ETH-360](tools-balance/ETH-360-dungeon-acceptance-sweep.md) | Run the 200-seed acceptance checks deferred from ETH-166 on both dungeons | tools-balance | later | P2 | idea | M |
| [ETH-167](tools-balance/ETH-167-quests-and-risk-balance-pass.md) | Quests, Omens and reward multiplier balance pass | tools-balance | later | P2 | idea | M |
| [ETH-299](tools-balance/ETH-299-exploration-balance.md) | Balance pass for bonus sections, Chart Fragments and return-trip balance | tools-balance | later | P2 | idea | M |
| [ETH-378](tools-balance/ETH-378-route-fork-balance.md) | M5.7 capstone - route forks and route preferences balance | tools-balance | later | P2 | idea | M |
| [ETH-168](tools-balance/ETH-168-lineage-balance-pass.md) | Lineage balance pass | tools-balance | later | P2 | idea | M |
| [ETH-316](dungeon-gen/ETH-316-the-stone-remembers.md) | The Stone Remembers | dungeon-gen | later | P3 | idea | S |
| [ETH-317](combat-items/ETH-317-gear-against-deep-water.md) | Gear that eases wading through deep water | combat-items | later | P3 | idea | M |
| [ETH-318](dungeon-gen/ETH-318-ringed-keep-and-wards.md) | Ringed keep with gates, and cell wards, for fortress floors | dungeon-gen | later | P3 | idea | M |
| [ETH-404](combat-items/ETH-404-short-burns-caught-on-own-turn.md) | Decide whether a one-turn damaging status caught on your own turn should still bite | combat-items | later | P3 | idea | S |
| [ETH-405](town-meta/ETH-405-tier-gate-says-row-number.md) | Locked tier tooltips call the tier by its row number | town-meta | later | P3 | idea | S |
| [ETH-408](adventurer-ai/ETH-408-trial-hall-hunt-chases-retreating-foe.md) | Stop the hunt before the Trial Hall challenge chasing a foe that keeps backing away | adventurer-ai | later | P3 | idea | S |
| [ETH-409](ui-shell/ETH-409-targeting-banner-covers-target.md) | Keep the targeting banner off the target near the top of a map | ui-shell | later | P3 | idea | S |
| [ETH-410](saves-platform/ETH-410-reload-drops-the-run.md) | Warn before a reload drops the run, or save and resume it | saves-platform | later | P2 | idea | M |
| [ETH-411](combat-items/ETH-411-chronicle-chest-finds.md) | Give valuable gear from a chest its chronicle moment | combat-items | later | P3 | idea | S |
| [ETH-412](saves-platform/ETH-412-slow-or-failing-storage.md) | Tell the player when a save is slow to load or isn't being written | saves-platform | later | P2 | idea | S |
| [ETH-423](bestiary/ETH-423-monster-mp-text.md) | Correct the text that says monster MP never comes back | bestiary | later | P3 | idea | S |
| [ETH-430](dungeon-gen/ETH-430-treasure-vault-traps.md) | Traps in the Treasure Vault | dungeon-gen | later | P3 | idea | S |
| [ETH-433](adventurer-ai/ETH-433-loot-rule-and-contract-items.md) | Keep the loot rule off dropped contract items on the way home, and fix "a Ember Reliquary" | adventurer-ai | later | P3 | idea | S |
| [ETH-434](combat-items/ETH-434-regeneration-heals-one-turn-less.md) | Make Regenerating heal as many turns as its text says | combat-items | later | P3 | idea | S |
| [ETH-435](adventurer-ai/ETH-435-berserker-charge-and-keep-away.md) | Stop a Reaver's Berserker charge trading steps with Keep away | adventurer-ai | later | P3 | idea | S |
| [ETH-437](quests/ETH-437-gloam-rat-bounty-supply.md) | Make the board bounty *Rats in the stores* possible to finish | quests | later | P3 | idea | S |
| [ETH-439](combat-items/ETH-439-articles-before-the-names.md) | Fix "its The Long Patience" in lines about named gear | combat-items | later | P3 | idea | S |
| [ETH-476](adventurer-ai/ETH-476-guard-front-pick-up-flip.md) | Stop a Tank going back and forth between Guard the front and picking up an item | adventurer-ai | later | P3 | idea | S |
| [ETH-477](adventurer-ai/ETH-477-leave-zone-back-and-forth.md) | Stop adventurers going back and forth at the edge of a harmful zone | adventurer-ai | later | P3 | idea | S |
| [ETH-478](adventurer-ai/ETH-478-guard-front-untested-gaps.md) | Check two untested cases where a Tank could still go back and forth | adventurer-ai | later | P3 | idea | S |
| [ETH-479](combat-items/ETH-479-legendary-test-gaps.md) | Test Tripwright's Gloves in the hands slot and Candlemother on a shared heal | combat-items | later | P3 | idea | S |
| [ETH-480](adventurer-ai/ETH-480-delve-explore-stairs-flip-while-wounded.md) | Stop a wounded Delve member going back and forth between exploring and the stairs | adventurer-ai | later | P3 | idea | S |
| [ETH-481](adventurer-ai/ETH-481-two-stranded-allies-stall-the-escort.md) | Stop an escort standing still when two members need one at once | adventurer-ai | later | P3 | idea | S |
| [ETH-451](saves-platform/ETH-451-save-decode-import-and-keep-original-polish.md) | Polish save decode ID reservation, import timestamp, file-read errors and keepOriginal | saves-platform | later | P3 | idea | S |
| [ETH-452](ui-shell/ETH-452-recovery-and-start-over-dialog-polish.md) | Fix focus restoration, StartOverDialog retry title and unreachable SaveOptions copy | ui-shell | later | P3 | idea | S |
| [ETH-453](combat-items/ETH-453-hatch-geometry-discovery-and-guards.md) | Tighten hatch doorway geometry, visible-brood discovery and section 11.6 guards | combat-items | later | P3 | idea | S |
| [ETH-454](map-renderer/ETH-454-ordered-stair-checkmark-fit-mode-scaling.md) | Scale Overlay.Ordered staircase checkmark halo to cell size in Fit mode | map-renderer | later | P3 | idea | S |
| [ETH-455](codex-tooltips/ETH-455-stratum-codex-other-way-live-discovery.md) | Include live-run discoveries in Stratum Codex Other way field | codex-tooltips | later | P3 | idea | S |
| [ETH-456](tools-balance/ETH-456-fork-scouting-harness-parity.md) | Fix headless harness parity for --fork-scouting and --upgrades field_gazetteer | tools-balance | later | P3 | idea | S |
| [ETH-458](sim-core/ETH-458-split-zones-and-profile-store.md) | Proactively split zones.ts and profileStore.ts before hitting the 600-line cap | sim-core | later | P3 | idea | M |
| [ETH-470](adventurer-ai/ETH-470-squeeze-past-onto-hazard.md) | Stop a walk squeezing past an ally onto a fire vent | adventurer-ai | later | P3 | idea | S |
| [ETH-471](adventurer-ai/ETH-471-tank-relief-against-casters.md) | Let a Tank relieve a fleeing ally when the nearest foe is a caster or support | adventurer-ai | later | P3 | idea | M |
| [ETH-225](risk-omens/ETH-225-one-more-floor-greed-push.md) | "One more floor?" greed push after the contracts are done | risk-omens | later | P3 | on hold | M |
