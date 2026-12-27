/**
 * Goal maps (docs/ARCHITECTURE.md §2.5): Dijkstra distance maps over a floor.
 *
 * A goal map gives every tile its cost to reach the nearest goal. Stepping "downhill" approaches
 * the goals; stepping downhill on a flee map (`buildFleeMap`) gets away from them without
 * running into a dead end. One tool serves exploring, fleeing, stairs, regrouping and chase.
 *
 * Maps are built over a `PathGrid`: what each tile costs to enter and which tiles are doorways.
 * The step rules match the move action's `stepBlocker` (a test checks every step of several
 * floors against it), so the AI never plans a path it can't walk. Creatures are not obstacles
 * here, as in `stepBlocker`; the caller deals with someone standing in the way.
 */
import { DIRS_8, Grid } from '../core';
import type { Pos } from '../core';
import { getEntity, getFloor } from './entities';
import { getMemory, knownCells, knownFeatures } from './perception';
import { Terrain } from './state';
import type { FloorId, RunState } from './state';

/** The distance of a tile no goal can be reached from. Larger than any real distance. */
export const UNREACHABLE = 0x7fff_ffff;

/** The cost of one step onto an open tile, orthogonal or diagonal (the move action's cost / 100). */
export const STEP_COST = 1;

/**
 * What goal maps charge for a step into deep water (ETH-249), against 1 for dry floor. More than the
 * real cost (twice a dry step) so routes prefer dry ground: a wade wins only when the dry way is
 * more than 2 steps longer per water tile. Swimmers pay 1.
 */
export const WATER_PATH_COST = 3;

/**
 * What goal maps charge for a step onto a fire vent (ETH-311): so much that any reasonable way round wins, while a
 * vent is still crossed when there is no other. A firewalker pays a plain step.
 */
export const VENT_PATH_COST = 40;

/** What someone fleeing is charged instead: a vent is one more thing in the way (`fleeingGrid`). */
export const VENT_FLEE_COST = WATER_PATH_COST;

/** A suggested `closedDoorCost`: one turn to open the door and one to step through it. */
export const OPEN_DOOR_COST = 2;

/**
 * How far a flee map scales the distances it is built from. Below -1, so a tile a little closer
 * to the threat but in open ground beats a dead end slightly further away. The value Brogue's
 * "safety map" made popular.
 */
export const FLEE_FACTOR = -1.2;

// Local copies for the hot loops: imported bindings can cost a getter call per use under some
// module runners (vitest's, for one), which skews benchmarks.
const DIRS = DIRS_8;
const FLOOR = Terrain.Floor;
const WATER = Terrain.DeepWater;
const VENT = Terrain.FireVent;
const BED = Terrain.SporeBed;

/**
 * What pathing needs to know about a floor. Indexes are tile indexes (`y * width + x`).
 * Build one with `floorPathGrid` or `memoryPathGrid`, or by hand; callers may raise costs
 * afterwards (for example around a monster) before building a map.
 */
export interface PathGrid {
  readonly width: number;
  readonly height: number;
  /** What it costs to step onto each tile, at least 1, or 0 if the tile can't be entered. */
  readonly cost: Uint16Array;
  /** 1 on doorways (a door, open or closed), which can only be entered or left orthogonally. */
  readonly doorway: Uint8Array;
  /**
   * 1 on slow ground: deep water charged `WATER_PATH_COST` (not for a swimmer) and spore beds charged the same
   * (not for one of their natives, ETH-325); absent when the grid has none. Lets `buildThreatFleeMap` measure
   * threat distance as a plain step count.
   */
  readonly water?: Uint8Array;
  /** 1 on fire vents charged `VENT_PATH_COST`; absent when the grid has none (or for a firewalker). */
  readonly vents?: Uint8Array;
  /** 1 on traps the party knows of (ETH-046), charged `VENT_PATH_COST` like a vent; absent when there are none. */
  readonly traps?: Uint8Array;
}

/** The passability rule for building a `PathGrid`. */
export interface Passability {
  /**
   * What it costs to step onto a closed door, which the walker opens on the way, or `null` if
   * closed doors block. Defaults to `null`, as for the move action. `OPEN_DOOR_COST` is the
   * usual choice for an actor that can open doors.
   */
  readonly closedDoorCost?: number | null;
  /** A keeper can path through its own willow curtain. */
  readonly sheltered?: boolean;
  /** True for a swimmer: deep water costs it a plain step (`STEP_COST`) instead of `WATER_PATH_COST`. */
  readonly swimmer?: boolean;
  /** True for one of the Fungi or Mossfolk: a spore bed costs it a plain step instead of `WATER_PATH_COST` (ETH-325). */
  readonly sporeNative?: boolean;
  /** True for a firewalker: a fire vent costs it a plain step instead of `VENT_PATH_COST` (ETH-311). */
  readonly firewalker?: boolean;
}

/** A `PathGrid` with `water` and `vents` left out when there are none. */
function pathGrid(width: number, height: number, cost: Uint16Array, doorway: Uint8Array, water?: Uint8Array, vents?: Uint8Array, traps?: Uint8Array): PathGrid {
  return { width, height, cost, doorway, ...(water === undefined ? {} : { water }), ...(vents === undefined ? {} : { vents }), ...(traps === undefined ? {} : { traps }) };
}

/** The cost to put on closed doors in `PathGrid.cost`: 0 (blocked) for `null`. */
function closedDoorCost(passability: Passability): number {
  const cost = passability.closedDoorCost ?? null;
  if (cost === null) return 0;
  if (!Number.isInteger(cost) || cost < 1 || cost > 0xffff) {
    throw new RangeError(`closedDoorCost must be null or a whole number from 1 to 65535, got ${cost}`);
  }
  return cost;
}

/**
 * The floor as it really is, for actors that know it (monsters on their home floor, tests). The
 * clearing behind a curtain can't be entered on it (ETH-305); the curtain's own tile can, so a
 * monster still heads for someone standing there (`stepBlocker` keeps it off the tile).
 * Adventurers path over what the party knows instead: `memoryPathGrid`.
 */
export function floorPathGrid(state: RunState, floorId: FloorId, passability: Passability = {}): PathGrid {
  const floor = getFloor(state, floorId);
  const { width, height, cells } = floor.terrain;
  const doorCost = closedDoorCost(passability);
  const cost = new Uint16Array(width * height);
  const doorway = new Uint8Array(width * height);
  const wade = passability.swimmer === true ? STEP_COST : WATER_PATH_COST;
  const sink = passability.sporeNative === true ? STEP_COST : WATER_PATH_COST;
  let water: Uint8Array | undefined;
  const scorch = passability.firewalker === true ? STEP_COST : VENT_PATH_COST;
  let vents: Uint8Array | undefined;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === FLOOR) cost[i] = STEP_COST;
    else if (cells[i] === WATER) {
      cost[i] = wade;
      if (wade !== STEP_COST) (water ??= new Uint8Array(width * height))[i] = 1;
    } else if (cells[i] === BED) {
      cost[i] = sink;
      if (sink !== STEP_COST) (water ??= new Uint8Array(width * height))[i] = 1;
    } else if (cells[i] === VENT) {
      cost[i] = scorch;
      if (scorch !== STEP_COST) (vents ??= new Uint8Array(width * height))[i] = 1;
    }
  }
  for (const id of floor.entities) {
    const { pos, feature } = getEntity(state, id);
    if (feature?.kind === 'curtain') {
      const { x, y, w, h } = feature.inside;
      if (passability.sheltered !== true) {
        for (let row = y; row < y + h; row++) cost.fill(0, row * width + x, row * width + x + w);
      }
      doorway[pos.y * width + pos.x] = 1;
    }
    if (feature?.kind !== 'door') continue;
    const i = pos.y * width + pos.x;
    doorway[i] = 1;
    if (!feature.open && cost[i] !== 0) cost[i] = doorCost;
  }
  return pathGrid(width, height, cost, doorway, water, vents);
}

/**
 * The floor as the party remembers it (docs/ARCHITECTURE.md §3.7): tiles nobody has seen can't
 * be entered, and doors are open or closed as last seen. This is what adventurers path over, so
 * they never use knowledge they don't have.
 */
export function memoryPathGrid(state: RunState, floorId: FloorId, passability: Passability = {}): PathGrid {
  const memory = getMemory(state, floorId);
  const { width, height } = memory.terrain;
  // What the party has seen, plus a survey's map of the floor if it has one (ETH-307).
  const cells = knownCells(memory);
  const doorCost = closedDoorCost(passability);
  const cost = new Uint16Array(width * height);
  const doorway = new Uint8Array(width * height);
  const wade = passability.swimmer === true ? STEP_COST : WATER_PATH_COST;
  const sink = passability.sporeNative === true ? STEP_COST : WATER_PATH_COST;
  let water: Uint8Array | undefined;
  const scorch = passability.firewalker === true ? STEP_COST : VENT_PATH_COST;
  let vents: Uint8Array | undefined;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === FLOOR + 1) cost[i] = STEP_COST;
    else if (cells[i] === WATER + 1) {
      cost[i] = wade;
      if (wade !== STEP_COST) (water ??= new Uint8Array(width * height))[i] = 1;
    } else if (cells[i] === BED + 1) {
      cost[i] = sink;
      if (sink !== STEP_COST) (water ??= new Uint8Array(width * height))[i] = 1;
    } else if (cells[i] === VENT + 1) {
      cost[i] = scorch;
      if (scorch !== STEP_COST) (vents ??= new Uint8Array(width * height))[i] = 1;
    }
  }
  let traps: Uint8Array | undefined;
  for (const [key, { feature }] of Object.entries(knownFeatures(memory))) {
    if (feature.kind === 'curtain') doorway[Number(key)] = 1;
    // A known trap is priced as a vent is (ETH-046): any reasonable way round wins. A firewalker is no surer of foot.
    if (feature.kind === 'trap' && !feature.spent && cost[Number(key)] !== 0) {
      cost[Number(key)] = VENT_PATH_COST;
      (traps ??= new Uint8Array(width * height))[Number(key)] = 1;
    }
    if (feature.kind !== 'door') continue;
    const i = Number(key);
    doorway[i] = 1;
    if (!feature.open && cost[i] !== 0) cost[i] = doorCost;
  }
  return pathGrid(width, height, cost, doorway, water, vents, traps);
}

/**
 * True if the path grid allows a step from tile `(x, y)` in direction `dir` (one of `DIRS_8`):
 * the target is inside the grid and can be entered, and a diagonal step neither enters nor
 * leaves a doorway. Like `stepBlocker`, it doesn't ask whether the starting tile can be entered.
 */
export function canStep(paths: PathGrid, x: number, y: number, dir: Pos): boolean {
  const nx = x + dir.x;
  const ny = y + dir.y;
  if (nx < 0 || ny < 0 || nx >= paths.width || ny >= paths.height) return false;
  const to = ny * paths.width + nx;
  if (paths.cost[to] === 0) return false;
  return dir.x === 0 || dir.y === 0 || (paths.doorway[to] === 0 && paths.doorway[y * paths.width + x] === 0);
}

// ---------------------------------------------------------------------------------------------
// Building maps

/**
 * The cost from every tile to the nearest of `goals`, as an `i32` grid; `UNREACHABLE` where no
 * goal can be reached, including every tile that can't be entered. Each goal is 0. A goal on a
 * tile that can't be entered is reached by nothing but itself. Throws on a goal outside the grid.
 */
export function buildGoalMap(paths: PathGrid, goals: readonly Pos[]): Grid {
  const map = new Grid(paths.width, paths.height, 'i32', UNREACHABLE);
  for (const { x, y } of goals) map.set(x, y, 0);
  relax(paths, map.cells as Int32Array);
  return map;
}

/**
 * A map for getting away from the goals of `toward`: step downhill on it to flee. Every tile
 * that reaches a goal starts at its distance times `factor` (negative), then the map is relaxed
 * again, so a tile next to open ground beats the far end of a dead end. Plain "uphill" stepping
 * on `toward` corners the walker instead.
 */
export function buildFleeMap(paths: PathGrid, toward: Grid, factor = FLEE_FACTOR): Grid {
  if (toward.width !== paths.width || toward.height !== paths.height) {
    throw new RangeError('buildFleeMap: the goal map and the path grid are different sizes');
  }
  if (!(factor < 0) || !Number.isFinite(factor)) throw new RangeError(`flee factor must be negative, got ${factor}`);
  const map = new Grid(paths.width, paths.height, 'i32', UNREACHABLE);
  const cells = map.cells as Int32Array;
  for (let i = 0; i < cells.length; i++) {
    const d = toward.cells[i] as number;
    if (d !== UNREACHABLE && paths.cost[i] !== 0) cells[i] = Math.round(d * factor);
  }
  relax(paths, cells);
  return map;
}

/**
 * A flee map away from `dangers`, for a runner pathing over `paths`. Threat distance is a plain
 * step count (deep water costs the same as floor), so the map doesn't reward wading; the flee
 * relaxation still charges the runner's own wade cost, so a dry escape beats a wet one. Fire vents
 * count as plain steps of threat distance too.
 * `threatPaths` is the grid the distance is measured over (default: `paths`). Without water on
 * the grid this is exactly `buildFleeMap(paths, buildGoalMap(threatPaths, dangers))`.
 */
export function buildThreatFleeMap(paths: PathGrid, dangers: readonly Pos[], threatPaths: PathGrid = paths): Grid {
  return buildFleeMap(paths, buildGoalMap(uniformWaterGrid(threatPaths), dangers));
}

/**
 * `paths` for someone running for their life: a fire vent costs `VENT_FLEE_COST`, so it is crossed when that is the
 * better way out. Use it for the flee map and for stepping along it. Without vents it is `paths` itself.
 */
export function fleeingGrid(paths: PathGrid): PathGrid {
  const { vents, traps } = paths;
  if (vents === undefined && traps === undefined) return paths;
  const cost = Uint16Array.from(paths.cost);
  for (let i = 0; i < cost.length; i++) {
    if ((vents?.[i] === 1 || traps?.[i] === 1) && cost[i] !== 0) cost[i] = Math.max(STEP_COST, (cost[i] as number) - (VENT_PATH_COST - VENT_FLEE_COST));
  }
  return { ...paths, cost };
}

/** `paths` with its fire vents shut: for someone who would not live through them. */
export function ventsClosed(paths: PathGrid): PathGrid {
  const { vents } = paths;
  if (vents === undefined) return paths;
  const cost = Uint16Array.from(paths.cost);
  for (let i = 0; i < cost.length; i++) if (vents[i] === 1) cost[i] = 0;
  return { ...paths, cost };
}

/** `paths` with known traps shut (ETH-046): for a step nothing calls for, such as backing away. */
export function trapsClosed(paths: PathGrid): PathGrid {
  const { traps } = paths;
  if (traps === undefined) return paths;
  const cost = Uint16Array.from(paths.cost);
  for (let i = 0; i < cost.length; i++) if (traps[i] === 1) cost[i] = 0;
  return { ...paths, cost };
}

/** `paths` with slow ground, fire vents and known traps charged as plain steps (other raised costs are kept). */
function uniformWaterGrid(paths: PathGrid): PathGrid {
  const { water, vents, traps } = paths;
  if (water === undefined && vents === undefined && traps === undefined) return paths;
  const cost = Uint16Array.from(paths.cost);
  for (let i = 0; i < cost.length; i++) {
    if (cost[i] === 0) continue;
    if (water?.[i] === 1) cost[i] = Math.max(STEP_COST, (cost[i] as number) - (WATER_PATH_COST - STEP_COST));
    if (vents?.[i] === 1 || traps?.[i] === 1) cost[i] = Math.max(STEP_COST, (cost[i] as number) - (VENT_PATH_COST - STEP_COST));
  }
  return { width: paths.width, height: paths.height, cost, doorway: paths.doorway };
}

/**
 * The most a single step may cost, and the most the starting values may span beyond four per
 * tile, before `relax` uses the heap: past these, mostly empty buckets would cost more than
 * they save.
 */
const MAX_BUCKET_COST = 256;
const MAX_SEED_SPAN = 1024;

// Scratch for `relax`, reused between calls (it calls nothing that could re-enter it). One linked
// list of tiles per distance, counted from the smallest starting value; `heads` is -1 throughout
// between calls.
let heads = new Int32Array(1024).fill(-1);
let entryTile = new Int32Array(1024);
let entryNext = new Int32Array(1024);
let entries = 0;
/** The highest bucket filled in this call. */
let last = 0;

function enqueue(bucket: number, tile: number): void {
  if (bucket >= heads.length) {
    const grown = new Int32Array(Math.max(bucket + 1, heads.length * 2)).fill(-1);
    grown.set(heads);
    heads = grown;
  }
  if (entries === entryTile.length) {
    const tiles = new Int32Array(entries * 2);
    const next = new Int32Array(entries * 2);
    tiles.set(entryTile);
    next.set(entryNext);
    entryTile = tiles;
    entryNext = next;
  }
  entryTile[entries] = tile;
  entryNext[entries] = heads[bucket] as number;
  heads[bucket] = entries++;
  if (bucket > last) last = bucket;
}

/**
 * Dijkstra from every tile that already has a value: lowers each tile that can be entered to
 * the cheapest of its own value and (a neighbor's value + the cost of stepping onto that
 * neighbor). The result doesn't depend on the order tiles are taken from the queue.
 *
 * The queue is a bucket per distance (ETH-352): every step costs at least 1, so a tile is only
 * ever added past the bucket being emptied. Extreme costs or starting values use a binary heap.
 */
function relax(paths: PathGrid, dist: Int32Array): void {
  const { width, height, cost, doorway } = paths;
  const tiles = dist.length;
  let min = UNREACHABLE;
  let max = -UNREACHABLE;
  let maxCost = 0;
  for (let i = 0; i < tiles; i++) {
    const c = cost[i] as number;
    if (c > maxCost) maxCost = c;
    const d = dist[i] as number;
    if (d === UNREACHABLE) continue;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  if (min === UNREACHABLE) return; // no starting tile
  if (maxCost > MAX_BUCKET_COST || max - min > 4 * tiles + MAX_SEED_SPAN) {
    relaxHeap(paths, dist);
    return;
  }

  entries = 0;
  last = 0;
  for (let i = 0; i < tiles; i++) {
    const d = dist[i] as number;
    if (d !== UNREACHABLE) enqueue(d - min, i);
  }

  // Neighbor offsets in `DIRS_8` order: the four straight ones, then the diagonals.
  const north = -width;
  const south = width;
  for (let bucket = 0; bucket <= last; bucket++) {
    let entry = heads[bucket] as number;
    if (entry === -1) continue;
    heads[bucket] = -1;
    const db = min + bucket;
    for (; entry !== -1; entry = entryNext[entry] as number) {
      const b = entryTile[entry] as number;
      if (dist[b] !== db) continue; // a stale entry: b was lowered after this was queued
      const stepOn = cost[b] as number;
      if (stepOn === 0) continue; // nothing can step onto b
      const da = db + stepOn;
      const bx = b % width;
      const by = (b - bx) / width;
      // Each `a` is a tile that steps onto `b`; no step is diagonal into or out of a doorway.
      if (bx > 0 && by > 0 && bx < width - 1 && by < height - 1) {
        lower(cost, dist, b + north, da, da - min);
        lower(cost, dist, b + 1, da, da - min);
        lower(cost, dist, b + south, da, da - min);
        lower(cost, dist, b - 1, da, da - min);
        if (doorway[b] === 1) continue;
        if (doorway[b + north + 1] !== 1) lower(cost, dist, b + north + 1, da, da - min);
        if (doorway[b + south + 1] !== 1) lower(cost, dist, b + south + 1, da, da - min);
        if (doorway[b + south - 1] !== 1) lower(cost, dist, b + south - 1, da, da - min);
        if (doorway[b + north - 1] !== 1) lower(cost, dist, b + north - 1, da, da - min);
        continue;
      }
      for (const d of DIRS) {
        const ax = bx + d.x;
        const ay = by + d.y;
        if (ax < 0 || ay < 0 || ax >= width || ay >= height) continue;
        const a = ay * width + ax;
        if (d.x !== 0 && d.y !== 0 && (doorway[b] === 1 || doorway[a] === 1)) continue;
        lower(cost, dist, a, da, da - min);
      }
    }
  }
}

/** Gives `a`, if it can be entered, the value `da` when that is lower, and queues it. */
function lower(cost: Uint16Array, dist: Int32Array, a: number, da: number, bucket: number): void {
  if (cost[a] !== 0 && da < (dist[a] as number)) {
    dist[a] = da;
    enqueue(bucket, a);
  }
}

/** `relax` with a binary heap, for costs or starting values too spread out for buckets. */
function relaxHeap(paths: PathGrid, dist: Int32Array): void {
  const { width, height, cost, doorway } = paths;
  const queue = new TileQueue(dist.length);
  dist.forEach((d, i) => {
    if (d !== UNREACHABLE) queue.push(d, i);
  });
  for (;;) {
    const b = queue.pop();
    if (b === -1) break;
    const db = dist[b] as number;
    if (queue.key !== db) continue; // a stale entry: b was lowered after this was queued
    const stepOn = cost[b] as number;
    if (stepOn === 0) continue; // nothing can step onto b
    const bx = b % width;
    const by = (b - bx) / width;
    const bDoor = doorway[b] === 1;
    // Each `a` is a tile that steps onto `b` by `-d`.
    for (const d of DIRS) {
      const ax = bx + d.x;
      const ay = by + d.y;
      if (ax < 0 || ay < 0 || ax >= width || ay >= height) continue;
      const a = ay * width + ax;
      if (cost[a] === 0) continue;
      if (d.x !== 0 && d.y !== 0 && (bDoor || doorway[a] === 1)) continue;
      const da = db + stepOn;
      if (da < (dist[a] as number)) {
        dist[a] = da;
        queue.push(da, a);
      }
    }
  }
}

/**
 * A binary min-heap of tiles keyed by distance, ties broken by tile index. Entries are never
 * removed early; `relax` skips the stale ones.
 */
class TileQueue {
  private keys: Float64Array;
  private size = 0;
  /** The key of the tile `pop` last returned. */
  key = 0;
  private readonly tiles: number;

  constructor(tiles: number) {
    this.tiles = tiles;
    this.keys = new Float64Array(Math.max(16, tiles));
  }

  /** Distances and indexes pack into one number, exact while |distance| * tiles < 2^53. */
  push(distance: number, tile: number): void {
    if (this.size === this.keys.length) {
      const grown = new Float64Array(this.size * 2);
      grown.set(this.keys);
      this.keys = grown;
    }
    const k = distance * this.tiles + tile;
    const keys = this.keys;
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const pk = keys[parent] as number;
      if (pk <= k) break;
      keys[i] = pk;
      i = parent;
    }
    keys[i] = k;
  }

  /** The tile with the smallest key (setting `key`), or -1 if the queue is empty. */
  pop(): number {
    if (this.size === 0) return -1;
    const keys = this.keys;
    const top = keys[0] as number;
    const last = keys[--this.size] as number;
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      if (left >= this.size) break;
      const right = left + 1;
      const child = right < this.size && (keys[right] as number) < (keys[left] as number) ? right : left;
      if ((keys[child] as number) >= last) break;
      keys[i] = keys[child] as number;
      i = child;
    }
    keys[i] = last;
    const tile = ((top % this.tiles) + this.tiles) % this.tiles;
    this.key = (top - tile) / this.tiles;
    return tile;
  }
}

// ---------------------------------------------------------------------------------------------
// Following maps

/**
 * The step (one of `DIRS_8`) to take from `from` to follow `map` downhill, or `null` if there is
 * none: `from` is a goal, can't reach one, or is out of the grid.
 *
 * The step chosen is on a cheapest route: it minimizes the neighbor's value plus the cost of
 * stepping onto it, and the neighbor is always lower than `from`. Ties go to the first step in
 * `DIRS_8` order, so straight steps beat diagonal ones and the choice is deterministic.
 */
export function stepToward(paths: PathGrid, map: Grid, from: Pos): Pos | null {
  if (!map.inBounds(from.x, from.y)) return null;
  const { width, cost } = paths;
  const here = map.cells[from.y * width + from.x] as number;
  if (here === UNREACHABLE) return null;
  let best: Pos | null = null;
  let bestTotal = UNREACHABLE;
  for (const d of DIRS) {
    if (!canStep(paths, from.x, from.y, d)) continue;
    const n = (from.y + d.y) * width + from.x + d.x;
    const value = map.cells[n] as number;
    if (value === UNREACHABLE || value >= here) continue;
    const total = value + (cost[n] as number);
    if (total < bestTotal) {
      bestTotal = total;
      best = d;
    }
  }
  return best === null ? null : { x: best.x, y: best.y };
}

/**
 * The tiles visited by following `map` downhill from `from` with `stepToward`, not including
 * `from`, for at most `maxSteps` steps. Empty if no step can be taken. For previews and tests;
 * the AI takes one step per turn and looks again.
 */
export function pathAlong(paths: PathGrid, map: Grid, from: Pos, maxSteps = paths.width * paths.height): Pos[] {
  const path: Pos[] = [];
  let at = from;
  while (path.length < maxSteps) {
    const d = stepToward(paths, map, at);
    if (d === null) break;
    at = { x: at.x + d.x, y: at.y + d.y };
    path.push(at);
  }
  return path;
}

/**
 * The turns to print for a walk that costs `cost` over `paths`. A vent's price is a deterrent and no measure of time, so
 * a route across one is counted in steps.
 */
export function turnsTo(paths: PathGrid, map: Grid, from: Pos, cost: number): number {
  const { vents, traps } = paths;
  if (vents === undefined && traps === undefined) return cost;
  const path = pathAlong(paths, map, from);
  return path.some((p) => vents?.[p.y * paths.width + p.x] === 1 || traps?.[p.y * paths.width + p.x] === 1) ? path.length : cost;
}
