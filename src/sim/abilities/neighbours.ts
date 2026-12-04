/**
 * Where abilities meet the items still being built beside them (ETH-037): the wielded ranged weapon
 * and the weapon blow (ETH-208), and the Silenced status (ETH-199). Each is one small function so
 * the engine reads them in one place.
 */
import type { Emit } from '../events';
import { shotRange, wieldedRanged } from '../combat/shoot';
import { strike } from '../combat/strike';
import type { ActorEntity, RunState } from '../state';
import { silencingStatus } from '../stats/statuses';

/** How far the wielded ranged weapon shoots, or 0 with none. */
export function weaponRangeOf(actor: ActorEntity): number {
  return shotRange(actor);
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
  const weapon = options.ranged ? wieldedRanged(actor)?.def : undefined;
  strike(state, actor, target, watching, {
    ...(options.ranged ? { ranged: true } : {}),
    ...(weapon === undefined ? {} : { weapon }),
    accuracyPenalty: -options.accuracy,
    damageBonus: options.damage,
  });
  return outcome;
}
