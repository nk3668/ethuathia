
/**
 * The sleeper's state and waking it (ETH-097): the sleep rule, `isAsleep` and `wakeUp`. A leaf under
 * `groupAi.ts` (a hit monster's alert wakes it) and `sleep.ts` (wake checks, generation).
 */
import { getFloor } from '../entities';
import type { Emit } from '../events';
import type { Rule } from '../ai/types';
import type { Entity, RunState } from '../state';
import { namesOf } from './overlay';

/** The rule every sleeper's list starts with. */
export const SLEEP_RULE_IDS = { condition: 'cond.asleep', action: 'act.sleep' } as const;

/** The sleep rule as it sits in a monster's `ai.rules`. */
export function sleepRule(): Rule {
  return { condition: { id: SLEEP_RULE_IDS.condition }, action: { id: SLEEP_RULE_IDS.action }, enabled: true };
}

/** What woke a monster. */
export type WakeCause = 'noise' | 'proximity' | 'damage' | 'ally';
export type WakeReason = { cause: WakeCause; zoneName?: never } | { cause: 'zone'; zoneName: string };

/** True for a monster that is asleep. */
export function isAsleep(entity: Entity): boolean {
  return entity.monster?.asleep === true;
}

function dropSleepRule(entity: Entity): void {
  if (entity.ai !== undefined) entity.ai.rules = entity.ai.rules.filter((r) => r.action.id !== SLEEP_RULE_IDS.action);
}

/**
 * Wakes `monster` and every sleeper of its group on the floor (the alert that follows is the
 * caller's). Emits one `monsterWoke` for the whole group when `emit` is given and someone is alive
 * to tell of it and the party has seen it. If the monster died in its sleep, the first living
 * packmate is the subject. Zone wakes retain their zone as the cause. Returns how many woke.
 */
export function wakeUp(state: RunState, monster: Entity, cause: WakeCause | { zoneName: string }, emit?: Emit, by?: Entity): number {
  if (!isAsleep(monster)) return 0;
  const woken: Entity[] = [monster];
  const groupId = monster.monster?.groupId;
  if (groupId !== undefined) {
    for (const id of getFloor(state, monster.floor).entities) {
      const mate = state.entities[id];
      if (mate === undefined || mate.id === monster.id || !isAsleep(mate) || mate.monster?.groupId !== groupId) continue;
      if (mate.actor !== undefined && mate.actor.hp > 0) woken.push(mate);
    }
  }
  for (const e of woken) {
    Reflect.deleteProperty(e.monster as object, 'asleep');
    dropSleepRule(e);
  }
  const subject = woken.find((e) => e.actor !== undefined && e.actor.hp > 0);
  // Only a monster the party has seen is told of: a wake out of sight must not reveal what is there.
  if (emit !== undefined && subject !== undefined && subject.monster?.sighted === true) {
    const reason: WakeReason = typeof cause === 'string'
      ? { cause: subject === monster ? cause : 'ally' }
      : { cause: 'zone', zoneName: cause.zoneName };
    emit({
      type: 'monsterWoke',
      monster: subject.id,
      def: subject.def,
      ...reason,
      kin: woken.filter((e) => e !== subject && e.actor !== undefined && e.actor.hp > 0).length,
      floor: subject.floor,
      pos: { x: subject.pos.x, y: subject.pos.y },
      ...(by === undefined ? {} : { by: by.id }),
      ...namesOf(subject),
    });
  }
  return woken.length;
}
