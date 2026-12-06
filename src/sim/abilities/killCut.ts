/**
 * The kill hook that cuts cooldowns (ETH-218): a talent's `abilityMod` grant with `cutOnKill`
 * takes that many turns (per rank) off the running cooldowns of the abilities it names each time the
 * holder kills something. The number is read through `resolveAbility`, like every ability number.
 *
 * The killing ability's own cooldown starts before its blow, so it is cut too. A cooldown cut to 0
 * or below is deleted (a stored cooldown is always 1 or more, invariant `combat.abilities`).
 */
import { ABILITIES } from '../../content';
import type { Emit } from '../events';
import type { ActorEntity, Entity, RunState } from '../state';
import { resolveAbility } from './state';

/** `killer`, a living adventurer, has just killed a foe: cut its running cooldowns. */
export function cutCooldownsOnKill(state: RunState, killer: Entity, emit: Emit): void {
  const cooldowns = killer.actor?.cooldowns;
  if (killer.actor === undefined || killer.actor.hp <= 0 || killer.adventurer === undefined || cooldowns === undefined) return;
  for (const [id, left] of Object.entries(cooldowns)) {
    if (!ABILITIES.has(id)) continue;
    const cut = resolveAbility(state, killer as ActorEntity, ABILITIES.get(id)).cutOnKill;
    if (cut <= 0) continue;
    const now = Math.max(0, left - cut);
    if (now === 0) Reflect.deleteProperty(cooldowns, id);
    else cooldowns[id] = now;
    emit({ type: 'cooldownCut', actor: killer.id, actorDef: killer.def, ability: id, turns: left - now, left: now });
  }
  if (Object.keys(cooldowns).length === 0) delete killer.actor.cooldowns;
}
