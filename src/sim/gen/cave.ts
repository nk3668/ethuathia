import { DIRS_8, Grid } from '../../core';
import type { Rng } from '../../core';
import type { FloorTypeDef } from '../../content';
import { DEFS, Terrain } from '../state';
import { CaveFlood, caveStairEnds, findCavePockets, MAX_POCKET_SIZE } from './caveRegions';
import { readParams } from './params';
import { defineGenStep } from './types';
import type { DraftRoom } from './types';

const MAX_LAYOUT_ATTEMPTS = 4;

function caveParams(raw: unknown) {
  return readParams(raw, {
    wallShare: { default: 0.46, min: 0, max: 1 },
    smoothingPasses: { default: 4, min: 0, max: 12, integer: true },
    minPocketSize: { default: 30, min: 30, max: MAX_POCKET_SIZE, integer: true },
    loopLinks: { default: 3, min: 0, max: 40, integer: true },
    targetPockets: { default: 12, min: 1, max: 80, integer: true },
  });
}

function smoothCave(width: number, height: number, wallShare: number, passes: number, rng: Rng): Grid {
  // The passes read the previous layout and write the next, without changing the solid border.
  let layout = new Grid(width, height, 'u8', Terrain.Wall);
  let next = new Grid(width, height, 'u8', Terrain.Wall);
  const offsets = DIRS_8.map(({ x, y }) => y * width + x);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (!rng.chance(wallShare)) layout.cells[y * width + x] = Terrain.Floor;
    }
  }
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const tile = y * width + x;
        let walls = layout.cells[tile] === Terrain.Wall ? 1 : 0;
        for (const offset of offsets) if (layout.cells[tile + offset] === Terrain.Wall) walls++;
        next.cells[tile] = walls >= 5 ? Terrain.Wall : Terrain.Floor;
      }
    }
    [layout, next] = [next, layout];
  }
  return layout;
}

function largestRegion(terrain: Grid): Int32Array {
  const seen = new Uint8Array(terrain.cells.length);
  const flood = new CaveFlood(terrain);
  let largest: Int32Array = new Int32Array();
  for (let tile = 0; tile < terrain.cells.length; tile++) {
    if (seen[tile] || terrain.cells[tile] !== Terrain.Floor) continue;
    const count = flood.fill(tile);
    if (count > largest.length) largest = flood.queue.slice(0, count);
    for (let i = 0; i < count; i++) seen[flood.queue[i] as number] = 1;
  }
  return largest;
}

/** A connected clearing around staggered pillars, even when all the random passes close up. */
function carveFallback(terrain: Grid): void {
  for (let y = 1; y < terrain.height - 1; y++) {
    for (let x = 1; x < terrain.width - 1; x++) {
      const pillar = y % 4 === 0 && x % 5 === 2 + (y % 8 === 0 ? 1 : 0);
      if (!pillar) terrain.set(x, y, Terrain.Floor);
    }
  }
}

interface CaveLink {
  from: number;
  to: number;
  stride: number;
}

/** Cross small wall ribs where the existing walking route takes a substantial detour. */
function carveLinks(terrain: Grid, count: number, rng: Rng): void {
  if (count === 0) return;
  const { width, height, cells } = terrain;
  const links: CaveLink[] = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const from = y * width + x;
      if (cells[from] !== Terrain.Floor) continue;
      for (const stride of [1, width]) {
        const boundary = stride === 1 ? width - 1 - x : height - 1 - y;
        let gap = 1;
        while (gap <= 3 && gap < boundary && cells[from + gap * stride] === Terrain.Wall) gap++;
        if (gap >= 2 && gap <= 4 && gap < boundary && cells[from + gap * stride] === Terrain.Floor) {
          links.push({ from, to: from + gap * stride, stride });
        }
      }
    }
  }
  const flood = new CaveFlood(terrain, true);
  for (const { from, to, stride } of rng.shuffle(links)) {
    if (cells[from + stride] !== Terrain.Wall) continue;
    flood.fill(from, (to - from) / stride + 3);
    if (flood.dist[to] !== -1) continue;
    for (let tile = from + stride; tile < to; tile += stride) cells[tile] = Terrain.Floor;
    if (--count === 0) break;
  }
}

export const GEN_CAVE = defineGenStep({
  id: 'gen.cave',
  name: 'Shape connected caves',
  description: 'Smooths seeded rock, opens links between passages, and finds irregular chambers and distant stair sites.',
  checkSize({ w, h }) {
    if ((w - 2) * (h - 2) < 2) throw new RangeError('caves need at least two tiles inside the wall border');
  },
  parse: caveParams,
  run(draft, params, rng) {
    const { width, height } = draft.terrain;
    const minimum = Math.max(2, Math.min((width - 2) * (height - 2) * 0.38, params.minPocketSize * params.targetPockets * 2));
    const terrain = draft.terrain;
    terrain.cells.fill(Terrain.Wall);
    for (let attempt = 0; attempt < MAX_LAYOUT_ATTEMPTS; attempt++) {
      const layout = smoothCave(width, height, params.wallShare, params.smoothingPasses, rng);
      const region = largestRegion(layout);
      if (region.length < minimum) continue;
      for (const tile of region) terrain.cells[tile] = Terrain.Floor;
      break;
    }
    if (!terrain.cells.includes(Terrain.Floor)) carveFallback(terrain);
    carveLinks(terrain, params.loopLinks, rng);
    draft.rooms = findCavePockets(terrain, params.minPocketSize, params.targetPockets);

    const [up, down] = caveStairEnds(terrain);
    draft.features.push(
      { def: DEFS.stairsUp, pos: up, feature: { kind: 'stairs', dir: 'up' } },
      { def: DEFS.stairsDown, pos: down, feature: { kind: 'stairs', dir: 'down' } },
    );
  },
});

/** Rebuilds generation-only pockets when preparing a return wave. `terrain` is the cave as generated: a spore bed counts as floor. */
export function builtCavePockets(type: FloorTypeDef, terrain: Grid): DraftRoom[] | undefined {
  const cave = type.steps.find((s) => s.step === GEN_CAVE.id);
  if (cave === undefined) return undefined;
  const { minPocketSize, targetPockets } = caveParams(cave.params);
  return findCavePockets(terrain, minPocketSize, targetPockets);
}
