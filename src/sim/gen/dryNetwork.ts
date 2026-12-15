/**
 * The dry network of a flooded floor (ETH-313): one route of plain floor that joins the stairs up
 * and down, every door and every room, so deep water can lie over the rest without ever cutting the
 * floor in two. `gen.flood` builds it and keeps it dry; `dryProblems` is the check the step and the
 * tests share. Pure helpers, no rng.
 */
import { DIRS_4, Grid } from '../../core';
import type { Pos } from '../../core';
import { Terrain } from '../state';
import type { DraftRoom, Rect } from './types';

/** The interior tiles of a room, in row order (irregular rooms list theirs). */
export function roomTiles(room: DraftRoom): readonly Pos[] {
  if (room.tiles !== undefined) return room.tiles;
  const out: Pos[] = [];
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) out.push({ x, y });
  return out;
}

function centerOf(r: Rect): Pos {
  return { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) };
}

/** The open tile of `room` nearest its center (the first in row order on a tie): where its dry route starts. */
export function roomAnchor(terrain: Grid, room: DraftRoom): Pos | null {
  const c = centerOf(room);
  let best: Pos | null = null;
  let bestD = Infinity;
  for (const t of roomTiles(room)) {
    if (terrain.get(t.x, t.y) !== Terrain.Floor) continue;
    const d = Math.abs(t.x - c.x) + Math.abs(t.y - c.y);
    if (d < bestD) {
      best = t;
      bestD = d;
    }
  }
  return best;
}

/**
 * The shortest 4-way path over Floor tiles from `from` to the first tile for which `isGoal` is true,
 * both ends included, or null when none is reachable. Neighbors are tried in `DIRS_4` order, so the
 * answer depends only on the terrain.
 */
export function shortestDryPath(terrain: Grid, from: Pos, isGoal: (x: number, y: number) => boolean): Pos[] | null {
  const prev = new Int32Array(terrain.width * terrain.height).fill(-2);
  const start = from.y * terrain.width + from.x;
  prev[start] = -1;
  const queue: number[] = [start];
  // for-of also visits the tiles pushed during the loop.
  for (const at of queue) {
    const x = at % terrain.width;
    const y = (at - x) / terrain.width;
    if (isGoal(x, y)) {
      const path: Pos[] = [];
      for (let t = at; t !== -1; t = prev[t] as number) path.push({ x: t % terrain.width, y: Math.floor(t / terrain.width) });
      return path.reverse();
    }
    for (const d of DIRS_4) {
      const nx = x + d.x;
      const ny = y + d.y;
      if (!terrain.inBounds(nx, ny) || terrain.get(nx, ny) !== Terrain.Floor) continue;
      const next = ny * terrain.width + nx;
      if (prev[next] !== -2) continue;
      prev[next] = at;
      queue.push(next);
    }
  }
  return null;
}

/** A `u8` grid with 1 on every Floor tile 4-way reachable from `start` over Floor (never through water). */
export function dryReach(terrain: Grid, start: Pos): Grid {
  const seen = new Grid(terrain.width, terrain.height, 'u8');
  if (terrain.get(start.x, start.y) !== Terrain.Floor) return seen;
  seen.set(start.x, start.y, 1);
  const queue: Pos[] = [start];
  for (const p of queue) {
    terrain.forEachNeighbor(
      p.x,
      p.y,
      (x, y) => {
        if (seen.get(x, y) === 1 || terrain.get(x, y) !== Terrain.Floor) return;
        seen.set(x, y, 1);
        queue.push({ x, y });
      },
      DIRS_4,
    );
  }
  return seen;
}

/** True if every open tile (floor or water) forms one 4-way component. */
function openIsOneComponent(terrain: Grid): boolean {
  let start: Pos | null = null;
  let open = 0;
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      if (terrain.get(x, y) === Terrain.Wall) continue;
      open++;
      start ??= { x, y };
    }
  }
  if (start === null) return true;
  const seen = new Grid(terrain.width, terrain.height, 'u8');
  seen.set(start.x, start.y, 1);
  const queue: Pos[] = [start];
  for (const p of queue) {
    terrain.forEachNeighbor(
      p.x,
      p.y,
      (x, y) => {
        if (seen.get(x, y) === 1 || terrain.get(x, y) === Terrain.Wall) return;
        seen.set(x, y, 1);
        queue.push({ x, y });
      },
      DIRS_4,
    );
  }
  return queue.length === open;
}

/**
 * Everything that is wrong with a flooded floor, as readable lines (none when it is sound): the
 * stairs and every feature on dry floor and joined by a dry route to the up stairs, every dry tile
 * joined too (so nothing placed later can land on an island), each room holding at least
 * `min(dryPerRoom, its open size)` joined dry tiles, and the open tiles (water counted walkable)
 * forming one piece. `rooms` may be empty when only the tiles matter.
 */
export function dryProblems(
  terrain: Grid,
  features: readonly { pos: Pos; feature: { kind: string; dir?: string } }[],
  rooms: readonly DraftRoom[],
  dryPerRoom: number,
): string[] {
  const problems: string[] = [];
  const up = features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up');
  if (up === undefined) return ['there are no stairs up'];
  const reach = dryReach(terrain, up.pos);
  for (const f of features) {
    const where = `(${f.pos.x}, ${f.pos.y})`;
    if (terrain.get(f.pos.x, f.pos.y) !== Terrain.Floor) problems.push(`the ${f.feature.kind} at ${where} is on water`);
    else if (reach.get(f.pos.x, f.pos.y) !== 1) problems.push(`the ${f.feature.kind} at ${where} has no dry route from the stairs up`);
  }
  let stranded = 0;
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) if (terrain.get(x, y) === Terrain.Floor && reach.get(x, y) !== 1) stranded++;
  }
  if (stranded > 0) problems.push(`${stranded} dry tile${stranded === 1 ? ' is' : 's are'} cut off from the stairs up`);
  rooms.forEach((room, i) => {
    const tiles = roomTiles(room);
    const open = tiles.filter((t) => terrain.get(t.x, t.y) !== Terrain.Wall).length;
    const dry = tiles.filter((t) => reach.get(t.x, t.y) === 1).length;
    if (dry < Math.min(dryPerRoom, open)) problems.push(`room ${i + 1} has ${dry} dry tiles, fewer than ${Math.min(dryPerRoom, open)}`);
  });
  if (!openIsOneComponent(terrain)) problems.push('the open tiles are not one piece');
  return problems;
}
