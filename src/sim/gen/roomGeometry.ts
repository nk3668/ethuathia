import type { Pos } from '../../core';
import { rectTiles } from './types';
import type { DraftRoom, Rect } from './types';

/** Exact room tiles in placement order. Hall rectangles retain their original row order. */
export function roomTiles(room: DraftRoom): readonly Pos[] {
  return room.tiles ?? rectTiles(room);
}

export function inRoom(pos: Pos, room: DraftRoom): boolean {
  if (pos.x < room.x || pos.x >= room.x + room.w || pos.y < room.y || pos.y >= room.y + room.h) return false;
  return room.tiles?.some((t) => t.x === pos.x && t.y === pos.y) ?? true;
}

/** Largest rectangular interior containing `pos`, for existing saved home-room and cache references. */
export function roomInterior(room: DraftRoom, pos: Pos): Rect {
  if (room.tiles === undefined) return { x: room.x, y: room.y, w: room.w, h: room.h };

  const left = new Map<number, number>();
  const right = new Map<number, number>();
  for (let y = room.y; y < room.y + room.h; y++) {
    if (!inRoom({ x: pos.x, y }, room)) continue;
    let min = pos.x;
    let max = pos.x;
    while (inRoom({ x: min - 1, y }, room)) min--;
    while (inRoom({ x: max + 1, y }, room)) max++;
    left.set(y, min);
    right.set(y, max);
  }

  let best: Rect = { ...pos, w: 1, h: 1 };
  let topLeft = room.x;
  let topRight = room.x + room.w - 1;
  for (let top = pos.y; left.has(top); top--) {
    topLeft = Math.max(topLeft, left.get(top) as number);
    topRight = Math.min(topRight, right.get(top) as number);
    let min = topLeft;
    let max = topRight;
    for (let bottom = pos.y; left.has(bottom); bottom++) {
      min = Math.max(min, left.get(bottom) as number);
      max = Math.min(max, right.get(bottom) as number);
      const w = max - min + 1;
      const h = bottom - top + 1;
      if (w * h > best.w * best.h) best = { x: min, y: top, w, h };
    }
  }
  return best;
}
