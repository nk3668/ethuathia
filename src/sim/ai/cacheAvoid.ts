/**
 * Steering around a guarded cache (ETH-045): what the Cautious and Delve stances (`avoidCache` in
 * their params) do about a cache room the party has seen.
 *
 * - The unexplored ground inside the cache's room stops counting as frontier, as long as the party
 *   has anywhere else to explore, or the stairs down are known. If neither holds the room may be the
 *   only way on, so it is explored like any other.
 * - Every tile of the room costs `CACHE_ROOM_STEP_COST` more to path through, so any other route
 *   wins, but a route through is still taken when it is the only one.
 *
 * Only what is visible on the map is read: the remembered cache marker and its room. Never what lies
 * in the cache (the artifact is just an unidentified item), so this can't tell the AI anything hidden.
 * The explore action credits the decision to the stance (`Resolved.option`), so the trace names it
 * and the option's hit count goes up.
 */
import type { Pos } from '../../core';
import { getMemory, knownFeatures } from '../perception';
import type { AiCtx } from './types';
import { stanceParamOf } from './stanceParams';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { isRouteStairs } from '../floors/route';

/** Extra path cost per tile of an avoided cache room (a corridor step costs 1). */
export const CACHE_ROOM_STEP_COST = 30;

/** The trace phrase for a skirted cache. */
export const CACHE_AVOID_TEXT = 'avoiding the guarded cache';

interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The rooms of unopened caches the party remembers on the actor's floor, when its stance avoids them. */
export function avoidedCacheRooms(ctx: Pick<AiCtx, 'state' | 'actor'>): Room[] {
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || stanceParamOf(actor, 'avoidCache', 0) <= 0) return [];
  const rooms: Room[] = [];
  for (const remembered of Object.values(getMemory(state, actor.floor).features)) {
    const f = remembered.feature;
    if (f.kind === 'cache' && !f.open) rooms.push(f.room);
  }
  return rooms;
}

const inAny = (rooms: readonly Room[], p: Pos): boolean => rooms.some((r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h);

/** Path-cost penalty (`pathPenalties`): the avoided cache rooms cost extra to cross. */
export function penalizeCacheRooms(ctx: AiCtx, paths: PathGrid): void {
  const rooms = avoidedCacheRooms(ctx);
  if (rooms.length === 0) return;
  const { actor } = ctx;
  const { width, height, cost } = paths;
  for (const r of rooms) {
    for (let y = Math.max(0, r.y); y < Math.min(height, r.y + r.h); y++) {
      for (let x = Math.max(0, r.x); x < Math.min(width, r.x + r.w); x++) {
        if (x === actor.pos.x && y === actor.pos.y) continue;
        const i = y * width + x;
        const c = cost[i] as number;
        if (c !== 0) cost[i] = Math.min(0xffff, c + CACHE_ROOM_STEP_COST);
      }
    }
  }
}

/** The remembered stairs down on the actor's floor. */
function knownStairsDown(ctx: Pick<AiCtx, 'state' | 'actor'>): Pos[] {
  const { width } = getMemory(ctx.state, ctx.actor.floor).terrain;
  return Object.entries(knownFeatures(getMemory(ctx.state, ctx.actor.floor)))
    .filter(([, r]) => r.feature.kind === 'stairs' && r.feature.dir === 'down' && isRouteStairs(ctx.state, ctx.actor.floor, r.feature))
    .map(([i]) => ({ x: Number(i) % width, y: Math.floor(Number(i) / width) }));
}

/**
 * `raw` frontier tiles with an avoided cache room's left out, and the phrase to put in the trace
 * when that changed anything (`null` otherwise). The room is skirted only if the party can still
 * make progress without it: some frontier tile outside it, or the stairs down, is reachable from the
 * actor (a stairs tile that is only revealed, or ground cut off from the party, doesn't count).
 * Otherwise the room may be the only way on and `raw` is returned whole.
 */
export function skirtCaches(ctx: Pick<AiCtx, 'state' | 'actor'>, raw: Pos[], paths: PathGrid): { tiles: Pos[]; skirted: string | null } {
  const rooms = avoidedCacheRooms(ctx);
  if (rooms.length === 0) return { tiles: raw, skirted: null };
  const outside = raw.filter((p) => !inAny(rooms, p));
  if (outside.length === raw.length) return { tiles: raw, skirted: null };
  const fromActor = buildGoalMap(paths, [ctx.actor.pos]);
  const reaches = (p: Pos): boolean => fromActor.get(p.x, p.y) !== UNREACHABLE;
  const reachable = outside.filter(reaches);
  if (reachable.length > 0 || knownStairsDown(ctx).some(reaches)) return { tiles: reachable, skirted: CACHE_AVOID_TEXT };
  return { tiles: raw, skirted: null };
}
