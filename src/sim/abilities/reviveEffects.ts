/**
 * Revival effect handler (ETH-173): restores a fallen party member on the same floor to a share of
 * max HP, clears pre-death statuses, applies a weakness status if configured, updates `fallen`
 * tracking, and emits `revived`.
 */
import { Grid } from '../../core';
import type { Pos } from '../../core';
import { blockerAt, getFloor, moveEntity } from '../entities';
import { floorNode } from '../floors/dungeon';
import { perceive } from '../perception';
import { Terrain } from '../state';
import type { ActorEntity, FloorId, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { applyStatus } from '../stats/statuses';
import type { EffectHandler } from '../stats/types';

function findReviveTile(state: RunState, floorId: FloorId, target: ActorEntity, origin: Pos): Pos | null {
  const terrain = Grid.wrap(getFloor(state, floorId).terrain);
  if (terrain.get(origin.x, origin.y) === Terrain.Floor && blockerAt(state, target, floorId, origin) === undefined) {
    return origin;
  }
  const seen = new Grid(terrain.width, terrain.height, 'u8');
  seen.set(origin.x, origin.y, 1);
  const queue: Pos[] = [origin];
  let i = 0;
  while (i < queue.length) {
    const p = queue[i++] as Pos;
    let found: Pos | null = null;
    terrain.forEachNeighbor(p.x, p.y, (x, y) => {
      if (found !== null || seen.get(x, y) === 1 || terrain.get(x, y) !== Terrain.Floor) return;
      seen.set(x, y, 1);
      const candidate = { x, y };
      if (blockerAt(state, target, floorId, candidate) === undefined) {
        found = candidate;
        return;
      }
      queue.push(candidate);
    });
    if (found !== null) return found;
  }
  return null;
}

export const EFFECT_REVIVE: EffectHandler<'revive'> = {
  kind: 'revive',
  run(ctx, target, effect) {
    const { state, emit } = ctx;
    if (target.actor === undefined || target.actor.hp > 0) return;

    const actorTarget = target as ActorEntity;
    const caster = state.entities[ctx.self];
    const spot =
      findReviveTile(state, target.floor, actorTarget, target.pos) ??
      (caster !== undefined && caster.floor === target.floor ? findReviveTile(state, target.floor, actorTarget, caster.pos) : null) ??
      target.pos;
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
    if (state.party.includes(target.id)) perceive(state, target.id);
  },
};
