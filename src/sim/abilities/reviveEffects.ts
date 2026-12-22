/**
 * Revival effect handler (ETH-173): restores a fallen party member on the same floor to a share of
 * max HP, clears pre-death statuses, applies a weakness status if configured, updates `fallen`
 * tracking, and emits `revived`.
 */
import { Grid } from '../../core';
import type { Pos } from '../../core';
import { clearPossession } from '../ai/types';
import { blockerAt, featureAt, getFloor, moveEntity } from '../entities';
import { floorNode } from '../floors/dungeon';
import { perceive } from '../perception';
import { isWalkable, Terrain } from '../state';
import type { ActorEntity, FloorId, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { applyStatus } from '../stats/statuses';
import type { EffectHandler } from '../stats/types';

/** Maximum BFS steps from the body or caster when searching for a free tile to place a revived ally. */
export const MAX_REVIVE_PLACE_DISTANCE = 3;

/** Most search steps in all, water included: water steps do not count toward `MAX_REVIVE_PLACE_DISTANCE`, so a body deep in a pond is still found (ETH-313). */
export const MAX_REVIVE_SEARCH_STEPS = 16;

function isClosedDoor(state: RunState, floorId: FloorId, pos: Pos): boolean {
  const feat = featureAt(state, floorId, pos);
  return feat?.feature?.kind === 'door' && feat.feature.open === false;
}

function findReviveTile(state: RunState, floorId: FloorId, target: ActorEntity, origin: Pos): Pos | null {
  const terrain = Grid.wrap(getFloor(state, floorId).terrain);
  if (terrain.get(origin.x, origin.y) === Terrain.Floor && !isClosedDoor(state, floorId, origin) && blockerAt(state, target, floorId, origin) === undefined) {
    return origin;
  }
  const best = new Grid(terrain.width, terrain.height, 'u8');
  best.fill(255);
  best.set(origin.x, origin.y, 0);
  // `dist` counts dry steps only; `steps` counts every step, so a wade costs reach in `steps` but not in `dist`.
  const queue: { pos: Pos; dist: number; steps: number }[] = [{ pos: origin, dist: 0, steps: 0 }];
  let i = 0;
  while (i < queue.length) {
    const { pos: p, dist, steps } = queue[i++] as { pos: Pos; dist: number; steps: number };
    if (steps >= MAX_REVIVE_SEARCH_STEPS) continue;
    let found: Pos | null = null;
    terrain.forEachNeighbor(p.x, p.y, (x, y) => {
      if (found !== null || !isWalkable(terrain.get(x, y))) return;
      const candidate = { x, y };
      const dry = terrain.get(x, y) === Terrain.Floor;
      const nextDist = dist + (dry ? 1 : 0);
      // A later route may reach this tile with enough dry steps left to continue.
      if (nextDist > MAX_REVIVE_PLACE_DISTANCE || nextDist >= best.get(x, y)) return;
      if (dry && isClosedDoor(state, floorId, candidate)) return;
      best.set(x, y, nextDist);
      // Deep water is traversable but never a landing (ETH-313).
      if (dry && blockerAt(state, target, floorId, candidate) === undefined) {
        found = candidate;
        return;
      }
      if (nextDist < MAX_REVIVE_PLACE_DISTANCE && steps + 1 < MAX_REVIVE_SEARCH_STEPS) {
        queue.push({ pos: candidate, dist: nextDist, steps: steps + 1 });
      }
    });
    if (found !== null) return found;
  }
  return null;
}

/**
 * Finds a free, non-blocking floor tile within `MAX_REVIVE_PLACE_DISTANCE` dry steps of `target.pos` (deep water is walked through for free, up to `MAX_REVIVE_SEARCH_STEPS`), or
 * `caster.pos` when on the same floor, respecting closed doors. Returns `null` if none exists.
 */
export function findReviveSpot(state: RunState, caster: ActorEntity | undefined, target: ActorEntity): Pos | null {
  return (
    findReviveTile(state, target.floor, target, target.pos) ??
    (caster !== undefined && caster.floor === target.floor ? findReviveTile(state, target.floor, target, caster.pos) : null)
  );
}

export const EFFECT_REVIVE: EffectHandler<'revive'> = {
  kind: 'revive',
  run(ctx, target, effect) {
    const { state, emit } = ctx;
    if (target.actor === undefined || target.actor.hp > 0) return;

    const actorTarget = target as ActorEntity;
    const rawCaster = state.entities[ctx.self];
    const caster = rawCaster?.actor !== undefined ? (rawCaster as ActorEntity) : undefined;
    const spot = findReviveSpot(state, caster, actorTarget);
    if (spot === null) return;
    if (spot.x !== target.pos.x || spot.y !== target.pos.y) {
      moveEntity(state, target.id, target.floor, spot);
    }

    if (target.stats !== undefined) target.stats.statuses = [];

    const maxHp = statValue(state, target, 'hp');
    const hp = Math.min(maxHp, Math.max(1, Math.floor(maxHp * effect.hpShare * ctx.potency)));
    const maxMp = statValue(state, target, 'mp');
    target.actor.hp = hp;
    target.actor.mp = Math.max(0, Math.min(target.actor.mp, maxMp));
    if (target.actor.mp >= maxMp) delete target.actor.mpClock;
    target.actor.energy = 0;
    delete target.actor.queued;

    clearPossession(target);
    if (target.ai !== undefined) {
      target.ai.memory.fleeing = null;
      target.ai.memory.intent = null;
      target.ai.memory.waitingFor = null;
      target.ai.memory.still = 0;
      delete target.ai.memory.loot;
      target.ai.memory.waited = 0;
      target.ai.memory.dropped = null;
      delete target.ai.memory.fleeCycle;
      delete target.ai.memory.escort;
      delete target.ai.memory.futile;
      delete target.ai.memory.boxedIn;
      delete target.ai.memory.boxedCheck;
    }

    state.domains.run.fallen = state.domains.run.fallen.filter((id) => id !== target.id);

    emit({
      type: 'revived',
      actor: target.id,
      by: ctx.self,
      name: target.adventurer?.name ?? `#${target.id}`,
      hp,
      maxHp,
      floor: target.floor,
      pos: { x: target.pos.x, y: target.pos.y },
      depth: floorNode(state, target.floor).depth,
      source: ctx.source,
    });

    if (effect.status !== undefined && effect.turns !== undefined) {
      applyStatus(state, target, effect.status, effect.turns, emit, 1, false);
    }
    if (state.party.includes(target.id)) perceive(state, target.id, ctx.emit);
  },
};
