/**
 * The dungeon's shape and its floors (docs/ARCHITECTURE.md §3.6): a line of floor nodes `d1` … `dN`,
 * with a second branch (`d5b`) where a route fork offers one (ETH-297), each floor built the first
 * time someone reaches it, and the stairs that link them.
 *
 * Each floor's layout comes from its own RNG, derived from the run seed and the floor id
 * (`floorRngState`), never from a shared stream position. So the order in which floors are first
 * visited never changes any floor: `d3` of seed 7 is the same whether the party reaches it on
 * turn 500 or turn 5,000, and whatever was generated before it.
 */
import { clampRange, DIRS_8, Grid, Rng, seedState } from '../../core';
import type { Pos, RngState } from '../../core';
import { DUNGEON_OLD_DELVE, DUNGEONS, FLOOR_HALLS, FLOOR_TYPES, withForks } from '../../content';
import type { DungeonDef, DungeonEcology, DungeonEncounterProfile } from '../../content';
import { actorAt, addFloor, featureAt, getFloor } from '../entities';
import { parseFloorText } from '../floorText';
import type { FloorPlan } from '../floorText';
import { generateFloor } from '../gen/generate';
import type { FloorRisk } from '../gen/types';
import { capFountains, fountainCap } from './fountains';
import { configContracts, contractDef } from '../quests/contracts';
import { addBonusSection } from './sectionPlan';
import { altFloorIdAt, floorIdAt } from './floorIds';
import { addForkStairs } from './forkPlan';
import { routeFloorId } from './route';
import { floorBelowFork, routeTypeOn, withRouteType } from './routeTypes';
import { floorSpan, floorStratumDef, planStairsDown, rollStrata } from './stratum';
import { FLOOR_PLAN_HOOKS, STRATUM_BOSS_HOOKS } from '../registries';
import { isFirmGround } from '../state';
import type { DungeonGraph, Entity, Floor, FloorId, FloorNode, RunConfig, RunState, StratumSpan } from '../state';
import { floorRisk } from '../stats/omenEffects';
import { placeTraps } from '../traps/place';
import { placeSporeBeds } from '../sporeBeds';
import { runFlag } from '../stats/runModifiers';

/** How many floors a run's dungeon has when the config doesn't say (CLAUDE.md §2). */
export const DEFAULT_DEPTH = 10;

/** The dungeon variant used when `RunConfig.dungeonId` is omitted. */
export const DEFAULT_DUNGEON_ID = DUNGEON_OLD_DELVE.id;

/** Run-modifier flag (e.g. Cartographer upgrade) revealing rolled dungeon depth from turn 0. */
export const FLAG_REVEAL_DEPTH = 'floors.reveal_depth';

/** The deepest dungeon a config may ask for. */
export const MAX_DEPTH = 99;

/** The floor type every generated floor uses until floor variety arrives (M6). */
export const DEFAULT_FLOOR_TYPE = FLOOR_HALLS.id;

export { floorIdAt };

/** Which way a flight of stairs goes. */
export type StairsDir = 'up' | 'down';

function validateDepthNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > MAX_DEPTH) {
    throw new RangeError(`The dungeon ${label} must be a whole number from 1 to ${MAX_DEPTH}, got ${String(value)}`);
  }
  return value;
}

/** The dungeon variant a config points to (`DEFAULT_DUNGEON_ID` when omitted). Throws `RangeError` if unknown. */
export function configDungeon(config: RunConfig): DungeonDef {
  const id = config.dungeonId ?? DEFAULT_DUNGEON_ID;
  if (!DUNGEONS.has(id)) throw new RangeError(`Unknown dungeon id "${id}"`);
  return DUNGEONS.get(id);
}

/**
 * Validated `{ min, max }` floor bounds for a run config, resolving omitted fields against
 * `base` (default `configDungeon(config).depth`) via `clampRange`. Throws `RangeError` on invalid bounds or unknown `dungeonId`.
 */
export function configDepthRange(config: RunConfig, base: { min: number; max: number } = configDungeon(config).depth): { min: number; max: number } {
  const { depth } = config;
  if (depth === undefined) return clampRange(undefined, base, 1);
  if (typeof depth === 'number') {
    validateDepthNumber(depth, 'depth');
    return { min: depth, max: depth };
  }
  if (typeof depth !== 'object' || depth === null || Array.isArray(depth)) {
    throw new RangeError(`The dungeon depth must be a whole number or { min?, max? } from 1 to ${MAX_DEPTH}`);
  }
  if (depth.min !== undefined) validateDepthNumber(depth.min, 'depth.min');
  if (depth.max !== undefined) validateDepthNumber(depth.max, 'depth.max');
  if (depth.min !== undefined && depth.max !== undefined && depth.min > depth.max) {
    throw new RangeError(`The dungeon depth min (${depth.min}) must not be above max (${depth.max})`);
  }
  return clampRange(depth, base, 1);
}

/**
 * Deterministic rolled dungeon depth for `config` and `seed`: returns `min` directly when fixed,
 * else draws from `seedState(seed, 'dungeon/depth')` so Rematch (`ETH-084`) reproduces the exact
 * depth without shifting shared RNG streams.
 */
export function resolveRunDepth(config: RunConfig, seed: number): number {
  const { min, max } = configDepthRange(config);
  return min === max ? min : new Rng(seedState(seed, 'dungeon/depth')).int(min, max);
}

/** The maximum dungeon depth a config validates to (`configDepthRange(config).max`). */
export function configDepth(config: RunConfig): number {
  return configDepthRange(config).max;
}

/** The `DungeonDef` for an active run (`RunState`). */
export function runDungeon(state: RunState): DungeonDef {
  return configDungeon(state.config);
}

/**
 * The monster ecology on floor `floorId` (ETH-229): its stratum's, which replaces the dungeon's, else
 * the dungeon's own. `undefined` when neither sets one.
 */
export function floorEcology(state: RunState, floorId: FloorId): DungeonEcology | undefined {
  const stratum = floorStratumDef(state, floorId);
  const ecology = stratum?.ecology ?? runDungeon(state).ecology;
  // A placeholder stratum's Danger cap (ETH-230) rides on the ecology, so the pool, out-of-depth and surge code all see it.
  return stratum?.dangerCap === undefined ? ecology : { ...ecology, dangerCap: stratum.dangerCap };
}

/**
 * The encounter profile on floor `floorId` (ETH-230): its stratum's `encounters` merged field by field over the
 * dungeon's. The dungeon's own object when the stratum sets none, so nothing changes for a dungeon without overrides.
 */
export function floorEncounters(state: RunState, floorId: FloorId): DungeonEncounterProfile | undefined {
  const base = runDungeon(state).encounters;
  const own = floorStratumDef(state, floorId)?.encounters;
  return own === undefined ? base : { ...base, ...own };
}

/** The dungeon def as floor `floorId` sees it: its ecology and encounters swapped for the stratum's when the stratum sets them (ETH-229, ETH-230). */
export function floorDungeon(state: RunState, floorId: FloorId): DungeonDef {
  const dungeon = runDungeon(state);
  const ecology = floorEcology(state, floorId);
  const encounters = floorEncounters(state, floorId);
  return ecology === dungeon.ecology && encounters === dungeon.encounters ? dungeon : { ...dungeon, ecology: ecology as DungeonEcology, encounters: encounters as DungeonEncounterProfile };
}

/**
 * True for a run saved before strata existed (ETH-229): its dungeon declares strata but its graph has none,
 * so it was rolled in the old depth range.
 */
export function isLegacyGraph(state: RunState): boolean {
  return state.dungeon.strata.length === 0 && (runDungeon(state).strata?.length ?? 0) > 0;
}

/** The Old Delve's depth range before strata (ETH-229), which a migrated run was rolled in. */
export const LEGACY_OLD_DELVE_DEPTH = { min: 6, max: 10 } as const;

/**
 * The depth range a run is checked against and shows: for a migrated Old Delve run (`isLegacyGraph`) the
 * old 6-10 resolved against the config's own depth (so `depth: 7` is 7-7), else `configDepthRange`.
 */
export function runDepthRange(state: RunState): { min: number; max: number } {
  if (isLegacyGraph(state) && runDungeon(state).id === DUNGEON_OLD_DELVE.id) return configDepthRange(state.config, LEGACY_OLD_DELVE_DEPTH);
  return configDepthRange(state.config);
}

/** Effective Danger on floor `depth` (`1`-indexed) from the run's dungeon Danger curve. */
export function floorDanger(state: RunState, depth: number): number {
  const { start, perFloor } = runDungeon(state).danger;
  return start + (depth - 1) * perFloor;
}

/** True once the party has reached the bottom floor or carries `FLAG_REVEAL_DEPTH`. */
export function depthRevealed(state: RunState): boolean {
  return state.domains.floors.deepest >= dungeonDepth(state) || runFlag(state, FLAG_REVEAL_DEPTH);
}

/**
 * The dungeon graph for a run: `depth` floors in a line, `d1` at the top, plus a second branch over
 * the depths of each forked stratum. Every node exists from the start; only the floors themselves
 * are built lazily (`ensureFloor`).
 */
export function buildDungeon(depth: number, strata: StratumSpan[] = []): DungeonGraph {
  const nodes: Record<FloorId, FloorNode> = {};
  for (let d = 1; d <= depth; d++) {
    const id = floorIdAt(d);
    nodes[id] = { id, depth: d, up: d === 1 ? null : floorIdAt(d - 1), down: d === depth ? [] : [floorIdAt(d + 1)] };
  }
  for (const { alternate, from, to } of strata) {
    // A fork has a floor above it and a floor below it (`rollStrata`).
    const fork = nodes[floorIdAt(from - 1)];
    const rejoin = nodes[floorIdAt(to + 1)];
    if (alternate === undefined || fork === undefined || rejoin === undefined) continue;
    fork.down.push(altFloorIdAt(from));
    for (let d = from; d <= to; d++) {
      const id = altFloorIdAt(d);
      nodes[id] = { id, depth: d, up: d === from ? fork.id : altFloorIdAt(d - 1), down: [d === to ? rejoin.id : altFloorIdAt(d + 1)], alternate: true };
    }
    rejoin.upAlt = altFloorIdAt(to);
  }
  return { entry: floorIdAt(1), nodes, strata };
}

/** The node of `floorId`. Throws if the dungeon has no such floor. */
export function floorNode(state: RunState, floorId: FloorId): FloorNode {
  const node = state.dungeon.nodes[floorId];
  if (node === undefined) throw new Error(`Floor "${floorId}" is not in the dungeon graph`);
  return node;
}

/** The deepest floor's depth: how many floors a party walks on its way to the bottom. */
export function dungeonDepth(state: RunState): number {
  let depth = 0;
  for (const node of Object.values(state.dungeon.nodes)) if (node.depth > depth) depth = node.depth;
  return depth;
}

/** True if `floorId` has no stairs down: the bottom of the dungeon. */
export function isBottomFloor(state: RunState, floorId: FloorId): boolean {
  return floorNode(state, floorId).down.length === 0;
}

/**
 * The floor the stairs on `floorId` going `dir` lead to, or `null` for the up stairs of the first
 * floor, which lead out of the dungeon. Where the dungeon forks or rejoins, it is the floor on the
 * party's route.
 */
export function stairsTarget(state: RunState, floorId: FloorId, dir: StairsDir): FloorId | null {
  const node = floorNode(state, floorId);
  if (dir === 'up') return node.upAlt === undefined ? node.up : routeFloorId(state, node.depth - 1);
  return node.down.length > 1 ? routeFloorId(state, node.depth + 1) : (node.down[0] ?? null);
}

/**
 * The RNG state floor `floorId` is generated from: derived from the run seed and the floor id
 * alone, so a floor never depends on which floors were built before it.
 */
export function floorRngState(seed: number, floorId: FloorId): RngState {
  return seedState(seed, `dungeon/${floorId}`);
}

/**
 * The config's hand-built text for floor `floorId`, if it has one: the text given for that id, else,
 * on the main line, the one given for its depth.
 */
export function floorTextAt(state: RunState, floorId: FloorId): string[] | undefined {
  const { config } = state;
  const own = config.floorTextsById?.[floorId];
  if (own !== undefined) return own;
  const { depth, alternate } = floorNode(state, floorId);
  if (alternate === true) return undefined;
  return depth === 1 && config.floorText !== undefined ? config.floorText : config.floorTexts?.[depth - 1];
}

/**
 * The floor type (content id, `floor.halls`) floor `floorId` is generated from, or `null` for a
 * hand-built floor from the config's text. Changes nothing in `state`.
 */
export function floorTypeOf(state: RunState, floorId: FloorId): string | null {
  return floorTextAt(state, floorId) === undefined ? (floorStratumDef(state, floorId)?.floorType ?? runDungeon(state).floorType) : null;
}

/** The rolled strata for a new run of `config` and `seed` at `depth` floors (`rollStrata`). */
export function resolveRunStrata(config: RunConfig, seed: number, depth: number): StratumSpan[] {
  const dungeon = configDungeon(config);
  return rollStrata(config.forks === undefined ? dungeon : withForks(dungeon, config.forks), depth, seed);
}

/**
 * The RNG state the items placed on floor `floorId` are drawn from (ETH-061): like
 * `floorRngState`, from the seed and floor id alone, and separate from it, so loot changes never
 * move a wall.
 */
export function lootRngState(seed: number, floorId: FloorId): RngState {
  return seedState(seed, `loot/${floorId}`);
}

/**
 * `{ risk }` for `generateFloor` when an Omen changes how floors are built (ETH-186), or the route type of
 * the branch `floorId` is on (ETH-413), else nothing. Leave `floorId` out for what a route type stops at.
 */
function riskOption(state: RunState, floorId?: FloorId): { risk?: FloorRisk } {
  const type = floorId === undefined ? undefined : routeTypeOn(state, floorId);
  const below = type === undefined || floorId === undefined ? undefined : floorEcology(state, floorBelowFork(state, floorId));
  const risk = type === undefined ? floorRisk(state) : withRouteType(floorRisk(state), type, below);
  return risk === undefined ? {} : { risk };
}

/**
 * The plan for floor `floorId`, before it is built: the config's hand-built text for it
 * (`floorTextAt`), or a floor generated from the
 * floor type of its stratum or dungeon (`floorTypeOf`). The bottom floor never has stairs down, and fountains beyond
 * `RunConfig.maxFountains` are left out (`capFountains`), then a route fork adds its stairs and rubble
 * (`addForkStairs`) and every `FLOOR_PLAN_HOOKS` hook runs.
 * A generated floor may also get a sealed bonus section (`addBonusSection`).
 * Changes nothing in `state`.
 */
export function planFloor(state: RunState, floorId: FloorId): FloorPlan {
  const node = floorNode(state, floorId);
  const text = floorTextAt(state, floorId);
  const plan =
    text !== undefined
      ? parseFloorText(text)
      : generateFloor(FLOOR_TYPES.get(floorTypeOf(state, floorId) ?? DEFAULT_FLOOR_TYPE), new Rng(floorRngState(state.seed, floorId)), {
          depth: node.depth,
          danger: floorDanger(state, node.depth),
          dungeon: floorDungeon(state, floorId),
          ...riskOption(state, floorId),
          partySize: state.config.party.length,
          seed: state.seed,
          floorId,
          loot: new Rng(lootRngState(state.seed, floorId)),
        });
  if (node.down.length === 0) {
    plan.features = plan.features.filter((f) => !(f.feature.kind === 'stairs' && f.feature.dir === 'down'));
  }
  const { config } = state;
  capFountains(plan, fountainCap(state));
  // `RunConfig.monsters: false` (the combat domain's config) builds floors without creatures.
  if (config.monsters === false) delete plan.spawns;
  addForkStairs(state.seed, floorId, node, plan, text !== undefined);
  // Other domains' changes (ETH-024: a contract's relic on the bottom floor), in domain order.
  for (const hook of FLOOR_PLAN_HOOKS) hook.apply(state, floorId, plan);
  // The last floor of each stratum calls the mini-boss hooks (ETH-229, ETH-041), after the plan hooks so a
  // guardian can stand by the relic they placed; hand-built floors have none.
  const span = text === undefined ? floorSpan(state, floorId) : undefined;
  const stratum = span === undefined ? undefined : floorStratumDef(state, floorId);
  if (span !== undefined && stratum !== undefined && span.to === node.depth && state.config.monsters !== false) {
    const stairsDown = planStairsDown(plan);
    const goal = relicPos(state, plan);
    for (const hook of STRATUM_BOSS_HOOKS) {
      const report = (line: string): void => void (plan.notes ??= []).push(line);
      const ctx = { state, floorId, depth: node.depth, span, stratum, plan, stairsDown, goal, rng: new Rng(seedState(state.seed, `stratum/boss/${floorId}/${hook.id}`)), report };
      hook.apply(ctx);
    }
  }
  // Last of all (ETH-302), so the section fits round everything the floor already holds and changes none of it.
  addBonusSection(state, floorId, plan, (id) => floorTextAt(state, id) !== undefined, () => ({
    depth: node.depth,
    danger: floorDanger(state, node.depth),
    dungeon: floorDungeon(state, floorId),
    ...riskOption(state),
    partySize: state.config.party.length,
  }));
  // After everything else (ETH-046), so a trap lies on nothing already placed. Hand-built floors have none.
  const traps = text === undefined ? placeTraps(state, floorId, plan, node.depth, floorDanger(state, node.depth)) : [];
  if (traps.length > 0) plan.traps = traps;
  // And spore beds after the traps (ETH-325), for the same reason.
  if (stratum?.sporeShare !== undefined) placeSporeBeds(state, floorId, plan, stratum.sporeShare);
  return plan;
}

/** Where the plan holds a selected `recover` contract's relic item (ETH-024), if it does: what a mini-boss guards on a floor with no stairs down. */
function relicPos(state: RunState, plan: FloorPlan): Pos | undefined {
  const relics = new Set<string>();
  for (const id of configContracts(state.config)) {
    const { objective } = contractDef(id);
    if (objective.kind === 'recover') relics.add(objective.item);
  }
  return plan.items?.find((i) => relics.has(i.item.def))?.pos;
}

/**
 * Floor `floorId`, building it first if nobody has been there yet. Building is deterministic
 * from the seed and the floor id (`planFloor`), so the result never depends on when or in which
 * order floors are reached. The party's memory of a new floor starts empty.
 */
export function ensureFloor(state: RunState, floorId: FloorId): Floor {
  return state.floors[floorId] ?? addFloor(state, floorId, planFloor(state, floorId));
}

/** The stairs feature on a built floor going `dir`, if it has one (the first, in arrival order). */
export function stairsOn(state: RunState, floorId: FloorId, dir: StairsDir): Entity | undefined {
  for (const id of getFloor(state, floorId).entities) {
    const e = state.entities[id];
    if (e?.feature?.kind === 'stairs' && e.feature.dir === dir) return e;
  }
  return undefined;
}

/**
 * Where someone arriving on a built floor at or near `pos` is put: `pos` itself if no actor
 * stands there, else the nearest firm tile (breadth-first, `DIRS_8` order) with no actor and no
 * feature on it. `null` if the floor is full. `barred` names tiles the arriver may not take.
 */
export function arrivalTile(state: RunState, floorId: FloorId, pos: Pos, barred?: (tile: Pos) => boolean): Pos | null {
  const terrain = Grid.wrap(getFloor(state, floorId).terrain);
  if (isFirmGround(terrain.get(pos.x, pos.y)) && actorAt(state, floorId, pos) === undefined && barred?.(pos) !== true) return { x: pos.x, y: pos.y };
  const seen = new Grid(terrain.width, terrain.height, 'u8');
  seen.set(pos.x, pos.y, 1);
  const queue: Pos[] = [pos];
  // A for-of over an array also visits what is pushed during the loop.
  for (const p of queue) {
    for (const d of DIRS_8) {
      const x = p.x + d.x;
      const y = p.y + d.y;
      if (!terrain.inBounds(x, y) || seen.get(x, y) === 1 || !isFirmGround(terrain.get(x, y))) continue;
      seen.set(x, y, 1);
      const tile = { x, y };
      if (actorAt(state, floorId, tile) === undefined && featureAt(state, floorId, tile) === undefined && barred?.(tile) !== true) return tile;
      queue.push(tile);
    }
  }
  return null;
}

/**
 * The tile someone taking the stairs `dir` arrives on, on floor `to`: the linked stairs (the up
 * stairs when going down, the down stairs when going up), or for a hand-built floor without them
 * its first floor tile in row order. Builds `to` first if needed.
 */
export function arrivalStairs(state: RunState, to: FloorId, dir: StairsDir): Pos {
  ensureFloor(state, to);
  const linked = stairsOn(state, to, dir === 'down' ? 'up' : 'down');
  if (linked !== undefined) return linked.pos;
  const terrain = Grid.wrap(getFloor(state, to).terrain);
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) if (isFirmGround(terrain.get(x, y))) return { x, y };
  }
  throw new Error(`Floor "${to}" has no floor tile to arrive on`);
}
