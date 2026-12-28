/**
 * The run state and entity model (docs/ARCHITECTURE.md §3.1 and §3.2).
 *
 * `RunState` is one plain-data object (see `findNonPlain` in core): no class instances, `Map`,
 * `Set` or functions. Grids are stored as `GridBuffer`s and wrapped with `Grid.wrap` to use.
 * Content (classes, monsters, features) is referenced by id only, never copied in.
 */
import type { GridBuffer, Pos, RngState } from '../core';
import { FEATURE_CACHE, FEATURE_DOOR, FEATURE_FOUNTAIN, FEATURE_STAIRS_DOWN, FEATURE_STAIRS_UP, TERRAIN_DEEP_WATER, TERRAIN_FIRE_VENT, TERRAIN_FLOOR, TERRAIN_SPORE_BED, TERRAIN_WALL } from '../content';
import type { AdventurerPicks } from '../content';
import type { ActionRequest } from './actions';
import type { AiPart } from './ai/types';
import type { CombatConfig, CombatParts } from './combat';
import type { DomainStates } from './domain';
import type { FloorsConfig, FloorsParts } from './floors';
import type { GroveState } from './floors/groveKeeperState';
import type { ItemsConfig, ItemsParts } from './items';
import type { ItemInstance } from './items/instance';
import type { PromptsConfig } from './prompts';
import type { QuestsConfig, QuestsParts } from './quests';
import type { RunDomainConfig, RunDomainParts } from './run';
import type { StatsConfig, StatsParts } from './stats';

/**
 * Bumped whenever the shape of `RunState` changes. Saves from other versions need a migration.
 * A branch that changes the shape sets it to (the version on main) + 1 when it rebases, so two
 * branches never ship different shapes under one number (docs/ARCHITECTURE.md, Contracts).
 */
export const STATE_VERSION = 78;

/**
 * Entity ids are positive integers handed out in order from `RunState.nextEntityId` and never
 * reused within a run. As keys of `RunState.entities` they iterate in ascending order.
 */
export type EntityId = number;

/** A floor's id in the dungeon graph, e.g. `d1`. */
export type FloorId = string;

/**
 * The named RNG streams. Each system draws only from its own stream, so a change to one (a new
 * monster in a spawn table) does not shift another (the layout of the floor).
 */
export const RNG_STREAMS = ['dungeon', 'combat', 'loot', 'ai'] as const;
export type RngStream = (typeof RNG_STREAMS)[number];

/**
 * Terrain codes, as stored in a floor's `u8` terrain grid. Terrain is what a tile is made of;
 * doors, stairs and other things on a tile are feature entities. Code 0 is solid rock, so a new
 * grid starts as all wall.
 */
export const Terrain = { Wall: 0, Floor: 1, DeepWater: 2, FireVent: 3, SporeBed: 4 } as const;
export type Terrain = (typeof Terrain)[keyof typeof Terrain];

/** The content id for each terrain code, indexed by code. Glyphs, names and tooltips live there. */
export const TERRAIN_IDS: readonly string[] = [TERRAIN_WALL.id, TERRAIN_FLOOR.id, TERRAIN_DEEP_WATER.id, TERRAIN_FIRE_VENT.id, TERRAIN_SPORE_BED.id];

/**
 * True for terrain a creature can walk on and see across: floor, deep water, fire vents and spore beds. Use it where
 * the question is "can it go or look here"; use `isFirmGround` where the question is "can something be put here
 * during a run", which keeps water and vents clear. Generation steps ask for `=== Terrain.Floor`: spore beds are laid
 * after all of them.
 */
export function isWalkable(code: number): boolean {
  return code === Terrain.Floor || code === Terrain.DeepWater || code === Terrain.FireVent || code === Terrain.SporeBed;
}

/**
 * True for ground firm enough to put something on: plain floor or a spore bed (ETH-325). Arrivals, surges,
 * wandering, hatching, revival and drops use it.
 */
export function isFirmGround(code: number): boolean {
  return code === Terrain.Floor || code === Terrain.SporeBed;
}

/**
 * True if a monster of this def may stand on terrain `code`: firm ground for any, deep water too for a
 * swimmer (ETH-314). Placement rules use it; walls and fire vents are never standable.
 */
export function canStandOn(def: { readonly tags: readonly string[] }, code: number): boolean {
  return isFirmGround(code) || (code === Terrain.DeepWater && def.tags.includes('swimmer'));
}

/** Energy a step into deep water costs a creature that can't swim (a dry step costs 100). */
export const WADE_COST = 200;

/** Energy a step onto a spore bed costs a creature that doesn't live on them (ETH-325). */
export const SPORE_STEP_COST = 150;

/**
 * Content ids of the entities M0 creates. The features are content defs. `actor.adventurer` is
 * not: an adventurer's name, look and stats come from its party slot, class and race.
 */
export const DEFS = {
  adventurer: 'actor.adventurer',
  door: FEATURE_DOOR.id,
  stairsUp: FEATURE_STAIRS_UP.id,
  stairsDown: FEATURE_STAIRS_DOWN.id,
  fountain: FEATURE_FOUNTAIN.id,
  cache: FEATURE_CACHE.id,
} as const;

// ---------------------------------------------------------------------------------------------
// Config

/** One adventurer the run starts with. */
export interface AdventurerConfig {
  name: string;
  /** Content id, e.g. `class.vanguard`. */
  classId: string;
  /** Content id, e.g. `race.human`. */
  raceId: string;
  /**
   * The id of this adventurer's profile record (`adv.<n>`, ETH-119), which meta's `startRun`
   * issues. Left out for adventurers with no record (tests, bare configs): `applyRunResult` then
   * makes one.
   */
  recordId?: string;
  /**
   * The Forge Stamp (ETH-188) worked into this adventurer's kit, by stamp id. Only used when the
   * config sets `stamps`. Left out, the kit carries none.
   */
  stamp?: string;
  /**
   * This adventurer's own tactics picks (ETH-162): role, range, focus and habits, as `tactic.*`
   * ids. Whatever is left out comes from the class's default build, so a recruit with none plays
   * as their class does. A roster record's stored picks arrive here (`startRun`).
   */
  tactics?: Partial<AdventurerPicks>;
  /**
   * Abilities beyond the class's starting ones (ETH-037), as `ability.*` ids: what talent nodes
   * grant (ETH-088). Added to `ClassDef.abilities` at the start of the run.
   */
  abilities?: string[];
  /** Talent ranks chosen for this adventurer (ETH-088): `talent.*` id -> positive rank. */
  talents?: Record<string, number>;
  /** Class Mastery levels above 40 (ETH-088), each adding +1 max HP automatically. */
  masteryOverflow?: number;
}

/**
 * What the sim needs to start a run. Built from the Prepare screen's choices (§6.3). Each domain
 * adds its own optional fields (depth, contracts, Omens, …) in its `<Domain>Config` interface.
 */
export interface RunConfig
  extends StatsConfig, FloorsConfig, CombatConfig, ItemsConfig, QuestsConfig, RunDomainConfig, PromptsConfig {
  /** At least one adventurer. */
  party: AdventurerConfig[];
  /**
   * The party's tactics at the start (ETH-162): the stance and formation (`tactic.*`,
   * `tactic.*`) every member begins with. Left out, the neutral defaults.
   */
  tactics?: { stance?: string; formation?: string };
  /**
   * Habits each adventurer may carry (ETH-194): the Guild Hall's habit slots, 1 to `MAX_HABITS`.
   * Left out, no limit but `MAX_HABITS`, so hand-built runs and tests need not set it.
   */
  habitSlots?: number;
  /**
   * Switches off the good-fit bonuses (ETH-038): the headless harness sets it for `--tactics none`, so a
   * "no tactics" run stays the plain baseline even where the neutral picks happen to be a class's favored ones.
   */
  noFitBonus?: boolean;
  /**
   * A hand-built first floor as text (see `parseFloorText`). Tests use it for hand-built maps.
   * Leave it out to generate the first floor from the run's seed.
   */
  floorText?: string[];
}

// ---------------------------------------------------------------------------------------------
// Dungeon and floors

/** A floor's place in the dungeon: a straight line, but for the branches of a route fork (ETH-297). */
export interface FloorNode {
  id: FloorId;
  /** 1 for the first floor, counting down. */
  depth: number;
  /** The floor its up stairs lead to, or `null` on the first floor (they lead out). */
  up: FloorId | null;
  /** The floors its down stairs lead to: none on the last floor, more than one at a fork (the usual stratum's first). */
  down: FloorId[];
  /** Where two branches rejoin: the alternate branch's last floor, the other way up. */
  upAlt?: FloorId;
  /** True for a floor of a fork's alternate stratum (`d5b`). */
  alternate?: true;
}

/** One rolled band of the dungeon (ETH-229): stratum `stratum` covers depths `from` to `to`, inclusive. Hidden from the UI. */
export interface StratumSpan {
  stratum: string;
  from: number;
  to: number;
  /** The stratum of the other branch over the same depths, when this band forks (ETH-297). */
  alternate?: string;
}

export interface DungeonGraph {
  /** The floor a run starts on. */
  entry: FloorId;
  nodes: Record<FloorId, FloorNode>;
  /** The dungeon's strata, top to bottom, as rolled for this run. Empty for a dungeon without strata. */
  strata: StratumSpan[];
  /** The branch the party has taken at each fork, by fork floor. Absent until it takes one. */
  routes?: Record<FloorId, 'usual' | 'alternate'>;
  /** The branch the player has ordered at each fork (ETH-418), until the route there is settled. Absent when none. */
  routeOrders?: Record<FloorId, 'usual' | 'alternate'>;
}

/** A floor that has been built. Floors are built on arrival, so `RunState.floors` grows. */
export interface Floor {
  id: FloorId;
  depth: number;
  /** `u8` grid of `Terrain` codes. */
  terrain: GridBuffer;
  /**
   * The ids of the entities on this floor, in the order they arrived. Kept in step with each
   * entity's `floor` by the helpers in `entities.ts`, which are the only code that changes it.
   */
  entities: EntityId[];
  /** A sealed bonus section beside this floor (ETH-302). Never in a snapshot until it is joined. */
  section?: BonusSection;
  /**
   * Traps nobody has found (ETH-046). Never in a snapshot: a trap gets its feature entity when it is noticed, marked
   * or sprung, and leaves this list. Absent when there are none.
   */
  traps?: HiddenTrap[];
  /** The searching and disarming the traps and caches here have called for (ETH-046). Absent until there is some. */
  trapWork?: TrapWork;
}

/** A trap nobody knows of yet. Positions, not tile indexes: a joined bonus section widens the floor. */
export interface HiddenTrap {
  /** A `trap.*` id. */
  def: string;
  pos: Pos;
  /** A damaging trap's share of the victim's maximum HP, in percent, set by the floor's Danger. */
  percent?: number;
  /** The Tripwire Ledger marks this one when the party arrives. */
  ledger?: true;
}

export interface TrapWork {
  /** Spots to search for, one per trap or cache, ever: `done` once someone has searched. */
  spots: { x: number; y: number; done?: true }[];
  /**
   * Traps someone is blocked by, by the turn the wait began and the last turn anyone was still blocked. A trap leaves
   * the list once sprung or disarmed.
   */
  jobs: { x: number; y: number; since: number; last: number }[];
}

export type SectionSide = 'right' | 'below';

/** A rectangle of tiles: `x` and `y` are its top-left tile. */
export interface SectionArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A section's ground and contents while it waits to be joined. Positions are joined-floor coordinates. */
export interface SectionContents {
  /** `u8` grid of `Terrain` codes the size of `BonusSection.area`. */
  terrain: GridBuffer;
  features: { def: string; pos: Pos; feature: FeaturePart }[];
  items: { pos: Pos; item: ItemInstance }[];
  /** Whole entities but for the floor they go on. */
  spawns: Omit<Entity, 'id' | 'floor'>[];
}

/**
 * A floor's bonus section (ETH-302). The floor only grows right or down, so every position here is
 * the same before and after `joinSection`.
 */
export interface BonusSection {
  /** A `BONUS_SECTIONS` id, `section.*`. */
  type: string;
  side: SectionSide;
  /** A rock tile of the floor until the section is joined. */
  gate: Pos;
  /** The floor tile the gate opens off. */
  approach: Pos;
  /** The tiles carved from past the gate up to, not including, `entrance`. */
  tunnel: Pos[];
  entrance: Pos;
  area: SectionArea;
  /** Present until the section is joined. */
  stored?: SectionContents;
  /** Present after a living Elder Grove joins. Older joined Groves keep their original encounter. */
  grove?: GroveState;
  /**
   * An ambush waiting in the section (ETH-307), sprung once by the first party member to step into its area and
   * deleted then. Secret: the AI never reads it, and no snapshot, event or log line tells of it first.
   */
  ambush?: SectionAmbush;
}

/** Where an ambush is sprung and where its monsters come out. Which monsters is the section type's `ambush`. */
export interface SectionAmbush {
  area: { x: number; y: number; w: number; h: number };
  places: Pos[];
}

/** A feature as the party last saw it: a copy, so it goes stale when the real one changes. */
export interface RememberedFeature {
  /** Content id, e.g. `feature.door`. */
  def: string;
  feature: FeaturePart;
}

/**
 * A floor as a map shows it to a party that has not been there (ETH-307, the Collapsed Survey's notes). It is kept
 * apart from what the party has seen: paths and known stairs use it, while exploring, the explored share and stuck
 * detection don't. On a tile the party has seen, its own memory is what counts.
 */
export interface MappedFloor {
  /** `u8` grid as `FloorMemory.terrain`: 0 for a tile the map doesn't show, else 1 + its `Terrain` code. */
  terrain: GridBuffer;
  /** The doors, stairs and gate the map shows, keyed by tile index. */
  features: Record<number, RememberedFeature>;
}

/**
 * What the party knows of one floor (docs/ARCHITECTURE.md §3.7). It is shared: whatever one
 * member sees, they all know. Updated by `perceive` in `perception.ts`.
 */
export interface FloorMemory {
  /** `u8` grid: 0 for a tile nobody has seen, otherwise 1 + the `Terrain` code last seen there. */
  terrain: GridBuffer;
  /**
   * Features last seen, keyed by tile index (`y * width + x`). A tile last seen with no feature
   * has no entry. Monsters are never remembered.
   */
  features: Record<number, RememberedFeature>;
  /** What a map shows of the floor (ETH-307). Absent on almost every floor. */
  mapped?: MappedFloor;
}

// ---------------------------------------------------------------------------------------------
// Entities

export type Faction = 'party' | 'monster' | 'neutral';

/**
 * Anything that takes turns: adventurers and monsters. Speed and the HP and MP maxima are stats
 * (the stats domain's `getStat` / `statValue`), not fields here.
 */
export interface ActorPart {
  /** Builds up by `speed` each tick; the actor acts at `ENERGY_THRESHOLD` (§3.3). */
  energy: number;
  /** Current HP. The maximum is the `hp` stat (`statValue(state, entity, 'hp')`). */
  hp: number;
  /** Current MP. The maximum is the `mp` stat. */
  mp: number;
  faction: Faction;
  /**
   * An action a `playerAction` command asked for. The actor's next turn does it instead of
   * deciding, then clears it.
   */
  queued?: ActionRequest;
  /**
   * Set by a shove or pull onto a trap that dropped them (ETH-046), so `killActor` names the trap, not what moved them.
   * `by` is the adventurer credited for a monster; a party member has none. Cleared as they are settled, so never saved.
   */
  trapKill?: { trap: string; by?: EntityId };
  /**
   * Own turns left before each ability can be used again (ETH-037), only entries of 1 or more.
   * Absent until something is used. Counted down at the start of the actor's turn.
   */
  cooldowns?: Record<string, number>;
  /** Own turns accumulated toward the next MP (ETH-037). Only present while `mp` is below its maximum. */
  mpClock?: number;
  /**
   * The floors on which each `oncePerFloor` ability has been used this run (ETH-218), by ability id.
   * Absent until one is used.
   */
  floorUses?: Record<string, FloorId[]>;
}

/** The parts of a party member that monsters don't have. */
export interface AdventurerPart {
  name: string;
  classId: string;
  raceId: string;
  /** The profile record's id (`AdventurerConfig.recordId`), when the adventurer has one (ETH-119). */
  recordId?: string;
  /** The `ability.*` ids this adventurer can use (ETH-037): the class's and any granted. Absent when none. */
  abilities?: string[];
  /** Active talent ranks (ETH-088): `talent.*` id -> positive integer rank. Absent when none. */
  talents?: Record<string, number>;
  /** Class Mastery levels above 40 (ETH-088), each adding +1 max HP automatically. */
  masteryOverflow?: number;
}

/**
 * Something built into a tile: a door, stairs, a fountain or a guarded cache (ETH-045; `room` is the
 * chamber its guards hold, `open` once its artifact is taken) or an encounter (ETH-116): anything
 * that can be used, by `encounter.*` id (a bonus section's gate is a kind of its own, ETH-303). `usesLeft` is how often it still works (`null`: no limit)
 * and `used` how often it has. `rolled` are the results set when the floor was built, taken from
 * the front (a fountain's draughts). `rolled` and `data` are secret.
 */
export type FeaturePart =
  | { kind: 'door'; open: boolean }
  /** `to` is only on the stairs down of a fork floor: the branch they lead to (ETH-297). */
  | { kind: 'stairs'; dir: 'up' | 'down'; to?: FloorId }
  | { kind: 'encounter'; encounter: string; usesLeft: number | null; used: number; rolled: string[]; data?: Record<string, unknown> }
  | { kind: 'cache'; open: boolean; room: { x: number; y: number; w: number; h: number } }
  /** The gate of a bonus section (ETH-303), by `section.*` id. It stands on a rock tile until opened. */
  | { kind: 'gate'; section: string; open: boolean }
  /** The boughs over a clearing's one opening (ETH-305, `shelter.ts`): `inside` is the clearing behind it. */
  | { kind: 'curtain'; inside: { x: number; y: number; w: number; h: number } }
  /** Something built into the floor that does nothing and is walked over (ETH-306's casting moulds). */
  | { kind: 'scenery' }
  /**
   * A trap the party knows of, or one that has gone off (ETH-046), by `trap.*` id. `spent` once it has sprung or been
   * disarmed: it can't go off again.
   */
  | { kind: 'trap'; trap: string; spent: boolean; percent?: number };

/**
 * One entity type with optional parts, not a full entity-component system. Systems are
 * functions over `RunState` that look for the parts they need. The core parts are below; each
 * domain adds its own (`stats`, `inventory`, `item`, …) as optional fields of its `<Domain>Parts`
 * interface, which `Entity` extends. Two domains naming the same part fails to compile.
 */
export interface Entity
  extends StatsParts, FloorsParts, CombatParts, ItemsParts, QuestsParts, RunDomainParts {
  id: EntityId;
  /** Content id of what this is: `actor.adventurer`, `monster.cave_rat`, `feature.door`. */
  def: string;
  floor: FloorId;
  /** Replaced, never mutated in place, so no two entities ever share a position object. */
  pos: Pos;
  actor?: ActorPart;
  adventurer?: AdventurerPart;
  feature?: FeaturePart;
  /** Rules and decision memory, for actors the decision engine drives (docs/ARCHITECTURE.md §4). */
  ai?: AiPart;
}

/** An entity known to have an actor part. */
export type ActorEntity = Entity & { actor: ActorPart };

// ---------------------------------------------------------------------------------------------
// The run

export interface RunState {
  version: number;
  /** The seed the run was created with, for display and bug reports. */
  seed: number;
  /** One RNG state per stream. Draw with `new Rng(state.rng.combat)`, which updates it in place. */
  rng: Record<RngStream, RngState>;
  turn: number;
  config: RunConfig;
  dungeon: DungeonGraph;
  floors: Record<FloorId, Floor>;
  /** The party's memory of each built floor, with the same keys as `floors`. */
  memory: Record<FloorId, FloorMemory>;
  entities: Record<EntityId, Entity>;
  /** Party members' entity ids, in party order. */
  party: EntityId[];
  nextEntityId: EntityId;
  /**
   * Each domain's slice, keyed by domain (`state.domains.combat`), built by `initDomains` from
   * the config. Domains keep their run-wide state here, never in new top-level fields.
   */
  domains: DomainStates;
}
