/** The guarded caches a search is owed before the party walks up to them (ETH-046). */
import { TRAP_SEARCH_RANGE } from '../../content';
import type { Pos } from '../../core';
import { getMemory } from '../perception';
import type { ActorEntity, RunState } from '../state';

/** A remembered, unopened cache whose room `member` is near. */
export interface CacheNear extends Pos {
  room: { x: number; y: number; w: number; h: number };
}

/** How far `pos` is from the tiles of `room`: 0 inside it. */
export function roomGap(room: CacheNear['room'], pos: Pos): number {
  return Math.max(room.x - pos.x, 0, pos.x - (room.x + room.w - 1), room.y - pos.y, pos.y - (room.y + room.h - 1));
}

/** The unopened caches the party remembers whose rooms are within search range of `member`. Reads only memory. */
export function cachesNear(state: RunState, member: ActorEntity): CacheNear[] {
  const memory = getMemory(state, member.floor);
  const { width } = memory.terrain;
  return Object.entries(memory.features).flatMap(([key, { feature }]) =>
    feature.kind === 'cache' && !feature.open && roomGap(feature.room, member.pos) <= TRAP_SEARCH_RANGE
      ? [{ x: Number(key) % width, y: Math.floor(Number(key) / width), room: feature.room }]
      : [],
  );
}
