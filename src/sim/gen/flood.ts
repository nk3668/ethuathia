/**
 * Flooded halls (ETH-313): lays ponds and channels of deep water over finished halls without ever
 * cutting the floor in two. It builds the dry network first (a route joining the stairs up and down,
 * every door and every room, see `dryNetwork.ts`), protects it with a dry patch in each room, then
 * grows water blobs on the rest until the share of open tiles is met. A blob that would leave dry
 * floor cut off from the network drowns that floor too, so every dry tile stays reachable, which
 * is what keeps the steps after it (fountains, loot, monsters, caches) honest with no change.
 * Runs after `gen.stairs`; draws from the layout rng.
 */
import { DIRS_4, DIRS_8, Grid } from '../../core';
import type { Pos } from '../../core';
import { Terrain } from '../state';
import { dryProblems, dryReach, roomAnchor, roomTiles, shortestDryPath } from './dryNetwork';
import { readParams } from './params';
import { defineGenStep } from './types';
import type { FloorDraft } from './types';

/** Marks the tiles of the dry network and every protected tile (1 = on the network, 2 = protected only). */
function protectDryTiles(draft: FloorDraft, dryPerRoom: number): Grid {
  const { terrain } = draft;
  const up = draft.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up');
  const down = draft.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'down');
  if (up === undefined || down === undefined) throw new Error('flooding needs the stairs up and down: put gen.stairs before gen.flood');
  if (draft.rooms.length === 0) throw new Error('there are no rooms to keep dry');
  const mark = new Grid(terrain.width, terrain.height, 'u8');
  const onNetwork = (x: number, y: number) => mark.get(x, y) === 1;
  const join = (from: Pos): void => {
    const path = shortestDryPath(terrain, from, onNetwork);
    if (path === null) throw new Error(`no dry route from (${from.x}, ${from.y}) to the rest of the floor`);
    for (const t of path) mark.set(t.x, t.y, 1);
  };

  mark.set(up.pos.x, up.pos.y, 1);
  join(down.pos);
  for (const room of draft.rooms) {
    const anchor = roomAnchor(terrain, room);
    if (anchor !== null) join(anchor);
  }
  for (const f of draft.features) join(f.pos);

  // A dry patch per room: grow outward from the room's network tiles until it holds `dryPerRoom`.
  for (const room of draft.rooms) {
    const inside = new Set(roomTiles(room).filter((t) => terrain.get(t.x, t.y) === Terrain.Floor).map((t) => t.y * terrain.width + t.x));
    const queue = [...inside].filter((i) => mark.cells[i] !== 0).map((i) => ({ x: i % terrain.width, y: Math.floor(i / terrain.width) }));
    let kept = queue.length;
    for (let head = 0; head < queue.length && kept < Math.min(dryPerRoom, inside.size); head++) {
      const p = queue[head] as Pos;
      terrain.forEachNeighbor(
        p.x,
        p.y,
        (x, y) => {
          const i = y * terrain.width + x;
          if (kept >= dryPerRoom || !inside.has(i) || mark.cells[i] !== 0) return;
          mark.cells[i] = 2;
          kept++;
          queue.push({ x, y });
        },
        DIRS_4,
      );
    }
  }
  return mark;
}

export const GEN_FLOOD = defineGenStep({
  id: 'gen.flood',
  name: 'Flood the halls',
  description:
    'Lays ponds and channels of deep water over the halls. A dry route always joins the stairs, every door and every room, and each room keeps some dry floor. Water is slow to cross, never a wall.',
  parse(raw) {
    const p = readParams(raw, {
      /** Share of the floor's open tiles (rooms and passages) that is water. */
      waterShare: { default: 0.15, min: 0, max: 0.6 },
      blobMin: { default: 6, min: 1, max: 80, integer: true },
      blobMax: { default: 24, min: 1, max: 80, integer: true },
      /** Dry tiles each room keeps, at most its size. */
      dryPerRoom: { default: 8, min: 4, max: 40, integer: true },
      /** Blobs tried before the step settles for the water it has. */
      attempts: { default: 400, min: 1, max: 5000, integer: true },
    });
    if (p.blobMin > p.blobMax) throw new RangeError(`blobMin (${p.blobMin}) is above blobMax (${p.blobMax})`);
    return p;
  },
  run(draft, p, rng) {
    const { terrain } = draft;
    const protectedTiles = protectDryTiles(draft, p.dryPerRoom);
    const up = draft.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up') as { pos: Pos };

    const open: number[] = [];
    for (let i = 0; i < terrain.cells.length; i++) if (terrain.cells[i] === Terrain.Floor) open.push(i);
    const target = Math.round(p.waterShare * open.length);
    const candidates = open.filter((i) => protectedTiles.cells[i] === 0);
    let water = 0;

    for (let attempt = 0; attempt < p.attempts && candidates.length > 0; attempt++) {
      const remaining = target - water;
      if (remaining < p.blobMin) break;
      const start = candidates[rng.int(0, candidates.length - 1)] as number;
      if (terrain.cells[start] !== Terrain.Floor) continue;
      const size = Math.min(rng.int(p.blobMin, p.blobMax), remaining);
      const blob = [start];
      const frontier = [start];
      terrain.cells[start] = Terrain.DeepWater;
      while (blob.length < size && frontier.length > 0) {
        const at = rng.int(0, frontier.length - 1);
        const from = frontier[at] as number;
        const x = from % terrain.width;
        const y = (from - x) / terrain.width;
        const options: number[] = [];
        for (const d of DIRS_8) {
          const nx = x + d.x;
          const ny = y + d.y;
          if (!terrain.inBounds(nx, ny)) continue;
          const i = ny * terrain.width + nx;
          if (terrain.cells[i] === Terrain.Floor && protectedTiles.cells[i] === 0) options.push(i);
        }
        if (options.length === 0) {
          frontier[at] = frontier[frontier.length - 1] as number;
          frontier.pop();
          continue;
        }
        const next = options[rng.int(0, options.length - 1)] as number;
        terrain.cells[next] = Terrain.DeepWater;
        blob.push(next);
        frontier.push(next);
      }
      // Dry floor the blob cut off from the network goes under too, so no dry tile is ever stranded.
      const reach = dryReach(terrain, up.pos);
      const stranded: number[] = [];
      for (const i of open) if (terrain.cells[i] === Terrain.Floor && reach.cells[i] !== 1) stranded.push(i);
      if (blob.length + stranded.length > remaining) {
        // Those tiles would overshoot the target: undo this blob and try another place.
        for (const i of blob) terrain.cells[i] = Terrain.Floor;
        continue;
      }
      for (const i of stranded) terrain.cells[i] = Terrain.DeepWater;
      water += blob.length + stranded.length;
    }

    const problems = dryProblems(terrain, draft.features, draft.rooms, p.dryPerRoom);
    if (problems.length > 0) throw new Error(`the flooded floor is not sound: ${problems.join('; ')}`);
  },
});

