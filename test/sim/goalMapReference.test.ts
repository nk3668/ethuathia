/**
 * Goal and flee maps against a plain fixed-point iteration (ETH-352), on seeded random grids:
 * walls, raised costs, water, doorways, goals that can't be entered, negative starting values,
 * unreachable pockets, and costs and factors extreme enough to use the heap instead of buckets.
 */
import { describe, expect, it } from 'vitest';
import { DIRS_8, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { buildFleeMap, buildGoalMap, buildThreatFleeMap, UNREACHABLE, WATER_PATH_COST } from '../../src/sim';
import type { PathGrid } from '../../src/sim';

/** Lowers every enterable tile from its neighbors, over and over, until nothing changes. */
function settle(paths: PathGrid, dist: number[]): number[] {
  const { width, height, cost, doorway } = paths;
  for (let changed = true; changed; ) {
    changed = false;
    for (let a = 0; a < dist.length; a++) {
      if (cost[a] === 0) continue;
      for (const d of DIRS_8) {
        const x = (a % width) + d.x;
        const y = Math.floor(a / width) + d.y;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const b = y * width + x;
        if (cost[b] === 0 || dist[b] === UNREACHABLE) continue;
        if (d.x !== 0 && d.y !== 0 && (doorway[a] === 1 || doorway[b] === 1)) continue;
        const through = (dist[b] as number) + (cost[b] as number);
        if (through < (dist[a] as number)) {
          dist[a] = through;
          changed = true;
        }
      }
    }
  }
  return dist;
}

const goalReference = (paths: PathGrid, goals: readonly Pos[]) => {
  const dist = new Array<number>(paths.width * paths.height).fill(UNREACHABLE);
  for (const g of goals) dist[g.y * paths.width + g.x] = 0;
  return settle(paths, dist);
};

const fleeReference = (paths: PathGrid, toward: readonly number[], factor: number) =>
  settle(
    paths,
    toward.map((d, i) => (d === UNREACHABLE || paths.cost[i] === 0 ? UNREACHABLE : Math.round(d * factor) + 0)), // + 0: a plain array keeps -0, an Int32Array does not
  );

/** A random grid. `costs` are the prices an enterable tile is drawn from. */
function randomGrid(rng: Rng, costs: readonly number[]): PathGrid {
  const width = rng.int(1, 24);
  const height = rng.int(1, 16);
  const cost = new Uint16Array(width * height);
  const doorway = new Uint8Array(width * height);
  const water = new Uint8Array(width * height);
  const walls = rng.int(0, 45) / 100;
  for (let i = 0; i < cost.length; i++) {
    if (rng.chance(walls)) continue;
    cost[i] = rng.pick(costs);
    if (cost[i] === WATER_PATH_COST) water[i] = 1;
    if (rng.chance(0.08)) doorway[i] = 1;
  }
  return { width, height, cost, doorway, water };
}

const COSTS: Record<string, readonly number[]> = {
  plain: [1],
  water: [1, 1, 1, WATER_PATH_COST],
  raised: [1, 1, 3, 9, 31, 51, 256],
  extreme: [1, 1, 2, 257, 5000, 0xffff],
};

describe('goal maps match a plain fixed-point iteration (ETH-352)', () => {
  for (const [name, costs] of Object.entries(COSTS)) {
    it(`with ${name} costs`, () => {
      const rng = Rng.seeded(352, name);
      for (let n = 0; n < 150; n++) {
        const paths = randomGrid(rng, costs);
        const goals = Array.from({ length: rng.int(0, 4) }, () => ({ x: rng.int(0, paths.width - 1), y: rng.int(0, paths.height - 1) }));
        const toward = goalReference(paths, goals);
        const map = buildGoalMap(paths, goals);
        expect([...map.cells], `grid ${n}`).toEqual(toward);
        // -1000 spreads the starting values far enough to use the heap.
        for (const factor of [-1.2, -3.7, -1000]) {
          expect([...buildFleeMap(paths, map, factor).cells], `grid ${n} flee ${factor}`).toEqual(fleeReference(paths, toward, factor));
        }
        const dry: PathGrid = {
          ...paths,
          cost: paths.cost.map((c, i) => (paths.water?.[i] === 1 && c !== 0 ? Math.max(1, c - (WATER_PATH_COST - 1)) : c)),
        };
        expect([...buildThreatFleeMap(paths, goals).cells], `grid ${n} threat`).toEqual(fleeReference(paths, goalReference(dry, goals), -1.2));
      }
    });
  }
});
