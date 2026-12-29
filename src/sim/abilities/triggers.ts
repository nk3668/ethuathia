/**
 * Triggered abilities (ETH-037): abilities with a `trigger` instead of a target. They fire by
 * themselves, are logged (`abilityTriggered`) and have a cooldown like any ability.
 *
 * - `kill`: the holder killed a foe. Fired from `killActor`.
 * - `allyWouldFall`: a hit or damage effect would take a party member within its radius to
 *   0 HP. The blow is cut down so the ally keeps `intercept.leaveAt` HP. Fired from the two HP-drop
 *   points (`strike` and the `damage` effect) through `DAMAGE_INTERCEPTORS`, after the Ward and
 *   after a Guarded ally's blow was redirected.
 * - `selfWouldFall` (ETH-218): the same, with the holder as the one saved. It is tried first, so an
 *   ally's Last Bastion is not spent when the holder's own save already keeps the holder standing.
 *   It works while Stunned or Silenced: staying alive is not an action. `oncePerFloor` limits either
 *   fall trigger to one use on each floor, on top of the cooldown.
 */
import { ABILITIES } from '../../content';
import type { AbilityDef } from '../../content';
import { distance } from '../combat/rules';
import type { DamageInterceptor } from '../stats/types';
import type { Emit } from '../events';
import { partyVisible } from '../perception';
import type { ActorEntity, Entity, RunState } from '../state';
import { runEffect } from '../stats/effects';
import { disablingStatus } from '../stats/statuses';
import { rolledEffect } from './numbers';
import { silencedBy } from './neighbours';
import { abilitiesOf, cooldownLeft, markFloorUse, resolveAbility, startCooldown, usedOnThisFloor } from './state';

/** The abilities of `holder` that fire on `trigger`, ready to fire (off cooldown, MP paid for, not Silenced if they cost MP). */
function ready(state: RunState, holder: ActorEntity, trigger: 'kill' | 'allyWouldFall' | 'selfWouldFall'): AbilityDef[] {
  return abilitiesOf(holder).filter((def) => {
    if (def.trigger !== trigger || cooldownLeft(holder, def.id) > 0) return false;
    if (def.oncePerFloor === true && usedOnThisFloor(holder, def.id)) return false;
    // Silenced ("can't use abilities") and Stunned holders fire nothing, like a stunned guard takes no blow.
    // Saving oneself is not an action, so `selfWouldFall` still works.
    if (trigger !== 'selfWouldFall' && (silencedBy(holder) !== null || disablingStatus(holder) !== null)) return false;
    const { mp } = resolveAbility(state, holder, def);
    return holder.actor.mp >= mp;
  });
}

/** Pays for and runs a triggered ability: cooldown, MP, the event, then its effects on `holder` and `other`. Exported for tests. */
export function fireTriggeredAbility(state: RunState, holder: ActorEntity, def: AbilityDef, other: Entity, emit: Emit): void {
  const res = resolveAbility(state, holder, def);
  holder.actor.mp -= res.mp;
  startCooldown(holder, def, res.cooldown);
  if (def.oncePerFloor === true) markFloorUse(holder, def.id);
  const seen = state.party.includes(holder.id) || partyVisible(state, holder.floor).get(holder.pos.x, holder.pos.y) === 1;
  emit({
    type: 'abilityTriggered',
    actor: holder.id,
    actorDef: holder.def,
    ability: def.id,
    other: other.id,
    floor: holder.floor,
    pos: { x: holder.pos.x, y: holder.pos.y },
    ...(seen ? {} : { visible: false as const }),
  });
  for (const entry of def.effects) {
    const entryRes = entry.fromAbility !== undefined && ABILITIES.has(entry.fromAbility) ? resolveAbility(state, holder, ABILITIES.get(entry.fromAbility)) : res;
    runEffect({ state, emit, self: holder.id, other: other.id, source: def.id, potency: 1, origin: { kind: 'ability', actor: holder.id } }, rolledEffect(state, holder, entry, entryRes));
  }
}

/** The holder of a `kill` ability that just killed `victim` fires it. */
export function fireKillTriggers(state: RunState, killer: Entity, victim: Entity, emit: Emit): void {
  if (killer.actor === undefined || killer.actor.hp <= 0 || killer.adventurer === undefined) return;
  for (const def of ready(state, killer as ActorEntity, 'kill')) fireTriggeredAbility(state, killer as ActorEntity, def, victim, emit);
}

/**
 * Cuts a blow of `lost` HP on `victim` so its own `selfWouldFall` ability, or failing that a nearby
 * holder's `allyWouldFall` ability, can keep it standing, and returns the damage to apply. The
 * victim's own save is tried first; the nearest ready ally holder fires next (ties by id).
 */
export const interceptFall: DamageInterceptor = (state, victim, lost, emit) => {
  if (!state.party.includes(victim.id) || lost < victim.actor.hp) return lost;
  if (victim.adventurer !== undefined) {
    const own = ready(state, victim, 'selfWouldFall')[0];
    if (own !== undefined) {
      fireTriggeredAbility(state, victim, own, victim, emit);
      lost = Math.max(0, Math.min(lost, victim.actor.hp - (own.intercept?.leaveAt ?? 1)));
      if (lost < victim.actor.hp) return lost;
    }
  }
  let best: { holder: ActorEntity; def: AbilityDef; gap: number } | undefined;
  for (const id of state.party) {
    const holder = state.entities[id] as ActorEntity | undefined;
    if (holder?.actor === undefined || holder.actor.hp <= 0 || holder.id === victim.id || holder.floor !== victim.floor) continue;
    for (const def of ready(state, holder, 'allyWouldFall')) {
      const gap = distance(holder.pos, victim.pos);
      if (gap > resolveAbility(state, holder, def).radius) continue;
      if (best === undefined || gap < best.gap || (gap === best.gap && holder.id < best.holder.id)) best = { holder, def, gap };
    }
  }
  if (best === undefined) return lost;
  fireTriggeredAbility(state, best.holder, best.def, victim, emit);
  return Math.max(0, Math.min(lost, victim.actor.hp - (best.def.intercept?.leaveAt ?? 1)));
};
