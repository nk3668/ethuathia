import { DIRS_4, DIRS_8 } from '../../core';
import type { Grid, Pos } from '../../core';
import { Terrain } from '../state';
import type { DraftRoom } from './types';

export const MAX_POCKET_SIZE = 120;

function offsets(width: number, diagonal: boolean): number[] {
  return (diagonal ? DIRS_8 : DIRS_4).map(({ x, y }) => y * width + x);
}

function position(tile: number, width: number): Pos {
  return { x: tile % width, y: Math.floor(tile / width) };
}

/** Reuses its work arrays across searches. Every source and visited floor tile is inside the wall border. */
export class CaveFlood {
  readonly steps: readonly number[];
  readonly dist: Int32Array;
  readonly queue: Int32Array;

  constructor(readonly terrain: Grid, diagonal = false) {
    this.steps = offsets(terrain.width, diagonal);
    this.dist = new Int32Array(terrain.cells.length);
    this.queue = new Int32Array(terrain.cells.length);
  }

  /** Floods from `start`, marking inaccessible tiles -1 and returning how many cells were visited. */
  fill(start: number, limit = Infinity): number {
    this.dist.fill(-1);
    this.dist[start] = 0;
    this.queue[0] = start;
    let count = 1;
    for (let head = 0; head < count; head++) {
      const tile = this.queue[head] as number;
      const nextDist = (this.dist[tile] as number) + 1;
      if (nextDist > limit) break;
      for (const step of this.steps) {
        const next = tile + step;
        if (this.terrain.cells[next] !== Terrain.Floor || this.dist[next] !== -1) continue;
        this.dist[next] = nextDist;
        this.queue[count++] = next;
      }
    }
    return count;
  }
}

/** Exact maximum shortest-path pair, with diagonal steps counted at the same cost as orthogonal steps. */
export function caveStairEnds(terrain: Grid): [Pos, Pos] {
  const flood = new CaveFlood(terrain, true);
  const open: number[] = [];
  terrain.cells.forEach((cell, tile) => {
    if (cell === Terrain.Floor) open.push(tile);
  });
  const width = terrain.width;
  const height = terrain.height;
  let start = open[0] as number;
  let centerDistance = Infinity;
  for (const tile of open) {
    const { x, y } = position(tile, width);
    const distance = Math.abs(2 * x - width + 1) + Math.abs(2 * y - height + 1);
    if (distance >= centerDistance) continue;
    start = tile;
    centerDistance = distance;
  }

  const upperBound = Array<number>(terrain.cells.length).fill(Infinity);
  let diameter = 0;
  let ends: [number, number] = [start, start];
  while (start >= 0) {
    const count = flood.fill(start);
    const farthest = flood.queue[count - 1] as number;
    const eccentricity = flood.dist[farthest] as number;
    if (eccentricity > diameter) {
      diameter = eccentricity;
      ends = [start, farthest];
    }

    // Triangle inequality bounds the eccentricity of every tile through this source.
    // Search only sources that could still improve the longest known path.
    let next = -1;
    let bestBound = diameter;
    for (const tile of open) {
      const bound = Math.min(upperBound[tile] as number, eccentricity + (flood.dist[tile] as number));
      upperBound[tile] = bound;
      if (bound <= bestBound) continue;
      next = tile;
      bestBound = bound;
    }
    start = next;
  }
  return [position(ends[0], width), position(ends[1], width)];
}

/** Farthest-point sampling by walking distance, from the most open tiles available. */
function pocketSeeds(terrain: Grid, target: number): number[] {
  const flood = new CaveFlood(terrain);
  const around = offsets(terrain.width, true);
  const candidates: { tile: number; open: number }[] = [];
  terrain.cells.forEach((cell, tile) => {
    if (cell === Terrain.Floor) candidates.push({ tile, open: around.filter((step) => terrain.cells[tile + step] === Terrain.Floor).length });
  });
  const nearest = new Int32Array(terrain.cells.length).fill(terrain.cells.length);
  const seeds: number[] = [];
  while (seeds.length < target) {
    let best = -1;
    let bestScore = -1;
    for (const { tile, open } of candidates) {
      const distance = nearest[tile] as number;
      if (distance < 4) continue;
      // Favor clearings over the extreme tip of a passage when distances are comparable.
      const score = distance * 2 + open * 3;
      if (score <= bestScore) continue;
      best = tile;
      bestScore = score;
    }
    if (best < 0) break;
    seeds.push(best);
    flood.fill(best);
    for (const { tile } of candidates) nearest[tile] = Math.min(nearest[tile] as number, flood.dist[tile] as number);
  }
  return seeds;
}

/** Floods outward from spaced clearings together. Unclaimed floor is available for corridor patrols. */
export function findCavePockets(terrain: Grid, minSize: number, target: number): DraftRoom[] {
  const owners = new Int32Array(terrain.cells.length).fill(-1);
  const steps = offsets(terrain.width, false);
  const queue = pocketSeeds(terrain, target);
  const pockets = queue.map((tile, i) => {
    owners[tile] = i;
    return [tile];
  });
  for (const tile of queue) {
    const index = owners[tile] as number;
    const pocket = pockets[index] as number[];
    for (const step of steps) {
      if (pocket.length >= MAX_POCKET_SIZE) break;
      const next = tile + step;
      if (terrain.cells[next] !== Terrain.Floor || owners[next] !== -1) continue;
      owners[next] = index;
      pocket.push(next);
      queue.push(next);
    }
  }
  return pockets.filter((pocket) => pocket.length >= minSize).map((pocket) => {
    const tiles = pocket.sort((a, b) => a - b).map((tile) => position(tile, terrain.width));
    const xs = tiles.map((p) => p.x);
    const ys = tiles.map((p) => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1, tiles };
  });
}
