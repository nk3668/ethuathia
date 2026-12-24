/**
 * Where a leashed monster (ETH-312, `MonsterPart.leash`) may walk: never out of its `homeRoom` under
 * its own power. Movement and path grids read this; how it fights is `leash.ts`. A shove is not its
 * own power, so it can end up outside, and then these rules stop applying until it is back.
 */
import type { Pos } from '../../core';
import { entitiesAt } from '../entities';
import type { Rect } from '../gen/types';
import type { PathGrid } from '../goalMap';
import type { Entity, FloorId, RunState } from '../state';

export function inRoom(pos: Pos, room: Rect): boolean {
  return pos.x >= room.x && pos.x < room.x + room.w && pos.y >= room.y && pos.y < room.y + room.h;
}

/** The room `entity` is held in right now: a leashed monster standing inside its home room, else `undefined`. */
function holding(entity: Entity): Rect | undefined {
  const monster = entity.monster;
  if (monster?.leash === undefined || monster.homeRoom === undefined) return undefined;
  return inRoom(entity.pos, monster.homeRoom) ? monster.homeRoom : undefined;
}

/** Whether a step from `from` to `to` would take a leashed monster standing there out of its room. */
export function leavesLeash(state: RunState, floorId: FloorId, from: Pos, to: Pos): boolean {
  // Asked of every step: most floors hold nothing leashed, and need no search of the tile.
  if (state.floors[floorId]?.entities.some((id) => state.entities[id]?.monster?.leash !== undefined) !== true) return false;
  return entitiesAt(state, floorId, from).some((e) => {
    const room = holding(e);
    return room !== undefined && !inRoom(to, room);
  });
}

/** Closes every tile outside its room on `paths`, for a leashed monster inside it. */
export function restrictToLeash(paths: PathGrid, actor: Entity): void {
  const room = holding(actor);
  if (room === undefined) return;
  for (let i = 0; i < paths.cost.length; i++) {
    if (!inRoom({ x: i % paths.width, y: Math.floor(i / paths.width) }, room)) paths.cost[i] = 0;
  }
}
