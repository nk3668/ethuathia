/** What ringing the Silent Bellfoundry's bell does beyond its Fragments (ETH-306): the `bellWard` and `wake` outcomes. */
import { STATUS_BELL_WARD } from '../../content';
import type { Pos } from '../../core';
import { broadcastAlert } from '../combat/groupAi';
import { isDormant, wakeDormant } from '../combat/wake';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import type { ActorEntity, EntityId, FloorId, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { grantLastingShield } from '../stats/statuses';

/** The Bell ward on each of `members`: `percent` of its maximum HP now, rounded, at least 1. */
export function ringBellWard(state: RunState, members: readonly EntityId[], percent: number, emit: Emit): void {
  for (const id of members) {
    const member = state.entities[id];
    if (member === undefined) continue;
    const amount = Math.max(1, Math.round((statValue(state, member, 'hp') * percent) / 100));
    grantLastingShield(state, member, STATUS_BELL_WARD.id, amount, emit);
  }
}

/** Wakes every living dormant monster on `floor` and alerts each to `ringer`. Returns how many woke. */
export function wakeDormantMonsters(state: RunState, floor: FloorId, ringer: Pos): number {
  let count = 0;
  for (const id of [...getFloor(state, floor).entities]) {
    const monster = state.entities[id];
    if (monster?.actor === undefined || monster.actor.hp <= 0 || !isDormant(monster)) continue;
    count += wakeDormant(state, monster, 'bell');
    // Its partner woke with it, and the alert reaches the whole group.
    broadcastAlert(state, monster as ActorEntity, ringer);
  }
  return count;
}
