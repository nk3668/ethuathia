/**
 * `quests.foe` (ETH-026): puts each selected slay contract's foe and its guard on one floor of the
 * foe's stratum, never its last (the mini-boss stands there). Which floor is one draw per run and
 * contract, from a stream of its own; where on it, a stream of the floor's. It only appends spawns,
 * so it moves no other draw and a run without the contract is unchanged.
 *
 * Hand-built floors get none, like a mini-boss, and neither does a stratum cut to one floor by a
 * depth override (that floor is its last).
 */
import { Rng } from '../../core';
import type { Grid, Pos } from '../../core';
import { MONSTERS } from '../../content';
import type { ContractFoe } from '../../content';
import { artifactsCarried, eliteLootStream, withEliteLoot } from '../combat/eliteLoot';
import { POST_RADIUS, postRect, stepsFrom } from '../combat/miniBoss';
import { newMonster } from '../combat/monsters';
import type { FloorPlanHook } from '../domain';
import { floorNode, floorTextAt } from '../floors/dungeon';
import { floorSpan } from '../floors/stratum';
import type { FloorPlan } from '../floorText';
import { Terrain } from '../state';
import type { FloorId, RunState } from '../state';
import { configContracts, contractDef } from './contracts';

/** The elite loot tier a foe carries. It never rolls a dungeon's exclusive artifact. */
export const FOE_LOOT_TIER = 2;

/** How near a way in or on the foe's guard may stand, in tiles, when there is room farther off. */
const WAY_CLEARANCE = 4;

/** The floor depth contract `id`'s foe stands on, given its stratum spans `from`..`to`, or `null` for a one-floor span. */
export function foeDepth(seed: number, id: string, span: { from: number; to: number }): number | null {
  return span.from >= span.to ? null : Rng.seeded(seed, `contracts/foe/${id}`).int(span.from, span.to - 1);
}

const apart = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function placeFoe(state: RunState, floorId: FloorId, id: string, foe: ContractFoe, plan: FloorPlan): void {
  const terrain: Grid = plan.terrain;
  const key = (p: Pos) => p.y * terrain.width + p.x;
  const taken = new Set<number>();
  for (const f of plan.features) taken.add(key(f.pos));
  for (const s of plan.starts) taken.add(key(s));
  for (const i of plan.items ?? []) taken.add(key(i.pos));
  for (const s of plan.spawns ?? []) taken.add(key(s.pos));

  const stairs = (dir: 'up' | 'down') => plan.features.filter((f) => f.feature.kind === 'stairs' && f.feature.dir === dir).map((f) => f.pos);
  const ways = [...plan.starts, ...stairs('up'), ...stairs('down')];
  const arrival = stairs('up')[0] ?? plan.starts[0];
  if (arrival === undefined) return;
  /** The free floor tiles `dist` reaches (from step 1 on). */
  const open = (dist: Grid): Pos[] => {
    const out: Pos[] = [];
    for (let y = 0; y < terrain.height; y++) {
      for (let x = 0; x < terrain.width; x++) {
        if (dist.get(x, y) > 0 && terrain.get(x, y) === Terrain.Floor && !taken.has(key({ x, y }))) out.push({ x, y });
      }
    }
    return out;
  };
  const clear = (tiles: readonly Pos[], by: number) => tiles.filter((p) => ways.every((w) => apart(p, w) > by));
  const report = (what: string): void => void (plan.notes ??= []).push(`${floorId} seed ${state.seed}: ${what}`);
  // Well away from the way in and the way on, so the foe's hall holds neither; nearer only on a floor with no such room.
  const reachable = open(stepsFrom(terrain, arrival, terrain.width * terrain.height));
  const pool = [clear(reachable, POST_RADIUS), clear(reachable, WAY_CLEARANCE), reachable].find((t) => t.length > 0);
  if (pool === undefined) return report(`no free tile for ${foe.monster}`);
  const rng = Rng.seeded(state.seed, `contracts/foe/${id}/${floorId}`);
  const post = rng.pick(pool);

  const groupId = (plan.spawns ?? []).reduce((m, s) => Math.max(m, s.monster?.groupId ?? 0), 0) + 1;
  const homeRoom = postRect(terrain, post);
  const loot = withEliteLoot(
    undefined,
    eliteLootStream(state.seed, `${floorId}/foe/${foe.monster}`),
    { seed: state.seed, depth: floorNode(state, floorId).depth, claimed: artifactsCarried((plan.spawns ?? []).map((s) => s.monster?.overlay)) },
    FOE_LOOT_TIER,
  );
  const overlay = (loot?.carries?.length ?? 0) > 0 ? { ...loot, lootTier: FOE_LOOT_TIER } : undefined;
  const spawn = newMonster(MONSTERS.get(foe.monster), post, overlay, { groupId, homeRoom });
  if (spawn.monster !== undefined) spawn.monster.post = { x: post.x, y: post.y };
  plan.spawns = [...(plan.spawns ?? []), spawn];
  taken.add(key(post));

  const near = stepsFrom(terrain, post, POST_RADIUS);
  for (const guard of foe.guards) {
    const def = MONSTERS.get(guard.monster);
    for (let i = 0; i < guard.count; i++) {
      const free = open(near);
      const fair = clear(free, WAY_CLEARANCE);
      const from = fair.length > 0 ? fair : free;
      if (from.length === 0) {
        report(`guard ${def.id}: ${i} of ${guard.count} placed for ${foe.monster}, no free tile`);
        break;
      }
      const least = Math.min(...from.map((p) => near.get(p.x, p.y)));
      const pos = rng.pick(from.filter((p) => near.get(p.x, p.y) <= least + 1));
      taken.add(key(pos));
      plan.spawns = [...(plan.spawns ?? []), newMonster(def, pos, undefined, { groupId, homeRoom })];
    }
  }
}

/** `quests.foe`: see the module comment. */
export const FOE_PLAN_HOOK: FloorPlanHook = {
  id: 'quests.foe',
  apply(state, floorId, plan) {
    if (state.config.monsters === false || floorTextAt(state, floorId) !== undefined) return;
    for (const id of configContracts(state.config)) {
      const { foe } = contractDef(id);
      if (foe === undefined) continue;
      // The floor's own stratum, not its depth's: the two branches of a fork share depths.
      const span = floorSpan(state, floorId);
      if (span?.stratum !== foe.stratum || foeDepth(state.seed, id, span) !== floorNode(state, floorId).depth) continue;
      placeFoe(state, floorId, id, foe, plan);
    }
  },
};
