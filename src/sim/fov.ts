/**
 * Symmetric shadowcasting field of view (docs/ARCHITECTURE.md §3.7), after Albert Ford's
 * "Symmetric Shadowcasting" description. Pure: it knows nothing about run state, only a grid
 * size, an origin and which tiles block sight.
 *
 * - **Symmetric:** if a non-blocking tile B is visible from A, then A is visible from B.
 * - Blocking tiles (walls, closed doors) are seen when light reaches them but hide what is behind.
 * - The radius is a circle, `dx² + dy² <= r² + r`, which is symmetric too.
 *
 * Slopes are kept as integer fractions, so no tile's visibility depends on floating-point
 * rounding.
 */
import type { Pos } from '../core';

/**
 * The four quadrants' (depth, column) axes: a tile is `origin + col * (cx, cy) + depth * (dx, dy)`.
 * North, east, south, west, in that order, so the output order is fixed.
 */
const QUADRANTS: readonly { readonly cx: number; readonly cy: number; readonly dx: number; readonly dy: number }[] = [
  { cx: 1, cy: 0, dx: 0, dy: -1 },
  { cx: 0, cy: 1, dx: 1, dy: 0 },
  { cx: 1, cy: 0, dx: 0, dy: 1 },
  { cx: 0, cy: 1, dx: -1, dy: 0 },
];

export interface FovInput {
  width: number;
  height: number;
  origin: Pos;
  /** How far sight reaches, in tiles. 0 sees only the origin. */
  radius: number;
  /** True if (x, y) blocks sight. Only called for in-bounds tiles; the edge of the grid blocks. */
  blocksSight: SightBlocker;
}

/**
 * Whether a tile blocks sight. `standable`, where a floor has one, names the blocking tiles somebody
 * can stand on (a curtain, ETH-305): those are seen only when the view is symmetric, as open tiles
 * are, so whoever stands there sees everyone who sees them.
 */
export interface SightBlocker {
  (x: number, y: number): boolean;
  standable?: (x: number, y: number) => boolean;
}

/**
 * Every tile visible from `origin`, the origin included, as indices into the grid
 * (`y * width + x`). Each tile appears once, in a fixed order.
 */
export function computeFov({ width, height, origin, radius, blocksSight }: FovInput): number[] {
  const ox = origin.x;
  const oy = origin.y;
  if (!(ox >= 0 && oy >= 0 && ox < width && oy < height)) throw new RangeError(`FOV origin (${ox}, ${oy}) is outside the grid`);
  // Which tiles are already listed, over the part of the grid the radius can reach.
  const reach = Math.max(0, Math.ceil(radius));
  const left = Math.max(0, ox - reach);
  const top = Math.max(0, oy - reach);
  const across = Math.min(width, ox + reach + 1) - left;
  const seen = new Uint8Array(across * (Math.min(height, oy + reach + 1) - top));
  const visible: number[] = [oy * width + ox];
  seen[(oy - top) * across + ox - left] = 1;
  const r2 = radius * radius + radius;
  const { standable } = blocksSight;

  let { cx, cy, dx, dy } = QUADRANTS[0] as (typeof QUADRANTS)[number];
  /** One row of the quadrant's scan: tiles at `depth` between the slopes `startN/startD` and `endN/endD`. */
  const scan = (depth: number, startN: number, startD: number, endN: number, endD: number): void => {
    if (depth > radius) return;
    // -1 before the first tile, then whether the last one blocked sight.
    let prevWall = -1;
    const first = roundTiesUp(depth, startN, startD);
    const last = roundTiesDown(depth, endN, endD);
    for (let col = first; col <= last; col++) {
      const x = ox + col * cx + depth * dx;
      const y = oy + col * cy + depth * dy;
      const inBounds = x >= 0 && y >= 0 && x < width && y < height;
      const wall = !inBounds || blocksSight(x, y) ? 1 : 0;
      // A wall is seen when light reaches it; an open tile, or one to stand on, only if the view to it is symmetric.
      const onLight = wall === 1 && (standable === undefined || !standable(x, y));
      if (inBounds && (onLight || (col * startD >= depth * startN && col * endD <= depth * endN)) && col * col + depth * depth <= r2) {
        const i = (y - top) * across + x - left;
        if (seen[i] === 0) {
          seen[i] = 1;
          visible.push(y * width + x);
        }
      }
      // `2col - 1` over `2depth` is the slope of this tile's near edge.
      if (prevWall === 1 && wall === 0) {
        startN = 2 * col - 1;
        startD = 2 * depth;
      }
      if (prevWall === 0 && wall === 1) scan(depth + 1, startN, startD, 2 * col - 1, 2 * depth);
      prevWall = wall;
    }
    if (prevWall === 0) scan(depth + 1, startN, startD, endN, endD);
  };

  for (const quadrant of QUADRANTS) {
    ({ cx, cy, dx, dy } = quadrant);
    scan(1, -1, 1, 1, 1);
  }
  return visible;
}

/** `floor(depth · n/d + 1/2)`, in integers. */
function roundTiesUp(depth: number, n: number, d: number): number {
  return Math.floor((2 * depth * n + d) / (2 * d));
}

/** `ceil(depth · n/d − 1/2)`, in integers. */
function roundTiesDown(depth: number, n: number, d: number): number {
  return Math.ceil((2 * depth * n - d) / (2 * d));
}
