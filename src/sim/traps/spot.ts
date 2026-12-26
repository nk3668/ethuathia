/**
 * Noticing traps (ETH-046) and the Tripwire Ledger's marks. A member's roll against a trap is fixed by the seed, the
 * floor, the tile and the member, so it needs no saved state, draws from no shared stream, and walking past again
 * doesn't reroll it. A leaf module: `perception.ts` imports it.
 */
import { TRAPS, TRAP_NOTICE_REACH } from '../../content';
import { Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import type { ActorEntity, Entity, EntityId, FloorId, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { addSearchSpot, rememberTrap, revealTrap } from './record';

/** A roll from 0 to 99, the same every time it is asked. */
export function trapRoll(state: RunState, stream: string): number {
  return new Rng(seedState(state.seed, stream)).int(0, 99);
}

/**
 * `member` looks for hidden traps among the tiles `visible`, within `reach`, adding `bonus` to Trap spotting. Each one
 * found gets its entity and a search spot, and is returned.
 */
export function noticeTraps(state: RunState, member: ActorEntity, visible: readonly Pos[], emit: Emit, bonus = 0, reach = TRAP_NOTICE_REACH): Entity[] {
  const floor = getFloor(state, member.floor);
  if (floor.traps === undefined) return [];
  const found: Entity[] = [];
  for (const trap of [...floor.traps]) {
    const { x, y } = trap.pos;
    if (Math.max(Math.abs(x - member.pos.x), Math.abs(y - member.pos.y)) > reach) continue;
    if (!visible.some((p) => p.x === x && p.y === y)) continue;
    const skill = statValue(state, member, 'trapSpot') - TRAPS.get(trap.def).difficulty + bonus;
    if (skill <= trapRoll(state, `traps/spot/${floor.id}/${x},${y}/${member.id}`)) continue;
    const entity = revealTrap(state, floor.id, trap, false);
    rememberTrap(state, floor.id, entity);
    addSearchSpot(floor, entity.pos);
    found.push(entity);
    emit({ type: 'trapFound', actor: member.id, trap: trap.def, floor: floor.id, pos: { x, y }, how: bonus > 0 ? 'searched' : 'noticed' });
  }
  return found;
}

/** The Tripwire Ledger's marks, made as the party arrives: found, though the tile may not be seen yet. */
export function markTraps(state: RunState, floorId: FloorId, actor: EntityId, emit: Emit): Entity[] {
  const marked = (getFloor(state, floorId).traps ?? []).filter((t) => t.ledger === true);
  return marked.map((trap) => {
    const entity = revealTrap(state, floorId, trap, false);
    rememberTrap(state, floorId, entity);
    emit({ type: 'trapFound', actor, trap: trap.def, floor: floorId, pos: { x: trap.pos.x, y: trap.pos.y }, how: 'marked' });
    return entity;
  });
}
