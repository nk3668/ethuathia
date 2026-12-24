import { Grid } from '../../core';
import type { Pos } from '../../core';
import { Terrain } from '../state';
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

/** Detects rectangular rooms (`w >= 3, h >= 3`) on a built floor's terrain grid. */
export function detectFloorRooms(terrain: Grid): Rect[] {
  const { width, height } = terrain;
  if (width < 3 || height < 3) return [];
  const core = new Grid(width, height, 'u8');
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let allFloor = true;
      for (let dy = -1; dy <= 1 && allFloor; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (terrain.get(x + dx, y + dy) !== Terrain.Floor) {
            allFloor = false;
            break;
          }
        }
      }
      if (allFloor) core.set(x, y, 1);
    }
  }

  const seen = new Grid(width, height, 'u8');
  const rooms: Rect[] = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (core.get(x, y) !== 1 || seen.get(x, y) === 1) continue;
      seen.set(x, y, 1);
      const queue: Pos[] = [{ x, y }];
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      for (const p of queue) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
        for (const [nx, ny] of [
          [p.x + 1, p.y],
          [p.x - 1, p.y],
          [p.x, p.y + 1],
          [p.x, p.y - 1],
        ] as const) {
          if (core.inBounds(nx, ny) && core.get(nx, ny) === 1 && seen.get(nx, ny) === 0) {
            seen.set(nx, ny, 1);
            queue.push({ x: nx, y: ny });
          }
        }
      }
      const bbox: Rect = { x: minX - 1, y: minY - 1, w: maxX - minX + 3, h: maxY - minY + 3 };
      const allOpen = rectTiles(bbox).every((t) => terrain.inBounds(t.x, t.y) && terrain.get(t.x, t.y) === Terrain.Floor);
      rooms.push(allOpen ? bbox : { x: x - 1, y: y - 1, w: 3, h: 3 });
    }
  }
  return rooms;
}
