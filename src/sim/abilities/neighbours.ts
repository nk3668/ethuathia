/**
 * Where abilities meet the items still being built beside them (ETH-037): the wielded ranged weapon
 * and the weapon blow (ETH-208), and the Silenced status (ETH-199). Each is one small function so
 * the engine reads them in one place.
 */
import { distance } from '../combat/rules';
import type { Emit } from '../events';
import { shotRange, wieldedRanged } from '../combat/shoot';
import { POINT_BLANK_PENALTY, strike } from '../combat/strike';
import type { ActorEntity, RunState } from '../state';
import { silencingStatus } from '../stats/statuses';

/** How far the wielded ranged weapon shoots, or 0 with none. */
export function weaponRangeOf(state: RunState, actor: ActorEntity): number {
  return shotRange(state, actor);
}

/** The status id that keeps `actor` from using abilities, or `null`. */
export function silencedBy(actor: ActorEntity): string | null {
  return silencingStatus(actor);
}

/** What one weapon blow of an ability changes. */
export interface BlowOptions {
  ranged: boolean;
  accuracy: number;
  damage: number;
  /** The ability whose blow this is (conditional modifiers may name it, ETH-218). */
  ability?: string;
  /** The caster's own blow from a distance (a monster's bolt, ETH-228): no weapon, no point-blank penalty. */
  natural?: true;
  /** When true, bypasses target armor (ETH-166). */
  ignoreArmor?: boolean;
}

/**
 * One blow with the wielded weapon, through the combat `strike`. Returns whether it hit, read from
 * the events the blow emits (they are passed on unchanged).
 */
export function strikeBlow(state: RunState, actor: ActorEntity, target: ActorEntity, emit: Emit, options: BlowOptions): 'hit' | 'miss' {
  let outcome: 'hit' | 'miss' = 'miss';
  const watching: Emit = (e) => {
    // A blow taken by a guard in the target's place still landed (ETH-199).
    if (e.type === 'attacked' && e.actor === actor.id) outcome = 'hit';
    emit(e);
  };
  const weapon = options.ranged && options.natural !== true ? wieldedRanged(actor)?.def : undefined;
  // A shot at a foe next to the shooter is at point-blank, as the plain shot is (ETH-208).
  const pointBlank = options.ranged && options.natural !== true && distance(actor.pos, target.pos) <= 1 ? POINT_BLANK_PENALTY : 0;
  strike(state, actor, target, watching, {
    ...(options.ranged ? { ranged: true } : {}),
    ...(weapon === undefined ? {} : { weapon }),
    accuracyPenalty: pointBlank - options.accuracy,
    damageBonus: options.damage,
    ...(options.ability === undefined ? {} : { ability: options.ability }),
    ...(options.ignoreArmor === true ? { ignoreArmor: true } : {}),
  });
  return outcome;
}
