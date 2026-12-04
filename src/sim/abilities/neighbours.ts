/**
 * Where abilities meet the items still being built beside them (ETH-037): the wielded ranged weapon
 * and the weapon blow (ETH-208), and the Silenced status (ETH-199). Each is one small function so
 * the engine reads them in one place.
 */
import type { Emit } from '../events';
import type { ActorEntity, RunState } from '../state';

/** How far the wielded ranged weapon shoots, or 0 with none. */
export function weaponRangeOf(_actor: ActorEntity): number {
  return 0;
}

/** The status id that keeps `actor` from using abilities, or `null`. */
export function silencedBy(_actor: ActorEntity): string | null {
  return null;
}

/** What one weapon blow of an ability changes. */
export interface BlowOptions {
  ranged: boolean;
  accuracy: number;
  damage: number;
}

/** One blow with the wielded weapon, through the combat `strike`. Returns whether it hit. */
export function strikeBlow(_state: RunState, _actor: ActorEntity, _target: ActorEntity, _emit: Emit, _options: BlowOptions): 'hit' | 'miss' {
  throw new Error('Weapon abilities need the combat strike of ETH-208');
}
