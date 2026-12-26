/**
 * Fire vents (ETH-311): burning floor. Entering one, or starting a turn on one, sets the walker
 * Burning; a template with the firewalker tag does neither. Pathing goes round them (`goalMap.ts`).
 */
import { Grid } from '../core';
import type { Pos } from '../core';
import { STATUS_BURNING, EMBER_BURN_TURNS } from '../content';
import { getFloor, walksFire } from './entities';
import type { Emit } from './events';
import { namesOf } from './combat/overlay';
import { partyVisible } from './perception';
import { shunsTrap } from './traps/record';
import { Terrain } from './state';
import type { Entity, FloorId, RunState } from './state';
import { applyStatus } from './stats/statuses';

export function isVent(state: RunState, floorId: FloorId, pos: Pos): boolean {
  const terrain = Grid.wrap(getFloor(state, floorId).terrain);
  return terrain.inBounds(pos.x, pos.y) && terrain.get(pos.x, pos.y) === Terrain.FireVent;
}

/**
 * True if a single step onto `to`, chosen without a path grid (wandering, backing off), is one
 * `actor` won't take: from dry ground onto a vent, or a party member onto a trap the party knows of (ETH-046).
 */
export function shunsStep(state: RunState, actor: Entity, to: Pos): boolean {
  if (shunsTrap(state, actor, to)) return true;
  return isVent(state, actor.floor, to) && !walksFire(actor) && !isVent(state, actor.floor, actor.pos);
}

/**
 * Burns `entity` if it stands on a vent. `from` is where it stepped from, or left out at the start
 * of its turn. The line naming the vent is said on stepping in, and whenever it sets someone alight
 * who wasn't.
 */
export function scorchOnVent(state: RunState, entity: Entity, emit: Emit, from?: Pos): void {
  if (entity.actor === undefined || entity.actor.hp <= 0 || !isVent(state, entity.floor, entity.pos) || walksFire(entity)) return;
  const steppedIn = from !== undefined && !isVent(state, entity.floor, from);
  const alight = entity.stats?.statuses.some((s) => s.status === STATUS_BURNING.id) === true;
  if (steppedIn || !alight) {
    const width = getFloor(state, entity.floor).terrain.width;
    const seen = state.party.includes(entity.id) || partyVisible(state, entity.floor).cells[entity.pos.y * width + entity.pos.x] === 1;
    emit({
      type: 'ventScorched',
      actor: entity.id,
      actorDef: entity.def,
      floor: entity.floor,
      pos: { x: entity.pos.x, y: entity.pos.y },
      ...(seen ? {} : { visible: false as const }),
      ...namesOf(entity),
    });
  }
  // A hazard, not a blow: status resistance would cut the burn to the turn it was caught in, which ends before it bites.
  applyStatus(state, entity, STATUS_BURNING.id, EMBER_BURN_TURNS, emit, 1, false, undefined, undefined, true);
}
