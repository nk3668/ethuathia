/**
 * AI awareness for ground zones (ETH-209):
 * - Adventurers standing in a harmful ground zone step out (`cond.in_harmful_zone` -> `act.leave_zone`),
 *   and habits yield while standing in one (`habitYields`).
 * - Adventurers below `HELPFUL_ZONE_HP_PERCENT` with a nearby visible helpful zone step into it
 *   (`cond.hurt_near_helpful_zone` -> `act.seek_helpful_zone`), holding in a healing zone while
 *   calm and still wounded. Out of combat (no foe in sight), only healing zones are sought; and
 *   seeking/holding yields to `cond.heading_out` and `cond.party_scattered`.
 * - `penalizeHarmfulZones` raises `aiPathGrid` cost on visible harmful zone tiles so normal
 *   pathing routes around them when another way exists.
 */
import { DIRS_8 } from '../../core';
import type { Pos } from '../../core';
import { aiPathGrid, followMap } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ConditionDef, DecisionCache, Resolved, RuleActionDef } from '../ai/types';
import { stepBlocker } from '../coreActions';
import { blockerAt, getFloor } from '../entities';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { cachedPartyVisible } from '../perception';
import { CONDITIONS } from '../registries';
import type { ActorEntity, FloorId, RunState } from '../state';
import { immobilizingStatus } from '../stats/statuses';
import { adjacentEnemies, distance, hpPercent, visibleEnemies } from './rules';
import {
  cachedZoneTileKeys,
  cachedZoneTiles,
  zoneCovers,
  zoneHarmfulFor,
  zoneHealsActor,
  zoneHelpfulFor,
  zonesOnFloor,
} from './zones';
import type { GroundZoneRecord } from './zones';

/** HP threshold (%) below which an adventurer seeks a nearby helpful ground zone. */
export const HELPFUL_ZONE_HP_PERCENT = 80;
/** Maximum pathing steps to detour into a nearby helpful ground zone. */
export const HELPFUL_ZONE_SEEK_RANGE = 6;
/** Maximum pathing steps when searching for a safe tile outside a multi-tile hazard. */
export const ZONE_ESCAPE_RANGE = 6;
/** Extra `aiPathGrid` cost for stepping onto a visible harmful ground zone tile. */
export const HARMFUL_ZONE_STEP_COST = 12;

/** Active zones on `actor`'s floor covering `pos` that harm `actor`. */
export function harmfulZonesAt(state: RunState, actor: ActorEntity, pos: Pos = actor.pos): GroundZoneRecord[] {
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return [];
  return list.filter((z) => z.floor === actor.floor && zoneHarmfulFor(z, actor) && zoneCovers(state, z, pos));
}

/** True when `actor` stands inside an active ground zone that harms it. */
export function inHarmfulZone(state: RunState, actor: ActorEntity): boolean {
  return harmfulZonesAt(state, actor).length > 0;
}

const ZONE_SEEK_YIELD_CONDS = ['cond.heading_out', 'cond.party_scattered'] as const;

function zoneSeekYields(ctx: AiCtx): boolean {
  return ZONE_SEEK_YIELD_CONDS.some((id) => CONDITIONS.has(id) && CONDITIONS.get(id).evaluate(ctx, undefined).ok);
}

function visibleHarmfulTileKeys(state: RunState, actor: ActorEntity, floorId: FloorId, cache?: DecisionCache): Set<number> {
  const keys = new Set<number>();
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return keys;
  const visible = cachedPartyVisible(state, floorId, cache);
  const { width } = getFloor(state, floorId).terrain;
  for (const z of list) {
    if (z.floor !== floorId || !zoneHarmfulFor(z, actor)) continue;
    for (const t of cachedZoneTiles(state, floorId, z.pos, z.radius, cache)) {
      const k = t.y * width + t.x;
      if (visible.cells[k] === 1 || (t.x === actor.pos.x && t.y === actor.pos.y)) keys.add(k);
    }
  }
  return keys;
}

/**
 * Path-cost penalty registered on `COMBAT_DOMAIN.pathPenalties`: adds `HARMFUL_ZONE_STEP_COST` to
 * visible tiles covered by zones harmful to `ctx.actor` (never blocking `actor.pos`).
 */
export function penalizeHarmfulZones(ctx: AiCtx, paths: PathGrid): void {
  const { state, actor, cache } = ctx;
  if (actor.actor.faction !== 'party') return;
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return;
  const visible = cachedPartyVisible(state, actor.floor, cache);
  const { width, height, cost } = paths;
  for (const z of list) {
    if (z.floor !== actor.floor || !zoneHarmfulFor(z, actor)) continue;
    for (const t of cachedZoneTiles(state, actor.floor, z.pos, z.radius, cache)) {
      if (t.x === actor.pos.x && t.y === actor.pos.y) continue;
      if (t.x < 0 || t.y < 0 || t.x >= width || t.y >= height) continue;
      const i = t.y * width + t.x;
      if (visible.cells[i] !== 1) continue;
      const c = cost[i] as number;
      if (c !== 0) cost[i] = Math.min(0xffff, c + HARMFUL_ZONE_STEP_COST);
    }
  }
}

/** True while `actor` stands inside a harmful ground zone. */
export const COND_IN_HARMFUL_ZONE = defineCondition({
  id: 'cond.in_harmful_zone',
  name: 'In harmful zone',
  description: 'True when standing on a floor tile covered by a harmful ground zone.',
  parse: noParams,
  evaluate({ state, actor }) {
    const hazards = harmfulZonesAt(state, actor);
    const first = hazards[0];
    if (first === undefined) return { ok: false, detail: '' };
    const unit = first.turnsLeft === 1 ? 'turn' : 'turns';
    return { ok: true, detail: `in ${first.name} (${first.turnsLeft} ${unit} left)` };
  },
  describe: () => 'standing in a harmful ground zone',
});

/** True while `actor` is hurt and a visible helpful ground zone sits nearby on the same floor. */
export const COND_HURT_NEAR_HELPFUL_ZONE = defineCondition({
  id: 'cond.hurt_near_helpful_zone',
  name: 'Hurt near helpful zone',
  description: `True when below ${HELPFUL_ZONE_HP_PERCENT}% HP and a visible helpful ground zone (healing-only while calm) is on this floor, yielding when heading out or scattered.`,
  parse: noParams,
  evaluate(ctx) {
    const { state, actor, cache } = ctx;
    const list = state.domains.combat.zones;
    if (list === undefined || list.length === 0) return { ok: false, detail: '' };
    const hp = hpPercent(state, actor);
    if (hp >= HELPFUL_ZONE_HP_PERCENT) return { ok: false, detail: '' };
    if (zoneSeekYields(ctx)) return { ok: false, detail: '' };
    const calm = visibleEnemies(state, actor, cache).length === 0;
    const visible = cachedPartyVisible(state, actor.floor, cache);
    const { width } = getFloor(state, actor.floor).terrain;
    for (const z of list) {
      if (z.floor !== actor.floor || z.turnsLeft <= 1) continue;
      if (calm ? !zoneHealsActor(z, actor) : !zoneHelpfulFor(z, actor)) continue;
      const tiles = cachedZoneTiles(state, actor.floor, z.pos, z.radius, cache);
      if (tiles.some((t) => visible.cells[t.y * width + t.x] === 1)) {
        return { ok: true, detail: `${Math.round(hp)}% HP near ${z.name}` };
      }
    }
    return { ok: false, detail: '' };
  },
  describe: () => `below ${HELPFUL_ZONE_HP_PERCENT}% HP with a helpful ground zone in sight`,
});

/** Step out of any harmful ground zone the actor is standing in. */
export const ACT_LEAVE_ZONE = defineRuleAction({
  id: 'act.leave_zone',
  name: 'Leave hazard',
  description: 'Step onto the nearest safe floor tile outside a harmful ground zone.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor, cache } = ctx;
    if (immobilizingStatus(actor) !== null) return null;
    const hazards = harmfulZonesAt(state, actor);
    const primary = hazards[0];
    if (primary === undefined) return null;

    const floor = getFloor(state, actor.floor);
    const { width, height } = floor.terrain;
    const hazardKeys = visibleHarmfulTileKeys(state, actor, actor.floor, cache);
    const foes = visibleEnemies(state, actor, cache);

    // Prefer an immediate unblocked adjacent step out of all visible hazards.
    const adjacent: { dir: Pos; to: Pos; foeAdj: number; distFromCenter: number }[] = [];
    for (const dir of DIRS_8) {
      if (stepBlocker(state, actor.floor, actor.pos, dir) !== null) continue;
      const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
      if (to.x < 0 || to.y < 0 || to.x >= width || to.y >= height) continue;
      if (hazardKeys.has(to.y * width + to.x)) continue;
      if (blockerAt(state, actor, actor.floor, to) !== undefined) continue;
      const foeAdj = foes.filter((f) => distance(f.pos, to) <= 1).length;
      adjacent.push({ dir, to, foeAdj, distFromCenter: distance(to, primary.pos) });
    }
    if (adjacent.length > 0) {
      adjacent.sort(
        (a, b) =>
          a.foeAdj - b.foeAdj ||
          b.distFromCenter - a.distFromCenter ||
          a.to.y - b.to.y ||
          a.to.x - b.to.x,
      );
      const best = adjacent[0] as { dir: Pos; to: Pos };
      return {
        request: { id: 'move', dir: { x: best.dir.x, y: best.dir.y } },
        detail: `stepping out of ${primary.name}`,
        goal: best.to,
      };
    }

    // Multi-tile hazard fallback: path to the nearest safe tile within ZONE_ESCAPE_RANGE.
    const paths = aiPathGrid(ctx);
    const safeGoals: Pos[] = [];
    for (let dy = -ZONE_ESCAPE_RANGE; dy <= ZONE_ESCAPE_RANGE; dy++) {
      for (let dx = -ZONE_ESCAPE_RANGE; dx <= ZONE_ESCAPE_RANGE; dx++) {
        const x = actor.pos.x + dx;
        const y = actor.pos.y + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const k = y * width + x;
        if ((paths.cost[k] as number) === 0 || hazardKeys.has(k)) continue;
        safeGoals.push({ x, y });
      }
    }
    if (safeGoals.length === 0) return null;
    const map = buildGoalMap(paths, safeGoals);
    if (map.get(actor.pos.x, actor.pos.y) === UNREACHABLE) return null;
    return followMap(ctx, paths, map, `stepping out of ${primary.name}`);
  },
  describe: () => 'step out of a harmful ground zone',
});

/** Step into a nearby visible helpful ground zone when hurt (and hold in a healing zone while calm). */
export const ACT_SEEK_HELPFUL_ZONE = defineRuleAction({
  id: 'act.seek_helpful_zone',
  name: 'Step into helpful zone',
  description: `Move into a visible helpful ground zone (healing-only while calm) within ${HELPFUL_ZONE_SEEK_RANGE} steps when hurt, holding in a healing zone while calm and yielding when heading out or scattered.`,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor, cache } = ctx;
    const hp = hpPercent(state, actor);
    if (hp >= HELPFUL_ZONE_HP_PERCENT) return null;
    if (zoneSeekYields(ctx)) return null;
    const calm = visibleEnemies(state, actor, cache).length === 0;
    const helpful = zonesOnFloor(state, actor.floor).filter(
      (z) => z.turnsLeft >= 2 && (calm ? zoneHealsActor(z, actor) : zoneHelpfulFor(z, actor)),
    );
    if (helpful.length === 0) return null;

    const { width } = getFloor(state, actor.floor).terrain;
    const visible = cachedPartyVisible(state, actor.floor, cache);
    const harmfulKeys = visibleHarmfulTileKeys(state, actor, actor.floor, cache);
    const selfKey = actor.pos.y * width + actor.pos.x;
    if (harmfulKeys.has(selfKey)) return null;

    // If already standing in a healing zone with no foes around, hold to receive healing ticks.
    const standingHealing = helpful.find((z) => zoneHealsActor(z, actor) && cachedZoneTileKeys(state, actor.floor, z.pos, z.radius, cache).has(selfKey));
    if (standingHealing !== undefined) {
      if (calm && adjacentEnemies(state, actor).length === 0) {
        return {
          request: { id: 'wait' },
          detail: `holding in ${standingHealing.name} (${Math.round(hp)}% HP)`,
        };
      }
      return null;
    }

    // If already standing inside a non-healing helpful zone (e.g. Banner) and no healing zone is active, don't shuffle.
    const standingAny = helpful.find((z) => cachedZoneTileKeys(state, actor.floor, z.pos, z.radius, cache).has(selfKey));
    const hasOtherHealing = helpful.some((z) => zoneHealsActor(z, actor));
    if (standingAny !== undefined && !hasOtherHealing) return null;

    const paths = aiPathGrid(ctx);
    let best: { zone: GroundZoneRecord; heals: number; steps: number; map: ReturnType<typeof buildGoalMap> } | null = null;
    for (const z of helpful) {
      const heals = zoneHealsActor(z, actor) ? 1 : 0;
      const goals = cachedZoneTiles(state, actor.floor, z.pos, z.radius, cache).filter((t) => {
        const k = t.y * width + t.x;
        return visible.cells[k] === 1 && !harmfulKeys.has(k) && (paths.cost[k] as number) > 0;
      });
      if (goals.length === 0) continue;
      const map = buildGoalMap(paths, goals);
      const steps = map.get(actor.pos.x, actor.pos.y);
      if (steps === UNREACHABLE || steps === 0 || steps > HELPFUL_ZONE_SEEK_RANGE || z.turnsLeft <= steps) continue;
      if (
        best === null ||
        heals > best.heals ||
        (heals === best.heals && (steps < best.steps || (steps === best.steps && z.turnsLeft > best.zone.turnsLeft)))
      ) {
        best = { zone: z, heals, steps, map };
      }
    }
    if (best === null) return null;
    const unit = best.steps === 1 ? 'turn' : 'turns';
    return followMap(ctx, paths, best.map, `stepping into ${best.zone.name} (${Math.round(hp)}% HP, ${best.steps} ${unit} away)`);
  },
  describe: () => 'step into a nearby helpful ground zone when hurt',
});

export const ZONE_CONDITIONS: readonly ConditionDef[] = [COND_IN_HARMFUL_ZONE, COND_HURT_NEAR_HELPFUL_ZONE];
export const ZONE_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_LEAVE_ZONE, ACT_SEEK_HELPFUL_ZONE];
