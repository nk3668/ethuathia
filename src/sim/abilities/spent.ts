/**
 * A monster running dry (ETH-228): when paying for an ability takes its MP below the cheapest
 * cost among its abilities, the log says it is spent. It needs no state: the notice can only fire
 * when a cast crosses that line, so it fires again only after MP has come back and been spent.
 */
import type { Emit } from '../events';
import { namesOf } from '../combat/overlay';
import type { ActorEntity } from '../state';
import { abilitiesOf, resolveAbility } from './state';
import type { RunState } from '../state';

/** The least MP any of `monster`'s abilities costs (those that cost any), or 0 when none does. */
export function cheapestCost(state: RunState, monster: ActorEntity): number {
  let least = 0;
  for (const def of abilitiesOf(monster)) {
    const mp = resolveAbility(state, monster, def).mp;
    if (mp > 0 && (least === 0 || mp < least)) least = mp;
  }
  return least;
}

/** Says a monster is spent when `paid` MP just took it from at least its cheapest cost to below it. */
export function noteSpent(state: RunState, monster: ActorEntity, ability: string, paid: number, emit: Emit): void {
  if (monster.monster === undefined || paid <= 0) return;
  const least = cheapestCost(state, monster);
  const before = monster.actor.mp + paid;
  if (least === 0 || before < least || monster.actor.mp >= least) return;
  emit({
    type: 'monsterSpent',
    actor: monster.id,
    actorDef: monster.def,
    ability,
    floor: monster.floor,
    pos: { x: monster.pos.x, y: monster.pos.y },
    ...namesOf(monster),
  });
}
