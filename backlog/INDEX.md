# Backlog Index

**Next ID: ETH-402**

**Current milestone: M5.6 (pre-M6 fixes, then the Cartographer and bonus sections). M5.5 closed 2026-12-21 (Nate); its open acceptance checks are in ETH-360, now `later`.**

This file holds open work only. Finished and dropped items, and the wave history of closed milestones, are in [DONE.md](DONE.md). An ID that is not listed here is there.

**M5.6 – Cartographer and bonus sections.** Waves 1 to 16 are done ([history](DONE.md#wave-history)). The rest was planned with Nate on 2026-12-22. On 2026-12-23 Nate left it to Claude to place ETH-379 to ETH-382, and had ETH-385 and ETH-386 filed. He also put the UI waves, which follow ETH-384, before Wave 17:

| Wave | Items | After it |
|---|---|---|
| UI-1 | ETH-395 run screen layout; ETH-396 quieter log | |
| UI-2 | ETH-397 shorter Embark; ETH-398 run summary; ETH-399 Start over button | |
| UI-3 | ETH-227 goal tracker (its spec has open questions for Nate) | Wave 17 |
| 17 | ETH-311 Ember Glassworks; ETH-312 Cold Crucible (Gemini's designs, approved by Nate 2026-12-22); ETH-379 Guild Hall contract name | |
| 18 | ETH-296 expanded-floor check and live section rates; ETH-385 identify roll on encounter gear; ETH-386 file splits | |
| 19 | ETH-299, the capstone | M5.6 closes |

Rules for these waves:
- ETH-302 owns what ETH-301 and ETH-303 share: the section registry and the `RunConfig` field listing the types the guild can open.
- Sections are added after everything else on a floor, so nothing on the main floor moves.
- Each section type goes live when it merges, once per dungeon until ETH-296. No chart is sold for a type that isn't in the game.
- Each type brings its own layout, guards, gate, encounter, outcome, AI rule for using it, and log and Codex text. ETH-383 has the shared parts: a type names its `reward`, and the stance decides what happens after it.
- Peer review: ETH-296 is Medium and every other build item High. ETH-302, ETH-303 and ETH-376 need it most.
- No sim run goes over 20 seeds before ETH-299. ETH-360 (200 seeds) is `later` (Nate).

**M5.7 – Route forks** (Nate moved them out of M5.6 on 2026-12-22): ETH-377 the design, ETH-297 the build, ETH-298 scouting and route preferences, then ETH-378, the capstone. Its waves are planned when M5.6 closes.

Decisions: Chart Fragments come only from the deep Underfold and from bonus sections; during development every section type is guaranteed once per dungeon, and live rates come in ETH-296; the party stance decides whether the AI enters a section; the Grove keepers aren't creatures until ETH-310 (M6). After M5.6, revisit ETH-309 (town progress must survive a failed run save). No third dungeon is scheduled here.

**Wave rules** (carried over from the M5.5 plan; see also [the wave workflow](WORKFLOW.md)):
- Each wave has its own branch (`m56-wave-N`), and its items branch from and merge into it. It then goes to `main` in one PR.
- If a wave starts before the previous wave merges to `main`, cut its branch from the previous wave branch, not from `main`, and merge the wave PRs to `main` in order.
- No item in a wave depends on another item in the same wave, and a lane never takes a second item mid-wave: no mini-waves inside a wave (Nate, 2026-12-15).
- Two items per wave is the plan, not a cap. If an item splits at spec time, its parts stay in the same wave side by side (Nate, 2026-12-15). A part that needs another part goes to the next wave instead.
- Watch the shared hot spots when lanes or waves overlap: `STATE_VERSION` bumps (rebase and keep both migrations), the bestiary count bounds in `bestiary.test.ts`, the Underfold `DungeonDef` strata list and INDEX.md rows.
- Every High or Medium item that gets no outside review gets a fresh-context Claude reviewer, with no part in building it, before Nate's go-ahead. Nate records that as a waiver of peer review. Low items merge on Claude's verification.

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
| M5.6 | Pre-M6 fixes from the M5.5 and ETH-166 reviews, then the Cartographer, Chart Fragments and bonus sections | ETH-299 |
| M5.7 | Route forks, scouting and route preferences | ETH-378 |
| M6 | Quests and risk (contracts, bounties, encounters, Omens) | ETH-167 |
| M6.1 | Deferred M5.5 merge review follow-ups (ETH-335, 336, 339–341, 343, 345–348) and M5.6 follow-ups (ETH-372 to ETH-375) | None |
| M7 | Lineage | ETH-168 |
| M8 | Gods and world | ETH-169 |

## Epics

| Epic | Title | Status | Milestones |
|---|---|---|---|
| [project-setup](project-setup/_epic.md) | Project setup and tooling | active | M0 |
| [sim-core](sim-core/_epic.md) | Simulation core | active | M0, M1, M2, later |
| [dungeon-gen](dungeon-gen/_epic.md) | Dungeon generation | active | M0, M1.5, M2, M5, M5.5, M5.6, M5.7, M6, M6.1, M8, later |
| [adventurer-ai](adventurer-ai/_epic.md) | Decision engine and baseline AI | active | M0, M1, M1.6, M3, M5.5.1, M5.6, M6, M6.1, later |
| [behavior-rules](behavior-rules/_epic.md) | Tactics (formerly behavior rules) | active | M2, M3, M5.4.1, later |
| [combat-items](combat-items/_epic.md) | Combat, items and statuses | active | M1, M1.6, M4, M5, M5.1, M5.4, M5.4.1, M5.5, M5.6, M6.1, M7, later |
| [content](content/_epic.md) | Content definitions | active | M0, M7 |
| [town-meta](town-meta/_epic.md) | Town, currencies and upgrades | active | M2, M2.1, M3, M4, M5.1, M5.4, M5.4.1, M5.5, M5.6, M5.7, M6, M6.1, M7, M8, later |
| [saves-platform](saves-platform/_epic.md) | Saves, desktop packaging and time-away | active | M2, M8, later |
| [risk-omens](risk-omens/_epic.md) | Omens and conducts | active | M2, M2.2, M5.6, M6 |
| [lineage](lineage/_epic.md) | Lineage | active | M2, M7, M8 |
| [deities](deities/_epic.md) | Deities and altars | active | M8 |
| [ui-shell](ui-shell/_epic.md) | UI shell and kit | active | M0, M1, M2, M4, M5.4.1, M5.5, M5.6, M6, M6.1, later |
| [map-renderer](map-renderer/_epic.md) | Map renderer | active | M0, M1 |
| [codex-tooltips](codex-tooltips/_epic.md) | Codex and tooltips | active | M1.6, M2, M5, M5.5.1, M5.6, M6.1, later |
| [tools-balance](tools-balance/_epic.md) | Test and balance tooling | active | M0, M1, M1.5, M1.6, M2, M3, M4, M5, M5.5, M5.6, M5.7, M6, M6.1, M7, M8 |
| [quests](quests/_epic.md) | Quests: contracts and bounties | active | M1, M1.5, M2, M5.6, M6, M7 |
| [characters](characters/_epic.md) | Characters: attributes, classes and races | active | M1, M2, M4, M5.4.1, M5.5.1, M5.6, M7, later |
| [bestiary](bestiary/_epic.md) | Bestiary: monsters, uniques and elites | active | M1, M1.5, M2, M5, M5.4, M5.4.1, M5.5, M7, later |

## Open items

| ID | Title | Epic | Milestone | Priority | Status | Size |
|---|---|---|---|---|---|---|
| [ETH-311](dungeon-gen/ETH-311-ember-glassworks.md) | Add the Ember Glassworks, a fire-vented bonus section with a temporary lantern-fire buff | dungeon-gen | M5.6 | P2 | idea | M |
| [ETH-312](dungeon-gen/ETH-312-cold-crucible.md) | Add the Cold Crucible, a guarded forge section that tempers equipped gear | dungeon-gen | M5.6 | P2 | idea | M |
| [ETH-296](tools-balance/ETH-296-expanded-floor-regression.md) | Check auto-restart, map readability and performance on expanded floors | tools-balance | M5.6 | P2 | idea | M |
| [ETH-299](tools-balance/ETH-299-exploration-balance.md) | M5.6 capstone - bonus sections, Chart Fragments and return-trip balance | tools-balance | M5.6 | P2 | idea | M |
| [ETH-395](ui-shell/ETH-395-run-screen-layout.md) | Show all four heroes at once and move the extra tabs out of the run screen | ui-shell | M5.6 | P2 | in-progress | M |
| [ETH-396](ui-shell/ETH-396-quieter-log.md) | Keep routine AI reasoning out of the default log | ui-shell | M5.6 | P2 | pending-review | S |
| [ETH-397](ui-shell/ETH-397-shorter-embark.md) | Shorten Embark and show the stats heroes really start with | ui-shell | M5.6 | P2 | idea | M |
| [ETH-398](ui-shell/ETH-398-run-summary-highlights-first.md) | Lead the run summary with unlocks, earnings and best moments | ui-shell | M5.6 | P2 | idea | S |
| [ETH-399](ui-shell/ETH-399-start-over-button.md) | Add a Start over button that deletes the save, with a confirm dialog | ui-shell | M5.6 | P2 | idea | S |
| [ETH-400](ui-shell/ETH-400-log-keeps-visible-lines.md) | Keep enough visible lines in the log | ui-shell | M5.6 | P2 | idea | S |
| [ETH-401](ui-shell/ETH-401-ghost-toggle-pressed-style.md) | Show which quiet toggle button is selected | ui-shell | M5.6 | P2 | idea | S |
| [ETH-388](adventurer-ai/ETH-388-delve-waits-for-far-rester.md) | Stop a Delve party waiting at the stairs for a member who rests far away | adventurer-ai | M5.6 | P3 | idea | S |
| [ETH-389](adventurer-ai/ETH-389-delve-loot-and-stairs-flip.md) | Stop Delve going back and forth between loot and the stairs | adventurer-ai | M5.6 | P3 | idea | S |
| [ETH-379](town-meta/ETH-379-guild-hall-names-far-muster.md) | Guild Hall Tier III names The Far Muster before the Underfold is open | town-meta | M5.6 | P3 | idea | S |
| [ETH-385](combat-items/ETH-385-encounter-gear-identify-roll.md) | Give gear from encounters the same Wits identify roll as floor pickups | combat-items | M5.6 | P3 | idea | S |
| [ETH-386](dungeon-gen/ETH-386-split-surge-and-section-visit.md) | Split encounterSurge.ts and sectionVisit.ts into smaller modules | dungeon-gen | M5.6 | P3 | idea | S |
| [ETH-390](ui-shell/ETH-390-foes-strip-over-codex.md) | Keep the foes strip behind the Codex window | ui-shell | M5.6 | P3 | idea | S |
| [ETH-391](ui-shell/ETH-391-monster-names-in-status-log.md) | Name monsters in the status lines of the log | ui-shell | M5.6 | P3 | idea | S |
| [ETH-393](ui-shell/ETH-393-party-card-low-hp-overlap.md) | Stop the Low HP mark crowding the name on party cards | ui-shell | M5.6 | P3 | idea | S |
| [ETH-394](ui-shell/ETH-394-narrow-top-bar-overlap.md) | Stop the top bar overlapping itself in a narrow window | ui-shell | M5.6 | P3 | idea | S |
| [ETH-227](ui-shell/ETH-227-next-unlock-tracker.md) | Next-unlock tracker on the HUD and run summary | ui-shell | M5.6 | P3 | idea | S |
| [ETH-377](dungeon-gen/ETH-377-route-fork-design.md) | Design route forks and the changes they need in the sim | dungeon-gen | M5.7 | P2 | idea | S |
| [ETH-297](dungeon-gen/ETH-297-route-forks.md) | Generate route forks with reliable return paths | dungeon-gen | M5.7 | P2 | idea | M |
| [ETH-298](town-meta/ETH-298-advanced-exploration.md) | Add Cartographer scouting and route preferences | town-meta | M5.7 | P2 | idea | M |
| [ETH-378](tools-balance/ETH-378-route-fork-balance.md) | M5.7 capstone - route forks and route preferences balance | tools-balance | M5.7 | P2 | idea | M |
| [ETH-310](dungeon-gen/ETH-310-grove-keepers-as-creatures.md) | Turn the Elder Grove keepers into neutral or friendly creatures | dungeon-gen | M6 | P2 | idea | M |
| [ETH-026](quests/ETH-026-slay-named-foe-contract.md) | Slay-named-foe contract | quests | M6 | P2 | idea | M |
| [ETH-027](quests/ETH-027-gather-delve-contracts.md) | Gather and Delve contracts | quests | M6 | P2 | idea | M |
| [ETH-028](quests/ETH-028-contract-slots-upgrade.md) | Contract slots as a Guild Hall upgrade | quests | M6 | P2 | idea | S |
| [ETH-029](quests/ETH-029-bounty-board.md) | Bounty board on the Prepare screen; bounty rewards are at risk | quests | M6 | P2 | idea | M |
| [ETH-031](quests/ETH-031-quest-rule-conditions-ai.md) | Quest rule conditions and objective weighting in the AI | quests | M6 | P2 | idea | M |
| [ETH-067](risk-omens/ETH-067-omens-conducts-core.md) | More starter Omens and conduct tracking | risk-omens | M6 | P2 | idea | M |
| [ETH-129](town-meta/ETH-129-guild-hall-constant-respawn.md) | Guild Hall upgrade: constant floor respawns on revisit | town-meta | M6 | P2 | idea | S |
| [ETH-167](tools-balance/ETH-167-quests-and-risk-balance-pass.md) | Quests, Omens and reward multiplier balance pass (M6 capstone) | tools-balance | M6 | P2 | idea | M |
| [ETH-351](combat-items/ETH-351-unique-legendary-effects.md) | Unique-effect legendaries and artifacts beyond stat bundles | combat-items | M6 | P2 | idea | M |
| [ETH-030](quests/ETH-030-bounty-encounters.md) | Bounty encounters inside the dungeon | quests | M6 | P3 | idea | M |
| [ETH-046](dungeon-gen/ETH-046-traps-searching.md) | Traps and searching | dungeon-gen | M6 | P3 | idea | M |
| [ETH-325](dungeon-gen/ETH-325-spore-bed-tile.md) | Spore beds - a slowing fungal floor tile for the Mycelial Warren | dungeon-gen | M6 | P3 | idea | S |
| [ETH-053](risk-omens/ETH-053-ravenous-omen-without-food.md) | Redefine the Ravenous Omen for food buffs (no hunger) | risk-omens | M6 | P3 | idea | S |
| [ETH-105](risk-omens/ETH-105-cursed-modifiers-mid-run.md) | Cursed modifiers found in the dungeon | risk-omens | M6 | P3 | idea | M |
| [ETH-141](quests/ETH-141-scale-contract-rewards-by-depth.md) | Scale contract rewards by completion depth and balance M2 payouts | quests | M6 | P3 | idea | S |
| [ETH-225](risk-omens/ETH-225-one-more-floor-greed-push.md) | "One more floor?" greed push after the contracts are done | risk-omens | M6 | P3 | idea | M |
| [ETH-226](ui-shell/ETH-226-non-blocking-decision-prompts.md) | Non-blocking decision prompts at notable moments | ui-shell | M6 | P3 | idea | M |
| [ETH-335](adventurer-ai/ETH-335-zone-wait-intent.md) | Distinguish Scout zone waits from ordinary stair gathering | adventurer-ai | M6.1 | P2 | idea | S |
| [ETH-336](adventurer-ai/ETH-336-zone-caster-response.md) | Align Under fire and Rush the caster with damaging zone casters | adventurer-ai | M6.1 | P2 | idea | S |
| [ETH-339](dungeon-gen/ETH-339-retire-placeholder-halls.md) | Retire six unreachable Underfold floor types from discovery | dungeon-gen | M6.1 | P2 | idea | S |
| [ETH-340](ui-shell/ETH-340-underfold-layout-preview.md) | Describe the Underfold’s varied floors in Prepare and the Codex | ui-shell | M6.1 | P2 | idea | S |
| [ETH-341](codex-tooltips/ETH-341-exclusive-loot-explanations.md) | Explain exclusive gear rolls in elite and boss loot descriptions | codex-tooltips | M6.1 | P2 | idea | S |
| [ETH-343](tools-balance/ETH-343-stuck-rule-identity.md) | Separate distinct stuck rules and resolve Rally in the harness | tools-balance | M6.1 | P2 | idea | S |
| [ETH-345](codex-tooltips/ETH-345-unseen-stoked-discovery.md) | Delay discovery of Stoked until the party sees the buff | codex-tooltips | M6.1 | P2 | idea | M |
| [ETH-347](tools-balance/ETH-347-standalone-floor-budget.md) | Give large standalone floor tests a realistic default step budget | tools-balance | M6.1 | P2 | idea | S |
| [ETH-346](ETH-346-reconcile-m55-review-records.md) | Reconcile M5.5 completion records across epics and the wave plan | none | M6.1 | P3 | idea | S |
| [ETH-372](combat-items/ETH-372-untrained-speed-bonus.md) | Decide whether an untrained wearer keeps an item's full Speed bonus | combat-items | M6.1 | P3 | idea | S |
| [ETH-373](adventurer-ai/ETH-373-flee-cycle-stale-floor.md) | Clear or tag the flee cycle's blocked tile when the floor changes | adventurer-ai | M6.1 | P3 | idea | S |
| [ETH-374](adventurer-ai/ETH-374-wait-for-ally-endless-swap.md) | Check whether two helpers can swap places forever while waiting for an ally | adventurer-ai | M6.1 | P3 | idea | S |
| [ETH-375](combat-items/ETH-375-split-equipment-module.md) | Split equipment.ts into smaller modules | combat-items | M6.1 | P3 | idea | S |
| [ETH-348](tools-balance/ETH-348-court-rite-frequency.md) | Measure Rite of absolution in ordinary Hollow Court encounters | tools-balance | M6.1 | P3 | idea | S |
| [ETH-123](combat-items/ETH-123-allied-creatures.md) | Allied non-party creatures: actors that fight with the party without being members | combat-items | M7 | P1 | ready | M |
| [ETH-068](lineage/ETH-068-roster-lineage-core.md) | Persistent roster, graveyard and Graveyard tab | lineage | M7 | P2 | idea | M |
| [ETH-271](lineage/ETH-271-historical-career-stats.md) | Preserve historical run breakdowns and adventurer career statistics | lineage | M7 | P3 | idea | M |
| [ETH-069](lineage/ETH-069-gravestones-heirlooms.md) | Gravestones and heirlooms in the dungeon | lineage | M7 | P2 | idea | M |
| [ETH-124](town-meta/ETH-124-tavern-veterans-retirement.md) | Retire veterans to Tavern jobs for permanent passive bonuses | town-meta | M7 | P2 | idea | M |
| [ETH-168](tools-balance/ETH-168-lineage-balance-pass.md) | Lineage balance pass (M7 capstone) | tools-balance | M7 | P2 | idea | M |
| [ETH-032](quests/ETH-032-rescue-contract.md) | Rescue contract | quests | M7 | P3 | idea | M |
| [ETH-089](lineage/ETH-089-rare-dungeon-recruits.md) | Rare adventurers met in the dungeon who join the party | lineage | M7 | P3 | idea | M |
| [ETH-099](lineage/ETH-099-unique-carrying-heirloom.md) | A monster that killed an adventurer returns carrying their heirloom | lineage | M7 | P3 | idea | M |
| [ETH-101](bestiary/ETH-101-nemesis-system.md) | Nemesis system | bestiary | M7 | P3 | idea | M |
| [ETH-103](lineage/ETH-103-bards-ballads.md) | Bard's ballads from run highlights | lineage | M7 | P3 | idea | M |
| [ETH-104](characters/ETH-104-personality-quirks.md) | Personality quirks | characters | M7 | P3 | idea | M |
| [ETH-108](town-meta/ETH-108-guild-trophy-room.md) | Guild trophy room | town-meta | M7 | P3 | idea | M |
| [ETH-125](lineage/ETH-125-ghost-allies.md) | Ghosts at graves, hostile or allied with the Ossuary | lineage | M7 | P3 | idea | M |
| [ETH-126](lineage/ETH-126-descendants.md) | Descendant recruits inherit a trait from a fallen adventurer | lineage | M7 | P3 | idea | S |
| [ETH-051](lineage/ETH-051-gravestone-interactions.md) | Gravestone interactions: minor loot, a patron boon and an epitaph | lineage | M8 | P2 | idea | M |
| [ETH-070](deities/ETH-070-deity-core.md) | Patron deities with a blessing, a taboo and Favor | deities | M8 | P2 | idea | M |
| [ETH-128](saves-platform/ETH-128-time-away-catch-up.md) | Time-away catch-up simulation and summary | saves-platform | M8 | P2 | idea | M |
| [ETH-169](tools-balance/ETH-169-gods-and-world-balance-pass.md) | Deities, merchants and themed dungeons balance pass (M8 capstone) | tools-balance | M8 | P2 | idea | M |
| [ETH-049](dungeon-gen/ETH-049-dungeon-merchants.md) | Dungeon merchants | dungeon-gen | M8 | P3 | idea | M |
| [ETH-098](dungeon-gen/ETH-098-hand-made-vaults.md) | Hand-made room vaults | dungeon-gen | M8 | P3 | idea | M |
| [ETH-107](dungeon-gen/ETH-107-dungeon-events.md) | Rare floor-wide dungeon events | dungeon-gen | M8 | P3 | idea | M |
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
| [ETH-309](saves-platform/ETH-309-town-progress-survives-run-save-failure.md) | Keep town progress when a run's save can't be loaded | saves-platform | later | P2 | idea | S |
| [ETH-316](dungeon-gen/ETH-316-the-stone-remembers.md) | The Stone Remembers | dungeon-gen | later | P3 | idea | S |
| [ETH-317](combat-items/ETH-317-gear-against-deep-water.md) | Gear that eases wading through deep water | combat-items | later | P3 | idea | M |
| [ETH-318](dungeon-gen/ETH-318-ringed-keep-and-wards.md) | Ringed keep with gates, and cell wards, for fortress floors | dungeon-gen | later | P3 | idea | M |
| [ETH-327](adventurer-ai/ETH-327-declined-pickup-tile-guard.md) | Remember a declined pickup tile so act.pick_up cannot loop back to it | adventurer-ai | later | P3 | idea | S |
