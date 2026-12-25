/**
 * The Thriving Dark Omen (ETH-067): a living, hurt monster heals a share of its maximum HP every few game turns,
 * unless it is burning. It heals once per interval of game time, on its first turn in it, so a fast monster heals no
 * more often than a slow one. No RNG, and nothing written with the Omen off.
 */
import { statValue } from '../stats/getStat';
import { thrivingEffect } from '../stats/omenEffects';
import type { ActorEntity, RunState } from '../state';

const BURNING = 'status.burning';

/** Called at the start of each monster's turn. */
export function thrivingRegen(state: RunState, actor: ActorEntity): void {
  const effect = thrivingEffect(state);
  const monster = actor.monster;
  if (effect === undefined || monster === undefined || actor.actor.faction !== 'monster') return;
  const beat = Math.floor(state.turn / effect.every);
  const last = monster.regenBeat;
  monster.regenBeat = beat;
  if (last === undefined || beat <= last || actor.actor.hp <= 0 || actor.stats?.statuses.some((s) => s.status === BURNING) === true) return;
  const max = statValue(state, actor, 'hp');
  if (actor.actor.hp >= max) return;
  actor.actor.hp = Math.min(max, actor.actor.hp + Math.max(1, Math.floor((max * effect.percent) / 100)));
}
