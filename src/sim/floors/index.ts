/**
 * The floors domain (ETH-058): the dungeon's depth, stairs between floors, floors built the
 * first time someone reaches them, and the baseline's descent (docs/ARCHITECTURE.md §3.6).
 *
 * - `dungeon.ts`: the dungeon graph, `ensureFloor` (lazy, deterministic floor building) and the
 *   stairs links.
 * - `rules.ts`: the conditions and rule actions the baseline descends with.
 * - `route.ts`, `forkPlan.ts`, `forkChoice.ts` (ETH-297): the party's route through a fork, the stairs a
 *   fork adds to a floor, and the collapse when the route is chosen. `graphChecks.ts` checks the graph.
 *   `routeOrder.ts` (ETH-418): the player's order for one of those stairs.
 * - `encounters.ts` (ETH-116): things that can be used, with `encounterPlacement.ts` (the
 *   `floors.encounters` plan hook), `encounterOutcomes.ts` (the `interact` action and its events)
 *   and `encounterRules.ts` (the rule condition and action).
 * - `section*.ts` (ETH-302): sealed bonus sections stored beside a floor (chosen, gated and built as the
 *   last step of `planFloor`) and `joinSection`.
 * - `fountains.ts` (ETH-072): the fountain gen step, the fountain cap, the remembered taste of each
 *   fountain and the baseline's reason to drink.
 * - Here: the events, the `stairs` action, the state and snapshot slices and the invariants.
 *
 * Other domains react to arrivals through the `floorEntered` event (in a run tracker or a
 * trigger): depth rewards, contracts that complete on reaching a floor, run end at the exit.
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import { runFloorSwap } from '../items/handover';
import { runStashPass } from '../items/stashPass';
import { BONUS_SECTIONS, DRAUGHTS, ENCOUNTERS, FEATURES, FEATURE_COLLAPSED_STAIRS, FEATURE_STAIRS_DOWN, FEATURE_STAIRS_UP, STATUSES } from '../../content';
import type { Pos } from '../../core';
import type { ActionRecord } from '../actions';
import type { CommandRecord } from '../commands';
import type { SimDomain, SnapshotCtx } from '../domain';
import { featureAt, moveEntity } from '../entities';
import { dismissCompanions } from '../combat/companions';
import { companionsOf, isCompanion } from '../combat/companionParts';
import { distance } from '../combat/rules';
import { registerInvariant } from '../invariants';
import { fireTrigger } from '../stats/effects';
import type { EffectHandler } from '../stats/types';
import { grantDepthXp } from '../stats/leveling';
import { clearFloorChangeStatuses, immobilizingStatus } from '../stats/statuses';
import type { EntityId, FloorId } from '../state';
import {
  arrivalStairs,
  arrivalTile,
  configDungeon,
  depthRevealed,
  dungeonDepth,
  floorIdAt,
  floorNode,
  floorTypeOf,
  runDepthRange,
  stairsOn,
  stairsTarget,
} from './dungeon';
import type { StairsDir } from './dungeon';
import { announceStratum, reachedStrata } from './stratumView';
import type { ReachedStratum } from './stratumView';
import type { SectionPlacement } from './sectionChoice';
import { INTERACT_ACTION } from './encounterOutcomes';
import { springAmbush } from './ambush';
import { activateGroveKeepers, ACT_GROVE_KEEPER, updateGroveKeeper } from './groveKeepers';
import type { GroveKeeperPart } from './groveKeeperState';
import { leashClock } from './floorClock';
import { restartLeash, tickShortLeash } from './shortLeash';
import type { FloorLeash } from './shortLeash';
import { restartUnquiet, tickUnquiet } from './unquiet';
import type { FloorUnquiet } from './unquiet';
import { applyPendingMap } from './mapReveal';
import { settleRoute } from './forkChoice';
import { offRouteProblems } from './graphChecks';
import type { SurveyEvent } from './surveyEvents';
import { interactViews } from './encounters';
import type { InteractView } from './encounters';
import type { EncounterEvent, InteractRequest } from './encounterOutcomes';
import { OPEN_GATE_ACTION } from './gates';
import type { GateEvent, OpenGateRequest } from './gates';
import { ENCOUNTER_PLAN_HOOK } from './encounterPlacement';
import type { PlacedEncounterConfig } from './encounterPlacement';
import { CURSED_PLAN_HOOK } from './cursedEncounters';
import { CURSE_CONDITIONS, CURSE_RULE_ACTIONS } from './curseRules';
import { defineChronicleKind, momentAt } from '../run/chronicle';
import type { ChronicleRules } from '../run/chronicle';
import { ENCOUNTER_CONDITIONS, ENCOUNTER_RULE_ACTIONS } from './encounterRules';
import { FOUNTAIN_CONDITIONS, FOUNTAIN_GEN_STEPS } from './fountains';
import { maybeRespawnFloor } from './respawn';
import { EFFECT_REVEAL_STAIRS, TRIGGER_FLOOR_ENTERED } from './revealStairs';
import type { RespawnConfig } from './respawn';
import { FLOORS_CONDITIONS, FLOORS_RULE_ACTIONS, GATHER_RADIUS, names, partyOnFloor, stairsGathering } from './rules';
import type { SectionVisitStage } from './sectionBar';
import { SECTION_CONDITIONS, SECTION_RULE_ACTIONS } from './sectionVisitRules';
import { REWARD_CONDITIONS, REWARD_RULE_ACTIONS } from './sectionReward';
import type { SectionVisitEvent } from './sectionVisit';
import { isForkFloor } from './forkStairs';
import { contractsFailedBy } from '../quests/foe';
import { plannedRoute } from './routeChoice';
import { scoutedAhead } from './forkSigns';
import type { BranchSign } from './forkSigns';
import { ROUTE_ORDER_COMMANDS } from './routeOrder';
import type { OrderRouteCommand, RouteOrderEvent } from './routeOrder';
import { floorStratumDef } from './stratum';
import { restSearch, TRAP_ACTIONS } from '../traps/actions';
import { TRAP_CONDITIONS, TRAP_RULE_ACTIONS } from '../traps/rules';
import type { TrapRequest } from '../traps/actions';
import type { TrapEvent } from '../traps/events';
import type { RoutePreference } from '../../content';

export * from './dungeon';
export * from './rules';
export * from './encounters';
export * from './encounterOutcomes';
export * from './encounterPlacement';
export * from './cursedEncounters';
export * from './curseRules';
export * from './encounterRules';
export * from './fountains';
export * from './respawn';
export * from './revealStairs';
export * from './route';
export * from './forkChoice';
export * from './forkPlan';
export { altFloorIdAt, depthOfFloorId } from './floorIds';
export * from './stratum';
export * from './stratumView';
export type { BranchSign, StairsSign } from './forkSigns';
export * from './sectionChoice';
export * from './sectionGate';
export * from './sectionPlan';
export * from './sectionJoin';
export * from './sectionBar';
export * from './sectionVerdict';
export * from './sectionVisit';
export * from './sectionVisitRules';
export * from './sectionChallenge';
export * from './sectionTypes';
export * from './ambush';
export * from './floorClock';
export * from './shortLeash';
export * from './unquiet';
export * from './mapReveal';
export type * from './surveyEvents';
export type { ForkView, OrderRouteCommand, RouteOrderEvent } from './routeOrder';
export type { TrapEvent } from '../traps/events';
export type { DisarmRequest, SearchRequest, TrapRequest } from '../traps/actions';

/** The events this domain emits (bodies, without `turn`). Each has wording in `ui/shell/logText/floors.ts`. */
export type FloorsEvent =
  /** Every keeper's fall was witnessed before the party could claim the offer. */
  | { type: 'groveOfferLost'; floor: FloorId; pos: Pos }
  /**
   * `actor` took the stairs going `dir` from floor `from` and arrived on floor `to` (at depth
   * `depth`) at `pos`: on the linked stairs, or next to them if someone was standing there.
   */
  | { type: 'tookStairs'; actor: EntityId; dir: StairsDir; from: FloorId; to: FloorId; depth: number; pos: Pos }
  /**
   * `actor` arrived on `floor` (at `depth`). `firstVisit` is true when nobody had been there, so
   * the floor was just built. The hook for anything that happens on arrival: depth rewards,
   * contracts, the run ending at the exit. Not emitted for the floor a run starts on. `floorType`
   * is the floor type it is built from (`floor.halls`, for the Codex), `null` if hand-built.
   */
  | { type: 'floorEntered'; actor: EntityId; floor: FloorId; depth: number; firstVisit: boolean; floorType: string | null }
  /**
   * The party met stratum `stratum` (a `stratum.*` id, named `name`) for the first time this run, on
   * `floor` (at `depth`): at the start of the run for the first stratum, else on arriving at its first
   * floor (ETH-229). Never says how many floors the stratum has.
   */
  | { type: 'stratumEntered'; floor: FloorId; depth: number; stratum: string; name: string; fragments?: number }
  /** The party has seen a staircase of a fork, and so read both signs (ETH-413). Once per fork. */
  | { type: 'forkSignsRead'; actor: EntityId; floor: FloorId; pos: Pos; usual: BranchSign; alternate: BranchSign }
  /**
   * Scouting read the signs of the fork below the stratum the party just entered (ETH-417). Once per fork. It names
   * no floor: that would give the fork's floor away.
   */
  | { type: 'forkScouted'; usual: BranchSign; alternate: BranchSign }
  /** The party has arrived on the first floor of a branch below a fork (ETH-413). */
  | { type: 'routeFollowed'; floor: FloorId; depth: number; routeType: string; name: string }
  /**
   * `actor` led the party (`party`: every living member, gathered at the stairs) up the first
   * floor's stairs and out of the dungeon, at `pos` on `floor`. The run domain ends the run on it:
   * a victory if its victory checks pass, else a retreat (ETH-062).
   */
  | { type: 'leftDungeon'; actor: EntityId; party: EntityId[]; floor: FloorId; pos: Pos }
  /**
   * `actor` was the first down at a route fork on `floor`, and the other staircase, at `pos`, collapsed
   * behind them (ETH-297). It says nothing about where either one led.
   */
  | { type: 'stairsCollapsed'; actor: EntityId; floor: FloorId; pos: Pos }
  /**
   * The first member down at a fork on `floor` settled the route into `stratum` (ETH-298). `reason` is why the party
   * was going that way, absent when `actor` took the other stairs.
   */
  | { type: 'routeChosen'; actor: EntityId; floor: FloorId; stratum: string; name: string; reason?: string }
  /** The player ordering the party down a fork's staircase, or taking that back (ETH-418). */
  | RouteOrderEvent
  /** Notes and ambushes of the Collapsed Survey (ETH-307). */
  | SurveyEvent
  /** Seeing and using encounters (ETH-116), fountains included. */
  | EncounterEvent
  | GateEvent
  /** Traps (ETH-046). */
  | TrapEvent
  /** The party's visits to bonus sections (ETH-376). */
  | SectionVisitEvent
  /**
   * Emitted once per run the first time the dungeon repopulates a visited floor on the return trip
   * or under constant-respawn rules (ETH-025, ETH-136), logging `"The dungeon stirs."` without
   * repeating on every floor. `surged` is set for post-contract return-trip deep surges.
   */
  | { type: 'dungeonStirred'; floor: FloorId; depth: number; surged?: true }
  /** Short Leash (ETH-067): `left` turns remain on `floor` (at `depth`) before hunters come. Once per visit. */
  | { type: 'floorTimeLow'; floor: FloorId; depth: number; left: number }
  /** Short Leash (ETH-067): a hunting pack has arrived on `floor`, out of the party's sight. It says nothing about where. */
  | { type: 'huntersArrived'; floor: FloorId; depth: number }
  /** Unquiet Halls (ETH-129): a new group has arrived, out of sight. */
  | { type: 'unquietArrived'; floor: FloorId; depth: number }
  /**
   * `count` monsters repopulated `floor` (at `depth`, wave `wave`) upon re-entry (ETH-025,
   * ETH-136). `surged` is set for post-contract return-trip deep surges. Quiet in the log
   * (`dungeonStirred` announces it once); observable by tests and trackers.
   */
  | { type: 'floorRespawned'; floor: FloorId; depth: number; count: number; wave: number; surged?: true }
  /** `actor`'s `source` (a talent) showed the party the stairs down at `pos` on `floor` (ETH-201). */
  | { type: 'stairsRevealed'; actor: EntityId; floor: FloorId; pos: Pos; source: string }
  /** `actor` accepted a mid-run cursed modifier bargain (ETH-105). */
  | { type: 'cursedBargainTaken'; actor: EntityId; feature: EntityId; encounter: string; curse: string; label: string; rewardBonus: number; floor: FloorId; pos: Pos; depth: number };

/** Take the stairs you are standing on, going `dir`. */
export interface StairsRequest {
  id: 'stairs';
  dir: StairsDir;
}

/** The action requests this domain defines. */
export type FloorsRequest = StairsRequest | InteractRequest | OpenGateRequest | TrapRequest;

/** The commands this domain accepts. */
export type FloorsCommand = OrderRouteCommand;

/** This domain's slice of the run state, at `state.domains.floors`. Plain data. */
export interface FloorsState {
  /** The deepest floor depth any party member has reached. */
  deepest: number;
  /**
   * The game turn the party first arrived on each floor it has reached (the run's first floor at
   * turn 0). The per-floor turn cap counts from here.
   */
  arrived: Record<FloorId, number>;
  /** How many respawn waves have repopulated each floor (ETH-025). */
  respawns: Record<FloorId, number>;
  /** True once `dungeonStirred` ("The dungeon stirs.") has been emitted this run (ETH-025). */
  stirAnnounced: boolean;
  /**
   * Turn the last living party member left each floor by stairs (ETH-025) or, with Unquiet Halls on,
   * died there (ETH-129). The refill cooldown starts on that turn.
   */
  lastVacated: Record<FloorId, number>;
  /**
   * The last draught id (`draught.*`) the party observed by drinking from each fountain, keyed by
   * fountain entity id (ETH-094). Untouched fountains have no entry so the AI never peeks at a
   * fountain's hidden draught list; the baseline skips fountains whose last observed draught was
   * harmful (`outcome === 'bane'`).
   */
  observedFountains: Record<EntityId, string>;
  /** How far the party's visit to each floor's bonus section has got (ETH-376). Absent until the first visit. */
  sectionVisits?: Record<FloorId, SectionVisitStage>;
  /** Floors a survey's notes have charted that nobody has reached yet (ETH-307): mapped on arrival. Absent when none. */
  mapPending?: FloorId[];
  /** The Short Leash clock of each floor that has needed one (ETH-067). Absent with the Omen off. */
  leash?: Record<FloorId, FloorLeash>;
  /** Unquiet Halls (ETH-129): each floor's visit record. Absent until the Omen needs one. */
  unquiet?: Record<FloorId, FloorUnquiet>;
  /** Floors the deep surge has filled under Unquiet Halls, where `respawns` also counts refills. */
  surged?: Record<FloorId, true>;
}

/** This domain's slice of the snapshot, at `snapshot.domains.floors`. Plain data. */
export interface FloorsSnapshot {
  /** The dungeon variant this run descends into (`dungeon.old_delve`): the player's own pick on Prepare. */
  dungeonId: string;
  /** How many floors the dungeon has once revealed (bottom reached or Cartographer flag), else `null`. */
  depth: number | null;
  /** The deepest floor the party has reached. */
  deepest: number;
  /** The config's possible depth range (`{ min, max }`), without leaking the rolled depth. */
  depthRange: { min: number; max: number };
  /**
   * The stratum of every floor depth the party has reached (1 to `deepest`), by depth (ETH-229).
   * Never a floor not yet reached, so it can't show where a band ends or how deep the dungeon is.
   * Empty for a dungeon without strata.
   */
  strata: Record<number, ReachedStratum>;
  /** By adventurer id: the choices a possessed adventurer can pick from (ETH-116). Absent when there are none. */
  interact?: Record<EntityId, InteractView>;
  /**
   * With scouting (ETH-417), the usual and alternate signs of the fork below the stratum of the shown floor, until
   * its route is settled. Absent otherwise.
   */
  forkAhead?: [BranchSign, BranchSign];
  /** The bonus section types the guild held charts for when the run started (ETH-303), for a gate's text. Absent when none. */
  openSections?: string[];
  /**
   * Short Leash (ETH-067), while a living party member is on the shown floor: the turns left before hunters come
   * (0 once they are coming), this floor's limit, and the turns between packs.
   */
  leash?: { left: number; limit: number; every: number };
}

/** A living resident attached to its Grove floor. */
export interface FloorsParts {
  groveKeeper?: GroveKeeperPart;
}

/** Fields this domain adds to `RunConfig`. */
export interface FloorsConfig {
  /** Dungeon variant id (`dungeon.old_delve`). Defaults to `DEFAULT_DUNGEON_ID`. */
  dungeonId?: string;
  /**
   * Route forks for tests and the harness (ETH-297): stratum id to the alternate's id, in place of the
   * dungeon's own alternates. `{}` turns them all off.
   */
  forks?: Record<string, string>;
  /**
   * What the party takes at a fork (ETH-298), unless a member goes down the other stairs first. Default
   * `'stance'`: the lead's stance picks.
   */
  routePreference?: RoutePreference;
  /**
   * For tests and the harness (ETH-413): the route types of the usual and the alternate branch at every
   * fork, in place of the two rolled from the run seed.
   */
  forkRouteTypes?: readonly [string, string];
  /**
   * The Cartographer's fork scouting (ETH-417): 1 reads both signs of a fork from the stratum above it, 2 also has
   * each sign name who lives on the branch and who guards its end. Left out without either node.
   */
  forkScouting?: 1 | 2;
  /** How many floors the dungeon has: exact depth or `{ min?, max? }` bounds clamped against the dungeon's depth. */
  depth?: number | { readonly min?: number; readonly max?: number };
  /**
   * Hand-built floors by depth (index 0 is floor 1), as text for `parseFloorText`. Floors with no
   * entry are generated. `floorText`, if set, takes the place of the first entry.
   */
  floorTexts?: string[][];
  /** Hand-built floors by floor id, for the alternate branch's floors (`d5b`). Wins over the text by depth. */
  floorTextsById?: Record<FloorId, string[]>;
  /** Game turns the party may spend on a floor before the baseline moves on. Default `FLOOR_TURN_CAP`. */
  floorTurnCap?: number;
  /**
   * The most fountains a floor may have (ETH-072); extra ones are left out after generation, so
   * nothing else on the floor changes. 0 means no fountains (the Dry Wells Omen, ETH-067). Leave
   * it out for as many as the floor type places (0–2 on Hewn Halls).
   */
  maxFountains?: number;
  /** Encounters put on floors by depth (ETH-116), as well as whatever the content places itself. */
  placedEncounters?: PlacedEncounterConfig[];
  /**
   * Added to the chance a monster rolls elite traits (ETH-052), after the dungeon's ramp and only
   * where the ramp is above 0, so Danger 1-2 stays free of elites. 0 or left out changes nothing; no
   * Omen sets it (Stalker's Ledger raises the chance through `FloorRisk`). Between 0 and `MAX_ELITE_BONUS`.
   */
  eliteBonus?: number;
  /** Tunable return-trip floor repopulation settings (ETH-025). */
  respawn?: RespawnConfig;
  /** The bonus section types (`section.*`) the guild can open (ETH-302). Generation never reads it. */
  openSections?: string[];
  /** Which bonus sections generation places (ETH-302). Default `'all'`. */
  bonusSections?: SectionPlacement;
  /**
   * Traps on floors from floor 2 (ETH-046), with the noticing, searching and disarming that go with them. Prepare and
   * the harness set it. Left out, a run has none, so runs saved before traps and hand-built test runs don't change.
   */
  traps?: true;
  /**
   * Spore beds in the strata that have them (ETH-325). Prepare sets it on every run, and so does the harness; left
   * out, a run has none, so runs saved before them and hand-built test runs don't change.
   */
  sporeBeds?: true;
  /** Ranks of the Tripwire Ledger (ETH-046): each trap's chance to be marked on arrival. */
  trapLedger?: number;
  /**
   * Rare mid-run cursed modifier encounters (ETH-105). Prepare sets it; left out, a run has none,
   * so existing seeds and hand-built test runs stay identical.
   */
  cursedModifiers?: true;
}

/** This domain's row in `DomainTypes` (`src/sim/domain.ts`). */
export interface FloorsTypes {
  event: FloorsEvent;
  request: FloorsRequest;
  command: FloorsCommand;
  state: FloorsState;
  snapshot: FloorsSnapshot;
}

const isDir = (value: unknown): value is StairsDir => value === 'up' || value === 'down';

export const FLOORS_ACTIONS: ActionRecord<FloorsRequest> = {
  stairs: {
    id: 'stairs',
    name: 'Take the stairs',
    description:
      'Go up or down the stairs you are standing on, arriving on the linked stairs of the floor above or below. ' +
      'A floor nobody has reached yet is discovered on arrival; floors already visited are as the party left them. ' +
      'The first floor’s stairs up lead out of the dungeon: the whole party must be gathered there, and leaving ends the run.',
    tags: [],
    cost: 100,
    parse: (raw) => (isDir(raw.dir) ? { id: 'stairs', dir: raw.dir } : 'The direction must be "up" or "down"'),
    validate: ({ state, actor }, { dir }) => {
      if (isCompanion(actor)) return 'A companion takes stairs with its leader';
      const rooted = immobilizingStatus(actor);
      if (rooted !== null) return `${STATUSES.get(rooted).name}: cannot take stairs`;
      const here = featureAt(state, actor.floor, actor.pos)?.feature;
      if (featureAt(state, actor.floor, actor.pos)?.def === FEATURE_COLLAPSED_STAIRS.id) return 'These stairs have collapsed';
      if (here?.kind !== 'stairs' || here.dir !== dir) return `There are no stairs ${dir} here`;
      if (stairsTarget(state, actor.floor, dir) === null) {
        if (dir === 'down') return 'These stairs lead nowhere';
        // The way out of the dungeon: the party leaves together, which ends the run (ETH-062).
        const { missing } = stairsGathering(state, actor.floor, actor.pos, 'up');
        if (missing.length > 0) {
          return `These stairs lead out of the dungeon, and the party leaves together: ${names(missing)} ${missing.length === 1 ? 'is' : 'are'} not here yet`;
        }
      }
      return null;
    },
    execute: ({ state, actor, emit }, { dir }) => {
      const from = actor.floor;
      // The stairs down on a fork floor say where they lead: they need not be the planned ones (ETH-297).
      const here = featureAt(state, from, actor.pos)?.feature;
      const to = (here?.kind === 'stairs' ? here.to : undefined) ?? stairsTarget(state, from, dir);
      if (to === null) {
        const { gathered } = stairsGathering(state, from, actor.pos, 'up');
        dismissCompanions(state, emit);
        emit({ type: 'leftDungeon', actor: actor.id, party: gathered.map((g) => g.id), floor: from, pos: { x: actor.pos.x, y: actor.pos.y } });
        return;
      }
      // Why the party was going this way, asked before anyone moves: the lead is whoever stands on the fork floor.
      const planned = dir === 'down' && isForkFloor(state, from) && state.dungeon.routes?.[from] === undefined ? plannedRoute(state, from) : null;
      // Settled before anything reads the route on the new floor.
      const rubble = dir === 'down' ? settleRoute(state, from, to) : null;
      const firstVisit = state.floors[to] === undefined;
      const wasEmpty = firstVisit || partyOnFloor(state, to).length === 0;
      // Short Leash counts each visit afresh (ETH-067).
      if (wasEmpty && state.domains.floors.arrived[to] !== undefined) restartLeash(state, to);
      // Unquiet Halls (ETH-129) begins a new visit only after a long enough absence.
      if (wasEmpty && state.domains.floors.arrived[to] !== undefined) restartUnquiet(state, to);
      // A wait at a contract foe's post (ETH-026) belongs to the visit it began on.
      if (wasEmpty) for (const id of state.floors[to]?.entities ?? []) delete state.entities[id]?.monster?.hunt?.waitFrom;
      const pos = arrivalTile(state, to, arrivalStairs(state, to, dir));
      if (pos === null) throw new Error(`Floor "${to}" has no free tile to arrive on`);
      const followers = companionsOf(state, actor.id).filter((companion) =>
        companion.companion.follows && companion.floor === from && distance(companion.pos, actor.pos) <= GATHER_RADIUS,
      );
      moveEntity(state, actor.id, to, pos);
      for (const companion of followers) {
        const adjacent = arrivalTile(state, to, pos);
        if (adjacent === null) break;
        moveEntity(state, companion.id, to, adjacent);
        clearFloorChangeStatuses(state, companion, emit);
      }
      clearFloorChangeStatuses(state, actor, emit);
      const depth = floorNode(state, to).depth;
      const slice = state.domains.floors;
      if (partyOnFloor(state, from).length === 0) slice.lastVacated[from] = state.turn;
      if (slice.arrived[to] === undefined) slice.arrived[to] = state.turn;
      const deeper = depth > slice.deepest;
      slice.deepest = Math.max(slice.deepest, depth);
      emit({ type: 'tookStairs', actor: actor.id, dir, from, to, depth, pos: { x: pos.x, y: pos.y } });
      const stratum = planned === null ? undefined : floorStratumDef(state, to);
      if (planned !== null && stratum !== undefined) {
        const followed = state.dungeon.routes?.[from] === planned.route ? planned.reason : undefined;
        emit({ type: 'routeChosen', actor: actor.id, floor: from, stratum: stratum.id, name: stratum.name, ...(followed === undefined ? {} : { reason: followed }) });
      }
      if (rubble !== null) emit({ type: 'stairsCollapsed', actor: actor.id, floor: from, pos: rubble });
      // A slay contract whose foe was down the stairs that just collapsed can't be completed now (ETH-026).
      const taken = state.dungeon.routes?.[from];
      if (rubble !== null && taken !== undefined) {
        for (const contract of contractsFailedBy(state, from, taken)) emit({ type: 'contractImpossible', contract });
      }
      emit({ type: 'floorEntered', actor: actor.id, floor: to, depth, firstVisit, floorType: floorTypeOf(state, to) });
      announceStratum(state, to, depth, firstVisit, emit);
      // A survey's map of this floor (ETH-307), before the talents below, which then find its stairs known.
      applyPendingMap(state, to, actor.id, emit);
      // Talents that act on arrival, such as Lay of the Land (ETH-201).
      fireTrigger(state, actor, TRIGGER_FLOOR_ENTERED.id, emit);
      // Repopulate visited floors on the return trip, or after a long absence under Unquiet Halls (ETH-025 / ETH-136 / ETH-129).
      maybeRespawnFloor(state, to, pos, wasEmpty, firstVisit, emit, dir);
      // A new deepest floor is worth XP to every living member (ETH-034).
      if (deeper) grantDepthXp(state, to, depth, emit);
      // Once the whole party is here, packs are sorted at the stairs (ETH-216); nothing without the Bucket Brigade.
      runStashPass(state, to, emit, runFloorSwap(state, to, emit));
    },
  },
  interact: INTERACT_ACTION,
  openGate: OPEN_GATE_ACTION,
  ...TRAP_ACTIONS,
};

export const FLOORS_COMMANDS: CommandRecord<FloorsCommand> = ROUTE_ORDER_COMMANDS;

/** The state slice for a new run: the party starts on the first floor at turn 0. */
export function initFloors(): FloorsState {
  return { deepest: 1, arrived: { [floorIdAt(1)]: 0 }, respawns: {}, stirAnnounced: false, lastVacated: {}, observedFountains: {} };
}

/** The snapshot slice. Shares nothing with the state. */
export function floorsSnapshot({ state, floor }: SnapshotCtx): FloorsSnapshot {
  const interact = interactViews(state);
  const forkAhead = scoutedAhead(state, floor);
  const clock = partyOnFloor(state, floor).length === 0 ? undefined : leashClock(state, floor);
  return {
    ...(clock === undefined ? {} : { leash: { left: Math.max(0, clock.limit - clock.elapsed), limit: clock.limit, every: clock.every } }),
    ...(forkAhead === undefined ? {} : { forkAhead }),
    ...(Object.keys(interact).length === 0 ? {} : { interact }),
    ...((state.config.openSections?.length ?? 0) === 0 ? {} : { openSections: [...(state.config.openSections as string[])] }),
    dungeonId: configDungeon(state.config).id,
    depth: depthRevealed(state) ? dungeonDepth(state) : null,
    deepest: state.domains.floors.deepest,
    depthRange: runDepthRange(state),
    strata: reachedStrata(state),
  };
}

/**
 * The slice agrees with the floors: every reached floor is built and was reached no later than
 * now, `deepest` is the deepest of them, every party member stands on a reached floor, and the
 * bottom floor has no stairs down. No floor off the party's route is built.
 */
registerInvariant('floors.state', (state) => {
  const problems: string[] = [];
  const { deepest, arrived, respawns, stirAnnounced, lastVacated } = state.domains.floors;
  let max = 0;
  for (const [id, turn] of Object.entries(arrived)) {
    const floor = state.floors[id];
    if (floor === undefined) problems.push(`floor "${id}" was reached but is not built`);
    else max = Math.max(max, floor.depth);
    if (!Number.isSafeInteger(turn) || turn < 0 || turn > state.turn) problems.push(`floor "${id}" was reached on turn ${turn}`);
  }
  if (deepest !== max) problems.push(`deepest is ${deepest}, but the deepest floor reached is ${max}`);
  for (const [id, waves] of Object.entries(respawns)) {
    if (state.floors[id] === undefined) problems.push(`floor "${id}" respawned but is not built`);
    if (!Number.isSafeInteger(waves) || waves < 1) problems.push(`floor "${id}" has respawn wave count ${waves}`);
  }
  if (typeof stirAnnounced !== 'boolean') problems.push(`stirAnnounced is ${String(stirAnnounced)}`);
  if (Object.keys(respawns).length > 0 && !stirAnnounced) problems.push('a floor respawned before stirAnnounced was set');
  for (const [id, turn] of Object.entries(lastVacated)) {
    if (state.floors[id] === undefined) problems.push(`floor "${id}" was vacated but is not built`);
    if (!Number.isSafeInteger(turn) || turn < 0 || turn > state.turn) problems.push(`floor "${id}" was vacated on turn ${turn}`);
  }
  for (const id of state.party) {
    const floor = state.entities[id]?.floor;
    if (floor !== undefined && arrived[floor] === undefined) problems.push(`party member ${id} is on "${floor}", which was never reached`);
  }
  const bottom = floorIdAt(dungeonDepth(state));
  if (state.floors[bottom] !== undefined && stairsOn(state, bottom, 'down') !== undefined) {
    problems.push(`the bottom floor "${bottom}" has stairs down`);
  }
  problems.push(...offRouteProblems(state));
  return problems;
});

/** A run chronicle moment (ETH-105): the party accepted a cursed modifier bargain. */
export const CHRONICLE_CURSED_BARGAIN = defineChronicleKind({ id: 'cursedBargainTaken', priority: 70 });

export const FLOORS_CHRONICLE: ChronicleRules = {
  cursedBargainTaken: (e) => momentAt(CHRONICLE_CURSED_BARGAIN, e, [e.actor], [e.encounter], { amount: Math.round(e.rewardBonus * 100) }),
};

/** What this domain registers with the shared code, in this order. */
export const FLOORS_DOMAIN: SimDomain<FloorsTypes> = {
  actions: FLOORS_ACTIONS,
  commands: FLOORS_COMMANDS,
  init: initFloors,
  triggers: [TRIGGER_FLOOR_ENTERED],
  effectHandlers: [EFFECT_REVEAL_STAIRS as EffectHandler],
  snapshot: floorsSnapshot,
  turnStart: ({ state, actor }) => updateGroveKeeper(state, actor),
  turnEnd: (ctx) => {
    springAmbush(ctx);
    activateGroveKeepers(ctx.state, ctx.actor.floor);
    tickShortLeash(ctx.state, ctx.emit);
    tickUnquiet(ctx.state, ctx.emit);
    restSearch(ctx);
  },
  conditions: [...FLOORS_CONDITIONS, ...FOUNTAIN_CONDITIONS, ...ENCOUNTER_CONDITIONS, ...SECTION_CONDITIONS, ...REWARD_CONDITIONS, ...TRAP_CONDITIONS, ...CURSE_CONDITIONS],
  ruleActions: [...FLOORS_RULE_ACTIONS, ...ENCOUNTER_RULE_ACTIONS, ...SECTION_RULE_ACTIONS, ...REWARD_RULE_ACTIONS, ...TRAP_RULE_ACTIONS, ...CURSE_RULE_ACTIONS, ACT_GROVE_KEEPER],
  genSteps: FOUNTAIN_GEN_STEPS,
  floorPlanHooks: [ENCOUNTER_PLAN_HOOK, CURSED_PLAN_HOOK],
  chronicleKinds: [CHRONICLE_CURSED_BARGAIN],
  chronicle: FLOORS_CHRONICLE,
  discoveries: {
    tookStairs: (e) => [{ id: e.dir === 'up' ? FEATURE_STAIRS_UP.id : FEATURE_STAIRS_DOWN.id, mark: 'used' }],
    stairsCollapsed: () => [{ id: FEATURE_COLLAPSED_STAIRS.id, mark: 'seen' }],
    // A route type is found when a sign names it (ETH-413). A sign does not discover its stratum.
    forkSignsRead: (e) => [e.usual, e.alternate].map((s) => ({ id: s.routeType, mark: 'seen' as const })),
    forkScouted: (e) => [e.usual, e.alternate].map((s) => ({ id: s.routeType, mark: 'seen' as const })),
    encounterSighted: (e) => (ENCOUNTERS.has(e.encounter) ? [{ id: ENCOUNTERS.get(e.encounter).feature, mark: 'seen' }] : []),
    encounterUsed: (e) => [
      ...(ENCOUNTERS.has(e.encounter) ? [{ id: ENCOUNTERS.get(e.encounter).feature, mark: 'used' as const }] : []),
      ...(e.outcomeId !== undefined && DRAUGHTS.has(e.outcomeId) ? [{ id: e.outcomeId, mark: 'seen' as const }] : []),
    ],
    curtainSighted: (e) => (FEATURES.has(e.def) ? [{ id: e.def, mark: 'seen' }] : []),
    scenerySighted: (e) => (FEATURES.has(e.def) ? [{ id: e.def, mark: 'seen' }] : []),
    // A gate's own Codex entry (ETH-303): nothing about its section is learned from anything else.
    gateSighted: (e) => (BONUS_SECTIONS.has(e.section) ? [{ id: BONUS_SECTIONS.get(e.section).gate, mark: 'seen' }] : []),
    gateOpened: (e) => (BONUS_SECTIONS.has(e.section) ? [{ id: BONUS_SECTIONS.get(e.section).gate, mark: 'used' }] : []),
    // Only an identified item is learned from being given it.
    encounterGranted: (e) => (e.item === undefined || e.identified === false ? [] : [{ id: e.item, mark: 'seen' }]),
    // The floor type (ETH-064) is seen on arrival; hand-built floors have none.
    floorEntered: (e) => (e.floorType === null ? [] : [{ id: e.floorType, mark: 'seen' }]),
    // A stratum (ETH-229) is seen when the party first enters it.
    stratumEntered: (e) => [{ id: e.stratum, mark: 'seen' }],
    // A trap (ETH-046) is met when the party learns of it, or when one goes off where they can see.
    trapFound: (e) => [{ id: e.trap, mark: 'seen' }],
    trapSprung: (e) => (e.visible === false ? [] : [{ id: e.trap, mark: 'seen' }]),
    trapDisarmed: (e) => [{ id: e.trap, mark: 'used' }],
  },
};
