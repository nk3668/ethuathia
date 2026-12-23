/**
 * The prize on a marked monster (ETH-308: a Trial Hall's champion), paid by `killActor` whatever
 * killed it: XP to each living party member on its floor, Class Mastery for the run (carried by
 * `prizeWon` into `track.xp`) and Chart Fragments. Never paid twice: the prize is taken off the
 * monster as it is paid.
 */
import { ENCOUNTERS } from '../../content';
import type { Pos } from '../../core';
import type { Emit } from '../events';
import { getFloor } from '../entities';
import type { ActorEntity, EntityId, FloorId, RunState } from '../state';
import { grantXp } from '../stats/leveling';
import { defineChronicleKind } from './chronicle';

/**
 * The marked monster `actor` (of def `def`) died. `xp` is what each living member on the floor earns,
 * before the run's XP bonus; `mastery` is what every class in the party adds at run end.
 */
export interface PrizeEvent {
  type: 'prizeWon';
  actor: EntityId;
  def: string;
  source: string;
  xp: number;
  mastery: number;
  floor: FloorId;
  pos: Pos;
}

/** A run chronicle moment and highlight: the party won a marked monster's prize. `ids` is its def. */
export const CHRONICLE_PRIZE_WON = defineChronicleKind({ id: 'prizeWon', priority: 38 });

export function settlePrize(state: RunState, victim: ActorEntity, floor: FloorId, pos: Pos, emit: Emit): void {
  const prize = victim.monster?.prize;
  if (victim.monster === undefined || prize === undefined) return;
  delete victim.monster.prize;
  const xp = prize.xpPerDepth * getFloor(state, floor).depth;
  const at = { floor, pos: { x: pos.x, y: pos.y } };
  emit({ type: 'prizeWon', actor: victim.id, def: victim.def, source: prize.source, xp, mastery: prize.mastery, ...at });
  for (const id of state.party) {
    const member = state.entities[id];
    // `grantXp` leaves out the fallen.
    if (member !== undefined && member.floor === floor) grantXp(state, member, xp, 'trial', victim.def, emit);
  }
  emit({ type: 'fragmentsAwarded', amount: prize.fragments, source: prize.source, name: ENCOUNTERS.get(prize.source).name, ...at });
}
