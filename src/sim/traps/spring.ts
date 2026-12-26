/**
 * Springing a trap (ETH-046). The party springs one by walking or swapping onto it, anyone by being shoved or
 * pulled onto it, and a disarmer by failing. A monster's own steps never do.
 */
import { TRAPS } from '../../content';
import type { TrapDef } from '../../content';
import type { Pos } from '../../core';
import { broadcastAlert } from '../combat/groupAi';
import { namesOf } from '../combat/overlay';
import { distance } from '../combat/rules';
import { wakeUp } from '../combat/wake';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import { partyVisible } from '../perception';
import type { ActorEntity, Entity, FloorId, RunState } from '../state';
import { runEffect } from '../stats/effects';
import { statValue } from '../stats/getStat';
import type { EffectCtx } from '../stats/types';
import { addSearchSpot, dropDisarmJob, hiddenTrapAt, rememberTrap, revealTrap, trapEntityAt } from './record';

/** What `trap` does to `victim`, who stands on it or fumbled it. */
function apply(state: RunState, entity: Entity, def: TrapDef, victim: Entity, emit: Emit): void {
  const ctx: EffectCtx = {
    state,
    emit,
    self: victim.id,
    source: def.id,
    potency: 1,
    origin: { kind: 'direct', actor: null },
    // A status the trap puts on is the trap's: a death by it names the trap.
    ground: { id: entity.id, def: def.id, trap: def.name },
  };
  const effect = def.effect;
  if (effect.kind === 'damage') {
    const percent = (entity.feature?.kind === 'trap' ? entity.feature.percent : undefined) ?? effect.from;
    runEffect(ctx, { kind: 'damage', amount: Math.max(1, Math.round((statValue(state, victim, 'hp') * percent) / 100)) });
    return;
  }
  if (effect.kind === 'status') {
    runEffect(ctx, { kind: 'applyStatus', status: effect.status, turns: effect.turns });
    return;
  }
  for (const id of [...getFloor(state, entity.floor).entities]) {
    const monster = state.entities[id];
    if (monster?.monster === undefined || monster.actor === undefined || monster.actor.hp <= 0) continue;
    if (distance(monster.pos, entity.pos) > effect.radius) continue;
    wakeUp(state, monster, 'noise', emit);
    broadcastAlert(state, monster as ActorEntity, entity.pos);
  }
}

/**
 * Sets off the armed trap at `pos`, if there is one, on `victim`. `disarming` when a disarmer's failure set it off
 * from beside it.
 */
export function springTrapAt(state: RunState, floorId: FloorId, pos: Pos, victim: Entity, emit: Emit, disarming = false): void {
  if (victim.actor === undefined || victim.actor.hp <= 0) return;
  const hidden = hiddenTrapAt(state, floorId, pos);
  let entity = hidden === undefined ? trapEntityAt(state, floorId, pos) : undefined;
  if (hidden === undefined && (entity?.feature?.kind !== 'trap' || entity.feature.spent)) return;
  if (hidden !== undefined) entity = revealTrap(state, floorId, hidden, true);
  else if (entity?.feature?.kind === 'trap') entity.feature.spent = true;
  if (entity === undefined) return;

  const floor = getFloor(state, floorId);
  const seen = state.party.includes(victim.id) || partyVisible(state, floorId).get(entity.pos.x, entity.pos.y) === 1;
  // A trap gone off out of sight is learnt of when the party next sees the tile.
  if (seen) {
    rememberTrap(state, floorId, entity);
    addSearchSpot(floor, entity.pos);
  }
  dropDisarmJob(floor, entity.pos);
  emit({
    type: 'trapSprung',
    actor: victim.id,
    actorDef: victim.def,
    trap: entity.def,
    floor: floorId,
    pos: { x: entity.pos.x, y: entity.pos.y },
    ...(disarming ? { disarming: true as const } : {}),
    ...(seen ? {} : { visible: false as const }),
    ...namesOf(victim),
  });
  apply(state, entity, TRAPS.get(entity.def), victim, emit);
}

/** Someone who has just moved onto a tile by their own step: only party members set traps off that way. */
export function springOnStep(state: RunState, walker: Entity, emit: Emit): void {
  if (state.party.includes(walker.id)) springTrapAt(state, walker.floor, walker.pos, walker, emit);
}

/** Someone shoved or pulled onto a tile: anyone sets a trap off that way. */
export function springOnShove(state: RunState, target: Entity, emit: Emit): void {
  springTrapAt(state, target.floor, target.pos, target, emit);
}
