/**
 * Where a bonus section's gate goes (ETH-302): a wall tile beside a reachable dry floor tile, with a
 * straight run of solid rock from it to the right or bottom edge of the floor. Nothing on that run
 * may touch another open tile, diagonals included, so carving it later opens no other way. The tiles
 * beside the approach along that wall hold no door or stairs.
 */
import { DIRS_4, DIRS_8, Grid } from '../../core';
import type { Pos, Rng } from '../../core';
import type { FloorPlan } from '../floorText';
import { Terrain } from '../state';
import type { SectionSide } from '../state';

/** Gates whose tunnel is at most this much longer than the shortest are all candidates, so they vary. */
const TUNNEL_SLACK = 6;

export interface GateSite {
  /** A wall tile of the floor. */
  gate: Pos;
  /** The floor tile it opens off. */
  approach: Pos;
}

/** Where the floor is entered: the up stairs, else the first start, else the first dry tile. */
export function planEntry(plan: FloorPlan): Pos | undefined {
  const stairs = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up');
  const start = stairs?.pos ?? plan.starts[0];
  if (start !== undefined) return start;
  const { terrain } = plan;
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) if (terrain.get(x, y) === Terrain.Floor) return { x, y };
  }
  return undefined;
}

/** Every open tile reachable from `from` in four directions. */
export function reachableFrom(terrain: Grid, from: Pos): Grid {
  const seen = new Grid(terrain.width, terrain.height, 'u8');
  seen.set(from.x, from.y, 1);
  const queue: Pos[] = [from];
  for (const p of queue) {
    for (const d of DIRS_4) {
      const x = p.x + d.x;
      const y = p.y + d.y;
      if (!terrain.inBounds(x, y) || seen.get(x, y) === 1 || terrain.get(x, y) === Terrain.Wall) continue;
      seen.set(x, y, 1);
      queue.push({ x, y });
    }
  }
  return seen;
}

/** The step from the floor towards a section on `side`. */
export function sideStep(side: SectionSide): Pos {
  return side === 'right' ? { x: 1, y: 0 } : { x: 0, y: 1 };
}

/** The tiles from the gate to the floor's edge if the run from `approach` is clean, else 0. */
function clearRun(terrain: Grid, approach: Pos, side: SectionSide): number {
  const d = sideStep(side);
  // Along the wall the gate is in.
  const across = { x: d.y, y: d.x };
  let length = 0;
  for (let k = 1; ; k++) {
    const x = approach.x + d.x * k;
    const y = approach.y + d.y * k;
    if (!terrain.inBounds(x, y)) return length;
    if (terrain.get(x, y) !== Terrain.Wall) return 0;
    for (const n of DIRS_8) {
      const nx = x + n.x;
      const ny = y + n.y;
      if (!terrain.inBounds(nx, ny) || terrain.get(nx, ny) === Terrain.Wall) continue;
      // The gate alone may touch open ground: its approach and the tiles beside that along the wall.
      const beside = [-1, 0, 1].some((s) => nx === approach.x + across.x * s && ny === approach.y + across.y * s);
      if (k !== 1 || !beside) return 0;
    }
    length++;
  }
}

/** A gate for a section on `side`, or `undefined` if no floor tile has a clean run. Draws once from `rng` when one does. */
export function findGate(plan: FloorPlan, side: SectionSide, rng: Rng): GateSite | undefined {
  const entry = planEntry(plan);
  if (entry === undefined) return undefined;
  const { terrain } = plan;
  const reach = reachableFrom(terrain, entry);
  const key = (p: Pos) => p.y * terrain.width + p.x;
  const taken = new Set([...plan.features.map((f) => key(f.pos)), ...(plan.items ?? []).map((i) => key(i.pos))]);
  // A gate diagonal to a doorway or the stairs would read as part of it.
  const ways = new Set(plan.features.filter((f) => f.feature.kind === 'door' || f.feature.kind === 'stairs').map((f) => key(f.pos)));
  const d = sideStep(side);
  const besideWay = (p: Pos) => [-1, 1].some((s) => terrain.inBounds(p.x + d.y * s, p.y + d.x * s) && ways.has(key({ x: p.x + d.y * s, y: p.y + d.x * s })));
  const sites: { approach: Pos; length: number }[] = [];
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      if (terrain.get(x, y) !== Terrain.Floor || reach.get(x, y) !== 1 || taken.has(key({ x, y })) || besideWay({ x, y })) continue;
      const length = clearRun(terrain, { x, y }, side);
      if (length > 0) sites.push({ approach: { x, y }, length });
    }
  }
  if (sites.length === 0) return undefined;
  const shortest = sites.reduce((n, s) => Math.min(n, s.length), Infinity);
  const { approach } = rng.pick(sites.filter((s) => s.length <= shortest + TUNNEL_SLACK));
  return { approach, gate: { x: approach.x + d.x, y: approach.y + d.y } };
}
