import { statValue } from '../../src/sim';
import type { ActorEntity, RunState } from '../../src/sim';

/**
 * Takes `actor`'s Identify to 0, so the roll on an item it picks up or is granted (ETH-385) fails whatever
 * the loot stream holds. Wits also gives MP, so what MP it had goes too.
 */
export function noIdentify(state: RunState, actor: ActorEntity): void {
  if (actor.stats === undefined) throw new Error('no stats');
  actor.stats.attributes = { ...actor.stats.attributes, wits: -100 };
  actor.actor.mp = 0;
  if (statValue(state, actor, 'identify') !== 0) throw new Error('Identify is still above 0');
}
