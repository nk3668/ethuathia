/**
 * The stairs a route fork adds to a floor's plan (ETH-297): the second staircase down on a fork
 * floor, and the rubble beside the stairs up on the floor where the two branches rejoin.
 */
import { DIRS_8, Rng, seedState } from '../../core';
import type { Grid, Pos } from '../../core';
import { FEATURE_COLLAPSED_STAIRS } from '../../content';
import type { FloorPlan } from '../floorText';
import { computeFov } from '../fov';
import { detectFloorRooms, inRoom } from '../gen/roomGeometry';
import { DEFS, isWalkable, Terrain } from '../state';
import type { FloorId, FloorNode } from '../state';

/** The second staircase stands this many steps from the first: in one room, a few steps apart. */
const MIN_STEPS = 2;
const MAX_STEPS = 4;

/** True for a tile of `plan` with nothing on it. A patrol's waypoints count: none may lie on stairs. */
function isFree(plan: FloorPlan): (p: Pos) => boolean {
  const key = (p: Pos) => p.y * plan.terrain.width + p.x;
  const spawns = plan.spawns ?? [];
  const waypoints = spawns.flatMap((s) => s.monster?.patrol?.waypoints ?? []);
  const taken = new Set([...plan.features.map((f) => f.pos), ...plan.starts, ...(plan.items ?? []).map((i) => i.pos), ...spawns.map((s) => s.pos), ...waypoints].map(key));
  return (p) => plan.terrain.get(p.x, p.y) === Terrain.Floor && !taken.has(key(p));
}

/** The tiles that can be walked to from `from`, nearest first, each with its steps. `stop` keeps the walk out of a tile. */
function walk(terrain: Grid, from: Pos, stop: (p: Pos) => boolean): { pos: Pos; steps: number }[] {
  const seen = new Set([from.y * terrain.width + from.x]);
  const out = [{ pos: from, steps: 0 }];
  // A for-of over an array also visits what is pushed during the loop.
  for (const { pos, steps } of out) {
    for (const d of DIRS_8) {
      const next = { x: pos.x + d.x, y: pos.y + d.y };
      const key = next.y * terrain.width + next.x;
      if (!terrain.inBounds(next.x, next.y) || seen.has(key) || !isWalkable(terrain.get(next.x, next.y)) || stop(next)) continue;
      seen.add(key);
      out.push({ pos: next, steps: steps + 1 });
    }
  }
  return out;
}

/**
 * Where to put a staircase beside the one at `from`: a free dry tile of the same room, 2 to 4 steps
 * away and in plain sight of it, else the nearest free dry tile that can be walked to.
 */
export function besideStairs(plan: FloorPlan, from: Pos, rng: Rng): Pos {
  const { terrain } = plan;
  const free = isFree(plan);
  const doors = new Set(plan.features.filter((f) => f.feature.kind === 'door').map((f) => f.pos.y * terrain.width + f.pos.x));
  const isDoor = (p: Pos) => doors.has(p.y * terrain.width + p.x);
  const inSight = new Set(
    computeFov({
      width: terrain.width,
      height: terrain.height,
      origin: from,
      radius: MAX_STEPS,
      blocksSight: (x, y) => terrain.get(x, y) === Terrain.Wall || isDoor({ x, y }),
    }),
  );
  const rooms = detectFloorRooms(terrain).filter((r) => inRoom(from, r));
  const near = walk(terrain, from, isDoor)
    .filter(
      ({ pos, steps }) =>
        steps >= MIN_STEPS &&
        steps <= MAX_STEPS &&
        free(pos) &&
        inSight.has(pos.y * terrain.width + pos.x) &&
        (rooms.length === 0 || rooms.some((r) => inRoom(pos, r))),
    )
    .map((t) => t.pos);
  if (near.length > 0) return rng.pick(near);
  const nearest = walk(terrain, from, () => false).find(({ pos }) => free(pos));
  if (nearest === undefined) throw new Error('No free tile for a second staircase');
  return nearest.pos;
}

/**
 * Lays the fork's stairs on `plan`, before anything else is put on the floor, each from a stream of
 * its own. On a fork floor the stairs down get the floor they lead to; a hand-built floor names
 * both with two `>`. Where two branches rejoin, rubble marks the staircase that isn't there.
 */
export function addForkStairs(seed: number, floorId: FloorId, node: FloorNode, plan: FloorPlan, handBuilt: boolean): void {
  if (node.down.length > 1) {
    const [usual, alternate] = node.down as [FloorId, FloorId];
    const [first, second] = plan.features.filter((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down');
    if (first === undefined || first.feature.kind !== 'stairs') throw new Error(`Fork floor "${floorId}" has no stairs down`);
    first.feature.to = usual;
    if (handBuilt) {
      if (second?.feature.kind !== 'stairs') throw new Error(`Hand-built fork floor "${floorId}" needs two stairs down`);
      second.feature.to = alternate;
    } else {
      const pos = besideStairs(plan, first.pos, new Rng(seedState(seed, `fork/stairs/${floorId}`)));
      plan.features.push({ def: DEFS.stairsDown, pos, feature: { kind: 'stairs', dir: 'down', to: alternate } });
    }
  }
  if (node.upAlt !== undefined) {
    const up = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up');
    if (up === undefined) return;
    const pos = besideStairs(plan, up.pos, new Rng(seedState(seed, `fork/rubble/${floorId}`)));
    plan.features.push({ def: FEATURE_COLLAPSED_STAIRS.id, pos, feature: { kind: 'scenery' } });
  }
}
