/**
 * Spore beds (ETH-325): soft fungal floor in the strata that grow it. A step onto one is slow (`stepCost`), and
 * stepping on from firm ground makes anyone but its natives Drowsy. They are placed as the last step of `planFloor`,
 * on a stream of their own, so nothing already placed moves.
 */
import { STATUS_DROWSY } from '../content';
import { DIRS_8, Grid, Rng, seedState } from '../core';
import type { Pos } from '../core';
import { getFloor, isSporeNative } from './entities';
import type { Emit } from './events';
import type { FloorPlan } from './floorText';
import { shortestDryPath } from './gen/dryNetwork';
import { partyVisible } from './perception';
import { isWalkable, Terrain } from './state';
import type { Entity, FloorId, RunState } from './state';
import { applyStatus } from './stats/statuses';

export const DROWSY_TURNS = 3;
export const BED_PATCH_MIN = 4;
export const BED_PATCH_MAX = 10;
/** No bed this near (tiles) to stairs or a gate. */
export const BED_CLEARANCE = 2;
/** Patches tried before a floor settles for the beds it has. */
const ATTEMPTS = 400;

export function isBed(state: RunState, floorId: FloorId, pos: Pos): boolean {
  const terrain = Grid.wrap(getFloor(state, floorId).terrain);
  return terrain.inBounds(pos.x, pos.y) && terrain.get(pos.x, pos.y) === Terrain.SporeBed;
}

/**
 * Call after `entity` was moved from `from`, by its own step, a swap, a shove or a pull. Onto a bed from ground that
 * isn't one, it is Drowsy, unless it lives on beds. Going from bed to bed renews nothing.
 */
export function drowseOnBed(state: RunState, entity: Entity, emit: Emit, from: Pos): void {
  if (entity.actor === undefined || entity.actor.hp <= 0 || !isBed(state, entity.floor, entity.pos)) return;
  if (isBed(state, entity.floor, from) || isSporeNative(entity)) return;
  if (entity.actor.faction === 'party') emit({ type: 'sporeBedCrossed', actor: entity.id, floor: entity.floor, pos: { x: entity.pos.x, y: entity.pos.y } });
  const { width } = getFloor(state, entity.floor).terrain;
  const unseen = !state.party.includes(entity.id) && partyVisible(state, entity.floor).cells[entity.pos.y * width + entity.pos.x] !== 1;
  applyStatus(state, entity, STATUS_DROWSY.id, DROWSY_TURNS, emit, 1, true, undefined, undefined, false, unseen);
}

const gap = (a: Pos, b: Pos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * 1 on each tile a bed may go on: plain floor with nothing placed on or walking to it, clear of stairs and gates, and
 * off the firm route kept from the stairs up to each stairs down. `null` if such a route can't be found, in which case
 * the floor gets no beds.
 */
function bedGround(plan: FloorPlan): Uint8Array | null {
  const { terrain } = plan;
  const ground = new Uint8Array(terrain.width * terrain.height);
  const at = (p: Pos) => p.y * terrain.width + p.x;
  for (let i = 0; i < ground.length; i++) if (terrain.cells[i] === Terrain.Floor) ground[i] = 1;
  const taken = [
    ...plan.starts,
    ...plan.features.map((f) => f.pos),
    ...(plan.items ?? []).map((i) => i.pos),
    ...(plan.traps ?? []).map((t) => t.pos),
    ...(plan.spawns ?? []).flatMap((s) => [...(s.pos === undefined ? [] : [s.pos]), ...(s.monster?.patrol?.waypoints ?? [])]),
  ];
  for (const p of taken) ground[at(p)] = 0;
  const stairs = (dir: 'up' | 'down') => plan.features.filter((f) => f.feature.kind === 'stairs' && f.feature.dir === dir).map((f) => f.pos);
  const clear = plan.features.filter((f) => f.feature.kind === 'stairs' || f.feature.kind === 'gate').map((f) => f.pos);
  if (plan.section !== undefined) clear.push(plan.section.gate);
  for (let i = 0; i < ground.length; i++) {
    const tile = { x: i % terrain.width, y: Math.floor(i / terrain.width) };
    if (clear.some((c) => gap(c, tile) <= BED_CLEARANCE)) ground[i] = 0;
  }
  const up = stairs('up')[0] ?? plan.starts[0];
  if (up === undefined) return null;
  for (const down of stairs('down')) {
    const route = shortestDryPath(terrain, up, (x, y) => x === down.x && y === down.y);
    if (route === null) return null;
    for (const p of route) ground[at(p)] = 0;
  }
  return ground;
}

/**
 * Lays patches of `BED_PATCH_MIN` to `BED_PATCH_MAX` tiles, apart from one another, until about `share` of the floor's
 * open tiles are beds. Changes `plan.terrain` and nothing else.
 */
export function placeSporeBeds(state: RunState, floorId: FloorId, plan: FloorPlan, share: number): void {
  if (state.config.sporeBeds !== true) return;
  const ground = bedGround(plan);
  if (ground === null) return;
  const { terrain } = plan;
  const { width } = terrain;
  const rng = new Rng(seedState(state.seed, `spores/${floorId}`));
  let open = 0;
  for (const code of terrain.cells) if (isWalkable(code)) open++;
  let remaining = Math.round(share * open);
  const candidates: number[] = [];
  for (let i = 0; i < ground.length; i++) if (ground[i] === 1) candidates.push(i);

  const neighbors = (i: number): number[] => {
    const x = i % width;
    const y = (i - x) / width;
    return DIRS_8.filter((d) => terrain.inBounds(x + d.x, y + d.y)).map((d) => (y + d.y) * width + x + d.x);
  };
  // Never against an earlier patch, or two would read as one larger than the limit.
  const free = (i: number): boolean => ground[i] === 1 && terrain.cells[i] !== Terrain.SporeBed && neighbors(i).every((n) => terrain.cells[n] !== Terrain.SporeBed);

  for (let attempt = 0; attempt < ATTEMPTS && candidates.length > 0 && remaining >= BED_PATCH_MIN; attempt++) {
    const start = candidates[rng.int(0, candidates.length - 1)] as number;
    if (!free(start)) continue;
    const size = Math.min(rng.int(BED_PATCH_MIN, BED_PATCH_MAX), remaining);
    const patch = new Set([start]);
    const frontier = [start];
    while (patch.size < size && frontier.length > 0) {
      const pick = rng.int(0, frontier.length - 1);
      const options = neighbors(frontier[pick] as number).filter((i) => !patch.has(i) && free(i));
      if (options.length === 0) {
        frontier[pick] = frontier[frontier.length - 1] as number;
        frontier.pop();
        continue;
      }
      const next = options[rng.int(0, options.length - 1)] as number;
      patch.add(next);
      frontier.push(next);
    }
    // A nook too small for a patch gets none.
    if (patch.size < BED_PATCH_MIN) continue;
    for (const i of patch) terrain.cells[i] = Terrain.SporeBed;
    remaining -= patch.size;
  }
}
