# Finished backlog items

Every `done` and `dropped` item, and the wave history of closed milestones, moved out of [INDEX.md](INDEX.md) so that looking for new work doesn't load them. Open this file to look up past work. To check one dependency, read the `status` field in its item file instead.

Only the rows live here: the item files stay in their epic folders and never move. Rows move here when their wave closes (see [README.md](README.md#workflow)). Add them at the end of the table.

## Items

| ID | Title | Epic | Milestone | Priority | Status | Size |
|---|---|---|---|---|---|---|
| [ETH-001](project-setup/ETH-001-scaffold-project.md) | "Scaffold Vite, React, strict TS, Vitest and ESLint layer rules" | project-setup | M0 | P0 | done | M |
| [ETH-002](sim-core/ETH-002-core-utilities.md) | "Core utilities: seeded RNG streams, Grid and Registry" | sim-core | M0 | P0 | done | M |
| [ETH-003](sim-core/ETH-003-run-state-entities.md) | "Run state and entity model with serialize round-trip" | sim-core | M0 | P0 | done | M |
| [ETH-004](sim-core/ETH-004-scheduler-step-loop.md) | "Energy scheduler and step loop with commands and events" | sim-core | M0 | P0 | done | M |
| [ETH-005](sim-core/ETH-005-action-pipeline.md) | "Action pipeline: move, wait and open door" | sim-core | M0 | P0 | done | S |
| [ETH-006](dungeon-gen/ETH-006-dungeon-gen-pipeline.md) | "Dungeon gen pipeline: rooms-and-corridors floor" | dungeon-gen | M0 | P0 | done | M |
| [ETH-007](sim-core/ETH-007-fov-map-memory.md) | "FOV and map memory" | sim-core | M0 | P0 | done | S |
| [ETH-008](sim-core/ETH-008-goal-maps-pathing.md) | "Goal maps (Dijkstra) and pathing" | sim-core | M0 | P0 | done | S |
| [ETH-009](adventurer-ai/ETH-009-decision-engine-baseline-explore.md) | "Decision engine with baseline exploration, trace and stuck detection" | adventurer-ai | M0 | P0 | done | M |
| [ETH-010](sim-core/ETH-010-sim-host.md) | "SimHost: inline and Web Worker hosts, snapshot protocol and speed" | sim-core | M0 | P0 | done | M |
| [ETH-013](map-renderer/ETH-013-canvas-map-renderer.md) | "Canvas map renderer: glyph atlas, fog and camera follow" | map-renderer | M0 | P0 | done | M |
| [ETH-011](ui-shell/ETH-011-tokens-fonts-kit.md) | "Design tokens, bundled fonts and first kit primitives" | ui-shell | M0 | P1 | done | M |
| [ETH-012](ui-shell/ETH-012-app-shell-layout.md) | "App shell layout: top bar, party column, map area, tabs and log" | ui-shell | M0 | P1 | done | M |
| [ETH-014](ui-shell/ETH-014-pause-speed-controls.md) | "Pause, speed controls and keyboard shortcuts" | ui-shell | M0 | P1 | done | S |
| [ETH-015](content/ETH-015-content-registry-first-defs.md) | "Content registry with validation and first definitions" | content | M0 | P1 | done | S |
| [ETH-016](tools-balance/ETH-016-determinism-headless-run.md) | "Determinism test and headless run script" | tools-balance | M0 | P1 | done | S |
| [ETH-055](sim-core/ETH-055-extension-seams.md) | Extension seams so feature work lands in per-domain files | sim-core | M1 | P0 | done | M |
| [ETH-056](tools-balance/ETH-056-invariants-soak-compare.md) | Safety net: state invariants, soak test, app-boot smoke test and sim compare | tools-balance | M1 | P0 | done | M |
| [ETH-057](combat-items/ETH-057-bundles-stats-statuses.md) | Bundles (modifiers, effects, triggers), stats with sources and timed statuses | combat-items | M1 | P0 | done | M |
| [ETH-058](sim-core/ETH-058-multi-floor-descent.md) | Multiple floors: stairs, lazily generated floors and a baseline descend rule | sim-core | M1 | P0 | done | M |
| [ETH-060](combat-items/ETH-060-monsters-melee-combat.md) | Monsters, melee combat and death | combat-items | M1 | P0 | done | M |
| [ETH-061](combat-items/ETH-061-items-inventory-core.md) | Items on the floor, inventory, pickup and drop, and in-run gold | combat-items | M1 | P0 | done | M |
| [ETH-062](sim-core/ETH-062-run-end-summary.md) | Run end (victory, retreat, wipe), run trackers, run summary and auto-restart | sim-core | M1 | P0 | done | M |
| [ETH-024](quests/ETH-024-contracts-recover-relic.md) | Contract model and the Recover-relic contract; victory needs every contract plus the exit | quests | M1 | P1 | done | M |
| [ETH-025](quests/ETH-025-return-trip.md) | Return trip: walk back up through explored floors, with light respawns | quests | M1 | P1 | done | M |
| [ETH-033](characters/ETH-033-attributes-derived-stats.md) | Four attributes and the stats derived from them | characters | M1 | P1 | done | M |
| [ETH-034](characters/ETH-034-xp-leveling-class-growth.md) | XP, leveling and per-class attribute growth | characters | M1 | P1 | done | M |
| [ETH-040](bestiary/ETH-040-monster-roles.md) | Monster roles and role behaviors | bestiary | M1 | P1 | done | M |
| [ETH-043](combat-items/ETH-043-equipment-slots-base-items.md) | Equipment slots and base item types | combat-items | M1 | P1 | done | M |
| [ETH-082](combat-items/ETH-082-weapon-attribute-scaling.md) | Each weapon type scales damage off its own attribute | combat-items | M1 | P1 | done | M |
| [ETH-110](characters/ETH-110-leveling-followup.md) | Rolled growth, shared kill XP and uncapped levels | characters | M1 | P1 | done | M |
| [ETH-111](combat-items/ETH-111-ring-neck-slots.md) | Ring and neck equipment slots | combat-items | M1 | P1 | done | S |
| [ETH-113](sim-core/ETH-113-stairs-blocker-softlock.md) | A creature that never moves on the stairs soft-locks the run | sim-core | M1 | P1 | done | S |
| [ETH-118](combat-items/ETH-118-item-properties.md) | Item properties: per-instance layers that feed gearBundles, value, names and stacking | combat-items | M1 | P1 | done | M |
| [ETH-017](adventurer-ai/ETH-017-party-yield-in-corridors.md) | "Party members yield or swap places in narrow passages" | adventurer-ai | M1 | P2 | done | S |
| [ETH-019](map-renderer/ETH-019-map-overlays-goal-possession-flash.md) | "Map overlays: goal line, possession frame and hit flash" | map-renderer | M1 | P2 | done | S |
| [ETH-020](ui-shell/ETH-020-cycle-adventurers-key.md) | "Key to cycle the selected adventurer" | ui-shell | M1 | P2 | done | S |
| [ETH-021](ui-shell/ETH-021-show-sim-errors.md) | "Tell the player when the sim stops on an error" | ui-shell | M1 | P2 | done | S |
| [ETH-044](combat-items/ETH-044-enchant-curse-identify.md) | Enchantment, blessed and cursed items, and identification | combat-items | M1 | P2 | done | M |
| [ETH-066](ui-shell/ETH-066-possession.md) | Possess an adventurer and play them directly | ui-shell | M1 | P2 | done | M |
| [ETH-073](ui-shell/ETH-073-collapse-repeated-trace-lines.md) | Collapse repeated identical AI trace lines in the log | ui-shell | M1 | P2 | done | S |
| [ETH-075](combat-items/ETH-075-killer-named-death-line.md) | Name the killer in the death log line and the wipe summary | combat-items | M1 | P2 | done | S |
| [ETH-081](characters/ETH-081-attribute-secondary-jobs.md) | Give each attribute a second job | characters | M1 | P2 | done | M |
| [ETH-090](ui-shell/ETH-090-qe-cycle-keys.md) | Q and E cycle adventurers; diagonals while possessed | ui-shell | M1 | P2 | done | S |
| [ETH-022](tools-balance/ETH-022-validate-content-cli.md) | "Run content validation as a tsx command" | tools-balance | M1 | P3 | done | S |
| [ETH-039](characters/ETH-039-survey-roguelike-ideas.md) | Survey ideas from DCSS and NetHack with clean-room notes | characters | M1 | P3 | done | S |
| [ETH-076](tools-balance/ETH-076-sim-compare-stale-base-warning.md) | Sim compare warns when its base has moved since the branch was cut | tools-balance | M1 | P3 | done | S |
| [ETH-078](ui-shell/ETH-078-remove-unused-tab-empty-texts.md) | Remove the unused empty texts from SidePanel TAB_INFO | ui-shell | M1 | P3 | done | S |
| [ETH-079](sim-core/ETH-079-run-started-floor-type.md) | runStarted carries the first floor's type | sim-core | M1 | P3 | done | S |
| [ETH-080](tools-balance/ETH-080-monster-balance-pass.md) | Systemic monster, loot and progression balance pass (M1.5 capstone) | tools-balance | M1.5 | P1 | done | M |
| [ETH-133](dungeon-gen/ETH-133-extensible-danger-and-hidden-depth.md) | Extensible Danger scale, innate monster Bundles, and variable hidden dungeon depth | dungeon-gen | M1.5 | P1 | done | M |
| [ETH-134](bestiary/ETH-134-expand-old-delve-bestiary-and-templates.md) | Expand The Old Delve bestiary and templates across Danger bands | bestiary | M1.5 | P1 | done | M |
| [ETH-135](dungeon-gen/ETH-135-density-encounters-groups-and-patrols.md) | Threat-budget room encounters, cohesive group engagement, and corridor patrols | dungeon-gen | M1.5 | P1 | done | M |
| [ETH-136](quests/ETH-136-return-trip-deep-surge.md) | Return-trip deep surge: lower-floor threats and hunter patrols on ascent | quests | M1.5 | P1 | done | S |
| [ETH-145](tools-balance/ETH-145-party-size-ordering.md) | Fix the party-size inversion so solo is the hardest way to play | tools-balance | M1.5 | P1 | done | M |
| [ETH-142](combat-items/ETH-142-identify-secrecy-and-curse-safety.md) | Identification secrecy and curse safety for the idle player | combat-items | M1.6 | P1 | done | M |
| [ETH-143](tools-balance/ETH-143-content-spawn-reachability-check.md) | Content check that every discoverable def can actually appear in a run | tools-balance | M1.6 | P2 | done | S |
| [ETH-147](combat-items/ETH-147-consumable-hidden-property-leak.md) | Known-type potions and scrolls stop giving away a hidden blessing or curse | combat-items | M1.6 | P2 | done | S |
| [ETH-148](adventurer-ai/ETH-148-flee-hysteresis.md) | Smarter fleeing: hysteresis, only from real threats, and no walking back into danger | adventurer-ai | M1.6 | P2 | done | M |
| [ETH-152](tools-balance/ETH-152-parallel-sim-harness.md) | Run harness seeds in parallel across CPU cores | tools-balance | M1.6 | P2 | done | S |
| [ETH-144](codex-tooltips/ETH-144-per-monster-kill-tiers.md) | Per-monster Codex kill-tier thresholds for rare monsters | codex-tooltips | M1.6 | P3 | done | S |
| [ETH-149](tools-balance/ETH-149-tooling-hygiene.md) | Tooling hygiene: formatter policy, line endings and worktree-safe tests | tools-balance | M1.6 | P3 | done | S |
| [ETH-059](saves-platform/ETH-059-profile-saves.md) | Profile, banked currencies and versioned local saves | saves-platform | M2 | P0 | done | M |
| [ETH-023](town-meta/ETH-023-at-risk-run-currency.md) | Track run earnings as at-risk currency and lose 25% on a wipe | town-meta | M2 | P1 | done | M |
| [ETH-036](characters/ETH-036-milestone-unlocks-guild-hall.md) | Milestone-gated class and race unlocks bought at the Guild Hall | characters | M2 | P1 | done | M |
| [ETH-063](town-meta/ETH-063-upgrade-engine-town.md) | Upgrade engine and the Town screen with a Guild Hall | town-meta | M2 | P1 | done | M |
| [ETH-064](ui-shell/ETH-064-prepare-screen.md) | Prepare screen and building a run config from the profile | ui-shell | M2 | P1 | done | M |
| [ETH-065](codex-tooltips/ETH-065-codex-framework.md) | Codex tab, discovery tracking and Explain tooltips from content | codex-tooltips | M2 | P1 | done | M |
| [ETH-086](town-meta/ETH-086-foundations-and-tactics-trees.md) | Split upgrade trees into permanent Foundations and free Tactics | town-meta | M2 | P1 | done | M |
| [ETH-087](characters/ETH-087-class-mastery-levels.md) | Class Mastery XP: every run banks XP toward a guild-wide level per class | characters | M2 | P1 | done | M |
| [ETH-095](saves-platform/ETH-095-tauri-packaging-saves.md) | Tauri desktop packaging and save backend | saves-platform | M2 | P1 | done | M |
| [ETH-114](quests/ETH-114-objective-engine.md) | Objective engine: reusable objectives with progress, generalized from contracts | quests | M2 | P1 | done | M |
| [ETH-115](risk-omens/ETH-115-run-wide-modifiers.md) | Run-wide modifiers: a run-level BundleSource with sources, scopes, flags and tooltips | risk-omens | M2 | P1 | done | M |
| [ETH-117](bestiary/ETH-117-monster-templates.md) | Monster templates: prefixes, traits and named overrides layered on a base MonsterDef | bestiary | M2 | P1 | done | M |
| [ETH-119](lineage/ETH-119-adventurer-records.md) | Persistent adventurer records: a profile slice with identity, history, traits, peak level and death | lineage | M2 | P1 | done | M |
| [ETH-120](sim-core/ETH-120-run-chronicle.md) | Run chronicle: a durable list of a run's notable events, kept apart from the event buffer | sim-core | M2 | P1 | done | M |
| [ETH-121](behavior-rules/ETH-121-shared-conditions-requirements.md) | Shared conditions: run-scope conditions and a Requirement type usable outside rules | behavior-rules | M2 | P1 | done | M |
| [ETH-160](characters/ETH-160-starter-classes-and-races.md) | Starter set of unlockable classes and races | characters | M2 | P1 | done | M |
| [ETH-161](tools-balance/ETH-161-meta-loop-economy-balance.md) | Meta-loop economy balance pass (M2 capstone) | tools-balance | M2 | P1 | done | M |
| [ETH-172](town-meta/ETH-172-upgrade-ranks-and-tiers.md) | Upgrade engine supports ranked nodes and quest-locked tiers | town-meta | M2 | P1 | done | M |
| [ETH-047](ui-shell/ETH-047-highlights-auto-pause.md) | Highlights feed and optional auto-pause | ui-shell | M2 | P2 | done | M |
| [ETH-083](town-meta/ETH-083-gold-to-trophies.md) | Leftover gold converts to Trophies when the party exits | town-meta | M2 | P2 | done | S |
| [ETH-084](ui-shell/ETH-084-rematch-same-seed.md) | Rematch button on the run summary replays the same seed | ui-shell | M2 | P2 | done | S |
| [ETH-085](town-meta/ETH-085-depth-weighted-renown.md) | Depth-weighted Renown rewards | town-meta | M2 | P2 | done | S |
| [ETH-091](codex-tooltips/ETH-091-codex-hints-kill-tiers.md) | Codex hints for undiscovered entries and kill-count tiers | codex-tooltips | M2 | P2 | done | M |
| [ETH-092](codex-tooltips/ETH-092-codex-two-pane-modal.md) | Codex as a wide two-pane modal | codex-tooltips | M2 | P2 | done | M |
| [ETH-093](town-meta/ETH-093-building-unlock-quests.md) | Unlock town buildings by finishing a quest for each | town-meta | M2 | P2 | done | M |
| [ETH-131](tools-balance/ETH-131-contract-and-property-guards.md) | Cross-domain contract and property-based test guards (honesty, secrecy, potency, discoverability) | tools-balance | M2 | P2 | done | S |
| [ETH-157](dungeon-gen/ETH-157-split-encounters-module.md) | Split src/sim/combat/encounters.ts into focused modules | dungeon-gen | M2 | P2 | done | M |
| [ETH-158](tools-balance/ETH-158-split-headless-tool.md) | Split tools/headless.ts into focused modules | tools-balance | M2 | P2 | done | M |
| [ETH-170](town-meta/ETH-170-building-tier-quests.md) | Building-tier quests open each building's next tier | town-meta | M2 | P2 | done | M |
| [ETH-171](town-meta/ETH-171-sell-carried-items.md) | Items carried out of the dungeon sell for Trophies | town-meta | M2 | P2 | done | S |
| [ETH-175](ui-shell/ETH-175-disabled-button-tooltips.md) | Kit button that explains why it is disabled, with a tooltip | ui-shell | M2 | P2 | done | S |
| [ETH-176](characters/ETH-176-class-starting-kits.md) | Classes start each run with a kit of gear | characters | M2 | P1 | done | S |
| [ETH-177](characters/ETH-177-reprice-finesse.md) | Reprice Finesse so classes can share one point budget | characters | M2 | P1 | done | M |
| [ETH-178](tools-balance/ETH-178-sim-mixed-party.md) | Sim harness option for a random mixed party, as players get it | tools-balance | M2 | P2 | done | S |
| [ETH-180](town-meta/ETH-180-ranked-tooltip-stacking.md) | Stat tooltips name a ranked upgrade once, with its rank count | town-meta | M2 | P3 | done | S |
| [ETH-181](ui-shell/ETH-181-whole-number-stats.md) | Show derived stats the way combat uses them, as whole numbers | ui-shell | M2 | P3 | done | S |
| [ETH-183](ui-shell/ETH-183-trophies-tooltip-single-source.md) | One source for the Trophies tooltip text | ui-shell | M2 | P3 | done | S |
| [ETH-184](characters/ETH-184-kill-identify-reveal-conditions.md) | Run-scope kill and identify counts, so the Reaver and Lorekeeper get their intended reveals | characters | M2 | P2 | done | S |
| [ETH-048](town-meta/ETH-048-run-history.md) | Run history list | town-meta | M2 | P3 | done | S |
| [ETH-074](town-meta/ETH-074-locked-buildings.md) | Town buildings unlocked by milestones | town-meta | M2 | P3 | done | S |
| [ETH-077](ui-shell/ETH-077-prepare-attribute-previews.md) | Show attribute previews in the Prepare screen's class and race selects | ui-shell | M2 | P3 | done | S |
| [ETH-132](town-meta/ETH-132-rescale-guild-hall-renown-costs.md) | Rebuild the Guild Hall tree deeper, with ranked nodes and tiered costs | town-meta | M2.1 | P1 | done | M |
| [ETH-159](town-meta/ETH-159-smithy-tree.md) | Smithy upgrade tree spent in Trophies | town-meta | M2.1 | P1 | done | M |
| [ETH-187](town-meta/ETH-187-guild-hall-mechanic-nodes.md) | Guild Hall nodes that need new mechanics - Field Rations, Extraction Drills, Waymark Lanterns, Mystery Crate | town-meta | M2.1 | P1 | done | M |
| [ETH-188](town-meta/ETH-188-smithy-mechanic-nodes.md) | Smithy nodes that need new mechanics - Maker's Marks, class-tier kits, Forge Stamps, Apprentice Trinket, Field Salvage Kit | town-meta | M2.1 | P1 | done | M |
| [ETH-185](risk-omens/ETH-185-minimal-omen-system.md) | Minimal Omen system with ranks, one reward multiplier and a Prepare toggle, unlocked by town nodes | risk-omens | M2.2 | P1 | done | M |
| [ETH-186](risk-omens/ETH-186-first-town-omens.md) | The first four Omens and their town-tree unlock nodes | risk-omens | M2.2 | P1 | done | M |
| [ETH-191](risk-omens/ETH-191-omens-that-bite.md) | Make Stalker's Ledger, Cursed Hoards and Armed Warbands cost win rate | risk-omens | M2.2 | P1 | done | S |
| [ETH-192](behavior-rules/ETH-192-ability-tags.md) | Ability tags - abilities, consumables and wands declare what they do, and the AI picks the best of a tag | behavior-rules | M3 | P1 | done | M |
| [ETH-162](behavior-rules/ETH-162-rules-editor.md) | Tactics engine - tactic options as content that build each adventurer's rules | behavior-rules | M3 | P1 | done | M |
| [ETH-193](behavior-rules/ETH-193-roles-ranges-focuses.md) | Roles, ranges and focuses - Tank, Healer, Damage and Scout; engagement distance; target choice | behavior-rules | M3 | P1 | done | M |
| [ETH-194](behavior-rules/ETH-194-habits-and-slots.md) | Habits and habit slots - several per adventurer, with exclusive pairs | behavior-rules | M3 | P1 | done | M |
| [ETH-196](behavior-rules/ETH-196-tactics-panel.md) | Tactics panel, party-card intent and the Prepare tactics column | behavior-rules | M3 | P1 | done | M |
| [ETH-197](town-meta/ETH-197-library-building-quest.md) | The Library building and its building quest | town-meta | M3 | P1 | done | S |
| [ETH-163](behavior-rules/ETH-163-library-tree.md) | Library tree unlocks tactics and habit slots | behavior-rules | M3 | P1 | done | M |
| [ETH-164](behavior-rules/ETH-164-rule-presets.md) | Saved tactics loadouts for the party and each adventurer, ready for talent builds | behavior-rules | M3 | P1 | done | S |
| [ETH-165](tools-balance/ETH-165-rules-balance-pass.md) | Tactics balance pass (M3 capstone; Stage 2 folded into ETH-146) | tools-balance | M3 | P1 | done | M |
| [ETH-071](town-meta/ETH-071-doctrine-clear-or-stairs.md) | Party stances - Steady, Cautious, Reckless, Delve, Plunder and Fall back | town-meta | M3 | P2 | done | M |
| [ETH-189](adventurer-ai/ETH-189-flee-return-oscillation.md) | Break the flee-and-return loop against a ranged foe | adventurer-ai | M3 | P2 | done | S |
| [ETH-151](behavior-rules/ETH-151-formation-doctrine.md) | Formation tactic - Stick together, Loose or Spread out | behavior-rules | M3 | P2 | done | S |
| [ETH-154](adventurer-ai/ETH-154-smarter-escape-direction.md) | Smarter escape direction: flee toward allies, stairs or home instead of just away | adventurer-ai | M3 | P2 | done | M |
| [ETH-195](behavior-rules/ETH-195-controller-role.md) | Controller role and Softens targets habit, with a stun status and the first control and debuff sources | behavior-rules | M3 | P2 | done | M |
| [ETH-208](combat-items/ETH-208-ranged-weapons.md) | Ranged weapons - slings and bows in the main hand, and a shot the Back line uses from the first floor | combat-items | M4 | P1 | done | M |
| [ETH-035](characters/ETH-035-proficiencies-aptitudes.md) | Class equipment proficiencies and race aptitudes | characters | M4 | P2 | done | M |
| [ETH-037](characters/ETH-037-class-signature-abilities.md) | Ability engine - class abilities with targeting, cooldowns, MP and use-when conditions | characters | M4 | P2 | done | M |
| [ETH-038](characters/ETH-038-class-aware-ai-roles.md) | Class fit for tactics - class-only options and bonuses for a good fit | characters | M4 | P2 | done | M |
| [ETH-088](characters/ETH-088-class-mastery-trees.md) | Talent tree engine: three trees per class and a build per adventurer | characters | M4 | P2 | done | M |
| [ETH-146](tools-balance/ETH-146-composition-balance-pass.md) | Composition and tactics balance pass (M4 capstone, with ETH-165 Stage 2) | tools-balance | M4 | P2 | done | M |
| [ETH-173](characters/ETH-173-resurrection-class.md) | Resurrection - the capstone of the Lorekeeper's healing tree | characters | M4 | P2 | done | M |
| [ETH-179](characters/ETH-179-corpse-eating-race.md) | A woodland race that heals by consuming the fallen but can't drink healing potions | characters | M4 | P2 | done | M |
| [ETH-182](characters/ETH-182-attribute-stat-revisit.md) | Revisit attributes and derived stats, starting with Grit | characters | M4 | P2 | done | M |
| [ETH-198](characters/ETH-198-elemental-caster-class.md) | The Mistcaller: a fifth class, an elemental caster with heal-over-time, fire and water trees | characters | M4 | P2 | done | M |
| [ETH-199](characters/ETH-199-ability-status-effects.md) | Status effects for class abilities - over-time effects, shields, taunt, buffs, debuffs and control | characters | M4 | P2 | done | L |
| [ETH-200](characters/ETH-200-vanguard-talent-trees.md) | Vanguard talent trees: Bulwark, Warlord and Breaker | characters | M4 | P2 | done | M |
| [ETH-201](characters/ETH-201-outrider-talent-trees.md) | Outrider talent trees: Marksman, Pathfinder and Skirmisher | characters | M4 | P2 | done | M |
| [ETH-202](characters/ETH-202-reaver-talent-trees.md) | Reaver talent trees: Carnage, Bloodrage and Dread | characters | M4 | P2 | done | M |
| [ETH-203](characters/ETH-203-lorekeeper-talent-trees.md) | Lorekeeper talent trees: Mending, Hexcraft and Insight | characters | M4 | P2 | done | M |
| [ETH-204](characters/ETH-204-mistcaller-talent-trees.md) | Mistcaller talent trees: Wellspring, Pyre and Undertow | characters | M4 | P2 | done | M |
| [ETH-205](characters/ETH-205-class-starting-abilities.md) | Starting abilities for the Vanguard, Outrider, Reaver and Lorekeeper | characters | M4 | P2 | done | M |
| [ETH-206](characters/ETH-206-ability-bar-possessed-casting.md) | Ability bar on the party card, and casting and throwing while possessed | characters | M4 | P2 | done | M |
| [ETH-209](combat-items/ETH-209-ground-zones.md) | Ground zones - lasting effects on floor tiles that act on whoever stands in them | combat-items | M4 | P2 | done | M |
| [ETH-211](combat-items/ETH-211-tradeoff-gear.md) | Tradeoff gear: the AI weighs mail and plate, plate joins the loot, the Vanguard kit gets body armor | combat-items | M4 | P2 | done | M |
| [ETH-207](town-meta/ETH-207-guild-hall-tier-three.md) | Guild Hall: Field Instructors, and the Training Grounds placement for ETH-088 | town-meta | M4 | P2 | done | S |
| [ETH-212](ETH-212-m4-merged-pr-review-fixes.md) | M4 review fixes: ETH-208 ranged weapons, ETH-207 Mastery summary and ETH-037 ability engine | none | M4 | P2 | done | M |
| [ETH-213](adventurer-ai/ETH-213-hold-range-yields-to-casts.md) | Holding range yields to a ready ability, as hanging back does | adventurer-ai | M4 | P2 | done | S |
| [ETH-214](adventurer-ai/ETH-214-lorekeeper-party-stuck-seed-12.md) | Find why a three-Lorekeeper party still trips stuck detection on seed 12 | adventurer-ai | M4 | P2 | done | S |
| [ETH-217](characters/ETH-217-recruit-talent-builds.md) | Talent builds without class defaults - a new slot starts blank and keeps its build, random recruits roll one | characters | M4 | P2 | done | M |
| [ETH-218](characters/ETH-218-talent-mechanics.md) | Talent mechanics: conditional modifiers, self would-fall, kill hooks that cut cooldowns, and status removal | characters | M4 | P2 | done | M |
| [ETH-219](combat-items/ETH-219-ground-zone-followups.md) | Ground zone follow-ups: faster tile targeting, no friendly fire, smarter zone seeking | combat-items | M4 | P2 | done | M |
| [ETH-220](ETH-220-m4-merged-pr-review-fixes.md) | M4 review fixes: ETH-218 talent mechanics, ETH-038 class fit and ETH-214 stuck behind fighters | none | M4 | P2 | done | M |
| [ETH-221](characters/ETH-221-runeward-class-and-trees.md) | "The Runeward: melee ward-tank spellcaster class and its three talent trees (Aegis, Sigilcraft, Spellblade)" | characters | M4 | P2 | done | M |
| [ETH-222](ui-shell/ETH-222-in-run-engagement-hud.md) | "In-run HUD & telemetry: run status pill, quick stance/retreat, auto-pause popover, log filters, live run stats & tactics audit" | ui-shell | M4 | P2 | done | M |
| [ETH-223](ui-shell/ETH-223-in-run-combat-feel-awareness.md) | "In-run combat feel & awareness: canvas VFX, foes & zones strip, chronicle toast, party vitals/stats, and off-screen pips" | ui-shell | M4 | P2 | done | M |
| [ETH-224](ui-shell/ETH-224-auto-pause-master-toggle.md) | "Master on/off switch for auto-pause" | ui-shell | M4 | P2 | done | S |
| [ETH-228](bestiary/ETH-228-monster-abilities-engine.md) | Monster abilities on the ability engine, with MP and cooldowns so monster healing runs out | bestiary | M5 | P1 | done | M |
| [ETH-229](dungeon-gen/ETH-229-dungeon-strata.md) | Dungeon strata - themed bands of 3-4 floors, each ending in a mini-boss floor | dungeon-gen | M5 | P1 | done | M |
| [ETH-041](bestiary/ETH-041-named-uniques.md) | Named uniques and bosses | bestiary | M5 | P1 | done | M |
| [ETH-238](bestiary/ETH-238-boss-flag-rally-tactic.md) | A boss flag on mini-bosses and uniques, and a party tactic that groups up to take them on | bestiary | M5 | P1 | done | M |
| [ETH-042](bestiary/ETH-042-monster-families-floor-themes.md) | Monster families and the new monster actions (foundation for the stratum rosters) | bestiary | M5 | P1 | done | M |
| [ETH-235](bestiary/ETH-235-stratum-weeping-outworks.md) | Stratum: The Weeping Outworks - theme, families and three new monsters | bestiary | M5 | P1 | done | M |
| [ETH-236](bestiary/ETH-236-stratum-lampless-galleries.md) | Stratum: The Lampless Galleries - theme, families and five new monsters | bestiary | M5 | P1 | done | M |
| [ETH-237](bestiary/ETH-237-stratum-buried-vigil.md) | Stratum: The Buried Vigil - theme, families and five new monsters | bestiary | M5 | P1 | done | M |
| [ETH-045](combat-items/ETH-045-affixes-artifacts.md) | Light affixes and named artifacts | combat-items | M5 | P1 | done | M |
| [ETH-052](bestiary/ETH-052-elites-mini-bosses.md) | Elite monsters and mini-bosses with better loot | bestiary | M5 | P1 | done | M |
| [ETH-054](combat-items/ETH-054-food-buffs.md) | Food as consumables that grant short-term buffs | combat-items | M5 | P2 | done | M |
| [ETH-153](tools-balance/ETH-153-party-scaled-return-surge.md) | Scale the return-trip surge with party size | tools-balance | M5 | P2 | done | M |
| [ETH-155](combat-items/ETH-155-smarter-identify-scrolls.md) | Smarter Scroll of Identify use: better targets, optionally skip consumables | combat-items | M5 | P2 | done | S |
| [ETH-239](tools-balance/ETH-239-sim-spawn-counts.md) | Per-monster spawn and kill counts in the sim report | tools-balance | M5 | P2 | done | S |
| [ETH-243](dungeon-gen/ETH-243-separate-loot-rng-stream.md) | Give floor loot its own RNG stream so loot-table changes stop moving monster spawns | dungeon-gen | M5 | P2 | done | S |
| [ETH-109](bestiary/ETH-109-ethan-rare-boss.md) | Ethan, an extremely rare and very weak boss | bestiary | M5 | P3 | done | S |
| [ETH-097](bestiary/ETH-097-sleeping-monsters-stealth.md) | Sleeping monsters and stealth | bestiary | M5 | P3 | done | M |
| [ETH-112](combat-items/ETH-112-weighted-gear-score.md) | Weighted gear score so auto-equip can take trade-offs | combat-items | M5 | P3 | dropped | M |
| [ETH-130](combat-items/ETH-130-more-enchantments.md) | Expand the enchantment pool with additional effects and triggers | combat-items | M5 | P3 | done | M |
| [ETH-150](codex-tooltips/ETH-150-rare-monster-codex-polish.md) | Codex polish for rare monsters: a faster-reveal hint and a lore-tier content warning | codex-tooltips | M5 | P3 | done | S |
| [ETH-156](codex-tooltips/ETH-156-hidden-blessing-codex-help.md) | Codex help text: hidden blessings and mixed stacks of potions and scrolls | codex-tooltips | M5 | P3 | done | S |
| [ETH-234](project-setup/ETH-234-keep-worktrees-out-of-vitest.md) | Keep agent worktrees out of Vitest and the dev-server watcher | project-setup | M5 | P3 | done | S |
| [ETH-215](combat-items/ETH-215-equip-from-pack-without-possessing.md) | Equip gear from an adventurer's pack without possessing them | combat-items | M5.1 | P2 | done | M |
| [ETH-216](town-meta/ETH-216-shared-inventory-unlock.md) | Town unlock for a shared party inventory | town-meta | M5.1 | P2 | done | M |
| [ETH-244](combat-items/ETH-244-use-orders-without-possessing.md) | Use items from an adventurer's pack without possessing them | combat-items | M5.1 | P2 | done | S |
| [ETH-245](town-meta/ETH-245-party-stash.md) | Party stash, a deeper shared-inventory node | town-meta | M5.1 | P2 | done | M |
| [ETH-246](combat-items/ETH-246-throw-orders-without-possessing.md) | Throw items from an adventurer's pack without possessing them | combat-items | M5.1 | P3 | done | S |
| [ETH-256](town-meta/ETH-256-stairs-transfer-cap.md) | Prevent oversized transfers from waiting forever at stairs | town-meta | M5.4 | P1 | done | M |
| [ETH-257](town-meta/ETH-257-give-stack-weight.md) | Count stack weight once in Give controls | town-meta | M5.4 | P1 | done | S |
| [ETH-258](bestiary/ETH-258-combat-noise-wake.md) | Roll sleeper noise checks for missed strikes and abilities | bestiary | M5.4 | P2 | done | M |
| [ETH-259](bestiary/ETH-259-lethal-spell-wake.md) | Wake sleeping packmates on lethal spell damage | bestiary | M5.4 | P2 | done | S |
| [ETH-260](combat-items/ETH-260-throw-order-sleepers.md) | Match throw-order hints to awake targets | combat-items | M5.4 | P3 | done | S |
| [ETH-261](combat-items/ETH-261-ground-zone-alerts.md) | Keep ground-zone alerts on the correct floor and report wakes | combat-items | M5.4.1 | P1 | done | M |
| [ETH-262](combat-items/ETH-262-status-kill-credit.md) | Credit kills from damage over time | combat-items | M5.4.1 | P1 | done | M |
| [ETH-263](behavior-rules/ETH-263-loadout-talent-edits.md) | Preserve talent edits when saving party loadouts | behavior-rules | M5.4.1 | P2 | done | M |
| [ETH-264](ui-shell/ETH-264-possessed-area-preview.md) | Include sleeping monsters in area effects and targeting previews | ui-shell | M5.4.1 | P2 | done | M |
| [ETH-265](town-meta/ETH-265-give-dead-recipient.md) | Clear queued gives when the last recipient dies | town-meta | M5.4.1 | P2 | done | S |
| [ETH-270](ui-shell/ETH-270-damage-breakdown.md) | Show damage and healing sources during runs and at run end | ui-shell | M5.4.1 | P2 | done | M |
| [ETH-272](town-meta/ETH-272-stash-wipe-trophies-validation.md) | Allow stash-backed Trophies on wipes in checkRunResult | town-meta | M5.4.1 | P1 | done | S |
| [ETH-273](characters/ETH-273-clamp-party-vitals-on-aura-loss.md) | Clamp surviving party vitals when a max-HP or max-MP aura bearer falls | characters | M5.4.1 | P1 | done | S |
| [ETH-274](bestiary/ETH-274-boss-rally-moving-multi-priority.md) | Fix Rally on bosses standoff tracking, multi-boss splits, and rule priority | bestiary | M5.4.1 | P2 | done | M |
| [ETH-275](town-meta/ETH-275-stash-identify-secrecy-and-chosen-swap.md) | Fix stash upgrade identify checks and equipStash chosen swap matching | town-meta | M5.4.1 | P2 | done | M |
| [ETH-276](ui-shell/ETH-276-throw-order-targeting-and-cross-floor-give.md) | Keep non-possessed Throw Order targeting open and fix cross-floor At next stairs Give | ui-shell | M5.4.1 | P2 | done | S |
| [ETH-277](bestiary/ETH-277-sleeper-flask-wakes-and-support-targets.md) | Fix sleeper wake/noise on thrown flasks and exclude sleepers from awake monster supports | bestiary | M5.4.1 | P2 | done | M |
| [ETH-278](combat-items/ETH-278-barbed-monster-kill-attribution.md) | Attribute Barbed monster trigger.struck kills to the monster | combat-items | M5.4.1 | P2 | done | S |
| [ETH-282](characters/ETH-282-clear-possessed-on-death-before-revive.md) | Clear ai.possessed on adventurer death so Call Back revival does not stall the run | characters | M5.4.1 | P2 | done | S |
| [ETH-230](dungeon-gen/ETH-230-second-dungeon.md) | The second dungeon skeleton - The Underfold on placeholder strata, unlock, picker, per-stratum encounters and area-scaled turn cap | dungeon-gen | M5.5 | P1 | done | M |
| [ETH-231](bestiary/ETH-231-deep-bestiary.md) | Deep bestiary - families, casters and mini-bosses for the second dungeon's deeper strata (Danger 11 and up) (split into per-stratum items) | bestiary | M5.5 | P1 | dropped | L |
| [ETH-232](dungeon-gen/ETH-232-new-floor-types.md) | Caves floor type - cellular-automata caves in two sizes | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-210](town-meta/ETH-210-guild-hall-tier-three-deeper-dungeon.md) | Guild Hall Tier III and harder tier quests, once a deeper dungeon exists | town-meta | M5.5 | P2 | done | M |
| [ETH-349](adventurer-ai/ETH-349-pursuit-floor-budget.md) | Stop Charge and Finisher from overriding the floor exit indefinitely | adventurer-ai | M5.5 | P1 | done | S |
| [ETH-166](tools-balance/ETH-166-foes-and-loot-balance-pass.md) | Foes, loot and second dungeon balance pass (M5.* capstone) | tools-balance | M5.5 | P2 | done | L |
| [ETH-350](characters/ETH-350-mistcaller-damage-balance.md) | Improve the Mistcaller's Damage role | characters | M5.5 | P1 | done | S |
| [ETH-233](tools-balance/ETH-233-second-dungeon-balance-pass.md) | Second dungeon balance pass (merged into ETH-166) | tools-balance | M5.5 | P2 | dropped | M |
| [ETH-137](dungeon-gen/ETH-137-themed-dungeon-drowned-cisterns.md) | Stratum 2: The Drowned Cisterns (flooded halls, Danger 4 to 7) | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-138](dungeon-gen/ETH-138-themed-dungeon-mycelial-warren.md) | Stratum 1: The Mycelial Warren (caves, Danger 1 to 3) | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-139](dungeon-gen/ETH-139-themed-dungeon-ash-kilns.md) | Stratum 3: The Ash Kilns (fortress, Danger 7 to 11) | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-140](dungeon-gen/ETH-140-themed-dungeon-salt-catacombs.md) | Stratum 4: The Salt Catacombs (wide halls, Danger 10 to 14) | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-248](dungeon-gen/ETH-248-second-dungeon-long-run-close-out.md) | The Underfold long-run close-out - full measurements and cap fixes | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-249](dungeon-gen/ETH-249-flooded-halls-floor-type.md) | Deep water terrain and the swimmer tag | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-313](dungeon-gen/ETH-313-flooded-halls-generation.md) | Flooded halls generation - gen.flood and the two flooded floor types | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-319](adventurer-ai/ETH-319-remembered-items-drop-enchantments.md) | Remembered items drop enchantments and affixes, so a full-pack adventurer loops on act.pick_up | adventurer-ai | M5.5 | P2 | done | S |
| [ETH-320](adventurer-ai/ETH-320-kiting-swarm-chase-loop.md) | Break the flee and rush loop against a faster ranged kiter | adventurer-ai | M5.5 | P1 | done | M |
| [ETH-321](tools-balance/ETH-321-bestiary-per-band-minimum.md) | Replace the bestiary count cap with a per-Danger-band minimum | tools-balance | M5.5 | P2 | done | S |
| [ETH-326](bestiary/ETH-326-early-caster-spawns.md) | Let caster monsters spawn on Danger 1 to 3 floors | bestiary | M5.5 | P1 | done | S |
| [ETH-322](adventurer-ai/ETH-322-floor-overstay-safety-net.md) | Make the per-floor turn limit work while combat rules keep firing | adventurer-ai | M5.5 | P2 | done | M |
| [ETH-323](adventurer-ai/ETH-323-censer-leave-zone-stall.md) | Stop adventurers stalling on act.leave_zone near a Thurifer's censer smoke | adventurer-ai | M5.5 | P1 | done | M |
| [ETH-324](adventurer-ai/ETH-324-underfold-seed-6-court-stall.md) | Diagnose and fix the Underfold seed 6 stall on Hollow Court floors 22 to 23 | adventurer-ai | M5.5 | P1 | dropped | S |
| [ETH-328](adventurer-ai/ETH-328-damaging-zone-leave-stall.md) | Stop adventurers stalling on act.leave_zone near damaging zones such as Thornseed patches | adventurer-ai | M5.5 | P2 | done | S |
| [ETH-329](tools-balance/ETH-329-underfold-step-budget.md) | Give the headless harness a step budget that fits a full Underfold run | tools-balance | M5.5 | P2 | done | S |
| [ETH-330](tools-balance/ETH-330-stuck-by-rule-report.md) | Break the harness's stuck events down by rule, floor and stratum | tools-balance | M5.5 | P2 | done | S |
| [ETH-331](combat-items/ETH-331-speed-effects-and-kiting-foes.md) | Design speed buffs and impairments for adventurers and monsters, and answer foes that back away | combat-items | M5.5 | P2 | done | M |
| [ETH-314](bestiary/ETH-314-floodborn-monsters.md) | The Floodborn - three native water monsters for flooded floors | bestiary | M5.5 | P2 | done | M |
| [ETH-315](bestiary/ETH-315-deep-underfold-monsters.md) | Monsters for the deep Underfold (Danger 15 to 25) | bestiary | M5.5 | P2 | done | M |
| [ETH-250](dungeon-gen/ETH-250-fortress-and-wide-halls-floor-types.md) | Fortress and wide halls floor types | dungeon-gen | M5.5 | P2 | done | S |
| [ETH-251](dungeon-gen/ETH-251-stratum-petrified-grove.md) | Stratum 5: The Petrified Grove (vast caves, Danger 13 to 17) | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-252](dungeon-gen/ETH-252-stratum-black-fathoms.md) | Stratum 6: The Black Fathoms (vast flooded halls, Danger 16 to 21) | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-253](dungeon-gen/ETH-253-stratum-hollow-court.md) | Stratum 7: The Hollow Court (vast fortress, Danger 19 to 25, the relic floor) | dungeon-gen | M5.5 | P2 | done | M |
| [ETH-254](ui-shell/ETH-254-boss-elite-marks-and-glyph-pool.md) | Boss and elite map marks and a bigger glyph pool (Greek subset) | ui-shell | M5.5 | P2 | done | M |
| [ETH-294](combat-items/ETH-294-depth-exclusive-loot.md) | Add dungeon-exclusive unique gear, gated by drop depth | combat-items | M5.5 | P2 | done | M |
| [ETH-295](ui-shell/ETH-295-dungeon-difficulty-preview.md) | Show expected dungeon difficulty in Prepare | ui-shell | M5.5 | P2 | done | S |
| [ETH-332](characters/ETH-332-flooded-revive-search.md) | Respect both distance limits when reviving an ally in deep water | characters | M5.5.1 | P1 | done | S |
| [ETH-333](adventurer-ai/ETH-333-overlapping-futile-flights.md) | Keep each pursuer ignored until its own futile flight expires | adventurer-ai | M5.5.1 | P1 | done | M |
| [ETH-334](adventurer-ai/ETH-334-saved-baseline-rule-identity.md) | Preserve dropped AI goals when baseline rules change between saves | adventurer-ai | M5.5.1 | P1 | done | M |
| [ETH-338](codex-tooltips/ETH-338-locked-dungeon-discovery.md) | Hide locked dungeon contracts and count only visible Codex entries | codex-tooltips | M5.5.1 | P1 | done | S |
| [ETH-353](combat-items/ETH-353-deep-helm-glove-boot-loot.md) | Add deep helms, gloves and boots so those slots drop past depth 13 | combat-items | M5.6 | P1 | done | S |
| [ETH-354](quests/ETH-354-deep-contract-reward-leaks-depth.md) | Stop the Underfold contract reward revealing the hidden depth, and correct the Renown text | quests | M5.6 | P1 | done | M |
| [ETH-337](adventurer-ai/ETH-337-underfold-party-pickup-stalls.md) | Trace four-member pickup stalls on deep Underfold floors | adventurer-ai | M5.6 | P2 | done | S |
| [ETH-342](town-meta/ETH-342-contract-board-useful-capacity.md) | Explain when extra contract slots cannot add another objective | town-meta | M5.6 | P2 | done | S |
| [ETH-344](tools-balance/ETH-344-arrival-level-event-order.md) | Measure living party level at the first floor entry event | tools-balance | M5.6 | P2 | done | S |
| [ETH-352](tools-balance/ETH-352-speed-up-sim-gate-cohorts.md) | Speed up headless sim gate cohorts and deep-floor simulation | tools-balance | M5.6 | P2 | done | M |
| [ETH-355](codex-tooltips/ETH-355-roused-surge-text.md) | Fix the names and Codex text of Roused return-trip monsters | codex-tooltips | M5.6 | P2 | done | S |
| [ETH-357](combat-items/ETH-357-old-delve-deep-surge-loot.md) | Keep Underfold gear out of Old Delve Deep Surge finds | combat-items | M5.6 | P2 | done | S |
| [ETH-356](characters/ETH-356-siphon-mend-heal-and-talents.md) | Make the AI see Siphon Mend as a self-heal and retune its talents | characters | M5.6 | P2 | done | M |
| [ETH-358](risk-omens/ETH-358-mid-depth-return-surge.md) | Check the Underfold return surge after a mid-depth contract | risk-omens | M5.6 | P2 | done | S |
| [ETH-361](combat-items/ETH-361-unidentified-evasion-gear-gate.md) | Let auto-equip put on clearly better unidentified gear that gives no armor | combat-items | M5.6 | P2 | done | S |
| [ETH-362](combat-items/ETH-362-drop-order-ignores-weight.md) | Account for weight when an overloaded adventurer drops items | combat-items | M5.6 | P2 | done | S |
| [ETH-363](combat-items/ETH-363-unweighable-gear-stats.md) | Let auto-equip compare gear when a stat has no weight | combat-items | M5.6 | P2 | done | S |
| [ETH-364](combat-items/ETH-364-untrained-unidentified-gear.md) | Stop auto-equip risking a curse for unidentified gear the wearer is untrained with | combat-items | M5.6 | P2 | done | S |
| [ETH-280](combat-items/ETH-280-gear-first-untrained-identify-deadlock.md) | Resolve Gear first vs canIdentifyFirst deadlock on unidentified untrained upgrade gear | combat-items | M5.6 | P2 | done | S |
| [ETH-365](ui-shell/ETH-365-topbar-roused-tooltip.md) | Correct the floor tooltip's climb-out text in dungeons with Roused monsters | ui-shell | M5.6 | P2 | done | S |
| [ETH-366](town-meta/ETH-366-tree-node-names-cut-off.md) | Show upgrade names in full in the town trees | town-meta | M5.6 | P2 | done | S |
| [ETH-367](ui-shell/ETH-367-window-scrollbar-and-unused-tree-css.md) | Remove the extra window scrollbar and the unused upgrade tree styles | ui-shell | M5.6 | P3 | done | S |
| [ETH-368](town-meta/ETH-368-supplies-card-cramped.md) | Give the Supplies card room in the Town panel | town-meta | M5.6 | P3 | done | S |
| [ETH-369](ui-shell/ETH-369-altered-monster-names-in-logs.md) | Name altered monsters in full in the remaining log lines | ui-shell | M5.6 | P3 | done | S |
| [ETH-288](ui-shell/ETH-288-unique-and-template-monster-names-in-logs.md) | Preserve unique proper names and template prefixes in chronicle moments, Retort, nameOf, and throwOrderRedirected | ui-shell | M5.6 | P3 | done | S |
| [ETH-370](adventurer-ai/ETH-370-escort-hurt-member-home.md) | Go back for a hurt party member on the way home | adventurer-ai | M5.6 | P2 | done | M |
| [ETH-371](adventurer-ai/ETH-371-pyrecaster-cast-credit.md) | Credit Pyrecaster for the spells it casts | adventurer-ai | M5.6 | P3 | done | S |
| [ETH-359](tools-balance/ETH-359-eth166-docs-and-test-gaps.md) | Close the ETH-166 documentation and test gaps | tools-balance | M5.6 | P3 | done | S |
| [ETH-072](dungeon-gen/ETH-072-fountains.md) | Fountains with a documented effect table and a drink action | dungeon-gen | M6 | P2 | done | M |
| [ETH-094](adventurer-ai/ETH-094-fountain-avoid-harmful.md) | The AI avoids fountain draughts known to be harmful | adventurer-ai | M6 | P3 | done | S |
| [ETH-122](content/ETH-122-seeded-text-generator.md) | Seeded text generator: grammar templates for names, titles, epitaphs, ballads and backstories | content | M7 | P1 | done | M |
| [ETH-174](town-meta/ETH-174-cartographer.md) | The Cartographer building | town-meta | M8 | P2 | dropped | M |
| [ETH-018](ui-shell/ETH-018-trim-font-bundle.md) | "Ship only the font files the app needs" | ui-shell | later | P3 | done | S |
| [ETH-116](dungeon-gen/ETH-116-dungeon-encounters.md) | Dungeon encounters: placed interactive features with an interact action, choices and outcomes | dungeon-gen | M5.6 | P1 | done | M |
| [ETH-292](town-meta/ETH-292-underfold-currency.md) | Plan Chart Fragments, the Cartographer's currency, and its later third-dungeon unlock | town-meta | M5.6 | P2 | done | S |
| [ETH-293](dungeon-gen/ETH-293-cartographer-bonus-sections.md) | Design bonus sections that expand dungeon floors and open through Cartographer charts | dungeon-gen | M5.6 | P2 | done | S |
| [ETH-300](town-meta/ETH-300-underfold-currency-rewards.md) | Earn and bank Chart Fragments | town-meta | M5.6 | P2 | done | M |
| [ETH-302](dungeon-gen/ETH-302-seeded-bonus-sections.md) | Expand selected floors with seeded bonus sections | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-301](town-meta/ETH-301-cartographer-first-tier.md) | Open the Cartographer and sell the bonus-section access charts | town-meta | M5.6 | P2 | done | M |
| [ETH-303](dungeon-gen/ETH-303-chart-access.md) | Seal bonus sections behind gates that charts open | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-190](town-meta/ETH-190-better-loot-nodes.md) | Cartographer Tier I node that raises the quality of dungeon loot | town-meta | M5.6 | P2 | done | S |
| [ETH-376](dungeon-gen/ETH-376-party-enters-bonus-sections.md) | Let the party decide when to enter, explore and leave a bonus section | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-383](dungeon-gen/ETH-383-section-rewards.md) | Let the party use a bonus section's reward, and ready the game for live section types | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-304](dungeon-gen/ETH-304-treasure-vault.md) | Add the guarded Treasure Vault | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-305](dungeon-gen/ETH-305-elder-grove.md) | Add the Elder Grove and its keepers | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-387](dungeon-gen/ETH-387-section-monster-scaling.md) | Scale a section's own monsters to the floor's Danger | dungeon-gen | M5.6 | P2 | done | S |
| [ETH-306](dungeon-gen/ETH-306-silent-bellfoundry.md) | Add the Silent Bellfoundry and its protective ward | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-382](adventurer-ai/ETH-382-delve-and-cautious-stuck-events.md) | Find out why Delve and Cautious parties trigger stuck detection so often | adventurer-ai | M5.6 | P2 | done | M |
| [ETH-307](dungeon-gen/ETH-307-collapsed-survey.md) | Add the Collapsed Survey, a bonus section that reveals the next floor | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-308](dungeon-gen/ETH-308-trial-hall.md) | Add the Trial Hall, a bonus section with a champion fight for XP and Mastery | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-380](ui-shell/ETH-380-adventurer-colors.md) | Color-code the adventurers so it is easy to tell who is who | ui-shell | M5.6 | P2 | done | M |
| [ETH-381](map-renderer/ETH-381-map-follows-the-party.md) | Keep the map with the party when it changes floors | map-renderer | M5.6 | P2 | done | S |
| [ETH-384](ui-shell/ETH-384-prepare-expedition-hub.md) | Redesign Prepare screen as a full-width Expedition Hub with tabs and sticky launch bar | ui-shell | M5.6 | P2 | done | M |
| [ETH-392](ui-shell/ETH-392-prepare-adventurer-colors.md) | Use the adventurer colors on the Prepare screen | ui-shell | M5.6 | P3 | done | S |
| [ETH-395](ui-shell/ETH-395-run-screen-layout.md) | Show all four heroes at once and move the extra tabs out of the run screen | ui-shell | M5.6 | P2 | done | M |
| [ETH-396](ui-shell/ETH-396-quieter-log.md) | Keep routine AI reasoning out of the default log | ui-shell | M5.6 | P2 | done | S |
| [ETH-397](ui-shell/ETH-397-shorter-embark.md) | Shorten Embark and show the stats heroes really start with | ui-shell | M5.6 | P2 | done | M |
| [ETH-398](ui-shell/ETH-398-run-summary-highlights-first.md) | Lead the run summary with unlocks, earnings and best moments | ui-shell | M5.6 | P2 | done | S |
| [ETH-399](ui-shell/ETH-399-start-over-button.md) | Add a Start over button that deletes the save, with a confirm dialog | ui-shell | M5.6 | P2 | done | S |
| [ETH-400](ui-shell/ETH-400-log-keeps-visible-lines.md) | Keep enough visible lines in the log | ui-shell | M5.6 | P2 | done | S |
| [ETH-401](ui-shell/ETH-401-ghost-toggle-pressed-style.md) | Show which quiet toggle button is selected | ui-shell | M5.6 | P2 | done | S |
| [ETH-227](ui-shell/ETH-227-next-unlock-tracker.md) | Next-unlock tracker on the HUD and run summary | ui-shell | M5.6 | P3 | done | M |
| [ETH-402](ui-shell/ETH-402-ui-2-follow-ups.md) | Fix the backup export after a failed load and two overlapping controls | ui-shell | M5.6 | P2 | done | S |
| [ETH-311](dungeon-gen/ETH-311-ember-glassworks.md) | Add the Ember Glassworks, a fire-vented bonus section with a temporary lantern-fire buff | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-312](dungeon-gen/ETH-312-cold-crucible.md) | Add the Cold Crucible, a guarded forge section that tempers equipped gear | dungeon-gen | M5.6 | P2 | done | M |
| [ETH-379](town-meta/ETH-379-guild-hall-names-far-muster.md) | Guild Hall Tier III names The Far Muster before the Underfold is open | town-meta | M5.6 | P3 | done | S |
| [ETH-296](tools-balance/ETH-296-expanded-floor-regression.md) | Check auto-restart, map readability and performance on expanded floors | tools-balance | M5.6 | P2 | done | M |
| [ETH-406](dungeon-gen/ETH-406-live-section-rates.md) | Give each bonus section type its live 40% chance per run | dungeon-gen | M5.6 | P2 | done | S |
| [ETH-385](combat-items/ETH-385-encounter-gear-identify-roll.md) | Give gear from encounters the same Wits identify roll as floor pickups | combat-items | M5.6 | P3 | done | S |
| [ETH-386](dungeon-gen/ETH-386-split-surge-and-section-visit.md) | Split encounterSurge.ts and sectionVisit.ts into smaller modules | dungeon-gen | M5.6 | P3 | done | S |
| [ETH-403](town-meta/ETH-403-retire-spare-lost-chart.md) | Remove the spare Lost Chart rule, which no mini-boss uses any more | town-meta | M5.6 | P3 | done | S |
| [ETH-327](adventurer-ai/ETH-327-declined-pickup-tile-guard.md) | Remember a declined pickup tile so act.pick_up cannot loop back to it (merged into ETH-407) | adventurer-ai | later | P3 | dropped | S |
| [ETH-407](adventurer-ai/ETH-407-endless-pickup-and-stairs-loop.md) | Stop a lone survivor stepping between an item and the stairs forever | adventurer-ai | M5.6 | P1 | done | S |
| [ETH-309](saves-platform/ETH-309-town-progress-survives-run-save-failure.md) | Keep town progress when a run's save can't be loaded | saves-platform | later | P2 | done | M |
| [ETH-377](dungeon-gen/ETH-377-route-fork-design.md) | Design route forks and the changes they need in the sim | dungeon-gen | M5.7 | P2 | done | S |
| [ETH-297](dungeon-gen/ETH-297-route-forks.md) | Build route forks with a final choice and one way home | dungeon-gen | M5.7 | P2 | done | M |
| [ETH-413](dungeon-gen/ETH-413-route-types.md) | Add the five route types and the signs that name them | dungeon-gen | M5.7 | P2 | done | M |
| [ETH-414](dungeon-gen/ETH-414-the-chandlery.md) | Add the Chandlery, an alternate stratum for the Lampless Galleries | dungeon-gen | M5.7 | P2 | done | M |
| [ETH-298](town-meta/ETH-298-advanced-exploration.md) | Add route preferences and stance choices at forks | town-meta | M5.7 | P2 | done | M |
| [ETH-415](dungeon-gen/ETH-415-the-rime-larders.md) | Add the Rime Larders, an alternate stratum for the Ash Kilns | dungeon-gen | M5.7 | P2 | done | M |
| [ETH-416](dungeon-gen/ETH-416-the-pale-orchard.md) | Add the Pale Orchard, an alternate stratum for the Petrified Grove | dungeon-gen | M5.7 | P2 | done | M |
| [ETH-417](town-meta/ETH-417-fork-scouting.md) | Add Cartographer scouting for route forks | town-meta | M5.7 | P2 | done | S |
| [ETH-418](ui-shell/ETH-418-click-to-choose-route.md) | Click a sign to send the party down that route | ui-shell | M5.7 | P2 | done | S |
| [ETH-420](adventurer-ai/ETH-420-flee-and-rush-caster-loop.md) | Stop a hurt adventurer switching between fleeing and rushing a caster | adventurer-ai | M5.7 | P2 | done | S |
| [ETH-421](adventurer-ai/ETH-421-guard-the-front-corridor-loop.md) | Stop Guard the front stepping back and forth behind an ally in a corridor | adventurer-ai | M5.7 | P2 | done | S |
| [ETH-424](ETH-424-m57-milestone-review.md) | M5.7 milestone review - what was built, how it plays, and a demo | none | M5.7 | P2 | done | S |
| [ETH-028](quests/ETH-028-contract-slots-upgrade.md) | Contract slots as a Guild Hall upgrade | quests | M6 | P2 | done | S |
| [ETH-026](quests/ETH-026-slay-named-foe-contract.md) | Slay-named-foe contract | quests | M6 | P2 | done | M |
| [ETH-067](risk-omens/ETH-067-omens-conducts-core.md) | More starter Omens - Gloom, Thriving Dark, Dry Wells and Short Leash | risk-omens | M6 | P2 | done | M |
| [ETH-427](tools-balance/ETH-427-early-difficulty.md) | Retune Old Delve difficulty and early progression | tools-balance | M5.7 | P2 | done | M |
| [ETH-027](quests/ETH-027-gather-delve-contracts.md) | Gather and Delve contracts | quests | M6 | P2 | done | M |
| [ETH-046](dungeon-gen/ETH-046-traps-searching.md) | Traps and searching | dungeon-gen | M6 | P3 | done | M |
| [ETH-029](quests/ETH-029-bounty-board.md) | Bounty board on the Prepare screen; bounty rewards are at risk | quests | M6 | P2 | done | M |
| [ETH-129](town-meta/ETH-129-guild-hall-constant-respawn.md) | Unquiet Halls - an Omen that keeps floors from staying cleared | town-meta | M6 | P2 | done | M |
| [ETH-431](quests/ETH-431-contract-items-drop-on-death.md) | Drop the relic and building-quest items when their bearer falls | quests | M6 | P2 | done | S |
| [ETH-031](quests/ETH-031-quest-rule-conditions-ai.md) | How strongly the party chases contract and bounty targets | quests | M6 | P2 | done | M |
| [ETH-053](risk-omens/ETH-053-ravenous-omen-without-food.md) | Redefine the Ravenous Omen for food buffs (no hunger) | risk-omens | M6 | P3 | done | S |
| [ETH-030](quests/ETH-030-bounty-encounters.md) | Bounty encounters inside the dungeon | quests | M6 | P3 | done | M |
| [ETH-325](dungeon-gen/ETH-325-spore-bed-tile.md) | Spore beds - a slowing fungal floor tile for the Mycelial Warren | dungeon-gen | M6 | P3 | done | S |
| [ETH-351](combat-items/ETH-351-unique-legendary-effects.md) | Unique-effect legendaries and artifacts beyond stat bundles | combat-items | M6 | P2 | done | M |
| [ETH-226](ui-shell/ETH-226-non-blocking-decision-prompts.md) | Non-blocking decision prompts at notable moments | ui-shell | M6 | P3 | done | M |
| [ETH-310](dungeon-gen/ETH-310-grove-keepers-as-creatures.md) | Turn the Elder Grove keepers into neutral or friendly creatures | dungeon-gen | M6 | P2 | done | M |
| [ETH-419](ui-shell/ETH-419-monster-names-in-status-lines.md) | Name monsters in status log lines instead of "#168" | ui-shell | later | P2 | dropped | S |
| [ETH-141](quests/ETH-141-scale-contract-rewards-by-depth.md) | Fixed contract payouts, multi-contract bonuses and exploration Renown | quests | M6 | P3 | done | S |
| [ETH-105](risk-omens/ETH-105-cursed-modifiers-mid-run.md) | Cursed modifiers found in the dungeon | risk-omens | M6 | P3 | done | M |
| [ETH-432](tools-balance/ETH-432-reach-scaling.md) | Tune Reach guards and patrols separately from the floor | tools-balance | M6 | P2 | done | M |
| [ETH-428](ETH-428-m6-milestone-review.md) | M6 milestone review - what was built, how it plays, and a demo | none | M6 | P2 | done | S |
| [ETH-345](codex-tooltips/ETH-345-unseen-stoked-discovery.md) | Delay discovery of Stoked until the party sees the buff | codex-tooltips | M6.1 | P1 | done | M |
| [ETH-442](adventurer-ai/ETH-442-husk-nurse-caster-classification.md) | Classify Husk nurse and hatch casters as casters in enemyKind | adventurer-ai | M6.1 | P1 | done | S |
| [ETH-443](adventurer-ai/ETH-443-guard-front-detour-sight-and-zone-bounce.md) | Fix Guard the front detour pathing, live-LOS leak, and damaging-zone bounce | adventurer-ai | M6.1 | P1 | done | S |
| [ETH-440](saves-platform/ETH-440-save-recovery-escape-and-retry-races.md) | Block Escape during in-flight save recovery and guard unwritten retries | saves-platform | M6.1 | P1 | done | S |
| [ETH-441](combat-items/ETH-441-unseen-pull-secrecy-leak.md) | Gate pulled event and combat log on party visibility | combat-items | M6.1 | P1 | done | S |
| [ETH-339](dungeon-gen/ETH-339-retire-placeholder-halls.md) | Retire six unreachable Underfold floor types from discovery | dungeon-gen | M6.1 | P2 | done | S |
| [ETH-343](tools-balance/ETH-343-stuck-rule-identity.md) | Separate distinct stuck rules and resolve Rally in the harness | tools-balance | M6.1 | P2 | done | S |
| [ETH-347](tools-balance/ETH-347-standalone-floor-budget.md) | Give large standalone floor tests a realistic default step budget | tools-balance | M6.1 | P2 | done | S |
| [ETH-447](town-meta/ETH-447-lost-chart-carrier-forked-strata.md) | Name entered alternate Underfold strata in lostChartCarrier | town-meta | M6.1 | P2 | done | S |
| [ETH-448](town-meta/ETH-448-check-run-config-fork-validation.md) | Validate fork config fields in checkRunConfig and gate undiscovered route choices | town-meta | M6.1 | P2 | done | S |
| [ETH-449](ETH-449-align-m57-workflow-and-epic-records.md) | Align agent peer-review rules and reconcile post-M5.6 epic records | none | M6.1 | P2 | done | S |
| [ETH-390](ui-shell/ETH-390-foes-strip-over-codex.md) | Keep the foes strip behind the Codex window | ui-shell | M6.1 | P3 | done | S |
| [ETH-394](ui-shell/ETH-394-narrow-top-bar-overlap.md) | Stop the top bar overlapping itself, narrow or at 1400 wide | ui-shell | M6.1 | P3 | done | S |
| [ETH-444](adventurer-ai/ETH-444-kept-flight-caster-hold-freeze.md) | Stop kept flights freezing under caster fire and fix tautological ETH-420 test | adventurer-ai | M6.1 | P2 | done | M |
| [ETH-445](adventurer-ai/ETH-445-hold-front-zone-bounce-vent-swap-and-fear.md) | Fix Hold the front corridor bounce with helpful zones, fire-vent swaps, and Feared allies | adventurer-ai | M6.1 | P2 | done | S |
| [ETH-375](combat-items/ETH-375-split-equipment-module.md) | Split equipment.ts into smaller modules | combat-items | M6.1 | P3 | done | S |
| [ETH-340](ui-shell/ETH-340-underfold-layout-preview.md) | Describe the Underfold’s varied floors in Prepare and the Codex | ui-shell | M6.1 | P2 | done | S |
| [ETH-341](codex-tooltips/ETH-341-exclusive-loot-explanations.md) | Explain exclusive gear rolls in elite and boss loot descriptions | codex-tooltips | M6.1 | P2 | done | S |
| [ETH-391](ui-shell/ETH-391-monster-names-in-status-log.md) | Name monsters in the status lines of the log | ui-shell | M6.1 | P2 | done | S |
| [ETH-446](sim-core/ETH-446-forced-pull-push-memory-sync.md) | Refresh FloorMemory after off-turn forced pull or push of a party member | sim-core | M6.1 | P2 | done | S |
| [ETH-450](ETH-450-m57-doc-parity-updates.md) | Bring ARCHITECTURE, VISUAL-DESIGN, GAME-DESIGN and route-fork docs up to shipped M5.7 state | none | M6.1 | P2 | done | S |
| [ETH-422](codex-tooltips/ETH-422-unseen-casts-fill-the-codex.md) | Stop abilities used out of sight filling in their Codex entries | codex-tooltips | M6.1 | P2 | done | S |
| [ETH-346](ETH-346-reconcile-m55-review-records.md) | Reconcile M5.5 completion records across epics and the wave plan | none | M6.1 | P3 | done | S |
| [ETH-348](tools-balance/ETH-348-court-rite-frequency.md) | Measure Rite of absolution in ordinary Hollow Court encounters | tools-balance | M6.1 | P3 | done | S |
| [ETH-393](ui-shell/ETH-393-party-card-low-hp-overlap.md) | Stop the Low HP mark crowding the name on party cards | ui-shell | M6.1 | P3 | done | S |
| [ETH-438](sim-core/ETH-438-vent-burning-unseen-names.md) | Check that a vent does not name a monster the party cannot see | sim-core | M6.1 | P3 | done | S |
| [ETH-374](adventurer-ai/ETH-374-wait-for-ally-endless-swap.md) | Check whether two helpers can swap places forever while waiting for an ally | adventurer-ai | M6.1 | P2 | done | S |
| [ETH-425](adventurer-ai/ETH-425-futile-flight-keeps-other-threats.md) | Keep fleeing other foes after giving up on a faster pursuer | adventurer-ai | M6.1 | P2 | done | S |
| [ETH-426](adventurer-ai/ETH-426-tank-swap-before-rush.md) | Let a Tank relieve a fleeing ally when a caster is in range | adventurer-ai | M6.1 | P2 | done | S |
| [ETH-335](adventurer-ai/ETH-335-zone-wait-intent.md) | Distinguish Scout zone waits from ordinary stair gathering | adventurer-ai | M6.1 | P2 | done | S |
| [ETH-388](adventurer-ai/ETH-388-delve-waits-for-far-rester.md) | Stop a Delve party waiting at the stairs for a member who rests far away | adventurer-ai | M6.1 | P3 | done | S |
| [ETH-436](adventurer-ai/ETH-436-two-threat-flee-flip.md) | Stop a fleeing adventurer switching between two threats | adventurer-ai | M6.1 | P3 | done | S |
| [ETH-336](adventurer-ai/ETH-336-zone-caster-response.md) | Align Under fire and Rush the caster with damaging zone casters | adventurer-ai | M6.1 | P2 | done | S |
| [ETH-372](combat-items/ETH-372-untrained-speed-bonus.md) | Decide whether an untrained wearer keeps an item's full Speed bonus | combat-items | M6.1 | P3 | done | S |
| [ETH-457](adventurer-ai/ETH-457-guard-front-detour-skirmisher-reach.md) | Align Guard the front mid-detour unseen-ally continuation with GUARD_HOLD_REACH | adventurer-ai | M6.1 | P3 | done | S |
| [ETH-373](adventurer-ai/ETH-373-flee-cycle-stale-floor.md) | Clear or tag the flee cycle's blocked tile when the floor changes | adventurer-ai | M6.1 | P3 | done | S |
| [ETH-389](adventurer-ai/ETH-389-delve-loot-and-stairs-flip.md) | Stop Delve going back and forth between loot and the stairs | adventurer-ai | M6.1 | P3 | done | S |
| [ETH-474](bestiary/ETH-474-hexspitting-keeps-own-spells.md) | Let a Hexspitting monster keep using its own support spells | bestiary | M6.1 | P2 | done | S |
| [ETH-464](ETH-464-m61-closing-summary.md) | M6.1 closing summary - what was fixed and what changed in play | none | M6.1 | P3 | done | S |
| [ETH-461](combat-items/ETH-461-more-unique-legendaries.md) | More unique-effect legendaries for the Old Delve and Underfold | combat-items | M6.2 | P2 | done | M |
| [ETH-462](quests/ETH-462-more-bounty-objective-types.md) | Expand bounty board and found bounty objective types | quests | M6.2 | P2 | done | M |
| [ETH-463](combat-items/ETH-463-tempting-cursed-items.md) | Tempting cursed items and artifacts with trade-off effects | combat-items | M6.2 | P3 | done | M |
| [ETH-466](adventurer-ai/ETH-466-guard-front-explore-threat-flip.md) | Stop a Tank going back and forth between Guard the front and exploring | adventurer-ai | M6.2 | P2 | done | S |
| [ETH-469](adventurer-ai/ETH-469-escort-helpers-endless-swap.md) | Stop two helpers swapping places forever on the way back to a stranded ally | adventurer-ai | M6.2 | P2 | done | S |
| [ETH-467](adventurer-ai/ETH-467-tank-zone-bounce-against-support.md) | Stop a hurt Tank going back and forth to a zone when the foe ahead is a support | adventurer-ai | M6.2 | P3 | done | S |
| [ETH-468](adventurer-ai/ETH-468-tank-fire-bounce-beyond-hold-reach.md) | Stop a Tank bouncing between Guard the front and Explore short of a damaging zone beyond GUARD_HOLD_REACH | adventurer-ai | M6.2 | P3 | done | S |
| [ETH-472](adventurer-ai/ETH-472-rush-and-retreat-swap-loop.md) | Stop members rushing a caster and members retreating from swapping places | adventurer-ai | M6.2 | P3 | done | S |
| [ETH-473](adventurer-ai/ETH-473-fountain-and-stairs-flip.md) | Stop Delve going back and forth between a fountain and the stairs | adventurer-ai | M6.2 | P3 | done | S |
| [ETH-465](map-renderer/ETH-465-unseen-resist-and-shield-callouts.md) | Hide resist and shield callouts for events out of the party's sight | map-renderer | M6.2 | P3 | done | S |
| [ETH-475](ETH-475-m62-closing-summary.md) | M6.2 closing summary - what was added, what was fixed and what changed in play | none | M6.2 | P3 | done | S |

## Wave history

Kept as written at the time, so "current", "next" and "below" refer to those dates.

### M5 to M5.5.1

**M5.5 (The Underfold), done, planned 2026-12-14; Wave 1 done (#256, #257, #258); Wave 2 done 2026-12-15 on `m55-wave-2` (#260, #261, #262, #263); Wave 3 done 2026-12-15 on `m55-wave-3` (#266, #267); Wave 4 done 2026-12-15 on `m55-wave-4` (#269, #270); Wave 5 done 2026-12-16 on `m55-wave-5` (#272, #273, #274); Wave 6 done 2026-12-16 on `m55-wave-6` (#276, #277); Wave 7 done 2026-12-16 on `m55-wave-7` (#279, #280); Wave 8 done 2026-12-16 on `m55-wave-8` (#283, #284, #285; ETH-324 dropped); Wave 9 done 2026-12-17 on `m55-wave-9` (#287, #288, #289, #290; three builders at once, Nate); Wave 10 done 2026-12-17 on `m55-wave-10` (#292, #293); Wave 11 done 2026-12-17 on `m55-wave-11` (#296). Wave 12 done 2026-12-18 on `m55-wave-12` (#298). Wave 13 done 2026-12-21 (#308 for the Old Delve; #309 for the Underfold).** M5.4.1 is finished and merged into `main` (its branches were deleted on 2026-12-14). Nate assigned Waves 11 and 12 to Codex on 2026-12-17. Claude retains the other planned waves, following [the wave workflow](WORKFLOW.md). Gemini reviews 1 or 2 PRs a week where it can; see the review plan below. M5 (Foes and loot) is done, including its capstone, ETH-166. M5 gave monsters the ability engine, split dungeons into strata (themed bands of 3-4 floors, each ending in a themed mini-boss), and added monster families, uniques, elites, affixes and artifacts, food buffs and sleeping monsters.

**Gemini** is at its weekly limit, so the plan uses Claude's lanes only. Small items marked (G) suit Gemini if it frees up.

**Claude's lanes** (two Sonnet items at a time), in waves (Nate, 2026-12-08; replanned the same day when ETH-042 was split). Each wave's items branch from and merge into its wave branch (`m5-wave-N`), which then goes to `main` in one PR:
1. ETH-228 monster abilities on the ability engine, and ETH-045 affixes and artifacts. Fill-in: ETH-156 (G). Done.
2. ETH-229 dungeon strata, and ETH-042 families and the new monster actions. Fill-in: ETH-155 (G). Done.
3. ETH-235 The Weeping Outworks, and ETH-236 The Lampless Galleries. Done. (ETH-109 moved to Wave 5: it needs ETH-041.)
4. ETH-237 The Buried Vigil, and ETH-054 food buffs. Fill-ins: ETH-150 (G), ETH-239 sim spawn counts. Done.
5. ETH-041 uniques as the three mini-bosses, and ETH-097 sleeping monsters and stealth. ETH-109 follows ETH-041. Fill-ins: ETH-243 separate loot RNG stream, ETH-130. Done.
6. ETH-052 elites and better loot, and ETH-238 boss flag and rally tactic (after ETH-041). Fill-in: ETH-153 party-scaled surge. Done.

M5's items are all done. Its balance capstone, ETH-166, moved to the very end of M5.* (Nate, 2026-12-09): one pass after M5.1 and M5.5 that balances the Old Delve and the second dungeon together (ETH-233 was merged into it). Next come M5.1 and then M5.5, planned in their own waves.

**M5.1 (started 2026-12-09)** is one wave on the branch `m51-wave-1`: ETH-215 equip from the pack without possessing, and ETH-216 shared inventory. Both are specced at once; ETH-216 is built on ETH-215's command path, so it builds after ETH-215 merges into the wave branch. Nate added the two follow-ups to M5.1 the same day: ETH-244 Use orders (after ETH-215, in its lane) and ETH-245 the party stash (after ETH-216), then ETH-246 Throw orders. **M5.1 finished 2026-12-10:** ETH-215, 216, 244, 245 and 246 are done; ETH-247 (flasks in the stash) moved to later (Nate, 2026-12-10). M5.4 and M5.4.1 precede M5.5.

**M5.4 waves (Nate, 2026-12-11)** on m54. Codex implements all five items. Nate arranges independent review by Claude or Gemini. Use separate item branches, worktrees and PRs targeting m54. Follow [the wave workflow](WORKFLOW.md) for spec approval, independent review and a context reset after each wave.

1. ETH-257 Give stack weight and ETH-258 combat noise wake checks. Done 2026-12-12 (#234 and #233).
2. ETH-256 oversized queued transfers and ETH-259 lethal spell group wake. Done 2026-12-12 (#235 and #236).
3. ETH-260 throw-order hints. Done 2026-12-12 (#237). The shared-stack follow-up merged into m54 in #239. M5.4 merged into main in #238.

**M5.4.1 (Merge review follow-ups)** runs on `m541` (updated 2026-12-13 with the urgent post-M3 review fixes `ETH-272`–`ETH-278` and `ETH-282`). `main` (`8499337`, including `#238`'s final `e91a855` commit and `ETH-272`–`ETH-291`, `Next ID: ETH-292`) merged into `m541` at the Wave 2 → Wave 3 context reset. Follow the [wave workflow](WORKFLOW.md) for Nate's spec approval, independent review, and a context reset after each wave.

1. ETH-261 ground-zone alerts and wake events (done in #240) and ETH-262 damage-over-time kill credit (done in #241).
2. ETH-263 saved talent edits (done in #242) and ETH-264 possessed area previews (done in #243).
3. ETH-272 stash-backed Trophies wipe validation (done in #245) and ETH-273 clamp party vitals on aura loss (done in #244).
4. ETH-278 Barbed monster kill attribution (done in #246) and ETH-276 Throw Order targeting and cross-floor Give at the next stairs (done in #247).
5. ETH-282 clear `ai.possessed` on death before `Call Back` revival (done in #248) and ETH-275 stash identify secrecy & `equipStash` `chosen` swap matching (done in #249).
6. ETH-265 queued gives after a participant dies (done in #251) and ETH-277 sleeper flask wakes & excluding sleepers from awake monster supports (done in #252).
7. ETH-274 Rally on bosses standoff tracking, multi-boss splits & rule priority (done in #254) and ETH-270 live & end-of-run damage and healing breakdowns (done in #253).

**M5.5 waves (Nate, 2026-12-10; lanes 2026-12-14)**, each wave on the branch `m55-wave-N` (Wave 1's branch was recreated fresh from `main` on 2026-12-14) and merged to `main` in one PR. The dungeon is **The Underfold** (7 strata, 21 to 25 floors). Claude owns the planned lanes except Waves 11 and 12, assigned to Codex by Nate on 2026-12-17.

Wave 1's Codex-lane items were handed to Claude on 2026-12-14 when Codex hit its limit. Wave 1 is done: ETH-230 (#256), ETH-232 (#257) and ETH-254 (#258).

Waves 3 onward were replanned on 2026-12-15 so that each wave's two items build in parallel (Nate); the replan adds Waves 9 and 10.

| Wave | Lane A (Claude) | Lane B (Claude) | Needs from earlier waves |
|---|---|---|---|
| 1 (done) | ETH-230 the Underfold skeleton | ETH-232 caves (built by Codex), then fill-in ETH-254 boss and elite marks and the Greek glyph pool | nothing |
| 2 (done) | ETH-249 deep water and the swimmer tag, then ETH-313 flooded halls generation | ETH-250 fortress and wide halls, then fill-in ETH-295 difficulty preview | ETH-295: ETH-230 (W1). ETH-249, 313 and 250 need nothing from Wave 1 |
| 3 (done) | ETH-140 The Salt Catacombs (confirmed size M at spec, no split) | ETH-314 the Floodborn | ETH-140: ETH-230, 254 (W1), ETH-250 (W2). ETH-314: ETH-230 (W1), ETH-249 (W2) |
| 4 (done) | ETH-251 The Petrified Grove | ETH-315 deep Underfold monsters | ETH-251: ETH-232 (W1), ETH-140 (W3). ETH-315: only ETH-230 (W1) |
| 5 (done) | ETH-252 The Black Fathoms | ETH-137 The Drowned Cisterns; lane C: ETH-320 the flee and rush loop against kiters (added 2026-12-16, Nate) | ETH-252: ETH-313 (W2), ETH-314 (W3), ETH-251 (W4). ETH-137: ETH-254 (W1), ETH-313 (W2), ETH-314 (W3). ETH-320: nothing |
| 6 (done) | ETH-253 The Hollow Court | ETH-138 The Mycelial Warren | ETH-253: ETH-250 (W2), ETH-252 (W5). ETH-138: ETH-230, 232, 254 (W1) |
| 7 (done) | ETH-319 remembered items drop enchantments (pickup loop bug, size S) | ETH-323 the censer `act.leave_zone` stall (size M after Q3 b) | nothing |
| 8 (done) | ETH-322 the per-floor net while rules keep firing | ~~ETH-324 the seed 6 Hollow Court stall~~ (dropped 2026-12-16: seed 6 wins on 026636c), so ETH-321 the bestiary per-band minimum (from Wave 11); lane C: ETH-328 the damaging-zone leave stall (size S, added 2026-12-16, Nate) | ETH-322: ETH-320 (W5). ETH-324: ETH-253 (W6). ETH-328: ETH-323 (W7) |
| 9 (done) | ETH-248 long-run close-out (final measurements after ETH-329 merges) | ETH-294 dungeon-exclusive unique gear; lane C: ETH-329 the harness step budget, then ETH-330 stuck events by rule (harness-only, size S each, added 2026-12-16, Nate; 248, 294 and 329 build at once, 2026-12-17) | ETH-248, ETH-294: ETH-253 (W6). ETH-329, ETH-330: nothing |
| 10 (done) | ETH-139 The Ash Kilns | ETH-210 Guild Hall Tier III | ETH-139: ETH-230, 254 (W1), ETH-250 (W2). ETH-210: only ETH-230 (W1) |
| 11 (done) | free (ETH-321 moved to Wave 8 when ETH-324 was dropped) | Codex: ETH-326 casters on Danger 1 to 3 floors (done in #296) | nothing |
| 12 (done) | Codex: ETH-331 speed effects, censer recovery and melee pursuit (done in [#298](https://github.com/nk3668/ethuathia/pull/298)) | free | ETH-323 (W7) |
| 13 (done) | ETH-166 the M5.* capstone, balancing the Old Delve and the Underfold together | ETH-350 Mistcaller Damage role | ETH-166 follows the earlier M5.5 waves. ETH-350 follows ETH-198, ETH-204 and ETH-349. |

**Replan 2026-12-16 (Nate):** the stall and loop fixes (ETH-319, 323, 322, 324) move ahead of ETH-248 so the long-run measurements and the capstone run on a dungeon without known loops; ETH-321 and ETH-322 must be done before ETH-166 is pulled in. Still two items in parallel per wave. If ETH-324 finds the seed 6 cap gone once ETH-253 lands, it is dropped and ETH-321 takes its Wave 8 lane.

**Starting a wave before the previous one finishes:**
- The critical chain is ETH-140 → ETH-251 → ETH-252 → ETH-253 → ETH-248 and ETH-294 → ETH-166, so Waves 3 to 6 and Wave 9 can't overlap on it.
- If a wave starts before the previous wave merges to main, cut its `m55-wave-N` from the previous wave branch, not from main, and merge the wave PRs to main in order.
- No item in a wave depends on another item in the same wave, and a lane never takes a second item mid-wave: no mini-waves inside a wave (Nate, 2026-12-15).
- Two items per wave is the plan, not a cap. If an item splits at spec time, its parts stay in the same wave side by side, so a wave may hold three or more items (Nate, 2026-12-15). A part that needs another part goes to the next wave instead; for ETH-140 that also moves ETH-251 back a wave.
- ETH-315 (Wave 4) runs beside ETH-251, so its spec must not pull the Grove's monsters forward: shared deep wanderers, or ETH-252/253 monsters only.
- ETH-138, 139, 210, 319, 321, 322, 323 and 324 have no chain role (ETH-324 still needs ETH-253, ETH-322 needs ETH-320). Any of them may move into an earlier wave only by replacing that wave's off-chain item, never as a third item.
- Watch the shared hot spots when lanes or waves overlap: `STATE_VERSION` bumps (rebase and keep both migrations), the bestiary count bounds in `bestiary.test.ts`, the Underfold `DungeonDef` strata list (every stratum item edits it) and INDEX.md rows. In Wave 5, ETH-252 and ETH-137 both add flooded strata and swimmers to the Underfold `DungeonDef` and the bestiary bounds: merge one, rebase the other.

**Peer-review priority** (see [WORKFLOW.md](WORKFLOW.md#peer-review-priority); set 2026-12-14, recheck each against its diff when the PR opens):
- Wave 1: ETH-230 High (new engine hooks, turn caps; Nate waived peer review, merged #256), ETH-232 High (shared generation and encounter room types; Claude reviewed Codex's #257), ETH-254 Medium (the map reads a new snapshot field, elite and boss rank; check it leaks nothing hidden).
- Wave 2: ETH-249 High (movement cost, pathing, fleeing), ETH-313 High (generation with a new terrain, connectivity), ETH-250 Low (floor-type data on existing steps), ETH-295 High (a difficulty preview risks leaking the hidden depth).
- Wave 3: ETH-140 High (the first deep encounter profile, a new status, size L), ETH-314 High (swimmer movement for monsters).
- Wave 4: ETH-251 Medium (regenerates until burned), ETH-315 Medium (set at spec; #270).
- Wave 5: ETH-252 Medium (fear on a new family), ETH-137 Medium, ETH-320 High (adventurer AI flee logic; may move Old Delve hashes).
- Wave 6: ETH-253 High (the relic floor and the walk out), ETH-138 Medium (strata on the established pattern).
- Wave 7: ETH-319 Medium (small, but it changes what the AI picks up everywhere), ETH-323 High (adventurer AI zone escape; may move Old Delve hashes).
- Wave 8: ETH-322 High (a baseline AI safety net above combat rules), ~~ETH-324~~ (dropped 2026-12-16: seed 6 wins on 026636c), ETH-321 Low (moved from Wave 11; #284), ETH-328 High (AI zone escape, like ETH-323).
- Wave 9: ETH-248 Low (reclassified from High: harness report columns and docs only, no sim change; #290), ETH-294 High (loot tables and the loot RNG stream), ETH-329 Low and ETH-330 Low (harness-only).
- Wave 10: ETH-139 High (raised from Medium for shared `Trigger.whileGroupAlive` and `applyStatus`; #293), ETH-210 High (contract `dungeon` field, Guild Hall tier quest, profile data).
- Wave 11: ETH-326 High (changes spawning and the Old Delve on purpose; ETH-321 moved to Wave 8, #284). Nate waived peer review on 2026-12-17 and authorized merge after self-review (#296).
- Wave 12: ETH-331 High (pursuit AI, status visibility, control metrics and seeded outcomes). Merged in #298 after Nate's confirmation on 2026-12-18.
- Wave 13: ETH-166 High (balance and economy; merged in #308 for Old Delve with Nate's waiver on 2026-12-21, and #309 for Underfold on 2026-12-21), ETH-350 High (combat MP recovery; merged in #308).

**M5.5.1 – [M5.5 merge review](M5.5-REVIEW.md)** (2026-12-17). The review covers Waves 1–10 through `b9199e5`, including the deferred list below and ETH-254’s browser checks. (As of 2026-12-17, Waves 11–13 remained on the M5.5 plan and the other 13 findings were unclaimed ideas. By 2026-12-21, Waves 11–13 had all merged, all four M5.5.1 P1s were done, and those 13 ideas had moved to M5.6 or M6.1; ETH-321 merged in Wave 8 in #284, not Wave 11.)

**M5.5.1 P1 waves (Nate, 2026-12-18).** Wave 1 is complete on `m551-wave-1`. Nate authorized promotion to `main` after Codex review ahead of ETH-166. M5.5 Wave 13 remains separate. Wave 2 is complete on `m551-wave-2`. Nate waived independent review of both items and the combined PR and authorized promotion before ETH-166. All four P1 fixes are complete; the 13 remaining P2/P3 ideas moved to M6.1 on 2026-12-21 (Nate), leaving M5.5.1 complete.

| Wave | First item and peer priority | Second item and peer priority |
|---|---|---|
| 1 (done, `m551-wave-1` from `46dc595`) | ETH-338 High (locked Codex information, [#302](https://github.com/nk3668/ethuathia/pull/302)) | ETH-334 High (saved AI rules, [#301](https://github.com/nk3668/ethuathia/pull/301)) |
| 2 (done, `m551-wave-2` from `294c176`) | ETH-332 High (revival pathfinding, [#304](https://github.com/nk3668/ethuathia/pull/304)) | ETH-333 High (flight AI and memory, [#305](https://github.com/nk3668/ethuathia/pull/305)) |

**M5.5 peer reviews deferred at merge** (historical record of waivers and pre-merge findings)
- ETH-230 the Underfold skeleton, [#256](https://github.com/nk3668/ethuathia/pull/256) (High). Nate waived peer review on 2026-12-14 (Codex hit its usage limit).
- ETH-254 boss and elite marks and the Greek glyphs, [#258](https://github.com/nk3668/ethuathia/pull/258) (Medium). Nate waived peer review on 2026-12-14; its browser and color-blindness checks completed on 2026-12-17 in [M5.5-REVIEW.md](M5.5-REVIEW.md).
- ETH-295 the difficulty preview, [#262](https://github.com/nk3668/ethuathia/pull/262) (High). A fresh-context Claude reviewer reviewed it before merge (findings fixed in 861f62e); Nate waived the outside review, 2026-12-15.
- ETH-313 flooded halls generation, [#263](https://github.com/nk3668/ethuathia/pull/263) (High). A fresh-context Claude reviewer reviewed it before merge (findings fixed in ef03cb6); Gemini started a review but hit its limit before commenting, and Nate waived the outside review, 2026-12-15.
- ETH-140 the Salt Catacombs, [#266](https://github.com/nk3668/ethuathia/pull/266) (High). A fresh-context Claude reviewer reviewed it before merge (nothing important; six minors fixed in 1dd264b); Nate waived the outside review, 2026-12-15.
- ETH-314 the Floodborn, [#267](https://github.com/nk3668/ethuathia/pull/267) (High). A fresh-context Claude reviewer reviewed it before merge (two important findings, surge Deepmaws in the Cisterns and surge swimmers in water, plus minors, all fixed); Nate waived the outside review, 2026-12-15.
- ETH-251 the Petrified Grove, [#269](https://github.com/nk3668/ethuathia/pull/269) (Medium). A fresh-context Claude reviewer reviewed it before merge (one important finding, Casters/Ranged focus missing zone casters, plus minors, all fixed in 7a8df51 and ed3a1d2); Nate waived the outside review, 2026-12-15.
- ETH-315 the Deepkin, deep Underfold monsters, [#270](https://github.com/nk3668/ethuathia/pull/270) (Medium). A fresh-context Claude reviewer reviewed it before merge (nothing important; minors including the Lamp-eater → Wickhound rename, fixed in 7558ee2); Nate waived the outside review, 2026-12-15.
- ETH-137 the Drowned Cisterns, [#272](https://github.com/nk3668/ethuathia/pull/272) (Medium). A fresh-context Claude reviewer reviewed it before merge. It found nothing important; the minors (fallback guards outside the post box, the module-level shortfall list moved to `FloorPlan.notes`, silent shortfall gaps, weak tests) were fixed in bb424f2. Nate waived the outside review on 2026-12-16.
- ETH-320 the flee and rush loop against kiters, [#273](https://github.com/nk3668/ethuathia/pull/273) (High). A fresh-context Claude reviewer reviewed it before merge. It found one important issue, futile foes still feeding the flight and causing a stuck storm against swarms, plus minors; all were fixed in 21a2439. Nate waived the outside review on 2026-12-16.
- ETH-252 the Black Fathoms, [#274](https://github.com/nk3668/ethuathia/pull/274) (Medium). A fresh-context Claude reviewer reviewed it before merge. It found one important issue (Drowning dread wasted on Resolved adventurers) plus minor ones, all fixed in 2d3e75f. Nate waived the outside review on 2026-12-16.
- ETH-253 the Hollow Court, [#276](https://github.com/nk3668/ethuathia/pull/276) (High). A fresh-context Claude reviewer reviewed it before merge. It found nothing important; five minor points (the Rite's status list, a stall test that could not fail, Rite and stun test gaps, `isCleanseAbility` scope) were fixed in 0f13fb8. Nate waived the outside review on 2026-12-16. Review `act.absolve_ally` and the relic floor first.
- ETH-138 the Mycelial Warren, [#277](https://github.com/nk3668/ethuathia/pull/277) (Medium). A fresh-context Claude reviewer reviewed it before merge. It found nothing important; the minors (cloud scope wording and a point-blank test, a refresh test, a shared hint, the page's "Draws on" list) were fixed in 1a10090. Nate waived the outside review on 2026-12-16.
- ETH-319 remembered items drop enchantments (pickup loop), [#279](https://github.com/nk3668/ethuathia/pull/279) (Medium). A fresh-context Claude reviewer reviewed it before merge. It found nothing important; two nits (the trace naming a remembered target by its def, an old-save test that did not check the entry refreshes) were fixed in 1bb01e1. Nate waived the outside review on 2026-12-16 (standing go-ahead for Wave 7: merge once verified, review later).
- ETH-323 the censer-smoke leave-zone stall, [#280](https://github.com/nk3668/ethuathia/pull/280) (High). A fresh-context Claude reviewer reviewed it before merge. It found five important issues in the zone-owner hunt (ranked above `act.attack_adjacent` and over the player's Range pick, a blocked-corridor wait that never gave up, a step-out counter that broke the `zoneDodge` invariant on damaging zones, a chase that outlived the zone, no respect for Fall back) plus minors; all were fixed in 176fdb8 and 96c23be. Nate waived the outside review on 2026-12-16 (standing go-ahead for Wave 7). Review `act.hunt_zone_owner` and `zoneStatusOnly` first.
- ETH-322 the per-floor net while rules keep firing, [#283](https://github.com/nk3668/ethuathia/pull/283) (High). A fresh-context Claude reviewer reviewed it before merge. It found three important issues (the return-trip budget counted from the first visit, Fall back could descend, a per-adventurer hurt grace that could strand a fighter) plus minors; all were fixed in 0e478df and c91f087. Nate accepted the T0 hash moves (metrics identical) and waived the outside review on 2026-12-16 (standing go-ahead for Wave 8). Review `floorNetWay` and `floorNetGrace` first.
- ETH-321 the bestiary per-floor drawable minimum, [#284](https://github.com/nk3668/ethuathia/pull/284) (Low). The orchestrator reviewed the small diff (a test plus one Salt Catacombs ecology line, added on Nate's word). Nate waived the outside review on 2026-12-16 (standing go-ahead for Wave 8).
- ETH-328 the damaging-zone leave stall, [#285](https://github.com/nk3668/ethuathia/pull/285) (High). A fresh-context Claude reviewer reviewed it before merge. It found three important issues (two zone owners defeating the 12-wait give-up, a hold count shared across zones, a queued ally flagged stuck) plus minors; all were fixed in e7c64b8. Nate waived the outside review on 2026-12-16 (standing go-ahead for Wave 8). Review `zoneHold` and `walksThroughZone` first.
- ETH-248 the Underfold long-run close-out, [#290](https://github.com/nk3668/ethuathia/pull/290) (Low, harness report columns and docs only; no sim change). A fresh-context Claude reviewer reviewed it before merge (nothing important in the code; two report claims and five minors fixed in 6a84d43). T0 hashes identical. Merged on Nate's Wave 9 standing go-ahead, 2026-12-17.
- ETH-294 dungeon-exclusive unique gear, [#287](https://github.com/nk3668/ethuathia/pull/287) (High). A fresh-context Claude reviewer reviewed it before merge. It found nothing important; five minors (route-fork siblings, rare-unique drops naming an exclusive, a Codex window wording, a deep-floor test, a shared-drop-floor note) and the nits were fixed in d83b9a6. Nate accepted the 17 Old Delve T0 hash moves (carrier hits) and waived the outside review on 2026-12-17 (standing go-ahead for Wave 9). Review `rollExclusive` and `exclusiveDropFloor` first.
- ETH-329 the harness step budget, [#288](https://github.com/nk3668/ethuathia/pull/288) (Low, harness-only). A fresh-context Claude reviewer reviewed it before merge. It found one important issue (an explicit `--cap` equal to the default extended on the ref side of `--compare`) plus minors (stair bounces counted as progress, the window text, "party turns" wording); all were fixed in e7d3856. T0 hashes identical. Merged on Nate's Wave 9 standing go-ahead, 2026-12-17. Review `FloorProgress` and `simArgv` first.
- ETH-330 stuck events by rule, [#289](https://github.com/nk3668/ethuathia/pull/289) (Low, harness-only). A fresh-context Claude reviewer reviewed it before merge. It found no identity or determinism problems, one spec gap (the sweeps ignored the flag) and four minors (rule keys tied to the baseline index, the old-base note wording, the futile-flee text unpinned, a real-run test with no stuck events); all were fixed in 0218b46. T0 hashes identical. Merged on Nate's Wave 9 standing go-ahead, 2026-12-17. Review `StuckRecorder` and `formatStuckComparison` first.
- ETH-210 Guild Hall Tier III, The Far Muster and the contract `dungeon` field, [#292](https://github.com/nk3668/ethuathia/pull/292) (High). A fresh-context Claude reviewer reviewed it before merge. It found nothing important. Seven minors and nits were fixed in 4d8198f, together with Nate's habit cap raise to 4: the gate tooltip while the Underfold is locked, a run-config check for a contract taken into another dungeon, grant-effect tests, the panel's dungeon pick, the offer note, test names and item text. T0 hashes identical. Merged on Nate's Wave 10 standing go-ahead, 2026-12-17. Review `orderFloor`, `availableContracts`/`chosenContracts` and `checkRunConfig` first.
- ETH-139 the Ash Kilns, [#293](https://github.com/nk3668/ethuathia/pull/293) (High, up from Medium for the shared `Trigger.whileGroupAlive` and `applyStatus` changes). A fresh-context Claude reviewer reviewed it before merge. It found one important issue: the Codex condition was in the item renderer, not the monster one, so Orsolt read as always Stoked. The minors were the out-of-sight Stoked log giving the boss away, a faction check on feeding flues, and wording. All were fixed in 6183e4b. T0 hashes identical. Merged on Nate's Wave 10 standing go-ahead, 2026-12-17. Review `groupMateAlive`, `quietRefresh` and `unseenBuff` first.

**Review plan without Codex** (2026-12-14). Lanes can't cross-review, because both are Claude's. Gemini (1 or 2 reviews a week) takes the High items in the order below. A High or Medium item that Gemini can't reach gets a fresh-context Claude reviewer agent, with no part in building it, before Nate's go-ahead. Nate records that as a waiver of peer review, and the item joins the deferred list above. Low items merge on Claude's verification. From 2026-12-15 Gemini is out too, so every High or Medium item gets a fresh-context Claude reviewer and Nate's waiver.

**Gemini's reviews this week** (superseded 2026-12-15: Gemini is out; Nate expects 1 or 2 in M5.5, 2026-12-14): spend the first on ETH-249 deep water (Wave 2), because every flooded floor, the Floodborn and the Fathoms build on its movement and pathing rules. Spend a second on ETH-313 flooded generation, or on the deferred #256 if ETH-313 isn't ready.

Sizing (Nate, 2026-12-14): ETH-249 split into ETH-249 (terrain) and ETH-313 (generation), and gained ETH-314 (three native water monsters); ETH-252 confirmed M (`status.feared` already exists); ETH-251 and ETH-253 stay as they are (`idea` until their specs confirm M); ETH-140 splits during its spec if needed. ETH-255 (more layout families) is later. ETH-210 moved from Wave 6 to Wave 5 so the second lane isn't idle while ETH-251 builds (2026-12-14); after the 2026-12-15 replan it is in Wave 8.

**M5.5 additions and the M5.5/M5.6 split (Nate and Claude, 2026-12-14).** The waves above include them. M5.5 keeps two of the new items:
- ETH-295 the difficulty preview (needs only ETH-230): done in Wave 2.
- ETH-294 dungeon-exclusive unique gear (needs ETH-253): Wave 9 (Wave 7 before the 2026-12-16 replan), beside ETH-248.
ETH-166 now depends on both. All M5.5 `depends_on` fields were reviewed on 2026-12-14; only ETH-166 changed.

**Dependencies to watch:**
- ETH-228 comes first: ETH-041, ETH-042 and ETH-052 build monsters from its abilities.
- ETH-042 and ETH-229 → the three stratum items (ETH-235, ETH-236, ETH-237) → ETH-041 (each mini-boss leads its stratum's monsters) → ETH-052. ETH-045 → ETH-052 (better loot table).
- The M5 design page (`docs/design/m5-foes.html`) was approved by Nate on 2026-12-08: re-theme two bolt casters, Hewn Halls for all three strata in M5, the three mini-boss shapes, and ETH-042 split into a foundation and one item per stratum.

### M5.6 Waves 1 to 18

Fixes moved in from M6.1 (Nate, 2026-12-21), to finish before M6. First ETH-353 (deep helms, gloves and boots), ETH-354 (hidden depth leak) and ETH-352 (faster sims). Then ETH-356, ETH-357, ETH-358, ETH-355, ETH-344, ETH-337, ETH-342, ETH-361 (unidentified evasion gear, filed 2026-12-21) and ETH-359. ETH-360 (the 200-seed checks left over from ETH-166) follows them. The ones that affect balance or measurement must land before ETH-299. Wave 1, on `m56-wave-1`: ETH-354 (#310) and ETH-353 (#311), done. Wave 2, on `m56-wave-2` (Nate, 2026-12-21): ETH-361 (#313) and ETH-337 (#314), done. It filed ETH-362, ETH-363 and ETH-364, not placed in a wave. Wave 3, on `m56-wave-3` (Nate, 2026-12-21): ETH-352 (#316), done. Wave 4, on `m56-wave-4` (Nate, 2026-12-21): ETH-356 (#318) and ETH-357 (#319), done. Wave 5, on `m56-wave-5` (Nate, 2026-12-21): ETH-344 (#321) and ETH-358 (#322), done. Wave 6, on `m56-wave-6` (Nate, 2026-12-22): ETH-342 (#324) and ETH-355 (#325), done. ETH-365 (#327) and ETH-366 (#328), found during the wave and added to it (Nate, 2026-12-22), done. Wave 7, on `m56-wave-7` (Nate, 2026-12-22): ETH-359 (#330) and ETH-362 (#331), done. Wave 8, on `m56-wave-8` (Nate, 2026-12-22): ETH-370 (#335), ETH-371 (#333) and ETH-363 (#334), done. Wave 9, on `m56-wave-9` (Nate, 2026-12-22): ETH-364 with ETH-280 (#337), ETH-369 with ETH-288 (#338), ETH-367 (#339) and ETH-368 (#340), done. It filed ETH-372 to ETH-375 in M6.1. Wave 10, on `m56-wave-10` (Nate, 2026-12-22): ETH-292 (#343), ETH-293 (#344) and ETH-116 (#345), done. ETH-360 was descoped to `later` the same day. Wave 11, on `m56-wave-11` (Nate, 2026-12-22): ETH-302 (#348) and ETH-300 (#349), done. Nate waived the outside review of both item PRs; each had a fresh-context Claude review. The merged wave passed 4,178 tests. Wave 12, on `m56-wave-12` (Nate, 2026-12-22): ETH-301 (#351) and ETH-303 (#352), done and checked together in the browser. It filed ETH-379, not placed in a wave. Wave 13, on `m56-wave-13` (Nate, 2026-12-22): ETH-190 (#354) and ETH-376 (#355), done and checked together in the browser. It filed ETH-380 to ETH-382, not placed in a wave. Wave 14, on `m56-wave-14` (Nate, 2026-12-22): ETH-383 (#357) first, then ETH-304 (#358) and ETH-305 (#359) side by side, done and checked together in the browser. The first two section types are live, with the Cartographer. Nate waived the outside review of the item PRs; each had a fresh-context Claude review. Merged to `main` in #360 on 2026-12-23, also without an outside review (Nate). Wave 15, on `m56-wave-15` (Nate, 2026-12-23): ETH-387 (#361) first, then ETH-306 (#362), ETH-382 (#363) and ETH-307 (#364) side by side, done and checked together in the browser, which led to one map fix (#365). Nate waived the outside review of the item PRs; each had a fresh-context Claude review. The merged wave passed 4,610 tests. It filed ETH-388 to ETH-391, not placed in a wave. Nate let Claude merge the wave to `main`. Wave 16, on `m56-wave-16` (Nate, 2026-12-23): ETH-380 (#369), ETH-381 (#367) and ETH-308 (#370), done. Nate waived the outside review of its item PRs. It filed ETH-392, ETH-393 and ETH-394; Nate added ETH-392 to the wave PR (#371), done. Wave 17, on `m56-wave-17` (Nate, 2026-12-24): ETH-379 (#387), ETH-312 (#385) and ETH-311 (#386), done and checked together in the browser. All seven section types are live. Nate waived the outside review of the item PRs; each had a fresh-context Claude review, and the one of ETH-311 found a blocker (adventurers burned to death standing on vents), fixed and rechecked. The merged wave passed 5,047 tests. It filed ETH-403 (Wave 18), and ETH-404 and ETH-405, not placed in a wave. Wave 18, on `m56-wave-18` (Nate, 2026-12-24): ETH-403 (#389), ETH-406 (#390), ETH-385 (#391), ETH-386 (#392) and ETH-296 (#393), done. ETH-406 was split from ETH-296 at spec time: each section type now has its own 40% chance per run. Nate waived the outside review of the item PRs; each had a fresh-context Claude review. The merged wave passed 5,069 tests. ETH-296 has the measurements for ETH-299 and the problems it found.

**M5.6 closed 2026-12-24 (Nate).** ETH-407, the endless-run fix, merged after Wave 18 (#396). Wave 19, the balance capstone ETH-299, was not run and is now `later`. The six open M5.6 follow-ups (ETH-388 to ETH-391, ETH-393, ETH-394) moved to M6.1.

### M5.6 UI waves

Nate's approved UI ideas, built after ETH-384 and before Wave 17. Wave UI-1, on `m56-ui-wave-1` (Nate, 2026-12-23): ETH-396 (#373) and ETH-395 (#374), done. It filed ETH-400 and ETH-401, which Nate added to Wave UI-2.

Wave UI-2, on `m56-ui-wave-2` (Nate, 2026-12-23): ETH-401 (#379), ETH-398 (#377), ETH-400 (#380), ETH-397 (#376) and ETH-399 (#378), done. Nate had them merged into the wave branch together, then had Gemini review #381, the wave PR to `main`. Gemini covered ETH-399 only; its three findings were fixed (2026-12-24), and it was merged on Nate's go-ahead. The other four had no outside review.

Wave UI-3, on `m56-ui-wave-3` (Nate, 2026-12-23): ETH-402 (#382) and ETH-227 (#383), done. Merged into the wave branch on the go-ahead from Nate, with no outside review on record. The merged wave passed 4,896 tests. ETH-394 was widened to the 1400-wide top bar overlap. This was the last UI wave; Wave 17 is next.

**M5.7 closed 2026-12-25 (Nate)**, with the milestone review ETH-424 (#417) in place of a balance pass.

**M5.7 – Route forks** (Nate moved them out of M5.6 on 2026-12-22): the design is [approved](../docs/design/m57-route-forks.html) (ETH-377, Nate, 2026-12-24) and built in the six waves below. No sim run in it goes over 20 seeds: its balance capstone, ETH-378, is on hold and moved to `later` (Nate, 2026-12-25). The milestone ends with a milestone review instead, then M6.

| M5.7 wave | Items | Peer review |
|---|---|---|
| 1 (done, #400 and #401) | ETH-297 the fork itself, off in live runs | High |
| 2 (done, #403 and #404) | ETH-413 route types and signs, ETH-414 the Chandlery | Medium, Medium |
| 3 (done, #408 and #407) | ETH-298 route preferences (turns on the Old Delve fork), ETH-415 the Rime Larders | High, Medium |
| 4 (done, #411, #412 and #410) | ETH-416 the Pale Orchard (turns on the Underfold forks), ETH-417 scouting, ETH-418 click-to-choose | High, Medium, High |
| 5 (done, #414 and #415) | ETH-420 flee and rush loop, ETH-421 Guard the front loop (found in wave 3) | High, High |
| 6 (done, #417) | ETH-424 the milestone review | Low |

Decisions: Chart Fragments come only from the deep Underfold and from bonus sections; each section type has a 40% chance per run (Nate, live since ETH-406); the party stance decides whether the AI enters a section; the Grove keepers aren't creatures until ETH-310 (M6). No third dungeon is scheduled here.

**M6 closed 2026-12-28 (Nate)**, with the milestone review ETH-428 (#448) in place of a balance pass.

**M6 wave plan** (Nate, 2026-12-25). The milestone ends with a review deck instead of a balance pass: ETH-167 moved to `later`. Each item's spec still needs Nate's approval before it is built.

| M6 wave | Items | Peer review |
|---|---|---|
| 1 (built, #419 and #420) | ETH-026 slay a named foe, ETH-067 four more Omens | High (AI goals, generation), High (reward values, AI under a turn limit); one review, on the wave PR (Nate) |
| 2 (built, #423 and #424) | ETH-027 Gather and Delve, ETH-046 traps and searching | High (AI, item placement), High (pathing, hidden state); one review, on the wave PR (Nate) |
| 3 (built, #427, #428 and #429) | ETH-029 bounty board, ETH-129 Unquiet Halls Omen, ETH-431 contract items drop when their bearer falls | High (rewards, profile data), High (reward values, respawns), High (AI goals, contract completion); one review by Codex, after the merge of #430 (Nate) |
| 4 (built, #431 and #432) | ETH-031 how strongly the party chases quest targets, ETH-053 Ravenous | High (AI rules), High (reward values); one review by Codex on #433, re-review of the fixes waived (Nate) |
| 5 (built, #435 and #436) | ETH-030 bounty encounters, ETH-325 spore beds | High (AI errand, rewards, hidden state), High (movement cost, pathing); one review by Codex on #437, re-review of the fixes waived (Nate) |
| 6 (built, #438 and #439) | ETH-226 decision prompts, ETH-351 unique legendaries | High (commands, run state), High (saved charges, gear AI). Codex reviewed [#440](https://github.com/nk3668/ethuathia/pull/440) and rechecked the fixes. |
| 7 (built, #441) | ETH-310 Grove keepers. ETH-225 is on hold in draft #443. | High (factions, targeting, pathing and saves). Nate waived independent review for [#444](https://github.com/nk3668/ethuathia/pull/444). |
| 8 (done, #445, #446, #447) | ETH-141 contract and exploration rewards, ETH-105 cursed modifiers | High for both. Gemini reviewed ETH-141 on [#447](https://github.com/nk3668/ethuathia/pull/447) (fixes applied); Nate waived re-review of the fixes and independent review for ETH-105. |
| 9 (done, #448) | ETH-428 the milestone review | Low |

The [ETH-141 #445](https://github.com/nk3668/ethuathia/pull/445) Underfold sample earned 6,992 Renown/hour against the 7,000 target. ETH-225 is on hold and moved to `later`. ETH-432, scaling Reach guards apart from the floor (#426), was built outside the waves.

### M6.1

**M6.1 closed 2026-12-30 (Nate)**, with a [written summary](M6.1-SUMMARY.md) (ETH-464).

**M6.1 plan** (Nate, 2026-12-28): 37 follow-ups, then a closing summary. Claude takes at most two items a wave and Codex one. Gemini builds two larger sets as swarms.

**Spec** marks an item whose spec needs Nate's approval before it is built. For the others Nate approved the acceptance criteria as written, and a new design question goes back to Nate.

| M6.1 wave | Claude | Codex | Peer review |
|---|---|---|---|
| 1 (done, [#461](https://github.com/nk3668/ethuathia/pull/461), [#454](https://github.com/nk3668/ethuathia/pull/454) and [#450](https://github.com/nk3668/ethuathia/pull/450)) | ETH-443 Guard the front detours, ETH-345 unseen buffs | ETH-442 Husk nurse as a caster | High (AI rules), High (hidden state), High (AI rules) |
| 2 (done, [#474](https://github.com/nk3668/ethuathia/pull/474), [#467](https://github.com/nk3668/ethuathia/pull/467) and [#469](https://github.com/nk3668/ethuathia/pull/469)) | ETH-445 Hold the front, ETH-375 split `equipment.ts` | ETH-444 freezing under caster fire | High (AI rules), Medium (no behavior change), High (AI rules) |
| 3 (done, [#487](https://github.com/nk3668/ethuathia/pull/487), [#485](https://github.com/nk3668/ethuathia/pull/485) and [#486](https://github.com/nk3668/ethuathia/pull/486)) | ETH-426 Tank relieves a fleeing ally, ETH-374 endless swap check | ETH-425 keep fleeing other foes | High for all three (AI rules) |
| 4 (done, [#491](https://github.com/nk3668/ethuathia/pull/491), [#490](https://github.com/nk3668/ethuathia/pull/490) and [#489](https://github.com/nk3668/ethuathia/pull/489)) | ETH-335 Scout zone waits, ETH-388 Delve waits for a far rester | ETH-436 fleeing flips between two threats | High for all three (AI rules) |
| 5 (done, [#494](https://github.com/nk3668/ethuathia/pull/494), [#493](https://github.com/nk3668/ethuathia/pull/493) and [#495](https://github.com/nk3668/ethuathia/pull/495)) | ETH-457 detour reach, ETH-372 untrained Speed bonus (**Spec**) | ETH-336 zone casters and Under fire (**Spec**) | High (AI rules), High (balance, gear AI), High (AI rules) |
| 6 (done, [#497](https://github.com/nk3668/ethuathia/pull/497) and [#498](https://github.com/nk3668/ethuathia/pull/498)) | ETH-389 Delve loot and stairs flip (**Spec**) | ETH-373 flee memory from the old floor | High (AI rules), High (AI memory, saves) |
| 7 (done, [#500](https://github.com/nk3668/ethuathia/pull/500) and [#501](https://github.com/nk3668/ethuathia/pull/501)) | ETH-464 closing summary, ETH-474 Hexspitting monsters keep their own spells (**Spec**) | none | Low, High (AI rules; waived by Nate, read by a fresh reviewer) |

| Gemini swarm | Items | Starts | High for peer review |
|---|---|---|---|
| A (done, [#464](https://github.com/nk3668/ethuathia/pull/464)) | ETH-440, ETH-441, ETH-343, ETH-347, ETH-447, ETH-448, ETH-339, ETH-390, ETH-394, ETH-449 | with wave 1 | ETH-441, ETH-447 (hidden state) |
| B (done, [#480](https://github.com/nk3668/ethuathia/pull/480)) | ETH-391 with ETH-438 in one PR, ETH-446, ETH-422, ETH-340, ETH-341, ETH-346, ETH-348, ETH-393, ETH-450 | after swarm A and wave 1 are on `m61` | ETH-391 and ETH-438, ETH-446, ETH-422 (hidden state) |

M6.1 rules, on top of the wave rules below:
- The milestone branch is `m61`. Waves use `m61-wave-N`; the swarms use `m61-swarm-a` and `m61-swarm-b`. Each goes to `m61` in one PR, and a swarm doesn't hold up the waves. `m61` goes to `main` once, after ETH-464 (Nate, 2026-12-28).
- [Who checks what](WORKFLOW.md#who-checks-what) sets who runs each check.
- Every swarm item has its own worktree, branch and PR into the swarm branch, except ETH-391 and ETH-438, which share one. If ten at once is too many, build ETH-440 and ETH-441 first.
- From wave 3 on, every wave PR and swarm PR is peer-reviewed before it merges into `m61` (Nate, 2026-12-29): see [Wave and swarm PRs](WORKFLOW.md#wave-and-swarm-prs). Item PRs still merge into their wave or swarm branch without one.
- **Peer reviews waived** (Nate, 2026-12-30): the follow-up fixes to ETH-345 and ETH-443 ([#466](https://github.com/nk3668/ethuathia/pull/466)), ETH-440 and ETH-448 ([#465](https://github.com/nk3668/ethuathia/pull/465)), and ETH-391 and ETH-422 ([#481](https://github.com/nk3668/ethuathia/pull/481)).
- Claude keeps to `tacticRoles.ts` and the rule order in `ai/engine.ts`, and Codex to `threat.ts` and `roles.ts`, one item of each chain per wave. ETH-444 comes before ETH-425, which would make its freeze worse.
- AI items report stuck events, deaths and depth before and after in both dungeons.

Swarm A merged into `m61` on 2026-12-29 in [#464](https://github.com/nk3668/ethuathia/pull/464). It closed ETH-440, ETH-441, ETH-343, ETH-347, ETH-447, ETH-448, ETH-339, ETH-390, ETH-394 and ETH-449.

Swarm B merged into `m61` on 2026-12-29 in [#480](https://github.com/nk3668/ethuathia/pull/480). It closed ETH-391, ETH-438, ETH-446, ETH-422, ETH-340, ETH-341, ETH-346, ETH-348, ETH-393 and ETH-450.

Wave 2 closed on 2026-12-29: ETH-445 ([#474](https://github.com/nk3668/ethuathia/pull/474)), ETH-375 ([#467](https://github.com/nk3668/ethuathia/pull/467)) and ETH-444 ([#469](https://github.com/nk3668/ethuathia/pull/469), Codex). The wave check on ca0ca4b7 passed typecheck, lint and 6,661 tests. Peer reviews of ETH-444 and ETH-445 are owed. Filed ETH-467 (`later`). Next is wave 3: ETH-426 (its spec needs Nate's approval), ETH-374 and ETH-425 (Codex).

Wave 3 closed on 2026-12-29: ETH-426 ([#487](https://github.com/nk3668/ethuathia/pull/487)), ETH-374 ([#485](https://github.com/nk3668/ethuathia/pull/485)) and ETH-425 ([#486](https://github.com/nk3668/ethuathia/pull/486), Codex), wave PR [#488](https://github.com/nk3668/ethuathia/pull/488). The wave check on bb4cb870 passed typecheck, lint and 6,716/6,717 sharded tests (`test/tools/forks.test.ts` timed out at 20 s under load and passed 10/10 alone in 14 s). Peer-reviewed by Gemini on [#488](https://github.com/nk3668/ethuathia/pull/488#issuecomment-8208631263) with no blockers. Filed ETH-469, ETH-470 and ETH-471 (`later`). Next is wave 4: ETH-335, ETH-388 (**Spec**) and ETH-436 (Codex).

Wave 4 closed on 2026-12-30: ETH-335 ([#491](https://github.com/nk3668/ethuathia/pull/491)), ETH-388 ([#490](https://github.com/nk3668/ethuathia/pull/490)) and ETH-436 ([#489](https://github.com/nk3668/ethuathia/pull/489), Codex), wave PR [#492](https://github.com/nk3668/ethuathia/pull/492). The wave check on ab8c8252 passed typecheck, lint and 6,734 tests. Gemini's review ([#492](https://github.com/nk3668/ethuathia/pull/492#issuecomment-8224261192)) found ETH-335 and ETH-388 clean and one High problem in ETH-436, fixed in 107cc2f4. Claude's recheck ([#492](https://github.com/nk3668/ethuathia/pull/492#issuecomment-8226275102)) found two problems in that fix, corrected in 05fe0fa1, where typecheck, lint and 6,737 tests pass. Gemini then reviewed 05fe0fa1; Nate reported it and approved the merge (the review is not posted on the PR). The party-of-4 runs and the browser check were not repeated after the review fixes. Next is wave 5: ETH-457, ETH-372 (**Spec**) and ETH-336 (Codex, **Spec**).

Wave 5 closed on 2026-12-30: ETH-457 ([#494](https://github.com/nk3668/ethuathia/pull/494)), ETH-372 ([#493](https://github.com/nk3668/ethuathia/pull/493)) and ETH-336 ([#495](https://github.com/nk3668/ethuathia/pull/495), Codex), wave PR [#496](https://github.com/nk3668/ethuathia/pull/496). The wave check on 0b2e1bc0 passed typecheck, lint, content validation and 6,771 tests. Gemini approved it ([#496](https://github.com/nk3668/ethuathia/pull/496#issuecomment-8234232954)) with no blockers and two small suggestions, both done in 06164c54 (one comment, one test), where typecheck, lint and 6,772 tests pass. With four Tanks in the Old Delve, ETH-457 took deaths from 18 to 26 over 20 seeds; Gemini traced the 12 in the three wiped runs and none came from the new rule. No simulation or browser check was run on the final combination. Filed ETH-472 (`later`). Next is wave 6: ETH-389 (**Spec**) and ETH-373 (Codex).

Wave 6 closed on 2026-12-30: ETH-389 ([#497](https://github.com/nk3668/ethuathia/pull/497)) and ETH-373 ([#498](https://github.com/nk3668/ethuathia/pull/498), Codex), wave PR [#499](https://github.com/nk3668/ethuathia/pull/499). The wave check on eb8f7643 passed typecheck, lint and 6,784 tests. Gemini's review ([#499](https://github.com/nk3668/ethuathia/pull/499#issuecomment-8238638643)) found ETH-373 clean and one blocker in ETH-389: a hurt Delve adventurer could go back and forth between a fountain and the stairs beside loot 4 steps away. It was fixed in 681cb1c4 by giving Delve its own first rule for picking up loot; typecheck, lint and 6,790 tests pass there. Gemini approved the fix ([#499](https://github.com/nk3668/ethuathia/pull/499#issuecomment-8240639185)). Delve with a party of 4 in the Underfold still has more stuck events than before the wave (16 to 27 over 20 seeds), not all traced. Filed ETH-473 (`later`).

Wave 7 closed on 2026-12-30: ETH-474 ([#501](https://github.com/nk3668/ethuathia/pull/501)) and ETH-464, wave PR [#500](https://github.com/nk3668/ethuathia/pull/500). Typecheck, lint and 6,798 tests passed on 2b138324, whose code is the same as the wave's. Nate waived the peer review; a fresh Claude reviewer read ETH-474, and its four small findings were fixed. Next is `m61` to `main`, then M6.2.

### M6.2

**M6.2 closed 2027-01-01 (Nate)**, with a [written summary](M6.2-SUMMARY.md) (ETH-475).

**M6.2 plan** (Nate, 2026-12-30): three content items, seven fixes for problems left from M6.1, then a closing summary.

**Spec** marks an item whose spec needs Nate's approval before it is built. For the others Nate approved the acceptance criteria as written, and a new design question goes back to Nate.

| M6.2 wave | Claude | Codex | Peer review |
|---|---|---|---|
| 1 (done, [#511](https://github.com/nk3668/ethuathia/pull/511)) | ETH-466 with ETH-467 and ETH-468 in one PR, Tank back-and-forth; ETH-461 legendaries (**Spec**) | ETH-469 escort swap loop; ETH-462 bounty objectives (**Spec**) | High for all: AI rules, gear AI, AI rules, rewards |
| 2 (done, [#515](https://github.com/nk3668/ethuathia/pull/515)) | none | ETH-463 cursed items (**Spec**) | High (gear AI) |
| 3 (done, [#516](https://github.com/nk3668/ethuathia/pull/516)) | ETH-475 closing summary | none | Low (waived by Nate) |

| Gemini swarm | Items | Starts | Peer review |
|---|---|---|---|
| A (done, [#513](https://github.com/nk3668/ethuathia/pull/513)) | ETH-465 unseen callouts, ETH-472 rush and retreat swaps (**Spec**), ETH-473 fountain and stairs (**Spec**) | with wave 1 | High for all: ETH-465 (hidden state), the others (AI rules) |

Wave 1 closed on 2027-01-01: ETH-461 (#508), ETH-466 with ETH-467 and ETH-468 (#509), ETH-462 (#504, Codex) and ETH-469 (#510, Codex), wave PR [#511](https://github.com/nk3668/ethuathia/pull/511). Claude and Codex reviewed each other's items, with no blockers. Typecheck, lint and 6,928 tests passed on c5e93287; only backlog records changed after it. ETH-476 to ETH-479 were filed for later.

The swarm closed on 2027-01-01: ETH-465 (#505), ETH-472 (#507) and ETH-473 (#512), swarm PR [#513](https://github.com/nk3668/ethuathia/pull/513). Gemini built them and Claude took over for the review fixes. Codex reviewed it, asked for one ETH-473 change and [approved the fix](https://github.com/nk3668/ethuathia/pull/513#issuecomment-8287693176). Typecheck, lint and 6,955 tests passed on e46842a5, with wave 1 merged in; only backlog records changed after it. ETH-480 was filed for later.

Wave 2 closed on 2027-01-01: ETH-463 (#514, Codex), wave PR [#515](https://github.com/nk3668/ethuathia/pull/515). Claude reviewed it and asked for changes, Nate decided that the AI never cleanses a bargain the player ticked "Keep for the run", and Claude [approved the fixes](https://github.com/nk3668/ethuathia/pull/515#issuecomment-8294526510). Typecheck, lint and 6,982 tests passed on fb41f8fc; only backlog records changed after it.

M6.2 rules, on top of the wave rules below:
- The milestone branch is `m62`, cut from `main` once this plan is merged. Waves use `m62-wave-N` and the swarm uses `m62-swarm-a`. `m62` goes to `main` once, after ETH-475.
- Codex reviews Claude's and Gemini's work, and Claude reviews Codex's.
- In wave 1 and the swarm, Claude keeps to `tacticRoles.ts` and `frontFirst.ts`, Codex to `escort.ts`, and Gemini to `navigate.ts`, `stanceRules.ts` and the rule order in `ai/engine.ts`. If an item turns out to need another lane's file, tell Nate before changing it.
- For an AI rule that needs a spec, measure it in ordinary runs before asking Nate to approve it. AI items report stuck events, deaths and depth before and after in both dungeons.
- ETH-471 (Tank relief against casters) went back to `later`.
- ETH-470 (swap onto a fire vent) was taken out of the swarm and went back to `later` (Nate, 2027-01-01): every version tried caused something worse.

Wave 3 closed on 2027-01-01: ETH-475, wave PR [#516](https://github.com/nk3668/ethuathia/pull/516). Nate waived the peer review and approved the summary, which is also the go-ahead for `m62` to `main`. Typecheck, lint, content validation and 6,982 tests passed on the code of c618464a; only backlog and docs changed after it. ETH-481 was filed for later. Next is M7.
