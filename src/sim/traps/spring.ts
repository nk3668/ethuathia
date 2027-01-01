/**
 * Springing a trap (ETH-046). The party springs one by walking or swapping onto it, anyone by being shoved or
 * pulled onto it, and a disarmer by failing. A monster's own steps never do.
 */
import { TRAPS } from '../../content';
import type { TrapDef } from '../../content';
import type { Pos } from '../../core';
import { alertMonster } from '../combat/groupAi';
import { namesOf } from '../combat/overlay';
import { distance, isHostile } from '../combat/rules';
import { wakeUp } from '../combat/wake';
import { getFloor } from '../entities';
import { wornItems } from '../items/equipment';
import { legendaryOf } from '../items/legendary';
import type { Emit } from '../events';
import { partyVisible } from '../perception';
import type { ActorEntity, Entity, EntityId, FloorId, RunState } from '../state';
import { runEffect } from '../stats/effects';
import { statValue } from '../stats/getStat';
import type { EffectCtx } from '../stats/types';
import { addSearchSpot, dropDisarmJob, hiddenTrapAt, rememberTrap, revealTrap, trapEntityAt } from './record';

/** What `trap` does to `victim`, who stands on it or fumbled it. */
function apply(state: RunState, entity: Entity, def: TrapDef, victim: Entity, emit: Emit, seen: boolean, shover?: EntityId): void {
  const ctx: EffectCtx = {
    state,
    emit,
    self: victim.id,
    source: def.id,
    potency: 1,
    origin: { kind: 'direct', actor: null },
    ...(seen ? {} : { visible: false as const }),
    // A status the trap puts on is the trap's: a death by it names the trap.
    ground: { id: entity.id, def: def.id, trap: def.name, ...(shover === undefined ? {} : { shover }) },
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
  // Sleepers within reach wake (their pack with them); only those within reach are drawn to the trap.
  for (const id of [...getFloor(state, entity.floor).entities]) {
    const monster = state.entities[id];
    if (monster?.monster === undefined || monster.actor === undefined || monster.actor.hp <= 0) continue;
    if (distance(monster.pos, entity.pos) > effect.radius) continue;
    wakeUp(state, monster, 'clatter', emit);
    alertMonster(state, monster as ActorEntity, entity.pos);
  }
}

/** The worn artifact that keeps a trap off `victim` (ETH-461, Tripwright's Gloves), or `undefined`. */
function trapProofItem(state: RunState, victim: Entity): string | undefined {
  if (victim.actor?.faction !== 'party') return undefined;
  return wornItems(victim).find(({ item }) => legendaryOf(state, item)?.trapProof === true)?.item.artifact;
}

/**
 * Sets off the armed trap at `pos`, if there is one, on `victim`, and returns its id. `disarming` when a disarmer's
 * failure set it off from beside it; `shover` is the adventurer a kill by it counts for.
 */
export function springTrapAt(state: RunState, floorId: FloorId, pos: Pos, victim: Entity, emit: Emit, disarming = false, shover?: EntityId): string | undefined {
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
  const proof = trapProofItem(state, victim);
  const def = TRAPS.get(entity.def);
  if (proof !== undefined) {
    emit({ type: 'legendaryFired', actor: victim.id, actorDef: victim.def, artifact: proof, floor: floorId, pos: { x: victim.pos.x, y: victim.pos.y }, ...namesOf(victim) });
    // A clatter line's noise is not something done to whoever set it off.
    if (def.effect.kind !== 'noise') return entity.def;
  }
  apply(state, entity, def, victim, emit, seen, shover);
  return entity.def;
}

/** Someone who has just moved onto a tile by their own step: only party members set traps off that way. */
export function springOnStep(state: RunState, walker: Entity, emit: Emit): void {
  if (state.party.includes(walker.id)) springTrapAt(state, walker.floor, walker.pos, walker, emit);
}

/**
 * Someone shoved or pulled onto a tile: anyone sets a trap off that way. A trap that drops them there is the cause,
 * whoever moved them and whatever settles the death. `by` is who moved them: an adventurer who sends a monster onto a
 * killing trap also gets the kill (`killActor`).
 */
export function springOnShove(state: RunState, target: Entity, emit: Emit, by?: EntityId): void {
  const shover = by === undefined || by === target.id ? undefined : state.entities[by];
  if (target.groveKeeper !== undefined && shover?.actor?.faction === 'party') return;
  const credited =
    shover?.actor !== undefined && state.party.includes(shover.id) && !state.party.includes(target.id) && target.actor !== undefined && isHostile(shover, target)
      ? shover.id
      : undefined;
  const trap = springTrapAt(state, target.floor, target.pos, target, emit, false, credited);
  if (trap === undefined || target.actor === undefined || target.actor.hp > 0) return;
  if (credited !== undefined) target.actor.trapKill = { trap, by: credited };
  // A party member records no killer: the fall is read from the trap's own damage (`killerOf`).
  else if (state.party.includes(target.id)) target.actor.trapKill = { trap };
}
