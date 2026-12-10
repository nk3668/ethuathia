/**
 * Stratum mini-bosses (ETH-041): on the last floor of each stratum, the stratum's unique stands by
 * the stairs down with its guard, as `bestiary.mini_boss` on the stratum boss hook (ETH-229).
 *
 * Placement is deterministic from the run seed and the floor id alone (`ctx.rng`), and the boss
 * is only ever planned on that one floor, so it exists once per run however floors are reached.
 * The boss and its guard share a `groupId`, hold their post (`homeRoom`) and are never asleep:
 * anything that wakes or sleeps a room's monsters (ETH-097) must leave a group that holds a unique
 * alone (`isBossGroup`).
 *
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import { DIRS_8, Grid } from '../../core';
import type { Pos, Rng } from '../../core';
import { MINI_BOSS_LOOT_TIER, MONSTERS } from '../../content';
import type { StratumBossCtx, StratumBossHook } from '../floors/stratum';
import type { Rect } from '../gen/types';
import { Terrain } from '../state';
import { artifactsCarried, eliteLootStream, withEliteLoot } from './eliteLoot';
import { newMonster } from './monsters';

/** How far from its anchor (the stairs down, the goal) the boss and its guard stand, in steps. */
const POST_RADIUS = 6;

/** The nearest the boss stands to its anchor: not on the stairs, and not in the doorway either. */
const BOSS_MIN_STEPS = 2;
const BOSS_MAX_STEPS = 3;

/** True when the group `groupId` on a floor's spawns includes a unique, i.e. it is a mini-boss's group and never sleeps. */
export function isBossGroup(spawns: readonly { def: string; monster?: { groupId?: number } }[], groupId: number | undefined): boolean {
  if (groupId === undefined) return false;
  return spawns.some((s) => s.monster?.groupId === groupId && MONSTERS.has(s.def) && MONSTERS.get(s.def).unique === true);
}

/** Walking distance (8-way steps over floor tiles) from `from`, up to `limit`; -1 where unreached. */
function stepsFrom(terrain: Grid, from: Pos, limit: number): Grid {
  const dist = new Grid(terrain.width, terrain.height, 'i32', -1);
  dist.set(from.x, from.y, 0);
  const queue: Pos[] = [from];
  for (const p of queue) {
    const d = dist.get(p.x, p.y);
    if (d >= limit) continue;
    for (const dir of DIRS_8) {
      const x = p.x + dir.x;
      const y = p.y + dir.y;
      if (!terrain.inBounds(x, y) || dist.get(x, y) !== -1 || terrain.get(x, y) !== Terrain.Floor) continue;
      dist.set(x, y, d + 1);
      queue.push({ x, y });
    }
  }
  return dist;
}

/** The floor tile farthest by walking from `from` (ties: first in row order), or `undefined` if there is none. */
function farthestTile(terrain: Grid, from: Pos): Pos | undefined {
  const dist = stepsFrom(terrain, from, terrain.width * terrain.height);
  let best: Pos | undefined;
  let bestD = 0;
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      const d = dist.get(x, y);
      if (d > bestD) {
        bestD = d;
        best = { x, y };
      }
    }
  }
  return best;
}

/** The post the boss guards: the stairs down, else the goal (the relic), else the far end of the floor. */
function postAnchor(ctx: StratumBossCtx): Pos | undefined {
  if (ctx.stairsDown !== undefined) return ctx.stairsDown;
  if (ctx.goal !== undefined) return ctx.goal;
  const { plan } = ctx;
  const up = plan.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up')?.pos ?? plan.starts[0];
  return up === undefined ? undefined : farthestTile(plan.terrain, up);
}

/** Places the boss and its guard of `ctx.stratum.miniBoss` on `ctx.plan.spawns`. A no-op for a stratum without one. */
function placeMiniBoss(ctx: StratumBossCtx): void {
  const boss = ctx.stratum.miniBoss;
  if (boss === undefined || !MONSTERS.has(boss.monster)) return;
  const { plan, rng } = ctx;
  const anchor = postAnchor(ctx);
  if (anchor === undefined) return;
  const terrain = plan.terrain;
  const key = (p: Pos) => p.y * terrain.width + p.x;
  const taken = new Set<number>();
  for (const f of plan.features) taken.add(key(f.pos));
  for (const s of plan.starts) taken.add(key(s));
  for (const i of plan.items ?? []) taken.add(key(i.pos));
  for (const s of plan.spawns ?? []) taken.add(key(s.pos));
  taken.add(key(anchor));

  const dist = stepsFrom(terrain, anchor, POST_RADIUS);
  const free: { pos: Pos; steps: number }[] = [];
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      const steps = dist.get(x, y);
      if (steps > 0 && !taken.has(key({ x, y }))) free.push({ pos: { x, y }, steps });
    }
  }
  const spot = pickBossSpot(free, rng);
  if (spot === undefined) return;

  const groupId = (plan.spawns ?? []).reduce((m, s) => Math.max(m, s.monster?.groupId ?? 0), 0) + 1;
  const homeRoom = postRect(terrain, anchor);
  // The better loot table (ETH-052), from a loot stream of its own: tier 3, never moving a placement draw.
  const loot = withEliteLoot(
    undefined,
    eliteLootStream(ctx.state.seed, `${ctx.floorId}/boss`),
    { seed: ctx.state.seed, depth: ctx.depth, claimed: artifactsCarried((plan.spawns ?? []).map((s) => s.monster?.overlay)) },
    MINI_BOSS_LOOT_TIER,
  );
  // Its loot tier rides on the overlay only when it carries something, so a boss that carries nothing stays plain.
  const overlay = (loot?.carries?.length ?? 0) > 0 ? { ...loot, lootTier: MINI_BOSS_LOOT_TIER } : undefined;
  plan.spawns = [...(plan.spawns ?? []), newMonster(MONSTERS.get(boss.monster), spot, overlay, { groupId, homeRoom })];
  taken.add(key(spot));

  for (const g of boss.guards) {
    if (!MONSTERS.has(g.monster)) continue;
    const def = MONSTERS.get(g.monster);
    const n = rng.int(g.count.min, g.count.max);
    for (let i = 0; i < n; i++) {
      const open = free.filter((f) => !taken.has(key(f.pos)));
      if (open.length === 0) return;
      const near = open
        .map((f) => ({ pos: f.pos, d: Math.max(Math.abs(f.pos.x - spot.x), Math.abs(f.pos.y - spot.y)) }))
        .sort((a, b) => a.d - b.d || key(a.pos) - key(b.pos));
      const nearest = (near[0] as { d: number }).d;
      const pos = rng.pick(near.filter((c) => c.d <= nearest + 1)).pos;
      taken.add(key(pos));
      plan.spawns = [...(plan.spawns ?? []), newMonster(def, pos, undefined, { groupId, homeRoom })];
    }
  }
}

/** A tile the boss stands on: 2 to 3 steps from the anchor if there is one, else the nearest free tile past the doorway. */
function pickBossSpot(free: readonly { pos: Pos; steps: number }[], rng: Rng): Pos | undefined {
  if (free.length === 0) return undefined;
  const sorted = [...free].sort((a, b) => a.pos.y - b.pos.y || a.pos.x - b.pos.x);
  const inBand = sorted.filter((f) => f.steps >= BOSS_MIN_STEPS && f.steps <= BOSS_MAX_STEPS);
  if (inBand.length > 0) return rng.pick(inBand).pos;
  const least = Math.min(...sorted.map((f) => f.steps));
  return rng.pick(sorted.filter((f) => f.steps === least)).pos;
}

/** The box around the post that the group is tethered to, kept inside the floor. */
function postRect(terrain: Grid, anchor: Pos): Rect {
  const x = Math.max(0, anchor.x - POST_RADIUS);
  const y = Math.max(0, anchor.y - POST_RADIUS);
  return { x, y, w: Math.min(terrain.width, anchor.x + POST_RADIUS + 1) - x, h: Math.min(terrain.height, anchor.y + POST_RADIUS + 1) - y };
}

/** `bestiary.mini_boss`: the stratum's unique and its guard, on the last floor of the stratum. */
export const MINI_BOSS_HOOK: StratumBossHook = {
  id: 'bestiary.mini_boss',
  apply: placeMiniBoss,
};
