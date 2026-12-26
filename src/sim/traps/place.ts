/**
 * Placing a floor's traps (ETH-046): the last thing `planFloor` does, on a stream of its own, so turning traps on
 * moves no wall, spawn or item. Only generated floors get them.
 */
import { TRAP_LEDGER_PERCENT, TRAPS, configTrapLedger, trapDamagePercent } from '../../content';
import { Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import type { FloorPlan } from '../floorText';
import { isWalkable, Terrain } from '../state';
import type { FloorId, HiddenTrap, RunState } from '../state';

/** The first floor with traps. */
export const TRAP_MIN_DEPTH = 2;
const MIN_PER_FLOOR = 1;
const MAX_PER_FLOOR = 3;
/** No trap this near (tiles) to stairs or a gate. */
export const TRAP_CLEARANCE = 2;
/** How far outside a guarded cache's room still counts as the approach to it. */
const CACHE_APPROACH = 3;
/** How much likelier a tile is than open floor. */
const CACHE_WEIGHT = 6;
const CORRIDOR_WEIGHT = 3;

/** True for a tile that no 2x2 square of open ground takes in. */
export function isCorridor(plan: FloorPlan, x: number, y: number): boolean {
  const { terrain } = plan;
  const open = (px: number, py: number): boolean => terrain.inBounds(px, py) && isWalkable(terrain.get(px, py));
  return ![-1, 0].some((dy) => [-1, 0].some((dx) => open(x + dx, y + dy) && open(x + dx + 1, y + dy) && open(x + dx, y + dy + 1) && open(x + dx + 1, y + dy + 1)));
}

const gap = (a: Pos, b: Pos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Each tile a trap may go on, with its weight. */
export function trapCandidates(plan: FloorPlan): { pos: Pos; weight: number }[] {
  const { terrain } = plan;
  const taken = new Set<string>();
  const key = (p: Pos) => `${p.x},${p.y}`;
  for (const f of plan.features) taken.add(key(f.pos));
  for (const i of plan.items ?? []) taken.add(key(i.pos));
  for (const s of plan.spawns ?? []) taken.add(key(s.pos));
  const clear = plan.features.filter((f) => f.feature.kind === 'stairs' || f.feature.kind === 'gate').map((f) => f.pos);
  if (plan.section !== undefined) clear.push(plan.section.gate);
  const rooms = plan.features.flatMap((f) => (f.feature.kind === 'cache' ? [f.feature.room] : []));
  const out: { pos: Pos; weight: number }[] = [];
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      const pos = { x, y };
      if (terrain.get(x, y) !== Terrain.Floor || taken.has(key(pos)) || clear.some((c) => gap(c, pos) <= TRAP_CLEARANCE)) continue;
      const approach = rooms.some((r) => {
        const dx = Math.max(r.x - x, 0, x - (r.x + r.w - 1));
        const dy = Math.max(r.y - y, 0, y - (r.y + r.h - 1));
        const out = Math.max(dx, dy);
        return out >= 1 && out <= CACHE_APPROACH;
      });
      out.push({ pos, weight: approach ? CACHE_WEIGHT : isCorridor(plan, x, y) ? CORRIDOR_WEIGHT : 1 });
    }
  }
  return out;
}

/** The traps for a floor of `plan` at `depth` and `danger`. Changes nothing. */
export function placeTraps(state: RunState, floorId: FloorId, plan: FloorPlan, depth: number, danger: number): HiddenTrap[] {
  if (state.config.traps !== true || depth < TRAP_MIN_DEPTH) return [];
  const kinds = TRAPS.all().filter((t) => danger >= t.minDanger);
  if (kinds.length === 0) return [];
  const rng = new Rng(seedState(state.seed, `traps/${floorId}`));
  const candidates = trapCandidates(plan);
  const ledger = configTrapLedger(state.config.trapLedger) * TRAP_LEDGER_PERCENT;
  const traps: HiddenTrap[] = [];
  for (let n = rng.int(MIN_PER_FLOOR, MAX_PER_FLOOR); n > 0 && candidates.length > 0; n--) {
    let roll = rng.int(0, candidates.reduce((sum, c) => sum + c.weight, 0) - 1);
    const i = candidates.findIndex((c) => (roll -= c.weight) < 0);
    const [{ pos }] = candidates.splice(i, 1) as [{ pos: Pos; weight: number }];
    const kind = kinds[rng.int(0, kinds.length - 1)] as (typeof kinds)[number];
    // The mark's roll is fixed by the tile, so a higher rank keeps every mark a lower one made.
    const marked = new Rng(seedState(state.seed, `traps/ledger/${floorId}/${pos.x},${pos.y}`)).int(0, 99) < ledger;
    traps.push({
      def: kind.id,
      pos,
      ...(kind.effect.kind === 'damage' ? { percent: Math.round(trapDamagePercent(kind.effect, danger) * 10) / 10 } : {}),
      ...(marked ? { ledger: true as const } : {}),
    });
  }
  return traps;
}
