/**
 * A monster running dry (ETH-228): when paying for an ability takes its MP below the cost of a
 * heal it could afford before, the log says it is spent, naming that heal. It needs no state: the
 * notice can only fire when a cast crosses that line, so it fires again only after MP has come
 * back and been spent.
 */
import type { Emit } from '../events';
import { namesOf } from '../combat/overlay';
import type { ActorEntity, RunState } from '../state';
import { abilitiesOf, resolveAbility } from './state';

/** The heal ability of `monster` that `paid` MP (just taken off) put out of reach, with the cheapest such cost, or null. */
export function healLostTo(state: RunState, monster: ActorEntity, paid: number): string | null {
  const before = monster.actor.mp + paid;
  let lost: { id: string; mp: number } | null = null;
  for (const def of abilitiesOf(monster)) {
    if (!def.abilityTags.includes('heal')) continue;
    const mp = resolveAbility(state, monster, def).mp;
    if (mp > 0 && before >= mp && monster.actor.mp < mp && (lost === null || mp < lost.mp)) lost = { id: def.id, mp };
  }
  return lost === null ? null : lost.id;
}

/** Says a monster is spent when `paid` MP just put one of its heals out of reach. */
export function noteSpent(state: RunState, monster: ActorEntity, paid: number, emit: Emit): void {
  if (monster.monster === undefined || paid <= 0) return;
  const heal = healLostTo(state, monster, paid);
  if (heal === null) return;
  emit({
    type: 'monsterSpent',
    actor: monster.id,
    actorDef: monster.def,
    ability: heal,
    floor: monster.floor,
    pos: { x: monster.pos.x, y: monster.pos.y },
    ...namesOf(monster),
  });
}
