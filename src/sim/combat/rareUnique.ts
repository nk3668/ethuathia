/**
 * Rare uniques (ETH-109): a unique with `MonsterDef.rare` (Ethan) turns up on one floor of a few
 * runs, as the `bestiary.rare_unique` floor plan hook.
 *
 * Whether a run has one, and on which floor, is a pure function of the run seed and the def
 * (`rareUniqueRun`): one stream named for both, so the answer is the same on every call and in any
 * floor build order, like `artifactFloor`. The unique carries its `drop` artifact in its overlay, so
 * it is dropped unidentified when the unique dies (`death.ts`).
 *
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import { Rng } from '../../core';
import type { Grid, Pos } from '../../core';
import { ARTIFACTS, MONSTERS } from '../../content';
import type { MonsterDef } from '../../content';
import type { FloorPlanHook } from '../domain';
import { dungeonDepth, floorNode, floorTextAt } from '../floors/dungeon';
import { makeArtifact } from '../items/artifact';
import { Terrain } from '../state';
import { newMonster } from './monsters';

/** The floor depth `def` stands on in the run with `seed` (a dungeon `bottom` floors deep), or `null` for a run without it. */
export function rareUniqueRun(seed: number, def: MonsterDef, bottom: number): number | null {
  const rare = def.rare;
  if (rare === undefined) return null;
  const rng = Rng.seeded(seed, `bestiary/rare/${def.id}`);
  if (!rng.chance(rare.chance)) return null;
  const last = Math.min(rare.depth.max ?? bottom, bottom);
  return rare.depth.min > last ? null : rng.int(rare.depth.min, last);
}

/** The rare uniques that stand on floor depth `depth` of this run, in registration order. */
export function rareUniquesOn(seed: number, bottom: number, depth: number): MonsterDef[] {
  return MONSTERS.all().filter((m) => m.rare !== undefined && rareUniqueRun(seed, m, bottom) === depth);
}

/** A free floor tile at least 4 steps away from the arrival points if there is one, else any free tile. */
function freeTile(plan: Parameters<FloorPlanHook['apply']>[2], rng: Rng): Pos | undefined {
  const terrain: Grid = plan.terrain;
  const key = (p: Pos) => p.y * terrain.width + p.x;
  const taken = new Set<number>();
  for (const f of plan.features) taken.add(key(f.pos));
  for (const s of plan.starts) taken.add(key(s));
  for (const i of plan.items ?? []) taken.add(key(i.pos));
  for (const s of plan.spawns ?? []) taken.add(key(s.pos));
  const arrivals = [...plan.starts, ...plan.features.filter((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up').map((f) => f.pos)];
  const free: Pos[] = [];
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      if (terrain.get(x, y) === Terrain.Floor && !taken.has(key({ x, y }))) free.push({ x, y });
    }
  }
  const far = free.filter((p) => arrivals.every((a) => Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) >= 4));
  const pool = far.length > 0 ? far : free;
  return pool.length === 0 ? undefined : rng.pick(pool);
}

/** `bestiary.rare_unique`: puts the run's rare unique, with its artifact, on its floor. */
export const RARE_UNIQUE_HOOK: FloorPlanHook = {
  id: 'bestiary.rare_unique',
  apply(state, floorId, plan) {
    if (state.config.monsters === false) return;
    const node = floorNode(state, floorId);
    if (floorTextAt(state, node.depth) !== undefined) return;
    for (const def of rareUniquesOn(state.seed, dungeonDepth(state), node.depth)) {
      const pos = freeTile(plan, Rng.seeded(state.seed, `bestiary/rare/${def.id}/${floorId}`));
      if (pos === undefined) continue;
      const drop = def.rare?.drop;
      const overlay = drop !== undefined && ARTIFACTS.has(drop) ? { carries: [makeArtifact(ARTIFACTS.get(drop))] } : undefined;
      plan.spawns = [...(plan.spawns ?? []), newMonster(def, pos, overlay)];
    }
  },
};
