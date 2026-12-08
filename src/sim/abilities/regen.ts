/**
 * Cooldowns and MP over time (ETH-037). Cooldowns drop at the start of the owner's own turn.
 * MP comes back at the end of an adventurer's turn by a clock in its own turns (CLAUDE.md, option
 * B, "calm and rest"): the clock gains 1 a turn, or 2 on a turn spent waiting, and every
 * `MP_INTERVAL_CALM` (no foe in sight) or `MP_INTERVAL_FIGHT` (a foe in sight) it pays 1 MP.
 */
import { visibleEnemies } from '../combat/rules';
import type { TurnCtx } from '../domain';
import { statValue } from '../stats/getStat';
import { MP_INTERVAL_CALM, MP_INTERVAL_FIGHT, MP_INTERVAL_FIGHT_MIN } from './state';

/** Turn start: every cooldown of the actor drops by one; those reaching 0 are forgotten. */
export function tickCooldowns({ actor }: TurnCtx): void {
  const cooldowns = actor.actor.cooldowns;
  if (cooldowns === undefined) return;
  for (const id of Object.keys(cooldowns)) {
    const left = (cooldowns[id] as number) - 1;
    if (left < 1) Reflect.deleteProperty(cooldowns, id);
    else cooldowns[id] = left;
  }
  if (Object.keys(cooldowns).length === 0) delete actor.actor.cooldowns;
}

/**
 * A monster below its MP pool regains 1 MP every this many of its own turns, and only while no
 * enemy is in sight (ETH-228, Nate 2026-12-08): in a standing fight it never recovers.
 */
export const MP_INTERVAL_MONSTER = 6;

/** Turn end: a monster below full MP, with no enemy in sight, advances its clock and may regain 1 MP. Waiting does not speed it up. */
export function regenMonsterMp({ state, actor }: TurnCtx): void {
  const a = actor.actor;
  if (a.faction !== 'monster' || a.hp <= 0) return;
  const max = statValue(state, actor, 'mp');
  if (a.mp >= max) {
    delete a.mpClock;
    return;
  }
  if (visibleEnemies(state, actor).length > 0) return;
  let clock = (a.mpClock ?? 0) + 1;
  if (clock >= MP_INTERVAL_MONSTER) {
    a.mp += 1;
    clock -= MP_INTERVAL_MONSTER;
  }
  if (a.mp >= max) delete a.mpClock;
  else a.mpClock = clock;
}

/** Turn end: an adventurer below full MP advances its clock and may regain 1 MP. */
export function regenMp({ state, actor, request }: TurnCtx): void {
  const a = actor.actor;
  // Only an adventurer with abilities spends MP, so only it needs the clock (a class with none changes nothing).
  if (a.faction !== 'party' || a.hp <= 0 || actor.adventurer?.abilities === undefined) return;
  const max = statValue(state, actor, 'mp');
  if (a.mp >= max) {
    delete a.mpClock;
    return;
  }
  const interval =
    visibleEnemies(state, actor).length === 0 ? MP_INTERVAL_CALM : Math.max(MP_INTERVAL_FIGHT_MIN, MP_INTERVAL_FIGHT - statValue(state, actor, 'mpRecovery'));
  let clock = (a.mpClock ?? 0) + (request?.id === 'wait' ? 2 : 1);
  if (clock >= interval) {
    a.mp += 1;
    clock -= interval;
  }
  if (a.mp >= max) delete a.mpClock;
  else a.mpClock = clock;
}
