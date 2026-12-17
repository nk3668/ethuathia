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
import { runDungeon } from '../floors/dungeon';
import type { StratumBossCtx, StratumBossHook } from '../floors/stratum';
import { miniBossFloors, siblingFloors } from '../items/exclusive';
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

/**
 * Walking distance (8-way steps over floor and deep-water tiles) from `from`, up to `limit`; -1 where unreached.
 * Water counts as walkable so a flooded floor's dry patches stay joined (ETH-137); callers place only on `Terrain.Floor`.
 */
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
      if (!terrain.inBounds(x, y) || dist.get(x, y) !== -1 || !isWalkable(terrain.get(x, y))) continue;
      dist.set(x, y, d + 1);
      queue.push({ x, y });
    }
  }
  return dist;
}

const isWalkable = (t: number): boolean => t === Terrain.Floor || t === Terrain.DeepWater;

/** The floor tile farthest by walking from `from` (ties: first in row order), or `undefined` if there is none. */
function farthestTile(terrain: Grid, from: Pos): Pos | undefined {
  const dist = stepsFrom(terrain, from, terrain.width * terrain.height);
  let best: Pos | undefined;
  let bestD = 0;
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      const d = dist.get(x, y);
      if (d > bestD && terrain.get(x, y) === Terrain.Floor) {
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
  // A guard that comes up short is reported to the dev sink (`ctx.report`), never silently dropped (ETH-137).
  const where = `${ctx.state.config.dungeonId ?? 'default dungeon'} ${ctx.floorId} seed ${ctx.state.seed}`;
  const report = (what: string): void => ctx.report?.(`${where}: ${what}`);
  const anchor = postAnchor(ctx);
  if (anchor === undefined) {
    report(`no post for ${boss.monster} (no stairs, goal, up stairs or start)`);
    return;
  }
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
      if (steps > 0 && terrain.get(x, y) === Terrain.Floor && !taken.has(key({ x, y }))) free.push({ pos: { x, y }, steps });
    }
  }
  // On a flooded floor the dry tiles within the radius can run out before a big guard is placed (water breaks the walk
  // to them), so the dry tiles in the same tether box that lie farther by steps follow (ETH-137). A floor with no
  // water never gets them: it is placed exactly as before.
  const homeRoom = postRect(terrain, anchor);
  const wet = terrain.cells.some((t) => t === Terrain.DeepWater);
  const extra = wet ? wideTiles(terrain, anchor, free, taken, homeRoom) : [];
  const spot = pickBossSpot(free, rng) ?? pickBossSpot(extra, rng);
  if (spot === undefined) {
    report(`no free tile for ${boss.monster}`);
    return;
  }

  const groupId = (plan.spawns ?? []).reduce((m, s) => Math.max(m, s.monster?.groupId ?? 0), 0) + 1;
  // The better loot table (ETH-052), from a loot stream of its own: tier 3, never moving a placement draw.
  const loot = withEliteLoot(
    undefined,
    eliteLootStream(ctx.state.seed, `${ctx.floorId}/boss`),
    {
      seed: ctx.state.seed,
      depth: ctx.depth,
      claimed: artifactsCarried((plan.spawns ?? []).map((s) => s.monster?.overlay)),
      exclusive: { dungeon: runDungeon(ctx.state).id, bossFloors: miniBossFloors(ctx.state), key: `${ctx.floorId}/boss`, floorId: ctx.floorId, siblings: siblingFloors(ctx.state, ctx.depth) },
    },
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
      let open = free.filter((f) => !taken.has(key(f.pos)));
      if (open.length === 0) {
        // Past the radius: the fewest steps from the post first, then the nearest the boss, as for the rest.
        open = extra.filter((f) => !taken.has(key(f.pos)));
        const least = Math.min(...open.map((f) => f.steps));
        open = open.filter((f) => f.steps === least);
      }
      if (open.length === 0) {
        // This kind is short; the groups after it still get their tiles.
        report(`guard ${def.id}: ${i} of ${n} placed for ${boss.monster}, no free tile`);
        break;
      }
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

/**
 * The dry tiles inside the tether box `room` that lie more than `POST_RADIUS` steps from the post (the walk crosses
 * water) and that `free` does not already hold, fewest steps first, so a guard never starts outside its box.
 */
function wideTiles(terrain: Grid, anchor: Pos, free: readonly { pos: Pos }[], taken: ReadonlySet<number>, room: Rect): { pos: Pos; steps: number }[] {
  const dist = stepsFrom(terrain, anchor, POST_RADIUS * 3);
  const near = new Set(free.map((f) => f.pos.y * terrain.width + f.pos.x));
  const out: { pos: Pos; steps: number }[] = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const steps = dist.get(x, y);
      const k = y * terrain.width + x;
      if (steps > 0 && terrain.get(x, y) === Terrain.Floor && !near.has(k) && !taken.has(k)) out.push({ pos: { x, y }, steps });
    }
  }
  return out.sort((a, b) => a.steps - b.steps || a.pos.y - b.pos.y || a.pos.x - b.pos.x);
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
