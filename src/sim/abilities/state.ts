/**
 * What an adventurer's abilities are and what state they keep (ETH-037): the ids on its
 * `adventurer.abilities`, the cooldowns on `actor.cooldowns` and the MP clock on `actor.mpClock`.
 * `resolveAbility` is the one place the numbers of an ability are read through, so talent upgrades
 * (ETH-088) can change them without touching the engine.
 */
import { ABILITIES } from '../../content';
import type { AbilityDef } from '../../content';
import { registerInvariant } from '../invariants';
import type { ActorEntity, Entity, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { weaponRangeOf } from './neighbours';

/** MP comes back after this many own turns with no foe in sight (CLAUDE.md, option B)... */
export const MP_INTERVAL_CALM = 3;
/** ...or this many with a foe in sight. Resting adds 2 to the clock a turn instead of 1. */
export const MP_INTERVAL_FIGHT = 8;

/** The abilities `entity` has, in the order it got them. Unknown ids are skipped. */
export function abilitiesOf(entity: Entity): AbilityDef[] {
  return (entity.adventurer?.abilities ?? []).filter((id) => ABILITIES.has(id)).map((id) => ABILITIES.get(id));
}

/** Own turns left before `entity` can use ability `id` again; 0 when it is ready. */
export function cooldownLeft(entity: Entity, id: string): number {
  return entity.actor?.cooldowns?.[id] ?? 0;
}

/** An ability's numbers for one caster, after any modifiers (none yet: ETH-088 adds them here). */
export interface ResolvedAbility {
  /** Tiles; 0 for self. A ranged-weapon ability has the wielded weapon's range (0 without one). */
  range: number;
  radius: number;
  cooldown: number;
  mp: number;
}

export function resolveAbility(_state: RunState, caster: ActorEntity, def: AbilityDef): ResolvedAbility {
  return {
    range: def.range === 'weapon' ? weaponRangeOf(caster) : (def.range ?? 0),
    radius: def.radius ?? 0,
    cooldown: def.cooldown,
    mp: def.mp ?? 0,
  };
}

/** Starts `def`'s cooldown on `caster`. */
export function startCooldown(caster: ActorEntity, def: AbilityDef, cooldown: number): void {
  (caster.actor.cooldowns ??= {})[def.id] = cooldown;
}

/**
 * Abilities are well formed: ids known and only on adventurers, cooldowns for owned abilities and
 * within the def's cooldown, MP whole and within its maximum, the clock only below maximum MP.
 */
registerInvariant('combat.abilities', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    const owned = e.adventurer?.abilities;
    if (owned !== undefined) {
      if (owned.length === 0) problems.push(`actor ${e.id} has an empty abilities list`);
      for (const id of owned) if (!ABILITIES.has(id)) problems.push(`actor ${e.id} has unknown ability "${id}"`);
    }
    const actor = e.actor;
    if (actor === undefined) continue;
    for (const [id, left] of Object.entries(actor.cooldowns ?? {})) {
      const limit = ABILITIES.has(id) ? ABILITIES.get(id).cooldown : 0;
      if (owned?.includes(id) !== true) problems.push(`actor ${e.id} has a cooldown for "${id}", which it does not have`);
      else if (!Number.isSafeInteger(left) || left < 1 || left > limit) problems.push(`actor ${e.id} has cooldown ${left} for "${id}" (limit ${limit})`);
    }
    if (!Number.isFinite(actor.mp) || !Number.isInteger(actor.mp) || actor.mp < 0) problems.push(`actor ${e.id} has mp ${actor.mp}`);
    else if (e.stats !== undefined && actor.mp > statValue(state, e, 'mp')) problems.push(`actor ${e.id} has mp ${actor.mp} above its maximum`);
    const clock = actor.mpClock;
    if (clock !== undefined) {
      if (!Number.isSafeInteger(clock) || clock < 0 || clock >= MP_INTERVAL_FIGHT) problems.push(`actor ${e.id} has mpClock ${clock}`);
      else if (e.stats !== undefined && actor.mp >= statValue(state, e, 'mp')) problems.push(`actor ${e.id} has an mpClock at full MP`);
    }
  }
  return problems;
});
