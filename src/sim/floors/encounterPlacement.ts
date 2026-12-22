/**
 * Placing encounters (ETH-116): the `floors.encounters` floor plan hook puts down
 * `RunConfig.placedEncounters`, then every encounter def with a `placement`, on free tiles.
 * Fountains are not placed here: `gen.fountains` does that while floors are generated.
 *
 * Each floor draws from its own RNG (seed and floor id), so no other stream moves and the order
 * floors are built in changes nothing. A floor with nothing to place draws nothing.
 */
import { ENCOUNTERS } from '../../content';
import type { EncounterDef } from '../../content';
import { clampRange, clonePlain, DIRS_8, Rng, seedState } from '../../core';
import type { Pos, RngState } from '../../core';
import type { FloorPlanHook } from '../domain';
import type { FloorPlan } from '../floorText';
import { isWalkable, Terrain } from '../state';
import type { FloorId, RunState } from '../state';
import { floorNode } from './dungeon';
import { rollEncounterPart } from './encounters';
import { capFountains, configMaxFountains } from './fountains';

/** One encounter a config puts on a floor (ETH-116): a grave from the profile, a test's chest. */
export interface PlacedEncounterConfig {
  /** An `encounter.*` id. */
  encounter: string;
  /** The floor's depth, 1 for the first. */
  depth: number;
  /** Where; left out, a free floor tile picked from the floor's own RNG. */
  pos?: Pos;
  /** Uses, instead of the def's. */
  uses?: number;
  /** The placement table's results, instead of rolling them. */
  rolled?: string[];
  /** Plain data for the outcome to read, such as who lies in a grave. Secret until used. */
  data?: Record<string, unknown>;
}

export function encounterRngState(seed: number, floorId: FloorId): RngState {
  return seedState(seed, `encounters/${floorId}`);
}

/** Floor tiles with nothing on them, reachable from the way in, in row order. */
function freeTiles(plan: FloorPlan): Pos[] {
  const { terrain } = plan;
  const key = (p: Pos) => p.y * terrain.width + p.x;
  const taken = new Set(
    [...plan.features.map((f) => f.pos), ...(plan.spawns ?? []).map((s) => s.pos), ...(plan.items ?? []).map((i) => i.pos), ...plan.starts].map(key),
  );
  const entry = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up')?.pos ?? plan.starts[0];
  let reached: Set<number> | undefined;
  if (entry !== undefined) {
    reached = new Set([key(entry)]);
    const queue: Pos[] = [entry];
    // A for-of over an array also visits what is pushed during the loop.
    for (const p of queue) {
      for (const d of DIRS_8) {
        const next = { x: p.x + d.x, y: p.y + d.y };
        if (!terrain.inBounds(next.x, next.y) || reached.has(key(next)) || !isWalkable(terrain.get(next.x, next.y))) continue;
        reached.add(key(next));
        queue.push(next);
      }
    }
  }
  const out: Pos[] = [];
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      const k = key({ x, y });
      if (terrain.get(x, y) === Terrain.Floor && !taken.has(k) && reached?.has(k) !== false) out.push({ x, y });
    }
  }
  return out;
}

function eligible(def: EncounterDef, depth: number): boolean {
  if (def.placement === undefined) return false;
  const range = def.placement.depth;
  return depth >= (range?.min ?? 1) && depth <= (range?.max ?? Number.MAX_SAFE_INTEGER);
}

function place(state: RunState, floorId: FloorId, plan: FloorPlan): void {
  const { depth } = floorNode(state, floorId);
  const placed = (state.config.placedEncounters ?? []).filter((p) => p.depth === depth);
  const rolled = ENCOUNTERS.all().filter((def) => eligible(def, depth));
  if (placed.length === 0 && rolled.length === 0) return;
  const rng = new Rng(encounterRngState(state.seed, floorId));
  const add = (def: EncounterDef, pos: Pos, given: { uses?: number; rolled?: string[]; data?: Record<string, unknown> } = {}) => {
    const part = rollEncounterPart(def, rng, given);
    if (given.data !== undefined) part.data = clonePlain(given.data);
    plan.features.push({ def: def.feature, pos: { x: pos.x, y: pos.y }, feature: part });
  };
  for (const p of placed) {
    if (!ENCOUNTERS.has(p.encounter)) throw new RangeError(`placedEncounters: unknown encounter "${p.encounter}"`);
    let pos: Pos;
    const at = p.pos;
    if (at === undefined) {
      const free = freeTiles(plan);
      if (free.length === 0) continue;
      pos = rng.pick(free);
    } else if (plan.terrain.get(at.x, at.y) !== Terrain.Floor || plan.features.some((f) => f.pos.x === at.x && f.pos.y === at.y)) {
      throw new RangeError(`placedEncounters: (${at.x}, ${at.y}) on floor ${depth} is not a free floor tile`);
    } else {
      pos = at;
    }
    add(ENCOUNTERS.get(p.encounter), pos, p);
  }
  for (const def of rolled) {
    const chance = def.placement?.chance ?? 1;
    if (!rng.chance(chance)) continue;
    const count = clampRange(def.placement?.count, { min: 1, max: 1 });
    for (let n = rng.int(count.min, count.max); n > 0; n--) {
      const free = freeTiles(plan);
      if (free.length === 0) break;
      add(def, rng.pick(free));
    }
  }
  // Fountains placed here count against the cap too.
  capFountains(plan, configMaxFountains(state.config.maxFountains));
}

export const ENCOUNTER_PLAN_HOOK: FloorPlanHook = { id: 'floors.encounters', apply: place };
