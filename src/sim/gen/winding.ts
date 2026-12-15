/**
 * Winding passages (ETH-313): the flooded floors' answer to `gen.corridors`. The same minimum
 * spanning tree of room centers plus a few loops, but each passage bends: it passes through up to
 * `bends` random waypoints on its way, each leg an L-shape, so ponds have channels to follow and the
 * hall is not all straight lines. Every waypoint stays inside the box the two end tiles span, so a
 * passage never reaches the floor's border. `gen.corridors` is untouched, so floors that use it are
 * generated exactly as before.
 */
import { Grid } from '../../core';
import type { Pos, Rng } from '../../core';
import { carveColumn, carveRow, distance } from './steps';
import { readParams } from './params';
import { defineGenStep } from './types';
import type { Rect } from './types';

/** `n` random values between `a` and `b` (either order), sorted from `a` toward `b`. */
function waypointsBetween(a: number, b: number, n: number, rng: Rng): number[] {
  const values = Array.from({ length: n }, () => rng.int(Math.min(a, b), Math.max(a, b)));
  return values.sort((x, y) => (a <= b ? x - y : y - x));
}

function carveLeg(terrain: Grid, from: Pos, to: Pos, rng: Rng): void {
  if (rng.chance(0.5)) {
    carveRow(terrain, from.y, from.x, to.x);
    carveColumn(terrain, to.x, from.y, to.y);
  } else {
    carveColumn(terrain, from.x, from.y, to.y);
    carveRow(terrain, to.y, from.x, to.x);
  }
}

/** Carves a passage from a random tile of `a` to a random tile of `b`, through up to `bends` waypoints. */
function carveWinding(terrain: Grid, a: Rect, b: Rect, bends: number, rng: Rng): void {
  const from = { x: rng.int(a.x, a.x + a.w - 1), y: rng.int(a.y, a.y + a.h - 1) };
  const to = { x: rng.int(b.x, b.x + b.w - 1), y: rng.int(b.y, b.y + b.h - 1) };
  const n = rng.int(0, bends);
  const xs = waypointsBetween(from.x, to.x, n, rng);
  const ys = waypointsBetween(from.y, to.y, n, rng);
  const points: Pos[] = [from, ...xs.map((x, i) => ({ x, y: ys[i] as number })), to];
  for (let i = 1; i < points.length; i++) carveLeg(terrain, points[i - 1] as Pos, points[i] as Pos, rng);
}

export const GEN_WINDING = defineGenStep({
  id: 'gen.winding',
  name: 'Wind passages between rooms',
  description:
    'Joins every room along a minimum spanning tree of room centers, like the plain passages, but each passage bends through a few waypoints on the way. Then adds a few extra passages to make loops.',
  parse(raw) {
    return readParams(raw, {
      /** Chance, per room, of an extra passage to its nearest room not yet joined to it. */
      extraChance: { default: 0.15, min: 0, max: 1 },
      /** Most waypoints a passage bends through (each passage draws from 0 to this). */
      bends: { default: 2, min: 0, max: 8, integer: true },
    });
  },
  run(draft, p, rng) {
    const { rooms: list, terrain } = draft;
    const n = list.length;
    if (n < 2) return;
    const linked = new Grid(n, n, 'u8');
    const link = (i: number, j: number) => {
      carveWinding(terrain, list[i] as Rect, list[j] as Rect, p.bends, rng);
      linked.set(i, j, 1);
      linked.set(j, i, 1);
    };

    // Prim's algorithm, as in `gen.corridors`: ties go to the lowest indices.
    const inTree = list.map((_, i) => i === 0);
    for (let added = 1; added < n; added++) {
      let best = { i: -1, j: -1, d: Infinity };
      for (let i = 0; i < n; i++) {
        if (!inTree[i]) continue;
        for (let j = 0; j < n; j++) {
          if (inTree[j]) continue;
          const d = distance(list[i] as Rect, list[j] as Rect);
          if (d < best.d) best = { i, j, d };
        }
      }
      inTree[best.j] = true;
      link(best.i, best.j);
    }

    for (let i = 0; i < n; i++) {
      if (!rng.chance(p.extraChance)) continue;
      let nearest = { j: -1, d: Infinity };
      for (let j = 0; j < n; j++) {
        if (j === i || linked.get(i, j) === 1) continue;
        const d = distance(list[i] as Rect, list[j] as Rect);
        if (d < nearest.d) nearest = { j, d };
      }
      if (nearest.j !== -1) link(i, nearest.j);
    }
  },
});
