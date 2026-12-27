/**
 * The two legendary effects that need code (ETH-351): the `arc` effect, and the save an item carries.
 * Neither draws a random number.
 */
import { wornItems } from '../items/equipment';
import { legendaryOf } from '../items/legendary';
import { hostilesInArea } from '../abilities/targets';
import { runEffect } from '../stats/effects';
import { statValue } from '../stats/getStat';
import type { DamageInterceptor, EffectHandler } from '../stats/types';
import type { ActorEntity, Entity } from '../state';
import { killActor } from './death';
import { alertMonsterOnDamage } from './groupAi';
import { namesOf } from './overlay';

/** How far `b` is from `a`, so a tile straight beside counts as nearer than a diagonal one. */
function gap(a: Entity, b: Entity): number {
  return (a.pos.x - b.pos.x) ** 2 + (a.pos.y - b.pos.y) ** 2;
}

/**
 * `arc` (the Cinderfork): damage to one other foe beside the other party of the event, which may have just been
 * struck down. Only a foe the holder can see, asleep or not, as with an ability's area.
 */
export const EFFECT_ARC: EffectHandler<'arc'> = {
  kind: 'arc',
  run(ctx, holder, effect) {
    const { state, emit } = ctx;
    const struck = ctx.other === undefined ? undefined : state.entities[ctx.other];
    if (holder.actor === undefined || struck === undefined || struck.floor !== holder.floor) return;
    const foe = hostilesInArea(state, holder as ActorEntity, struck.pos, 1)
      .filter((e) => e.id !== struck.id)
      .sort((a, b) => gap(struck, a) - gap(struck, b) || a.id - b.id)[0];
    if (foe === undefined) return;
    emit({
      type: 'legendaryFired',
      actor: holder.id,
      actorDef: holder.def,
      artifact: ctx.source,
      other: foe.id,
      otherDef: foe.def,
      floor: holder.floor,
      pos: { x: holder.pos.x, y: holder.pos.y },
      ...namesOf(holder, foe),
    });
    runEffect(
      { state, emit, self: holder.id, other: foe.id, source: ctx.source, potency: ctx.potency, origin: { kind: 'equipment', actor: holder.id } },
      { kind: 'damage', amount: effect.amount, to: 'other' },
    );
    alertMonsterOnDamage(state, foe, holder as ActorEntity, emit);
    if (foe.actor.hp <= 0 && state.entities[foe.id] !== undefined) killActor(state, foe, emit, { cause: holder.def, killer: holder });
  },
};

/**
 * A worn item's once-a-run save (Hushcord). It runs after `interceptFall`, so it is only used when the blow would still
 * kill once a class's own save or an ally's has had its turn. The wearer ends on `hpShare` of maximum HP: a
 * healthier one loses the difference, a badly hurt one is raised to it and loses nothing.
 */
export const interceptFatalSave: DamageInterceptor = (state, victim, lost, emit) => {
  if (victim.actor.faction !== 'party' || lost < victim.actor.hp) return lost;
  for (const { item } of wornItems(victim)) {
    const save = legendaryOf(state, item)?.fatalSave;
    if (save === undefined || item.spent === true) continue;
    item.spent = true;
    const keep = Math.max(1, Math.floor(statValue(state, victim, 'hp') * save.hpShare));
    const healed = Math.max(0, keep - victim.actor.hp);
    victim.actor.hp += healed;
    emit({
      type: 'fatalSaved',
      actor: victim.id,
      actorDef: victim.def,
      artifact: item.artifact as string,
      hp: keep,
      healed,
      floor: victim.floor,
      pos: { x: victim.pos.x, y: victim.pos.y },
    });
    return victim.actor.hp - keep;
  }
  return lost;
};
