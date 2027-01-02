# Ethuathia architecture

The technical design for the game described in [`GAME-DESIGN.md`](GAME-DESIGN.md). The look of the
game is in [`VISUAL-DESIGN.md`](VISUAL-DESIGN.md).

Two goals shape everything here:

- **Extensible:** adding a monster, Omen, rule condition, upgrade or floor type should be a
  data entry, not a code change.
- **Reuse:** a small set of shared building blocks (§2) is built once and used by every feature.

Type sketches in this document show intent. Exact names and fields are settled in the backlog
item that builds each piece.

---

## Contracts

The rules every feature item follows, so that many items can be built in parallel without
editing the same files (ETH-055). Read this section before starting an item; the numbered
sections below explain each system in depth. The gates every PR passes are in
[§11 Invariants and gates](#11-invariants-and-gates).

### Domain modules

Sim feature code lives in a **domain**, a folder under `src/sim/`:

| Domain | Folder | Owns | Built by |
|---|---|---|---|
| core | `src/sim/core*.ts`, `state.ts`, `ai/`, `gen/` | turns, movement, doors, perception, the AI engine, the AI trace | M0 |
| stats | `src/sim/stats/` | stat ids, `getStat`, bundles on actors, statuses, attributes, XP | ETH-057, ETH-033, ETH-034 |
| floors | `src/sim/floors/` | dungeon depth, stairs, lazily built floors, descending | ETH-058 |
| combat | `src/sim/combat/` | monsters as actors, attacks, damage, death | ETH-060, ETH-040 |
| items | `src/sim/items/` | items, inventory, equipment, enchantment, identification | ETH-061, ETH-043, ETH-044 |
| quests | `src/sim/quests/` | contracts, bounties, the return trip | ETH-024, ETH-025 |
| run | `src/sim/run/` | run end, run trackers, at-risk rewards | ETH-062 |
| prompts | `src/sim/prompts/` | decision prompts and their answers ("Decision prompts") | ETH-226 |

The core domain has no folder: its definitions are `coreEvents.ts`, `coreActions.ts`,
`coreCommands.ts`, the top-level fields of `RunState`, the core conditions and rule actions in
`ai/` and the room steps in `gen/`. A new domain is rare; it is one row in `DomainTypes`
(`domain.ts`), one in `DOMAINS` (`domains.ts`), one `extends` entry each on `Entity` and
`RunConfig` (`state.ts`), and one log-text file.

**What a domain's `index.ts` exports** (the six folders start with this template, all empty):

```ts
import { registerInvariant } from '../invariants';

export type CombatEvent = { type: 'attacked'; actor: EntityId; target: EntityId; damage: number } | …;
export type CombatRequest = { id: 'attack'; dir: Pos } | …;          // action requests
export type CombatCommand = never;                                   // UI commands, if any
export interface CombatState { … }      // slice at state.domains.combat (plain data)
export interface CombatSnapshot { … }   // slice at snapshot.domains.combat (plain data)
export interface CombatParts { monster?: MonsterPart }   // optional Entity parts
export interface CombatConfig { … }     // optional RunConfig fields
export interface CombatTypes { event: CombatEvent; request: CombatRequest; command: CombatCommand;
                               state: CombatState; snapshot: CombatSnapshot }

export const COMBAT_ACTIONS: ActionRecord<CombatRequest> = { attack: { … } };  // exhaustive
export const COMBAT_COMMANDS: CommandRecord<CombatCommand> = {};
export function initCombat(config: RunConfig): CombatState { … }
export function combatSnapshot(ctx: SnapshotCtx): CombatSnapshot { … }

registerInvariant('combat.hpRange', (state) => …);   // §11.1: namespaced, at import time

export const COMBAT_DOMAIN: SimDomain<CombatTypes> = {
  actions: COMBAT_ACTIONS, commands: COMBAT_COMMANDS, init: initCombat, snapshot: combatSnapshot,
  conditions: [COND_ENEMY_ADJACENT],   // → CONDITIONS
  ruleActions: [ACT_ATTACK_NEAREST],   // → RULE_ACTIONS
  genSteps: [GEN_POPULATE],            // → GEN_STEPS
  trackers: [KILLS_TRACKER],           // → RUN_TRACKERS (RunTracker<S>, below)
};
```

Split it into more files as it grows (`combat/actions.ts`, `combat/rules.ts`, …) and re-export
from `index.ts`. `src/sim/index.ts` re-exports every domain with `export *`, so new exports
need no edit there.

**The root files only compose**, one line per domain, and feature items don't edit them:

| Root | Composes |
|---|---|
| `domain.ts` | `DomainTypes`, the table of every domain's `<Domain>Types`; `SimDomain`, `SnapshotCtx`, `RunTracker` |
| `events.ts` | `SimEventBody = CoreEvent \| DomainTypes[DomainKey]['event']` |
| `actions.ts` | `ActionRequest` the same way; `ActionDef`, `ActionRecord` and the pipeline (`parseRequest`, `validateAction`, `performAction`) |
| `commands.ts` | `Command` the same way; `CommandDef`, `CommandRecord` and `applyCommand` |
| `state.ts` | `RunState.domains` (`DomainStates`); `Entity extends <Domain>Parts…`; `RunConfig extends <Domain>Config…` |
| `snapshot.ts` | `Snapshot.domains` (`DomainSnapshots`) |
| `domains.ts` | the hub: `DOMAINS` in domain order; `ACTIONS` and `COMMANDS`; fills `CONDITIONS`, `RULE_ACTIONS`, `GEN_STEPS`; `RUN_TRACKERS`; `initDomains`, `domainSnapshots` |
| `registries.ts` | the empty code registries the hub fills |

Rules:

- **State:** a domain's run-wide state goes in its slice (`state.domains.items`), never in a new
  top-level `RunState` field. Per-entity state goes in an optional part declared in its
  `<Domain>Parts`; two domains declaring the same part name fail to compile. Slices and parts
  are plain data (§3.1), and each slice gets invariants (§11.1).
- **Config:** new `RunConfig` fields go in `<Domain>Config` and are optional, so tests and older
  configs need no change. `init` builds the slice from the config and returns fresh data.
- **Snapshot:** a domain's snapshot builder returns fresh plain data sharing nothing with the
  state. Per-member data (statuses, inventory) goes in its slice keyed by entity id, not in
  `PartyMemberView`. UI tests that hand-build a `Snapshot` take `domains` from
  `fixtureDomains()` (`test/ui/fixtures.ts`), so they survive new snapshot fields.
- **Exhaustive at compile time:** `ActionRecord<R>` and `CommandRecord<C>` need exactly one
  definition per request id or command type, and `LogTextRecord<E>` one formatter per event
  type. Since every root union is built from the domain unions and each domain record is
  exhaustive over its own, `ACTIONS`, `COMMANDS` and the log's `LOG_TEXT` are exhaustive too.
- **Ids are global:** action ids, command types and event types must not repeat across domains
  (the hub throws on a duplicate action, command or tracker). Registry ids are namespaced:
  `cond.*`, `act.*`, `gen.*`; invariants `<domain>.*`; trackers e.g. `track.kills`.
- **Load order (determinism and import cycles):** `src/sim/index.ts` loads `domains.ts` first.
  The hub is the only module whose load-time code reads the domains, so registration order is
  the fixed order of `DOMAINS` (core lists first), never the order modules happened to load.
  A domain module must therefore **never import `domains.ts` or `index.ts`**, and never read
  `ACTIONS`, `COMMANDS` or a registry at load time (looking things up inside a function is fine:
  `RULE_ACTIONS.get(id)` from `registries.ts`). It may import values from leaf modules: `core`,
  `content`, `state`, `entities`, `perception`, `goalMap`, `fov`, `floorText`, `coreActions`
  (`isStep`, `stepBlocker`), `registries`, `invariants`, `ai/types`, `ai/navigate`, `gen/*`, and
  the pipeline functions in `actions.ts` and `commands.ts`. Outside the sim, import only from
  `src/sim/index.ts`.

### Where new things go

| To add… | Put it in |
|---|---|
| An event | the domain's `<Domain>Event` union, plus its wording in `ui/shell/logText/<domain>.ts` |
| An action | the domain's `<Domain>Request` union and `<DOMAIN>_ACTIONS` record |
| A decision prompt | several places, listed under "Decision prompts" |
| A command | the domain's `<Domain>Command` union and `<DOMAIN>_COMMANDS` record |
| Run-wide state | the domain's `<Domain>State` and `init<Domain>`, plus invariants; bump `STATE_VERSION` |
| An entity part | the domain's `<Domain>Parts`, plus invariants; bump `STATE_VERSION` |
| A run setting | the domain's `<Domain>Config` (optional field) |
| UI data | the domain's `<Domain>Snapshot` and its builder |
| A rule condition / rule action | `defineCondition` / `defineRuleAction` in the domain, listed in its `conditions` / `ruleActions` (§4) |
| A generation step | `defineGenStep` in the domain, listed in `genSteps`; a floor type names it in content (§3.6) |
| A change to every floor plan (a contract's relic) | a `FloorPlanHook` in the domain's `floorPlanHooks` ("Contracts in the run") |
| A run tracker | a `RunTracker<S>` listed in the domain's `trackers` |
| A Codex discovery | one line in the domain's `discoveries` map: event type → content ids and marks (see "Codex discoveries") |
| A notable moment (a log highlight, a run summary moment) | a `defineChronicleKind` in the domain's `chronicleKinds` and one line in its `chronicle` map, plus wording in the domain's `<DOMAIN>_MOMENT_TEXT` (see "Run chronicle") |
| A Codex view of a content kind | a renderer file `src/ui/codex/renderers/<kind>.tsx` (§8.5) |
| Data kept between runs | a profile slice in `src/meta/slices/`, one line in `PROFILE_SLICES` (see "Profile slices") |
| An invariant | `registerInvariant('<domain>.name', …)` in the domain module (§11.1) |
| A stat derivation (attributes, level) | a `StatProvider` in the domain's `statProviders` (Contracts, "Stats") |
| Bundles from a new place (gear) | a `BundleSource` in the domain's `bundleSources` |
| Something that changes the whole run (an Omen, a blessing, a curse, a floor event, doctrine) | a run modifier: `RunConfig.runModifiers` or `addRunModifier` ("Run-wide modifiers (ETH-115)") |
| A trigger kind | a `TriggerKindDef` in the domain's `triggers`, fired with `fireTrigger` |
| Work at the start or end of every actor's turn | the domain's `turnStart` / `turnEnd` hook |
| An effect kind | `Effect` and `effectSchema` in `content/bundles.ts`, one case in `runEffect` |
| A status | `defineStatus` in `src/content/statuses.ts` (data only) |
| Content data | the kind's file in `src/content/` (§5) |

### Log text

`ui/shell/text.ts` holds `LOG_TEXT`, a `LogTextRecord<SimEvent>` joined from one file per
domain, `ui/shell/logText/<domain>.ts` (core included). Each entry is
`{ category, routine, quiet?, text(event, nameOf) }`: `category` is the log filter, `routine`
(required on `ai` entries, not allowed on others) marks a line that only explains a choice, which
the All filter leaves out (ETH-396), `quiet` leaves the event out of the log (moves and waits), and
`text` is the sentence. An event type without an
entry fails to compile. Every new mechanic needs log text (CLAUDE.md §9), and this is where it
goes.

`logLines(events, nameOf)` turns events into `LogLine`s: it drops quiet events, shows a
`ruleFired` only when the adventurer's goal changes, and folds identical consecutive decisions
into the shown line's `repeat: { count, lastTurn }` (ETH-073, docs/VISUAL-DESIGN.md §3.3).
`{ hideRoutine: true }` (the All filter) leaves routine lines out without letting them end a count.
Filters (Highlights, later categories) apply to its output.

`logLines` is `foldLines` (which events make a line, and their counts) followed by `wordLine`
(the sentence, names and highlight). `foldLines` carries its state between batches (`LogFold`:
the lines, each adventurer's last goal and the open count) and depends on events only, never on
names or the party. So `simStore.allLog` folds each batch as it arrives, routine lines left out,
and keeps the last `LOG_LINE_BUFFER_SIZE` (500) lines, counted after folding: moves, waits and
routine decisions can't push them out (ETH-400). The log words them when it draws. Only All reads
them; the category filters run `logLines` over `events`.

**Highlights (ETH-047).** A notable moment (a boss engaged, near death, an heirloom found, a
contract complete, a level-up) is tagged on its log-text entry, not in a central list:

1. Declare the kind once in the domain's log-text file:
   `export const HIGHLIGHT_BOSS = defineHighlight({ id: 'bossEngaged', label: 'A boss is engaged', description: '…' })`.
   `id` is unique across domains (it is saved in the player's auto-pause choices, so never
   rename one); `label` and `description` are the Options text.
2. Name it on each event entry that is that moment: `{ category: 'combat', highlight: HIGHLIGHT_BOSS, text }`.
   Add `highlightWhen(event)` when only some events of the type count (damage that leaves an
   adventurer under 25% HP).
3. The event must say where it happened: it carries `floor: FloorId` and `pos: Pos`. `highlight`
   is a type error on an event without them. Clicking the line centers the map there.

`HIGHLIGHT_KINDS` (`ui/shell/text.ts`) is collected from `LOG_TEXT`, so the Options auto-pause
list picks up a new kind with no other edit. Since ETH-120 the log's Highlights filter shows the
**run chronicle** (below), not the rolling event buffer, so a new highlight also needs a
chronicle rule and moment wording; a test fails on a highlighted event type with no rule. Auto-pause choices
are all off by default and live in `uiStore.autoPause` for now. The profile has had a
`settings` slice since ETH-062; moving them there is a follow-up.

### Rule conditions, rule actions, generation steps and trackers

Each is a list on the domain's `SimDomain` (see the template). The hub registers the core lists
and then each domain's in domain order, into `CONDITIONS`, `RULE_ACTIONS` and `GEN_STEPS` (in
`registries.ts`) and `RUN_TRACKERS`, so no shared list is edited and the order is fixed. Build
conditions and rule actions with `defineCondition` / `defineRuleAction` from `ai/types.ts`, and
generation steps with `defineGenStep` from `gen/types.ts`.

**Food (ETH-054).** A meal is an item (`category: 'food'`, tag `buff`) whose `use` effects are `applyStatus` on the eater; each effect type is one status (`src/content/foodStatuses.ts`), so `applyStatus` renews a same-type buff (longer time, stronger potency) and stacks different types. `src/sim/items/foodState.ts` answers "would this meal add anything" and `foodRules.ts` holds `act.eat_best_food` and the baseline's `cond.tough_foe_sighted` pre-fight rule. The Ravenous Omen (ETH-053) is applied by `mealAsEaten` in `foodState.ts`: a potency that multiplies the meal's turns and healing (with any blessing or curse, so they round once) and a cap on its status strength. Under the Omen a meal is also not renewed while half its length or more is still to run (`mealStillFresh`), beside the scaled margin (`mealRefreshTurns`). The `use` action, the AI's valuation and refresh margins and the in-run tooltip line (`items/mealNotes.ts`, `snapshot.domains.items.mealNotes`) all read through it, so a new reader of a food's effects must too.

A run tracker is the interface from §2.4 and §6.4:

```ts
interface RunTracker<S> {
  id: string; init(): S; reduce(state: S, event: SimEvent): S;
  rewards?(state: S): RewardAmounts;   // at-risk currency this state is worth
  extras?(state: S): unknown;          // RunResult.extras[id]; default: the state itself
}
```

`reduce`, `rewards` and `extras` are pure (no randomness, no change to `state` in place). The
framework (ETH-062, `src/sim/run/trackers.ts`):

1. `createRun` starts every tracker at `init()` in `state.domains.run.trackers[id]`. An `init` that
   returns `undefined` for this config keeps no state, entry or `extras` (ETH-029, `track.bounties`).
2. At the **end of each step**, `reduceTrackers` folds that step's events, in order, into each
   tracker's state (tracker order = `RUN_TRACKERS`, domain order). A run's last step includes
   its `runEnded`. Then `rewards.atRisk` is recomputed as the sum of every tracker's
   `rewards(state)` (amounts of 0 left out). Nothing else writes it; the `run.rewardsAtRisk`
   invariant checks that.
3. **At run end `RunResult.extras[tracker.id]` gets `extras(state)`, by default the final
   state**, which is how profile slices read tracker output (the `codex` slice reads
   `extras['track.codex']`). The run domain adds `extras['run.end']`, the `RunEnd`.

A tracker may also have `afterStep(s, run)` (ETH-121): run once per step after every tracker
has folded the step's events, it derives the next state from the run itself, for trackers that
watch state rather than events (`track.requirements`). It is pure like `reduce`, and
`projectedRewards` skips it, so currency should be earned from events.

A tracker's state is plain data, part of the run state (saved with it) and must not keep
references to event objects. The base trackers are `track.depth` (depth-weighted Renown per floor
reached below the first, rounded separately and summed by `depthRenown`). New runs store the exponent 0.8, and the Underfold also stores a coefficient of 30 in `renownPerFloor`. History v12 preserves both. An absent exponent retains the original 1.3 curve. Only saves without the new coefficient can pay the old extra term past floor 12. The other trackers include `track.turns` (one Renown per `TURNS_PER_RENOWN` 50 game
turns), `track.kills` (Trophies; a placeholder until ETH-060 adds a kill event, then
`trophiesForKill(difficulty)` per kill) and `track.deaths` (who fell, from `fell` events).

### Run end (ETH-062)

All in `src/sim/run/`:

- **State:** `state.domains.run` holds `rewards.atRisk`, `trackers`, `started`, `leaving`
  (`{ turn, reason: 'ordered' | 'rule', by, announced }` once the party turns back), `fallen`
  (party ids in the order they fell) and `end` (`null` while running, then
  `RunEnd { outcome, turn, cause, depth }`). Once `end` is set, `step` returns `[]` and changes
  nothing.
- **Events:** `runStarted { party: { actor, name, classId, raceId }[], depth, floorType }` (`depth` is `number | null`, hidden as `null` until bottom floor or `FLAG_REVEAL_DEPTH`, ETH-133) is the
  first event of the first step (the Codex discovers the party's classes, races and first floor
  type from it, ETH-079);
  `turnedBack { actor | null, reason }`; `fell { actor, name, floor, pos, depth, killer }` when a
  party member's HP reaches 0 by any cause (a highlight; `killer` below); `runEnded { outcome,
  cause, depth }`, always
  a run's last event. The floors domain's stairs action emits `leftDungeon { actor, party,
  floor, pos }` when the party walks out of the first floor's up stairs, which are refused unless
  every living member is gathered there (`stairsGathering`).
- **Ending:** `step` calls `settleRun` after the commands and after every action. It notices the
  party turning back (a `retreat` command, or any `ruleFired` for `act.retreat_run`), new falls,
  `leftDungeon` (a **victory** if at least one victory check applies and all that apply are met,
  else a **retreat**) and nobody alive (a **wipe**).
- **Victory checks** are a registry like the rule registries: `SimDomain.victoryChecks`, joined
  into `VICTORY_CHECKS`. A `VictoryCheck` is `{ id, check(state) → { applies, met, detail } }`.
  Contracts add `victory.contracts` (ETH-024, "Contracts in the run"); a run without contracts
  has no check that applies, so walking out is a retreat.
- **Killer (ETH-075):** `fell.killer` is a `Killer` (`src/sim/combat/death.ts`) or `null` when
  nothing is known: `{ kind: 'monster' | 'adventurer' | 'status' | 'trap' | 'other', id, def,
  name, ranged?, bolt?, source? }`. `killerOf(state, victim, events, from)` reads it from the
  stretch of events in which the member fell: the `killed` blow (with `ranged` for a bolt), else
  the last `damaged` effect, a status naming its inflicter (`source`) from `ActiveStatus.by`.
  `deathPredicate(killer, tense)` words it ("was slain by a slate hound", "died poisoned by a
  mire toad", "fell") and `deathLine(name, killer, depth, tense)` makes the whole clause, used by
  the log line ("Mira is slain by a slate hound on floor 4."), the wipe's cause and the run
  summary. `track.deaths`' `FallenRecord` carries `killer` and `how` (the past predicate); the
  history keeps `fell.how`. It also carries `best` (ETH-068, `STATE_VERSION` 81): the most valuable
  piece the body wears by `unitValue`, starting kit aside, as `{ def, name }` (`null` for nothing but
  kit, absent if not recorded). The tracker's `afterStep` fills it from the body, and it is never in
  an event, so an unidentified item's name can't reach the log. `grammar.epitaph` words a grave
  from `how`. The run chronicle (ETH-120) reads `killer` from `fell`.
- **Result:** `runResult(state)` builds the `RunResult` (a fresh copy), with
  `extras['run.end']` (the `RunEnd`) and `extras['run.party']` (`PartyMemberRecord[]`:
  `{ actor, name, classId, raceId }` in party order, ETH-048); `runReport(state)` is
  `{ result, end }`, what the hosts hand the UI. `lost` is the wipe loss (ETH-023, "Rewards").
- **Heading out:** `cond.heading_out` holds once `leaving` is set; `act.retreat_run` climbs to
  the remembered stairs up and takes them once the floor's living members are gathered (at the
  exit, the whole party); `act.gather { dir: 'up' }` waits. `act.descend` and the down
  `act.gather` refuse while heading out.

### Combat (ETH-060)

`src/sim/combat/`: monsters, the `attack` action, damage and death.

- **Monsters** are content (`MONSTERS`, `src/content/monsters.ts`): glyph, `stats` (hp, damage,
  accuracy, evasion, armor, speed), a rule set, a depth range, a spawn weight, a `threat` value
  (Trophies per kill) and optional `sharesTile` (small folk and swarms may crowd one tile with
  others that share). `spawnMonster(state, def, floor, pos)` makes one: a monster-faction actor
  with stats, an `ai` part holding the def's rules and a `monster` part. Monsters run the same
  decision engine as adventurers, on their own rules only (no baseline); combat registers
  `cond.enemy_adjacent`, `cond.enemy_visible`, `cond.hp_below`, `act.attack_adjacent`,
  `act.approach_enemy`, `act.flee` (through the `flee` action and its Flee check, ETH-081,
  "Stats") and `act.wander`.
- **Spawning:** the `gen.monsters` step (after `gen.fountains`, so no monster stands on a feature)
  puts `spawns` in the floor plan from the dungeon stream, away from the stairs; building the
  floor makes them. `RunConfig.monsters: false` leaves them out (tests of other systems).
- **Attack:** before the hit roll, `strike` checks `guardingSource(target)` (`status.guarded`, ETH-199): if a living, non-disabled guard (`ActiveStatus.by`) stands within 1 tile and is not the attacker, the blow redirects once to that guard (`guarded { actor, actorDef, protected, protectedDef, attacker, attackerDef, floor, pos, names? }`). Hit chance is 70% + 5% per point of accuracy over evasion (5%–95%); a hit does
  1–`BASE_BLOW` plus the `damage` stat (at least 1), which armor then scales by 8 / (8 + armor) (`afterArmor`, `K = ARMOR_HALF_POINT = 8`), rounded down, minimum 1; monster bolts skip armor (`ignoreArmor`, ETH-166). It then passes through `absorbShield` (`status.warded`, emitting `shieldAbsorbed`). One draw each from the combat
  stream. Events `attacked` / `missed`; `trigger.struck` and `trigger.hit` fire after the blow only when `dealt > 0` (a blow wholly absorbed by a Ward fires neither; a partly absorbed blow fires both).
- **Strike and shots (ETH-208):** the rolls and `strike(state, actor, target, emit, options)` live in
  `combat/strike.ts` (re-exported by the index); every melee blow, monster bolt and ranged shot goes
  through it, with options `{ ranged, weapon, accuracyPenalty }` (the events carry `ranged` and the
  shot's `weapon` def). An ability that "uses the wielded weapon" calls it too. A gear type with a
  `range` (`GEAR_TYPE_INFO`: sling 4, shortbow 6) is a ranged weapon; `twoHanded` types also take
  the off hand. The `shoot` action (`combat/shoot.ts`, `{ target }`, cost 100) needs a wielded ranged
  weapon and a hostile within its range and in sight (`canSee`, so walls and doors block it and
  creatures in between don't); at an adjacent foe it is at `POINT_BLANK_PENALTY` (2) accuracy. An
  `attack` by an adventurer who wields a ranged weapon resolves as that point-blank shot. The
  baseline row `act.shoot` (after `act.attack_adjacent`) shoots a foe 2 or more tiles away picked by
  the Focus; `act.hold_range` steps back first but no longer waits when a shot is available.
  Idle tactic rules (`act.hang_back`, `act.hold_range`, `act.avoid_fight`) yield to an ability that
  fits now through the shared `canCastNow` / `hasBetterToDo` checks in `src/sim/combat/idle.ts`
  (ETH-213); a new rule or option that waits or backs away uses them too.
- **Wield by Range pick (ETH-208):** an adventurer may carry a ranged and a melee main-hand weapon
  (a class kit holds one of each; the spare is carried, kit-marked, never dropped while it is the
  other kind, never sold). `evaluateUpgrade` (`items/gearUpgrade.ts`) makes the pick's kind (ranged
  for Back line and Keep away, melee for Front line and Close support) wanted: swapping to it is an
  `equip` by `act.equip_upgrade` ("taking up the Sling (Back line)"), and any other kind is held
  back; within one kind `compareGear` decides. It never fires with a foe adjacent or a shot available
  (those rules come first). A two-handed weapon is never taken over a worn shield, nor a shield over
  one; a manual equip of a bow moves the shield to the pack. Invariant: a worn two-hander has an
  empty off hand. `kitUpgrade.ranged` is the Tier-1 version of a kit's ranged weapon.
- **Death:** a monster at 0 HP gets `died` (with its cause: the killer's def, or its latest
  harmful status) and leaves the run. A party member at 0 HP stays in the state at 0 HP, off the
  schedule and taking up no tile (`isStanding`); the run domain reports it (`fell`) and ends the
  run as a wipe when nobody is left. A blow that kills emits `killed { killer, victim, byParty,
  threat, ranged? }`, which `track.kills` turns into Trophies. `isPartyWiped(state)` agrees with the run
  domain's wipe check.
- **Recovery:** an adventurer with no enemy next to them gets 1 HP back every
  `RECOVERY_INTERVAL` turns (`recovered`, quiet in the log).
- **Snapshot:** `ActorView` carries `name`, `hp`, `maxHp`, optional `tint` (ETH-117), and optional `statuses?: StatusView[]` (omitted when empty, ETH-199; rendered in the map hover tooltip by `describeTile`) for each visible actor.
- **Roles (ETH-040):** every `MonsterDef` has a `role` (`MONSTER_ROLES`: `brute`, `skirmisher`,
  `caster`, `support`, `swarm`; Codex text in `ROLE_INFO`). The role picks the rule set
  (`ROLE_RULES`) unless the def lists its own `rules`; read the rules in force with
  `monsterRules(def)`, never `def.rules`. Role abilities (ETH-228) are ordinary
  abilities of the ability engine (ETH-037) with ids `ability.m_*` (`src/content/monsterAbilities.ts`),
  listed in `MonsterDef.abilities` (a template may add more; `monsterAbilityIds`). A caster needs
  one tagged `damage` + `ranged` (a bolt: `strike.weapon: 'natural'`, the monster's own accuracy and
  damage), a support one tagged `heal` or `buff`. Monster costs: `stats.mp` is the pool (spawns
  full, a template can add to it; `spawnMp`), a heal ability must cost MP or have a cooldown
  (`monsterCostProblems`; cooldown 0 is allowed only for `ability.m_*`), MP comes back 1 per 6 own
  turns only while no enemy is in sight (`regenMonsterMp`, `MP_INTERVAL_MONSTER`). A cast that puts a
  previously affordable heal out of reach emits `monsterSpent` only if the party can see the caster
  when it casts (`abilities/spent.ts`). `src/sim/combat/roles.ts` holds the role conditions
  (`cond.just_attacked`, from the AI memory's last intent; `cond.ally_hurt`; `cond.in_bolt_range`)
  and rule actions (`act.fall_back`, `act.cast_bolt`, `act.surround`, `act.mend_ally`,
  `act.bolster_ally`, `act.hang_back`, `act.rush_caster`), plus `readyAbility`, `visibleAllies`,
  `canSee` and `isAlly`. The three cast actions resolve through the engine's `chooseBest` and emit a `cast`
  request (`abilityUsed`, then the `attacked` / `healed` / `statusApplied` it causes; a blow carries `ranged: true`). The old
  `bolt` and `aid` actions and the `aided` event are gone. Templates (ETH-117) may change the role and abilities: read them with
  `monsterRules(def, templates)` and `abilitiesOf(actor)`. A template that changes the role puts the old rules' support
  spell rows (`SUPPORT_SPELL_ACTIONS`) ahead of the new role's rules (ETH-474). When a hurt ally is in sight but the
  healing is spent or recovering,
  `act.mend_ally` is skipped with a trace note. The adventurer baseline rushes
  a caster that has it in bolt range (`cond.in_bolt_range` → `act.rush_caster`, after
  `act.attack_adjacent`). No new state: roles add no parts or slices.
- **Encounters, Squads & Group AI (ETH-135, `src/content/squads.ts`, `combat/encounters.ts`, `combat/groupAi.ts`):**
  `gen.monsters` delegates to `populateEncounters`, allocating a Danger-scaled floor threat budget (`floorThreatBudget`, scaled by `DungeonDef.encounters?.budgetMul`) across non-arrival rooms while keeping `stairsDistance` clear and preserving OOD + depth-ramped templates (`rollOodDanger`, `templateChanceFor`). For party-size scaling (ETH-145), `populateEncounters` multiplies `floorThreatBudget` by `partySizeBudgetMul(draft.partySize, draft.partyBudgetStep)` using `PARTY_SIZE_BUDGET_STEP` (currently `0`; `ETH-080` tunes it upward toward `~0.1`) from the starting party size (`state.config.party.length`), adding headcount and packs only (never changing monster stats or templates) and surfaced in `TopBar` and the dungeon Codex renderer. `SQUAD_BLUEPRINTS` define role/tag archetypes (`minDanger`, optional inclusive `maxDanger`, `weight`, `slots`, `preferSameTag`, `patrolEligible`) with zero hardcoded monster ids. Placed squads and deterministic multi-room corridor patrols carry optional `MonsterPart` state (`groupId`, `homeRoom`, `alert { pos, untilTurn }`, `patrol { waypoints, next }`), with pure rule conditions/actions (`cond.has_alert`, `act.pursue_alert`, `act.tether_wander`, `act.patrol`) spliced by `withGroupAiRules` and hook-driven alert/patrol updates (`PURSUIT_MEMORY_TURNS = 8`) in `combatTurnStart` and `strike`. Invariants `combat.groups` and `combat.patrols` verify group/room/alert/waypoint validity.
- **Sleeping monsters and stealth (ETH-097, `combat/sleep.ts`, `sleepRules.ts`, `wake.ts`):** `MonsterPart.asleep` marks a room group (never patrols, out-of-depth, `handPlaced` or `restless` defs) put to sleep by `assignSleepers` at the end of `populateEncounters`, on its own stream (`sleep/<floor>`) so `sleepChance` 0 (`DungeonEncounterProfile.sleepChance`, default `DEFAULT_SLEEP_CHANCE`) leaves every other draw as it was. A sleeper's rule list starts with `cond.asleep -> act.sleep`, `hostilesOnFloor` skips it (it is no enemy until it wakes), and `wakeUp` clears the flag and rule for it and its whole group. The combat stream supplies proximity and noise rolls for eligible sleepers through `sleepTurn` (each party member within 6 tiles rolls `wakeChance(distance, stealth)`, the `stealth` skill stat from Finesse plus Light-footed's `stealthBonus`) and `makeNoise` (a 25% roll per eligible sleeper within 8 tiles of a strike, non-strike cast or flask impact). Damage and landed harmful flask statuses wake the target and alert its group through `alertMonsterOnDamage`. Sleeping allies are excluded from support spells and Hang Back until they wake (ETH-277). A party blow on a sleeper always hits for `AMBUSH_DAMAGE_MUL` (2) times the damage and emits `ambushStrike`. `monsterWoke` is emitted only for a monster the party has sighted (a wake out of sight must not reveal what is there; checked by `test/sim/sleep.test.ts`). The party side: `cond.sleeper_target -> act.ambush` is both a baseline row (contract or bounty kill targets only; one only a bounty wants is also held to the bounty limits, `quests/bountyLimits.ts`) and the Ambusher habit row (any sleeper seen), `followMap` strikes a sleeper that blocks the way, and `penalizeSleepers` (a `pathPenalties` entry) makes Light-footed routes skirt sleepers it has seen. Invariant `combat.sleep`: sleepers are living, un-alerted and have the sleep rule first. A section can also place **dormant** sleepers, which only damage or a bell wakes (ETH-306, "Silent Bellfoundry"). `STATE_VERSION` 53 (no data to migrate: absent means awake).

### Codex discoveries

The Codex (ETH-065) fills in from sim events. `src/sim/run/codex.ts` defines it:

- A discovery is `{ id, mark }`: a **content id** and how it was met, `seen`, `killed` or `used`.
  `CodexDiscoveries` is `Record<content id, CodexMark[]>`, marks in `CODEX_MARKS` order without
  repeats; the run's tracker state and the profile's `codex` slice share the shape.
- Each domain says which of its events discover what in `SimDomain.discoveries`, a
  `DiscoveryRules` map typed per event type, e.g.
  `discoveries: { monsterSighted: (e) => [{ id: e.monster, mark: 'seen' }] }`. Core's map is
  `CORE_DISCOVERIES` (`coreEvents.ts`: an opened door). The hub joins them into
  `DISCOVERY_RULES` (`registries.ts`), in domain order.
- So an event that should discover something must carry the content id (not only an entity id):
  the rule sees the event alone.
- `CODEX_TRACKER` (`track.codex`, in the run domain's `trackers`) reduces events with those
  rules. The UI also runs it over every event it receives (`simStore.discoveries`), so the Codex
  shows the current run's finds before the run ends.

### Run chronicle (ETH-120)

The run's notable moments, kept for the whole run. `src/sim/run/chronicle.ts` defines it; it
works like the Codex discoveries:

- **Entry:** `ChronicleEntry = { kind, turn, floor, pos, depth, actors: EntityId[], ids: string[],
  amount?, shown? }`, plain data with no wording. `kind` is a `ChronicleKind` id, the same as the log
  highlight id when the moment is one. `floor` and `pos` are `null` only for a moment with no one
  place (the wipe's loss). `actors` puts the main entity first (the fallen, then the killer);
  `ids` are content ids (the killer's def, the item, the contract); `amount` is the number the
  moment is about (level reached, HP left, item value, share lost in percent).
- **Shown name (ETH-369):** `shown?: ShownName` is how the monster the entry is about was named
  (the sighted or slain one, a near-death blow's attacker, a fallen adventurer's killer), set
  through `momentShown(def, shown)` only when it differs from the def's plain name, so plain
  monsters' entries are unchanged. It is not keyed by entity id, because a run record drops
  monster ids. The history schema keeps it (at most `MAX_SHOWN_NAME` characters); entries saved
  without it read by def (elites by def and template ids), so there is no migration.
- **Declaring moments:** a domain lists its kinds in `SimDomain.chronicleKinds`
  (`defineChronicleKind({ id, priority })`) and its rules in `SimDomain.chronicle`, a
  `ChronicleRules` map typed per event type (`event → ChronicleEntry | null`; build entries with
  `momentAt(kind, event, actors, ids, { depth?, amount?, shown? })`). Core's are `CORE_CHRONICLE` /
  `CORE_CHRONICLE_KINDS` (`coreEvents.ts`). The hub joins them into `CHRONICLE_KINDS` and
  `CHRONICLE_RULES` (`registries.ts`), in domain order. `chronicleEntriesOf(event)` applies them.
- **Kinds so far** (priority): `adventurerFell` 100 (`fell`, with the killer), `contractComplete`
  90, `earningsLost` 80 (chronicle only, not a log highlight: `earningsLost` now carries `depth`),
  `leveledUp` 60, `valuableFind` 40 (a pickup worth `NOTABLE_ITEM_VALUE`), `nearDeath` 30
  (`isNearDeathBlow`, `NEAR_DEATH_FRACTION` 0.25, both in `sim/combat`), `stuck` 10.
- **Tracker:** `CHRONICLE_TRACKER` (`track.chronicle`, run domain) reduces events into
  `Chronicle = { entries }`, capped at `CHRONICLE_LIMIT` (200) by `addChronicleEntry`: past the
  cap it drops the earliest entry of the lowest priority, never the run's first entry nor the
  newest. Its extras, `RunResult.extras['track.chronicle']`, are the entries. Invariant
  `run.chronicle`: known kinds, in turn order, within the cap.
- **Reading it:** `topMoments(entries, n)` picks the `n` most notable, in turn order.
  `simStore.chronicle` runs the tracker over every event the UI receives (as it does
  `discoveries`), and the log's Highlights filter shows it (`momentLines`). The run summary lists
  `momentsOf(report)` as "Moments" (`SUMMARY_MOMENTS` = `RUN_RECORD_MOMENTS` = 5), and the
  `history` slice (v4) keeps the same top entries per run as `RunRecord.moments`, with party
  members renumbered by party place (`recordMoments`).
- **Wording:** each domain's log-text file exports `<DOMAIN>_MOMENT_TEXT: MomentTextRecord`
  (`{ kind: HighlightKind, category, text(entry, nameOf) }` per kind id), joined into
  `MOMENT_TEXT` (`ui/shell/text.ts`); `momentLine(entry, seq, nameOf)` makes a `LogLine`. Tests
  fail on a chronicle kind with no wording, a highlight kind that is not a chronicle kind, or a
  highlighted log-text event type with no chronicle rule.
- **Later users:** epitaphs (ETH-068) read the fallen's last entries, ballads (ETH-103) a run's
  entries, the nemesis (ETH-101) the `adventurerFell` entry's killer, run history (ETH-048) the
  kept moments, and the time-away summary the simulated runs' entries. Add kinds rather than a
  parallel list.

### Stats

`StatId` is fixed in `src/sim/stats/statIds.ts`: `hp`, `mp` (the maxima; current HP and MP
stay on the actor part), `accuracy`, `evasion`, `damage`, `armor`, `speed`, `sight`, `carry`,
then the seven **skills** (ETH-081, `SKILL_STAT_IDS`): `identify`, `trapSpot`, `statusResist`,
`disarm`, `flee`, `stealth`, `forceDoor`. `STAT_IDS` lists them and `isStatId` checks one.

`STAT_INFO` gives each one a label, tooltip text, a `base` (sight 8, trap spotting 10, disarm
20, flee 40, all others 0), a `min` (max HP 1, all others 0), and for the skills a `max`
(`SKILL_CAP` 95; status resistance `STATUS_RESIST_CAP` 75) and `percent: true`.

**Skills (ETH-081): each attribute's second job.** Percent chances, base + attribute × per point
(rows in `ATTRIBUTE_FORMULAS`, after the original seven, which are unchanged): Identify 3 × Wits,
Trap spotting 3 × Wits, Status resistance 2 × Grit, Disarm 3 × Finesse, Flee 3 × Finesse, Force
doors 4 × Brawn. Like any stat, gear and statuses can modify them (`modifiers: [{ stat: 'disarm', … }]`).
Consumers read them with `statValue` and roll `chance(value / 100)` on their own stream:

- `statusResist` (wired): `applyStatus` checks `statusResistMode(def)` (`StatusResistMode`, ETH-199 from ETH-182) on **harmful** statuses when `resistible` is true (pass `resistible = false` for a starting status that is not an affliction, as `partyStatuses` does):
  - `'shorten'` (default): shortens turns deterministically by `resistedTurns(turns, resist)` = round(turns × resist / 100), leaving at least 1 turn; no roll (`statusApplied` carries `resisted` when any turns were shrugged off).
  - `'avoid'` (used by short control statuses — Stunned, Taunted, Feared, Rooted, Silenced): when `resist > 0`, draws once on `state.rng.combat` against `resist / 100` to shrug the status off whole, emitting `statusResisted { actor, status, chance }` (with `by` omitted) and skipping `then` immunity. `STATUS_KIND.check` rejects `resist` on helpful statuses.
- `flee` (wired): the combat `flee { dir }` action (`combat/flee.ts`), which `act.flee` uses.
  With an enemy adjacent and attributes to test, one combat-stream draw; a failure leaves the
  actor in place and spends the turn (`fleeFailed { actor, enemy, enemyDef, chance, floor, pos }`).
  Otherwise it is a plain move, so monsters flee as before.
- `identify` (ETH-044), `trapSpot` and `disarm` (ETH-046), `forceDoor` (stuck or locked doors,
  once they exist): no consumer yet.

**Reading a stat (ETH-057).** Never read a maximum, speed or sight from a field: `ActorPart` holds
only current `hp` and `mp` (plus energy, faction, queued).

- `statValue(state, entity, stat): number` for hot paths (scheduler, AI, combat rolls).
- **Stat caches (ETH-352):** three bundle sources keep what they worked out, in module `WeakMap`s
  outside `RunState`, so saves and hashes never see them. Talents are compiled once per `talents`
  object, so assign a new object instead of changing one in place. Good-fit bonuses are reused while
  the class and picks are equal. Worn gear (`gearBundleParts` without `knownOnly` or
  `skipTraining`) is reused while the item's def and property fields, the wearer's class and race and
  the weapon's scaling attributes are unchanged, so replace a property's value (a new `affixes`
  array), never change it in place. An item property that reads anything else must add it to the
  check in `wornBundleParts`. Final stat values are not cached. `test/sim/statCache.test.ts` compares
  cached and fresh stats.
- `getStat(state, entity, stat): StatResult` = `{ stat, value, raw, parts }` (`raw` is the exact total; `value` is `combatValue(stat, raw)`, the whole number combat reads, ETH-181), each part
  `{ op: 'add' | 'mul', value, source: { id, label } }` (content id and display name, e.g.
  `{ id: 'race.human', label: 'Human' }`), ready for a tooltip. `getStats` returns all nine.
  Parts that change nothing are left out. Both give the same number.
- **Formula:** raw = (sum of `add` parts) × (product of `mul` parts); value = `combatValue(stat, raw)`
  (`Math.round`ed, clamped to `STAT_INFO[stat].min`). Every display of a total uses that helper
  too, and `roundedText` words it for tooltips ("1.8, rounded to 2 in combat"). Parts come from, in order:
  1. **Stat providers** (`STAT_PROVIDERS`): `stats.base` (the entity's `stats.base[stat]`, or
     `STAT_INFO` base, labeled "Base"), then `stats.class_race` (the race's speed), then
     `stats.attributes` (ETH-033, below). Levels (ETH-034) need no provider of their own: they
     raise attributes, which this provider already reads. A new derivation is a `StatProvider`
     (`{ id, contribute(state, entity, stat, sink) }`, calling `sink(op, value, sourceId, label?)`)
     at the end of a domain's `statProviders`. They run in domain order, then list order.
  2. **Bundle sources** (`BUNDLE_SOURCES`): every active bundle's `modifiers` for that stat, scaled
     by potency (`add`: value × potency; `mul`: 1 + (value − 1) × potency). The stats domain has
     `stats.attached` (`stats.bundles`) and `stats.statuses`; the items domain has
     `items.equipped` (worn gear, ETH-043), and `stats.run` (run-wide modifiers, ETH-115) comes
     after the statuses. A new place bundles come from is a `BundleSource` (`{ id, visit(state,
     entity, visit) }`, calling `visit(bundle, sourceId, potency, label?)`) in its domain's
     `bundleSources`, so its triggers fire too. **Omens, blessings and other run-wide effects
     don't add one: they add a run modifier** ("Run-wide modifiers (ETH-115)").
- After anything that may lower a maximum, call `clampVitals(state, entity)`; the attach,
  detach, status and expiry helpers already do. `fillVitals` sets HP and MP to full.
- Entities that act carry a `stats` part (`newStatsPart(base?)`): `{ base, bundles, statuses }`.
  A monster sets its numbers in `base` (`newStatsPart({ hp: 6, speed: 120, damage: 2 })`) or
  through a provider reading its def. An actor without the part gets `STAT_INFO` bases only
  (speed 0: it never acts).
- **Attributes (ETH-033) are not stats.** They are inputs that derive these ids. There are four,
  with original names: **Brawn**, **Finesse**, **Wits** and **Grit** (`ATTRIBUTE_IDS` in
  `src/content/attributes.ts`, keys `brawn`… ; each has an `attribute.<key>` def with its name,
  three-letter `abbr` and Codex text, and the Codex shows them always). A class sets all four
  (`ClassDef.attributes`), a race adjusts some (`RaceDef.attributes`, may be negative), and the
  actor's own points sit in `stats.attributes` (optional; leveling raises it; for an actor with
  no class, e.g. a monster, it is the whole value). `attributeValue(entity, attr)` sums them;
  `getAttribute` / `getAttributes` give the parts (class, race, "Trained"/"Base").
  The `stats.attributes` provider applies **`ATTRIBUTE_FORMULAS`** (`src/sim/stats/attributes.ts`,
  the one table of tunable constants): each row adds `(attribute − from) × perPoint` to a stat,
  credited to `attribute.<key>` and labeled with name and value ("Grit 14"). Max HP = 4.5 × (Grit − 8)
  + ½ Brawn, MP = Wits, carry = 2 × Brawn; accuracy and evasion = 0.3 × (Finesse − 5), damage =
  0.2 × (Brawn − 3) (a low attribute subtracts, and the stat clamps at its minimum), armor =
  0.125 × (Grit − 14) (a row with a `min` of 0 never subtracts, so a frail class keeps its gear's
  armor; armor rounds in combat, 1 at Grit 18 and 2 at 26, ETH-182). ETH-177 priced
  them so a point of Brawn, of Finesse (through its weapon) and of Grit is worth about the same;
  ETH-182 found Grit the weakest point only for classes that already have plenty (HP has
  diminishing returns) and gave it the armor row. An entity with no adventurer part and no `stats.attributes` gets no attribute parts,
  so monsters built from `stats.base` alone are unaffected. The snapshot's
  `domains.stats.members[id].attributes` carries each `AttributeResult`.
- **XP and levels (ETH-034, ETH-110, `src/sim/stats/leveling.ts`).** An adventurer's `growth`
  part is `{ level, xp, gained }` (absent: level 1, 0 XP; only adventurers have one; `level`
  always equals `levelForXp(xp)`; `gained` is whole points ≥ 0 per attribute; invariant
  `stats.growth`). Each class has `growth` in content (`ClassDef.growth`: per attribute a
  `GrowthRoll { min, max, chance? }`). Every level-up rolls each attribute (with `chance`, a
  whole number from min to max) from `growthRng(state, actor, level)`, a seed derived from the
  run seed, the actor id and the level (`seedState(seed, 'growth/<actor>/<level>')`), so the
  roll never shifts a shared stream. The result is added to `gained`, so a save and load never
  changes it. `gained` shows as an attribute part credited to the class and labeled
  "Level L". Level L → L + 1 costs `XP_STEP` (8) × L, with **no level cap**. XP comes from
  `grantXp(state, entity, amount, reason, source, emit)`; living adventurers only. Combat's
  `killActor` calls `grantKillXp(state, killer, victim, threat, emit)`: `XP_PER_THREAT` 4 ×
  threat, shared (when a party member struck the blow) by every living member on the victim's
  floor within `KILL_SHARE_RADIUS` 6 of the killer or the victim, each getting
  `killShare(base, n)` = ceil(base × (1 + `KILL_GROUP_BONUS` 0.25 × (n − 1)) / n). The floors
  domain's stairs call `grantDepthXp` on reaching a new deepest floor (`XP_PER_DEPTH` 5 ×
  depth, to every living member). A level-up raises current HP and MP by as much as their
  maxima rose. Events: `xpGained { actor, classId, amount, xp,
  reason: 'kill' | 'depth', source }` (quiet in the log) and `leveledUp { actor, name, classId,
  level, gains, floor, pos }` (a log highlight, `leveledUp`). **For class Mastery (ETH-087) and
  the roster (ETH-068):** the `track.xp` tracker (stats domain) keeps `{ byActor: { [id]:
  { classId, xp, level } }, byClass: { [classId]: xp } }`, fallen members included, so
  `RunResult.extras['track.xp']` holds it. The snapshot's `members[id].level` is a `LevelView`
  (`{ level, xp, levelXp, nextXp }`) for the party card.
- Content names stats by id string; `checkGame` checks refs of kind `stat` against `STAT_REFS`.
  A new stat is one entry in `STAT_IDS` and `STAT_INFO`.

### Bundles, effects, triggers and statuses

The API every later item uses (ETH-057, §2.2):

- **Data** (`src/content/bundles.ts`): `Bundle = { modifiers?, effects?, triggers? }`, Zod
  `bundleSchema`, and `bundleRefs(path, bundle)` for a kind's `refs` (stat, status and trigger
  ids). Any def that carries a bundle has a `bundle` field (status, `bundle.*` defs; later items,
  food, Omens), and `bundleOf(id)` finds it. A def kind that embeds one adds `bundle: bundleSchema`
  to its schema and `bundleRefs('bundle', def.bundle)` to its `refs`.
- **Attaching:** `attachBundle(state, entity, bundleId, source?)` and
  `detachBundles(state, entity, source)`; saves keep ids only. `StatsConfig.partyBundles` attaches
  bundles to every party member at the start of a run.
- **Effects:** `runEffect(ctx, effect)` / `runEffects` with `EffectCtx = { state, emit, self,
  other?, source, potency }`. Built-in kinds: `heal`, `damage`, `applyStatus`, `ward` (ETH-199: grants `status.warded` with a potency-scaled `shield` pool for `turns`); domain-owned
  kinds (`identify`, `uncurse`, ETH-044; `arc`, ETH-351: damage to one other foe beside the event's other party) register an `EffectHandler` via `SimDomain.effectHandlers`
  (`EFFECT_HANDLERS`), avoiding circular imports with `src/sim/stats/effects.ts`. Each may say
  `to: 'other'` (default `self`). Effects on a missing or dead target do nothing. **A new kind** is
  one member of `Effect` and one option in `effectSchema` (`content/bundles.ts`), plus either a
  case in `runEffect` or an `EffectHandler` in the owning domain. The `damage` effect passes `incoming` through `absorbShield` first, then lowers HP by the remainder (never below 0, clears
  a queued action at 0) and emits `damaged`. Combat's turn hooks settle a monster left at 0 HP
  (`died`, blaming the status); a party member at 0 HP is the run domain's `fell`.
- **Triggers:** content writes `{ on: 'trigger.some_kind', effects }`, with optional filters:
  `adjacentOnly`, `unlessStatus`, `whileGroupAlive` and `belowHpPct` (ETH-414: only while the
  holder is strictly below that percent of its HP, as The Last Chandler is Guttering) and
  `otherStatus` (ETH-415: only while the other party has one of those statuses, as The Provisioner is
  paid by a blow on a Chilled adventurer; a heal from such a trigger carries `collected` on `healed`,
  and the log says who it was taken from). A status
  re-applied by a holder's own turn trigger logs only when it first takes, and a status with a
  `newLine` words that moment itself, again each time it has lapsed and takes hold anew. So that the
  line can name a monster, `statusApplied` carries its
  `actorDef` and `names`, only when the party can see it. A trigger kind is a
  `TriggerKindDef` (`{ id: 'trigger.*', name, description, tags }`) listed in the firing domain's
  `triggers`, which the hub registers in `TRIGGERS` (validation checks `on` against it). **To fire
  one**, the domain that owns the moment calls
  `fireTrigger(state, entity, 'trigger.hit', emit, otherId?)` at that moment: it runs every
  matching trigger in the bundles active on `entity`, in bundle-source order, at each bundle's
  potency. For example combat lists `trigger.hit` / `trigger.struck` and fires them after an
  attack lands (attacker and target as each other's `other`). `fireOnce` fires a kind at most once per
  monster (`trigger.first_blow`, `trigger.below_half`, ETH-311). Combat also fires `trigger.kill` (ETH-351) on a living
  party member who is credited with a kill, after the abilities' `fireKillTriggers`. Nested firing stops at
  `MAX_TRIGGER_DEPTH`. The stats domain owns `trigger.turn_start` and `trigger.turn_end`.
- **Turn hooks:** `SimDomain.turnStart` / `turnEnd(ctx: TurnCtx)` run around every actor's turn
  (`step.ts`, via the hub's `runTurnStart` / `runTurnEnd`). An actor left at 0 HP by `turnStart`
  skips its action. The stats domain fires `trigger.turn_start` at the start, and at the end fires
  `trigger.turn_end` and ticks statuses.
- **Statuses** are content (`STATUSES`, `status.*`): `{ bundle, stacking, group?, maxStacks?,
  harmful, resist?, glyph, disables?, immobilizes?, shield?, guards?, behavior?, then?, blockedBy? }`. `applyStatus(state, entity, statusId, turns, emit, potency = 1)`,
  `removeStatus(state, entity, statusId, emit)` (the whole group), `tickStatuses`. `applyStatus`
  takes an optional last `by` (the inflicter) and `shieldAmount` (explicit shield pool for `shield: true` statuses, stored on `ActiveStatus.shield` and absent on non-shield statuses): a `to: 'other'` effect passes the bundle's holder
  and `aid` the supporter, stored as `ActiveStatus.by { id, def }` (the latest applier on a
  merge), so a death from the status names its source (ETH-075; invariant `stats.statusSources`). Stacking is per
  def, within a `group` (default: its id): `refresh` keeps one, with the longer remaining turns
  and the stronger potency or shield pool (the stronger status replaces the weaker); `extend` keeps one and adds
  the turns; `stack` keeps separate instances up to `maxStacks` (default 5), then replaces the
  one with the fewest turns left. **Food buffs (ETH-054)** are `refresh` statuses with one group
  per effect type. Remaining turns count down at the end of each of the holder's turns; at 0 the
  status expires (`statusExpired`). One applied during the holder's own action counts that turn.
  `StatsConfig.partyStatuses` starts the party with statuses.
- **Disabling statuses (ETH-195).** Three optional `StatusDef` fields: `disables` (`true` so the holder loses
  its turns, or `'abilities'` in ETH-199), `then { status, turns }` (applied when it runs out by itself, not when cured) and
  `blockedBy` (statuses that stop it landing, answered by `statusResisted`). *Stunned*
  (`status.stunned`, 2 turns from a Thunderpod) uses all three: `takeTurn` in `step.ts` sees
  `disablingStatus(actor)`, emits `turnLost`, drops a queued action, charges 100 energy and runs the
  turn end, so it ticks down; `tickStatuses` then applies *Steadied* (6 turns), which `blockedBy` makes
  proof against a second stun and nothing else. It works on any actor, a possessed one included (the
  step never waits for a stunned player). It can't be a speed modifier: a speed-0 actor isn't
  scheduled, so the status would never tick.
- **Class ability statuses (ETH-199).** Five more optional `StatusDef` flags/fields:
  - `resist?: 'shorten' | 'avoid'` (`statusResistMode`: `'avoid'` rolls `statusResist`% to shrug off whole, used by Stunned, Taunted, Feared, Rooted and Silenced).
  - `disables: 'abilities'` (`status.silenced`, checked via `silencingStatus`): blocks every monster ability (`castBlocker`), stops `cond.in_bolt_range` from rushing silenced casters, and ships the flag ETH-037's ability engine honors; leaves *Clear-voiced* via `then`/`blockedBy`.
  - `immobilizes: true` (`status.rooted`, checked via `immobilizingStatus`): blocks `move`, `swap` (for both parties), `flee` and `stairs`, while allowing `attack`, `openDoor`, `use` and `throw`; leaves *Sure-footed* via `then`/`blockedBy`.
  - `shield: true` (`status.warded`): tracks an integer pool in `ActiveStatus.shield` (`potency` stays 1); `absorbShield(entity, incoming, emit, source)` absorbs up to `incoming` before HP drops in both `strike` and `runEffect('damage')`, emitting `shieldAbsorbed` and removing depleted shields. An `untilSpent` shield (`status.bell_ward`, ETH-306) has `remaining` 0 and absorbs after the timed ones.
  - `guards: true` (`status.guarded`, checked via `guardingSource`): redirects blows once in `strike` to the adjacent, living, non-disabled `ActiveStatus.by` guard (`guarded`).
  - `behavior: 'taunt' | 'fear'` (`status.taunted`, `status.feared`; taunt is creatures only, fear also drives adventurers, ETH-252): monster AI overrides via `MONSTER_STATUS_RULES` (an adventurer gets only the Feared rule from `rulesOf`), leaving *Wary* and *Resolved* via `then`/`blockedBy`.
- **Events** (log text in `logText/stats.ts` and `logText/combat.ts`): `statusApplied` (with `mode`: `new`, `refreshed`,
  `extended`, `stacked`, optional `resisted` turns and optional `shield`), `shieldAbsorbed { actor, status, amount, remaining, source }`, `statusExpired`, `statusRemoved`, `statusResisted { actor, status, by?, chance? }` (`by` when blocked by an immunity status, or `by` omitted with `chance` on an `'avoid'` status-resistance roll), `turnLost`, `guarded { actor, actorDef, protected, protectedDef, attacker, attackerDef, floor, pos, names? }`, `healed`, `damaged` (each with
  `source`, a content id). A status expiring or dealing damage to a creature outside the party's
  sight sets `visible: false` on `statusExpired`, `damaged` and any `shieldAbsorbed` for that tick.
  The tick still spends shield, deals damage and retains its source for kill credit.
- **Snapshot:** `snapshot.domains.stats.members[id]` = `{ statuses: StatusView[] /* { status, remaining, potency, shield? } */, stats: Record<StatId, StatResult> }` for each party member; `ActorView.statuses` carries the same `StatusView[]` for visible actors on the map (used by `describeTile`). The party card shows
  the statuses as badges (including remaining `shield`); stat tooltips can read `stats`.
- **Codex:** `STATS_DISCOVERIES` marks a status `seen` on `statusApplied`, except one that lands out of the party's
  sight (`visible: false`), helpful or harmful. Those, and quiet refreshes, are caught at first sight (ETH-345,
  `sim/stats/sighting.ts`): the stats domain's `stepEnd` emits `statusSighted { actor, status }` for each status on a
  creature in view that the run's `track.codex` doesn't hold yet, so once per status per run. The event is kept out of
  the log, party members are left to `statusApplied`, and a status that ran out unseen is never discovered. The map
  shows no callout for a `statusApplied` with `visible: false`.
  `ui/codex/renderers/status.tsx` shows its effect, stacking rule, resistance mode (when harmful), and whether it is harmful.
- **Invariants:** `stats.values` (every stat finite, max HP ≥ 1) and `stats.parts` (known stat
  ids with finite bases, known bundles, known statuses with whole turns above 0, potency
  above 0, positive integer `shield` iff `def.shield === true` and omitted otherwise); `core.actors` checks HP and MP against the maxima from `statValue`.

### Rewards

The reward flow, end to end. The sim never touches banked currency.

```
sim events ──► RunTrackers ──► state.domains.run.rewards.atRisk ──► RunResult ──► meta applyRunResult
(step)         (reduce)        (currency id → amount, this run;     (run end:     (banks (atRisk − lost)
                                ×Omen multiplier, ETH-067)           lost = wipe   + (converted ?? {}))
                                                                     share;
                                                                     converted =
                                                                     gold → Trophies
                                                                     on exit, ETH-083)
```

**Order: base → ×Omen → −25%, then post-exit gold conversion.** The reward multiplier (`rewardMultiplier(state)`, ETH-115: 1 +
the sum of the run modifiers' `rewardBonus`, never below 0) is applied inside `rewards.atRisk`:
`trackerRewards` and `projectedRewards` sum the trackers, then multiply each currency and round
down (`applyRewardMultiplier`). So `RunResult.atRisk` is already multiplied and the wipe loss is
taken from the multiplied amount. With no bonuses it is exactly 1 and nothing changes. It uses
the modifiers in force now, over the whole run's total: a bonus added mid-run counts for earlier
earnings too, and one that ends stops counting.

**Leftover gold conversion (ETH-083, `src/content/economy.ts`, `src/sim/run/end.ts`).** In-run gold (`state.domains.items.gold`)
is NOT at-risk currency: it never enters `rewards.atRisk`, is never multiplied by Omens, and is never
subject to the 25% wipe loss. Instead, when the run ends:

- On `victory` or `retreat`, leftover gold converts into Trophies at `GOLD_PER_TROPHY` (`10` gold = `1` Trophy,
  rounded down via `goldToTrophies(gold)`), applied **after** the Omen multiplier and recorded in
  `RunResult.converted` (`{ trophies }`, omitted when 0).
- On a `wipe`, all leftover gold is lost (`converted` is omitted).
- Whenever `gold > 0`, `end` emits `goldSettled { gold, trophies, lost }` right before `runEnded` (and
  after `earningsLost` on a wipe).
- `runResult` always writes `extras['run.gold']` (`GoldConversionRecord`: `{ gold, trophies, rate }`).

**Carried-item sale (ETH-171, `src/sim/items/sale.ts`).** The same exit path also sells gear. `itemSale(state, outcome)` sums the base `value` of every item the *living* members carry or wear that passes `soldOnExit(item)` (not kit items, not zero-value items, not gold, and not reagents; heirlooms join the exceptions in M7), plus any dungeon-found reagents above `RunConfig.supplyRoom` (overflow that would exceed town stock cap, ETH-173), and converts it at `VALUE_PER_TROPHY` (`10`, rounded down once over the sum, not Omen-multiplied). The Trophies add to `RunResult.converted` beside gold's, `extras['run.items']` records `{ items, value, trophies, rate }` (on a wipe the amount lost, `trophies: 0`), and `end` emits `itemsSettled { items, value, trophies, lost }` after `goldSettled` when `items > 0`.

**Town supplies settlement (ETH-173, `src/sim/items/sale.ts`, `src/sim/run/end.ts`).** Packed town supplies (`RunConfig.townSupplies`) are issued at run start as kit so they are never sold; `RunConfig.supplyRoom` gives the sim how much town stock room remains. At run end, `settleSupplies(state, outcome)` collects unused town-brought (`returned`) and dungeon-found (`found`, up to `supplyRoom`—excess sells via `itemSale`) supplies carried by living party members on `victory` or `retreat` (lost on a `wipe` or if carried by a fallen member), writes `extras['run.supplies']`, and emits `suppliesSettled` right before `runEnded`.

**The wipe loss (ETH-023, `src/sim/run/wipeLoss.ts`).** `WIPE_LOSS_SHARE` (0.25, final per
Nate) is the one constant. `wipeLoss(atRisk, outcome)` is empty for a victory or a retreat; on a
wipe each currency keeps `keptAfterWipe(n)` = ⌊0.75 n⌋ and loses the rest (so the loss rounds
up, and a lone point is lost). `runResult` sets `RunResult.lost` from it. On a wipe the run end
also emits `earningsLost { lost, atRisk, share }` just before `runEnded` (and before `goldSettled`,
only if something is lost): since the step's trackers haven't run yet, `end.ts` uses `projectedRewards(state,
stepEvents + runEnded)` (`trackers.ts`), which folds the step's events into copies of the tracker
states, so the event's figures equal the `RunResult`'s. No new run state.

- Trackers turn events (kills, depth reached, conducts kept) into at-risk amounts. Nothing else
  writes `rewards.atRisk`.
- **Currency ids** (ETH-059): `renown`, `trophies`, `fragments` (Chart Fragments, ETH-300), and `favor:<deity id>` for each deity's
  Favor (`favorKey('deity.dawn')` builds it, `favorDeity(key)` reads it back; both in
  `src/sim/run/result.ts`). Absent means 0.
- **Chart Fragments and Lost Charts (ETH-300, `src/sim/run/fragments.ts`, `src/content/charts.ts`).**
  `track.fragments` folds three things: `stratumEntered.fragments` (from `StratumDef.arrivalFragments`,
  so only on a run's first arrival), `fragmentsAwarded` (a section's `fragments` outcome, or a
  mini-boss) and `lostChartFound`. The relic's award is part of the contract reward instead: a full
  `recover` contract (no `depth`) adds `DungeonDef.relicFragments`, after the Guild contract bonus,
  which doesn't reach it; Omens multiply it like the rest. `settleWarden` runs at the kill itself
  (`combat/death.ts`, party kills only), so a boss that falls in the run's last step still counts.
  A stratum's `lostChart` is a `chart.*` id. The warden is settled in this order: an owned chart
  (`RunConfig.ownedLostCharts`, filled by `buildRunConfig`) pays `WARDEN_FRAGMENTS`; else, with
  `LOST_CHART_CAP` charts found, it pays nothing; else a chart already found this run (only in a run
  saved before Wave 17) pays `WARDEN_FRAGMENTS`; else it drops with `LOST_CHART_CHANCE`. That roll is
  on its own stream (`lost-chart/<stratum>`), so ownership moves no other roll. `state.domains.run.lostCharts`
  (omitted until a warden dies) records the strata settled and the charts found. The `lostCharts`
  profile slice banks `extras['track.fragments'].found` on a victory or a retreat; the history record
  keeps `lostCharts`. The currency and each chart have a Codex entry (kinds `currency` and
  `lost chart`, both listing only what has been met). Slice versions: `currencies` 2, `history` 9.
- At run end the run domain puts the at-risk totals in the `RunResult` (ETH-062). The type is in
  `src/sim/run/result.ts` and is plain data:
  `{ outcome: 'victory' | 'retreat' | 'wipe', atRisk, lost, converted?, turns, deepestDepth, extras }`.
  `atRisk`, `lost`, and optional `converted` are `RewardAmounts` (currency id → amount); `lost` is
  what a wipe took (`wipeLoss`; empty otherwise) and is never more than `atRisk`, while `converted`
  holds post-exit converted amounts (absent on wipe or when 0). `extras` is an open
  record that later trackers write under their own id (`'track.kills'`), plus `'run.end'`, `'run.party'`,
  `'run.gold'`, `'run.items'`, and `'run.supplies'`.
- `applyRunResult` in meta (§6.4) checks the result (it throws a `RangeError` on a malformed
  one, including non-finite/negative `converted` or positive `converted` on a `wipe`), then runs each profile slice's `onRunResult` step: the `currencies` slice banks
  `(atRisk - lost) + (converted ?? {})`, the `supplies` slice (ETH-173) banks the settlement record's `returned` and `banked` reagents up to `maxStock` (`sold` overflow is already Trophies, `lost` is gone), the `history` slice (v8: `RunRecord.gold`, `RunRecord.items`, and `RunRecord.supplies`) records the run, the `adventurers` slice (ETH-119) folds it
  into each party member's record (`settleRoster` then updates the party slots, ETH-068), and the `mastery` slice (ETH-087) adds each class's Mastery XP. A step gets a third argument, `before` (a `ProfileBefore`: the
  history as it was before banking), so it can read the run number without depending on slice order. The reward multiplier is already in
  `atRisk` (see the order above), so the loss follows it, and `converted` is added after both.
- **Run end to profile (ETH-062):** the host calls `onRunEnded(report)` once, right after the
  update with the run's last events (`HostMessage` `runEnded` from the worker). `App` then calls
  `profileStore.applyRunResult(report.result)`, saves, and opens the run summary through
  `runStore`.

### Profile slices

The `Profile` (§6.1) is composed from slices the way `RunState` is composed from domains. A
feature that keeps data between runs (town, codex, roster, graveyard, presets, settings, Omens,
deities) adds:

1. `src/meta/slices/<feature>.ts` exporting `defineSlice<S>({ version, schema, init, migrations?,
   onRunResult? })`: its type, a Zod schema that validates it on load, its default, its
   migration steps and its step in the `applyRunResult` pipeline.
2. One line in `PROFILE_SLICES` (`src/meta/slices/index.ts`). The `Profile` type, `newProfile`,
   `applyRunResult`, `checkProfile` and the save format follow from it. The order of the record
   is the pipeline order.

Each slice is versioned on its own: change a slice's stored shape by bumping its `version` and
adding `migrations[newVersion]`. A save without the slice starts it at `init()`, so a new slice
needs no migration. The save envelope's own `SAVE_VERSION` changes only if the envelope layout
does (§6.5). Slices are plain data and change only through pure functions that return a new
slice.

The `settings` slice (ETH-062, `src/meta/slices/settings.ts`) holds game settings kept with the
save: `autoRestart` (default `false`) so far. `profileStore.updateSettings(changes)` changes it.

The `goal` slice (ETH-227, `src/meta/slices/goal.ts`) holds only the pinned upgrade id, or `null`.
`src/meta/goal.ts` derives the goal shown: the pin if the Town shows it and a rank is left to buy,
else the automatic pick from banked currency. `purchase` clears the pin when it buys the pinned
node; respec and reset leave it.

**The roster (ETH-068, `src/meta/roster.ts`, `src/meta/memorial.ts`).** The roster is the active
records with at least one finished run, at most `ROSTER_SIZE` (50). The `adventurers` slice is at
version 4: a record may carry `title`, `epitaph`, `best` and `keep`, and the slice a `notice` of
who left without being dismissed (`reason` `full` or `upgrade`).

- **Slots:** `RecruitPick.recordId` names an adventurer, with `classId` and `raceId` theirs. The
  record is the one source of their build. `resolveSlots` (idempotent) fills a slot's tactics and
  talents from it for everything that reads a slot, and makes a slot whose adventurer can't go (gone,
  fallen, retired, class or race locked, named twice, or an id reissued to someone else) a recruit of
  that class and race. `storePartyChoice`, which every Prepare edit goes through, writes an edit back
  to the record and stores the slot without a build. `withoutBuild` drops `recordId` too.
- **Launch:** `fillParty` uses a named adventurer's name, which no recruit then takes. On a Rematch,
  open slots replay the last party's names, classes and races; the draws are still made, so no other
  draw moves. `startRun` gives a named slot its record's id, stores a class-picked recruit's build on
  their new record, and clears records of runs that were never finished.
- **After a run:** `applyRunResult` calls `settleRoster` once every slice has the run, since it needs
  both the slots and the records. A survivor takes the slot they went in, unless it has since been
  given to someone else or to another class, or their class or race is locked (ETH-036's teasers). A
  fallen named adventurer leaves a recruit of their class and race. Then a roster over the limit
  loses those in no slot and not kept, fewest runs first, then lower peak level, then newer.
  `KEEP_LIMIT` (`ROSTER_SIZE` less `MAX_PARTY_SIZE`) means someone can always leave.
- **Text:** a title (`grammar.title`) on the fifth survived run and an epitaph (`grammar.epitaph`)
  at death, both from `textRng` seeded by the record id, made once and stored.
- **Upgrade:** the v4 migration clears unfinished records, adds epitaphs and titles, trims to 50 and
  sets the notice. A record another names as kin is never dropped.

### Class abilities (ETH-037)

`src/content/abilities.ts` is the `ability` content kind and `src/sim/abilities/` the engine. A
class lists `abilities` (ids); `AdventurerConfig.abilities` grants more. Each adventurer carries
`AdventurerPart.abilities` (ids), and `ActorPart.cooldowns` / `mpClock` hold the running state.

- **Def:** `abilityTags` (what tactics ask for), `target` (`self`, `ally`, `fallenAlly`, `alliesAround`, `enemy`,
  `enemiesAround`, `tile`), `range`, `radius`, `cooldown` (the caster's own turns), `mp`, optional `reagent`
  (an item id consumed from the caster's pack first or any living party member's pack on the same floor, ETH-173),
  `oncePerFloor` (cast abilities tracked per floor via `actor.floorUses`), an optional weapon
  `strike`, `effects` (`{ effect, scale?, spread?, when? }`: the shared `Effect` union, scaled by an
  attribute, level or max HP, spread rolled from the combat RNG), `useWhen` and `prefer`. Spell
  `damage` always hits and ignores armor. A `trigger` ability (`kill`, `allyWouldFall`) has no
  target, `useWhen` or `prefer` and is never chosen. `fallenAlly` targeting is isolated in
  `src/sim/abilities/targets.ts` so every existing `ally`/`living` filter keeps skipping the dead.
- **Use-when** is an OR of AND-groups of eleven typed clauses (`useWhen.ts`). Nothing in the engine
  names an ability: tags, targeting and these clauses decide.
- **One resolver:** `resolveAbility(state, caster, def)` gives the cost, cooldown and range after
  modifiers. The `cast` action, the AI and the snapshot all call it.
- **Action:** `cast { ability, target? }` (cost 100). Order: `abilityUsed`, pay MP and start the
  cooldown, the weapon blow if any (`strikeBlow` -> combat `strike`), each effect on the affected
  set (an effect aimed at the caster runs once), then kill credit for the caster (effect damage is
  reaped with no killer, so `runCast` calls `killActor`).
- **AI:** `sourcesByTag` / `bestByTag` now return abilities before pack items (`requestOf` builds
  the request, so no rule names either). A `heal` asked for the caster also finds an ability aimed at a foe whose
  own effects heal the caster (a drain, ETH-356), while such a foe is in reach. `act.cast_ability` is the first baseline rule: heal, buff,
  control, debuff, damage, then most power; while fleeing only `heal` and `escape` count.
  `act.tend_ally` uses it for an ally (prioritizing `fallenAlliesOnFloor` for `heal`). `BASELINE_RULES`
  places `cond.can_revive_ally -> act.seek_fallen_ally` ahead of `cond.heading_out` so an adventurer
  with a ready revival ability and reagent diverts to a reachable fallen ally on the same floor even
  when heading out (it walks only to a touch tile with no visible foe within the ability's own quiet radius, `quietRadius` in `useWhen.ts`, the same `foesNear` rule the cast checks); stance, habit, and scout rules yield when `cond.can_revive_ally` holds. The baseline potion rules use `bestItemByTag` (items only).
- **Time:** cooldowns tick at the start of the owner's turn. MP regenerates at turn end by an
  `mpClock`: +1 a turn (+2 on a `wait`), 1 MP per 3 (no foe in sight) or 8 (a foe in sight).
- **Triggers:** `fireKillTriggers` runs from `killActor`. `allyWouldFall` goes through
  `DAMAGE_INTERCEPTORS` (`interceptDamage`, called at the two HP-drop points: `strike` and the
  `damage` effect) and cuts the blow so the ally keeps `intercept.leaveAt` HP. The interception comes
  after the Ward (`absorbShield`) and the Guarded redirect, so a blow the Ward eats fells nobody. A
  Silenced or Stunned holder fires no triggered ability, and any lethal damage counts (a poison tick too).
  An item's once-a-run save (`fatalSave`, ETH-351: Hushcord) is the next interceptor, so it is only used when the
  blow would still kill. It leaves the wearer on a share of maximum HP, raising a badly hurt one, marks the item
  `spent` and emits `fatalSaved` (which carries what was healed; there is no `healed` event).
- **`pushBack`** is a new `Effect` kind (`pushBack.ts`): straight away from the other party, one
  tile at a time, stopping at anything that blocks a step; emits `pushedBack`.
- **`pull`** (`pull.ts`, ETH-415) is the mirror of `pushBack`: toward the other party, aimed again at
  each step, stopping beside them or at anything that blocks a step; a rooted target holds. It emits
  `pulled`. It is not a zone effect. The Hookhand's Meat-hook uses it, with the `farthest` target
  preference and the `fartherThan` use-when clause (never someone already beside the user).
- **Holding still (ETH-415, `combat/stillRules.ts`):** `cond.undisturbed` (`{ within }`: full HP and no
  enemy in sight that close, by the same `visibleEnemies` test as `cond.enemy_visible`) with
  `act.hold_still` keeps the Hanging side on its hook. It stores nothing. `leashRules` leaves the rule
  out, so a posted one goes back to its post like any leashed monster.
- **`hatch`** (`abilities/hatch.ts`, ETH-416) is the one effect that makes a monster mid-fight
  (`{ monster, limit }`). The new one stands on the first free plain floor beside the user (no actor,
  feature or shelter), joins its group (starting one if it had none) with its alert, and is never
  elite; the user counts its own in `monster.hatches`, so `limit` holds whatever its MP does. It draws
  no random number. A hatched monster has `monster.hatched`: no XP, Trophies or loot, however it dies,
  though its kill counts for the Codex. `castBlocker` refuses the cast, costing nothing, at the limit
  or with no free tile. The `hatched` event names only what the party sees, the hatched kind included.
  The Husk nurse casts it through `act.hatch`.
- **`revive`** is an `Effect` kind (`EFFECT_REVIVE` in `src/sim/abilities/reviveEffects.ts`, ETH-173):
  places the fallen party member on their death tile (or the nearest open non-blocking tile within `MAX_REVIVE_PLACE_DISTANCE` (3) steps of it, else within 3 of the caster; the cast fails cleanly, spending nothing, when no tile is free), clears pre-death statuses, restores HP to `hpShare` of max HP, keeps clamped MP
  and resets energy to `0`, removes them from `state.domains.run.fallen`, applies optional `status`
  bypassing `statusResist`, and emits `revived`.
- **Events:** `abilityUsed`, `abilityTriggered`, `pushedBack`, `revived` (plus the `adventurerRevived`
  chronicle moment). The snapshot lists each member's `abilities` (`AbilityView`: cooldown, MP,
  triggered).
- **Guards:** `pushBack`, `pull`, `hatch` and `revive` in `EFFECT_POTENCY_CASES`, an `ability` probe in the Codex
  reachability test, the `combat.abilities` invariant (known ids, cooldowns, `mpClock` below its
  interval and only below max MP).

### Ground zones (ETH-209)

- **Content (`src/content/bundles.ts`, `src/content/abilities.ts`, `src/content/features.ts`):**
  `createZone` is an `Effect` kind carrying `{ name, radius, turns, affects, effects }` (`ZoneAffects`:
  `'allies' | 'foes' | 'both'`; `ZoneTickEffect` excludes nested `createZone`). `ABILITY_TARGETS` adds
  `'tile'` (`range` + `radius >= 0`, no `strike` or `notSelf`). `FEATURE_GROUND_ZONE` (`feature.ground_zone`,
  `~`) serves as the Codex entry, hover-inspect subject, and log link.
- **State & lifecycle (`src/sim/combat/zones.ts`):** `CombatState.zones` (`GroundZoneRecord[]`, omitted
  when empty) and `CombatState.nextZoneId` store active zones; `STATE_VERSION` bumped to `46`. Area is
  computed via `computeFov` + `sightBlockers` (`!blocksSight`), so walls and closed doors clip zones.
  Creation emits `zoneCreated` and runs pulse #1 immediately; `combatTurnEnd` (`tickGroundZones`) ticks
  by elapsed `state.turn` on floors with a living party member (vacated floors freeze; held possession
  steps do not tick), emitting `zoneExpired` at `0`. Different `(source, faction)` zones stack; same
  `(floor, pos, source, faction)` refreshes in place; overlapping same-`(source, faction)` zones apply
  at most once per actor (highest `turnsLeft`, tie-break highest `id`); `MAX_ZONES_PER_FLOOR` is `16`.
- **Ground left on death (ETH-414):** `MonsterDef.onDeath` (`{ name, radius, turns, effects }`, the
  Tallowman's Burning tallow) makes `killActor` place a zone where the monster fell, for any cause,
  drawing nothing. It always affects `foes`, so it can't hurt a monster, and it is placed with
  `reap` off: its first pulse runs inside another death, whose caller still has its own dead to
  settle with their killers. Its owner is gone, so nobody is credited or hunted: a status it puts on
  carries `by.ground` (the zone's name), and a death from it, or from its direct damage, reads
  "killed by burning tallow".
- **AI & rendering (`src/sim/combat/zoneAi.ts`, `src/ui/map/`):** `COMBAT_DOMAIN.pathPenalties` registers
  `penalizeHarmfulZones` on `AI_PATH_PENALTIES` (`aiPathGrid`) for visible hazards. `BASELINE_RULES` adds
  `cond.in_harmful_zone → act.leave_zone` (and `habitYields` yields) and
  `cond.hurt_near_helpful_zone → act.seek_helpful_zone`. Dodging has a bounded give-up (ETH-323, `AiMemory.zoneDodge`): after
  `ZONE_DODGE_LEAVES` (3) step-outs within `ZONE_DODGE_WINDOW` (24) turns from a zone holding only mild statuses
  (`zoneStatusOnly`: no damage, no push, no disabling or over-time status), the adventurer ignores such zones for
  `ZONE_TOLERATE_TURNS` (40), and one `zoneTolerated` event (log only: no highlight, no chronicle moment, not a `stuck`
  event) says so. While tolerating, `cond.zone_owner_in_sight → act.hunt_zone_owner` (`zoneHunt.ts`, after
  `act.attack_adjacent`) walks at the visible foe that laid the zone, except for Back line or Keep away, a Healer or Scout,
  a ranged weapon, or a party heading out. ETH-331 adds a self-inflicted Hobbled status to Smothering censer
  for 3 status turns, including the cast (normally 2 slowed turns after it). A hunter with a reachable owner
  at least 3 tiles away and a valid movement step may use a known pack supply that helps it close the distance:
  first a `control` item whose status slows the owner, then a `buff` item that speeds up the hunter. It walks
  immediately if the foe is already slowed, immobilized or disabled, skips active or blocked status effects,
  and saves supplies while held up by an ally or fleeing. This uses visible statuses and known item types only.
  It gives up after `ZONE_HUNT_TURNS` (30) decisions, including supplies and waits, with a `stuck` event and
  `ZONE_HUNT_MEMORY` (200) turns of cooloff. An attack resets the count.
  Damaging zones are never tolerated (ETH-328, `zoneHold.ts`): `act.explore` and the stairs-down walk wait (a `wait` request
  whose `Resolved.zoneHold` names the zones) instead of stepping or swapping from safe ground onto a tile of a live, visible
  zone that still hurts, unless a foe is adjacent, the party heads out or the adventurer flees. `act.descend` is also what
  `cond.floor_overstayed` and ETH-322's `act.floor_net` walk with, so they wait at a patch too: deliberate (no walking through
  damage carelessly), bounded by the give-up. The wait is counted in `AiMemory.zoneDodge.hold` per blocked zone set (`key` =
  the zone ids; a different or new zone, or `ZONE_HOLD_WINDOW` (30) quiet turns, restarts it, so only a zone re-laid in place
  can reach the cap). After `ZONE_HOLD_MAX` (12) held decisions one `zoneHoldEnded` event (log only, not a `stuck` event)
  says so and the adventurer gives up on every zone covering the blocked tile at once (`hold.through`, by owner and ability,
  so a re-sown patch counts as the same zone) for `ZONE_HOLD_OFF_TURNS` (40): `harmfulZonesAt` stops reporting those, any
  other damaging zone is still left, and an active give-up is never overwritten. `checkProgress` treats a wait in progress,
  and an ally queued behind one (`zoneHoldAhead`), as idle (it is bounded by the count). Both read `Intent.zoneHold`
  (ETH-335), which the engine sets when the chosen result carries `Resolved.zoneHold`, so it holds for any rule that waits
  this way (the Scout's `act.scout_ahead` too) and never for another idle wait, such as `act.floor_net` gathering at the stairs.
  The per-floor net (ETH-322, `src/sim/ai/floorNet.ts`) is the other bounded give-up: `AiMemory.floorNet` keeps this visit's arrival turn and the last turn the party
  killed something or saw new ground on the floor, and past `FLOOR_NET_MARGIN` (1.5) times the floor's budget on this visit (a floor re-entered on the
  way home starts afresh) with `FLOOR_NET_IDLE_TURNS`
  (150) turns of no progress it latches (one `floorBudgetSpent` event with `dir` down or up, log only like `zoneTolerated`) and the baseline line
  `cond.floor_budget_spent -> act.floor_net`, ranked above the baseline's `cond.fleeing` and below the player's own tactic rows, takes the party to the stairs down (`act.descend` with
  `regroup: true`) or, once the run is already heading out, up (the walk of `act.retreat_run`). It fires its own action id, so it never
  starts a retreat, and does nothing without known, reachable stairs, on the bottom floor, or going down under the Fall back stance; while
  the party is still gathering at the stairs it waits there. While any party member is hurt with a foe adjacent the whole party waits
  `FLOOR_NET_HURT_IDLE_TURNS` (300) turns instead. Guard: `floorNetProblem` in the `core.aiMemory` invariant. The headless report counts
  the events per run (`SeedResult.floorNet`: down, up, and where), prints a summary line, lists the seeds in the flagged list, and
  `--compare` shows them as metric rows.
  `CombatSnapshot.zones` projects only visible
  tiles (§11.6); `MapRenderer` draws translucent washes and non-color geometric cues (corner ticks,
  dotted + diagonal corner hatches, dashed perimeter) without hiding glyphs; `describeTile` lists each
  zone's name, turns left, and summary.
- **Guards:** `createZone` in `EFFECT_POTENCY_CASES`, `combat.zones` invariant, `feature.ground_zone` in
  `probesByKind.feature` (`test/ui/codex.test.tsx`), `test/sim/zones.test.ts` (including §11.6 secrecy).

### Class talents (ETH-088)

Each class has three named trees in `TALENT_TREES` (`src/content/talents.ts`, `talent_tree.*`,
`order: 0 | 1 | 2`), and its nodes live in `TALENTS` (`talent.*`, kinds `ability`, `upgrade`,
`passive`, `capstone`). A build spends up to `MASTERY_TALENT_CAP` (40) points across the three
trees for an adventurer of that class (`TALENT_ROW_GATES = [0, 4, 8, 13, 20]` points already spent in
that tree; row 3 nodes share a pick-one `exclusiveGroup` per tree). There are no class default builds (ETH-217). `src/content/talentChecks.ts` checks tree/row/rank/cycle rules,
and `src/content/talentBuild.ts` holds pure build math and validation. Each class's trees are content
files named for the class: a `<class>Abilities.ts` with its tree abilities, then one file per tree
(e.g. `vanguardBulwark.ts`, `lorekeeperMending.ts`, `outriderMarksman.ts`, `reaverCarnage.ts`) or a
single `<class>Talents.ts` (Runeward). The Vanguard (ETH-200), Lorekeeper (ETH-203), Outrider (ETH-201),
Reaver (ETH-202) and Runeward (ETH-221) trees are built; the Mistcaller's come with ETH-204.

- **Town & Mastery cap (`src/meta/mastery.ts`, `src/meta/talents.ts`):** Guild Hall Tier I
  *Training Grounds* (`upgrade.training_grounds`, row 3 col 3, 1,500 Renown) grants capacity
  `talentTrees` and opens the talent screen (`TalentsPanel`) once owned. `masteryPoints` caps talent
  points at 40; each Mastery level above 40 adds `MASTERY_OVERFLOW_HP` (+1 max HP) automatically to
  every adventurer of that class (`masteryOverflowLevels`, `masteryOverflowHp`).
- **Saves & Prepare (`src/meta/slices/adventurers.ts`, `src/meta/loadouts.ts`, `src/ui/`):**
  `AdventurerRecord.talents` (`adventurers` slice v3, no-op migration) stores custom builds; saved
  `loadouts` apply and capture `talents` on Prepare (skipping talent edits with a notice mid-run).
  A chosen-class Prepare slot plays the build it carries (blank for a class newly put in the slot), and a random
  recruit rolls one at Descend with `rollRecruitBuild(classId, budget, rng)` (`src/content/talentRoll.ts`; the RNG
  is `Rng.seeded(seed, 'recruit-talents/<slot>')`, apart from the `prepare` stream): the RNG only picks a node in the
  deepest open row, that node takes points up to max rank, then the next is picked, a new tree after the capstone.
  `fullTreeBuild` gives a found adventurer one tree in full (ETH-089). The roll is stored on the recruit's record. The town tree component was extracted into shared
  `<NodeTree />` (`src/ui/kit/NodeTree.tsx`), backing both `UpgradeTree` and `TalentsPanel`.
- **Sim & Harness (`src/sim/stats/talents.ts`, `src/sim/abilities/state.ts`, `tools/headless/`):**
  `AdventurerConfig` / `AdventurerPart` carry `talents` and `masteryOverflow`. At run start,
  `createRun` adds talent `ability` grants to `startingAbilities`; `SOURCE_TALENTS` attaches self
  and party-scope bundles per rank; `PROVIDER_MASTERY_OVERFLOW` adds `+1 max HP` per overflow level;
  and `resolveAbility` applies `abilityMod` upgrades (range, radius, cooldown, MP, strike, effect). Two fields from
  ETH-202: `AbilityEffect.splashOnly` (an effect on an `enemy` ability with a strike and a radius skips the primary
  target) and `abilityMod.hpBelowAdd` (raises the percentage of the ability's `hpBelow` use-when clauses, per rank).
  `abilityProblems` and `talentChecks` guard both (`test/content/reaverTrees.test.ts`). `abilityMod.amountKinds`
  (ETH-356) limits `effectAmountAdd` to the named effect kinds (`heal`, `damage`, `ward`, `restoreMp`), so a talent
  can raise a drain's heal and leave its damage alone.
  Invariant `stats.talents` validates all builds in the run, `PartyMemberView.talents` exposes live
  allocations to the snapshot, and the headless harness adds `--talents SPEC[;SPEC...]` (`none`, `random[:N]`, or explicit ranks).

### State version

`STATE_VERSION` (`src/sim/state.ts`) changes whenever the shape of `RunState` changes, entity
parts and domain slices included. **A PR that changes the shape sets it to the version on main
plus one when it rebases**, so two branches never ship different shapes under one number. If
main moved past your version while your PR waited, rebase and bump again. ETH-055 made it 4,
then 5 on main, ETH-058 (the floors slice) 6, ETH-057 7 (the `stats` part; `speed`,
`maxHp` and `maxMp` left `ActorPart`), ETH-033 8 (`stats.attributes`), ETH-062 9 (the run
slice's trackers and run end), ETH-072 10 (the `fountain` feature part), ETH-061 11
(the `item` and `inventory` parts and the items slice), 12 on main after that, ETH-034 13
(the `growth` part and the `track.xp` tracker state), ETH-024 14 (the quests slice's contracts), ETH-043 15
(`inventory.equipped`), ETH-110 16 (`growth.gained`, the rolled level-up gains), ETH-111
17 (the ring and neck slots), ETH-113 18 (`AiMemory.waited`), ETH-066 19 (`ai.possessed`) and
ETH-075 20 (`ActiveStatus.by` and the killer in `track.deaths`), ETH-121 21
(`RunConfig.watchRequirements` and the `track.requirements` tracker state), ETH-120 22 (the
`track.chronicle` tracker state), ETH-115 23 (the stats slice's `runModifiers` and
`runModifiersAnnounced`), ETH-114 24 (the quests slice's `objectives` and `folded`, and the
`quests.objectives` tracker state), ETH-117 25 (`monster.overlay`), ETH-019 26 (`intent.goal`), ETH-025 27 (`FloorsState.respawns`, `stirAnnounced`, `lastVacated`), ETH-044 28 (`ItemsState.identifiedTypes`), ETH-094 29 (`floors.observedFountains`), ETH-091 30 (`track.kills.byMonster`), ETH-133 31 (`FloorsConfig.dungeonId`, Danger-scaled floors, variable hidden depth), ETH-134 32 (`MonsterPart.ood`, `monsterSighted.ood`, `oodSighted` chronicle kind), ETH-135 33 (`MonsterPart.groupId`, `homeRoom`, `alert`, `patrol`), and ETH-142 34 (the `track.cursedGear` tracker state and the `identifyTried` item field), then 35 (`ItemsState.heldNotes`), and ETH-147 36 (the `mix` item field: hidden blessing counts in a stack of unidentified potions or scrolls), then ETH-148 37 (`AiMemory.fleeing`, `AiMemory.threats`), ETH-119 38 (`AdventurerPart.recordId` and `track.kills.byActor`), and ETH-184 39 (`track.identified`), then 40 on main, and ETH-162 41 (`AiPart.tactics`, and the `option` tag on `Rule` and `RuleRef`), then ETH-194 42 (`RunConfig.habitSlots`), ETH-037 43 (`AdventurerPart.abilities`, `ActorPart.cooldowns` and `mpClock`), ETH-088 44 (`AdventurerPart.talents`, `AdventurerPart.masteryOverflow`), ETH-179 45 (`CombatState.corpses`), ETH-209 46 (`CombatState.zones`, `CombatState.nextZoneId`), and ETH-173 49 (`RunConfig.townSupplies`, `RunConfig.supplyRoom`, `adventurerRevived` chronicle kind), then ETH-228 50 (`stats.base.mp` and `actor.mp` on supports; `deserialize` migrates a version 49 state in `src/sim/migrate.ts`, the first run-state migration step; whichever of ETH-228 and ETH-045 merges second renumbers). ETH-116 made it 59 (the `encounter` feature part replaces `fountain`; `migrate58to59` rewrites fountains on floors and in party memory, saved `act.drink_fountain` rules and goals, and a queued `drink`). ETH-302 made it 60 (`Floor.section`; floors already built are left alone). ETH-300 made it 61 (the `track.fragments` tracker; `migrate60to61`), ETH-303 62, and ETH-297 63 (route forks: `FloorNode.upAlt` and `alternate`, `StratumSpan.alternate`, `DungeonGraph.routes`, the stairs feature's `to`; a version 62 run only takes the number, and keeps its straight line), ETH-298 64 (the test stand-in `RunConfig.forkRoute` became `routePreference`; `deserialize` moves a version 63 value across), ETH-418 65 (route orders: `DungeonGraph.routeOrders`; a version 64 run only takes the number), ETH-416 66 (`MonsterPart.hatched` and `hatches`; a version 65 run only takes the number) and ETH-417 67 (`RunConfig.forkScouting`; a version 66 run only takes the number). ETH-067 adds optional Short Leash and hunter state in version 68. ETH-427 raises the version to 69. New Old Delve runs record their depth exponent in `track.depth`. A version 68 or earlier run keeps its original awards by leaving the exponent absent. ETH-046 raises it to 70 (hidden traps, their search and wait records and `RunConfig.traps`, all optional; a version 69 run only takes the number). ETH-029 made it 71, ETH-325 72 (spore beds: a terrain code and `RunConfig.sporeBeds`; a version 71 run only takes the number) and ETH-030 73 (`RunConfig.bountyEncounters`, a found bounty's `found` mark and an objective's `after`, all optional; a version 72 run only takes the number). ETH-351 raises it to 74 (`RunConfig.legendaries` and `ItemInstance.spent`, both optional; a version 73 run only takes the number). ETH-226 made it 75 (the prompts slice and `RunConfig.prompts`; a version 74 run gets an empty slice and asks nothing). ETH-373 made it 79 (same shape; a version 78 run drops each `fleeCycle`, whose floor is unknown, and any escort not under way). The same step gives each Delve adventurer the stance's new `act.pick_up` row ahead of its ways down and moves its `own` rule references past it up by one (ETH-389). ETH-473 made it 80: a version 79 Delve adventurer gains the stance's `cond.delve_fountain -> act.use_encounter` row (12-step detour) right after `act.pick_up`, shifting remembered `own` references from there on up by one. ETH-068 made it 81: the death tracker's fallen records gain `best` (a version 80 run is filled in as it next steps).

### Contracts in the run (ETH-024)

Content in `src/content/contracts.ts`; sim in `src/sim/quests/`; Prepare section in
`src/meta/prepare/contracts.ts`.

- **Content:** `ContractDef` = `{ objective, reward }`. `objective` is the shared `Objective`
  (ETH-114, `src/content/objectives.ts`; contracts use `recover`, `reach`, `gather` and, for slay contracts, `count`); `reward` is currency id
  → amount (`renown`, `trophies`, `favor:deity.<id>`). A slay contract adds `foe` and a Gather contract places goods (both below). A later contract type
  (ETH-032 rescue) adds an objective kind to the engine and, if it places
  something, a floor plan hook.
  The first def is `contract.recover_relic` (150 Renown in the Old Delve, 1,200 plus 15 Chart Fragments in the Underfold) with its relic
  `item.ember_reliquary` (category `relic`, `&`, never thrown out to save weight, no `loot`; it drops where its bearer falls).
- **Config:** `RunConfig.contracts?: string[]` (contract ids, each at most once; `initQuests`
  throws a `RangeError` on an unknown or repeated id). Left out, the run has none, and walking
  out is always a retreat (tests and older configs). The Prepare section `contracts`
  (`{ contractIds }`) fills one per slot (`contractSlots(profile)` = `capacity(profile,
  'contractSlots', BASE_CONTRACT_SLOTS)`, 1 to start) and never none: an empty or stale choice
  falls back to the first available contract.
- **State:** `state.domains.quests` = `{ contracts: ContractState[], announced, objectives,
  folded }`, each contract `{ contract, progress: { current, target }, complete }`. Each contract
  is also a tracked objective of the **objective engine** (ETH-114, "Objective engine" below) with
  owner `{ kind: 'contract', id }`; `contractProgress` measures it there (`measureObjective`). A
  `recover` contract is recomputed from the run state: 1/1 while a living party member carries
  its item. `syncContracts` runs in the domain's `turnStart`, `turnEnd` and `stepEnd` hooks: it
  syncs the objectives, mirrors each contract's progress into its `ContractState` and emits the
  contract events below.
- **Events** (log text in `logText/quests.ts`): `contractsTaken { contracts: { contract, reward, depthBonus? }[] }`
  on the run's first turn (none without contracts); `contractProgress { contract, current,
  target }` when a contract moves without completing; `contractCompleted { contract, actor,
  reward, floor, pos }` (the `contractComplete` highlight); `contractLost { contract }` when a
  complete contract no longer is (the relic's bearer fell; the relic drops there, below).
- **Contract prices (ETH-141).** Prepare, the run and the Codex share `contractQuote`. It reads the public dungeon id and applies the Guild multiplier before adding Fragments. The Codex lists unlocked prices before Guild upgrades. Run migration 76 → 77 marks legacy contract trackers so old prices, hidden-depth rules and bounty payouts survive a reload.
- **Multi-contract bonus.** On a victorious `runEnded` with every contract complete, the tracker adds the rounded bonus once per eligible currency before run multipliers. Results keep it separately in `run.contractBonus` and history v12 in `contractBonus`. Older runs have neither.
- **Relic placement:** the floor plan hook `quests.relic` (`FloorPlanHook`, below) puts each
  `recover` contract's item on the bottom floor, generated or hand-built: a free tile in the
  farthest quarter by walking distance from the stairs up, picked with
  `contractRng(seed, floorId)`.
- **Victory:** `victory.contracts` applies once the run has a contract and is met when every one
  is complete as the party walks out; its detail ("The contract was done: Recover the relic.")
  leads the run's cause.
- **Rewards:** `track.contracts` reduces `contractsTaken` / `contractCompleted` /
  `contractLost` into `{ contracts: ContractRecord[] }` (`{ contract, reward, depthBonus?, complete }`) and pays
  the completed ones' rewards into the at-risk total (a lost one is taken back; a wipe's share is
  ETH-023's). Its extras, `RunResult.extras['track.contracts']`, are the `ContractRecord[]`: the
  run summary lists them and the `history` slice (v3) keeps them as `RunRecord.contracts`.
- **Baseline:** `QUESTS_BASELINE` (spliced into `BASELINE_RULES` after the heading-out rules):
  `cond.contracts_complete` → `act.retreat_run`, then `act.recover_contract_item` (walk to a
  contract item the party has seen on this floor, however far, and pick it up). Gather goods stop
  counting once the actor is past its floor's limit (`floorOverstay`: the turn cap or Short Leash),
  even ones underfoot, so the limit ends the search; a `recover` item is still fetched. Once the party has turned
  for home, a `recover` item is only `act.fetch_goods`'s and `act.take_contract_item`'s to take (ETH-431, "Gather
  and Delve contracts"). The floors rules
  already descend, so the party goes down to the relic, takes it and walks out. Respawns on the
  way back are ETH-025; quest weighting is ETH-031.
- **Floor plan hooks** (`SimDomain.floorPlanHooks`, `FLOOR_PLAN_HOOKS`): `{ id, apply(state,
  floorId, plan) }`, run by `planFloor` on every plan after its own changes, in domain order.
  `apply` changes the plan only and must be deterministic from the seed, the config and the
  floor id (its own seeded RNG).
- **Invariants:** `quests.contracts` (the slice matches the config; progress whole numbers;
  `complete` agrees with progress) and `quests.relics` (exactly one relic once the bottom floor
  is built, none before; only party members carry it).

### Bounties (ETH-029)

Side quests from the board. Content `src/content/bounties.ts` (`BountyDef { dungeon, objective,
reward, ruledOutBy? }`, objective kinds `count` and `reach` only) with the set in `bountyDefs.ts`;
`checkBounties` keeps a `reach` floor within the dungeon's shallowest roll and a named stratum on one
of its forks.

- **Board** (`src/meta/prepare/bounties.ts`): `bountyBoard(profile, dungeonId)` shuffles the
  eligible defs (dungeon, and everything the objective names in the Codex) on the stream
  `bounties/<dungeon>` seeded with `history.totals.runs`, then takes 3, at most one `kill` and one
  `route` (`bountyType`). Nothing is saved for it. `BOUNTIES_CHOICE` comes after the dungeon and
  Omens in `RUN_CHOICES`, draws nothing, and sets `RunConfig.bounties` only when something is taken
  (`bountySlots` capacity, base 1). `startRun` with a `previous` config (Rematch) keeps its bounties.
- **Run** (`src/sim/quests/bounties.ts`): each is a tracked objective with owner `bounty`. The
  engine hands out changes once, so the domain's hooks call `syncQuests`, which syncs the contracts
  and words the bounties from the same list. Events `bountiesTaken`, `bountyProgress` (counts only),
  `bountyCompleted`, and `branchCrossed { floor, stratum, routeType }`, emitted when the party first
  reaches the floor below a fork (its log line is quiet and names neither side nor way).
- **Pay:** `track.bounties` sums the finished ones into the at-risk total, where the reward
  multiplier applies once; `contractMultiplier` does not. Never a victory check.
- **A run without bounties keeps nothing:** no `quests.bounties` slice field, no tracker state
  (`RunTracker.init` returns `undefined`, and such a tracker has no entry and no `extras`), no events
  and no snapshot field, so its state is what it was. History keeps `RunRecord.bounties` (optional).
- **AI (ETH-031, `quests/bountyRules.ts`):** `cond.bounty_target -> act.seek_bounty { maxDetour }`,
  driven by the objective's event and match, never by bounty id: `encounterUsed` walks to the
  encounter (`resolveUse`, skipping entities a `distinct: 'feature'` objective has counted),
  `killed` to a sighted sleeper or an awake monster in sight (*Bounty hunter* only). "Enemy in sight"
  means an awake threat (`visibleThreats`), or one seen within `CHARGE_MEMORY_TURNS`: any enemy in sight
  made the walk and exploring trade steps as a harmless one came in and out of view. The baseline
  row (`BOUNTY_BASELINE`, `maxDetour` 8) is checked after the loot rules and any bonus section
  visit, before regrouping, and indexed after `UNDERFOOT_BASELINE`, so saved indices hold. The habit
  row (30) sits ahead of the whole baseline, so the condition yields by itself to flight, low HP,
  `habitYields`, `errandFirst`, resting and contract work, and to
  `hasBetterToDo` (a cast or a shot). Kill targets in an opened
  bonus section are skipped outside a visit. While an enemy is about, an adventurer whose picks keep it
  back gets no kill target (`standsBack`: `engage` above 1, or a row with `act.hang_back` or
  `act.avoid_fight`); with *Avoids combat*, none at any time. The test reads picks only: one that read
  who stood next to whom made the walk and the step back take turns. Route bounties instead add a step to
  `wantedRoute` (`bountyBranch`), used only while the route preference is `stance`. Its hidden-state
  guard is in `test/sim/bountyAi.test.ts`.
  The limits live in `quests/bountyLimits.ts`, and the baseline's strike on a sleeper keeps to them
  when only a bounty wants it dead (`bountySleeperAllowed`, asked by the one target search that both
  `cond.sleeper_target` and `act.ambush` use). Contract targets and *Ambusher* don't.
  The trace names who wants a goal: `(contract: <name>)` and then `(bounty: <name>)` in `act.ambush`,
  the contract in `act.recover_contract_item`, the bounty in `act.seek_bounty`.

### Found bounties (ETH-030)

Bounties handed out by things in the dungeon. A `BountyDef` with `found { encounters, strata? }`
(`src/content/foundBounties.ts`) never reaches the board, `bountyConfigProblems` rejects it in a
config, `createRun` throws a `RangeError` on one there (`configBounties`), and a Rematch drops it. The Codex lists
one once the party has taken it on, the current run's included (a renderer's `visible` gets the banked and live
discoveries). The givers are three ordinary encounters with the `bounty` outcome
(`src/content/bountyGivers.ts`, `ai.desire` 0).

- **Placement** (`quests/bountyGivers.ts`, floor plan hook `quests.bountyGivers`): only with
  `RunConfig.bountyEncounters` (Prepare sets it; the harness has `--no-bounty-encounters`) and only
  on generated floors. `BOUNTY_GIVER_WINDOWS` gives each dungeon independent chances; every draw is
  on a `bounty-givers/...` stream of its own, keyed by window, stratum or floor, so no other stream
  moves and floor build order changes nothing. Placing after the other hooks may still move traps and
  sections on that floor. A depth that is its stratum's last is never chosen. The two sides of a fork
  are decided apart, each with its own stratum's kills. Requests the run can't do are left out:
  kills with monsters off, snares without traps, water under Dry Wells 2, and the letter where
  floor + 3 passes the shallowest the dungeon can roll (the run's own depth is hidden).
- **Secret:** the chosen bounty is the encounter part's `data.bounty`, which the snapshot strips and
  no rule reads. The `bounty` outcome moves it out on use.
- **Taking one** (`takeFoundBounty`): tracks the objective, appends `{ found: true }` to
  `quests.bounties` and emits `bountyFound`, which starts the tracker if the run had no board bounty.
  It happens mid-step, so the objective carries `after`, the event `syncObjectives` skips up to (and
  then drops it): nothing earlier in the step counts, the use included. A `distinct: 'feature'` count
  starts with the used entities of its kind already `seen`.
- **AI:** with the switch on, `cond.bounty_target` and `act.seek_bounty` add one more `use` aim after
  every bounty's own, the three giver encounters, under the same detours and limits; the trace names
  no bounty. With the switch off they read nothing more than before. No new rule row.

### Slay contracts (ETH-026)

Content in `src/content/contractFoes.ts` (the three foes and their contracts); sim in
`src/sim/quests/foe.ts`, `foePlan.ts` and `foeRules.ts`. No state version of its own.

- **Content:** `ContractDef.foe` = `{ monster, stratum, guards }` beside a `count` objective on
  `died` events with that `def`, so any death counts (a burn with no source emits no `killed`) and
  the engine keeps it done. A foe is
  a `boss` unique no stratum places; the strata check, the reachability check and
  `unreachedContent` count contracts' foes and guards as placed.
- **Offer:** hidden until the Codex has an entry for the foe's stratum (`foeStratumSeen`, in
  `questOffer`), so a saved pick is dropped like any unavailable one and the Codex keeps the
  contract back.
- **Placement:** the floor plan hook `quests.foe` picks one floor of the stratum, never its last,
  from `contracts/foe/<id>` (once per run), and the tiles from `contracts/foe/<id>/<floor>`. It
  only appends spawns, so it moves no other draw. It goes by the floor's own stratum (the two
  branches of a fork share depths). The foe gets elite loot of tier 2 with no dungeon exclusive,
  `monster.post`, and a `homeRoom` around it that it and its guard roam. No foe stands on a
  hand-built floor or in a stratum of one floor.
- **The hunt:** `FOE_BASELINE` is three rows indexed past the other baseline rows: rest before the
  hunt (`cond.contract_foe_waits` → `act.wait_before_foe`) and the hunt
  (`cond.contract_foe_sighted` → `act.hunt_contract_foe`) just above exploring, and the hold
  (`cond.contract_foe_held` → `act.hold_for_contract_foe`) just above going down. None reads
  anything about a foe until `monster.sighted`. While a seen foe lives on the floor, can be reached
  and time on the floor isn't up, a member below 50% HP (or cycle-blocked) rests. Allies regroup
  within their formation's close distance, capped at three tiles for this hunt. They join the fight
  if anyone engages the foe or its guard. Nobody goes down. Survival, fleeing, adjacent enemies, healing, the turn cap and net
  come first; a possessed lead, a rally and heading out lift it.
- **Giving up:** at an empty post the party explores what is left of the floor (or until stuck
  detection sets exploring aside), waits `FOE_POST_WAIT_TURNS` and gives the foe up for the floor.
  It also does when time on the floor is up (`floorOverstay`: the turn cap, or Short Leash), or when nothing is left to explore and no known ground
  leads to it. Both ask the whole party on the floor, and a member kept from ground by a foe it
  keeps fleeing never counts as done; that member rests first, even with no way yet known. A wait
  ends with the visit. Seeing a given-up foe again starts one more try, never once time is up.
  `checkContractFoe` keeps this in the optional `monster.hunt` and emits `contractFoeGivenUp`.
  `foeHoldsFloor` keeps `cond.delve_ready` false on the floors the foe could be on.
- **Forks:** `wantedRoute` takes the foe's branch after the player's order and before the
  preference and the stance. `BranchSign.fails` and `routeOrdered.fails` warn of the other one.
  "Can't be completed" is derived from `dungeon.routes` (`impossibleContracts`): the descent that
  collapses the stairs emits `contractImpossible`, and `ContractView.impossible` marks it.

### Gather and Delve contracts (ETH-027)

Content in `src/content/gatherContracts.ts`; one Gather and one Delve per dungeon. A Delve is a plain
`reach` objective. Every floor a contract names must exist in its dungeon's shallowest roll
(`checkContractFloors` and `checkBuildingQuests`).

- **Goods:** `relic` items tagged `goods`. `quests.gather` puts one in the far half of each floor in
  the range (`relicTile`), from its own RNG stream, `gather/<floorId>`.
- **Progress:** the `gather` objective sums living packs. The fetch rule takes seen goods, and
  `gatherHoldsFloor` keeps `cond.delve_ready` false while this floor's item still lies here and the goal
  can still be met, until the floor's time is up. It never reads where an unseen one is.
- **Contract items (ETH-431):** the fetch on the way home, the drop on a fall and the "can't be completed"
  notice below also cover a `recover` contract's item.
- **On the way home:** `Leaving.done` (optional) is set when `cond.contracts_complete` turned the party
  and the run has a contract the rule can fetch for (`hasFetchContract`). While it is set,
  `cond.free_to_fetch -> act.fetch_goods` (`quests/fetchRules.ts`, just above the walk home) picks up
  seen goods on the actor's floor. It stands down while a living member has already gone on up
  (`someoneWentAhead`), while the actor fights or flees, a threat is in sight, its stance's
  `act.retreat_run` row would hold, or the floor's budget or leash is up; a way passing a remembered
  threat is not taken (unless the party now sees that tile empty). After `FETCH_BREAK_LIMIT` tries broken
  off by threats on one visit (`AiMemory.fetch`, optional) the actor leaves the goods.
- **Underfoot (ETH-431):** `cond.contract_item_underfoot -> act.take_contract_item` (`UNDERFOOT_BASELINE`, right
  after the fetch row) picks up an unfinished `recover` item the actor stands on, on any retreat and past the fetch
  limits, never walking to it. Not while fleeing or beside an enemy; with `Leaving.done`, not with a threat in sight.
  Gather goods have no such row.
- **A fall:** every path to a party fall drops the member's goods and `recover` items on its tile, into
  party memory (`items/goods.ts`, items tagged `goods` or `contract`, event `contractGoodsDropped`). The
  rest of the pack stays on the body.
- **Too few left:** `goodsObtainable` (carried, lying where a living member stands or, until the
  party heads out, on any deeper floor, plus floors still ahead; heading home with `done`, on any floor
  everyone has still to climb) drives `ContractView.impossible`, so the status follows the run. Gather logs
  `contractImpossible` once unless turning home early is the only reason for the shortage.
  `ContractState.impossible` (optional, absent in older saves) remembers that.
  A `recover` contract is short when its item isn't carried and lies on a floor out of reach
  (`itemsObtainable`), either on a tile in party memory or on the floor its objective names (`depth`). Any
  other unseen item, and one on a floor not built, is never short. While the party is leaving, for whatever
  reason, a floor everyone has still to climb through is in reach for it. The log and status both report
  the loss when the last survivor climbs away from the known item. Once logged, a `recover` contract
  keeps the status until a living member carries the item, which clears `ContractState.impossible`.

### Floors and arrival (ETH-058)

What later items build on, all exported from `src/sim/floors/`:

- **Floors:** `ensureFloor(state, floorId)` returns a floor, building it first if nobody has
  been there. `planFloor` gives its plan without building. Floor ids are `floorIdAt(depth)`
  (`d1` … `dN`); `floorNode`, `stairsTarget(state, floor, dir)`, `isBottomFloor`, `dungeonDepth`
  and `stairsOn` read the graph and the stairs. Each floor's RNG is `floorRngState(seed,
  floorId)`, never a shared stream, so floors don't depend on the order they are reached in.
- **Config:** `depth` (default `DEFAULT_DEPTH`, 10), `floorTexts` (hand-built floors by depth,
  main line only), `floorTextsById` (hand-built floors by floor id, ahead of `floorTexts`),
  `floorTurnCap` (default `FLOOR_TURN_CAP`), `routePreference`, and for tests and the harness only
  `forks` and `forkRouteTypes` (below).
- **Route forks (ETH-297, `floors/route.ts`, `forkPlan.ts`, `forkChoice.ts`, `graphChecks.ts`;
  content rules in `content/forkRules.ts`):** a `DungeonStratumRef` may name an `alternate`
  stratum (never the first or last, never two in a row, not already in the dungeon, with a
  mini-boss, and paying the same arrival Fragments and Lost Chart). The Old Delve forks its
  Lampless Galleries with the Chandlery (ETH-298). The Underfold has two live forks (ETH-415, ETH-416; its strata
  are in `content/underfoldStrata.ts`): the Ash Kilns (stratum 3) with the Rime Larders, and the Petrified Grove
  (stratum 5) with the Pale Orchard, rejoining on the Salt Catacombs and the Black Fathoms. The Larders (Larderkin,
  with Saltbound and Giants; mini-boss the Provisioner) take the Kilns' floor type, encounter settings, length, Danger
  and Lost Chart, and like them pay nothing on arrival. The Orchard (Duskwings, with Sapfeeders and Deepkin;
  mini-boss the Orchard Queen) takes the Grove's floor type, encounter settings, length, Danger, arrival pay
  (6 Fragments) and Lost Chart; its Husk nurse brings in the `hatch` effect ("Class abilities", ETH-416, `STATE_VERSION` 66).
  `RunConfig.forks` (stratum id to alternate id)
  replaces a dungeon's own alternates for tests and the harness, and `{}` turns them off.
  - **The choice (ETH-298, `floors/routeChoice.ts`, `content/routeRules.ts`):** until someone goes
    down, `routeAt` answers with the party's plan, which can change: the player's order (below), else
    the branch a slay contract's foe is down (ETH-026, "Slay contracts"), else `RunConfig.routePreference`
    (`stance` by default, `usual`, `alternate` or a route type id), else, under `stance`, the side an
    unfinished route bounty asks for (ETH-031, `bountyBranch`), else the route types the lead's
    stance wants, else the usual stratum. While the signs are unread it is the usual one. The lead
    is the first living member on the fork floor, else the first living one. The descent emits
    `routeChosen` with the reason, so nothing about it is stored. A staircase down on a fork floor
    that hasn't been taken is the only thing the plan changes: anything that reads a branch floor
    by depth reads it after the route is settled. Version 64 turned `forkRoute` into the preference.
  - **The order (ETH-418, `floors/routeOrder.ts`):** the `orderRoute` command (`floor`, and `usual`,
    `alternate` or `null` to cancel) stores `dungeon.routeOrders[floor]` (version 65) until the route
    is settled. It is refused for a floor nobody has reached and for one where no staircase down is known, seen or mapped (one answer each, fork or not; ETH-417), a floor with no fork, unread signs, a settled route and a party
    heading out; a stored order stays through a retreat and does nothing. While an order can be given,
    `FloorView.fork` holds the two signs and the order, and `FeatureView.ordered` marks the staircase.
    `ui/input/routeOrder.ts` sends it for both the map and the strip over it. A command waits for the
    next step, so `simStore.askedAnswers` holds what was asked for until the sim reports it ordered,
    cancelled or refused, and `withAskedRoutes` lays that over the snapshot for everything that shows it.
    The fork is also a decision prompt ("Decision prompts"), answered by this same order.
  - **Graph:** the alternate's floors are `d<depth>b` (`altFloorIdAt`; read a depth with
    `depthOfFloorId`, never by trimming the id), marked `alternate`, with the same depths as the
    main line. The fork floor (the mini-boss floor above) has both in `down`; the rejoin floor has
    `up` and `upAlt`. A depth that ends before the rejoin floor leaves the fork out.
  - **Look floors up by id.** `floorSpan`, `floorStratumDef`, `floorEcology`, `floorEncounters`
    and `floorDungeon` take a floor id. From a depth alone, use `routeFloorId(state, depth)`: the
    floor on the party's route. Code that walks `1..dungeonDepth` must do the same.
  - **Stairs:** each staircase down on a fork floor carries `to`. `isRouteStairs` hides the other
    one from the AI (`knownStairs`, `cacheAvoid`); a possessed member may take either. The second
    staircase is placed after the layout on its own stream (`fork/stairs/<id>`), so the layout and
    the first staircase are as without the fork. The mini-boss, its guards and the other things
    placed later work around the new stairs, so they can stand elsewhere. A hand-built fork floor
    draws both.
  - **The choice:** the first member down settles it (`settleRoute`): `dungeon.routes` records the
    branch, the other staircase becomes `feature.collapsed_stairs` scenery in the floor, memory and
    survey notes, its pending chart is dropped, and `stairsCollapsed { actor, floor, pos }` is
    emitted. The rejoin floor gets the same rubble beside its stairs up (`fork/rubble/<id>`).
  - **Secrecy:** `to` is stripped from snapshots. Only a staircase's sign (below) names a branch, and
    nothing gives a stratum's length or the hidden depth. The Codex
    leaves `feature.collapsed_stairs` out until some dungeon names an alternate, or the profile has
    already found it (the feature renderer's `visible`).
  - **Per branch:** the mini-boss, contract items, exclusives and caches are planned on both
    floors of a depth; only one is ever walked. Reaches are chosen by depth, as without the fork.
  - **Invariants:** `floors.graph` (the graph matches the config, and a route is recorded only at a
    fork), `floors.state` (no floor off the route is built).
- **Route types (ETH-413, `content/routeTypes.ts`, `floors/routeTypes.ts`, `forkSigns.ts`):** each
  branch has one of five types with one risk and one reward, as typed `RouteEffect`s that both the
  generation and the player text read. Two different ones are rolled per fork from the seed and the
  fork floor's id (`fork/types/<id>`) when asked for, never stored.
  - **Generation:** `riskOption(state, floorId)` lays the type over the Omens' and town's `FloorRisk`
    (multipliers multiply, added chances add). Only `planFloor` passes a floor id, so a type never
    reaches a bonus section, the return surge, respawns or a hand-built floor, and the mini-boss
    hooks don't read it. The mini-boss and its guard keep their kinds, number and elite traits,
    but their tiles can differ with the floor around them, and so can what the boss carries (an
    artifact has one copy, and the floor may claim it first). New draws have streams of their own (`route/loot/<id>`,
    `route/potion/<id>`), so a floor without a type is built as before.
  - **Deeper monsters:** where the floor's own ecology has nothing deeper for a Provisioned Way,
    `rollOodDanger` names the ecology of the stratum under the rejoin, and both the pool and the
    weights come from it.
  - **Signs:** the party has read both once its memory of the fork floor holds either staircase (a
    map alone doesn't count), so nothing is stored. `perceive` and Lay of the Land's reveal emit
    `forkSignsRead` once; arriving on a branch emits `routeFollowed`. `FeatureView.sign` is the sign
    (`null` while unread), and loses `other` once the route is settled.
  - **Scouting (ETH-417):** `RunConfig.forkScouting` (1 or 2, from the `forkSigns` and `forkGazetteer` capacities; version 67)
    makes a fork's signs read once `deepest` reaches the stratum that ends on the fork floor (`scoutedFork`), so the
    plan, the signs and the order rule follow with nothing stored. Entering that stratum emits `forkScouted`,
    which carries no floor id, in place of `forkSignsRead`; `FloorsSnapshot.forkAhead` holds the signs while the
    shown floor is in that stratum and the route is open. An order, and so `FloorView.fork`, still needs the
    party to know a staircase on the fork floor. At 2, `shownSigns` adds `lives` (every family key the stratum allows,
    `stratumFamilyKeys`) and `guard` (its mini-boss, left off once the route is settled).
- **Arrival hook:** the `stairs` action emits `tookStairs` then `floorEntered { actor, floor,
  depth, firstVisit, floorType }`. React to arrivals (depth rewards, contracts, run end at the
  exit) with a run tracker or trigger on `floorEntered`, not by editing the stairs action. The
  run's first floor gets no `floorEntered` (the Codex marks its `floorType` `seen` from
  `runStarted`, ETH-079). `floorType` (ETH-064) is the floor type id the floor
  is built from (`floorTypeOf(state, floor)`), or `null` for a hand-built floor; the Codex marks
  it `seen` from this event.
- **State:** `state.domains.floors` holds `deepest`, `arrived` (the turn the party first
  reached each floor), `respawns` (wave count per floor), `stirAnnounced`, `lastVacated` (ETH-025)
  and `observedFountains` (ETH-094: the last draught id the party observed by drinking from each
  fountain, keyed by fountain entity id). Unquiet Halls adds the optional `unquiet` and `surged` (ETH-129).
- **Return-trip repopulation & deep surge (ETH-025, ETH-136, `floors/respawn.ts`, `combat/encounterSurge.ts`, `combat/surgePlan.ts`, `combat/surgeContext.ts`, `combat/monsters.ts`):** when a party
  member re-enters an already-built floor that currently has no living party members on it
  (`!firstVisit && wasEmpty`, unless `monsters: false` or `respawn.enabled: false`), `maybeRespawnFloor`
  spawns a deterministic wave (seeded from `respawn/<floor>/<wave>`). Under default rules, once
  `contractsComplete(state)` holds and the party ascends (`dir === 'up'`, `!continuous`, `prior === 0`),
  `surgeFloor` launches a post-contract **deep surge** (once per floor) driven by `runDungeon(state).encounters?.surge`
  (defaulting to `{ dangerWindow: 2, templateBonus: 0.15, countMul: 1 }`): it selects monsters from
  `[max(1, bottomDanger - surge.dangerWindow), bottomDanger]` (where `bottomDanger = floorDanger(state, dungeonDepth(state))`,
  unless `respawn.depthShift` is explicitly set), raises template probability by `+surge.templateBonus`
  over `templateChanceFor(dungeon, spawnDanger)` (clamped `[0, 1]`), scales wave size by `surge.countMul`
  (honoring `respawn.min` / `respawn.max`), and deploys cohesive route-biased room squads and hunter
  patrols (`groupId`, `homeRoom`, `patrol`) while strictly honoring `stairsDistance` (7) from arrival
  and exit stairs and excluding stairs rooms. Voluntary Retreat before contract completion remains
  un-surged, and a refill (Unquiet Halls, or `respawn.continuous` for tests)
  stays anchored to local `floorDanger + depthShift` via `respawnFloor` after `CONSTANT_RESPAWN_COOLDOWN` (50)
  turns (`longAbsence`, from `lastVacated`). With Unquiet Halls on, `respawns` counts refills too, so
  the surge is marked in `floors.surged`; the first climb onto a floor with the contracts done surges
  whatever the cooldown, and never refills on the same entry. `dungeonStirred` (`"The dungeon stirs."`) is emitted once per run on the first repopulated
  floor, while quiet `floorRespawned` (`surged?: true` on surges) is emitted for every repopulated floor.
  A dungeon with `surge.surgeEcology` (the Underfold) anchors `bottomDanger` to the deepest floor reached
  and sends a `surge.localShare` share of groups as Roused locals (`buildScaledLocalSurgeOverlay` in `combat/dangerScaling.ts`: `dangerGapOverlay` plus the title). After a full descent the other groups
  come from `surgeEcology`; turning back above the bottom (ETH-358, `combat/surgeSource.ts`), each comes
  from one reached floor within `dangerWindow` Danger of the deepest, at that floor's ecology and Danger.
  An empty floor passes to the nearest one in the window, and if all are empty the group is Roused.
- **Party:** `gatheringAt(state, floor, pos)` says who is gathered at a place (chained within
  `GATHER_RADIUS`) and who is missing; `partyOnFloor` lists the living members on a floor.
- **Fountains (ETH-072, `floors/fountains.ts`):** the first encounter (`encounter.fountain`,
  "Encounters (ETH-116)" below). `gen.fountains` places them and rolls each one's draughts into
  `rolled` from the floor's RNG, so drinking draws nothing; `usesLeft` is how many are left (0 is
  dry). Content: `feature.fountain` (states `flowing`, `dry`) and the `draught` kind
  (`draughts.ts`: `weight`, `bundle`, `outcome`). In floor text `{` is a fountain holding
  `TEXT_FOUNTAIN_DRAUGHTS`. **`RunConfig.maxFountains`** caps fountains per floor after generation
  (the first ones kept; nothing else on the floor changes): the Dry Wells Omen (ETH-067) sets 0.
  `carriesHealingPotion(state, actor)` (any pack entry with a `heal` effect, ETH-061) is what the
  baseline's `cond.hurt_no_healing` asks.
- **Loot RNG (ETH-061):** `lootRngState(seed, floorId)` is a second per-floor RNG, used only for
  the items a floor starts with. `generateFloor(type, rng, { depth, loot })` gives it to the steps
  as `FloorDraft.loot` (with `FloorDraft.depth`), so changing loot never moves a wall.

### Encounters (ETH-116)

Anything on a tile that is walked to and used: fountains now; chests, bells, altars, graves,
merchants and keepers later. Build on this; don't add a second feature part, action or AI rule.

- **Content** (`src/content/encounters.ts`, `encounter.*`): `feature` (the `FeatureDef` that gives
  the name, look, hint and Codex entry: an encounter has no glyph or Codex kind of its own),
  `reach` (`on` the tile, or `adjacent` including diagonals), `uses` (a number, `{ min, max }`
  rolled at placement, or `unlimited`), optional `placement` (`depth`, `chance`, `count`), one
  `outcome` or a list of `choices` (`label`, `requires`, a gold `cost`, `outcome`), `verb`, the
  words for a use and for being spent, the feature `states` it is drawn in, and `ai` hints
  (`defaultChoice`, `desire`; 0 means only a rule that names it goes there), and an optional
  `grantText` with `{item}` once, the def's own log line for an item it gives ("The keepers leave
  {item}."; the name stays masked while unknown).
- **Outcomes:** `effects` (`target: 'user' | 'party'`, the party being its living members on the
  same floor), `item` (into the pack, onto the tile or `beside` it: a free tile next to the
  encounter; gear, potions and scrolls unidentified), `find` (ETH-305: `count` picks of one item
  `category` from the floor's loot table, so food suits the depth),
  `gold`, `fragments` (Chart Fragments; the def's uses must be limited, ETH-300), `spawn`, `bellWard` and `wake` (ETH-306, see "Silent Bellfoundry" below), `table` (rolled at placement or at use; `'draughts'` is the fountain table) and
  `all`, and `loot` (ETH-304: one weapon or armor of a loot tier, rolled when the floor is built by
  `floors/encounterLoot.ts`, kept in the part's `data` and handed to the user once; the def needs exactly
  one use and the builder that places it rolls it; invariant `floors.encounterLoot`). `HANDLERS` in `floors/encounterOutcomes.ts` is exhaustive over the kinds, so a new kind
  doesn't compile without its handler. A section item adds its own there (rolling a loot table,
  waking an area, revealing a floor, a reward on a kill). `spawn` takes `scaled` (ETH-387), which
  raises what it brings out to the floor's Danger ("A section's own monsters" below), and with `above`,
  `lootTier`, `prize` and `retinue` can call a marked champion ("Trial Hall" below).
- **Part:** `{ kind: 'encounter', encounter, usesLeft, used, rolled, data? }`. `usesLeft` is `null`
  without a limit. `rolled` (a placement table's results, taken from the front) and `data` are
  secret: the AI never reads them and the snapshot leaves them out (`publicFeature`). Invariant
  `floors.encounters`.
- **Placement** (`floors/encounterPlacement.ts`): the `floors.encounters` `FloorPlanHook` puts
  down `RunConfig.placedEncounters` (`{ encounter, depth, pos?, uses?, rolled?, data? }`), then
  every def with a `placement`, on free floor tiles reachable from the way in. It draws from its
  own per-floor RNG (`encounters/<floor>`), and only when something is eligible. Fountains keep
  `gen.fountains` and its draw order.
- **Use:** `interact { choice?, pos? }` checks reach, uses, the requirement and the cost, and emits
  `encounterUsed { actor, feature, encounter, choice, outcomeId?, left, floor, pos }`, then what
  the outcome does, then `encounterSpent` on the last use; items and gold are reported by
  `encounterGranted`, and monsters from a `spawn` by `encounterSpawned { count }`, which never says
  what they are (each is learned on sight, as any monster). An item put straight in the user's pack
  (`item` with `to: 'pack'`, the default, and `loot`) gets the one Wits identify roll a floor pickup
  gets (ETH-385, `tryIdentifyOnPickup`, on `state.rng.loot`): `encounterGranted` comes first with the
  masked name, then `itemIdentified` on success, then the item joins the pack. An item left on the
  floor or beside the encounter rolls when picked up. Without `pos` it takes the one underfoot,
  else a neighbour with uses left; with nothing there the refusal is "There is nothing here to use".
  Use-time rolls have their own RNG keyed by floor, tile and use count
  (`encounter-use/<floor>/<x>,<y>/<used>`), so no other stream moves.
- **Sighting:** `perceive` emits `encounterSighted` when the party's memory of the tile first gets
  the encounter (no state of its own); `announceStart` covers those in view when the run starts.
  It marks the Codex entry `seen`; a fountain's sighting has no log line.
- **AI** (`floors/encounterRules.ts`): `act.use_encounter { kinds?, choice?, maxDetour? }` and
  `cond.encounter_known { kinds? }`. A fountain whose last tasted draught was harmful
  (`floors.observedFountains`) is skipped, and the trace says so. A rule action's optional
  `label(params)` names the trace row ("Drink from a fountain").
- **Possession:** `F` uses what is in reach. An encounter with several choices opens the choice
  picker, fed by `snapshot.domains.floors.interact`.

### Bonus sections (ETH-302)

A sealed extension beside some floors ([design page](design/m56-bonus-sections.html)). It is **stored, not
built**: `Floor.section` holds it, and none of it is in the floor's terrain or in `state.entities` until it
is joined, so exploration totals, the surge, respawn, sleepers, rare uniques and entity ids can't see it.
Keep it that way: nothing but the code below may read `Floor.section.stored`, and no snapshot, event or log
line may carry any of `Floor.section` before its gate is found. The one exception is a gate that a survey's
map shows (ETH-307, below).

**Adding a type** takes three registrations (layout, section and its gate) and an encounter for its reward, then `validateGame` checks them:

- A layout builder, sim code, registered by id in `SECTION_BUILDERS` (`builder.*`, `floors/sectionTypes.ts`).
  It gets a `SectionDraft`: an all-wall grid the size of the joined floor, the `area` it may carve (inside its
  rock border), the `side`, the `entrance` tile, the floor's depth, Danger, dungeon, Omen risk and party size,
  its own `rng` and `loot` streams, `scale` (area over the smallest size, for monster counts),
  `nextGroupId`, and `bossFloors` and `claimed` for `rollExclusive` (its `dungeon` is
  `draft.dungeon.id`). It adds `features`, `items` and `spawns`. All positions are joined-floor coordinates. It
  must be deterministic, make the entrance floor and leave every open tile reachable from it (`planFloor`
  throws otherwise). The entrance is on the left edge for `right` and on the top edge for `below`, anywhere along it, a
  corner included: a layout can't assume it is in the middle.
  Loot: `placeLootItem` takes a `FloorDraft`, so a builder that calls only `rollItemProperties` (with
  `draft.risk`) gets Prospector's Eye's enchant and special bonuses but not the affix one, and a builder that
  uses `placeLootItem` must not reuse the floor's affix stream indexes (`items/affix/<floor>/<n>`).
- A gate feature of its own (`defineFeature`): name, description, Codex `hint`, and `states.sealed` and
  `states.open` looks that differ in character, not only color. No two types share one.
- A `BonusSectionDef` in `BONUS_SECTIONS` (`content/bonusSections.ts`): name, description, `gate`, `builder`,
  `reward` (the `encounter.*` the section is visited for, ETH-383: the layout places it inside, and the AI
  uses it), `needsNextFloor`, `heals`, and `size.small` / `size.large`, the size beside a 64x32 and a 112x56 floor (linear by
  floor area between). A section on the right must be no taller than the floor, one below no wider.

The shipped game registers the Collapsed Survey (ETH-307, below), the Treasure Vault (ETH-304: `content/treasureVault.ts`, its builder
`floors/treasureVault.ts`) and the Elder Grove (ETH-305: `content/elderGrove.ts`, `floors/elderGrove.ts`,
below), the Silent Bellfoundry (ETH-306: `content/silentBellfoundry.ts`, `floors/silentBellfoundry.ts`,
below), the Trial Hall (ETH-308: `content/trialHall.ts`, `floors/trialHall.ts`, below), the Ember Glassworks (ETH-311,
below) and the Cold Crucible (ETH-312: `content/coldCrucible.ts`, `floors/coldCrucible.ts`, below), all registered in
`domains.ts`. `tools/testSection.ts` registers one more for tests and
`npm run sim -- --test-section`; nothing under `src/` imports it.

**Run config.** `openSections` lists the types the guild can open (ETH-301 fills it, ETH-303 reads it);
generation never reads it. `bonusSections` is `'all'` (default), `'none'` or `{ chance }`, where each type
rolls on a stream of its own. `checkRunConfig` validates both. A real run gets
`{ chance: BONUS_SECTION_CHANCE }` (0.4, `content/bonusSections.ts`) from `buildRunConfig` (ETH-406), a
Rematch included. The sim's default stays `'all'`, so tests force every type and a run saved without the field
keeps every type. The headless harness uses the live chance too, except with `--test-section`, which builds every
type so the test section is there; `--bonus-sections all|none` forces either. Its header, `--json` report
(`sections`) and `--compare` table say which was used. A `--compare` ref from before ETH-406 builds every type it has by
default, so compare across it with the flag.

**Generation** is the last step of `planFloor`, after the stratum boss hooks, so it changes nothing else.
`chooseSectionFloors` picks floors from the seed, the strata and the registered types: one per floor, one of
each type, spread over strata; floor 1 and mini-boss floors only when nothing else is left; a
`needsNextFloor` type never last; hand-built floors none. `findGate` picks a wall tile beside a reachable
dry floor tile with a straight run of rock to the right or bottom edge that touches no other open ground,
with no door or stairs beside the approach along that wall. If
neither side works the section is left out with a `FloorPlan.notes` line. A type a built floor already
holds is not placed again, so a save carried across new types or another placement mode keeps one of each.

**Reach population (ETH-432).** Builders call `reachPopulation` in `floors/sectionDensity.ts` for
`round(base × draft.scale × multiplier)`. Use 1.25 for guards, tenders and ambush places, or 1.5 for
Vault patrol members and Grove predators. Apply one multiplier per group, then respect placement
limits. The Vault starts with budgets of six sentries and two patrollers on one loop. Sentries and
patrollers draw from the same section RNG, so changing the sentry count can change the patrol's
species. The floor budget, gate and section loot use separate logic. Generation leaves already
stored populations intact. The Trial Hall fight and the single Crucible Guardian stay fixed.

**Headless hashes** cover the stored sections. With a type registered, a T0 identity comparison must set
`bonusSections: 'none'` (`npm run sim -- --bonus-sections none`) or ignore the state hash. `--open-sections`
gives the headless guild every live type's chart, so parties visit; `--open-test-section` does the same for
the test section alone.

**Tests** must hold with and without live types. One about section behavior on the test section calls
`hideShippedSections()` (`test/onlyTestSections.ts`), or generation could give its floor a shipped type.

**Stored** (`BonusSection`): `type`, `side`, `gate`, `approach`, `tunnel`, `entrance`, `area`, and until
joined `stored` (the area's terrain plus the planned features, items and spawns). A migration that rewrites
monsters, items or features must rewrite the stored ones too.

**`joinSection(state, floorId)`** enlarges the floor and the party's memory, re-keys what is stored by tile
index (`FloorMemory.features` and the items domain's `known`; nothing else in the state is), carves the gate
and tunnel, creates the contents and drops `stored`. It returns false if there is nothing to join. Floors
only grow right or down, so no position moves. Decision and path caches live for one decision; don't hold a
wrapped grid of the floor's terrain across the call. It also renumbers the section's monster groups past those on the
floor, and `floorTurnCap` counts a joined section's area. The return surge and respawn work on the joined
grid as it is; on a cave floor the surge's pockets are found afresh over the whole of it, so they shift a
little. It also marks a gate already seen as open. It emits nothing.

**Gates (ETH-303).** The gate is a `gate` feature part (`section`, `open`), `floors/gates.ts`.

- **Made on sight.** `perceive` creates the entity the first time the stored gate tile is in view
  (`floors/gateSight.ts`) and emits `gateSighted` (with `charted` when the run holds its chart, which the
  log words accordingly); `announceRememberedEncounters` covers one in view at
  the start. Until then nothing outside `Floor.section` mentions the section, except that a survey's map
  (ETH-307, below) shows its gate: the party knows it and may visit it before seeing it, though there is no
  entity or `gateSighted` until real sight. Its tile stays rock until
  opened, so movement, sight, targeting and noise need no rules for it.
- **Opening.** A possessed adventurer (a bump into it, as `openDoor` then `openGate`, or F with no
  encounter in reach that has uses left), or a party member once its visit has gathered (below). Never a
  monster. Any of the 8 neighbors works, as for a door.
  `openGate` costs a turn, checks `RunConfig.openSections`, calls `joinSection`, corrects the party's
  memory of the tile and emits `gateOpened`. The open gate is ordinary floor: it is not a doorway, so it
  can be stepped through diagonally. It never closes.
- **Locked.** `gateRefusal` answers a player's request before it is queued with `gateRefused`, naming
  the chart, so no turn is spent. The log counts repeats of one refusal on one line (`logLines`).
- **Its chart** is the upgrade node granting `unlock` of the section id (`sectionChart`,
  `content/sectionCharts.ts`), used for text only; `openSections` alone decides.
- **The AI stays out unless it visits.** `openedSectionTest(floor)` (`floors/openedSection.ts`; `null` with
  no opened section) covers the area, tunnel and gate. The AI asks it through `visitBar(state, actor, goal)`
  (`floors/sectionBar.ts`), which lifts it during a visit: for exploring while the stage is `inside`, and for
  errands (`act.pick_up`, `act.use_encounter`, `act.seek_corpse`) also once it is `done`, while the lead's
  stance still goes into sections. Never while heading out or behind a possessed lead. It limits goals, not
  paths. A new goal that picks a tile from memory or the floor must use it. The explored share of
  `cond.delve_ready` always leaves the section out: it is extra to the floor. Two goals go in on purpose.
  `act.recover_contract_item`: no section stores a contract item, so one lies inside only if a party member
  dropped it there, and skipping it would leave a run the party can't win without the player.
  `act.seek_fallen_ally`: the ally it revives is one of the party's own.
- **The party follows you in.** While a possessed lead stands in an opened section and the party
  isn't heading out (`followsIntoSection`, `floors/rules.ts`), `act.regroup` follows even with
  nothing left to explore, and `act.descend`, `act.gather`, `act.floor_net` and the bottom floor's
  `act.retreat_run` stand down, so no follower walks to the stairs instead.

**Visits (ETH-376).** `floors.sectionVisits[floorId]` is `gathering`, `inside`, `done` or `fled`; the map is
absent until a first visit, so runs without one hash as before. `checkSectionVisit`
(`floors/sectionVisit.ts`, called from `ruleDecide` beside `checkFloorNet`) makes every change of stage
except going in on `openGate`. Conditions and rule actions (`floors/sectionVisitRules.ts`) only read.

- **Setting off** needs: a gate in the party's memory with its chart (`openSections`); a lead who isn't
  possessed, whose stance goes in; no heading out; the floor's turn limit not spent; no enemy seen by any
  member on the floor; a known way to the gate's approach; and the stairs down known, or on the bottom floor
  nothing left to explore. Nothing reads `Floor.section` about a gate that is neither in memory nor on a
  survey's map (ETH-307, below).
- **Stances** (the lead's pick, `content/sectionRules.ts`, `floors/sectionVerdict.ts`): Delve and Fall back
  never go; Cautious goes at 70% combined HP or more, or for a section with `BonusSectionDef.heals` while
  anyone on the floor is below 70%; the rest always go. HP is checked on setting off only. A party that
  passes says why when it leaves (`passNote`, on `act.descend`, `act.gather` and `act.retreat_run`).
- **The baseline row** `cond.section_visit -> act.visit_section` is evaluated before `act.regroup` but, like
  Rally, indexed past `BASELINE_RULES` (after Rally's), so no other rule's index moved. `cond.delve_ready`
  stands down while a section is wanted or being visited.
- **An enemy in sight on the bottom floor.** With the floor explored, nothing else would hold the party,
  so a second row, `cond.section_pending -> act.await_section`, sits ahead of the bottom floor's
  `act.retreat_run` (indexed after the first). Before setting off the party goes after the enemy
  (`floors/sectionHunt.ts`): everyone takes the same foe, the nearest to the lead that the lead has a way
  to, one next to a member before any other; with such a fight on, the whole party goes to it. Otherwise a
  member past the formation's leash walks back to the lead while the rest hold; possessed members are
  neither directed nor waited for. A Cautious lead's party at or below `CAUTIOUS_WORN_PERCENT` combined HP
  neither goes after the foe nor waits, so it goes home. Fighting, shooting, abilities, fleeing, healing, zones and every other way home are earlier
  rules. With no way to any foe it waits. It keeps no state and ends when nothing is in sight (the visit
  then starts, and once `gathering` never turns back to a chase), when the section stops being wanted (the
  floor's turn limit, the Cautious line, heading out) or when waiting or progress stuck detection drops it,
  which gives the section up for good (`sectionGivenUp`, `stuck`) and lets the party go home.
- **Gathering** is `gatheringAt` the approach. Possessed members aren't waited for, and members inside the
  section count. The waits are idle results, so waiting stuck detection bounds them; once it (or progress
  stuck detection) drops the visit rule for anyone, the visit ends (`sectionGivenUp`, `stuck`) for good.
  A wait for a damaging zone is not one of these (`Intent.zoneHold`, `combat/zoneHold.ts`).
- **Inside**, `act.visit_section` walks to the frontier within the section, after cohesion (it yields to
  `act.regroup` when scattered), and steers clear of remembered threats as exploring does
  (`avoidThreats`). Fights, errands and the rest of the baseline are unchanged.
- **The reward** (ETH-383, `floors/sectionReward.ts`). A third row, `cond.section_reward ->
  act.use_section_reward`, is evaluated just before `act.visit_section` and indexed after the other two. It
  walks to `BonusSectionDef.reward` and uses it through `resolveUse`, as any encounter, and the trace names
  it ("Open the chest: ..."). It holds only on a visit: the stage `inside`, or `done` where `visitBar` allows
  an errand, with a lead whose stance goes into sections, so never while heading out, behind a possessed
  lead or after `fled`. It reads the party's memory and only tiles of the opened section. A straggler is
  left to `act.regroup` while that has somewhere to take it; with the floor explored it hasn't, and the
  straggler goes for the reward too rather than turn the party for home. The walk keeps clear of
  remembered threats and of ground the adventurer keeps fleeing (`avoidThreats`), and waits for a damaging
  zone to fade as the walk through the section does (`zoneHold`).
  `BonusSectionDef.reward` must have a limited number of uses (a content check).
- **After the reward** (ETH-383). "Used" is what the party knows: its memory of the reward in the section
  has no uses left, whoever used it, a possessed member included. Then the lead's stance decides
  (`sectionAfterOf`, `content/sectionRules.ts`): Cautious and Reckless leave, so a visit under way becomes
  `done` with `sectionLeft { reason }`; the others explore the rest. It is read on each decision, so a
  stance changed later counts from then on, but a `done` visit isn't reopened. Claimed with the gate open
  before anyone went in (stage absent or `gathering`), under a leaving stance, the stage goes straight to
  `done` with no event, so the errands behind the gate are still run. A party yet to set off for a claimed
  reward behind a gate still sealed passes it and says so.
- **Leaving.** `done` when no section frontier is reachable and no reward is left to get to, the turn limit
  is spent, the party heads out or the stance becomes one that never goes in (while still gathering, that
  last one clears the stage instead). A reward is left to get to while the party remembers it unused and the
  adventurer deciding has a way to it on the grid its walk takes (`rewardWithinReach`), and waiting or
  stuck detection hasn't dropped that walk for anyone. So a section seen whole isn't left with the reward
  unused (by a stance's own row, such as Reckless going down), and one that can't be got to doesn't hold
  the party; the turn limit ends it in any case. The same holds for a gate the player opened on a section
  already seen whole, which the party sets off for.
  `fled` when a member who was fleeing inside is next found outside (`AiMemory.sectionFlight`); the party
  never goes back that run. A `done` or `fled` floor is never set off for again. While `done`, exploring
  stays out, but errands (items, encounters, corpses) may still be run there if the lead's stance goes
  into sections and the party isn't heading out (`visitBar`).
- **The bigger floor:** `floorTurnCap` counts the joined area, the explored share does not, and the surge and
  respawn work on the joined grid.

**Elder Grove and curtains (ETH-305).** `section.elder_grove` (38x24 to 52x32, `heals`): a ring of
trees (rock; no terrain of their own) with a base roll of three or four predators scaled as patrols, round a walled
clearing whose one-tile opening faces away from the entrance. The opening holds the feature part
`{ kind: 'curtain'; inside }`, and the clearing holds the keepers, its `reward`. `sim/shelter.ts`
(`curtainsOn`, `isSheltered`) is the one place that says what is sheltered: the curtain's tile and
`inside`.

- **Movement.** Party members treat a curtain as a doorway: straight through, never opened or
  closed. No monster may stand on it or inside: `stepBlocker` refuses (so `move` and `pushBack` do
  too), `floorPathGrid` walls off `inside` (the curtain's tile stays passable, so foes still close on
  someone standing on it), `spawnMonster` throws, respawn and the surge skip those tiles and
  `arrivalTile` takes them as `barred`. Invariant `floors.shelter`. A new way to move or place a
  monster must go through one of these.
- **Sight.** A curtain blocks sight both ways in `sightBlockers` and in `ui/input/targetSight.ts`, so
  bolts, throws and fields of view stop at it. The curtain's own tile can still be targeted, and a
  zone centred on it never covers `inside`. Its tile is the one blocking tile someone can stand on, so
  `SightBlocker.standable` has `computeFov` see it only when the view is symmetric, as open ground:
  whoever sees someone there is seen back. The party's memory and the drawn mask (`perceive`,
  `partyVisible`) still show the curtain wherever light reaches it, as a wall.
- **Reward.** Where a reward leaves items beside it (the keepers), a stance that leaves once it is
  claimed collects those first: `checkSectionVisit` keeps the visit `inside` while `act.pick_up`'s own
  judgment (`pickUpTarget`) finds any of them someone wants, can carry and can reach.
- **Living keepers (ETH-310).** Joining the Grove replaces the stored encounter anchor with two or three independently seeded `party`-faction actors outside `state.party` and moves the encounter part to `Floor.section.grove`. A physical party entry activates their local patrol, melee and retreat AI. Their own field of view and the live floor drive that AI. Party decisions use visible keepers and ordinary memory. A living adjacent keeper supplies the shared ETH-116 interaction and its stored claim tile gives Cautious and Reckless the pickup reference. Version 76 preserves static offers in older, already-open Groves and spawns keepers normally when a sealed Grove first joins. Keeper attacks, wounds and deaths respect party sight and their kills pay no party bounty or kill reward.
- **Plural names.** `EncounterDef.plural` gives "the grove keepers" where a text would say "a".
- **Events.** `curtainSighted { actor, feature, def, floor, pos }`, once, for the log and the Codex.

**Silent Bellfoundry, dormancy and the Bell ward (ETH-306).** `section.silent_bellfoundry` (44x16 to
60x22): two halls side by side with one wide gap, the entrance in one and `feature.silent_bell` against the
far wall of the other, casting moulds (the feature part `{ kind: 'scenery' }`, walked over; `scenerySighted` teaches the Codex and stays out of the log) and
`round(8 × scale × 1.25)` dormant sentinels in pairs (a final trio for odd counts) on distinct tiles
along the top and bottom walls. The dividing wall moves
aside so that any entrance on a `below` section's top edge stays in the first hall.

- **Dormant** (`MonsterPart.dormant`, always with `asleep`; `NewMonsterOptions.dormant`; a def says so with
  `dormant: true`, which the Codex reads). No proximity or noise roll, no RNG draw, no alert
  (`broadcastAlert` skips it) and `wakeUp` refuses it. Only `wakeDormant` wakes it, with its group: called
  where HP drops (`strike`, the `damage` effect) and by the bell. A new way to take HP off a monster must
  call it too. A status may sit on it, but `rulesOf` gives it no Feared or Taunted rule until it wakes, and a
  damaging ground zone wakes it from `zones.ts` so the log names the zone. Invariant `combat.sleep` (a
  dormant monster has chosen nothing but sleep).
- **Bell** (`encounter.silent_bell`, once, `reach: 'adjacent'`): `fragments` 8, then `bellWard` (percent of
  maximum HP) on every living member on the floor, then `wake` (every dormant monster on the floor, alerted
  to the ringer; `encounterWoke`, which gives no count). Both outcomes live in `floors/silentBell.ts`.
- **Bell ward** (`status.bell_ward`): a `shield` status with `StatusDef.untilSpent`. Its `remaining` is 0:
  it never ticks, and no cure, strip, floor change or new application touches it (`applyStatus` throws;
  `grantLastingShield` puts it on once). `absorbShield` spends timed shields first. `strike` still fires the
  struck and hit triggers when any of a blow got past the timed shields into it (`lastingShield`). The UI
  shows "until spent" (`ui/shell/statusLeft.ts`).

**A section's own monsters (ETH-387, `combat/dangerScaling.ts`).** A `MonsterDef` with
`section: 'section.*'` belongs to that bonus section. It must be `handPlaced` (so no pool,
out-of-depth pick, surge or respawn draws it, and generation's random sleep roll never puts it to
sleep, though its section's builder may place it asleep) and can't be `rare`; the Codex says
it is found only there and grows with the floor. Its band is kept low, and it should set `danger.peak`:
`ownDanger(def)` is `peak`, else the middle of the band, while the food rules read `peak`, else `max`.
A unique one is still "a named foe" to the food rules, and needs no stratum to place it. `scaledToDanger(def, danger, base?)` returns the overlay that raises it to
`danger` (`base` itself when the gap is 0 or less): `dangerGapOverlay(from, to, base?)`, the same
gains per point as a Roused local, with no title. A section builder passes it to `newMonster` with
`draft.danger`; an encounter uses `spawn` with `scaled: true`.

**Collapsed Survey (ETH-307).** `section.collapsed_survey` (40x16 to 54x22, `needsNextFloor`, so never
on the last floor): a rubble gallery, one two-wide opening, and a camp with the notes in its middle.
`content/collapsedSurvey.ts`, builder `floors/collapsedSurvey.ts`.

- **Ambush.** `BonusSectionDef.ambush: { monster, count }` (`monster.rubble_burrower`, base count
  four, scaled as guards). The builder sets `SectionDraft.ambush = { area, places }`, stored as
  `BonusSection.ambush` (none with `monsters: false`). It is secret: no AI, snapshot or event reads it.
  The floors domain's `turnEnd` hook (`floors/ambush.ts`) springs it after the first turn that leaves a
  living party member, possessed or not, inside `area`, however it got there: each monster is scaled
  with `scaledToDanger` and placed on its place or the nearest free tile, with no RNG draw, and the
  field is deleted. Event `ambushSprung`.
- **The reward waits** (`floors/ambushHold.ts`, any section whose def has `ambush`). Once it has sprung,
  while anyone in the party sees an awake threat, `act.use_section_reward` goes after it (`huntForSection`,
  so the party stays together) instead of walking to the reward, and `checkSectionVisit` doesn't end the
  visit for lack of anything left to reach. With the visit already `done` it only stands down. A threat
  the lead has no way to doesn't hold the reward back, and before the ambush springs nothing does.
- **Notes.** `encounter.survey_notes` (one use): the outcome `mapNextFloor` and 12 Fragments, read by the
  existing reward rule (`act.use_section_reward`). The new events are `floorCharted` (read) and
  `floorMapped` (laid over the party's map). A floor already visited is mapped at once; else its id waits
  in `FloorsState.mapPending` and the `stairs` action maps it on arrival, before the arrival triggers
  (so Lay of the Land finds the stairs known). No floor is built early.
- **The map (`floors/mapReveal.ts`).** `FloorMemory.mapped?: { terrain, features }`, never written into
  `memory.terrain`. Allow-lists: floors, deep water, fire vents, spore beds, the walls beside them; doors (drawn shut), stairs and
  a section's gate. A rock tile is on it only if one of its 8 neighbors is ground the map shows, so solid rock,
  and rock beside only an opened section's ground, stay unknown. Never a creature, item, encounter, cache or curtain, nor an opened section's area or tunnel. A
  sealed gate is put on the map without its entity, which is still made, and announced, at first real
  sight. `joinSection` grows the map and takes the gate and tunnel off it.
- **Seen wins.** A tile the party has seen is read from its memory. `knownCells` and `knownFeatures`
  (`perception.ts`) merge the two, and return the memory's own objects on an unmapped floor.

| Reads the map | Sees only what was seen |
|---|---|
| `memoryPathGrid` (terrain, doors), so every adventurer path | `explored`, stuck detection, the floor turn net |
| `knownStairs` (descend, gather, retreat, escort, stairs hunch) | remembered encounters, fountains, a used reward, `sectionFrontier` |
| `chartedGate` and the cache skirt's known stairs down | cache rooms, known items, corpses, threats |
| the frontier (`mappedFrontier`) | `announceRememberedEncounters`, `rememberedTerrain` |
| the snapshot (`floor.mapped`, `FeatureView.mapped`), the map and tooltips | `partyVisible`, targeting, zones |

On a mapped floor the frontier is every unseen mapped tile the actor can walk to, plus known tiles next
to ground that is neither seen nor mapped; unseen rock on the map draws nobody.

**Trial Hall (ETH-308).** `section.trial_hall` (32x20 to 44x28): one open hall with single-tile
pillars and `feature.challenge_stone` in the middle. Nothing hostile is placed in it.
`content/trialHall.ts`, builder `floors/trialHall.ts`.

- **The strike** (`encounter.challenge_stone`, once, `reach: 'adjacent'`) is a `spawn` outcome:
  `monster.trial_champion` `scaled` and `above: 2` (two Danger over the floor), `lootTier: 2` (an elite
  to tactics, carrying no gear), and a `retinue` of two `monster.trial_second` at the floor's Danger.
  All three share one group and one `encounterSpawned` event, and none stands on a feature. `above`
  needs `scaled`; `prize` needs a count of 1.
- **The prize** is `MonsterPart.prize` on the champion (`run/prize.ts`). `killActor` pays it whatever
  killed it, once: `prizeWon`, then 28 XP x floor depth to each living party member on the floor
  (`grantXp`, reason `trial`), then `fragmentsAwarded` for 10. Snapshots show only `prize: true` on a
  monster in view. No Fragments at the strike.
- **Mastery.** `track.xp` folds `prizeWon` into the optional `trialMastery`, and `masteryShares` adds
  it to each class in the party once, enlarged by the Mastery bonus percent, kept through a wipe.
- **When the AI strikes** (`floors/sectionChallenge.ts`, any section whose def has `challenge`). The
  stance's entry rule must still hold and no living member on the floor may be below the HP they flee
  at; otherwise, while the visit is `inside`, the reward row is skipped (the trace note carries no HP
  reading or name, so it logs once), the visit ends once there is nothing else to see (`sectionLeft`
  with the full reason), and the stone is not come back for. Then the party hunts any
  threat in sight, gathers beside the stone and strikes. A possessed adventurer strikes at will.
- **While the champion lives** (`challengeStands`, read from the monster) a leaving stance stays, and
  with the hall seen and the champion out of sight the party waits at the stone. Waiting stuck
  detection bounds that and gives up the section. Fleeing, heading out and retreat are unchanged.

**Ember Glassworks (ETH-311).** `section.ember_glassworks` (38x22 to 52x30): a catwalk along the top
and one along the bottom, joined by a landing at the entrance and the Heart-Furnace deck at the far end, so
there are two ways out wherever the gate put the entrance. Fire vents lie between, with four 3x3 piers in
them. `content/emberGlassworks.ts`, builder `floors/emberGlassworks.ts`.

- **Fire vents** (`Terrain.FireVent`, code 3, `^` in floor text): walkable and seen across, with nothing
  placed on them (`checkDraft`, invariants). `scorchOnVent` (`sim/vents.ts`) applies Burning for 2 turns on
  stepping in (moves, swaps, pushes) and at the start of a turn on one, past status resistance: a resisted
  burn would end with the turn it was caught in and never bite. `ventScorched` names the cause. Goal maps
  charge `VENT_PATH_COST` (40), so a vent is crossed only without a reasonable way round; `fleeingGrid`
  charges a runner `VENT_FLEE_COST`; single steps chosen without a grid ask `shunsStep`. Creatures with the
  `firewalker` template tag (`walksFire`) pay and feel nothing. A grid without vents is unchanged.
  A trace prints steps, not price, for a walk across one (`turnsTo`).
- **Getting off** (`combat/ventAi.ts`). `act.leave_vent` is not walked with the baseline rows: `chooseRule` puts
  it in place of a decision that would keep a creature that burns on its vent (any wait, rest or wander; a blow
  or shot that can be made from dry ground; with 4 HP or less, anything but moving). Walks carry on, so a
  crossing never turns back at each step. A flight whose vents would kill takes a dry way or none, or the
  shortest way off (`planFlight`); an adventurer's walk that would kill is decided again with vents shut
  (`walkWouldKill`, `AiCtx.cache.dryOnly`), and from a vent it gets off. The burn is counted as 2 a vent plus
  one more bite; shields and healing are not counted. None of this runs on a floor without vents.
- **Guards** (base count five, scaled as guards, two in five on piers) are the floor's own monsters, all
  `template.ember_touched`. A `MonsterTemplateDef.section` template is never rolled (`rollsOnItsOwn`).
- **Flares** use two trigger kinds, `trigger.first_blow` (given or taken) and `trigger.below_half` (any
  damage), each fired once per monster and remembered in `MonsterPart.fired`. A creature with neither
  trigger records nothing.
- **The brazier** (`encounter.ever_burning_brazier`, once, adjacent) removes harmful statuses, then grants
  `status.hearth_kindled` for 150 turns, then pays 7 Fragments, for every living member on the floor.

**Cold Crucible (ETH-312).** `section.cold_crucible` (36x22 to 50x30): a one-wide throat into a
cross-shaped hall with `feature.quench_anvil` on the dais, a deep-water trough each side and an alcove
above and below. It posts one Guardian from the floor's pool at Danger + 1, carrying
`template.quench_bound`, and three to four tenders (base count two, scaled as guards and capped at four).

- **A section's own template** has `MonsterTemplateDef.section`: only that section's builder puts it on a
  monster (`rollsOnItsOwn` keeps generation off it) and the Codex says where it is found.
- **Leash** (`MonsterPart.leash { post, coverUntil? }`, beside `homeRoom`; `combat/leash.ts`). Its own
  steps and paths never leave the room (`stepBlocker`, `pathGridFor`, `combat/leashBounds.ts`); a shove
  can, and it then walks back. `leashRules` wraps its rules: it engages only foes it can strike from
  inside, takes cover when a foe outside can see it or its post, holds cover `LEASH_COVER_TURNS`, and
  walks back by a way no such foe sees. With any foe inside the room, seen or not, it starts no cover,
  and if its post is under fire it goes to find that foe. Shoved out, it strikes a foe that holds its
  way home. `act.leash_engage` counts as pursuit for `isThreat`. It does not heal.
- **Lock** (`EncounterDef.lock`, `MonsterPart.guards`; `floors/encounterLock.ts`). An encounter is locked
  while any monster guarding it lives, read from the entities, so any death opens it and a run without
  monsters has no lock. `pickChoice` gives the reason, `FeatureView.locked` the tooltip, and
  `floors/sectionLock.ts` has the party gather at it and fight what it sees. The AI's memory of a
  locked reward keeps the visit open.
- **Temper** (`temper` outcome; `floors/temper.ts`). Each living party member on the floor gains one rank
  of base enchantment on the main hand or on body armor/shield, else any worn piece under the cap,
  identified and uncursed; with none, `salvagePerDepth` gold per floor of depth. Events `tempered` and
  `temperSalvaged`. `temperChoice` picks by stance and counts an unidentified piece as raisable.
  Automatic tempering excludes kept cursed bargains from the preferred slots, fallback
  slots and salvage cleanse. A matching reward answer or possession allows them.

### Decision prompts (ETH-226)

A prompt offers two choices at a moment the party's tactics would otherwise decide alone. It is the
`prompts` domain (`src/sim/prompts/`, last in `domains.ts`), and only a run with `RunConfig.prompts`
(Prepare sets it; the harness has `--no-prompts`) opens any.

- **Kinds** (`kinds.ts`): `fork`, `reach`, `reward` (the challenge stone or the anvil), `cache` and
  `curse` (ETH-105, `curse:<floor>:<x,y>`, backed by `curseVerdict` and `CURSE_BASELINE`).
  Each says when its moment has come (`find`), when it has passed (`passed`) and what it shows
  (`face`, with the stance's choice and reason). A prompt is only built from what the party knows.
  Nobody is asked while the lead is possessed or the party is heading out, and a fork isn't asked
  when the route was fixed on Prepare.

- **Mid-run cursed modifiers (ETH-105):** `src/content/cursedModifiers.ts` defines the Black well
  and six bespoke rare/ultra-rare curses (kept out of `BUNDLES` and validated via `cursedModifierProblems`).
  `CURSED_PLAN_HOOK` (`src/sim/floors/cursedEncounters.ts`) places encounters on isolated RNG streams
  gated by `RunConfig.cursedModifiers` (bounded by `configDepthRange.min - 1`, never leaking rolled depth).
  Flag-driven mechanics live in `src/sim/stats/cursedEffects.ts` (`PROVIDER_GILDED_YOKE`,
  `PROVIDER_FLICKERING_DARK`, `tickFlickeringDark`, `onDeathsWake`), and `holdsTrigger` checks active
  `runModifiers` so `Blood-Roused Dark` triggers `trigger.below_half` across monsters. Persisted optional
  fields: `StatsState.eclipsePhase` and `StatsState.cursesTaken` (`STATE_VERSION` 78), and
  `RunRecordOmens.curses` (`historySlice` v13).
- **A new kind needs:** its id in `PROMPT_KIND_IDS` (`answers.ts`); a `PromptKindDef` in
  `PROMPT_KINDS` (`kinds.ts`); the rule that reads its answer (`promptAnswer`), or the choice does
  nothing; its words in `ui/shell/logText/prompts.ts`; its row in Options (`OptionsPanel.tsx`);
  Codex text where the moment is described; and, if it names a Reach, `subject` in `rules.ts`. The
  compiler asks for the table entry, the words and the row, not for the rest. More than one moment on
  a floor also needs a tile in the id.
- **Heading out hides every prompt** (`shown` in `rules.ts`, and `askable` in `kinds.ts`). ETH-225
  will have to handle that.
- **State** is `moments` by prompt id (`fork:<floor>`, `reach:<floor>`, `cache:<floor>:<x,y>`): the
  answer, and whether it has closed. A moment opens once. `promptsStepEnd` closes, opens and keeps
  the stored stance choice up to date.
- **Unanswered changes nothing.** Opening a prompt draws no random numbers and no rule reads it, so
  a run with prompts and no answers has the same events (bar the prompt ones), draws and state as a
  run without. `test/sim/decisionPrompts.test.ts` holds that.
- **Answering** is the `answerPrompt` command, refused with one reason for anything not on screen, so
  a refusal gives nothing away. A fork has no store of its own: its answer is `orderRoute`. The other
  answers are read with `promptAnswer` where the stance is read (`sectionEntryFor`,
  `sectionVerdict`, `strikeDecline`, `temperChoice`, `avoidedCacheRooms`). An answer never overrides
  a safety rule: the flee line, fleeing, turning for home and the floor's turn limit.
- **Events:** `promptOpened` (marked `answered` for a fork already ordered, which pauses nothing),
  `promptAnswered` and `promptClosed`, which carries the stance's reason only when the stance decided
  and nothing else logs it: not after an answer, nor for what the player did while controlling someone
  (`byHand`).
- **"Go in"** takes the party in; inside, the stance's own rules apply again. At a challenge stone it
  means "Strike" only under a stance that never goes in. A stance change with the lead inside drops it.
- **Pausing is the host's and the UI's.** `SimHost.setPromptHold` names the kinds that pause; a paced
  or inline host stops on the step that opens one, never at Max, and reports it (`onHeld`).
  `ui/shell/promptPause.ts` counts the player's wait (`uiStore.promptWait`) in real time and resumes.
  On delivery the UI keeps only IDs whose kinds still pause under the current options. Each snapshot
  removes closed prompts from the wait, including those closed by a possessed adventurer. When the
  last one closes, the UI cancels the timer and resumes a live run paused for those prompts.
  A pause or speed change by hand drops the countdown, and a run already paused (auto-pause, the
  player) never gets one. Retreat ends the pause at once.
- **Screen:** `ui/shell/PromptStrip.tsx` also shows route buttons when no fork prompt is asking.
  Both button styles use `signLines`. Each fork prompt carries the visible signs from its own
  floor in `PromptView.forkBranches`, so changing the camera cannot change the tooltip.

### Spore beds (ETH-325)

`Terrain.SporeBed` (code 4, `"` in floor text), in `sim/sporeBeds.ts`. Set by `RunConfig.sporeBeds` (Prepare and the
harness set it; left out, a run has none). Only strata with `StratumDef.sporeShare` grow them: the Mycelial Warren.

- **Placement** (`placeSporeBeds`, after `placeTraps`, the last step of `planFloor`, generated floors only): patches of
  4 to 10 tiles, never against each other, to about `sporeShare` of the open tiles, on the stream `spores/<floor>`.
  Only the terrain changes. Plain floor only, never within 2 of stairs or a gate, under a start, feature, item, trap,
  spawn or patrol waypoint, or in a section's ground. The shortest four-way way from the stairs up to each stairs down
  is kept off them first (`shortestDryPath`).
- **Ground during a run.** A bed takes whatever plain floor takes: run-time placement asks `isFirmGround` (arrivals,
  surges, wandering, hatching, revival, patrol waypoints). Generation steps still ask for `Terrain.Floor`, since no bed
  exists yet. The room finders do too (`builtCavePockets`, `detectFloorRooms`), and the return surge calls them during a
  run, so `buildSurgeFloorContext` hands them a copy of the floor with its beds turned back to plain floor.
- **Effect.** `stepCost` is `SPORE_STEP_COST` (150). `drowseOnBed`, called wherever `scorchOnVent` follows a move
  (move, swap, shove, pull), applies `status.drowsy` for 3 turns from ground that isn't a bed, through the normal
  status path. The Fungi and Mossfolk families (`isSporeNative`) pay and catch nothing. `sporeBedCrossed` is emitted
  for the party only; the log takes the first of a run, as it does `waded`.
- **Out of sight.** A monster's statuses from a bed are `visible: false`, its waking included: a Drowsy with no
  inflicter is hidden like the censer's Hobbled.
- **Paths** charge a bed `WATER_PATH_COST` (3) on both grid builders and mark it in the `water` mask, so a flee map
  measures threat distance in plain steps. `Passability.sporeNative` charges a plain step, apart from `swimmer`.

### Traps (ETH-046)

Five kinds in `TRAPS` (`content/traps.ts`), with the sim in `sim/traps/`. Set by `RunConfig.traps` (Prepare and the
harness set it; left out, a run has none). A leaf-first module set: `record.ts`, `spot.ts`, `spring.ts`, `place.ts`,
`caches.ts`, `actions.ts`, `rules.ts`.

- **Hidden until met.** An unfound trap is a `Floor.traps` record and nothing else: no entity, so no snapshot, event,
  memory or log line. Noticing, marking or springing it removes the record and adds an entity with the `trap` feature
  part (`spent` once it can't go off again), which memory holds like any feature.
- **Placement** (`placeTraps`, the last step of `planFloor`, generated floors from depth 2): 1 to 3 a floor on the
  stream `traps/<floor>`, weighted to corridors and the approach to a guarded cache; only plain floor, never within 2
  of stairs or a gate, on a feature, item or spawn, or in a section's ground. Damage share is fixed by the floor's
  Danger at placement.
- **Springing** (`springTrapAt`): the party's own moves and swaps, any shove or pull, and a failed disarm. A monster's
  own steps never. A status it puts on carries `StatusSource.trap`, so a death by it names the trap (`trap` killer).
  One sprung out of sight marks its `trapSprung` `visible: false`, and `EffectCtx.visible` carries that to the
  `damaged`, `shieldAbsorbed`, `statusApplied` and `statusResisted` events of the same blow, which stay out of the
  log. A death by it is still logged with the trap as the cause.
- **Noticing** (`perceive`, only when it emits): within 4 tiles and in view, `trapSpot - difficulty` against a roll
  fixed by seed, floor, tile and member (`traps/spot/...`), so it is never rerolled and needs no saved state.
- **Searching** (`search`, or a turn resting): reach 6, +30. `Floor.trapWork.spots` keeps one spot per trap found or
  sprung and per guarded cache approached, so no search repeats, after a load included.
- **Paths** price a known armed trap like a fire vent (`memoryPathGrid`); a runner's grid and the trace don't.
  `floorPathGrid`, the monsters' own, ignores traps.
- **Disarming** (`rules.ts`): a step that would still land on a known trap is replaced in `chooseRule`. The free
  member with the best Disarm on the floor goes and tries once (`traps/disarm/...`, fixed per tile); the blocked one
  waits (`Floor.trapWork.jobs`) and tries itself after 20 turns. One try always ends the trap. Someone fleeing
  crosses. Nothing here turns the run back.
  - Nobody waits on harmful ground, a fire vent, beside a foe, with a threat in sight or within a seen foe's bolt
    range: they try the disarm at once. It ends the trap either way, so it can't loop.
  - A step nothing calls for (wandering, leaving a zone, falling back, keeping range) skips known traps as it skips
    vents (`shunsStep`, `trapsClosed`), so a trap that blocks nothing is never disarmed.
  - Members behind a waiting one queue (`queueBehind`) instead of trading places with it; the disarmer passes.
  - The bottom floor's nothing-left retreat (`cond.bottom_floor` with `act.retreat_run`) waits while a trap's status
    holds someone on that floor. Every other retreat (orders, stances, contracts done) goes ahead.
- **Kills:** a monster an adventurer shoves or pulls into a killing trap is their kill (`ActorPart.trapKill`, or
  `StatusSource.shover` for a firepot's burn), with the trap as `died.cause`. A party member shoved or pulled onto a
  trap that drops them dies by the trap, with no `killed` event, whatever code settles the death (`ActorPart.trapKill`).
- **Tripwire Ledger** (`RunConfig.trapLedger`): each trap has a 20% chance a rank to be marked on arrival, rolled from
  its tile, so a higher rank keeps a lower one's marks. A mark is a memory feature on a tile whose terrain stays
  unseen: not explored ground, no frontier change and no `mapped` layer. The snapshot flags it `marked`.

### Items (ETH-061)

All in `src/sim/items/`; content in `src/content/items.ts`.

- **Content:** `ItemDef` = `{ glyph, category, weight, value, stack?, bundle?, gear?, loot? }`.
  Categories (`ITEM_CATEGORIES`): `potion`, `scroll`, `food` (ETH-054 fills it), `weapon`,
  `armor` and `jewelry` (worn: see Equipment below), `relic` (ETH-024; never thrown out to save weight, though a contract item drops where its bearer falls), `gold` (goes to the purse),
  `junk`. `isJunk(def)` (category `junk` or tag `junk` / `corpse`), `isUsable(def)` (its bundle
  has `effects`) and `healAmount(def)` read a def. `bundle.effects` run on use; `bundle.modifiers`
  and `triggers` apply while gear is worn (ETH-043). `bundleOf(itemId)`
  works, since the field is called `bundle`.
- **Instances:** `ItemInstance = { def, qty, origin? }`, plain data. Every field but `def` and
  `qty` is an **item property** (below, ETH-118): optional, so no migration, and `canStack(a, b)`
  goes by each property's `stacks` rule. `addToStacks` merges up to the def's `stack`.
- **Where items are:** on a floor, an entity whose `def` is the item id with an `item` part (the
  instance); `placeItem(state, floor, pos, item)` adds one (merging), `itemsAt` / `floorItems`
  find them. Carried, an entry of the actor's `inventory: { items: ItemInstance[] }`
  (`ensureInventory`, `inventoryOf`, `addToInventory`, `takeFromInventory`). Adventurers get the
  part on their first pickup. A `FloorPlan` may list `items`; `addFloor` creates them.
- **Weight:** `carryWeight(state, entity)` against `carryLimit` (the `carry` stat, from
  attributes); `isOverloaded`.
- **Value:** `itemValue(state, item)` (whole stack) and `unitValue` (one) are the only scoring
  function. They start from the def's `value` and apply `ITEM_VALUE_HOOKS` (`value.ts`) in
  order. The first, `value.properties`, applies each item property's `value`; worth that belongs
  to one property goes there, not in a new hook.
- **Wanting and dropping:** `wantsItem(state, actor, item)`: never junk; always gold and relics;
  otherwise only if every one of it would stay after the pack shed its surplus and the rest fit.
  A clear upgrade the overloaded equip rule would put on (`equipSlotOf(verdict, false)`, the same
  test as `bestUpgrade`'s `swaps: false`) is wanted whatever it weighs. A change of weapon kind for
  the Range pick is not (ETH-362): the overloaded rule leaves it in the pack, so the planner judges
  it by weight like anything else, and `act.wield_by_pick` takes it up once the pack is within
  Carry. The weapon it replaces frees or adds weight then, so something left for it may be fetched.
  **The drop planner** (ETH-362, `inventory.ts`): take droppable units by value per weight, lowest
  first, the latest entry on a tie and `keep` entries after all others, until the pack is within
  `carry`; then give back, in the reverse order, every unit that still fits. The first stack left is
  dropped first (`nextSurplus`), and planning again gives the rest, so nothing is saved. The drop,
  salvage, stash and hand-over rules and `wantsItem` all use it, so the AI never picks up what it
  would drop, nor takes back what it just dropped to get within Carry.
- **Actions:** `pickup { item? }` (an entity id, default the top item on the tile; gold goes to
  `state.domains.items.gold`), `drop { index, qty? }`, `use { index }` (runs the bundle's effects
  through `runEffects`, source = the item id). Events: `itemSighted`, `pickedUp` (with `value`),
  `goldPickedUp`, `dropped`, `used`; all carry `floor` and `pos`. A `pickedUp` worth at least
  `NOTABLE_ITEM_VALUE` is the `valuableFind` highlight.
- **Memory:** the party remembers items it has seen in `state.domains.items.known[floor][tile]`
  (`KnownItem { def, qty }` lists, stale copies like remembered features). The items
  `turnStart` hook updates it for each party member before it decides (`noticeItems`, emitting
  `itemSighted`); pickup and drop refresh their tile (`rememberTile`). The AI plans on it.
- **Generation:** `gen.loot` (in Hewn Halls after `gen.stairs`) puts `minItems`–`maxItems` items
  on free room tiles, chosen from `lootTable(depth)` by `loot.weight`; gold piles are multiplied
  by the depth.
- **Better finds (ETH-190):** *Prospector’s Eye* becomes `RunConfig.lootMagic` (ranks, 0 to `MAX_LOOT_MAGIC`,
  left out when unowned). `floorRisk` turns it into `FloorRisk.enchantBonus` (added to any Omen's),
  `affixBonus` (added to `affixChance` in `placeLootItem`, at most 1; an affix chance of 0 stays 0) and
  `specialBonus` (added after `LOOT_SPECIAL_MAX_CHANCE`). The numbers per rank and their wording are in
  `src/content/lootMagic.ts`. Floor, niche and bonus-section loot read the same risk object. As with
  Cursed Hoards, a roll that now succeeds draws again from the loot stream, so later items can differ and
  land on other tiles; later placement steps skip tiles holding items, so a cache, a guardian or another
  monster can then stand elsewhere. Terrain, starts, stairs, the item count and which monsters the floor
  has stay the same. Monster drops and the AI's `hiddenGearMargin` don't count it. The run logs it once
  (`prospecting`).
- **Snapshot:** `snapshot.domains.items` = `{ gold, members[id]: { items: ItemView[], weight,
  carry }, floor: FloorItemView[] }`; `floor` lists items in view now and remembered ones out
  of view, bottom first per tile. The map draws them over features; the selected party card shows
  the pack and the gold.
- **Codex:** `itemSighted` and `pickedUp` mark an item `seen`, `used` and `equipped` mark it `used`.

### Equipment (ETH-043, ETH-111)

Content in `src/content/items.ts`, sim in `src/sim/items/equipment.ts` (worn gear and slots), `gearVerdict.ts`
(comparing and weighing gear), `gearUpgrade.ts` (what the AI puts on) and `actions.ts`.

- **Slots:** `EQUIP_SLOTS` = `mainHand`, `offHand`, `head`, `body`, `hands`, `feet`, `neck`,
  `ring1`, `ring2` (ETH-111), one item each (`EQUIP_SLOT_INFO` has labels and tooltip text). No
  two-handed weapons.
- **Base types:** a weapon, armor or jewelry def (category `jewelry`, ETH-111) must have
  `gear: { type }`, and nothing else may. `GEAR_TYPE_INFO[type]` = `{ label, slots, category,
  description, scalesWith? }` (sword, dagger, axe, mace, staff; shield, helm, light/medium/heavy
  armor, gloves, boots; amulet; ring). `slots` lists every slot the type fits: one for most, both
  ring slots for `ring` (`gearSlots(def)`, empty for non-gear). `scalesWith` (an `AttributeId`) is set on every weapon type
  and nothing else (ETH-082, "Weapon scaling" in "Item properties (ETH-118)"). Gear never stacks and has no `effects`. Its **base stats are `bundle.modifiers`**.
- **Worn items** sit in `inventory.equipped: Partial<Record<EquipSlot, ItemInstance>>` (qty 1; the
  field is left out while nothing is worn). They are not pack entries and don't count in
  `carryWeight` (Carry limits the pack; counting worn armor crowded out potions in the sim
  compare), so pack indices, dropping and `nextSurplus` never see them.
- **Stats:** the `items.equipped` `BundleSource` visits `gearBundles(state, wearer, item)` for
  each worn item: the def's bundle, then each item property's bundles, every one credited to the
  item's def id (tooltip "Iron hatchet +2", one part per bundle); triggers fire through it too.
  Enchantment, affixes and scaling are item properties with `bundles` (ETH-118), which reach
  stats, triggers and the AI's comparison at once.
- **Actions:** `equip { index, slot? }` (`slot` defaults to `slotFor`: the first empty slot the
  item fits, else its first; the old item there goes back into the pack) and
  `unequip { slot }`; both call `clampVitals`. Events `equipped { actor, item, slot, replaced,
  floor, pos }` and `unequipped { actor, item, slot, floor, pos }`. ETH-044's curses refuse
  `unequip` (and replacing) in `validate`.
- **AI:** `compareGear(state, wearer, a, b)` → `better | worse | same | mixed`, stat by stat over
  `gearBundles` (every stat higher is better; any triggers make it `mixed`, except a legendary’s own, ETH-351).
  **Tradeoff gear (ETH-211):** `gearBeats(state, wearer, a, b)` is what the equip logic asks: `better`,
  or `mixed` with a weighed net above zero (`gearValue.ts`). Each changed stat is worth its weight in
  evasion points (`BASE_GEAR_WEIGHTS` in `src/content/gearWeights.ts`: armor 1.8, evasion 1.2, accuracy 1,
  damage 1.5, HP 0.3, MP 0.15), overridden per stat by the wearer's Role option (`TacticDef.gearWeights`,
  validated by `gearWeightProblems`). Every stat gear changes has a weight (ETH-363), so any two pieces
  without triggers or effects compare (a legendary’s effect counts too, as its `gearPoints` once identified, see below): also carry 0.15, speed 0.3 per 1% (a multiplier, weighed by the
  difference of the two pieces' multipliers), sight 0.5, status resistance 0.05 per 1% and healing
  received 0.6, which no Role overrides (`ROLE_WEIGHED_STATS`). Each stat has one weighed operation
  (`WEIGHED_STAT_OPS`); content that changes a stat any other way, or by a conditional bonus, fails
  `gearWeightCoverageProblems` (`src/content/gearCoverage.ts`, part of `checkContent`). The weighing is a
  difference of linear sums, so if A beats B then B never beats A, and no longer cycle exists. The trace appends
  "Riveted mail (Tank weights): armor +2 (5.2), evasion -2 (-1.6), HP +6 (2.7), net +6.3" (`UpgradeVerdict.weighing`);
  the Role is named only when its weights changed a weighed stat. Training, the Range pick, hand rules
  and the identify gate keep their precedence.
  `upgradeSlot(state, entity, item)` is where a piece would be an
  upgrade: an empty slot it fits first (if it beats nothing), else a worn item it beats, the weaker
  of the two rings when one beats the other. `bestUpgrade(state, entity)` picks a pack item for the first
  such slot in `EQUIP_SLOTS` order, never one another candidate beats, so equipping never
  flip-flops (a replaced ring never beats the one left on). The rule action passes the slot, and
  its trace names it for rings ("… (left ring), nothing worn there yet"). A clear upgrade is
  always wanted (`wantsItem`), and while overloaded the baseline puts one on before dropping
  anything (`ITEMS_BASELINE_URGENT`), since worn gear frees the pack. A change of weapon kind for
  the Range pick is the exception to both: it is judged by weight (see "Wanting and dropping").
  **Which item a Scroll of Identify is read on (ETH-155, `src/sim/items/identifyTargets.ts`):** one
  ordering, `identifyCandidates`, shared by `act.use_identify` (decides and names the target) and
  `EFFECT_IDENTIFY` (acts): worn or wearable unidentified gear by `hiddenGearMargin` (highest first),
  then consumables of unknown type, then of known type, then gear nobody in the party's class can
  wear. Another Identify stack is a target only for the effect (a manual read), never for the baseline.
  It reads only the def, depth, slot, training and what the party knows, never hidden properties. The
  Gear first habit (`params.identifyGearOnly`, read by `identifyGearOnlyHabit` in `ai/habitParams.ts`)
  limits it to gear and keeps the scrolls otherwise. It then also offers untrained gear that would be worn
  once named (ETH-280), so nothing waits for a scroll the habit would never read: `knownStatsSlot(state,
  wearer, item)` is `evaluateUpgrade`'s slot choice with identification holding nothing back (no scroll wait,
  empty-slot rule or gate). The order is trained pack gear, such untrained pack gear, trained stash gear,
  then untrained stash gear a living member would wear. Without the habit the order is unchanged.
  `act.equip_upgrade` (baseline, after `act.use_identify` and `act.read_unknown_scroll` in `ITEMS_BASELINE_LOOT`, so not next to an enemy) puts it
  on with a trace line ("equipping the Arming sword (Damage +2, Accuracy +1) in place of …").
  **Unidentified gear (ETH-142):** all gear starts `identified: false`, so the baseline weighs it
  through `evaluateUpgrade`, which reads known stats, the def and the floor's depth number, never the
  hidden properties. It waits while the pack holds a known Scroll of Identify. Gear the wearer is also
  untrained with goes only into an empty slot (ETH-364): it never replaces a worn piece, the Range pick's
  swap included, and such a weapon doesn't count as the pick's kind being on hand. Otherwise the gain in
  base stats (in enhancement points of the def's base enchantment) must beat `hiddenGearMargin(def,
  depth)` from `hiddenValue.ts`: the expected value of what `rollItemProperties` may have rolled (computed from
  its chances, specials converted by `valuePerLevel`) plus `CURSE_LOCK_PREMIUM × P(cursed) × expected
  curse penalty`, the price of the rest-of-run slot lock. The trace shows the numbers ("gain +2 vs margin
  1.04 (expected hidden +0.14, curse lock risk +0.9)"). Items held back, and gear that would beat a cursed
  worn piece (a locked slot), are said once in a `gearHeld` event (AI log) when the set of reasons for a party
  member changes (`ItemsState.heldNotes`), not as a note on whichever rule fires next. `WornView.locked` explains a locked slot on the party card, and
  `track.cursedGear` counts the turns a living party member wore cursed gear for the run summary.
  The Wits roll on pickup, or on taking an item straight from an encounter (ETH-385), happens once per
  item instance (`prop.identify_tried`, `stacks: 'ignore'`, cleared when the item is identified).
  Tradeoffs (ETH-211) are weighed by `gearBeats` with per-stat weights (`gearWeights.ts`, the Role's override
  included). The unidentified gate's gain (ETH-361) is that weighed net measured both with the wearer's weights
  and with `BASE_GEAR_WEIGHTS`, taking the larger, so a role that prizes the base stat doesn't shrink the rest; the
  line says "normal-weight gain" when the normal weights gave it. `modifierText`, `gearStatsText(state,
  wearer, item)` and `bundleStatsText(bundles)` (the Codex, on a def's bundle) word stats.
- **Snapshot / UI:** `InventoryView.equipped: WornView[]` (`{ slot, def, name, weight, value }`); the
  party card lists worn gear above the pack. The item Codex renderer adds `Worn` (slot · type) and
  `Stats` key fields, so every `Explain` (pack, map hover, log) shows them.
- **Invariants:** `items.parts` checks worn items: known slot, valid instance, qty 1, one of the
  def's slots.

### Item properties (ETH-118)

All in `src/sim/items/properties.ts` (kinds, registry, problems) and `name.ts` (`itemName`).
The one extension point for "this particular item is different": **a feature that adds
per-instance item data adds an `ItemPropertyKind`, not its own edits to `gearBundles`,
`canStack`, value or naming.**

- **Kind:** `ItemPropertyKind<T> = { id ('prop.*'), field, schema (zod), bundles?(ctx, value),
  value?(ctx, value, base), name?(value) → { prefix?, suffix? }, hidden?(value, known),
  known?(ctx, value | undefined), stacks: 'never' | 'equal' }`, with `ctx = { state, item,
  wearer? }` (`ItemPropertyCtx`; `value` gets no wearer). `field` is a top-level optional field
  of `ItemInstance` that the kind owns; add the field to the interface (with a doc comment) in the
  same change. Values are plain data.
- **Registry:** `ITEM_PROPERTIES`, in a fixed order: `ITEM_PROPERTY_LIST` in `properties.ts`
  (items-domain kinds) is registered at load. That order is the order of bundles, value
  adjustments and name parts, so the planned order is `enchant`, `blessing`, affixes (prefixes
  and suffixes), then the rest. A kind owned by another domain would get a
  `SimDomain.itemProperties` list (not added yet). `registerItemProperty(kind)` returns an
  unregister function, for tests (a test adds its field to `ItemInstance` with
  `declare module`, see `test/sim/itemProperties.test.ts`).
- **Bundles:** `gearBundles(state, wearer, item)` = the def's bundle, then each present
  property's `bundles(ctx, value)` in registry order. `SOURCE_EQUIPPED`, `compareGear`,
  `upgradeSlot`, `bestUpgrade` and `gearStatsText` all go through it, so getStat (a part per
  bundle, credited to the item's def), triggers and the AI's upgrade check see properties at once.
  `wearer` is who wears it or would; a wearer-dependent property (ETH-082 scaling, reading
  `GEAR_TYPE_INFO.scalesWith` and `ctx.wearer`'s attribute) adds nothing without one.
- **Value:** `value.properties`, the first `ITEM_VALUE_HOOKS` entry, folds each present
  property's `value(ctx, value, base)` in registry order.
- **Name:** `itemName(state, item, viewer?)` = prefixes, the def's name, suffixes ("+2 cursed
  Iron hatchet of Embers"). The item is *known* to the viewer unless some kind's `known(ctx,
  value)` returns false (called for every kind, `undefined` when the field is absent: ETH-044's
  `identified`); a part whose `hidden(value, known)` is true is left out. No viewer counts as
  known. `nameField(state, item, viewer)` is `{ name }` only when the name differs from the def's.
- **Where names show:** item events (`pickedUp`, `dropped`, `used`, `equipped` (+ `replacedName`),
  `unequipped`) carry an optional `name` from `nameField` with the actor as viewer, so plain items'
  events are unchanged; log text passes it as the mention label. `ItemView.name` and
  `WornView.name` (viewer = the member) feed the party card, whose `Explain` takes `name` for the
  link text and the card heading. The AI's trace lines use `itemName`. Floor memory (`KnownItem`)
  and `itemSighted` stay def-only.
- **Stacking:** `canStack` needs the same stackable def, then for each field but `def` / `qty`:
  absent on both is fine; a `never` kind present on either keeps them apart; anything else must
  be deep-equal (keys sorted).
- **Validation:** `propertyProblems(item)` (a field no kind owns, a value its schema rejects);
  invariant `items.properties` runs it on every floor item, pack entry and worn item.
  `instanceProblem` still checks only `def` and `qty`.
- **`origin`** (`prop.origin`, field `origin: ItemOrigin = { by?, run?, note? }`: adventurer record
  id, the run's number in the profile history, flavor text): no bundles, value or name;
  `stacks: 'never'`, so an heirloom never merges with a plain item. Kept through pickup, drop and
  equip like any field. ETH-069 sets it on heirlooms, ETH-109 uses `note`.
- **State version:** a new optional field changes no existing save, so adding a kind needs no
  `STATE_VERSION` bump unless it also changes existing data.
- **Derived properties** (`ItemDerivedProperty = { id, bundles(ctx) -> ItemBundle[] }`,
  `ITEM_DERIVED_PROPERTIES`): own no field, so they never touch stacking, value, naming or
  validation; their bundles follow the field kinds'. An `ItemBundle` is `{ bundle, source?, label? }`:
  `getStat` credits it to `source` (default the item's def) under `label` (default the source's
  name). `gearBundleParts` returns the credited form, `gearBundles` the bare bundles, and
  `BundleVisitor` takes an optional `label` as its fourth argument.
- **Weapon scaling (ETH-082, `scaling.ts`, `prop.weapon_scaling`):** a weapon's damage uses its
  type's `scalesWith` (sword, dagger Finesse; axe, mace Brawn; staff Wits) instead of
  `UNARMED_ATTRIBUTE` (Brawn, content), which the attribute provider's `DAMAGE_FORMULA` row
  (`(attr - 10) x 0.5`) uses. For a wearer with attributes and a weapon whose attribute isn't
  Brawn, it adds two bundles: `+formula(weapon attribute)` credited to that attribute ("Finesse 14
  (Arming sword)") and `-formula(Brawn)` credited to Brawn ("Brawn 12 (unused with Arming
  sword)"). So `getStat` parts show the breakdown, the party card's attribute chips sum their
  parts per stat (Brawn nets to nothing), and `compareGear` weighs the weapon by the difference the
  wielder's attributes make (still Pareto only; ETH-112's weighted score is tabled).
  `gearStatsText` sums modifiers per stat and op. `ItemView.scaling` / `WornView.scaling` carry
  `weaponScalingText` ("Damage scales with Finesse 14 instead of Brawn 12: +1 damage"), shown as
  the item tooltip's `note`; the Codex item card has a "Scales with" field. Spells (ETH-037)
  should scale with Wits through the same `DAMAGE_FORMULA` when they exist.
- **Enchantment, beatitude and identification (ETH-044, `src/content/enchantments.ts`,
  `src/sim/items/enchant.ts`, `identify.ts`, `effects.ts`):**
  - `ENCHANTMENTS` (`enchant.*`, `ENCHANTMENT_KIND`) is a data-driven content kind with `kind: 'base'`
    (drives numeric `+N`/`-N` per gear category or `GearType`: `enchant.honed`, `enchant.reinforced`,
    `enchant.attuned`) and `kind: 'special'` (named/effect enchantments with full `Bundle`s:
    `enchant.keen`, `enchant.venomous`, `enchant.vampiric`, `enchant.nimble`, `enchant.warding`).
  - Affixes and artifacts (ETH-045): `AFFIXES` (`affix.*`, prefix or suffix words, a one-point bundle scaled by a
    tiered roll) and `ARTIFACTS` (`artifact.*`, a named fixed item on a base def) are content kinds; instances carry
    `prop.affixes` (`affixes?: { id, roll }[]`) and `prop.artifact` (`artifact?: id`), both hidden until identified.
    `ItemNamePart.replace` lets an artifact name stand alone. Affixes roll from their own stream
    (`items/affix/<floor>/<n>`, `gen.loot` param `affixChance`) and never overlap another source's stat. An artifact
    lies in a guarded cache (`gen.caches`, `feature.cache`, stream `items/cache/<floor>`; which floor is a pure
    function of the seed, `artifactFloor`); picking it up opens the cache. *Cautious* and *Delve* skirt a seen cache
    room (`avoidCache`, `ai/cacheAvoid.ts`); equip ties go to the higher identified worth (`gearBeats`).
  - Legendary effects (ETH-351, `ArtifactDef.legendary`): an optional `bundle` of triggers and conditional bonuses, a
    `fatalSave`, the words shown for it (`text`, and a log `line`), and `gearPoints`, what the baseline counts the effect
    as. `prop.artifact` adds the bundle as a second worn part (marked `legendary`, so gear weighing doesn't call the
    item unweighable for it). A save's used-up mark is `prop.spent` (`spent?: true`), on the item. Only an identified item
    counts or says anything, and a used save counts nothing. Points join the weighed net on both sides, so a pick stays
    one difference of sums; stats that can't be weighed decide with the effect only when they don't pull against it.
    `only: true` defs (Cinderfork, Muster-Board, The Short Straw and the nine of ETH-461, in
    `legendaryArtifacts.ts`) are in no pool without the effects. Also (ETH-461):
    - `trapProof` is read in `springTrapAt`: the trap is revealed, spent and logged, then does nothing to the wearer
      (a clatter line's noise still happens).
    - `trigger.ability_heal` is fired by `runCast` on the caster, once for each actor a direct heal of that cast restored
      HP to, the caster included. Zone ticks, triggered abilities, potions and regeneration don't fire it. Second Wind's
      splash takes its share of the plain heal, so a conditional healing bonus reads each recipient's own HP.
    - A `createZone` run by `trigger.kill` is laid where the victim fell (`EffectCtx.fallen`) and leaves the other
      fallen to the caller.
    - `healersOnly` points count only for a wearer with a cast ability that has a `heal` effect `to: 'other'`.
      `legendaryPoints(state, wearer, item)` lives in `items/legendaryPoints.ts`, apart from `legendary.ts`, which loads
      too early to import `abilities/state`.
    All of it needs
    `RunConfig.legendaries`, which Prepare sets and the harness's `--no-legendaries` leaves out.
  - Built-in `ITEM_PROPERTY_LIST` order: `prop.enchant` (`enchant?: number`), `prop.blessing`
    (`blessing?: 'blessed' | 'cursed'`), `prop.enchantments` (`enchantments?: { id, level }[]`),
    `prop.identified` (`identified?: boolean`, absent = known), `prop.identify_tried` (`identifyTried?: true`,
    ETH-142), `prop.mix` (`mix?: { plain?, blessed?, cursed? }`, ETH-147), `prop.origin`.
  - Cursed gear refuses `unequip` and `equip` replacement in `validate`. The AI skips locked
    slots and ordinary known curses. Blessed/cursed consumables scale `runEffects` potency
    (`1.5×`/`0.5×`) and ordinary gear shifts enhancement (`+1`/`-1`).
    `Scroll of uncursing` (`{ kind: 'uncurse' }`) and
    `Scroll of identify` (`{ kind: 'identify' }`) run via `ITEMS_DOMAIN.effectHandlers`.
  - For a bargain (ETH-463), the special enchantment or artifact definition supplies two
    stat bundles. The cursed instance uses the stronger bundle in place of the generic
    penalty. Removing `blessing` selects the cleansed bundle without changing the ID.
    Only identified copies qualify for the AI's guarded equip and scroll decisions.
    The scroll effect skips bargains with `chosen: 'keep'` in both worn gear and the
    pack. Validation only considers known targets and known scroll scope. The future
    purification shrine (ETH-459) should call `uncurseItem` like player-chosen tempering.
  - Potions, scrolls and jewelry start with deterministic per-seed generic appearances
    (`appearanceName(seed, defId)`) until learned in `state.domains.items.identifiedTypes`; weapons
    and armor hide `+N`, beatitude and special enchantments until instance-identified via Wits
    `identify` on pickup or a grant to the pack (`tryIdentifyOnPickup`), wearing, using, or Scroll of Identify. AI gear
    comparisons pass `knownOnly: true` so the AI never peeks at hidden properties.
  - **Unidentified potions and scrolls (ETH-147, `src/sim/items/mix.ts`):** the older ETH-044 rule, where
    learning a type cleared the flag on plain copies, is gone because the flag then told plain copies from
    special ones. Now `identified: false` means "this copy is not identified" whatever it holds, and
    `isItemIdentified` ignores what the copy rolled and whether its type is known. Learning a type shows
    its real name (still no blessing prefix) and a shared "Blessing unknown" note; nothing else changes.
    Unidentified potions and scrolls of one def stack together whatever their blessing (`canStack` skips
    `blessing` and `mix` when both are unidentified consumables, so separate stacks give nothing away
    either). A stack is **plain** (no `blessing`, no `mix`), **uniform** (`blessing` set for every copy)
    or **mixed** (`mix` counts per group, at least two non-zero, summing to `qty`, no `blessing`):
    `setHiddenCounts` always writes that canonical form. Merging
    (`addToStacks`, `placeItem`) sums the counts, and a stack-size overflow splits them off the front of
    the groups (`takePart`).
  - **Which copy comes off a mixed stack:** `takeFromInventory(entity, index, qty, state)` draws the
    copies without replacement on `state.rng.loot` (`drawHidden`), so a use or a partial drop is seeded and
    nobody can choose a blessed copy. `use` takes one copy, identifies that copy (potency follows its
    blessing) and leaves the rest hidden; a partial drop puts the drawn copies on the floor with their
    own counts, and picking them up merges the counts back. A full-stack take needs no draw.
  - **Identifying a mixed stack** (a Scroll of Identify, the pickup Wits roll, `identifyItemFor`) reveals
    the whole stack and splits it into one identified stack per group (`identifyInstance` returns the
    extras, which go into the pack), with one `itemIdentified` event each; a plain group logs "no blessing
    or curse". `identifyTried` still means one roll per stack (`stacks: 'ignore'`), so split-and-merge
    cycles gain no extra rolls. Reading an uncursing scroll over a mixed stack turns its cursed copies
    plain and leaves it unidentified. Known gap: the roll is tracked per stack, not per copy, so merging
    an untried copy into a tried stack drops the flag and a later drop and pickup can roll the stack again.
- **Planned kinds:** ETH-045 `affixes` (a bundle and a prefix or suffix each; artifacts are fixed affixes);
  ETH-096 `charges { n, max }`.

### Content kinds

Besides terrain, features, classes, races and floor types, these kinds exist as placeholders
with a registry, a minimal schema (the `Def` fields only), a `KIND` in `CONTENT_KINDS` and a
`define*` helper, but no defs: `monster` (`src/content/monsters.ts`),
`bounty` (`bounties.ts`), `omen` (`omens.ts`) and `deity`
(`deities.ts`). The owning item extends the def type and the schema together and adds the
defs. `src/content/index.ts` re-exports them with `export *`. `contract` (`contracts.ts`) became a
full kind with ETH-024 ("Contracts in the run").

`dungeon` (`src/content/dungeons.ts`, ETH-064) is a full kind: a dungeon variant the Prepare
screen offers (`depth`, `floorType`), first def `dungeon.old_delve`. A variant some upgrade
unlocks is offered only once that upgrade is owned (§6.3).

`doctrine` (`src/content/doctrines.ts`, ETH-063) is a placeholder too: party-wide behavior
options that upgrades unlock (below). `building` and `upgrade` (`src/content/upgrades.ts`,
ETH-063) are full kinds; each building's
defs live in `src/content/town/<building>.ts` (§6.2). A kind may add `check(defs)` for rules
that span several defs (`checkKinds` runs it after the ref checks).

ETH-057 added two real kinds: `bundle` (`bundles.ts`, `bundle.*`: a stand-alone bundle such as
a trait or blessing) and `status` (`statuses.ts`, `status.*`, with four first defs: Hasted,
Regenerating, Poisoned, Dazzled; ETH-072 added Keen-eyed and Queasy). ETH-072 added `draught`
(`draughts.ts`, `draught.*`): the fountain table (Mending, Bright, Brackish and Still water).

### Shared conditions (ETH-121)

One predicate vocabulary for the whole game: the rule conditions in `CONDITIONS`. Data that
needs "a check" (unlocks, taboos, quirk triggers, building quests) writes a `Requirement` against
them instead of growing its own predicate language, so the rules editor and data checks share one
vocabulary.

- **Scope.** `ConditionDef.scope` is `'actor'` (the default: reads the deciding actor, needs an
  `AiCtx`) or `'run'` (reads the run alone). `RunCtx = { state }`; `AiCtx extends RunCtx` with
  `actor`. `defineCondition({ scope: 'run', evaluate(ctx: RunCtx, p) })` types the ctx by scope,
  so a run condition can't read an actor by mistake; an actor condition given a ctx with no actor
  doesn't hold ("needs an adventurer to check"; `hasActor(ctx)`). Run-scope so far: `cond.always`,
  `cond.heading_out`, `cond.contracts_complete`, `cond.bottom_floor` (now "a living party member
  stands on the bottom floor", not the deciding actor's floor), `cond.at_depth { depth }` (a
  living party member is on floor `depth` or deeper), `cond.run_kills { min }` (party monster
  kills this run, from `track.kills`) and `cond.run_identified { min }` (items identified this
  run, from `track.identified` over `itemIdentified` events). A run-scope condition gives the same answer
  in a rule and in a requirement.
- **`Requirement`** (`src/content/requirements.ts`, plain data, `requirementSchema`):
  `{ cond, params? } | { all: Requirement[] } | { any: Requirement[] } | { not: Requirement }`.
  `RequirementScope` is `'actor' | 'run'`. Content helpers: `requirementLeaves(path, req)`,
  `requirementRefs(path, req, scope)` (refs of kind `CONDITION_REF_KIND` carrying params and
  scope in `ContentRef.use`), `requirementKey(req)` (stable JSON, key order ignored) and
  `wordRequirement(req, words)` ("a, b and c", "a or b", "not a"; nested compounds bracketed).
- **Sim** (`src/sim/ai/requirements.ts`): `checkRequirement(ctx: RunCtx, req)` returns
  `{ ok, detail }` (`all` joins its parts' details or gives the first failing one, `any` the first
  holding one, `not` none; unknown ids don't hold). `describeRequirement(req)` words it from each
  condition's `describe` ("HP below 30% and not on the bottom floor"); also `describeCondition`,
  `requirementScope(req)` and `requirementProblems(req, scope)` (unknown ids, bad params, an actor
  condition in a run requirement, each with its path).
- **Validation.** A kind that embeds a requirement lists `requirementRefs` in its `refs`.
  `checkGame` passes `CONDITION_TARGET` (`CONDITIONS` as a `RefTarget` with `checkRef`), so
  `checkKinds` reports unknown conditions, bad params and an actor condition in a run-scope
  requirement as content problems. `RefTarget.checkRef(ref)` is the general hook for a target
  that checks more than existence.
- **Profile scope.** Lifetime checks stay in the `Milestone` vocabulary; run-level checks reach it
  only through `{ kind: 'metInRun', requirement }` (run scope; `milestoneRefs` validates it and
  buildings include it in their refs). `buildRunConfig` puts the locked `metInRun` requirements
  (`milestoneRequirements(profile)`, one per key) into `RunConfig.watchRequirements`, and
  `checkRunConfig` runs `requirementProblems(req, 'run')` on them. The run domain's
  `track.requirements` checks each watched requirement not yet met at the end of every step
  (`afterStep`) and records its key; its state and extras are `{ met: string[] }`, read with
  `metRequirements(extras)`. `applyRunResult` calls `unlockMilestones(profile, result)`, whose
  `MilestoneProgress.metInRun` holds those keys, so the milestone unlocks after that run.
  `describeMilestone` / `describeMilestoneMet` take the sim's `describeRequirement` as `words`
  ("Achieve in one run: on floor 3 or deeper"); the default names conditions by id.
- **For later items:** ETH-114's `condition` objective wraps a `Requirement`; ETH-036 writes
  unlocks as `metInRun` milestones; ETH-070 writes a taboo as a run requirement that must never
  hold; ETH-104 checks an actor-scope requirement with an `AiCtx` on an event. A new run-level
  check is a run-scope condition in its domain's `conditions`, never a new predicate type.

### Run-wide modifiers (ETH-115)

All in `src/sim/stats/runModifiers.ts` (stats domain). The one way to change the run as a whole:
**Omens (ETH-067), blessings (ETH-070), cursed modifiers (ETH-105), dungeon events (ETH-107),
doctrine (ETH-071) and Tavern veterans add a run modifier, not their own `BundleSource`, flag
store or reward math.**

- **Shape:** `RunModifier = { key, source: { id, label }, scope: 'party' | 'monsters' | 'all',
  bundle?, potency, flags?, rewardBonus?, xpBonus?, contractBonus?, until? }`, plain data. `key` is unique in the run.
  `xpBonus` (ETH-132) adds to the in-run XP multiplier (`xpMultiplier`, read by `grantXp`) and `contractBonus`
  to the pay of completed contracts (`contractMultiplier`, read by `contractReward(id, state)`), both
  additive across sources and before the reward multiplier.
  `source.id` is credited in stat tooltips and discovered in the Codex (when it is a content id);
  `source.label` is the tooltip text ("Gloom (Omen, rank 2)"). `bundle` is any def with a bundle
  (`bundleOf`) or an upgrade node id, whose `run`-scope grants are used (`runBundleOf`).
  `until` is `{ floor: FloorId }` (ends when a party member first takes the stairs off that
  floor) or `{ turn }` (ends at the first actor turn on or after that game turn); left out, the
  whole run.
- **State and config:** `state.domains.stats.runModifiers` (in the order added) and
  `runModifiersAnnounced`. `RunConfig.runModifiers?: RunModifierConfig[]` (same, `potency`
  optional, default 1) starts the list; `createRun` throws on a malformed one
  (`runModifierListProblems`, also in meta's `checkRunConfig`). Invariant `stats.runModifiers`.
- **Changing it mid-run:** `addRunModifier(state, config, emit)` (a key already in force is
  replaced) and `removeRunModifier(state, key, emit, reason = 'removed')` → boolean. Both emit
  (`runModifierAdded { key, source, scope, rewardBonus?, atStart?, replaced? }`,
  `runModifierRemoved { key, source, reason: 'removed' | 'expired' }`; log text in
  `logText/stats.ts`, category `system`) and clamp current HP and MP to lowered maxima (a raised
  maximum doesn't heal; a monster spawned later starts at its def's HP). The config's modifiers
  are announced as `runModifierAdded { atStart: true }` on the run's first actor turn. Expiry runs
  in the stats turn hooks (`until.turn` at turn start, `until.floor` at the end of the turn a
  party member left the floor).
- **Bundles:** the `stats.run` `BundleSource` (after `stats.statuses`) visits each modifier with
  a bundle whose scope includes the entity: `party` = `party`-faction actors (later allies too),
  `monsters` = `monster`-faction actors, `all` = every actor. It passes `source.label`, so
  `getStat` parts read `{ source: { id: 'omen.gloom', label: 'Gloom (Omen, rank 2)' } }`, and
  `fireTrigger` fires its triggers at the modifier's potency.
- **Flags:** `runFlag(state, flag)` is true while some modifier lists `flag`
  (`doctrine.seek_stairs`, `omen.dry_wells`). Rules and data `Requirement`s use the run-scope
  condition `cond.run_flag { flag }`.
- **Rewards:** `rewardMultiplier(state)` = max(0, 1 + Σ `rewardBonus`), additive across sources
  ("Rewards" above for the order and rounding).
- **Snapshot:** `snapshot.domains.stats.runModifiers` (`RunModifierView` = the modifier plus
  `text`, `describeRunModifier`: "The party: Sight −2. Rewards +50%. Ends when the party leaves
  floor 3.") and `rewardMultiplier`, for a HUD strip and its tooltips. Helpers for wording:
  `scopeWords`, `rewardBonusText`.
- **Meta:** `upgradeRunModifiers(profile)` (`meta/prepare/build.ts`), used by `buildRunConfig`.
- **Omens (ETH-185):** an Omen rank is a modifier with `source.label` naming the rank, a bundle
  and/or a flag, and a `rewardBonus` (§6.3, Omens).
- **For later items:** a blessing a `party` modifier credited to the deity; a curse
  `addRunModifier` from an encounter outcome; a dungeon event a modifier with `until: { floor }`;
  doctrine a flag-only modifier read with `runFlag`; a veteran a `party` modifier.

### Objective engine (ETH-114)

"A goal with progress toward a target, complete or failed", shared by contracts, bounties,
conducts, taboos, building quests and achievements. Content in `src/content/objectives.ts`; sim
in `src/sim/quests/objectives.ts`.

- **Content:** `Objective` is a union by `kind`: `recover { item }`, `count { event, match?,
  count }`, `reach { depth }`, `condition { requirement }` (a run-scope `Requirement`, ETH-121)
  and `avoid { event, match? }`. `event` is a sim event type (`killed`, `encounterUsed`);
  `match` (`EventMatch`) is event field → value, all of which must be equal. `objectiveSchema`
  checks the shape; `objectiveRefs(path, objective)` lists the refs (a `recover` item, each
  id-shaped `match` value in the registry its prefix names, a `condition`'s conditions with run
  scope). `ObjectiveOwner` = `{ kind: 'contract' | 'bounty' | 'conduct' | 'taboo' | 'quest', id }`,
  keyed by `objectiveOwnerKey` (`contract:contract.recover_relic`); `objectiveOwnerSchema`,
  `objectiveOwnerRefs` (contract and bounty owners must exist).
- **Kinds** (`OBJECTIVE_KINDS`, one entry per content kind, checked at compile time):
  `{ kind, measure: 'state' | 'events', goal: 'reach' | 'avoid', target(spec), progress(state,
  spec, counter) → { current, by? }, reduce?(counter, event, spec), describe(spec) }`. A `state`
  kind is remeasured from the run at each sync (`recover`, `reach`, `condition`); an `events`
  kind folds events into a whole-number `counter` kept in the slice, so it survives a save
  (`count`, `avoid`). A `reach` goal is complete once `current ≥ target`; an `avoid` goal
  (target 0, `current` = times it happened) fails the first time and is **complete at run end**
  if it never did. Helpers: `describeObjective(spec)`, `measureObjective(state, spec, counter)`,
  `objectiveStatus`, `eventMatches`, `carrierOf`.
- **Distinct counts:** a `count` with `distinct` (an event field, e.g. `feature`) counts each value
  once, kept in the objective's `seen`.
- **State:** `state.domains.quests.objectives: TrackedObjective[]`, each `{ key, owner, spec,
  counter?, seen?, current, target, status: 'active' | 'complete' | 'failed' }`, and `folded` (how many
  of the current step's events are folded; 0 between steps). `initQuests` tracks the contracts;
  `trackObjective(state, owner, spec, key?)` adds one mid-run (throws on a repeated key), and it
  counts only events folded after that (**`count` counts from when it is tracked**). Also
  `newObjective`, `findObjective`, `objectivesOf`.
- **Syncing:** `syncObjectives(state, events)` folds the step's unfolded events (`TurnCtx.events`,
  the step so far) into each active `events` objective, remeasures, and returns the
  `ObjectiveChange`s (`{ objective, before, by, atRunEnd }`). The quests domain runs it from
  `turnStart`, `turnEnd` and the new `SimDomain.stepEnd` hook (`StepCtx = { state, emit, events
  }`, run once per step before the trackers, so events after the last turn, like `fell` and
  `runEnded`, count too; `finishObjectivesStep` resets `folded`). Once the run has ended,
  `state` progress is frozen and active `avoid` objectives become `complete`. **The engine emits
  no events: each owner words its own changes** (contracts: `syncContracts` emits
  `contractProgress` / `contractCompleted` / `contractLost`, nothing for run-end changes).
- **Results:** the `quests.objectives` tracker copies every objective's `{ key, owner, status }`
  after each step; `RunResult.extras['quests.objectives']` is that `ObjectiveRecord[]`, read with
  `objectiveRecords(extras)` and `completedObjectives(extras)` (owner keys of the complete ones).
- **Milestone:** `{ kind: 'objectiveDone', owner }` is met when the banked run ended with that
  owner's objective complete (`MilestoneProgress.objectivesDone`, filled by meta's
  `milestoneProgress` from the result). `describeMilestone` / `describeMilestoneMet` take a third
  `names` argument (pass `defName`) to name the owner.
- **Invariant** `quests.objectives`: unique keys, known kinds, whole numbers, `target` as the kind
  says, `current ≤ target` for a `reach` goal, a counter exactly for `events` kinds, status as
  progress (and the run end) says, `folded` 0. `quests.contracts` also checks each contract
  agrees with its objective.
- **For later items:** a contract type (026/027/032) is an objective kind; a bounty (029/030) is
  an objective with owner `bounty` and its own reward tracker; a conduct (067) is an `avoid` with
  owner `conduct` (kept ones read `complete` in the result); a taboo (070) is an `avoid` or a
  `condition` with `not`; a building quest (093) is owner `quest` plus an `objectiveDone`
  milestone; quest rule conditions (031) read `TrackedObjective`s.

### Monster templates (ETH-117)

"This base monster, but more", without a new `MonsterDef`. Content in
`src/content/monsterTemplates.ts`; sim in `src/sim/combat/overlay.ts`.

- **Content:** the `template` kind (`MONSTER_TEMPLATES`, ids `template.*`):
  `{ prefix?, suffix?, stats?: { add?, mul? } (stat id → number), bundle?, role?, abilities?
  (`ability.m_*` ids, ETH-228), threatMul, lootTier (0–MAX_LOOT_TIER 3), weight, glyphTint?,
  families? (monster tags it fits) }`. Validated: a prefix or suffix, stat refs, bundle refs, a
  caster template has a damage + ranged ability, a support one a heal or buff. First defs: Venomous
  (hit trigger poisons, beasts and swarms), Swift (speed ×1.3), Hulking (HP ×1.5, damage +1),
  Hexspitting (role caster with a bolt). `templateFits(t, def)`, `templateDefs(ids)`,
  `MAX_TEMPLATES` 2. Names: `monsterDisplayName(def, { templates?, name?, title? })` → "Swift
  venomous gloam rat", "Vell the Unbowed" (an own name drops the prefixes), `isProperName`. A
  title with no own name reads in front without its "the" ("Roused venomous gloam rat", ETH-355);
  a unique's title stays behind its name.
  Content uses prefixes only (the approved default); `suffix` exists for later.
- **Role:** `RoleOverride = { role?, abilities? }` (templates are one). `monsterRules(def,
  overrides?)` (a new role uses its `ROLE_RULES`, behind the old rows that cast a support spell the
  monster has and the new role has no row for, in their order and with their parameters; only spells
  carry over, ETH-474), `monsterRole`, `monsterAbilityIds`. The sim's `abilitiesOf(actor)` reads the
  monster's templates. A monster already in a saved run keeps the rules it was saved with, unless the save is
  older than version 52: `migrate51to52` rebuilds the rules of every living monster.
- **Overlay** (`MonsterOverlay`, plain data on `monster.overlay`): `{ templates?, name?, title?,
  stats?: { add?, mul? }, bundles? (bundle ids), threatMul?, lootTier?, carries?: ItemInstance[] }`.
  `spawnMonster(state, defId, floor, pos, overlay?)` checks it (`overlayProblems`, throws a
  `RangeError`), builds the AI from the overlaid role and fills vitals. `newMonster(def, pos,
  overlay?)` (was `monsterTemplate`) builds a plan spawn at `spawnHp(def, overlay)`; `addFloor`
  now `fillVitals` every spawn, so anything that raises a monster's max HP (templates, ETH-115
  monster modifiers) spawns it full.
- **Stats:** stat provider `combat.overlay` (after `stats.base`, `stats.class_race`,
  `stats.attributes`) adds each template's `stats` credited to the template (label "Hulking"),
  then the overlay's own, credited to the def under the monster's name. Bundle source
  `combat.templates` (after `stats.run`) visits each template's `bundle`, then the overlay's
  `bundles`; their triggers fire like any bundle's.
- **Reading it:** `overlayOf`, `templatesOf`, `monsterName(entity)` (used by `actorName`, so
  `ActorView.name`, `died.name` and killers), `shownName(entity)` (`{ name, proper? }` when the
  overlay changes the name), `monsterThreat(entity)` (def threat × each `threatMul`, rounded, ≥ 1;
  `killed.threat`, Trophies, kill XP), `monsterLootTier(entity)` (highest tier; for ETH-052),
  `monsterTint(entity)` (`ActorView.tint`; the map draws glyph id `def@#rrggbb` in that color).
  The AI's `nameOf` uses the same names.
- **Events:** `attacked`, `missed`, `aided`, `killed`, `monsterSighted` and `fleeFailed` carry
  `names?: EventNames` (entity id → `ShownName`, from `namesOf(...entities)`) only when an overlay
  changes a name, so plain events are unchanged; `died` adds `proper?`, `templates?` and `drops?`
  (`DroppedLoot`: the `carries`, placed on its tile with `placeItem` after it leaves);
  `monsterSighted` adds `templates?` and `ood?: true` (and triggers the `oodSighted` chronicle moment when out of depth). `Killer.proper` / `source.proper` keep a proper name's
  capitals and drop the article ("was slain by Vell the Unbowed").
- **Codex:** `monsterSighted` discovers each template (`seen`) and `templateMetKey(def, template)`
  (`met.<def>.<template>`, not a content id); the monster entry's "Variants met" reads
  `templatesMet(discovered, def)`. Templates have their own section ("Monster variants").
- **Generation:** `gen.monsters` param `templateChance` (0–1, default 0): per monster, roll it up
  to `MAX_TEMPLATES` times from the floor RNG, picking a fitting template by `weight` on each
  success (`rollTemplates`). At 0 nothing is drawn, so existing floors are unchanged; no floor
  type sets it yet.
- **Invariant** `combat.overlay`: `overlayProblems` on every overlay (≤ 2 known, fitting, unique
  templates; known stats with finite changes, mul > 0; known bundles; threat and loot tier in
  range; valid carried items) and every stat finite.
- **For later items:** ETH-041 uniques are content overlays (name, title, stats) on a base def;
  ETH-052 elites roll 1–2 templates (`rollTemplates`) and read `monsterLootTier`; ETH-109 Ethan
  is an overlay with tiny HP and `carries`; ETH-101 / ETH-099 store an overlay in the profile and
  spawn it with `spawnMonster`; ETH-042 families fill `families`. Chronicle entries keep the shown
  name (ETH-369, "Run chronicle").
- **Unique names:** a def with `unique` is a proper name with no article wherever it is worded
  (`who`, `fellBy`, the AI's `nameOf`), whether or not the event or old moment says so (ETH-288).
  `pushedBack` carries `names` like the events above, and a picked throw order keeps `targetShown`
  so a redirect can still name a target that has left the run.

#### Elites and the better loot table (ETH-052)

- **An elite is a templated monster.** Any monster with a non-Omen template (`rollTemplates`, ramped by
  the dungeon's `templateRamp`) is one; `eliteTier(entity)` (`src/sim/combat/elite.ts`) is the highest
  `lootTier` of its templates (an Omen's *Armed* does not count), or the overlay's own. Fifteen
  traits are rollable: the first eight plus Barbed, Mossbound, Brutal, Slippery, Frenzied, Dimming and
  Hoarding (`src/content/eliteTemplates.ts`).
- **Frequency:** `RunConfig.eliteBonus` (0 to `MAX_ELITE_BONUS`, default 0) is added to the template
  chance after the ramp, only where the ramp is above 0 (floor builds through `FloorRisk.eliteBonus`,
  and the return-trip surge). No Omen sets it: *Stalker's Ledger* (ETH-186) already raises the template chance
  through `FloorRisk`.
- **Loot:** the tier table is `ELITE_LOOT_TIERS` (`src/content/eliteLoot.ts`, checked at load). The
  floor plan hook `bestiary.elite_loot` and `bestiary.mini_boss` (tier 3) call `rollEliteCarries`, which
  sets `MonsterOverlay.carries`; return-trip respawn and surge elites do the same (never an artifact,
  so none can drop twice). Every roll draws from a loot stream of its own (`loot/<floor>/elite/<n>`,
  `/boss`, `/wave<w>/<n>`), never the layout, spawn or combat streams (ETH-243), and tier 0 draws
  nothing. Artifacts drop only on their seed-derived drop depth (`artifactDropDepth`), so one copy a run
  whatever order floors are built in.
- **Text:** the sighting and died log lines say "an elite" / "a mini-boss", chronicle moments
  `eliteSighted` / `eliteSlain` (tier 2 and up) and `bossSlain`, and the Codex template and unique entries
  have a "Better loot" row (`eliteLootText`).

### Shared systems

Foundations that many later features share. **New features must use or extend these, not build
parallel versions.** If one doesn't fit, extend it (and this list) in the same change, or raise
it on the item before starting. Each is a backlog item; its spec has the API, the defaults and
the features that use it.

| System | Item | Status | Purpose |
|---|---|---|---|
| Objective engine | ETH-114 | built | One `Objective` union, progress kinds (`OBJECTIVE_KINDS`) and tracked objectives with an owner, lifted from ETH-024's `contractProgress`: contracts, bounties, conducts, taboos, building quests, achievements. See "Objective engine (ETH-114)" above |
| Run-wide modifiers | ETH-115 | built | Run modifiers with a source, scope (party / monsters / all), bundle, flags and reward bonus; one `stats.run` `BundleSource`, the reward multiplier and the consumer of `run`-scope upgrade grants: Omens, blessings, curses, dungeon events, doctrine, veterans. See "Run-wide modifiers (ETH-115)" above |
| Dungeon encounters | ETH-116 | built | The `encounter` content kind and feature part, the `floors.encounters` plan hook, one `interact { choice?, pos? }` action, data outcomes, `act.use_encounter`, log and Codex text; fountains folded in. For altars, graves, merchants, bounty encounters, recruits, cursed wells, vaults and the bonus sections. See "Encounters (ETH-116)" above |
| Monster templates | ETH-117 | built | `MonsterOverlay` (templates, name, title, stats, bundles, threat, loot tier, carried items) layered on a `MonsterDef` at `spawnMonster`: uniques, elites, mini-bosses, nemeses, heirloom carriers, families, hostile ghosts. See "Monster templates (ETH-117)" above |
| Item properties | ETH-118 | built | `ITEM_PROPERTIES`: per-instance `ItemInstance` fields that feed `gearBundles`, `ITEM_VALUE_HOOKS`, `canStack` and `itemName`: enchantment, curses, affixes, charges, origin, scaling. See "Item properties (ETH-118)" |
| Adventurer records | ETH-119 | built | The `adventurers` profile slice (`src/meta/slices/adventurers.ts`, API in `src/meta/adventurers.ts`): a stable id (`adv.<n>`, issued only by `startRun`) carried through the run as `AdventurerConfig.recordId`, then peak level, traits, status, lifetime history and the death of the fallen. Levels reset every run. The roster and its party slots are `src/meta/roster.ts` (ETH-068, slice v4). Fallen records are capped at 200 (kin are never trimmed): roster, graveyard, recruits, quirks, Mastery, lineage |
| Class Mastery | ETH-087 | built | The `mastery` profile slice (`src/meta/slices/mastery.ts`, curve in `src/meta/masteryCurve.ts`, awards in `src/meta/mastery.ts`): per class only `{ xp, runs }` is stored; level and talent points (1 per level up to `MASTERY_TALENT_CAP` = 40, plus `+1 max HP` per level past 40 via `MASTERY_OVERFLOW_HP`, spent in ETH-088 talent trees once *Training Grounds* is owned) come from `MASTERY_CURVE`. Slice v2 translates v1 XP once, preserving earned levels and the fraction of the current level to the nearest XP. A run gives each class in the party its members' `track.xp` (highest earner 100% / 75% / 50% / 25%, a `companion` flag 50%) plus a run-end bonus per floor reached and per completed contract or bounty, paid in full on a wipe. `masteryGain` (profile before) and `masteryGainBanked` (profile after, for the run summary) are pure; `npm run sim` reports the XP per run |
| Run chronicle | ETH-120 | built | `track.chronicle`: the run's notable moments, durable for the whole run (unlike `simStore`'s `EVENT_BUFFER_SIZE` buffer): Highlights, run summary, epitaphs, ballads, history, time-away. API in "Run chronicle (ETH-120)" above |
| Shared conditions | ETH-121 | built | Run-scope `CONDITIONS` and a data `Requirement` (all / any / not) checked outside rules, plus the `metInRun` milestone: unlocks, taboos, quirk triggers, building quests. See "Shared conditions (ETH-121)" above |
| Seeded text generator | ETH-122 | planned | Grammar content expanded with a per-purpose seeded RNG that never touches sim streams: names, titles, epitaphs, ballads, backstories |
| Allied creatures | ETH-123 | planned | A `companion` part for `party`-faction actors outside `state.party`, with follow rules and stairs handling: summons, pets, ghost allies, over-cap recruits, a helped rival party |

When one of these is built, its row turns `built` and its details move into a subsection above,
like "Contracts in the run".

---

## 1. Layers

```
src/
  core/      seeded RNG, Grid, Registry, ids, number formatting   imports: nothing
  content/   typed data definitions and validation               imports: core
  sim/       deterministic simulation, no DOM                    imports: core, content
  meta/      profile, town, rewards, saves, time-away            imports: core, content, sim
  platform/  storage and window adapters                         imports: core, meta (types)
  ui/        React app, canvas map, input                        imports: everything above
tools/       balance harness, content validation
test/
```

**Rule: imports only point downward.** Two mechanisms enforce it:

1. ESLint `no-restricted-imports` zones per folder, generated from the `LAYERS` table in
   `eslint.config.js`. `platform` may use `import type` from `meta` but not import values.
2. A separate `tsconfig.sim.json` covering `core`, `content`, `sim` and `meta` with
   `lib: ["ES2022"]`, `types: []` and no DOM types. A `document`, `window` or `setTimeout`
   reference in those folders fails to compile.

`test/lint-rules.test.ts` checks the lint rules against the table above, so a change to the
layers must update this section, `eslint.config.js` and that test together.

Because of this rule the simulation runs unchanged in a Web Worker, in tests, in the balance
harness and in time-away catch-up.

### 1.1 Tooling

- **Type-checking** is split into four projects that `tsc -b` runs together: `tsconfig.sim.json`
  (lower layers, no DOM), `tsconfig.app.json` (all of `src/` with DOM types),
  `tsconfig.test.json` (`test/`) and `tsconfig.node.json` (`vite.config.ts` and `tools/`).
  Shared strictness options live in `tsconfig.base.json`.
- **TypeScript is pinned to 6.0.x.** `typescript-eslint` does not support TypeScript 7 yet;
  move up when it does.
- **Tests** live in `test/`, mirroring `src/`, and run in Node. Component tests opt into a DOM
  with a `// @vitest-environment jsdom` comment at the top of the file and use Testing Library
  (`@testing-library/react`, `@testing-library/user-event`).
- **Offline enforcement:** production builds get a `Content-Security-Policy` meta tag
  (`default-src 'self'`, set in `vite.config.ts`) so the browser or webview refuses any request
  to another origin. It is left off the dev server, whose hot reload needs inline scripts.
  Tauri's IPC will need its own `connect-src` entry when packaging is added (§8.4).
- **Fonts** come from `@fontsource` npm packages, so Vite bundles the files. A build plugin
  in `vite.config.ts` copies their OFL license texts to `dist/licenses/`.
- **Commands:** `npm run dev`, `build`, `preview`, `typecheck`, `lint`, `test`, and `check`
  (type-check, lint and test in one go). `npm run sim -- --seeds N` runs headless floors (§10).
- **Command-line tools** in `tools/` run with `tsx` (a dev dependency), which loads the
  TypeScript sources as they are. Node's own type stripping can't, because the sources use
  extensionless imports. `npm run validate:content` is one too (ETH-022): it prints its report
  and exits 1 on problems, and its test runs the same checks in `npm test`.

---

## 2. Shared building blocks

| Building block | What it is | Reused by |
|---|---|---|
| **Registry** | Id-keyed store of content definitions, validated at load | Every content type, Codex, tooltips, saves |
| **Modifiers** | Sourced stat changes; a stat is its base plus all active modifiers | Race, class, gear, statuses, traits, blessings, Omens, upgrades, veteran jobs |
| **Effects** | Data primitives run by one interpreter | Items, spells, traps, altars, blessings, taboo punishments |
| **Triggers** | "When this event happens, run these effects" | Statuses, Omens, heirloom perks, blessings |
| **Actions** | The only way anything changes the world | Baseline AI, behavior rules, monster AI, possession |
| **Sim events** | Typed stream of everything that happened | Log, AI trace, conducts, currencies, Codex discovery, run summary, map animation |
| **Goal maps** | Dijkstra distance maps over a floor | Exploring, fleeing, stairs, regrouping, looting, monster chase |
| **Upgrade engine** | Generic tree of nodes with costs, prerequisites and grants | All town buildings, deity devotion trees |

### 2.1 Registry

```ts
interface Def { id: string; name: string; description: string; tags: string[] }

class Registry<T extends Def> {
  constructor(kind: string)       // e.g. 'monster', used in error messages
  register(def: T): T             // throws on a duplicate id
  get(id: string): T              // throws on an unknown id
  has(id: string): boolean
  all(): readonly T[]             // registration order
}
```

- Ids are namespaced strings: `monster.cave_rat`, `omen.gloom`, `cond.hp_below`.
- Shape is validated with Zod schemas (bundled). After all content is registered, a
  cross-reference pass checks that every id mentioned by another def exists.
- Saves and sim state store **ids only**, never copies of definitions. Content can then change
  between versions without rewriting saves.

### 2.2 Modifiers, effects and triggers: the "bundle"

```ts
interface Modifier { stat: StatId; op: 'add' | 'mul'; value: number; source: string }

type Effect =
  | { kind: 'damage'; amount: Dice; damageType: DamageType }
  | { kind: 'heal'; amount: Dice }
  | { kind: 'applyStatus'; status: string; turns: number }
  | { kind: 'teleport' | 'reveal' | 'spawn'; /* … */ }

interface Trigger { on: SimEvent['type']; filter?: TriggerFilter; effects: Effect[] }

interface Bundle { modifiers: Modifier[]; triggers: Trigger[] }
```

- `getStat(entity, stat)` returns the value **and** the list of contributing modifiers. The
  `source` on each one ("Dwarf", "Iron helm", "Omen: Gloom II") is what the UI shows in the
  number's tooltip, so "every number has a tooltip" costs nothing extra per feature.
- A status effect, a trait, a deity blessing, an Omen rank and an heirloom perk are all a
  `Bundle`. Attaching one to an actor, the party or the run is the same operation.
- New effect kinds are added to the interpreter once and are then available to every item,
  spell and trigger.

As built (ETH-057), the full API is in Contracts ("Stats" and "Bundles, effects, triggers and
statuses"). Differences from the sketch above:

- A content `Modifier` has no `source`: whoever holds the bundle is the source (an attached
  bundle's `source` id, the status id, later the item). `getStat` parts carry
  `source: { id, label }`.
- `getStat(state, entity, stat)` takes the state too, since providers read content and other
  parts; `statValue` is the cheap form.
- `Bundle` also has `effects` (run once by whoever uses it, e.g. a potion), and `Trigger.on` is
  a registered trigger kind id (`trigger.turn_start`), not a `SimEvent` type: the domain that
  owns a moment fires it with `fireTrigger`, so triggers never scan the event stream.
- `heal` and `damage` amounts are whole numbers for now; dice arrive with combat (ETH-060) as
  new fields or a new effect kind.
- Timed statuses are a content kind holding a bundle plus a stacking rule; `runBundles` (§3.1)
  will be a `BundleSource` of the run (ETH-067).

### 2.3 Actions

```ts
interface ActionDef<P> {
  id: string
  validate(ctx: ActionCtx, params: P): Validity   // ok, or a reason it can't be done
  execute(ctx: ActionCtx, params: P): void        // mutates state, emits events
}
```

Move, attack, quaff, pick up, pray, take stairs: each is one `ActionDef`. AI, rules, monsters
and a possessed adventurer all produce actions and submit them through the same pipeline, so a
possessed character can never do something the AI could not, and the reverse.

As built in `src/sim/actions.ts` (ETH-005):

- **Requests are a typed union** keyed by `id` (`wait`, `move`, `openDoor`, `swap`). Move, open
  door and swap take a one-tile step `dir` (`{ x, y }`, each -1, 0 or 1, as in `DIRS_8`).
- **Swap** (ETH-017) trades places with the creature on the next tile. Both must be of faction
  `party` (monsters and neutrals are never swapped with), and `stepBlocker` must allow the step
  both ways. Only the actor spends energy. It emits `swapped { actor, other, from, to }`. The
  action itself doesn't ask whether the other member is willing: the AI decides that (§4), and
  manual control may later let the player swap freely.
- **Definitions live in exhaustive records, not a `Registry`.** Actions are code, not data.
  Since ETH-055 each domain has an `ActionRecord<R>` over its own request union (the core
  actions are `CORE_ACTIONS` in `coreActions.ts`) and the hub joins them into `ACTIONS`
  (Contracts): a request type without a def, or a def without a request type, fails to
  compile. `ActionDef<R>` is generic over the request type. Each `ActionDef` has `name` and `description` (Codex
  and tooltip text), an energy `cost`, and three functions: `parse` builds a clean request from
  untyped data, `validate` returns a reason or `null` and changes nothing, and `execute`.
- **Entry points:** `parseRequest` (for anything crossing into the sim, such as a
  `playerAction` command), `validateAction` (for the AI to check an action before choosing it)
  and `performAction` (for the scheduler, which charges the returned cost). An invalid request
  emits `actionFailed` with the reason and becomes a wait.
- **Movement rules** live in `stepBlocker(state, floor, from, dir)` (`coreActions.ts`), which ignores creatures so
  goal maps can share it: the target must be in bounds and not a wall, a closed door blocks, and
  a doorway (a tile with a door, open or closed) can only be entered or left orthogonally. Move
  adds that another actor's tile is blocked. Diagonal steps are otherwise allowed, including
  between two walls.

### 2.4 Sim events

```ts
type SimEvent =
  | { type: 'moved'; actor: EntityId; from: Pos; to: Pos }
  | { type: 'attacked'; actor: EntityId; target: EntityId; damage: number; hit: boolean }
  | { type: 'died'; actor: EntityId; cause: DeathCause }
  | { type: 'ruleFired'; actor: EntityId; rule: RuleRef; detail: string }
  | /* … */
```

Events are the sim's only output besides snapshots. Consumers:

- **Log:** one formatter per event type, in `ui/shell/logText/<domain>.ts` (Contracts, "Log
  text").
- **AI trace:** `ruleFired` drives the party card intent line, and `simStore` tallies the option-tagged ones into `optionHits` for the tactics tooltips (ETH-196; the sim keeps no counter, since one in `RunState` would change every state hash).
- **Rewards and conducts:** reducers over the stream (§6).
- **Codex:** first sighting of an id marks it discovered.
- **Triggers:** bundles subscribe to events inside the sim.

### 2.5 Goal maps

`buildGoalMap(paths, goals)` gives the cost from every tile to the nearest goal. Stepping
"downhill" approaches the goal; stepping downhill on a flee map gets away from it. Exploration
uses frontier tiles as goals; retreat uses the up stairs; regroup uses allies.

As built in `src/sim/goalMap.ts` (ETH-008):

- **`PathGrid`** is the passability rule as data: a `Uint16Array` cost to step onto each tile
  (0 = can't be entered) and a `Uint8Array` of doorways. `floorPathGrid` builds it from the real
  floor (monsters, tests); `memoryPathGrid` from the party's memory (§3.7), where unseen tiles
  can't be entered and doors are as last seen, so adventurers never path on knowledge they
  lack. Both take `{ closedDoorCost }`: `null` (the default) blocks closed doors like the move
  action does; `OPEN_DOOR_COST` (2: open, then step) lets the AI plan through them and open them
  on the way. Callers may raise costs on the grid before building a map.
- **Step rules match `stepBlocker`** (§2.3): an orthogonal or diagonal step costs the target's
  cost, and a diagonal step can't enter or leave a doorway. `canStep` is the fast version; a
  test compares it with `stepBlocker` for every tile and direction on hand-built and generated
  floors, and another checks every map is a true fixed point under `canStep`.
- **Maps are `i32` `Grid`s**, not `i16`: costs above 1 could overflow 16 bits on a large floor.
  `UNREACHABLE` (the `i32` maximum) marks tiles no goal can be reached from, walls included.
  The algorithm is Dijkstra with one bucket per distance (ETH-352), or a binary heap when a step
  costs over 256 or the starting values are very far apart; distances don't depend on goal order.
- **`stepToward(paths, map, from)`** returns the step (a `DIRS_8` entry) onto a cheapest route:
  the neighbor minimizing value + cost to step there, always lower than `from`. Ties go to the
  first in `DIRS_8` order, so straight steps win. `null` at a goal or where nothing is reachable.
  `pathAlong` repeats it, for previews and tests.
- **Fleeing:** `buildFleeMap(paths, toward)` scales a goal map by `FLEE_FACTOR` (-1.2) and
  relaxes it again, so the walker heads for open ground instead of the nearest dead end, which
  naive "uphill" stepping picks.
- **Speed** (`npm run bench`, 80×40 floor): about 0.05 ms for an open room (the worst case),
  0.015 ms for a rooms-and-corridors floor and 0.08 ms for a flee map (ETH-352). That is cheap enough to rebuild every turn, so there is no cache yet; add one
  (keyed on floor, memory and door changes) when profiling asks for it.

---

## 3. Simulation (`src/sim/`)

### 3.1 State

One `RunState` object, plain data only: no class instances, closures, `Map` or `Set`.

```ts
interface RunState {
  version: number
  rng: Record<RngStream, RngState>     // 'dungeon' | 'combat' | 'loot' | 'ai'
  turn: number
  config: RunConfig                    // party, omens, patron, dungeon variant
  dungeon: DungeonGraph                // floor nodes and their connections
  floors: Record<FloorId, Floor>       // generated lazily on arrival
  entities: Record<EntityId, Entity>
  party: EntityId[]
  runBundles: Bundle[]                 // Omens, blessing: apply to the whole run
  nextEntityId: number
}
```

Inside `step` the state is mutated in place for speed. Determinism is the contract:
**the same seed and the same command sequence always produce the same state.**

As built in `src/sim/state.ts` (ETH-003):

- **Plain data** is defined by `findNonPlain` in `src/core/plain.ts`: `null`, booleans,
  strings, finite numbers, arrays without holes, plain objects, and integer typed arrays. It
  must also be a tree, so no object appears twice: a shared reference would split into two
  copies after a save and load. `undefined`, `NaN`, `Map`, `Set`, class instances and functions
  are rejected. Leave optional fields out rather than setting them to `undefined`.
- **Grids are stored as `GridBuffer`s**: `{ width, height, kind, cells }` with the typed array
  itself. Code that needs the methods calls `Grid.wrap(buffer)`, which shares the cells (like
  `new Rng(state)` for RNG state), so there is no copy or write-back. Typed arrays count as
  plain data because structured clone copies them for the worker. `serialize` writes every
  `GridBuffer` in the state as `{ "$grid": GridData }` (the run-length encoding) and
  `deserialize` turns it back, so a new grid anywhere in the state needs no serializer change.
- `serialize` checks the state is plain data and throws with the offending path. `deserialize`
  throws on another `STATE_VERSION`; migrations belong to the save layer (§6.5).
- `seed` is kept in the state for display and bug reports. `runBundles` is added when bundles
  are built.
- **Floors and terrain:** a `Floor` holds a `u8` terrain grid of `Terrain` codes (`0` wall,
  `1` floor; `TERRAIN_IDS` maps each code to its content id) and the ids of the entities on it.
  Doors and stairs are feature entities on floor tiles, not terrain.
- **Hand-built floors** are written as text (`#` wall, `.` floor, `+`/`'` closed and open door,
  `<`/`>` stairs, `@` party start) and read by `parseFloorText`. `floorToText` prints a floor
  back for tests, and `planToText` prints a generated `FloorPlan`. `RunConfig.floorText`
  supplies a hand-built first floor and `floorTexts` hand-built floors by depth; the rest are
  generated (§3.6).
- **Party memory:** `RunState.memory` holds what the party has seen of each built floor, keyed
  like `floors` (§3.7). `STATE_VERSION` went to 2 when it was added, and to 3 when entities got
  the `ai` part (§4).
- **Domain slices (ETH-055):** `RunState.domains` holds one slice per domain
  (`state.domains.quests`), built by `initDomains(config)` in `createRun` (`createRun.ts`,
  formerly `run.ts`, renamed because `src/sim/run/` is now the run domain). `STATE_VERSION`
  went to 4. See Contracts for where state goes and the version-bump rule.
- **Quest state.** The quests domain's slice holds the selected contracts with their progress
  (ETH-024, Contracts, "Contracts in the run"); accepted bounties join it with the bounty board.

### 3.2 Entities

```ts
interface Entity {
  id: EntityId
  def: string                 // content id
  floor: FloorId
  pos: Pos
  actor?: { energy: number; speed: number; hp: number; mp: number; faction: Faction }
  stats?: { base: Record<StatId, number>; bundles: AttachedBundle[] }
  inventory?: { items: EntityId[]; equipped: Record<Slot, EntityId | null> }
  ai?: { rules: RuleSet; memory: AiMemory; possessed: boolean }
  item?: { count: number; identified: boolean; cursed: boolean }
  feature?: { kind: 'door' | 'stairs' | 'altar' | 'grave' | 'fountain'; /* … */ }
}
```

This is not a full entity-component system: just one entity type with optional parts, and
systems written as functions over `RunState`. Adventurers and monsters are both actors, so
combat, statuses and inventory are written once.

As built (ETH-003), parts are added by the item that first needs them. So far: `actor`
(energy, current HP and MP, faction), `adventurer` (name, class id, race id), `feature` (door
with `open`, or stairs with `dir`), `ai` (rules and decision memory, ETH-009, §4) and `stats`
(base values, attached bundles and timed statuses, ETH-057; maxima, speed and sight are read
with `getStat` / `statValue`). Adventurers have the def `actor.adventurer`.

- **Ids** are positive integers from `nextEntityId`, never reused in a run. As keys of
  `entities` they iterate in ascending order.
- **Helpers** in `src/sim/entities.ts`: `addEntity` (assigns the id and deep-copies its input, so
  a template object is never shared), `removeEntity` (also drops the id from its floor and the
  party), `moveEntity` (within or between floors), `getEntity`, `getFloor`, `addFloor`,
  `entitiesOnFloor`, `entitiesAt`, `actorAt` and `featureAt`.
- Each floor's `entities` list is the only index. Only the helpers change which floor an entity
  is on, which keeps the list in step. Position lookups scan the floor's list, which is fast
  enough for M0's entity counts; add a position index if profiling says so.
- An entity's `pos` is replaced, never mutated, so two entities never share a position object.

### 3.3 Time

Each tick every actor gains `speed` energy. An actor with at least 100 energy takes one
decision (§4), pays the action's energy cost, and the scheduler moves on. One `step` call
advances the sim until every party member has acted once (a "party turn"), which is the unit
the UI and speed controls work in.

As built in `src/sim/step.ts` (ETH-004):

- **`RunState.turn` counts ticks**, so it is game time: a speed-100 actor acts once per turn,
  a speed-200 actor twice, whatever the party's speed. `ENERGY_THRESHOLD` is 100 and each
  action's cost is its `ActionDef.cost` (100 for wait, move and open door so far). Energy left over carries to the next turn.
- **Order:** actors go in passes in ascending entity id, each acting at most once per pass;
  passes repeat while anyone has enough energy, then the next tick starts. Only actors on a
  floor with a party member are scheduled; other floors stay frozen. Actors with speed 0 or
  HP 0 neither gain energy nor act.
- **A step stops right after the last party member's action**, so actors later in the order
  act at the start of the next step. Party members removed during a step stop being waited for,
  and a party with nobody able to act returns straight after applying the commands.
- **`decide` is pluggable:** `step(state, commands, { decide })` takes a
  `Decide = (ctx: DecideCtx) => ActionRequest`, where the context holds the state, the actor and
  `emit`. The default is the decision engine, `ruleDecide` (§4); `waitDecide` always waits, for
  tests of the scheduler itself. A queued player action (below) takes the place of one decision.
- **Possession holds the step (ETH-066):** when a possessed adventurer's turn comes with nothing
  queued, `step` looks around for it and returns right there, before it or anyone after it acts,
  and without ticking. The next step carries on from the same place, so the run waits for the
  player's `playerAction`; nothing else is spent or counted meanwhile (stuck detection never sees
  it, since the engine isn't asked).
- **A decision that can't be done never stalls the loop:** it emits `actionFailed` and the
  actor waits, paying the wait cost.
- **Party members perceive** before deciding and after acting (§3.7).
- **Turn hooks (ETH-057):** each domain's `turnStart` runs after that first look and before
  deciding (an actor it leaves at 0 HP skips the turn), and `turnEnd` after the action. Energy
  per tick is the `speed` stat (`statValue`), and an actor with speed 0 or HP 0 is not scheduled.

### 3.4 RNG

`sfc32`, seeded from the run seed, with its four-word state stored in `RunState`. The run seed
is split into named streams so that, for example, adding a monster to the spawn table does not
change the dungeon layout for the same seed. `Math.random()` is banned in the lower layers by
a lint rule.

As built in `src/core/rng.ts`:

- `RngState` is a plain `[number, number, number, number]` of unsigned 32-bit words.
  `seedStreams(seed, names)` derives one per stream by mixing the seed with a hash of the
  stream's name, so a stream never depends on which other streams exist.
- `new Rng(state)` wraps a state **without copying it**: drawing advances the array in place,
  so `new Rng(state.rng.combat)` keeps the run state current with no write-back step.
- Helpers: `int(min, max)` (inclusive, unbiased), `float()`, `chance(p)` (always exactly one
  draw, so tuning a probability doesn't shift the rest of the stream), `pick`, `shuffle` (in
  place), `saveState` and `restoreState`.
- A test pins the first outputs for seed 1. Changing the generator or the seeding changes every
  existing seed, so it needs a save migration.

`src/core/grid.ts` holds the `Grid` used for terrain, memory and goal maps: a typed array
(`u8`, `u16`, `i16` or `i32`) whose `get`/`set` throw on out-of-bounds coordinates and on
values that don't fit the cell type. Hot loops use `cells` directly. `toData()` gives a
run-length-encoded `GridData` for saves, and `Grid.fromData` validates it on the way back.
`toBuffer()` and `Grid.wrap` convert to and from the plain `GridBuffer` that run state stores
(§3.1).
Neighbors come in a fixed order, orthogonal steps first (`DIRS_4`, `DIRS_8`).

### 3.5 Public API

```ts
createRun(config: RunConfig, seed: number): RunState
step(state: RunState, commands: Command[]): SimEvent[]
snapshot(state: RunState, viewer: ViewOptions): Snapshot
serialize(state: RunState): string
deserialize(text: string): RunState

type Command =
  | { type: 'setRules'; actor: EntityId; rules: RuleSet }
  | { type: 'setDoctrine'; doctrine: Doctrine }
  | { type: 'possess' | 'release'; actor: EntityId }
  | { type: 'playerAction'; actor: EntityId; action: ActionRequest }
  | { type: 'retreat' }
```

As built (ETH-004): `step` takes an optional third argument, `{ decide }` (§3.3). Events
(`src/sim/events.ts`) are returned as a plain array, never sent on a global bus, and each one is
stamped with the `turn` it happened on; code inside a step records them through an `emit`
function. Commands (`src/sim/commands.ts`) are applied in order before time advances. Because
they can arrive from a worker or a file, each is checked at run time, and a bad one (unknown
`type`, missing actor, unknown action) produces a `commandRejected` event and changes nothing; it
never throws. Possession (ETH-066, `ai/possession.ts`) added `possess` (a living adventurer in
the party; anyone else possessed is released first) and `release`, which emit `possessed` /
`released`; `CommandDef.apply` now gets `emit` as a third argument for such log events, and
emits only once the command is accepted. The first command was `playerAction`, which stores the request in the actor's
`queued` field to run in place of its next decision. The others are added with their features.
Since ETH-055 each command is a `CommandDef` (`{ type, apply(state, raw) }`, which returns a
reason or `null` and checks everything before changing anything) in its domain's exhaustive
`CommandRecord`; `playerAction` is in `CORE_COMMANDS` (`coreCommands.ts`), and the hub joins
them into `COMMANDS`. A snapshot also has `domains`, one slice per domain (Contracts).

A `Snapshot` is a read-only view built for the UI: the current floor as the party knows it
(glyph ids, visibility, memory), party summaries with computed stats and current intent, and
run counters. The UI never sees `RunState`.

As built (ETH-010), in `src/sim/snapshot.ts`: `snapshot(state, view?)` where `ViewOptions` is
`{ floor?, follow? }`: a floor id, or (ETH-058) an entity whose floor to show, which the UI sets
to the adventurer the map follows (ETH-381, `ui/map/follow.ts`) through `SimHost.setView`; the
default is the first living party member's floor. A `Snapshot` has `turn`, `seed`,
`floor` and `party`. `floor` carries `terrain` (a `Uint8Array` copy of the party memory: 0 never
seen, else 1 + the `Terrain` code), `visible` (the `partyVisible` mask), the remembered
`features`, and `actors` standing on tiles in view only. `party` has one card per member (name,
class, race, position, HP/MP, `alive`, and `intent` from the AI memory). `floor.explored` is the
floor's `explored` count (seen and total floor tiles, §3.7), added for the headless run report
(ETH-016) and ready for an "explored" counter in the UI. Terrain is sent as codes;
the renderer maps them through `TERRAIN_IDS`. Everything is a fresh copy and plain data, so a
snapshot shares no object with the state (a test walks both to check) and posts to the UI
thread as it is.

### 3.6 Dungeon generation

```ts
type GenStep = (floor: FloorDraft, params: unknown, rng: Rng) => void

interface FloorTypeDef extends Def {
  size: { w: number; h: number }
  steps: { step: string; params?: unknown }[]   // ids into a GenStep registry
}
```

A floor type is an ordered list of steps: lay out rooms, connect them, place doors, add
features, place stairs, populate, place graves. Caves swap the layout step for cellular
automata; a big room skips connection. Most steps are shared.

The dungeon itself is a small graph of floor nodes (`DungeonGraph`). M0 and M1 use a straight
line. Route forks (M5.7) add branches, and that needs changes: total depth, contract floors, the
stairs and validation all assume one floor per depth today (the list and the planned changes are in `docs/design/m57-route-forks.html`).

As built in `src/sim/gen/` (ETH-006):

- **Floor types are content** (`src/content/floors.ts`, registry `FLOOR_TYPES`): a size and a
  list of `{ step, params? }`. The Old Delve uses `floor.halls` (Hewn Halls, 64×32). The steps are
  code, in the sim's `GEN_STEPS` registry (`registries.ts`, filled by the hub from `ROOM_STEPS`,
  `GEN_CAVE` and each domain's `genSteps`), so content names them by id only.
- **A step is a `GenStepDef`** made with `defineGenStep({ id, …, parse, run })`. `parse` checks
  the untyped params (usually with `readParams`, which fills in defaults and rejects unknown
  keys and out-of-range numbers), and `bind(params)` returns the step ready to run, so `run`
  only ever sees checked, typed params. An optional `checkSize` checks the floor dimensions
  before generation. Caves require two interior tiles for the stairs.
- **`generateFloor(type, rng)`** binds every step first, so a bad floor type fails before any
  draw, then runs them in order on an all-wall `FloorDraft` (a `FloorPlan` plus the `rooms`
  that later steps read) and returns the `FloorPlan` for `addFloor`. Errors name the floor
  type, the step's position and its id. `checkFloorType` does the binding alone, for validation.
- **Floors are built lazily (ETH-058).** `createRun` builds the whole dungeon graph, a straight
  line of `config.depth` nodes (default 10), but only the first floor. `ensureFloor` builds the
  others when someone first takes the stairs to them. Each floor is generated from
  `new Rng(floorRngState(seed, floorId))`, a state derived from the seed and the floor id alone,
  so the order in which floors are first reached never changes one; generation draws from none
  of the run's streams. A stratum can override the dungeon’s floor type. The bottom
  floor’s stairs down are left out.
- **Stairs (ETH-058):** the `stairs` action (`{ id: 'stairs', dir }`) on matching stairs moves
  the actor to the linked stairs of the floor above or below (the up stairs when going down),
  or the nearest free tile if someone stands there. The first floor's up stairs lead out of the
  dungeon: taking them with the whole living party gathered there emits `leftDungeon` and ends
  the run (ETH-062, "Run end" in Contracts); otherwise they are refused. A floor keeps its layout,
  features and party memory when left; only floors with a party member on them are scheduled
  (§3.3), so the rest stay as they were left.
- **Caves (ETH-232)** use `gen.cave` for terrain and stairs on `floor.caves` (72×36) and
  `floor.caves_vast` (100×50). Smooth seeded rock, keep the largest four-connected region
  and cut links through narrow walls. After four failed attempts a connected clearing with
  pillars guarantees a route. Breadth-first searches use eight-way movement to place stairs
  at maximum walking distance. The triangle inequality rules out origins that cannot improve
  the best distance seen.
- **Fortress and wide halls (ETH-250)** are data on the halls steps. `floor.fortress` (88×44) and
  `floor.fortress_vast` (112×56) run `gen.keep` first (one central hall as `draft.rooms[0]`), then
  `gen.rooms` with 26 or 40 cells of 3×3 to 6×5 two walls apart (`maxRooms` counts the keep), `gen.doors`
  at 0.9 with 0.1 open, and `gen.stairs` with `keep: 1` (stairs down in the keep, stairs up in a room from
  the far half). `floor.halls_wide` (96×48) is 22 halls rooms plus `gen.niches`, run after `gen.monsters`
  and `gen.caches`: one-tile dead-end alcoves beside straight corridors, each holding one item rolled from
  the loot stream (`placeLootItem`, shared with `gen.loot`). The harness forces a floor type with
  `--floor-type`, a stratum-less copy of the Old Delve registered on first use (`tools/headless/config.ts`).
- **Flooded halls (ETH-313)** run `gen.rooms`, `gen.winding` (the corridor tree with a `bends` knob), `gen.doors`,
  `gen.stairs`, then `gen.flood`, then the usual fountains, loot, monsters and caches. `gen.flood` builds a dry
  network (shortest 4-way Floor paths joining the stairs, every room anchor and every feature, in `DIRS_4` order,
  `sim/gen/dryNetwork.ts`), protects a dry patch per room, grows 8-way blobs of `Terrain.DeepWater` on the unprotected
  open tiles up to `waterShare` of all open tiles, and drowns any dry floor a blob strands, so every remaining Floor
  tile is 4-way reachable from the stairs up. Later steps pick only `=== Terrain.Floor`, so nothing lands on water,
  and they need no change. `dryProblems` is the shared check (the step's tripwire and the tests). `floor.flooded`
  (80x40, 15%) and `floor.flooded_vast` (108x54, 35%) are Underfold strata 2 and 6.
- **Room membership** lives on the generation draft. A rectangular hall uses its bounds.
  A cave pocket also lists its 30–120 tiles, assigned by a flood fill from spaced seeds.
  Placement uses `roomTiles` and `inRoom`. Monster homes and cache records keep a rectangle
  inside the pocket containing the placement tile. Return waves reconstruct the pockets
  from terrain and floor parameters without drawing from a random stream.
- **The rooms-and-corridors steps:**
  - `gen.rooms`: tries random rectangles and carves each one that keeps `gap` wall tiles from
    the others, inside a one-tile wall border.
  - `gen.corridors`: joins the rooms along a minimum spanning tree of their centers (Prim's,
    ties to the lowest index) with L-shaped passages between random tiles of each pair, then
    adds a few extra passages for loops. Every floor tile is then reachable orthogonally.
  - `gen.doors`: puts a door (sometimes open) in some room mouths: tiles of the wall ring round
    a room with floor in front and behind and wall on both sides. That shape fits the
    orthogonal-only doorway rule (§2.3), so a door never cuts a route. No two doors touch.
  - `gen.stairs`: up stairs on a random room tile, down stairs in a random room from the half
    farthest from it by walking distance.
  - `gen.fountains` (ETH-072, in the floors domain): `min`–`max` fountains (Hewn Halls: 0–2) on
    free room tiles, one per room while rooms last, each holding `minDraughts`–`maxDraughts`
    draughts rolled from the weighted `DRAUGHTS` table. It runs after stair placement, so it never
    shifts the earlier steps' draws.
  - `gen.loot` (items domain, ETH-061): items on free room tiles, drawn from the floor's loot RNG
    (`FloorDraft.loot`) by depth (Contracts, "Items").
- A test floods 200 seeds from the up stairs and checks that every floor tile and the down
  stairs are reached. Seed 1's floor is pinned as text, so any change to a step's draws shows.

### 3.7 Perception

Symmetric shadowcasting for field of view. Each adventurer keeps a memory grid (last seen
terrain and items) and the party shares map knowledge. The snapshot's fog comes straight from
these grids.

As built (ETH-007):

- **FOV** (`src/sim/fov.ts`): `computeFov` is Albert Ford's symmetric shadowcasting, pure and
  independent of run state. If one see-through tile is visible from another, the reverse is
  true too; a test checks every pair on hand-built maps and a generated floor. Slopes are
  integer fractions, so no result depends on floating-point rounding. Opaque tiles are seen
  when light reaches them. The radius is the circle `dx² + dy² <= r² + r`.
- **What blocks sight:** walls and closed doors (`sightBlockers`); open doors don't. The edge
  of the floor blocks too.
- **Sight radius** comes only from `sightRadius(state, actor)`, which is the `sight` stat
  (`statValue`, base `BASE_SIGHT_RADIUS` = 8). Gloom, blindness and light sources change it with
  `sight` modifiers in a bundle (the Dazzled status: −3).
- **Memory is the party's, one per floor:** `RunState.memory[floorId]` rather than a grid per
  adventurer, since party members share everything they see. `addFloor` creates it empty.
  `terrain` is a `u8` grid of 0 (never seen) or 1 + the `Terrain` code last seen;
  `features` copies each seen feature (`def` and part) by tile index. Tiles out of view keep
  their last known state, so a door shut behind the party is still remembered open. Monsters
  are never remembered. Items are remembered by the items domain in its own slice
  (`state.domains.items.known`, ETH-061; Contracts, "Items").
- **When it updates:** `createRun` records what the starting party sees, and in `step` each
  party member perceives before deciding (§5.1) and again after acting, so the memory already
  includes what a move revealed when the step returns. Other actors don't perceive yet.
- **Reading it:** `explored(state, floorId)` gives seen and total floor tiles (walls don't
  count) and their fraction, for stuck detection and "floor explored ≥ X%" rules.
  `partyVisible` is the "in view" mask for the snapshot's fog; anything remembered and not in
  view is drawn as memory.

---

## 4. AI: one decision engine

```
decide(actor) = possession input  >  behavior rules, top to bottom  >  baseline rules
```

```ts
interface Rule { condition: { id: string; params: unknown }
                 action:    { id: string; params: unknown }
                 enabled: boolean }

interface ConditionDef extends Def {
  scope: 'actor' | 'run'                       // ETH-121: run = checkable with RunCtx { state }
  paramSchema: ParamSchema
  evaluate(ctx: AiCtx, params: unknown): { ok: boolean; detail: string }
  describe(params: unknown): string            // "HP below 30%"
}

interface RuleActionDef extends Def {
  paramSchema: ParamSchema
  resolve(ctx: AiCtx, params: unknown): ActionRequest | null   // null: not valid right now
  describe(params: unknown): string            // "quaff best healing potion"
}
```

- The engine walks the rule list and takes the first rule whose condition is true and whose
  action resolves. It then emits `ruleFired` with the condition's `detail`.
- **The baseline is a rule set too.** Explore the frontier, fight adjacent enemies, flee at
  low HP, leave a finished floor, get unstuck: these are built-in rules appended after the
  player's. Nothing is special-cased, and each baseline behavior is also a rule action the
  Library can hand to the player.
- **Monsters use the same engine** with rule sets from their content definitions.
- **Tactics, not a rules editor (M3 design, 2026-11-25, `CLAUDE.md` §5.2).** The player never
  edits rules. They pick named **tactics** (content defs, kind `tactic`, each on one axis:
  stance, formation, role, range, focus or habit), and the sim builds each adventurer's player
  rule list from the picks. As built in ETH-162 (`src/content/tactics.ts`, `src/sim/ai/tactics.ts`,
  `tacticActions.ts`, `tacticsCommand.ts`):
  - **Stance, role and habits contribute rule rows** in a fixed order: stance overrides (e.g.
    *Fall back*), then habits, then role, then the baseline.
  - **Range, focus and formation are parameters** that rule actions read from `AiCtx`
    (engagement distance, target choice, leash), not rows.
  - **Ability tags:** abilities, consumables and wands declare tags (`heal`, `control`, …) and
    rule actions pick "the best of tag X", so options never name a class, spell or item.
  - **Defaults reproduce today:** with no picks, or the neutral picks (Damage, Front line, Weakest),
    the baseline runs as it does now, so T0 identity holds with tactics off.
  - A `setTactics` command swaps picks mid-run; the trace's `RuleRef` names the option.
  - The old "presets" and "doctrine" become saved loadouts and the stance/formation axes.
  - **The option def** (`TacticDef`, content kind `tactic`, ids `tactic.<name>`): an `axis`, the
    usual `name`, `description` and `hint`, then by axis either `rows` (stance, role, habit: rule
    rows naming conditions and rule actions by id, params checked by `checkGame`) or `params`
    (formation `{ leash, close }`, range `{ engage }`, focus `{ prefer }`, checked by
    `tacticParamProblems`). Habits may list `exclusiveWith` (mutual, checked at load).
    `requires` (`{ classes }`) makes an option class-only and a talent grant `{ kind: 'tactic' }`
    gates it behind a talent; both are enforced by `tacticFitProblem` / `fitChecker`
    (`src/content/tacticFit.ts`) at `createRun`, `setTactics`, the pickers, loadouts and builds (ETH-038).
    `favors` is a list of `{ classes, bonus }`: flat `add` modifiers, derived live from the picks as
    the bundle source `stats.fit` ("Good fit: <option>"), never stored. An option with no
    rows and no effect-bearing params is **neutral**; the first option on each axis (tagged
    `default`) is, so default picks change nothing.
  - **Picks** are option ids: `TacticPicks` = stance, formation (the party's, kept equal on every
    member) and role, range, focus, habits (`AdventurerPicks`, the adventurer's own, stored on a
    roster record). They live in `AiPart.tactics`. `ClassDef.tactics` is the class's default
    build (Vanguard and Lorekeeper have one since ETH-193, the others are neutral; `classTactics`); `createRun` starts a recruit with
    `startingPicks`: class build, then `AdventurerConfig.tactics`, then `RunConfig.tactics`
    (stance and formation). `picksProblems` and `tacticPickProblems` reject an unknown id, an
    option on the wrong axis, a repeated or exclusive habit and more than `MAX_HABITS` (3; habit
    slots, ETH-194, set the real limit under it).
  - **Building the rules** (`buildTacticRules(picks)`, pure): stance rows, then each habit's rows in
    pick order, then the role's rows. Each row is a `Rule` carrying `option` (the option id).
    `applyTactics` stores the picks, replaces `AiPart.rules` with that list and forgets the
    memory that pointed into the old list (`dropped`, `still`, `waited`). The baseline follows,
    as always. Invariant `core.tactics`: the option-tagged rules in `AiPart.rules` are exactly
    what the picks build.
  - **Parameters through `AiCtx`:** the engine sets `ctx.tactics` (`ResolvedTactics`) for an
    adventurer; rule actions read it with `tacticsOf(ctx)` (falls back to resolving the actor's
    picks) or a helper such as `focusPreference(ctx)` or `engageDistance(ctx)`. Focus is read by
    `chooseTarget` (`src/sim/combat/focus.ts`), range by `act.hold_range` and `act.approach_enemy`;
    formation reaches `AiCtx` the same way and is consumed by ETH-151 (and read by `act.scout_ahead`).
  - **Roles, ranges and focuses (ETH-193).** Role rows: *Tank* `cond.ally_ahead` -> `act.guard_front`;
    *Healer* `cond.wounded` -> `act.use_ability heal`, `cond.ally_hurt` -> `act.tend_ally heal` (skips
    with a trace note until a source can reach an ally), `cond.enemy_visible` -> `act.hang_back`;
    *Scout* `cond.enemy_visible` -> `act.avoid_fight`, `cond.party_scattered` -> `act.scout_ahead`
    (up to `SCOUT_LEASH_FACTOR` x the formation leash); *Damage* has no rows (neutral, until a `damage`
    source exists). The conditions and actions live in `src/sim/combat/tacticRoles.ts`. Ranges are the
    `engage` parameter (1, 2, 4, 6): a new baseline rule `cond.always -> act.hold_range`, before
    `act.attack_adjacent`, is null at engage 1 and with nobody up front, so Front line and a lone
    adventurer play as the baseline always did. Focus `prefer` is `weakest`, `strongest`, `nearest`,
    `casters`, `melee`, `ranged` or `protect` (`FOCUS_PREFERENCES`, `FOCUS_INFO`); a kind with no match
    falls back to the weakest with a note. Enemy kinds come from monster role powers (`enemyKind`) and
    "hitting an ally" from adjacency or the monster's last intent, so there is no new state. The tank,
    healer and scout actions only act while an ally already in a fight is nearer a threat than the
    actor, and never while the actor is fleeing or next to a foe: a lone adventurer, or one whose ally
    is not fighting, plays as normal. Class defaults: Vanguard Tank / Front line / Protect allies,
    Lorekeeper Healer / Back line / Casters, Reaver and Outrider neutral (the Scout role and Close
    support each cost about 2 wins in 20 at party 3; see ETH-193's Log). The baseline rules after
    `act.hold_range` moved up one index, so state hashes differ from ETH-162 though behavior with
    neutral picks is identical (a test compares neutral picks' event streams against no tactics).
  - **Tanks behind an ally (ETH-421).** `act.guard_front` first looks for a path that crosses no party
    member and takes it if it costs at most `GUARD_DETOUR_MAX` (8) more than the direct walk is long (fire
    vents, known traps and ground zones are charged as plain ground in that measure, so one under the ally
    buys no longer way round, ETH-443) and the foe stays in view from every tile of it (without that the
    walk was dropped where a wall hid the foe, and another rule walked back). View is judged over the
    tiles `followMap` would step on (`pathAlong`) and by what the party knows (`knownSightBlockers`: unknown
    ground blocks, and doors the walk has passed through count as open). While the actor's last decision was `act.guard_front`, an ally within
    `GUARD_HOLD_REACH` (2) of the foe still counts as the ally ahead, fighting or not, so a foe that steps back a tile
    doesn't drop the walk, and so does a party member that near when a wall hides it (ETH-457). Starting a walk still
    takes a visible ally with a foe next to it. A rule that takes a turn in between forgets the walk. The direct walk, taken
    when there is no way round, can step out of the foe's sight. The walk then carries on to the tile the foe was last seen
    on (`lastSeenSpot`: the walk's own `Intent.goal`, which is saved; never where the foe is now) until a threat that is no
    caster (`enemyKind(...).caster`) is in view or any threat is adjacent, when the front is judged afresh (casters in view
    end nothing, so for those turns the walk comes before `act.rush_caster`), or the tile itself is in view (the foe is seen to be gone), or the actor is next to it; it also ends where the tile can't be
    reached, where an ally is in the way, and at low HP (ETH-466, which changed ETH-457's rule that the walk drops when the
    foe leaves view; dropping there had another rule step straight back). On the way it still steps into no damaging zone,
    and waits short of one while an ally in sight is fighting. With no way round,
    an extra baseline rule, `act.hold_front` (`FRONT_BASELINE`, evaluated just before
    `act.hold_position` and indexed after the vent rule's), applies to an adventurer whose own rules
    include `act.guard_front`: with a party member in the way and an ally within `GUARD_HOLD_REACH` (2)
    of the foe, it waits, or swaps with the one in the way if that one is fleeing or feared (`needsRelief`)
    and the swap is safe (`swapSafe`: never a possessed or rooted one, never either of them onto a fire vent,
    known trap or damaging zone). The ally need not be fighting that turn, so a foe that strikes and steps back doesn't
    shake it loose. Neither a caster nor a `support` monster as the nearest threat is held against: it
    stays back, so there is no front. Neither half steps into a ground zone that does more than a mild status
    (`damagingZoneAt`, the zones `act.leave_zone` always leaves; a damage-free one is left to the
    ETH-323 dodge count): with one as the next tile the hold waits short of it, against a support too. That wait, unlike
    the one behind an ally, also serves an ally already in a fight any distance from the foe, if it is no farther from the
    foe than the actor (ETH-468): level counts, since the tile short of the zone can be level with the ally.
    `waitingFor` names the ally in the way, or one at the front if only that one leads
    to a fight, so stuck detection limits a hold with nobody fighting. `baselineRuleAt` names a
    `RuleRef` index past `BASELINE_RULES`.
  - **What gives way to the hold (ETH-445, `combat/frontFirst.ts`).** The hold sits low, so for an
    adventurer whose own rules include `act.guard_front` the engine filters a few rules above it
    (`frontFirst`). Blocked behind an ally with no short way round and below
    `HELPFUL_ZONE_HP_PERCENT`, with a healing zone in reach: Guard the front yields, and
    `act.seek_helpful_zone` goes there and waits (a deliberate wait) until healed or the zone ends,
    with a foe in sight too. A swap that relieves the ally comes first, and `act.rush_caster` gives way to
    that swap too (ETH-426; a hold that only waits leaves the rush alone). Otherwise, where the hold
    applies, it wins over `act.seek_helpful_zone` and `act.hunt_zone_owner`. Behind an ally facing a
    `support`, which nothing holds against, a zone that doesn't heal is left alone too, and right behind an ally who
    is fighting (`fightAhead`) `act.explore` becomes a wait on that ally, so the Tank doesn't explore off and walk
    straight back; once the ally stops fighting it explores as usual (ETH-467). `act.ambush` needs no
    filter: its condition is false with an enemy in sight, and the hold needs one. A rule stuck
    detection has dropped gives way to nothing.
  - **Thrown items, Controller and Softens targets (ETH-195).** An item is *thrown* (`isThrown`) when
    every effect has `to: 'other'`; the schema ties that to the `ranged` ability tag and the `flask`
    category. The `throw` action (`src/sim/combat/throw.ts`, `{ index, target }`) needs a hostile in
    sight within `THROW_RANGE` (5). The throw always hits, but the target can resist the status.
    Resolve resistance first, then wake and alert the group if the harmful status lands. Each
    executed throw calls `makeNoise` once at the impact tile, even after full resistance. Both
    avoidance and noise can draw from the combat RNG. The `use` action refuses thrown items.
    `sourcesByTag(ctx, tag, target)` returns thrown sources for an enemy target and none of them for
    the user, so `act.use_ability` can never "quaff" a Thunderpod. Sources today: *Thunderpod* (`control`,
    stun 2) and *Hobbling tar* (`control`, `debuff`, Hobbled 8, speed x0.6; ETH-331), both with
    `ranged`. They are issued by `ClassDef.supplies` (the Lorekeeper, one each; known on sight, kit,
    never sold) and never loot. *Controller* `cond.control_target` -> `act.disable_foe
    { tag: 'control' }`: the most dangerous threat in range (`monsterThreat`, then HP, distance and id)
    that the source can still affect. Skip stunned targets, then `canLandOn` checks whether the target
    already carries or blocks the item's status. Steadied blocks another Thunderpod stun but allows
    Hobbling tar. The class roles Bulwark, Warden and Aegis use the same control action through
    `cond.control_ready`, which yields to urgent healing, overload and harmful ground zones. Warden's
    starting supplies are in Thunderpod-then-tar order, so with one threat still in range after the stun
    expires, Warden can slow it while it is Steadied. Sources that cannot affect a target are skipped
    without memory. Nothing carried -> the skipped note "no controlling abilities, fighting normally",
    the same trace route as `act.use_ability`. *Softens targets*
    `cond.soften_ready` -> `act.soften_target { tag: 'debuff' }` throws at the foe it is about to fight
    (adjacent first, else the focus's pick in range) while it lacks the debuff: once per target while
    it lasts, no counter. Rules: `src/sim/combat/controlRules.ts`. `--role ID` in `npm run sim`.
  - **Habits (ETH-194).** Content in `src/content/tacticsHabits.ts`, six habits, each rows or one
    parameter, never both. *Quick to quaff* and *Sparing with potions* (an exclusive pair) carry
    `params.healBelow` (60 and 20), which the baseline's first urgent rule reads through the new
    condition `cond.needs_healing` (`habitParams.ts`: `healBelowOf(actor, 35)`), so with no habit that
    rule is the old 35% line exactly; its trace detail names the habit. *Treasure hunter*
    `cond.calm` -> `act.pick_up { maxDetour: 30 }` (the baseline's is 8); *Avoids combat*
    `cond.enemy_visible` -> ETH-193's `act.avoid_fight`; *Finisher* `cond.finisher_target` (a threat
    at 35% HP or less within 6 tiles, none adjacent) -> `act.finish_wounded`; *Bodyguard*
    `cond.healer_far` (an ally whose picked role is Healer more than 3 tiles away, none adjacent) ->
    `act.stay_by_healer`; *Curious* `cond.curious_ready` -> `act.test_unknown` (drink a potion whose
    type is unknown, at 70% HP or more, no threat in sight, a known way out; `calmWithExit` is shared
    with `cond.safe_to_test`). Exclusive pairs: Quick/Sparing and Avoids combat/Finisher. Habit rows sit
    ahead of the whole baseline, so `cond.calm`, `cond.finisher_target` and `cond.healer_far` are safe
    on their own: never with a threat in sight (or adjacent), while fleeing, or while the party is
    heading out or the floor is overstayed. Conditions and actions: `src/sim/combat/habitRules.ts`
    and `src/sim/items/habitRules.ts`. **Secrecy:** Curious chooses by known category and
    `isInstanceTypeKnown` only; `test/sim/tacticsHabits.test.ts` checks the decision is the same for
    two different unknown potion types. The baseline's emergency gamble on an unknown potion stays at
    its own 35% line (`act.quaff_healing` refuses it above that), whatever `healBelow` a habit sets:
    Quick to quaff drinks known healing at 60% but gambles on an unknown potion only below 35%.
  - **Habit slots.** `capacity(profile, 'habitSlots', 1)` (`habitSlotsOf`, `src/meta/prepare/habits.ts`,
    clamped to `MAX_HABITS` 3; the Guild Hall's Habit Tutor, id `upgrade.rule_clerk` kept so owned
    nodes in saves stay valid, grants +1) goes into `RunConfig.habitSlots` in `buildRunConfig`. The sim
    checks it in `tacticPickProblems(picks, slots)`, used by `createRun`, `setTactics` and the
    `core.tactics` invariant ("2 habits, but only 1 habit slot"); left out, only `MAX_HABITS` applies, so
    hand-built runs need not set it. `startRun` cuts a stored build to the slots (`fitHabits`, first
    habits kept, so an exclusive pair is never left behind) so a respec never stops a run starting.
    Capacities are derived from owned nodes, so renaming the key `ruleSlots` -> `habitSlots` needed no
    save migration. `npm run sim -- --habit ID` gives every adventurer one habit.
  - **Party stances (ETH-071, `src/content/stances.ts`, `src/sim/ai/stanceRules.ts`,
    `stanceParams.ts`).** A stance's rows run ahead of the whole baseline, so each row names a
    **guarded condition**: `stanceBlock(ctx)` is the one place that says when the baseline has
    something more urgent (heading out, fleeing, an enemy next to the actor, a threat in sight,
    healing it carries and needs, overloaded); `cond.delve_ready`, `cond.party_worn`,
    `cond.reckless_charge` and `cond.fall_back_ready` all start with it, and
    while a threat in sight is the only thing holding a stance's `cond.delve_ready` row back, `act.explore` stands down
    (ETH-382, `exploreYieldsToStairs`, same share test and percent) so the baseline's `act.descend` or `act.gather` runs
    instead of the two undoing each other; it explores when neither can act (stairs unreachable, or dropped as stuck),
    and while it is steering a wounded adventurer with no healing around that threat (`avoidedThreats`, ETH-148).
    `act.regroup` and the scout's ranging ahead only act while `act.explore` would, so they stand down with it.
    `cond.delve_ready` also stands down while another party member on the floor is resting to recover (ETH-388, by
    `cond.ally_resting`), so Delve and Reckless go back to them by the baseline's `act.wait_for_ally` instead of
    waiting at the stairs until the wait is dropped as stuck. The floor's turn cap still ranks above that wait.
    Delve's first row pairs the same condition with `act.pick_up` (ETH-389), ahead of `act.descend`: an item underfoot, or
    a wanted one within the stance's `pickupDetour`, is taken before heading down, and no baseline rule that sits between
    (a fountain, a habit) can lead the adventurer out of its reach first. Reckless has no such row and heads down past loot.
    `test/sim/stances.test.ts` pins the priority order. A stance may also carry **params**
    (`STANCE_PARAM_LIMITS`: `fleeBelow`, `fleeRelease`, `pickupDetour`, `floorCapPercent`,
    `leashPercent`, `avoidCache`) that replace a baseline constant, read with `stanceParamOf(actor, key, fallback)`
    in `cond.fleeing`, `act.flee`, `updateThreatMemory`, `cond.floor_overstayed`,
    `act.pick_up`, `cond.delve_ready` and `cond.party_scattered`. A stance with no key plays the baseline number,
    so Steady (no rows, no params) is the baseline. `act.charge` is Reckless's own
    walk-at-the-enemy action (it remembers a threat for `CHARGE_MEMORY_TURNS` so a corner can't
    flip it back to exploring); it does not touch `act.approach_enemy`. Rows that head down pair
    `act.descend` with `act.gather`, or the member at the stairs would wander off to explore
    while the party gathers. Fall back and Cautious's retreat set `RunDomainState.leaving`,
    which is one way: re-picking a stance does not turn the party back. Cautious's and
    Reckless's `leashPercent` (60 and 175) scales the picked formation's leash (ETH-151). The old `doctrine` content kind stays as an
    empty placeholder; stances replaced it, and `tactic.*` ids are what the Library unlocks.
    `npm run sim -- --stance ID` runs every adventurer on a stance.
  - **Tag fallback:** rows ask for tags through `act.use_ability { tag }` (`bestByTag`). With
    nothing of the tag it returns a `RuleSkipped`, which the engine turns into a trace note
    named for the option ("Healer: no healing to use, carrying on as normal") on whichever rule
    fires instead.
  - **Trace:** an option's rule has `RuleRef { set: 'own', index, option }`, and its `ruleFired`
    detail starts with the option's name ("Healer: using Mending draught (...)"), so the log line
    and the party card name it. The log label of such a rule reads `tactic`.
  - **`setTactics` command** (`tacticsCommand.ts`): with no `actor`, the party's `stance` and
    `formation`, applied to every member; with `actor`, that adventurer's `role`, `range`,
    `focus` and `habits`. Checked whole before anything changes; emits one `tacticsSet` event per
    axis changed; the new rules apply at the adventurer's next decision. The sim never changes
    picks on its own (no automatic switching). Habit slots are checked here (see Habits below);
    the 14 starter tactics stay free from run 1 while the 17 remaining tactics are unlocked by
    the 16-node Library Tactics tree (`src/content/town/library.ts`, ETH-163; `UPGRADE_KIND.check`
    refuses any node that locks a `default` tactic or a class default build's pick, and `startRun`
    drops Library-locked roster picks until their nodes are owned).
  - **Roster and saves:** `AdventurerRecord.tactics` (optional `AdventurerPicks`, adventurers
    slice version 2, a no-op migration since old records simply have none) is set with
    `setRecordTactics`; `startRun` copies a record's playable picks into the member's config.
    The run state version is 44 (ETH-088: `AdventurerPart.talents`, `AdventurerPart.masteryOverflow`; before it, ETH-037 43: `AdventurerPart.abilities`, `ActorPart.cooldowns`, `ActorPart.mpClock`, and ETH-194 42: `RunConfig.habitSlots`, kept in `state.config`). The save
    envelope version is unchanged: nothing about its layout changed.
- **Stuck detection** lives in `AiMemory`: if position and explored percentage are unchanged
  for N turns, the current goal is dropped, a different one is chosen and the change is logged.

As built in `src/sim/ai/` (ETH-009):

- **The engine is `ruleDecide`**, the default `Decide` of `step` (§3.3). An actor is AI-driven
  when it has an `ai` part (`{ rules, memory }`, plain data); adventurers get one in `createRun`
  with no rules of their own. Actors without one (monsters, until they get rule sets in M1)
  wait with no trace.
- **Registries live in the sim, not content:** `CONDITIONS` and `RULE_ACTIONS` are `Registry`s
  of code (they read run state), built with `defineCondition` / `defineRuleAction`, which parse
  the rule's `params` before `evaluate`, `resolve` or `describe` see them (`noParams` for none).
  Ids are `cond.*` and `act.*`. Each condition has a `scope` (ETH-121): `actor` conditions read
  the deciding actor; `run` conditions read only the run, so data `Requirement`s can check them
  outside rules (Contracts, "Shared conditions"). `paramSchema` arrives with the rules editor (M3). Since ETH-055
  the registries live in `registries.ts` and the hub fills them: the core lists
  (`CORE_CONDITIONS`, `CORE_RULE_ACTIONS`) first, then each domain's (Contracts).
- **Walking the rules:** `rulesOf(actor)` walks `MONSTER_STATUS_RULES` ahead of `actor.ai.rules` for non-adventurers (`src/sim/combat/statusAi.ts`, ETH-199: `cond.feared → act.flee_fear`, then `cond.taunted → act.attack_taunter`, without altering saved `ai.rules`), then the actor's own rules, then `BASELINE_RULES` (for adventurers). A rule is taken if it is
  enabled, isn't a dropped goal, names a registered condition and rule action with good params,
  its condition holds, and its action resolves to a request that passes `validateAction`.
  A rule action whose condition held may return `{ skipped: string }` (`RuleSkipped`, ETH-094) to
  pass without acting while appending a note to the trace of whichever later rule fires.
  Anything else is skipped, never an error. `chooseRule` does the walk without side effects.
- **Trace:** `ruleFired { actor, rule: RuleRef, condition, action, detail }`, where `RuleRef` is
  `{ set: 'status' | 'own' | 'baseline' | 'player', index, option? }` and `detail` reads "Explore: heading for unexplored ground
  6 turns away", with the condition's detail in brackets when it has one. The same is kept as
  `ai.memory.intent` for the party card, along with optional `goal?: Pos` (ETH-019) for the tile
  the actor is heading for or targeting (`pathAlong` endpoint for map-following/flee rules, or
  the target tile for adjacent/ranged rules; omitted when untargeted).
- **Baseline rules**, in order (0-based indices, as of ETH-061):
  0 `cond.wounded { percent: 35 } → act.quaff_healing`, 1 `cond.overloaded → act.drop_lowest`,
  2 `cond.stuck → act.back_off` (and `cond.fleeing → act.flee` right after it, ETH-148), 3 `cond.heading_out → act.retreat_run`,
  4 `cond.heading_out → act.gather { dir: 'up' }`, 5 `cond.floor_overstayed → act.descend { regroup: false }`,
  6 `cond.hurt_no_healing { below: 50 } → act.use_encounter { kinds: ['encounter.fountain'] }`, 7 `cond.always → act.pick_up { maxDetour: 8 }`,
  8 `cond.always → act.explore`, 9 `cond.always → act.descend`, 10 `cond.always → act.gather`,
  11 `cond.bottom_floor → act.retreat_run`, 12 `cond.always → act.wait`. Tests should find an
  index with `BASELINE_RULES.findIndex` rather than hard-code it. So a hurt adventurer drinks
  its own healing potion below 35% HP first, and walks to a fountain below 50% only when it
  carries none. The items ones (ETH-061) are spliced in from `ITEMS_BASELINE_URGENT` and
  `ITEMS_BASELINE_LOOT` (`src/sim/items/rules.ts`): `act.quaff_healing` drinks the healing
  potion that best covers the missing HP; `act.drop_lowest` drops the droppable thing worth least for its
  weight (as many of a stack as the drop planner says); `act.pick_up` picks up a wanted
  item on the tile, or walks to the nearest remembered wanted one within `maxDetour` steps.
  `act.use_encounter` (ETH-116, `src/sim/floors/encounterRules.ts`), named here for fountains,
  walks to the nearest remembered fountain that isn't dry and whose last observed draught in
  `floors.observedFountains` is not harmful (`outcome === 'bane'`, ETH-094), without peeking at
  untouched fountains' hidden draughts, explaining any skipped harmful fountain in the trace, and
  drinks. After the loot rules `BOUNTY_BASELINE` makes a bounty's short detour (ETH-031, "Bounties").
  Between `ITEMS_BASELINE_LOOT`
  and `act.explore`, `cond.party_scattered → act.regroup` (ETH-145) keeps followers grouped with
  the party lead while ground remains to explore. The heading-out ones (ETH-062)
  are in
  `src/sim/run/rules.ts`; the floors ones (ETH-058) in `src/sim/floors/rules.ts`:
  - `cond.party_scattered → act.regroup` (ETH-145): walks a straggler back to `partyLead` (the
    first living party member on the floor, who regroups on no one) when farther than the
    formation's `leash`, continuing until within its `close`, and only while `act.explore`
    still resolves so it never fights the descent. **Formation (ETH-151):** `partyCohesionOf(actor)`
    (`src/sim/ai/stanceParams.ts`) returns `{ leash, close, formation }` from the actor's picked
    formation option (Spread out 30/12 by default, Loose 14/6, Stick together and Rally on bosses
    8/3, values in `src/content/formations.ts`), scaled by the stance's
    `leashPercent` (`max(2, round(leash * pct / 100))`, close likewise, capped at the leash).
    The regroup trace and `act.regroup` detail name the formation. Rules that range by the party
    (the Scout, ETH-193) should read `partyCohesionOf(...).leash`. `--formation ID` on
    `npm run sim` runs every adventurer on a formation.
  - `act.descend` heads for the remembered stairs down and takes them. With `regroup` (the
    default) a member on the stairs takes them only when every living member on that floor is
    gathered (`gatheringAt`: within `GATHER_RADIUS`, 2, of the stairs or of a gathered member,
    so a queue in a corridor counts), and a gathered member doesn't crowd stairs a party member
    stands on (`partyMemberAt`). Anyone else on the stairs is walked up to, and fought if
    hostile, since only a party member will ever take them and move off (ETH-113; `act.retreat_run`
    does the same on the stairs up). Members on other floors are not waited for. It can't be
    done before the stairs down are seen or on the bottom floor.
  - `act.gather` (`idle`) waits at the stairs meanwhile: "waiting at the stairs down for Mira".
  - `cond.floor_overstayed` holds once the party has been on the floor `floorTurnCap` game
    turns (default `FLOOR_TURN_CAP`, 1000, scaled up by the floor type's area against the Old Delve's
    64x32 and rounded to 100 since ETH-230: a 112x56 floor gets 3,100; an explicit
    `RunConfig.floorTurnCap` is used as it is), the safety net: the baseline then heads down
    without exploring further or waiting. A stratum's `encounters` (ETH-230) merge field by field
    over the dungeon's (`floorEncounters`, handed to the encounter code through `floorDungeon`), and
    a placeholder stratum's `dangerCap` rides on `floorEcology` so monsters are drawn at no more than
    that Danger (ETH-315 or the strata items remove it).
  - `cond.bottom_floor` holds while a living party member is on the bottom floor (run-scope since
    ETH-121; see "Shared conditions"), where the baseline, with nothing left to
    explore, fires `act.retreat_run`: the party turns back, climbs out and the run ends as a
    retreat (ETH-062; a victory once contracts add victory checks). Right before it,
    `cond.stuck → act.wait` (ETH-145) holds while `act.explore` is temporarily dropped so a stuck
    member waits out `DROP_TURNS` instead of aborting the whole run.
  - `act.explore` is frontier-based: the goals are tiles the actor could enter (on the party
    memory's path grid, closed doors at `OPEN_DOOR_COST`) with an unseen neighbor. Standing on one
    always reveals its neighbors, so each goal reached shrinks the frontier, and explored dead
    ends are never goals nor on a shortest route to one. Both the floor lead and party followers
    stay committed to the lead's current `act.explore` `goal` until it leaves the frontier or
    becomes unreachable (ETH-145), preventing adjacent ally costs from flipping branches and
    keeping the party pushing one corridor together. A closed door next on the route becomes
    `openDoor`; another actor on the next tile becomes a wait ("waiting for X to get out of the
    way"), recorded as `memory.waitingFor`, unless it is a party member willing to swap
    (`willingToSwap`, ETH-017): one whose own last decision waited on this actor, or one with no
    decision yet or an `idle` one. Then it becomes a `swap` ("squeezing past X"). A member busy
    heading elsewhere is waited behind, never pushed back the way it came. One whose last decision
    was to attack, shoot, cast or tend (`isFighting`) is never swapped with by an adventurer that
    is itself ranged (ETH-214), so two slingers don't trade places forever; a melee adventurer
    still comes through past a shooter or caster, who fires on from behind. Otherwise the follower
    holds ("holding behind X, who is fighting Y", `fightAhead` follows a queue) and stuck detection
    does not count holding behind a fight. This lives in
    `followMap`, so every map-following rule action gets it. It returns `null` once no frontier tile is reachable, and the actor settles on
    `act.wait`. Tiles where an adjacent actor stands cost extra in `aiPathGrid` (`ALLY_OCCUPIED_COST`
    (2) for party members, `OCCUPIED_COST` (8) for others), while distant party members are not
    penalized so allies in another corridor don't flip route choices. A fallen body takes up no tile
    and changes neither grid (ETH-407).
  - `act.back_off` follows a flee map away from where the actor got stuck, with occupied tiles
    blocked. It stands down while the floor net is latched and has a way to the stairs
    (`pursuitYieldsToFloorNet`, ETH-407), unless the dropped goal is `act.floor_net` itself.
  - `act.pick_up` walks to what the party remembers on a tile and judges the real item on arrival.
    Should they disagree (memory shows something wanted, nothing there is), `checkDeclinedTile`
    (`src/sim/ai/declined.ts`) adds the tile to that actor's `memory.declined`, a floor and
    positions, and `pickUpTarget` stops walking to it until the actor leaves the floor; an item
    underfoot is still judged on the spot. It runs beside `checkFloorNet`, not in rule choice. The
    field is optional (no save bump) and guarded by `declinedProblem` in `core.aiMemory`.
  - `act.wait` is marked `idle`.
- **Possession (ETH-066)** is first in the decision order, ahead of the engine: `AiPart.possessed`
  (`true` or absent; at most one, a party adventurer, invariant `core.possession`) makes `step`
  hold at the adventurer's turn until a `playerAction` arrives (§3.3). Any queued player action of
  a party member is traced as `ruleFired` with `rule: { set: 'player', index: 0 }`, condition
  `player`, and detail "Your command: attack north" (`describePlayerAction`), which also becomes
  the intent; the log labels it `player`. Possessing or releasing resets `still`, `waited`,
  `last` and `waitingFor`, and releasing clears a player intent, so the AI decides afresh the same
  turn. `willingToSwap` never offers to push a possessed member around. The movement keys send
  the core `bump { dir }` action, which comes to the first of attack, open door, swap or move
  that validates (`bumpTarget`); when none does, it fails with the move's reason. Snapshots carry
  `possessed` and `awaitingInput` on each `PartyMemberView`.
- **Fleeing (ETH-148, `src/sim/combat/threat.ts`):** baseline rule 2 is `cond.fleeing → act.flee`.
  `isThreat` decides who counts: an enemy that will come and hurt the party (damage stat above 0, a
  bolt, a rule that approaches, surrounds or bolts, or a bundle or template that deals damage or
  applies a harmful status; adventurers always). "Threat" means "will come after you", not "can
  deal damage": a blow does at least 1 (`rollDamage`), so a moss tender still hits if cornered, but
  it never pursues and flight ignores it (trace: "ignoring the moss tender: it can't hurt anyone").
  `visibleThreats` is `visibleEnemies` through it; `cond.safe_to_test` uses it too. Before each party
  decision `updateThreatMemory` records where threats were seen (`memory.threats`, dropped after
  `THREAT_MEMORY_TURNS`) and runs the hysteresis (`memory.fleeing`): fleeing starts below
  `BASELINE_FLEE_PERCENT` (35) with a threat in sight, and ends at the release level (`fleeReleaseOf`: `FLEE_RELEASE_PERCENT`, 60, unless the stance sets its own) or
  after `FLEE_CALM_TURNS` (12) without seeing one. While it lasts `act.flee` runs from visible
  threats, or from remembered positions when none is in sight ("still fleeing: ... in pursuit").
  Once back above the start threshold (still running on hysteresis alone) it fights a threat that
  is next to it rather than fail Flee checks. With no free step left, `act.hold_position` (baseline
  rule after `act.rush_caster`, idle) stands still instead of letting exploring walk back toward the
  threat, for at most `FLEE_HOLD_TURNS` (12) decisions, after which fleeing is dropped.
  Wounded (below the release HP) with no healing potion, `act.explore` and `act.pick_up` plan on a
  grid where `avoidThreats` has added cost around each remembered position (`AVOID_PENALTY` at the
  tile, fading to nothing at `AVOID_RADIUS` and over `THREAT_MEMORY_TURNS`), a soft weighting, so
  the route goes round when another exists (trace note: "avoiding X's last position while wounded").
- **Stuck detection** runs before the walk. Each decision records the actor's floor, position and
  the party's seen-tile count (`memory.last`). Staying within `LOITER_RADIUS` (1) tile of where the count
  began counts as not moving, so two rules that undo each other (flee, then walk back toward the
  item behind the enemy) are caught too (ETH-142 turn-cap fix). After `STUCK_TURNS` (10) decisions in a row with
  none of them changing while the last rule fired was not `idle`, that rule becomes
  `memory.dropped` and is skipped for `DROP_TURNS` (20) turns, a `stuck` event says why, and
  `cond.stuck` holds meanwhile, so the actor backs off and then waits until the goal comes back
  (backing off gives way to a latched floor net, ETH-407).
  If `act.back_off` itself gets stuck while a goal is dropped, it sets `dropped.backedOff = true`
  and stops backing off for the rest of `DROP_TURNS` without overwriting (and un-dropping) the
  original dropped rule (ETH-145).
  Loot work counts apart (ETH-337). Picking up on the spot (an `act.pick_up` intent with no goal
  tile), `act.drop_lowest`, `act.equip_upgrade`, `act.salvage_lowest`, or waiting behind a party
  member doing one of these (`lootAhead` follows a queue, like `fightAhead`) leaves `still` as it is
  and raises the optional `memory.loot`; at `LOOT_STUCK_TURNS` (50) the rule is dropped the same way.
  Walking to an item is not loot work. Other decisions leave `loot` as it is, so a loop mixing both
  reaches one of the two limits; both counts start over once the actor moves on or the party sees new
  ground. No save bump.
  Waiting counts too (ETH-113): `memory.last.party` keys where every living party member stands,
  and `memory.waited` counts decisions in a row that wait by an `idle` rule other than the plain
  `act.wait` (gathering at the stairs, say) while that key is unchanged. At `WAIT_STUCK_TURNS`
  (50) that rule is dropped the same way, with a `stuck` event ("Waited 50 turns with nobody in
  the party moving (...)"), and the walk chooses again at once. A straggler still on the move
  resets the count, so gathering for the party is never cut short.
  Futile flights (ETH-320, `src/sim/combat/futileFlee.ts`): a flight in which a threat that is faster than the adventurer
  keeps it within its ranged reach for `FLEE_FUTILE_TURNS` (24) decisions (`fleeing.chased`) gives up. `memory.futile`
  then names the pursuers for `FLEE_FUTILE_MEMORY` (400) turns, `fleeThreats` and `fleeMarks` leave them out of flight,
  and `checkFutileFlee` emits one `stuck` event. When other threats remain visible or freshly remembered, the same flight
  continues with a reset chase counter and the usual calm and recovery limits (ETH-425). Optional fields, no save bump.
  A cornered flight gives up the same way (ETH-420). A decision spent on `act.rush_caster` during a flight means
  `act.flee` had no step; a caster that then steps back reopens one, and the two used to alternate. At the second such
  decision (`fleeing.rushed`, `FLEE_FUTILE_RUSHES`) the casters in reach join `memory.futile`, listed in
  `futile.cornered` as well so the `act.flee` trace gives the right reason. The flight ends only if no other threat is
  left to run from (in sight or freshly remembered); otherwise it goes on against those, with `rushed` cleared and
  `lastSeen` not counting the ignored casters. While any flight is on, `act.rush_caster` skips the foes in
  `memory.futile` (and says so in the trace), so the adventurer doesn't alternate between rushing one and fleeing
  another. After `FLEE_PINNED_HOLDS` (2) consecutive holds, if a visible foe in `memory.futile` can still
  reach the adventurer with a ranged power, every remaining `fleeMarks` entry joins `futile.cornered` and
  the flight ends (ETH-444). This prevents an immediate restart at low HP. Neither give-up emits a stuck event.
  Flee/return cycles (ETH-189, `src/sim/combat/recover.ts`) are counted by flights, not position:
  a hurt adventurer that flees a foe on the way to its goal, calms down, walks back and flees
  again moves and explores, so none of the above sees it. `updateThreatMemory` keeps
  `memory.fleeCycle` (flights begun within `FLEE_CYCLE_WINDOW` (150) turns and `FLEE_CYCLE_RADIUS` (8)
  tiles of each other with HP never back to the release level; cleared on recovery, and on a floor change by `clearFloorFleeMemory` in `moveEntity`, ETH-373). At
  `FLEE_CYCLE_LIMIT` (3) flights `checkFleeCycle` (engine) emits a `recovering` event (ETH-382: the rule working, so
  log only, not a `stuck` event, and outside the stuck counts) ("Fled X 3 times
  without recovering ... Resting ...") and sets `restUntil`, so baseline `cond.recovering →
  act.rest` (idle, after the fountain rule; exempt from the waiting count like `act.wait`) holds the
  adventurer still for up to `FLEE_REST_TURNS` (500) or until HP is back, with no threat in sight.
  After `FLEE_CYCLE_GIVE_UP` (8) flights in one cycle, or `FLEE_REST_GIVE_UP` (2) rests that did not
  bring HP back, the cycle is hopeless: `checkFleeCycle` sets `fleeCycle.blocked` (the newest remembered
  threat's spot) and emits a `stuck` event, the player-facing line ("Can't get past the X ... Consider
  the Fall back stance."). While `blocked` is set, `blockFleeZone` (`combat/zone.ts`) makes every tile within
  `FLEE_BLOCK_RADIUS` (6) of it impassable for `act.explore`, `act.pick_up` and `act.descend`, so the
  adventurer explores elsewhere or goes down another way if one exists; if not, the baseline rule
  `cond.cycle_blocked → act.rest` (below explore, descend and gather) holds it still until HP is back to
  `FLEE_HOPELESS_RECOVER_PERCENT` (90), which ends the cycle and the zone. One adventurer never ends the run
  (ending it early is the player's choice, e.g. the Fall back stance); the turn cap is the only hard net.
  A flight that begins after a rest has ended or been cut short clears `restUntil`, so the next rest can
  start inside the same cycle (`rests` counts them). While any other party member's last decision was
  `act.rest`, baseline `cond.ally_resting → act.wait_for_ally` (same slot as the rest rule) keeps everyone
  else within `PARTY_CLOSE` of them, waiting ("waiting for X to recover"). On the way there, one whose step would be a
  swap with another whose last decision was also `act.wait_for_ally` waits behind it instead (ETH-374, "queueing behind
  X"): two of them in a corridor would otherwise trade places for as long as the rest lasts.
  `fleeCycle` is optional state: absent until a flight begins, so no `STATE_VERSION` bump.
- **Escape direction (ETH-154, `src/sim/combat/escape.ts`):** `act.flee` asks `escapeStep` for its step. It takes the flee
  map's best step unless another free step (not next to a danger, not blocked) costs within `ESCAPE_TIE_MARGIN` (2) of it;
  among those it picks the one closest to a living party member on the floor, then to the known stairs up (goal maps on
  the same path grid), then the cheapest. A tie-break only, never a detour from a clearly better escape. The trace adds
  ", fleeing toward Mira" or ", fleeing toward the stairs up" when that decided the step. `cond.boxed_in → act.rest`
  (baseline, after `cond.recovering`) holds an adventurer still when it is wounded (`isWounded`), has fresh remembered
  threats, and every frontier tile and known way down is within `GUARDED_RADIUS` (= `AVOID_RADIUS`, 6) of one (`isBoxedIn`).
  `checkBoxedIn` (engine) latches `AiMemory.boxedIn` (optional, so no version bump) and, since ETH-214/ETH-220, emits its one `stuck`
  line per episode only when `BOXED_STUCK_TURNS` (13) turns of resting have not raised HP (`AiMemory.boxedCheck`, optional; `STATE_VERSION` 48; a rest that is
  recovering is not stuck, and the window spans `RECOVERY_INTERVAL`) ("Mira is wounded with no healing and threats on every way forward: resting until HP is back to
  60%, but HP has not risen in 13 turns. Consider the Fall back stance."); the latch ends when the adventurer is no longer wounded or boxed in. `act.rest` is ETH-189's. This never ends the run. On the
  way out, `cond.cycle_blocked_leaving → act.rest` (above `act.retreat_run`) keeps a hopeless-cycle adventurer from looping
  flee / walk back toward the stairs past the foe (the rest ends at `FLEE_HOPELESS_RECOVER_PERCENT`).
  Escorts (ETH-370, `src/sim/combat/escort.ts`): in a party, that rest also writes `memory.escort` (`floor`, `failed`,
  `on`, `apart`; optional, so no `STATE_VERSION` bump). It is cleared at `FLEE_HOPELESS_RECOVER_PERCENT`, and on a floor change
  unless `on` is set: an active escort crosses the stairs without `fleeCycle`, and there a flight or a separation ends it
  outright, with no new rest (ETH-373). Three baseline rows above `act.retreat_run`
  act on it: the others walk back to the member and wait (`cond.ally_stranded → act.go_back_for_ally`, exempt from the
  waiting count); once every living member on the floor who can reach it is within the formation's close distance,
  `checkEscort` sets `on`, which lifts the rest (`cond.being_escorted → act.head_out_escorted`), and the others head up
  with it (`cond.escorting → act.escort_ally`), neither side walking on beyond the close distance. A member still resting
  comes first (ETH-382): escorts go to it before one already being escorted, and an escorted member leaves
  `act.head_out_escorted` for `act.go_back_for_ally` and rests beside it until both can go. With two on escort, the one
  able to take the stairs does, without waiting for an escort. The other escort waits do
  count as waiting, so `WAIT_STUCK_TURNS` breaks a deadlock. A flight during an escort on the floor it began on fails it and the member rests
  again. An escort also ends, with nothing failed, once nobody
  else is alive, those on the floor cannot reach the member, or it has had its floor to itself for `ESCORT_APART_TURNS`
  (20; the stairs are taken one at a time, so a shorter separation keeps it on). After `ESCORT_FAIL_LIMIT` (2) failures on a floor the others just stay with it until it recovers. Fighting,
  fleeing and healing rules all rank above these, nothing here turns a party back, and a lone adventurer gets no record.
- **Ability tags (ETH-192).** A source the AI can use (a usable item today; class abilities and
  wands later) declares `abilityTags`, a list from the closed `ABILITY_TAGS` vocabulary in
  `src/content/abilityTags.ts` (`heal`, `buff`, `damage`, `debuff`, `control`, `ranged`, `area`,
  `escape`, `utility`). They are separate from the free-form `Def.tags`. The item schema requires
  them on exactly the usable items. `bestByTag(ctx, tag, target?, filter?)` in
  `src/sim/ai/abilities.ts` returns the best usable `TaggedSource` (pack index, power, a readable
  reason) or `null`; tactics (ETH-162) and rule actions ask for a tag, never a class, spell or
  item. For `heal` it picks the weakest source that covers the missing HP, else the strongest, and
  ranks heal-over-time after healing at once. Items act on their user only, so a target other than
  the actor yields `null` until a ranged source exists. Secrecy: an item whose type is still
  unidentified is never a source, so the answer is the same whatever it really is; the Codex
  "Works as" field shows tags only on the same gate as the rest of the card. `bestHealing` (the
  baseline quaff) is built on it; its unknown-potion emergency gamble stays in the rule action.
  `utility` (identify, uncurse) is outside the tactics-facing set: tactic options should not
  target it. Every new ability must declare its tags (ETH-037).
- **Speed:** a lone adventurer explores a generated Hewn Halls floor in about 200 party turns
  (280 at worst over seeds 1–100), and 100 such floors run in about 3 s in the test suite. A
  ten-floor dungeon takes a lone adventurer about 2,400 turns and a party of four about 1,200.
  `frontier` scans the floor with plain loops (no closures) since it runs at every exploring
  decision.

---

## 5. Content (`src/content/`)

- One folder per type (`monsters/`, `items/`, `classes/`, `races/`, `omens/`, `deities/`,
  `upgrades/`, `floors/`, `conditions/`, `ruleActions/`, `text/`).
- Definitions are written through helpers such as `defineMonster({...})`, which give type
  checking in the editor and register the result.
- Every def carries what the Codex and tooltips need (`name`, `description`, `tags`, and
  `glyph` and `color` where it appears on the map). There is no separate Codex data to keep in sync.
- Log lines and UI labels for mechanics are templates under `text/`
  (`"{actor} hits {target} for {n}"`), keyed by event type or content id.
- `tools/validate-content` runs the same validation as game start-up, and is part of `npm test`.

As built (ETH-015):

- **Layout:** one file per type for now (`terrain.ts`, `features.ts`, `classes.ts`, `races.ts`,
  `floors.ts`); a type moves into its own folder when it grows. Each file holds the def
  interface, its `Registry`, a `ContentKind` (`{ registry, schema, refs? }`), a `define*` helper
  that registers a def with type checking, and the defs themselves. `CONTENT_KINDS` in
  `registries.ts` lists every kind. Monster, item, contract, bounty, omen and deity are
  placeholder kinds with no defs yet (item and contract have since been filled in) (Contracts, "Content kinds").
- **Schemas are Zod 4** (`zod`, bundled), built from shared pieces in `schema.ts`: `defShape(prefix)`
  (an id in the kind's namespace, a non-empty name and description, lowercase tags),
  `glyphSchema` (one character, a lowercase `#rrggbb` color, optional `bold`) and number
  helpers. Objects are strict, so a misspelt field fails. Defs are checked against the schema,
  never rebuilt from it, and Zod runs `jitless` because the built app's CSP forbids eval.
- **`checkKinds(kinds, targets)`** returns every problem as a line naming the def and field:
  `class "class.frail": hp: must be above 0`, or `class #2 (no id)` when the def has no usable
  id. Then, for defs whose shape is valid, it checks each id from `refs(def)` against the kind's
  registry by `kind` name, among the content kinds and `targets` (code registries such as the
  sim's `GEN_STEPS`): `floor type "floor.x": steps[1].step refers to unknown generation step
  "gen.mazes"`. A ref to a kind with no registry given is a problem too. `checkContent` and
  `validateContent` run it over `CONTENT_KINDS`; the latter throws a `ContentError` with every
  problem in `problems` and the message.
- **Start-up:** the sim's `checkGame` / `validateGame` (`src/sim/validate.ts`) add what only the
  sim can check: floor types' steps against `GEN_STEPS` and their params with `checkFloorType`,
  `TERRAIN_IDS` and the feature ids in `DEFS` (which are now taken from the content defs), and
  the baseline rules' condition and rule action ids. `main.tsx` calls `validateGame()` before
  rendering. `tools/validate-content.ts` reports the same problems plus a count per kind. It runs
  with `tsx` as `npm run validate:content` (exit code 1 on problems), and its test runs the
  same `checkGame` in `npm test`.
- **Reachability (ETH-143):** `tools/content-reachability.ts` (`reachabilityProblems`, run by
  `validateContent`, so by `npm run validate:content` and `npm test`) checks that every def can
  come up in a run: each monster spawns on some dungeon floor (`monsterWeightAt`, ecology included;
  `MonsterDef.handPlaced` opts out defs only placed by hand), each template fits a spawnable monster
  and some dungeon rolls templates, each item has a `loot` entry on a reachable floor or is a
  contract's recover item, each base enchantment is used by a gear def and each special fits gear
  that loots within its depth range. It counts only a dungeon's own floors (`1..depth.max`), not
  return-trip shifts or OOD boosts. It lives in `tools/` because `src/content` can't import
  `src/sim`. Every problem names the def and why. A stratum built before the item that names it is
  listed in `STAGED_FORKS` and checked as if its fork were there; the entry becomes a problem once
  the dungeon names that stratum anywhere, or gives the stratum it was to stand beside another alternate.
- **Content no run can meet yet (ETH-414, `content/unreached.ts`):** `unreachedContent()` gives the
  ids of the monsters found only in a stratum no dungeon names, and of the families, abilities and
  statuses only they have. The Codex leaves an unmet one out (`CodexPanel`'s `eligibleRows`, the
  family's member count and an ability's "Used by"). Naming the stratum brings them in.
- **Codex kill tiers (ETH-144):** a monster's Codex reveals its basics, full stats and lore at
  kill counts `MONSTER_KILL_TIERS` (1 / 10 / 50 by default). `MonsterDef.codexTiers` (`{ basics,
  stats, lore }`, strictly increasing, checked at load) overrides them, and `killTiersFor(def)`
  is the one reader (the monster renderer's fields, `killTiers` and `loreKills`, so the Codex
  page, its tier note and the `Explain` tooltip all follow it). Content guidance: set it on
  anything that can't realistically reach 50 kills. A unique or boss (killed at most once a
  run) uses about `1 / 2 / 3`; a very rare spawn or an out-of-depth monster keeps its basics and
  stats tiers and lowers its lore tier (say `1 / 5 / 15`). Anything that spawns freely keeps the
  default. A monster with `codexTiers` shows "Rare: reveals faster" (`rareTierNote`) on its Codex
  page (ETH-150). `npm run validate:content` warns (without failing) about a non-`handPlaced`
  monster whose best effective spawn weight is at most 3 (`RARE_WEIGHT_MAX`) but whose lore tier is
  above 10 (`RARE_LORE_MAX`); see `rareLoreWarnings` in `tools/content-reachability.ts`.
- **Lookups:** `findDef(id)` finds a def of any kind (the UI's `contentName` uses it, falling back
  to the id for things without defs yet); `findGlyph(glyphId)` gives the map look for a terrain or
  feature id, or a feature id plus a state (`feature.door.open`) from the feature's `states`,
  falling back to its plain `glyph`.
- **First defs:** terrain `wall` and `floor`; features `door` (states `closed` and `open`),
  `stairs_up` and `stairs_down`; class `class.vanguard`; race `race.human`; floor type
  `floor.halls`. A class sets starting `attributes`; a race adjusts them and sets `speed`.
  The `stats.attributes` and `stats.class_race` stat providers turn them into labeled stat
  parts (ETH-033, ETH-057); `createRun` checks them (`adventurerActor`) and throws, naming the adventurer, on
  an unknown class or race. `actor.adventurer` is not a def: an adventurer's look comes from its slot.

---

## 6. Meta (`src/meta/`)

### 6.1 Profile

Everything that persists between runs:

```ts
interface Profile {
  currencies: { renown: number; trophies: number; favor: Record<DeityId, number> }
  upgrades: { owned: string[] }               // upgrade node ids
  roster: Adventurer[]
  graveyard: Gravestone[]
  codex: { discovered: string[] }
  presets: Record<string, RuleSet>
  settings: Settings
  history: RunSummary[]                       // recent runs, for stats and time-away estimates
}
```

The profile is changed only by pure functions: `purchase(profile, nodeId)`,
`respec(profile, groupId)`, `applyRunResult(profile, result)`. They return a new profile, which
makes them easy to test and safe to autosave after.

As built (ETH-059), `src/meta/profile.ts` composes the profile from slices (Contracts, "Profile
slices"). The slices include `currencies` (banked Renown, Trophies and Favor per deity id,
`{ renown, trophies, favor: Record<deity id, number> }`), `history` (lifetime totals and the
last `HISTORY_LIMIT` (50, tunable; a save holding more is trimmed on load) runs as compact
`RunRecord`s, newest first: outcome, turns, deepest floor, banked and lost currencies, the
cause, the party `{ name, classId, raceId, fell: { depth, turn } | null }` and the content ids
met; `runRecord(run, result)` builds one from `extras['run.end']`, `['run.party']`,
`['track.deaths']` and `['track.codex']`. Slice version 2 (ETH-048); v1 lists were oldest
first without the details), `upgrades` (owned upgrade node ids, §6.2), `codex` (ETH-065: `{ entries: CodexDiscoveries }`, merged from `extras["track.codex"]`, Contracts "Codex discoveries"), `settings`, `milestones` (ETH-074: `{ unlocked: { id, run }[] }`, filled by `unlockMilestones` at the end of `applyRunResult`, §6.2), `prepare`, `adventurers`, `mastery`, `supplies` (ETH-173: `{ stock: Record<string, number> }`, town-stored reagents bought in the Guild Hall and packed on Prepare; unknown ids are kept and ignored, counts over `maxStock` clamped on read), and `loadouts` (ETH-164, ETH-088: saved `party` loadouts referencing `ref` builds or holding `inline` slot copies, and per-adventurer `builds` carrying `{ role, range, focus, habits, talents, classId? }` applied/captured via `applyAdventurerBuild` and Prepare/Tactics UI). `checkProfile(profile)` returns one line per
problem. Currency names and tooltip text are `CURRENCY_INFO` in `src/meta/currencies.ts`.

### 6.2 Upgrade engine

```ts
interface UpgradeNode extends Def {
  tree: string                     // 'guild_hall', 'smithy', 'deity.<id>', …
  tier: number; column: number     // layout hints for the node graph
  cost: Partial<Record<CurrencyId, number>>
  requires: string[]               // node ids
  exclusiveGroup?: string          // pick one of the nodes sharing this group
  reveal?: Milestone               // ETH-036: sealed until a run meets it; recorded in `milestones` under the node id
  grants: Grant[]
}

type Grant =
  | { kind: 'bundle'; scope: 'party' | 'run'; bundle: Bundle }
  | { kind: 'unlock'; id: string }                // class, race, condition, Omen, floor type…
  | { kind: 'capacity'; what: CapacityId; amount: number }   // habit slots, party size…
```

One engine and one tree view serve every building. `isUnlocked(profile, id)` and
`capacity(profile, what)` are derived from owned nodes, so nothing else tracks unlock state.

As built (ETH-063):

- **Content** (`src/content/upgrades.ts`): two kinds. `building` (`building.guild_hall`, plain
  `Def`) and `upgrade` (`UpgradeNodeDef`: `building`, `tier` from 1, `column` from 0, `cost` keyed
  by currency id `renown` / `trophies` / `favor:deity.<id>`, `requires`, optional
  `exclusiveGroup`, `grants`). Grants are `{ kind: 'bundle', scope: 'party' | 'run', bundle }`,
  `{ kind: 'unlock', id }` and `{ kind: 'capacity', key, amount }`. `bundle` is the shared
  `Bundle` (§2.2, `bundleSchema` plus a check that it has a modifier or trigger; its refs come
  from `bundleRefs`). Capacity keys and their tooltip names are `CAPACITY_INFO` (`partySize`,
  `contractSlots`, `habitSlots`, and the run capacities `contractRewardBonus`, `xpBonus`,
  `fieldRations`, `tradeBonus`, `lootMagic`); a new capacity is one entry there, with a `describe`
  if "name +N" would not say what it does.
- **Doctrine choices** (e.g. "Prioritize clearing floors" vs "Prioritize the stairs") are
  `unlock` grants of `doctrine.*` ids in a pick-one group, with no separate grant kind. The
  placeholder `doctrine` kind exists so those ids validate. The doctrine item adds the defs
  and reads `isUnlocked(profile, 'doctrine.x')` to offer each one.
- **Validation:** refs (building, prerequisites, Favor deities, stats against `STAT_REFS`, unlock
  ids against the registry named by their prefix; `checkGame` also passes `CONDITION_TARGET` and
  `RULE_ACTIONS` for Library unlocks), plus `ContentKind.check`, a new optional hook for rules
  spanning several defs: a prerequisite must be in the same building on an earlier tier (which
  rules out cycles), a pick-one group has 2+ nodes on one tier of one building, and no two
  nodes share a cell.
- **Milestones (ETH-074).** A building may name an `unlock` milestone (`BuildingDef.unlock`);
  without one it is open from the start. The vocabulary is data in `src/content/milestones.ts`:
  `{ kind: 'reachDepth', depth }`, `{ kind: 'finishRuns', count }`, `{ kind: 'winRuns', count }`
  and, since ETH-121, `{ kind: 'metInRun', requirement }` (Contracts, "Shared conditions"),
  checked by `milestoneMet(m, progress)` against `MilestoneProgress` (`metInRun` keys, `deepestDepth`, `runs`,
  `victories`: lifetime totals from the `history` slice) and worded by `describeMilestone`
  ("Reach floor 3"), `describeMilestoneMet` and `describeProgress`. A new kind is one union
  member, one schema option and one case in each of those. `applyRunResult` ends with
  `unlockMilestones(profile)` (`src/meta/milestones.ts`), which records each newly met target in
  the `milestones` slice as `{ id, run }`; recorded unlocks stay even if content changes.
  `isMilestoneOpen`, `lockingMilestone`, `unlockOf` and `latestUnlocks` (what the last run
  opened, for the run summary) read it, and `canPurchase` refuses nodes of a locked building
  (`locked`, "The Smithy opens when you reach floor 3."). `milestoneTargets()` lists the defs with
  milestones (buildings only so far); another kind joins by adding itself there. The Smithy
  exists as a locked placeholder (no nodes; reach floor 3, a default).
- **A new building** is a file in `src/content/town/` (its `defineBuilding` and
  `defineUpgrade`s) and one line in `town/index.ts`, plus, only if the generic tree isn't
  enough, a component and one line in `BUILDING_PANELS` (`src/ui/town/panels.ts`).
- **State:** the `upgrades` profile slice (version 2), `{ owned: string[], ranks: Record<string, number> }`:
  `owned` is every node bought, in purchase order, each once; `ranks` is sparse and holds only
  nodes bought past rank 1 (absent means rank 1; values are whole numbers from 2; every key is in
  `owned`). The v1 to v2 migration adds `ranks: {}`. Ids no longer in content are kept and
  ignored, and a stored rank above a node's current top rank is read as the top rank.
- **Ranks (ETH-172):** a node may have `ranks: { max, costGrowth }` (`max` 2 to 10, `costGrowth`
  1 or more). Rank `r` costs `cost × costGrowth^(r−1)` per currency (`rankPrice`, rounded by
  `roundCost`: whole numbers under 100, else two significant figures, never below the rank
  before); rank 1 is `cost` as written. Each rank adds the node's `grants` once more, so a ranked
  node may only have `capacity` and `bundle` grants (`UPGRADE_KIND.check`). `rankOf`, `rankCost`
  and `nextRankCost` read them; `purchase` buys the next rank; `canPurchase` returns `owned` only
  at the top rank, and a partly bought node is `available` or `expensive` for its next rank.
  `profileGrants` repeats a node's grants `rankOf` times, so `capacity` and `isUnlocked` need no
  change. `buildRunConfig` lists a ranked node's id in `partyBundles` once per rank and gives its
  run-scope bundle one run modifier per rank (keys `id`, `id#2`, …), since the sim reads a bundle
  from the node by id and knows nothing of ranks.
- **Building tiers (ETH-172):** `BuildingDef.tierGates: { fromTier, unlock: Milestone, name? }[]`
  keeps every node row from `fromTier` down locked until `unlock` is met (`fromTier` 2 or more,
  strictly increasing; the rule that no `requires` points up a band follows from the existing
  rule that prerequisites sit on earlier rows). Each gate is a milestone target with the id
  `<building id>_t<fromTier>` (`tierGateId`, e.g. `building.smithy_t4`), listed by
  `milestoneTargets()` after its building, so `unlockMilestones`, `milestoneRequirements` and the
  run summary's unlock lines handle it with no special case, and the unlock is recorded in the
  `milestones` slice and never closes again. `tierGate(profile, building, tier)` returns the
  closed gate over a row (or `null`), `closedGates` lists them, and `canPurchase` refuses such a
  node as `locked` with `describeGate` ("Tier 4 and up open when you reach floor 6."). A node's
  `tier` stays its row; the UI numbers bands I, II, III from the gates (`tierBand`). The Smithy (ETH-159), the Guild Hall (ETH-132), and the Library (ETH-163, Tiers I–II gated by *The Sealed Index* on floor 6) all ship ranked nodes and tier gates.
- **Start perks (ETH-159, ETH-187, ETH-188):** a fourth grant kind, `{ kind: 'start', start }` (`src/content/startPerks.ts`), changes how a run begins: `know` (every potion or jewelry kind is known from the first turn), `enchant` (the `weapon` or first `defense` piece of each class kit is worn at +1 through `giveKit`, using that gear type's own base enchantment, so a staff gains Max MP through `enchant.channeled`), `tier` (swaps a weapon or defense piece for the class's `kitUpgrade`), `trinket` (equips `ClassDef.trinket`), `stamps` (works each adventurer's Forge Stamp into their kit), `salvage` (enables Field Salvage Kit breakdown of plain identified gear), `crate` (first adventurer carries a sealed unidentified item from `CRATE_TABLE`), and `stock` (extra kit items for the first party member, or for each adventurer with `each`, as the Medic's Satchel does). Ranked nodes cannot carry `unlock` or `start` perks; opt-in nodes accept `bundle` and `start`. `upgradeStartConfig` (`src/meta/prepare/startPerks.ts`) reads the active grants into `RunConfig`; `createRun` applies them (`knowKinds`, `giveKit`, `giveStock`, `giveCrate`), `kitIssued` lists the issued items and `startKnown` is logged once. `PROP_KIT` may mark gear, potions, scrolls or food. The `tradeBonus` capacity (percent, 15 per Smelting Pit rank) becomes `RunConfig.tradeBonus`, which `itemSale` and the gold conversion add before their one rounding down; it is never Omen-multiplied.
- **Tier quests (ETH-170):** `ContractDef.opens` is a building id (a building quest, ETH-093) or
  `{ building, fromTier }` (a tier quest); `opensBuilding`, `opensTier` and `opensTarget` read
  it. The gate's `unlock` is the `objectiveDone` milestone with `exited: true` on the contract,
  and `checkBuildingQuests` (in `validateContent`) checks the pairing both ways, that each
  building's quests ask for deeper floors in order (building quest, then each tier quest in gate
  order) and that none is deeper than the shallowest dungeon. `questOffer` offers a tier quest
  while its building is open and its gate is the topmost closed one, once `upgradeShare(profile,
  building)` (that building's nodes in its open tiers) reaches its share (`TIER_QUEST_SHARE`, or the quest's `offerAt`: 0.45 for *The Long Muster* and *The Sealed Index*); before that it
  is `locked` with progress text, and `hidden` while the building is locked or an earlier gate is
  closed. A tier quest counts as a building quest for the one-per-run limit.
- **The Cartographer and access charts (ETH-301):** `src/content/town/cartographer.ts` holds definitions
  only. `registerCartographer()` registers the building (`foundations`), its quest (*The Surveyor’s Case*:
  floor 12 of the Underfold, 400 Renown, `offerAt: 0`), the case item and one chart node per bonus-section
  type that is registered, and nothing with none. `content/index.ts` calls it after every type has loaded;
  it can be called again. With them it registers *Prospector’s Eye* (ETH-190, `upgrade.prospectors_eye`):
  Tier I column 5 (the charts hold 0 to 4), 3 ranks at 4, 8 and 16 Fragments, no `lostChart`, granting
  the `lootMagic` capacity; unlike a chart it counts in `upgradeShare`, and it never brings the building in
  by itself. It also registers the two fork scouting nodes (ETH-417), *Waymark Rubbings* (column 8, 8 Fragments)
  and under it *Field Gazetteer* (row 2, 16 Fragments): a prerequisite sits on an earlier row, and with no tier
  gates both rows are the Tier I band. They count in `upgradeShare` too. So the Town, Codex, quest list and milestones need no filter. An access chart is
  an ordinary node with `lostChart` (a `chart.*` id) and the grant `{ kind: 'unlock', id: 'section.*' }`
  (checked against `BONUS_SECTIONS`). `canPurchase` returns `locked` without the Lost Chart, and
  `upgradeShare` skips nodes that have one. `lostChartCarrier(profile, chart)` (`meta/lostChartHint.ts`)
  is the only wording of who carries a chart: it names a stratum only once the Codex has seen it. The Codex
  lists the Cartographer and its nodes (the *Cartography* group); every other building and node stays out of it. Both the Codex and
  the Town tab leave them out until `isBuildingShown(profile, building)`: the building is open, or the
  dungeon of its quest is available, so nothing names a locked dungeon (ETH-338). A new section type with a
  chart adds one entry to `CARTOGRAPHER_CHARTS`.
- **Engine** (`src/meta/upgrades.ts`, pure): `canPurchase(profile, id)` (`{ ok }` or a
  `status` of `owned` / `excluded` / `locked` / `expensive` / `unknown` with a `reason` for the
  tooltip), `nodeStatus`, `purchase` (throws a `RangeError` with the reason),
  `respecPlan(profile, group)` and `respec`: the chosen node and every owned node that needs it
  are given up and refunded in full, less the fee. `resetPlan` / `resetTree(profile, buildingId)`
  give up a building's whole tree the same way. **Tree kinds (ETH-086):** every building def has
  a required `kind`, `foundations` (Guild Hall, Smithy, Cartographer, Temple, Ossuary, Tavern) or
  `tactics` (Library, doctrine, class talent trees), validated at content load; `TREE_KIND_INFO`
  holds the Town tooltip text. The kind lives in content, so the `upgrades` slice is unchanged
  and old saves need no migration. Both kinds can be reset or changed between runs, never during
  one: the meta layer can't know whether a run is going, so `respec`, `resetTree` and
  `respecBlock` take `{ runActive }` (the UI passes `useRunActive()` from `runStore`, true on
  the run screen until the run ends) and throw `RUN_ACTIVE_REASON`. The fee is
  `FOUNDATIONS_RESPEC_FEE_RATE` (0) of what a Foundations respec gives up (the chosen node for
  `respec`, the whole refund for `resetTree`), rounded up; Tactics never pay. Tests override the
  rate with `{ foundationsFeeRate }`. Respec and reset live in `src/meta/respec.ts`; they refund
  every rank bought (the sum of `rankCost` for ranks 1 to n), and the fee is charged on that
  total (for a group respec, on all ranks of the chosen node). `profileGrants(profile)` returns
  `{ source, grant }[]` for `buildRunConfig` (ETH-064); `capacity(profile, key, base)` and
  `isUnlocked(profile, id)` derive from it. `describeGrant(grant, times)` (`src/meta/grantText.ts`)
  words a grant for tooltips and the Codex, with `times` ranks stacked.
- **Town UI for ranks and tiers:** a ranked node shows `2/5` (the Roman numeral only in the
  tooltip name, "Hardy Recruits III"); its tooltip lists the effect now, the next rank's effect
  and price, and every rank's price, plus the `UPGRADE_HELP.ranks` text. A closed gate draws a
  labeled divider above its first row ("Tier II — locked: …", lock glyph and words, never
  color alone) whose tooltip has the full requirement and `UPGRADE_HELP.tiers`.

### 6.3 From profile to run

`buildRunConfig(profile, choices)` turns the Prepare screen's choices into the `RunConfig` the
sim takes: party members with their bundles, rule sets, patron blessing, Omen bundles and the
reward multiplier, the dungeon variant, and any gravestones to place.

As built (ETH-064, `src/meta/prepare/`):

- **`buildRunConfig(profile, choices, seed)`** is the one path from profile to run: Descend,
  Start next run, auto-restart and the sim-error banner's Start a new run all go through it (via
  the starter `App` registers). Each choice section applies in order, then every owned upgrade
  with a `party` bundle grant is added to `partyBundles` by **node id**
  (`upgradePartyBundles`); the sim's `bundleOf` reads an upgrade node's party bundle grants
  (`upgradeBundle` in content), so stat tooltips credit the upgrade ("Hardy Recruits").
  Every owned node with a `run`-scope bundle grant becomes a run modifier
  (`upgradeRunModifiers`, ETH-115: key, source id and bundle are the node id, label its name,
  scope `party`) in `RunConfig.runModifiers`. The result passes `checkRunConfig` (party
  1–`MAX_PARTY_SIZE`, known classes, races and bundles, well-formed run modifiers, a valid depth) or it throws a
  `RangeError`; `App` shows that on the Prepare screen (`runStore.startFailed`).
- **Choice sections** are composed like profile slices: `RUN_CHOICES` (`prepare/index.ts`) maps
  a key to `defineRunChoice({ schema, init, apply(ctx, choice) })`. `RunChoices` is derived from
  it. `apply` adds to `ctx.config` and may draw from `ctx.rng` (`Rng.seeded(seed, 'prepare')`;
  sections draw in record order). A choice the profile no longer allows falls back to what it
  allows. **A later Prepare decision (contracts, bounties, Omens, patron) is a section file and
  one line in `RUN_CHOICES`, plus a panel (§8.6).**
- **Sections so far:** `party` (`{ slots: { classId | null, raceId | null }[] }`): the party
  always fills `partySize(profile)` = `capacity(profile, 'partySize', BASE_PARTY_SIZE = 1)`
  (max 4); open picks are random recruits from the available classes and races with a name from
  `RECRUIT_NAMES` (content), no repeats. `dungeon` (`{ dungeonId }`) sets `depth`. `route`
  (`{ preference }`, ETH-298, default `stance`) sets `routePreference` when it isn't the default.
- **Opt-in upgrades (ETH-187):** an upgrade node with `optIn: true` (only `bundle` and `start`
  grants) grants nothing until the player ticks it on the Prepare screen. The `optIns` section
  (`{ enabled: upgradeId[] }`, default `[]`) holds the ticks; `withOptIns(profile, choice)` returns
  the profile minus owned opt-in nodes that are off, and `buildRunConfig` derives party bundles, run
  modifiers and start perks from that filtered profile, so a new opt-in node is only `optIn: true`
  plus its grant. The Prepare panel `opt-ins` lists them (hidden while none is owned). The headless
  harness counts owned opt-in nodes as on unless `--opt-ins off`; `--upgrades` takes `id*N` for a
  rank and a trailing `!` to attach a node behind a closed building tier.
- **Omens (ETH-185):** an `OmenDef` (`src/content/omens.ts`) has 1 to `MAX_OMEN_RANKS` (5) ranks. Each rank is
  the *whole* effect at that rank, not a step up from the one below: a `bundle` and/or `flags`, an optional
  `scope` (default `monsters`), a `text` for tooltips and the Codex, and `reward`, the total reward bonus
  at that rank (strictly rising). Omens start locked: unlike classes, an Omen no node unlocks is never
  available (`availableOmens` needs an owned `unlock` grant), and a node only unlocks, it never turns
  anything on or pays a bonus. The `omens` section (`{ ranks: { omenId: rank } }`, default `{}`, rank 0 or
  absent is off) holds the player's picks (the one exception to the unlock node is `OmenDef.unlock`, below); `activeOmens` keeps only unlocked Omens at a rank they have, and
  `apply` writes `RunConfig.omens: { id, rank }[]` (the list the run record keeps, so a seed replays
  identically). In the sim, `initStats` turns the list into run modifiers after `config.runModifiers`
  (`omenModifiers`, `src/sim/stats/omens.ts`): key = the Omen id, source label "Gloom (Omen, rank 2)", the
  rank's `reward` as `rewardBonus`, and the rank's bundle reached through the id `omen.gloom#2`
  (`runBundleOf`). `createRun` throws on an unknown Omen, a rank out of range or an Omen twice
  (`omenProblems`, also in `checkRunConfig`, which then validates the Omens' run modifiers with
  `runModifierListProblems` like any other). A respec or tree reset that gives up an Omen's unlock node
  also drops that Omen from the saved `omens` picks (`applyGiveUp`, `src/meta/respec.ts`); the highest
  rank a pick may hold is `MAX_OMEN_RANKS`. A flag-only rank's tooltip line is its `text`, not the
  flag id. The one multiplier is `rewardMultiplier` (1 + Σ bonuses), so
  conversions at the exit (gold, sold items, salvage: `unmultiplied` trackers) stay outside it. When a run
  has Omens, `RunResult.extras['run.omens']` = `{ omens, multiplier }` (absent otherwise) and the run
  history record keeps it as `omens`; the run summary shows an "Omen multiplier" line under the currency
  table. The Prepare panel `omens` (column risk, hidden while none is unlocked) has a rank radio per Omen
  and the total multiplier with an itemizing tooltip (`omenBreakdown`, `omenMultiplier`). The log line is
  the run modifier's `atStart` announcement ("This run is under Gloom (Omen, rank 2), …"), and the Codex
  marks the Omen `seen` from the same event.
- **The first four Omens (ETH-186):** `src/content/townOmens.ts` defines Stalker's Ledger, Deep Surge, Cursed
  Hoards and Armed Warbands, three ranks each; each rank sets one flag, `omen.<name>.<rank>`, and the numbers
  per rank live in `src/sim/stats/omenEffects.ts` (`omenRankOn` reads the highest rank flag; keep the Omen
  text in step with the tables). Three hooks read them, and with no such Omen on none draws from an RNG, so
  seeds replay as before: `planFloor` passes `floorRisk(state)` into generation (`FloorDraft.risk`, a
  `FloorRisk`: `templateChanceFor` and `rollOodDanger` shift the ramp and the out-of-depth chance, and
  `rollItemProperties` shifts the curse, enchantment and special thresholds (the last two also by Prospector’s Eye, ETH-190), and `gen.loot` leaves `lootCut` items off the floor); the combat domain's `RISK_PLAN_HOOK`
  runs `monsterRiskOverlay` over the plan's spawns from its own stream `risk/<floor>` (finds carried by variants
  and wanderers, the Armed template with extra damage and a plain weapon or armor piece, never jewelry, `OMEN_ONLY_TAG` keeps that
  template out of `rollTemplates`); and `surgeFloor` reads `surgeEffect` for a larger wave, more variants,
  more patrolling monsters (twice the rank's patrol count) split into at least that many extra patrol groups, and carried
  finds. The enchantment cap bonus (zero since ETH-191) could push floor gear to +4 and +5: the base enchantments
  (`enchant.honed`, `reinforced`, `attuned`, `channeled`) allow up to +5, while ordinary loot still caps at +3. The unlock nodes are ordinary `unlock` grants (Guild Hall row 1 and row 4,
  Smithy row 3 and row 4, column 2); `reachabilityProblems` reports an Omen no node unlocks. `npm run sim --
  --omens id:rank,...` fields them without owning the nodes. ETH-163 adds the fifth town-tree Omen, *Teeming Dark* (`omen.teeming_dark`, unlocked in Library row 4, column 2), wired through `FloorRisk.budgetMul` (+25%/+50%/+75% room encounter threat budget) and `FloorRisk.extraPatrols` (+1/+2/+3 corridor patrols per floor).
- **Gloom, Thriving Dark, Dry Wells and Short Leash (ETH-067):** *Gloom* is a plain `sight` bundle of scope `party`
  (-1/-2/-3 of 8). The other three set rank flags read through `omenEffects.ts`, and with them off nothing draws
  an RNG or writes state. *Thriving Dark* (`src/sim/combat/thrivingDark.ts`): at the start of a monster's turn it
  heals 4% of max HP (at least 1) once per 6/4/3 game turns, never while burning. *Dry Wells*: `fountainCap`
  takes the lower of `RunConfig.maxFountains` and 1/0. *Short Leash* (`src/sim/floors/shortLeash.ts`,
  `floorClock.ts`): each visit to a floor lasts 500/400/300 turns, scaled by floor area as the turn cap is, then
  a hunting pack arrives and another every 100/80/60 turns. The clock (`floors.leash`, `STATE_VERSION` 68) restarts
  when a living member arrives on a floor that had none. A pack comes from the floor's Danger and ecology on its
  own stream `leash/<floor>/<visit>/<pack>`, out of sight and away from stairs and the party, tracks the party
  (`updateMonsterTurnState`), and pays no XP, Trophies or loot and leaves no corpse (its brood too). No pack arrives past `MAX_FLOOR_HUNTERS` living hunters on a floor, though a
  hunter's brood can take the number above it.
  Hunters that survive on a floor are still there on the climb home. A bonus section opened mid-visit lengthens the
  limit, and the warning and packs are timed again from it. A hunter counts as a kill, but not as progress for the
  floor net (`progressKills`). The
  AI reads the limit as its floor cap (`floorOverstay`, `floorNetBudget`), which no stance stretches, and it never
  retreats the run. Gloom and Dry Wells are unlocked by town nodes (Library row 3, Guild Hall row 1); Thriving
  Dark and Short Leash have `OmenDef.unlock`, a `winWithOmens` milestone read from the winning run's recorded
  Omens, so no respec closes them. Prepare lists them locked with how to earn them.
- **Ravenous (ETH-053):** `omen.ravenous`, unlocked in Guild Hall row 2, column 4. `RAVENOUS_RANKS` in `omenEffects.ts`
  holds the share of a meal left (0.5, 0.25) and, at rank 2, the most strength its status may have (1). `items/foodState.ts`
  applies it (see **Food** above); it draws no RNG and writes no state.
- **Unquiet Halls (ETH-129):** `src/sim/floors/unquiet.ts`, numbers in `UNQUIET_RANKS`, unlocked in Library
  row 5, column 3. While a living member is on a floor, 1/2/3 groups can arrive per visit, one every 200/150/100
  turns since the visit began. Short Leash and Unquiet Halls place their groups with `sendGroup`
  (`floors/arrivals.ts`); Unquiet draws from `unquiet/<floor>/<visit>/<group>`. Its monsters are ordinary:
  they wander, don't know where the party is, pay XP and Trophies, and count as progress for the floor net,
  which the cap keeps finite. Stalker's Ledger and Armed Warbands reach them and the Omen's refills through
  `monsterRiskOverlay` (`'floor'`, streams `risk/...`; no out-of-depth roll). While the Omen is on,
  `settleRun` records the turn in `lastVacated` when the last living party member on a floor dies, even
  if a status kills them before they act. A visit ends only after the floor has stood empty for the refill cooldown
  (`restartUnquiet`), so hopping the stairs neither resets the count nor refills. `floors.unquiet` is
  optional in saves, and with the Omen off nothing draws an RNG or writes state.
- **Availability:** `isAvailable(profile, id)`: content that some upgrade node unlocks is locked
  until that node is owned; everything else is open from the start (`availableClasses`,
  `availableRaces`, `availableDungeons`).
- **Open sections (ETH-301):** `RunConfig.openSections` is every `section.*` unlock of the owned nodes,
  left out when there is none. Rematch builds its config the same way, so a chart bought since applies.
- **Remembered:** the `prepare` profile slice holds `{ choices: RunChoices }`. Each section's
  saved value is checked by its own schema and replaced by its default if missing or invalid,
  so a new section needs no migration. `profileStore.updateRunChoices(changes)` edits it.

### 6.4 Rewards and conducts

```ts
interface RunTracker<S> { init(): S; reduce(state: S, event: SimEvent): S }
```

Currency earnings and each conduct are small trackers over the event stream. At run end their
states become the `RunResult`, and `applyRunResult` applies the Omen multiplier and updates the
profile. A new conduct is one tracker plus a content entry.

### 6.5 Saves (`src/platform/`)

```ts
interface SaveStore { load(): Promise<string | null>; save(data: string): Promise<void> }
```

Implementations: Tauri file in the app data folder, IndexedDB for the dev browser tab, and an
in-memory store for tests. The save is a versioned envelope
`{ version, profile, activeRun? }`; loading runs every migration from the save's version to the
current one. Export and import use the same string. Autosave runs on a timer, at run end and
on window close.

As built (ETH-059, ETH-095):

- `src/platform/tauri.ts`: the sole boundary importing `@tauri-apps/api`. Exposes
  `isTauriRuntime()` (`window.__TAURI_INTERNALS__`), `invokeTauri()`, and
  `subscribeTauriClose(onClose)` (which uses `getCurrentWindow().onCloseRequested`, calls
  `event.preventDefault()` synchronously before awaiting `onClose()`, guards re-entry, and
  calls `win.destroy()` in `finally`).
- `src/platform/saveStore.ts`: `SaveStore { label, load, save, clear, keepOriginal, loadOriginal }` with
  `MemorySaveStore`, `IndexedDbSaveStore` (database `ethuathia`, store `saves`, key `profile`)
  and `TauriSaveStore`, which calls the backend `load_save`, `write_save` and `clear_save`
  commands to persist `save.json` in `app_data_dir` (§8.4).
  `createSaveStore()` picks `TauriSaveStore` when `isTauriRuntime()` is true, else
  `IndexedDbSaveStore` when `indexedDB` exists, else `MemorySaveStore`.
  The kept original (ETH-309) is a copy of a save that couldn't be loaded: IndexedDB key
  `original`, written with strict durability and read back. `TauriSaveStore` puts it in the
  webview's IndexedDB, which persists between launches, so the Rust shell stays as it is. One copy
  is kept; a later failure replaces it. `clear()` leaves it.
- `src/platform/autosave.ts`: `startAutosave(save, { intervalMs, target, onCloseRequested })`
  accepts async `save()` callbacks, saves every 30 s and on `beforeunload`, `pagehide` and the
  page becoming hidden, and registers `onCloseRequested` (defaulting to `subscribeTauriClose`
  when `isTauriRuntime()`, tracking disposal so `stop()` unsubscribes cleanly). `profileStore`
  returns `useProfileStore.getState().save()` directly so desktop closes await the file write.
- `src/meta/save.ts`: `encodeSave(profile, savedAt)` and `decodeSave(text)`. The envelope is
  `{ format: 'ethuathia.save', version: SAVE_VERSION, savedAt, slices: { <key>: { version, data } } }`.
  Loading runs `ENVELOPE_MIGRATIONS` up to `SAVE_VERSION`, then each slice's own migrations,
  then its schema; it never throws and returns `{ ok: false, error }` for a save it can't read
  (not a save, from a newer game, damaged, invalid). A missing slice starts at its default and
  an unknown one is dropped, both with a note. The mid-run `activeRun` is not saved yet.
  When only some slices are damaged (a bad entry, a failed or missing migration, a schema
  failure), the failed result also carries `recovery`: the profile with those slices at their
  defaults and their keys in `damaged`, and the keys the save doesn't hold at all in `missing`
  (ETH-309). There is none for text that isn't a save, a
  failed envelope step, anything from a newer version, or when no stored slice can be read. Every
  failed result has a `reason` (`damaged`, `newer` or `notSave`), which the window turns into the
  player's words. A roster started fresh, damaged or missing, issues ids past those the run history
  and the party slots name.
  Envelope v2 (ETH-132, `slices/legacyUpgrades.ts`) refunds owned upgrade nodes that left the tree at
  their old price: it needs two slices (`upgrades` and `currencies`), so it is an envelope step.
- `profileStore` (§8) loads on start; while loading, or after a failed load, it writes nothing,
  so an unreadable save is never overwritten until the player chooses: load what can be read
  (`recoverSave`), import a save or start over. Each first copies the stored text aside
  (`keepOriginal`). If no copy can be kept, because the copy fails or the save can't be read at all,
  the choice changes nothing and is refused with `noCopy`. It goes ahead only when called again with
  `loseOldSave`, after the player has confirmed that the old file is lost; the copy is tried again
  first and kept if it works. The store is read again when the player makes a choice (and
  only then), in case the file was changed by hand. A save that now differs from the text that failed
  to load, or one that couldn't be read at launch and now loads, changes nothing and the player is
  told to reopen the game. If nothing is stored or the read fails, the startup text is copied. After a
  choice the game's writes are unconditional, so a file repaired after a choice whose write failed
  can be overwritten. The copy is only ever of a save that failed to load. A failed load opens the
  recovery window (docs/VISUAL-DESIGN.md §3), which stays until a choice has gone ahead: what is
  behind it is `inert` and the keymap is off. The Options window's Save section has save now, export as text or to a file, import from text or a
  file (an import validates and copies first, then ends the run as Start over does, rebuilds the
  camp on its Options tab as soon as the town is in place, says it is being written with import
  disabled until the write settles, then reports the outcome if the player is still there), an
  export of the kept original when there is one, and Start over behind a confirmation
  dialog (ETH-399). Writes reach the save store one at a
  time, in the order they were asked for. Start over drops the sim host and makes a new one
  (`runStore.abandonRun`, registered by `App`), so nothing from the abandoned run, its end included,
  can reach the new profile.

### 6.6 Time-away

On load, the elapsed time (capped, 8 hours by default) becomes a budget of party turns run on
the `InlineHost` (§7). If a wall-clock limit is hit first, the remainder is estimated from the
averages in `profile.history`, and the "While you were away" summary says which part was
simulated and which was estimated.

---

## 7. Running the sim: `SimHost`

```ts
interface SimHost {
  start(config: RunConfig, seed: number): void
  send(command: Command): void
  setSpeed(speed: 0 | 1 | 2 | 4 | 8 | 'max'): void
  onSnapshot(cb: (s: Snapshot) => void): void
  onEvents(cb: (e: SimEvent[]) => void): void
}
```

- **WorkerHost:** runs the sim in a Web Worker. It steps on a timer according to speed, sends
  at most about 30 snapshots per second however fast the sim is running, and batches events.
- **InlineHost:** runs the sim synchronously with no timers, for tests, the balance harness
  and time-away catch-up.

As built (ETH-010):

- **Where it lives:** the pure parts are in `src/sim/host/`: the `SimHost` interface, `Speed`
  (`0 | 1 | 2 | 4 | 8 | 'max'`, 0 is paused), `SimSession` (a run plus its queued commands,
  which both hosts step through, so they produce the same events), `InlineHost`, `PacedRunner`
  and the worker message protocol. Only the code that needs worker globals and timers is in
  `src/ui/host/`: `serveSim` (the worker side), `sim.worker.ts` (its entry) and `WorkerHost`.
  `meta` can therefore use `InlineHost` for time-away.
- **Interface:** as sketched, plus `dispose()` and (ETH-058) `setView(view)`, which sets the
  `ViewOptions` later snapshots use and, with a run going, sends one at once; it is kept across
  `start`. `App` sets it to `{ follow: selected }` whenever the selection changes. `onSnapshot` and `onEvents` return an
  unsubscribe function. An update is delivered as the events since the last one (one batch,
  never empty) followed by the snapshot after them. `start` delivers the first snapshot at
  once. `send` queues a command for the next step. `onError` (on the interface since ETH-021)
  gets a message when the host stops the run on an error: the worker pauses on a bad message or
  a thrown sim error, then reports it. `InlineHost` never calls it; its errors throw to the caller.
  `onRunEnded(report)` (ETH-062) is called once when the run ends, right after the update with
  its last events; `SimSession.step()` returns `ended` (the `RunReport`) on that step, the
  `PacedRunner` flushes at once and stops stepping, and the worker posts `runEnded`.
  `InlineHost.run` stops at the end too.
- **InlineHost:** `run(steps)` runs that many steps now and delivers one batch and one
  snapshot. `setSpeed` is only recorded.
- **Headless tools** step a `SimSession` directly: `step()` returns each step's events, and
  `stateHash()` fingerprints the run without exposing `RunState` (§10).
- **Pacing (`PacedRunner`):** timer-free and driven by an injected clock, so it is tested
  with a fake one. 1× is `TURNS_PER_SECOND` (5, a provisional default) party turns a second;
  2×, 4× and 8× multiply it. `max` steps for `MAX_SLICE_MS` (12 ms) per pump, then yields so
  messages get through. Updates go out at most once per `SNAPSHOT_INTERVAL_MS` (1000/30 ms)
  at any speed, and pausing flushes at once. A timed speed that falls more than a second
  behind (throttled timers) starts counting again rather than running a burst. A step that
  gets nowhere (nobody can act) stops the runner until the next message. That is also how a
  possessed adventurer's hold stops it (ETH-066). A `playerAction` for the possessed adventurer
  (`SimSession.possessed()`) is answered at once, at any speed and even paused: the runner steps
  until the run holds again, the adventurer falls or the run ends (at most `INPUT_STEP_LIMIT`, 20
  steps), then sends the update.
- **Protocol:** `HostRequest` is `start`, `command`, `setSpeed` or `setView`. `HostMessage` is
  `update` (`{ events, snapshot }`) or `error`. The worker checks each request with
  `readHostRequest`. Commands and configs are checked again where they are used.
- **Bundling:** `new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })`
  with `worker.format: 'es'` in `vite.config.ts`. The CSP already allows `worker-src 'self'`.
  Tests run `serveSim` and `WorkerHost` over a `MessageChannel`, which structured-clones like a
  real worker; Node has no Web Workers.

---

## 8. UI (`src/ui/`)

- **React** with function components. **Zustand** stores:
  - `simStore`: latest snapshot and a ring buffer of recent events.
  - `profileStore`: the profile, with actions that call the pure meta functions and then save.
  - `uiStore`: selection, open tab, modals, log filters.
- Components subscribe to narrow slices so a new snapshot re-renders only what changed.

As built (ETH-012), the stores are in `ui/stores/`:

- `simStore`: `snapshot` and `events`, a ring buffer of the last `EVENT_BUFFER_SIZE` (500)
  events, each with a sequence number for list keys (the log's category filters, map effects,
  auto-pause and party cards); `allLog` (ETH-400), the log's All lines, described under "Log
  text"; `discoveries` and, since
  ETH-120, `chronicle` are reduced from every event received, so they keep the whole run. `bindHost(host)` feeds a `SimHost`'s
  snapshots and events into it and returns an unsubscribe. `App` creates the host (a
  `WorkerHost`; tests pass an `InlineHost`) and binds it; since ETH-064 the app opens on the
  Prepare screen and starts no run until Descend. Since ETH-014 it also holds `speed` (0 is paused) and `resumeSpeed` (the last
  running speed); `setSpeed` records a speed and sends it to the host `bindHost` connected, and
  `togglePause` switches between 0 and `resumeSpeed`. After `start`, `App` sets the speed to
  1× (ETH-397), so no run inherits the last one's speed or pause. The speed is not saved between
  sessions. Since ETH-021 `bindHost`
  also feeds `onError` into `hostFailed`, which sets `error` and speed 0; while `error` is set
  `setSpeed` refuses anything but 0 (the run can't be resumed), and `reset` clears it.
- `profileStore` (ETH-059): `profile` (the meta `Profile`), `status` (`detached`, `loading`,
  `ready`, `failed`), `error`, `notes`, `lastSavedAt` and `dirty`. Actions `applyRunResult`,
  `save`, `exportSave`, `importSave` and `hardReset` (Start over) call the pure meta functions.
  `hardReset` and `retrySave` report whether the write worked; `storedSave` is the raw stored text.
  `bindSaveStore(store)` loads the save and starts autosave; `App` binds the store from its
  `createSaveStore` prop (default `createSaveStore()` from platform). The top bar shows the
  profile's banked currencies.
- `runStore` (ETH-062): `report` (the finished run until the next starts), `summaryOpen`,
  `restartAt` and `restartCancelled`; `startNext` calls the starter `App` registers with
  `setRunStarter`, which builds the config from the remembered choices with `buildRunConfig`
  and a new seed (a fixed `seed` prop counts up). ETH-064 added `screen` (`prepare` or `run`;
  `run` by default so the shell renders alone in tests, `App` opens `prepare`), `openPrepare`
  (forgets the finished run, so no auto-restart is pending) and `startError` / `startFailed`. `watchAutoRestart` starts the next run
  `AUTO_RESTART_MS` (5 s) after a run ends while the profile's `settings.autoRestart` is on and
  the countdown wasn't cancelled. Waiting for the player is the default. The run summary modal
  (`shell/RunSummary.tsx`) and the "run is over" banner over the map (`shell/RunOverBanner.tsx`) read it. Since ETH-048
  `pastRun` (a `RunRecord`, set by `showPastRun`) reopens the same modal for a past run from the
  Stats tab (`ui/stats/StatsPanel.tsx`); `reportFromRecord` (`shell/runSummaryText.ts`) turns
  the record back into a `RunReport`.
- **Run contributions (ETH-270):** `runMetrics` folds the full event stream before log rollover.
  HP events carry their source at the point the sim changes HP. The fold matches lethal HP
  changes to the victim's settled death for kill counts. Status ticks use the active instance's
  applier, including explicit self-application, and zone pulses use the zone owner.
  `App` captures the finished metrics with the immediate report after the host's final event
  batch. Live cards and the immediate summary render the same breakdown. Starting a run clears
  both the fold and its finished snapshot.
- `uiStore`: `selected`, `tab`, `drawerOpen`, `logHeight`, `logFilter` and `mapCamera`
  (ETH-013). Zustand's `persist` keeps `logHeight`, `tab` and `mapCamera` in `localStorage`
  (key `ethuathia.ui`), through a wrapper that
  never throws and a merge that drops invalid values.
- Selectors return primitives or use `useShallow`, e.g. a party card picks its member's fields
  as primitives, so cards re-render only when what they show changes.
- **Styling:** CSS Modules and design tokens as CSS custom properties (see `VISUAL-DESIGN.md`).

### 8.1 Kit (`ui/kit/`)

Small presentational components used by every screen: `Panel`, `Card`, `Button`, `Tabs`,
`Modal`, `Bar`, `Badge`, `Tooltip` (Floating UI), `SortableList` (dnd-kit), and three that
carry game-wide behavior:

- **`NumberText`:** formats with suffixes (1.2k, 3.4M) and, given a stat breakdown, shows the
  contributing modifiers in its tooltip.
- **`Explain`:** wraps any mention of a content id and shows its Codex entry on hover. Built in
  ETH-065; it lives in `ui/codex/` with the Codex, not in the kit (§8.5).
- **`NodeGraph`:** draws an upgrade tree as SVG from each node's `tier` and `column`.

`Panel`, `Card`, `Button`, `Tabs`, `Tooltip` and `Bar` exist (ETH-011) and are exported from
`ui/kit/index.ts`; the others arrive with the features that first need them. `Button` also accepts
`disabledReason` (with optional `tooltipPlacement`) to keep a button visible and natively
disabled inside a focusable `Tooltip` trigger with an `aria-describedby` reason for screen readers
(ETH-175). Kit stylesheets use tokens only, which `test/ui/tokens.test.ts` enforces. In dev mode,
`?kit` on the dev server URL opens `ui/dev/KitGallery`, which shows every component and state;
production builds drop it.

### 8.5 Codex and `Explain` (`ui/codex/`, ETH-065)

- **Renderers:** each content kind has a file `ui/codex/renderers/<kind>.tsx` whose default
  export is `defineCodexRenderer({ registry, label, order, hint?, alwaysKnown?, hidden?, glyph?,
  group?, fields? })`. `registry` types `fields` and `group` with the real def type. `fields`
  returns the stat table (`{ label, value, hint?, key? }`); `key` fields also show in `Explain`.
  `group` is the subheading (a monster's family). `registry.ts` collects the files with
  `import.meta.glob`, so a new or richer kind is one file and no edit to the tab; a kind with no
  file gets a plain section. Two renderers for one kind throw at load. Kinds with kill tiers
  (monsters) give the renderer `killTiers(def)` and `loreKills(def)`, both per def, so a def's own
  tiers (`killTiersFor`, ETH-144) apply.
- **Discovered** = the profile's `codex` entries plus `simStore.discoveries` (`useDiscovered`).
  Undiscovered entries show `???` and the renderer's `hint`; search only matches discovered
  entries, so names never leak.
- **`Explain id`** renders a content mention with a tooltip (`ExplainCard`: glyph, name, kind or
  group, description, key fields). An unknown id renders as plain text. The map's hover tooltip
  shows the `ExplainCard` of the top non-party thing on the tile (`tileSubject`).
- **Log mentions:** a log-text `text` may return parts instead of a string,
  `[`${nameOf(e.actor)} opens a `, mention('feature.door', 'door'), '.']`; each `mention` renders
  as an `Explain` link. `LogLine.text` stays the plain sentence.

### 8.6 Prepare screen (`ui/prepare/`, ETH-064)

`PrepareScreen` takes the party, map and log areas of the shell while `runStore.screen` is
`prepare` (the top bar stays, and Town is one of the Prepare screen's own camp tabs). It only lays out
panels: each is a `.ts` file in `ui/prepare/panels/` whose default export is
`definePreparePanel({ id, title, column, order, Component, shown? })`, picked up by
`import.meta.glob` (`registry.ts`), with its component in `ui/prepare/components/`. Columns are
`party`, `loadout` and `risk` (`PREPARE_COLUMNS`). A panel gets `{ profile, choices, update }`
and edits its section through `update(key, value)`. Shipped panels: Party, From the town (the
upgrade party bundles) and Dungeon. **A new panel is two files and no edit to the screen.**

### 8.2 Map renderer (`ui/map/`)

A plain class with no React dependency:

```ts
class MapRenderer {
  constructor(canvas: HTMLCanvasElement, theme: GlyphTheme)
  draw(snapshot: Snapshot, view: { camera: Camera; selected?: EntityId; hover?: Pos }): void
}

interface GlyphTheme { cell: { w: number; h: number }
                       drawCell(ctx, x, y, glyphId: string, state: 'visible' | 'remembered'): void }
```

Glyphs are pre-rendered to an offscreen atlas and copied with `drawImage`. Draw order: terrain,
features, items, actors, fog and memory dimming, overlays (selection ring, goal line, hover).
A tileset later is a second `GlyphTheme`.

As built (ETH-013), in `ui/map/`. Only `MapCanvas` and `MapControls` use React; everything
else is plain TypeScript, and all but `MapRenderer` and `AsciiTheme` run without a canvas:

- **Scene** (`scene.ts`): `buildScene(snapshot, { selected, hover, focus, flashes }, glyphs)` packs
  each tile into one integer: an interned glyph id (`GlyphTable`), the fog state (unknown,
  remembered, visible) and overlay bits (hover, selected, focus, possessed, hit flash). Layers
  resolve topmost-wins: terrain, then a feature, then an actor, with party members over anything
  else and dead ones not drawn. Living possessed party members get `Overlay.Possessed` without
  `Overlay.Selected`. `changedTiles` diffs two scenes; `describeTile` gives the hover tooltip's
  text.
- **Camera** (`camera.ts`): all in whole device pixels, so glyphs stay on the pixel grid.
  `fitView` picks the largest whole cell size that shows the floor and centers it.
  `followView` uses `FOLLOW_CELL_HEIGHT` (20 CSS px) cells and keeps its scroll until the
  target comes within `FOLLOW_MARGIN` (25%) of an edge, never scrolling past the floor's edges
  and centering a floor smaller than the view. `followTarget` is the followed adventurer's
  position, alive or fallen, or nothing while the snapshot is still of another floor (ETH-381).
- **`GlyphTheme`**: `aspect` (cell width over height), `setCellSize(w, h)` in device pixels,
  `invalidate()` and `drawCell(ctx, x, y, glyphId, state)`. The cell size is the renderer's
  choice (it changes with the camera mode and pixel ratio), so it is set on the theme rather
  than fixed by it. A cell's drawing covers the whole cell, background included.
- **`AsciiTheme`** draws `glyphStyle(id)` (`glyphs.ts`) into a `GlyphAtlas` (`atlas.ts`): one
  slot per glyph and fog state, painted the first time it is needed, in a canvas that doubles
  when full and is dropped when the cell size changes or the font loads.
- **`MapRenderer`**: `resize(deviceW, deviceH, dpr)`, `draw(snapshot, { mode, selected, hover, focus, pulse, flashes })`,
  `tileAt` and `tileRect` (CSS pixels) for hit-testing, and `invalidate()`. When the view
  (cell size and scroll) is unchanged it redraws only the tiles whose code changed (plus old and
  new goal-line cells from `lineTiles` and focus 3×3 blocks); otherwise it redraws every tile
  in view. Cell overlays (hit flash wash, selection ring, solid possession frame, hover outline)
  are drawn inside the cell, so a tile never draws over its neighbors and the diff stays exact;
  the dotted goal line (for a selected, living, non-possessed party member on the shown floor)
  is drawn after tiles and before `drawFocus`.
- **`MapCanvas`** subscribes to `simStore` outside React's render and draws at most once per
  animation frame, so a fast sim never re-renders it. It also tracks new `attacked` events to
  render `HIT_FLASH_MS` (120ms) hit flashes (skipped under `prefers-reduced-motion`) and
  schedules their expiry redraw. It sizes the backing store from a
  `ResizeObserver` (`device-pixel-content-box` where supported) plus a `resolution` media
  query for pixel-ratio changes, and reads its colors and font from the design tokens.
- The camera mode lives in `uiStore` (`mapCamera`) and is remembered like the log height.

### 8.3 Input

A keymap table maps keys to either a UI action (pause, speed, cycle adventurer) or a sim
command (movement while possessed). Rebinding later means editing the table.

As built (ETH-014), in `ui/input/`:

- **`keymap.ts`:** `KEYMAP`, a list of `{ code, label, action }`. `code` is
  `KeyboardEvent.code` (the physical key, so the digits work on any layout), `label` is how the
  key is shown and goes into `aria-keyshortcuts`. Actions are `togglePause` and
  `setSpeed(speed)`: `Space` pauses or resumes, `1`–`5` (number row, not numpad) pick 1×, 2×,
  4×, 8× and max. `keysFor(action)` gives the labels for tooltips. `bindingFor(event)` returns
  the binding a key press triggers, or nothing when a modifier (Ctrl, Alt, Meta) is held, the
  event is composing or already `defaultPrevented`, focus is in a text field, textarea, select
  or editable content, or the key is Space on a checkbox, radio or switch.
  `keyHint(action)` gives a control its `aria-keyshortcuts` value and tooltip line.
- **Cycling the selection (ETH-020, ETH-090):** `Q` / `E` (when nobody is possessed,
  `when: 'unpossessed'`) and `[` / `]` (`BracketLeft` / `BracketRight`, always) are
  `cycleSelection(step: -1 | 1)`. It changes only `uiStore.selected`, using the pure
  `cycleSelection(party, selected, step)` in `uiStore.ts`: the next or previous living member in
  party order, wrapping, skipping the dead; with no selection it starts at the first (or last)
  living member, and with nobody alive it changes nothing. `Tab` is never bound, so focus
  navigation keeps working.
- **Possession (ETH-066):** `P` is `togglePossession`: it possesses the selected living
  adventurer (or the one the map follows, else the first living one, which it selects) or releases
  the possessed one; a
  double-click on an adventurer on the map and the card's Possess button do the same. Bindings
  have optional `shift` (must or must not be held), `when: 'possessed' | 'unpossessed'` and
  `repeat` (holding the key repeats). `POSSESSED_KEYS` only match while a living adventurer is
  possessed (`bindingFor(event, keymap, possessed)`): WASD with Q/E/Z/C diagonals, the arrows and
  numpad 1–9 send `act { bump }`; `.`, X and numpad 5 wait; G picks up; Shift+`.` (`>`) and
  Shift+`,` (`<`) take the stairs; F drinks from the fountain underfoot. `act` sends any
  `ActionRequest` as a `playerAction` through `simStore.send`, so a new player action (use, cast,
  pray) is one binding or button. While someone is possessed the map leaves the arrows to the
  keymap instead of moving its inspect cursor. The pack's Equip, Take off and Use buttons send
  `equip`, `unequip` and `use` the same way.
- **`useKeymap()`:** listens on `window` while the in-run screen (`AppShell`) is mounted. Focused
  widgets handle keys first (the map's arrows, Enter and Escape, the tabs' and log edge's
  arrows), so a key they mark with `preventDefault` never reaches the keymap. A key the keymap
  takes has its default prevented on keydown and on the matching keyup, so Space on a focused
  button pauses without also pressing it (Enter still does) and never scrolls. Held keys act
  once. Speed actions go through `simStore`, never to the sim directly, and only during a
  run (`isRunActive`, ETH-397): otherwise the keymap leaves the key to the browser.

### 8.4 Desktop packaging

Packaged with **Tauri v2** (`src-tauri/`, ETH-095). Nothing in `ui/` imports `@tauri-apps/api`
directly; all desktop runtime checks, IPC calls, and close interception go through
`src/platform/tauri.ts`.

- **Rust backend (`src-tauri/src/lib.rs`, crate `ethuathia_lib`):** exposes three
  `#[tauri::command]` handlers — `load_save`, `write_save`, and `clear_save` — backed by pure
  `&Path` helpers (`read_save_file`, `write_save_file`, `clear_save_file`) that read and remove
  `save.json` and write atomically via `save.json.tmp` + rename inside
  `app.path().app_data_dir()` (`com.ethuathia.app`).
- **Offline-only security & capabilities:** `src-tauri/Cargo.toml` includes no network,
  filesystem, shell, or opener plugins; `src-tauri/capabilities/default.json` grants only
  `core:default` and `core:window:allow-destroy` (needed by `subscribeTauriClose`).
- **CSP & bundling:** `vite.config.ts` skips injecting the `<meta>` CSP tag when
  `TAURI_ENV_PLATFORM` is defined so `src-tauri/tauri.conf.json`'s `app.security.csp` is
  authoritative (allowing `connect-src 'self' ipc: http://ipc.localhost` for the local IPC
  bridge), while browser `npm run build` retains the strict `OFFLINE_CSP` (`connect-src 'self'`).
  `tauri.conf.json` builds `dist/` via `npm run build` (`frontendDist: "../dist"`) and bundles
  icons generated from `public/favicon.svg`.

---

## 9. Extending the game

| To add… | Touch |
|---|---|
| Monster, item, class, race | One content def |
| Omen, blessing, trait, status effect | One content def (a bundle) |
| A new kind of effect | One case in the effect interpreter |
| Rule condition or rule action | One entry in its domain's `conditions` / `ruleActions` list, and a Library node to unlock it |
| Town upgrade | One node def |
| Town building | Node defs with a new `tree` id, and a panel title |
| Floor type | A step list; a new `GenStep` only if the shape is new |
| Conduct | One `RunTracker` and a content def |
| Tileset | One `GlyphTheme` |
| Storage backend | One `SaveStore` |

---

## 10. Testing

- **Determinism:** the same seed and commands give the same state hash, run twice.
- **Save round-trip:** serialize mid-run, deserialize, continue; the result matches an
  uninterrupted run.
- As built (ETH-016): `stateHash(state)` in `src/sim/serialize.ts` is `hashText` (core, a
  53-bit non-cryptographic hash, pinned by a test) of `serialize(state)`.
  `test/sim/determinism.test.ts` runs 20 seeds twice with a two-member party and a fixed
  command script (player actions, one that fails, one rejected) and compares hashes every 20
  steps and every event; it then saves four seeds before the first step, mid-run and late,
  loads them and checks the rest of the run matches. Extend the command script as commands are
  added.
- **Headless runs:** `npm run sim -- --seeds N [--from S] [--cap T] [--party P] [--class ID] [--race ID]`
  (`tools/sim.ts`, logic in `tools/headless.ts`) runs each seed's dungeon through a
  `SimSession` until the party settles (every living member on the baseline `act.wait` for
  longer than a dropped goal lasts, `DROP_TURNS`): `done` on the bottom floor, `idle` above
  it. It stops early at the cap in steps (default 6000) or when nobody can act. It prints
  a row per seed (game turns taken, depth reached of the dungeon's depth, explored percentage
  of the last floor, stuck count, result, final state hash), a summary with depth and turns per
  floor (`SeedResult.floors` has each floor's turns and explored share), and lists every seed
  that hit the cap, settled above the bottom, stalled or triggered stuck detection. Comparing the hash column before and after a refactor
  shows whether behavior changed. `--json`, `--compare REF` and `--baseline FILE` save and compare
  reports (§11.4). `test/tools/headless.test.ts` runs it in the suite.
- **AI behavior:** hand-built maps with a fixed seed, asserting on the actions taken and the
  `ruleFired` trace.
- **Content:** validation runs in `npm test`.
- **Balance:** `tools/balance` runs N seeded headless runs and reports depth, death causes and
  currency per hour. Run it before and after any balance change. It grows out of the headless
  run script above in M1, once there are floors to descend, combat and currency.
- **UI:** component tests for the kit and shell. The map renderer's scene, camera, atlas and
  color logic are unit-tested without a canvas, and `MapRenderer` and `AsciiTheme` run against
  a recording fake context (`test/ui/map.test.ts`); how the map looks is checked by eye in the
  dev tab.

### 10.1 File size and refactoring

Keep files small and focused. A file should have one job that its name describes, so a
reader (or an agent working on one item) can hold it in their head and change it without
touching unrelated code.

- **When to split.** Treat roughly **400 lines** of source as the point to look hard at a
  file, and **600** as the point to split it, unless it is a flat list of data (content defs,
  tables) that reads fine top to bottom. Size is only a signal; split sooner when a file has
  more than one reason to change, mixes layers or concerns (logic and formatting, state and
  rendering), has functions longer than a screen, or needs a long comment to say what lives
  where. React components follow the same rule: pull out subcomponents and hooks once one
  component does several things.
- **Going over 600 is allowed with a reason.** Keep a file whole when splitting it would
  make it worse, for example one tightly coupled algorithm whose pieces only make sense
  together, or a split that would just scatter one concept across files. Say why in a comment
  at the top of the file, and add `/* eslint-disable max-lines -- <reason> */` so the reason
  is in the code and the warning goes away. ESLint warns (`max-lines`, 600 lines not counting
  blanks and comments, `src/content/` exempt); a warning doesn't fail `npm run lint`, but
  don't leave one unexplained.
- **How to split.** Split along the domain-module and contract lines above (§Contracts,
  "Where new things go"), not by size alone. Keep the public API stable by re-exporting from
  the original module path, so callers and tests don't churn. Test files mirror the source
  files they cover and split with them.
- **Order: tests first, then refactor.** Refactoring happens on green, never alongside a
  behavior change. Write or extend the tests that pin the current behavior, get them passing,
  and only then restructure. Run `npm run check` before and after; a behavior-neutral refactor
  must not change a test or a fixed-seed state hash (the headless hash column, §10, and the
  T0 identity check in `docs/DIFFICULTY_PHILOSOPHY.md` §9). Put the refactor in its own
  commit, separate from the feature or fix, so reviewers can check it changes nothing.
- **Scope.** A small refactor that the current item needs (splitting a file it is growing
  past the limit) belongs in that item, done after its tests pass. A larger refactor found
  along the way becomes its own `chore` item in the backlog rather than an unplanned change
  (CLAUDE.md §11).

---

## 11. Invariants and gates

The safety net every change runs through (ETH-056). It catches a broken game, not just a
broken unit: a change that corrupts state, desyncs a save or crashes the UI fails `npm test`
even when no test looks at the part it broke.

### 11.1 Invariants (`src/sim/invariants.ts`)

- `checkInvariants(state): string[]` runs every registered check and returns one line per
  violation, prefixed with the check's name (`[core.positions] entity 4 at (99, 2) is outside
  floor "d1"`). Empty means the state is sound. A check that throws is reported as a violation.
- `registerInvariant(name, check)` adds a check, `(state: RunState) => string[]`, and returns a
  function that removes it (for tests). Names are unique and namespaced by domain
  (`core.*`, `combat.*`, `items.*`, `quests.*`, ...). A check must not change the state and
  should be cheap: the soak runs it after every step.
- **A domain registers its checks in its own module**, at import time, next to the state it
  owns (e.g. `registerInvariant('combat.hpRange', ...)` in the combat module). Any item that
  adds state adds the invariants for it in the same change.
- Core checks: plain data (no NaN, `undefined`, class instances or shared references); turn,
  `nextEntityId` and RNG streams valid; entity ids match their keys and were handed out; floors,
  memory, the dungeon graph and every floor's entity list agree with each entity's `floor`;
  positions inside their floor, actors not in walls and one per tile; party ids unique, live
  adventurers; actor HP, MP and speed in range, and dead actors (HP 0 or below) hold no queued
  action.
- Stats checks (ETH-057): `stats.values` and `stats.parts` (Contracts, "Bundles, effects,
  triggers and statuses").

### 11.2 Soak (`tools/soak.ts`)

`soakSeed(seed, { cap })` plays one seeded run (party size 1 to 4 by seed, no commands) for
`cap` party turns and fails it on: any invariant violation after any step; any throw; a save
and load (`serialize`/`deserialize`) halfway whose copy, stepped alongside the original for
`ROUND_TRIP_STEPS` (50), gives different events or state hashes (compared every `HASH_EVERY`
steps and at the end of that window); or a **stuck storm**,
more than `MAX_STUCK_PER_RUN` (5) `stuck` events in one run. A step where nobody can act ends
the soak as `stalled`, and a run that ends (`runEnded`, ETH-062) as `ended`; neither is a failure.

- `test/sim/soak.test.ts` runs 30 seeds at `TEST_SOAK_CAP` (150) party turns in `npm test`,
  about 2 seconds.
- `npm run soak -- --seeds N [--from S] [--cap T]` (`tools/run-soak.ts`, default 100 seeds at
  2000 turns) runs it bigger and exits with code 1 on any failure. The extended 200-seed
  gate for step loop, AI or state changes is [on hold](../backlog/README.md#gates).

### 11.3 App-boot smoke test (`test/ui/appBoot.test.tsx`)

Renders `App` in jsdom with `createHost` returning an `InlineHost` (the seam `App` already has)
and a counting fake 2D context, plays 300 party turns in batches of 10 inside `act`, and asserts
that nothing called `console.error` (React warnings included), the map canvas drew, the party
cards show every member, and the top bar and log show the run.

### 11.4 Sim compare (`tools/compare.ts`)

- `npm run sim -- --jobs N` (1 to 64, default CPU cores - 1; 1 is today's serial run) runs seeds on
  worker threads (`tools/parallel.ts`, `tools/parallel-worker.mjs`). The harness is
  bundled once per command with Vite into a temporary folder, removed afterwards (ETH-352); `--jobs 1`
  runs in the main thread through `tsx`. After each step the harness reads the small `harnessView`
  (`src/sim/host/session.ts`), not a full snapshot. Seeds are handed out one at a time and results are stored by seed, so the report is
  identical for any N; lower it to leave CPU free. `--compare` passes the same `--jobs` to a ref
  whose `tools/headless.ts` mentions it and runs older refs serially.
- `npm run sim -- --json FILE` also saves the report: `{ version, args, results }`, every
  seed's `SeedResult`.
- `npm run sim -- --seeds N --compare REF` checks git ref `REF` out into a temporary detached
  worktree under `.sim-compare/` in this checkout (git-ignored; inside the checkout so the ref's
  code finds this checkout's `node_modules`, or a parent checkout's when this is itself a git
  worktree), runs **that ref's** `tools/sim.ts` there with the
  same arguments and `--json`, then removes the worktree. When `REF` is ahead of its merge base
  with `HEAD`, it warns with the commit count and suggests rebasing or running `--compare merge-base`
  (which resolves the merge base against `origin/main`, falling back to `main`). Refs from before
  `--json` are read from their printed table. `--baseline FILE` compares with a saved report instead. `tsx` is resolved the way Node
  does (walking up from the repo root), so `--compare` works from a worktree without its own
  `node_modules`.
- It prints a table of `METRICS` (runs, done, settled above bottom, hit cap, stalled, stuck,
  turns mean/min/max, explored, depth mean/max, turns per floor) with before, after and delta,
  then how many seeds end in a different state hash. Reports from before ETH-058 count as depth
  1. M1 items add rows to `METRICS` (death causes, currency per hour) as the report grows.
- Since ETH-062 a headless run stops when the run ends: `done` means it reached the bottom and
  ended, `early` that it ended above the bottom. `SeedResult` adds `end` (the outcome), `runTurns`
  (return trip included; `turns` stays the turn the party turned back) and `atRisk`. `METRICS`
  adds ended above bottom, one row per outcome, run turns and Renown and Trophies at risk.
- ETH-145 adds `--party-sweep` (`partySweepRow`, `partySweepWarnings`, `formatPartySweep`,
  `PARTY_SWEEP_MIN_RATIO`), `meanLevel` / member-mean level reporting, and `fell`-based death
  attribution (`e.killer?.def`, avoiding unattributed `other` deaths). `simArgv` forwards `--preset`,
  `--upgrades` and `--rules` (omitting defaults so older refs still run), and `formatComparison`
  throws when two reports ran with different arguments.

- ETH-165 teaches the harness the M3 tactics. New flags: `--tactics none|defaults`, `--range`, `--focus`,
  `--habit ID,ID,...` with `--habit-slots N`, `--loadout ID` and `--classes ID,ID,...`, beside `--stance`,
  `--formation` and `--role`. The parsers are in `tools/headless/tacticsArgs.ts`, and
  `tools/headless/tactics.ts` turns them into each member's picks (class build or neutral picks, then the
  loadout slot through `applyPartyLoadout`, then the per-axis flags). `runOptionsOf`
  (`tools/headless/runOptions.ts`) builds the options for a plain run and both sweeps, so a flag can't reach one
  and miss another. `--tactics-sweep` (`tools/headless/tacticsSweep.ts`, `runTacticsSweep` in
  `tools/parallel.ts`) lists its configurations from content, and with `--party-sweep` prints the grid. It is
  not combined with `--compare`, `--baseline` or `--json`, nor with `--tactics`, `--loadout`, `--stance` or
  `--formation`. `SeedResult.tactics` (optional, so older reports still load) holds the per-option hit and
  fallback counts, flee, control and isolated-death counts, and `loneSurvivor` marks a turn-cap run left with one
  adventurer; `tools/headless/tacticsMetrics.ts` counts them from the event stream, and the hit counts use the
  same `tallyOptionHits` (`src/sim/ai/optionHits.ts`) as the UI tooltips. `--compare` forwards every tactics
  flag, including `--contract`, `--stance`, `--formation`, `--habit` and `--role`, which it did not before
  (`tools/compareFlags.ts`); a flag the base ref's usage text lacks stops the run with an error.

### 11.5 PR gates

Listed for contributors in [`../backlog/README.md`](../backlog/README.md#gates): `npm run
check` (typecheck, lint and every test, which includes the invariants, soak, determinism and
app-boot tests), the sim compare table in the PR body when the change warrants one (which changes
do, and at what seed tier: [`DIFFICULTY_PHILOSOPHY.md`](DIFFICULTY_PHILOSOPHY.md) §9), a look at the
running app for UI changes, and extending the contract/property guards in §11.6 whenever a new
critical service or extension seam is added.

### 11.6 Contract & property-guard criteria (ETH-131)

Unit tests verify paths the author had in mind, whereas cross-domain contract and property-based
guards verify invariants across *all* registered kinds, domains, or states so future features fail
fast instead of regressing silently. Apply and extend these guards whenever building or
modifying a critical service in the categories below:

| When adding or changing… | Required guard | Where to extend | Impact / Value |
|---|---|---|---|
| Any **AI rule, condition, or scoring helper** that reads state with hidden/unidentified information (potions, scrolls, jewelry, traps, monsters, shrines, merchants) | **AI indistinguishability property test:** mutate hidden fields (`enchant`, `blessing`, `enchantments`) or swap same-category `def`s on `identified: false` items and assert `chooseRule` returns the identical `{ action, request }`. | `test/sim/enchantIdentify.test.ts` (or the feature's AI suite, e.g. `test/sim/salvage.test.ts` for the Field Salvage Kit rule, ETH-188; `test/sim/trapsAi.test.ts` and `test/ui/traps.test.ts` for unfound traps, ETH-046; `test/sim/bountyGiversAi.test.ts` for the bounty a giver holds, ETH-030) | **High / Very High** — prevents secret-peeking bugs in new AI domains |
| Any **SimEvent, log formatter, highlight rule, chronicle rule, or drop payload** carrying a player-discoverable secret (`item`, unseen trap/encounter, etc.) | **Non-spoiling event / log / chronicle sweep:** run unidentified/secret event payloads through `describeEvent`, `highlightWhen`, `discoveriesOf`, and `CHRONICLE_TRACKER`, asserting zero `{ ref }` Codex links, zero real-name substrings, `highlight: undefined`, and `[]` discoveries/entries. A status put on out of sight is swept for every `StatusDef` (ETH-345): nothing until `statusSighted`. An ability cast or triggered out of sight (`visible: false`, ETH-422) is swept for every `AbilityDef`. | `test/ui/logText.test.ts`; `test/sim/trapsReview.test.ts` (the whole batch of a shove onto an unseen trap) | **High / Very High** — blocks UI tooltip, highlight, and chronicle spoilers |
| A new **`Effect['kind']`**, potency-scaled consumable, trait, shrine/fountain effect, or ranked enchantment trigger | **Exhaustive `Effect['kind']` potency contract:** `EFFECT_POTENCY_CASES: Record<EffectKind, () => void>` forces a TypeScript compile error until the new kind's `0.5×` / `1×` / `1.5×+` scaling is specified and tested. | `test/sim/stats.test.ts` | **High / High** — catches unscaled `ctx.potency` at compile time |
| A new **`StatusResistMode`**, harmful/control status, or **`shield` status** | **Exhaustive `StatusResistMode` & shield invariants:** `STATUS_RESIST_CASES: Record<StatusResistMode, () => void>` covers every resist mode (`shorten` / `avoid`), the `STATUSES.all()` sweep checks resist metadata (`!harmful` omits `resist`; control statuses use `avoid`) and exercises resistance on every status, and invariant `stats.parts` enforces a positive integer `ActiveStatus.shield` iff `def.shield === true`, and `remaining` 0 iff `def.untilSpent` (ETH-306, which `applyStatus` refuses). | `test/sim/stats.test.ts`, `src/sim/stats/index.ts` | **High / High** — catches control statuses missing `'avoid'` or malformed shields |
| A new **content kind, Codex renderer, or non-`alwaysKnown` def** (items, statuses, monsters, enchantments, deities, omens, bounties) | **Codex discoverability / reachability check:** map the kind's real producer event(s) in `probesByKind` and verify every non-`alwaysKnown`, non-`hidden` entry yields `>= 1` discovery mark via `discoveriesOf`. Artifact entries (ETH-294 exclusives too) show no `maxDepth` and no total depth, and an undiscovered entry shows only its depthless `hint`. | `test/ui/codex.test.tsx` | **Medium-High / High** — guarantees no entry stays permanently stuck at `???` |
| Anything that sets an item's **`identified` flag** (loot, drops, monster carries) | **Secrecy property guard:** roll gear, potions and scrolls across every def and depth and assert `identified === false` for all of it, plain or not; the snapshot flag, name and `stateNote` of plain and hidden-property variants must be equal, with the type known or not; pickup, drop and sighting events and the AI's quaff and read choices must match too; a stack mixing blessings must look like a pure one. | `test/sim/identifySecrecy.test.ts`, `test/sim/consumableSecrecy.test.ts` | **High / High**: the flag never leaks what an item rolled |
| A new **`ItemPropertyKind`** (or similar sparse optional field on `ItemInstance` / `RunState` used in equality or `canStack` checks) | **Canonical-value invariant test:** ensure `schema` rejects every default/no-op value (`0`, `true`, `[]`, `{}`, `'uncursed'`) and register it in `CANONICAL_REJECTED`. | `test/sim/itemProperties.test.ts` | **Medium / High** — prevents duplicate unstackable instances and save bloat |
| A configurable **numeric range `{ min?, max? }`** with positive defaults (spawn counts, loot quantities, depth bounds, cooldowns) | **Use `clampRange` + `{ max: 0 }` boundary test:** compute and clamp `max` before clamping `min <= max` via `clampRange` (`src/core/range.ts`) and assert `{ max: 0 }` produces `{ min: 0, max: 0 }`. | `src/core/range.ts`, `test/core/range.test.ts`, caller suite | **Low-Medium / Medium** — stops positive `defaultMin` from overriding explicit disable (`max: 0`) |
| A new **elite trait, loot tier, or way a monster carries gear** (ETH-052) | **Elite loot guard:** tier 0 draws no RNG, loot streams are separate from the layout, carried gear stays unidentified and only Bellringer’s Debt and Borrowed Hour may start cursed (ETH-463), an artifact drops at most once per run in any floor build order and never the cache artifact, and every new template fits at least five monsters. A **dungeon-exclusive artifact** (`ArtifactDef.dungeon`, ETH-294) adds: `weight 0`, a `maxDepth` inside its dungeon's shallowest roll, drops only on its seeded drop floor at the floor's own depth (never Danger or `extraDepth`), never in another dungeon or on a return-trip wave, once per run in any build order, and a Codex row that names the first floor and never the dungeon's depth | `test/sim/elites.test.ts`, `test/sim/exclusiveArtifacts.test.ts`, `test/content/bestiary.test.ts` | Loot rules can't move a wall or a spawn, and no item or secret leaks |
| A new **named unique** (`MonsterDef.unique`) or anything that adds monsters to a floor outside the spawn pool (a mini-boss hook, a rare-unique hook, summons) | **Unique-once guard** (a rare unique too, ETH-109: `rareUniqueRun` is one seeded roll per run, its drop artifact has weight 0): a unique is `handPlaced`, no spawn pool, respawn wave or surge draws it, and invariant `combat.uniques` fails when two live entities share a unique def; the reachability check flags a unique no stratum or slay contract places. | `test/sim/uniques.test.ts`, `src/sim/combat/invariants.ts`, `tools/content-reachability.ts` | **Medium / High**: a unique can never stand twice or go missing |
| A **bonus section** or gate, or anything that reads `Floor.section` or picks a goal tile (ETH-303) | **Unfound-section guard:** runs with and without sections, locked and unlocked, give identical events, floor snapshot, RNG and entity ids until a gate is sighted (a survey's map, `FloorMemory.mapped`, may show a gate first); a party opens a gate only through a gathered visit, and otherwise sets no goal in an opened section but a contract item, a fallen ally, or, once a visit is `done` and the stance still goes in, an errand (its unused reward among them). | `test/sim/gates.test.ts`, `test/sim/sectionVisit*.test.ts`, `test/sim/sectionReward.test.ts`, `test/sim/bonusSections.test.ts` | **High / High**: a sealed section can never give itself away |
| A **map of ground the party hasn't seen** (`FloorMemory.mapped`, ETH-307), or a new terrain or feature kind | **Map allow-list guard:** the mapped layer holds exactly the floor's floors, deep water, fire vents, spore beds, walls beside them, doors, stairs and gate on unseen tiles, no solid rock, nothing two floors down and nothing of an opened section; `explored` counts seen ground only; a new reader of `memory.terrain` or `memory.features` says whether it uses `knownCells`/`knownFeatures`. | `test/sim/collapsedSurveyMap.test.ts`, `test/ui/traps.test.ts` (a Ledger mark is a memory feature on unseen ground, with no `mapped` layer) | **High / High**: hidden things never leak, and a mapped floor is still explored |
| A **reward or number that depends on the hidden depth** (ETH-354) | **Two-depths guard:** two runs that differ only in rolled depth give identical events, snapshot slice, log text, tracker state and run result until the depth is revealed; the payout is asserted separately. | `test/sim/contractSecrecy.test.ts` | **High / High**: a number can never be solved for the depth |
| Any text on the Prepare screen that **describes a dungeon's difficulty** (the Dungeon panel's label and summary, ETH-295) | **Definition-only preview guard:** the preview is a pure function of the `DungeonDef` (`dungeonDifficulty`, `src/meta/prepare/difficulty.ts`) and imports nothing from `src/sim`. Its text is identical across Codex-discovery states and across run seeds that roll different depths, names no stratum, prints only the allowed integers (depth range, Danger at the top and bottom, the tier numbers), and holds no odds wording ("chance", "probability", "%", "recommended", "you will"). | `test/meta/difficulty.test.ts`, `test/ui/prepare.test.tsx` | **High / High**: a difficulty label can never leak a rolled depth or an unvisited band |
