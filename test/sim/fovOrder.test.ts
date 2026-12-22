/**
 * `computeFov` against the algorithm it replaced (ETH-352), kept here verbatim: the same tiles in
 * the same order, which callers may depend on, on seeded random floors.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { computeFov } from '../../src/sim';

interface Slope {
  n: number;
  d: number;
}

interface Row {
  depth: number;
  start: Slope;
  end: Slope;
}

const QUADRANTS: readonly ((ox: number, oy: number, depth: number, col: number) => Pos)[] = [
  (ox, oy, depth, col) => ({ x: ox + col, y: oy - depth }),
  (ox, oy, depth, col) => ({ x: ox + depth, y: oy + col }),
  (ox, oy, depth, col) => ({ x: ox + col, y: oy + depth }),
  (ox, oy, depth, col) => ({ x: ox - depth, y: oy + col }),
];

function oldFov({ width, height, origin, radius, blocksSight }: Parameters<typeof computeFov>[0]): number[] {
  const seen = new Set<number>();
  const inBounds = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
  seen.add(origin.y * width + origin.x);
  const r2 = radius * radius + radius;

  for (const transform of QUADRANTS) {
    const at = (depth: number, col: number) => transform(origin.x, origin.y, depth, col);
    const isWall = (p: Pos) => !inBounds(p) || blocksSight(p.x, p.y);
    const reveal = (p: Pos) => {
      const dx = p.x - origin.x;
      const dy = p.y - origin.y;
      if (inBounds(p) && dx * dx + dy * dy <= r2) seen.add(p.y * width + p.x);
    };

    const scan = (row: Row): void => {
      if (row.depth > radius) return;
      let prevWall: boolean | null = null;
      const first = Math.floor((2 * row.depth * row.start.n + row.start.d) / (2 * row.start.d));
      const last = Math.ceil((2 * row.depth * row.end.n - row.end.d) / (2 * row.end.d));
      for (let col = first; col <= last; col++) {
        const p = at(row.depth, col);
        const wall = isWall(p);
        if (wall || (col * row.start.d >= row.depth * row.start.n && col * row.end.d <= row.depth * row.end.n)) reveal(p);
        if (prevWall === true && !wall) row.start = { n: 2 * col - 1, d: 2 * row.depth };
        if (prevWall === false && wall) scan({ depth: row.depth + 1, start: row.start, end: { n: 2 * col - 1, d: 2 * row.depth } });
        prevWall = wall;
      }
      if (prevWall === false) scan({ depth: row.depth + 1, start: row.start, end: row.end });
    };

    scan({ depth: 1, start: { n: -1, d: 1 }, end: { n: 1, d: 1 } });
  }
  return [...seen];
}

describe('computeFov keeps its output order (ETH-352)', () => {
  it('matches the replaced algorithm on random floors, with origins anywhere and on edges', () => {
    const rng = Rng.seeded(352, 'fov');
    for (let n = 0; n < 400; n++) {
      const width = rng.int(1, 40);
      const height = rng.int(1, 24);
      const walls = rng.int(0, 60) / 100;
      const blocked = Array.from({ length: width * height }, () => rng.chance(walls));
      const blocksSight = (x: number, y: number) => blocked[y * width + x] === true;
      const edge = (size: number) => rng.pick([0, size - 1, rng.int(0, size - 1)]);
      const origin = { x: edge(width), y: edge(height) };
      for (const radius of [0, 1, 2.9, 5, 8, 12, 60]) {
        const input = { width, height, origin, radius, blocksSight };
        expect(computeFov(input), `floor ${n}, radius ${radius}`).toEqual(oldFov(input));
      }
    }
  }, 60_000);

  it('still refuses an origin outside the grid', () => {
    expect(() => computeFov({ width: 3, height: 3, origin: { x: 3, y: 0 }, radius: 2, blocksSight: () => false })).toThrow(RangeError);
  });
});
