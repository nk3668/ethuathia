# Backlog Index

**Next ID: ETH-467**

**Current milestone: M6.1 (review follow-ups). M6 (quests and risk) closed 2026-12-28 (Nate) without its balance pass, ETH-167, now `later`.**

This file holds open work only. Finished and dropped items, and the wave history of closed milestones, are in [DONE.md](DONE.md). An ID that is not listed here is there.

**M6.1 plan** (Nate, 2026-12-28): 37 follow-ups, then a closing summary. Claude takes at most two items a wave and Codex one. Gemini builds two larger sets as swarms.

**Spec** marks an item whose spec needs Nate's approval before it is built. For the others Nate approved the acceptance criteria as written, and a new design question goes back to Nate.

| M6.1 wave | Claude | Codex | Peer review |
|---|---|---|---|
| 1 | ETH-443 Guard the front detours, ETH-345 unseen buffs | ETH-442 Husk nurse as a caster | High (AI rules), High (hidden state), High (AI rules) |
| 2 | ETH-445 Hold the front, ETH-375 split `equipment.ts` | ETH-444 freezing under caster fire (**Spec**) | High (AI rules), Medium (no behavior change), High (AI rules) |
| 3 | ETH-426 Tank relieves a fleeing ally (**Spec**), ETH-374 endless swap check | ETH-425 keep fleeing other foes | High for all three (AI rules) |
| 4 | ETH-335 Scout zone waits, ETH-388 Delve waits for a far rester (**Spec**) | ETH-436 fleeing flips between two threats | High for all three (AI rules) |
| 5 | ETH-457 detour reach, ETH-372 untrained Speed bonus (**Spec**) | ETH-336 zone casters and Under fire (**Spec**) | High (AI rules), High (balance, gear AI), High (AI rules) |
| 6 | ETH-389 Delve loot and stairs flip (**Spec**) | ETH-373 flee memory from the old floor | High (AI rules), High (AI memory, saves) |
| 7 | ETH-464 closing summary | none | Low |

| Gemini swarm | Items | Starts | High for peer review |
|---|---|---|---|
| A | ETH-440, ETH-441, ETH-343, ETH-347, ETH-447, ETH-448, ETH-339, ETH-390, ETH-394, ETH-449 | with wave 1 | ETH-441, ETH-447 (hidden state) |
| B | ETH-391 with ETH-438 in one PR, ETH-446, ETH-422, ETH-340, ETH-341, ETH-346, ETH-348, ETH-393, ETH-450 | after swarm A and wave 1 are on `m61` | ETH-391 and ETH-438, ETH-446, ETH-422 (hidden state) |

M6.1 rules, on top of the wave rules below:
- The milestone branch is `m61`. Waves use `m61-wave-N`; the swarms use `m61-swarm-a` and `m61-swarm-b`. Each goes to `m61` in one PR, and a swarm doesn't hold up the waves. `m61` goes to `main` once, after ETH-464 (Nate, 2026-12-28).
- [Who checks what](WORKFLOW.md#who-checks-what) sets who runs each check.
- Every swarm item has its own worktree, branch and PR into the swarm branch, except ETH-391 and ETH-438, which share one. If ten at once is too many, build ETH-440 and ETH-441 first.
- Nothing waits for a peer review on its way into a wave branch, a swarm branch or `m61` (Nate, 2026-12-28). High items are reviewed later, each by an agent that didn't write it.
- **Peer reviews owed** (add each High item here when it merges): ETH-442 ([#450](https://github.com/nk3668/ethuathia/pull/450), Codex, AI targeting, Gemini or Claude to review); ETH-345 ([#454](https://github.com/nk3668/ethuathia/pull/454), Claude, hidden state, Codex or Gemini to review); ETH-443 ([#461](https://github.com/nk3668/ethuathia/pull/461), Claude, AI rules, Codex or Gemini to review).
- Claude keeps to `tacticRoles.ts` and the rule order in `ai/engine.ts`, and Codex to `threat.ts` and `roles.ts`, one item of each chain per wave. ETH-444 comes before ETH-425, which would make its freeze worse.
- AI items report stuck events, deaths and depth before and after in both dungeons.

**Wave rules** (carried over from the M5.5 plan; see also [the wave workflow](WORKFLOW.md)):
- Each wave has its own branch, and its items branch from and merge into it. It then goes to the [milestone branch](WORKFLOW.md#branches) in one PR. (M6 waves went to `main`.)
- If a wave starts before the previous wave merges, cut its branch from the previous wave branch, and merge the wave PRs in order.
- No item in a wave depends on another item in the same wave, and a lane never takes a second item mid-wave: no mini-waves inside a wave (Nate, 2026-12-15).
- Two items per wave is the plan, not a cap. If an item splits at spec time, its parts stay in the same wave side by side (Nate, 2026-12-15). A part that needs another part goes to the next wave instead.
- Watch the shared hot spots when lanes or waves overlap: `STATE_VERSION` bumps (rebase and keep both migrations), the bestiary count bounds in `bestiary.test.ts`, the Underfold `DungeonDef` strata list and INDEX.md rows.
- No sim run goes over 20 seeds until the milestone's balancing item.
- All items merge into the wave branch once their checks are clean. Wave PRs merge into the milestone branch the same way, and peer reviews of High items come later (Nate, 2026-12-28).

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
| M6.1 | Follow-ups from the M5.5 and M5.6 reviews and the [M5.7 merge review](M5.7-REVIEW.md), in seven waves and two Gemini swarms | None: closing summary ETH-464 |
| M6.2 | M6 content expansion: more unique legendaries, bounty objective types and tempting cursed items (ETH-461 to ETH-463) | None |
| M7 | Lineage | ETH-168 |
| M8 | Gods and world | ETH-169 |

## Epics

| Epic | Title | Status | Milestones |
|---|---|---|---|
| [project-setup](project-setup/_epic.md) | Project setup and tooling | active | M0 |
| [sim-core](sim-core/_epic.md) | Simulation core | active | M0, M1, M2, M6.1, later |
| [dungeon-gen](dungeon-gen/_epic.md) | Dungeon generation | active | M0, M1.5, M2, M5, M5.5, M5.6, M5.7, M6, M6.1, M8, later |
| [adventurer-ai](adventurer-ai/_epic.md) | Decision engine and baseline AI | active | M0, M1, M1.6, M3, M5.5.1, M5.6, M5.7, M6, M6.1, later |
| [behavior-rules](behavior-rules/_epic.md) | Tactics (formerly behavior rules) | active | M2, M3, M5.4.1, later |
| [combat-items](combat-items/_epic.md) | Combat, items and statuses | active | M1, M1.6, M4, M5, M5.1, M5.4, M5.4.1, M5.5, M5.6, M6.1, M6.2, M7, later |
| [content](content/_epic.md) | Content definitions | active | M0, M7 |
| [town-meta](town-meta/_epic.md) | Town, currencies and upgrades | active | M2, M2.1, M3, M4, M5.1, M5.4, M5.4.1, M5.5, M5.6, M5.7, M6, M6.1, M7, M8, later |
| [saves-platform](saves-platform/_epic.md) | Saves, desktop packaging and time-away | active | M2, M6.1, M8, later |
| [risk-omens](risk-omens/_epic.md) | Omens and conducts | active | M2, M2.2, M5.6, M6, M8, later |
| [lineage](lineage/_epic.md) | Lineage | active | M2, M7, M8 |
| [deities](deities/_epic.md) | Deities and altars | active | M8 |
| [ui-shell](ui-shell/_epic.md) | UI shell and kit | active | M0, M1, M2, M4, M5.4.1, M5.5, M5.6, M5.7, M6, M6.1, later |
| [map-renderer](map-renderer/_epic.md) | Map renderer | active | M0, M1, later |
| [codex-tooltips](codex-tooltips/_epic.md) | Codex and tooltips | active | M1.6, M2, M5, M5.5.1, M5.6, M6.1, later |
| [tools-balance](tools-balance/_epic.md) | Test and balance tooling | active | M0, M1, M1.5, M1.6, M2, M3, M4, M5, M5.5, M5.6, M5.7, M6, M6.1, M7, M8, later |
| [quests](quests/_epic.md) | Quests: contracts and bounties | active | M1, M1.5, M2, M5.6, M6, M6.2, M7 |
| [characters](characters/_epic.md) | Characters: attributes, classes and races | active | M1, M2, M4, M5.4.1, M5.5.1, M5.6, M7, later |
| [bestiary](bestiary/_epic.md) | Bestiary: monsters, uniques and elites | active | M1, M1.5, M2, M5, M5.4, M5.4.1, M5.5, M7, later |

## Open items

| ID | Title | Epic | Milestone | Priority | Status | Size |
|---|---|---|---|---|---|---|
| [ETH-345](codex-tooltips/ETH-345-unseen-stoked-discovery.md) | Delay discovery of Stoked until the party sees the buff | codex-tooltips | M6.1 | P1 | done | M |
| [ETH-440](saves-platform/ETH-440-save-recovery-escape-and-retry-races.md) | Block Escape during in-flight save recovery and guard unwritten retries | saves-platform | M6.1 | P1 | ready | S |
| [ETH-441](combat-items/ETH-441-unseen-pull-secrecy-leak.md) | Gate pulled event and combat log on party visibility | combat-items | M6.1 | P1 | ready | S |
| [ETH-442](adventurer-ai/ETH-442-husk-nurse-caster-classification.md) | Classify Husk nurse and hatch casters as casters in enemyKind | adventurer-ai | M6.1 | P1 | done | S |
| [ETH-443](adventurer-ai/ETH-443-guard-front-detour-sight-and-zone-bounce.md) | Fix Guard the front detour pathing, live-LOS leak, and damaging-zone bounce | adventurer-ai | M6.1 | P1 | done | S |
| [ETH-335](adventurer-ai/ETH-335-zone-wait-intent.md) | Distinguish Scout zone waits from ordinary stair gathering | adventurer-ai | M6.1 | P2 | ready | S |
| [ETH-336](adventurer-ai/ETH-336-zone-caster-response.md) | Align Under fire and Rush the caster with damaging zone casters | adventurer-ai | M6.1 | P2 | idea | S |
| [ETH-374](adventurer-ai/ETH-374-wait-for-ally-endless-swap.md) | Check whether two helpers can swap places forever while waiting for an ally | adventurer-ai | M6.1 | P2 | ready | S |
| [ETH-425](adventurer-ai/ETH-425-futile-flight-keeps-other-threats.md) | Keep fleeing other foes after giving up on a faster pursuer | adventurer-ai | M6.1 | P2 | ready | S |
| [ETH-426](adventurer-ai/ETH-426-tank-swap-before-rush.md) | Let a Tank relieve a fleeing ally when a caster is in range | adventurer-ai | M6.1 | P2 | idea | S |
| [ETH-444](adventurer-ai/ETH-444-kept-flight-caster-hold-freeze.md) | Stop kept flights freezing under caster fire and fix tautological ETH-420 test | adventurer-ai | M6.1 | P2 | idea | M |
| [ETH-445](adventurer-ai/ETH-445-hold-front-zone-bounce-vent-swap-and-fear.md) | Fix Hold the front corridor bounce with helpful zones, fire-vent swaps, and Feared allies | adventurer-ai | M6.1 | P2 | ready | S |
| [ETH-339](dungeon-gen/ETH-339-retire-placeholder-halls.md) | Retire six unreachable Underfold floor types from discovery | dungeon-gen | M6.1 | P2 | ready | S |
| [ETH-340](ui-shell/ETH-340-underfold-layout-preview.md) | Describe the Underfold’s varied floors in Prepare and the Codex | ui-shell | M6.1 | P2 | ready | S |
| [ETH-341](codex-tooltips/ETH-341-exclusive-loot-explanations.md) | Explain exclusive gear rolls in elite and boss loot descriptions | codex-tooltips | M6.1 | P2 | ready | S |
| [ETH-343](tools-balance/ETH-343-stuck-rule-identity.md) | Separate distinct stuck rules and resolve Rally in the harness | tools-balance | M6.1 | P2 | ready | S |
| [ETH-347](tools-balance/ETH-347-standalone-floor-budget.md) | Give large standalone floor tests a realistic default step budget | tools-balance | M6.1 | P2 | ready | S |
| [ETH-391](ui-shell/ETH-391-monster-names-in-status-log.md) | Name monsters in the status lines of the log | ui-shell | M6.1 | P2 | ready | S |
| [ETH-446](sim-core/ETH-446-forced-pull-push-memory-sync.md) | Refresh FloorMemory after off-turn forced pull or push of a party member | sim-core | M6.1 | P2 | ready | S |
| [ETH-447](town-meta/ETH-447-lost-chart-carrier-forked-strata.md) | Name entered alternate Underfold strata in lostChartCarrier | town-meta | M6.1 | P2 | ready | S |
| [ETH-448](town-meta/ETH-448-check-run-config-fork-validation.md) | Validate fork config fields in checkRunConfig and gate undiscovered route choices | town-meta | M6.1 | P2 | ready | S |
| [ETH-449](ETH-449-align-m57-workflow-and-epic-records.md) | Align agent peer-review rules and reconcile post-M5.6 epic records | none | M6.1 | P2 | ready | S |
| [ETH-450](ETH-450-m57-doc-parity-updates.md) | Bring ARCHITECTURE, VISUAL-DESIGN, GAME-DESIGN and route-fork docs up to shipped M5.7 state | none | M6.1 | P2 | ready | S |
| [ETH-422](codex-tooltips/ETH-422-unseen-casts-fill-the-codex.md) | Stop abilities used out of sight filling in their Codex entries | codex-tooltips | M6.1 | P2 | ready | S |
| [ETH-346](ETH-346-reconcile-m55-review-records.md) | Reconcile M5.5 completion records across epics and the wave plan | none | M6.1 | P3 | ready | S |
| [ETH-372](combat-items/ETH-372-untrained-speed-bonus.md) | Decide whether an untrained wearer keeps an item's full Speed bonus | combat-items | M6.1 | P3 | idea | S |
| [ETH-373](adventurer-ai/ETH-373-flee-cycle-stale-floor.md) | Clear or tag the flee cycle's blocked tile when the floor changes | adventurer-ai | M6.1 | P3 | ready | S |
| [ETH-375](combat-items/ETH-375-split-equipment-module.md) | Split equipment.ts into smaller modules | combat-items | M6.1 | P3 | ready | S |
| [ETH-348](tools-balance/ETH-348-court-rite-frequency.md) | Measure Rite of absolution in ordinary Hollow Court encounters | tools-balance | M6.1 | P3 | ready | S |
| [ETH-388](adventurer-ai/ETH-388-delve-waits-for-far-rester.md) | Stop a Delve party waiting at the stairs for a member who rests far away | adventurer-ai | M6.1 | P3 | idea | S |
| [ETH-389](adventurer-ai/ETH-389-delve-loot-and-stairs-flip.md) | Stop Delve going back and forth between loot and the stairs | adventurer-ai | M6.1 | P3 | idea | S |
| [ETH-390](ui-shell/ETH-390-foes-strip-over-codex.md) | Keep the foes strip behind the Codex window | ui-shell | M6.1 | P3 | ready | S |
| [ETH-393](ui-shell/ETH-393-party-card-low-hp-overlap.md) | Stop the Low HP mark crowding the name on party cards | ui-shell | M6.1 | P3 | ready | S |
| [ETH-394](ui-shell/ETH-394-narrow-top-bar-overlap.md) | Stop the top bar overlapping itself, narrow or at 1400 wide | ui-shell | M6.1 | P3 | ready | S |
| [ETH-436](adventurer-ai/ETH-436-two-threat-flee-flip.md) | Stop a fleeing adventurer switching between two threats | adventurer-ai | M6.1 | P3 | ready | S |
| [ETH-438](sim-core/ETH-438-vent-burning-unseen-names.md) | Check that a vent does not name a monster the party cannot see | sim-core | M6.1 | P3 | ready | S |
| [ETH-457](adventurer-ai/ETH-457-guard-front-detour-skirmisher-reach.md) | Align Guard the front mid-detour unseen-ally continuation with GUARD_HOLD_REACH | adventurer-ai | M6.1 | P3 | ready | S |
| [ETH-464](ETH-464-m61-closing-summary.md) | M6.1 closing summary - what was fixed and what changed in play | none | M6.1 | P3 | idea | S |
| [ETH-461](combat-items/ETH-461-more-unique-legendaries.md) | More unique-effect legendaries for the Old Delve and Underfold | combat-items | M6.2 | P2 | idea | M |
| [ETH-462](quests/ETH-462-more-bounty-objective-types.md) | Expand bounty board and found bounty objective types | quests | M6.2 | P2 | idea | M |
| [ETH-463](combat-items/ETH-463-tempting-cursed-items.md) | Tempting cursed items and artifacts with trade-off effects | combat-items | M6.2 | P3 | idea | M |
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
| [ETH-460](lineage/ETH-460-curse-marked-graveyard-epitaphs.md) | Record accepted mid-run curses in Graveyard epitaphs | lineage | M7 | P3 | idea | S |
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
| [ETH-466](adventurer-ai/ETH-466-guard-front-explore-threat-flip.md) | Stop a Tank going back and forth between Guard the front and exploring | adventurer-ai | later | P2 | idea | S |
| [ETH-451](saves-platform/ETH-451-save-decode-import-and-keep-original-polish.md) | Polish save decode ID reservation, import timestamp, file-read errors and keepOriginal | saves-platform | later | P3 | idea | S |
| [ETH-452](ui-shell/ETH-452-recovery-and-start-over-dialog-polish.md) | Fix focus restoration, StartOverDialog retry title and unreachable SaveOptions copy | ui-shell | later | P3 | idea | S |
| [ETH-453](combat-items/ETH-453-hatch-geometry-discovery-and-guards.md) | Tighten hatch doorway geometry, visible-brood discovery and section 11.6 guards | combat-items | later | P3 | idea | S |
| [ETH-454](map-renderer/ETH-454-ordered-stair-checkmark-fit-mode-scaling.md) | Scale Overlay.Ordered staircase checkmark halo to cell size in Fit mode | map-renderer | later | P3 | idea | S |
| [ETH-465](map-renderer/ETH-465-unseen-resist-and-shield-callouts.md) | Hide resist and shield callouts for events out of the party's sight | map-renderer | later | P3 | idea | S |
| [ETH-455](codex-tooltips/ETH-455-stratum-codex-other-way-live-discovery.md) | Include live-run discoveries in Stratum Codex Other way field | codex-tooltips | later | P3 | idea | S |
| [ETH-456](tools-balance/ETH-456-fork-scouting-harness-parity.md) | Fix headless harness parity for --fork-scouting and --upgrades field_gazetteer | tools-balance | later | P3 | idea | S |
| [ETH-458](sim-core/ETH-458-split-zones-and-profile-store.md) | Proactively split zones.ts and profileStore.ts before hitting the 600-line cap | sim-core | later | P3 | idea | M |
| [ETH-225](risk-omens/ETH-225-one-more-floor-greed-push.md) | "One more floor?" greed push after the contracts are done | risk-omens | later | P3 | on hold | M |
