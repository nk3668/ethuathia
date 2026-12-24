/**
 * The floor as the return-trip deep surge finds it (ETH-136, ETH-157): its rooms, the tiles safe to
 * start on, what already stands there, and the room order biased toward the ascent route. Read by
 * `surgeFloor` (`encounterSurge.ts`).
 */
import { Grid } from '../../core';
import type { Pos, Rng } from '../../core';
import { FLOOR_TYPES } from '../../content';
import { isStanding, sharesTile } from '../entities';
import { floorTypeOf, stairsOn } from '../floors/dungeon';
import { builtCavePockets } from '../gen/cave';
import { inRoom, roomTiles } from '../gen/roomGeometry';
import { rectTiles } from '../gen/types';
import type { DraftRoom, Rect } from '../gen/types';
import { buildGoalMap, pathAlong, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { curtainsOn } from '../shelter';
import { Terrain } from '../state';
import type { FloorId, RunState } from '../state';
import { chebyshev, tileKey } from './encounterShared';
import type { OccupancyTracker } from './encounterShared';
import { floorOpenPathGrid } from './groupAi';
import { DEFAULT_RESPAWN_STAIRS_DISTANCE } from './monsters';
import type { RespawnOptions } from './monsters';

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

function minRouteDistance(tiles: readonly Pos[], routeDist: Grid | undefined): number {
  if (routeDist === undefined) return 0;
  let best = UNREACHABLE;
  for (const t of tiles) {
    const d = routeDist.get(t.x, t.y);
    if (d < best) best = d;
  }
  return best;
}

interface SurgeFloorContext {
  terrain: Grid;
  width: number;
  rooms: DraftRoom[];
  occ: OccupancyTracker;
  stairsRoomIndices: Set<number>;
  paths: PathGrid;
  routeDist: Grid | undefined;
  corridorTiles: Pos[];
  nonStairsRoomTiles: Pos[];
  allSafeTiles: Pos[];
  orderedRooms: DraftRoom[];
  nextGroupId: number;
}

export function buildSurgeFloorContext(
  state: RunState,
  floorId: FloorId,
  arrivalPos: Pos,
  options: RespawnOptions,
  rng: Rng,
): SurgeFloorContext | null {
  const floor = state.floors[floorId];
  if (floor === undefined) throw new Error(`Unknown floor "${floorId}"`);
  const terrain = Grid.wrap(floor.terrain);
  const width = terrain.width;
  const floorType = floorTypeOf(state, floorId);
  const pockets = floorType === null ? undefined : builtCavePockets(FLOOR_TYPES.get(floorType), terrain);
  const rooms = pockets ?? detectFloorRooms(terrain);

  const stairs: Pos[] = [];
  const takenFeatures = new Set<number>();
  const occTiles = new Map<number, { count: number; allShare: boolean }>();
  let maxGroupId = 0;
  // A clearing behind a curtain counts as taken (ETH-305): no surge monster starts or patrols there.
  for (const { inside } of curtainsOn(state, floorId)) for (const tile of rectTiles(inside)) takenFeatures.add(tileKey(tile, width));

  for (const id of floor.entities) {
    const e = state.entities[id];
    if (e === undefined) continue;
    if (e.feature !== undefined) {
      takenFeatures.add(tileKey(e.pos, width));
      if (e.feature.kind === 'stairs') stairs.push(e.pos);
    }
    if (e.monster?.groupId !== undefined && e.monster.groupId > maxGroupId) {
      maxGroupId = e.monster.groupId;
    }
    if (!isStanding(e)) continue;
    const k = tileKey(e.pos, width);
    const canShare = sharesTile(e);
    const existing = occTiles.get(k);
    if (existing === undefined) occTiles.set(k, { count: 1, allShare: canShare });
    else {
      existing.count += 1;
      existing.allShare = existing.allShare && canShare;
    }
  }

  const avoid: Pos[] = [arrivalPos, ...stairs];
  for (const id of state.party) {
    const member = state.entities[id];
    if (member?.actor !== undefined && member.actor.hp > 0 && member.floor === floorId) avoid.push(member.pos);
  }

  const stairsDistance = Math.max(0, options.stairsDistance ?? DEFAULT_RESPAWN_STAIRS_DISTANCE);
  const occ: OccupancyTracker = { width, takenFeatures, stairs, avoid, stairsDistance, tiles: occTiles };

  const stairsRoomIndices = new Set<number>();
  rooms.forEach((room, idx) => {
    if (avoid.some((a) => inRoom(a, room))) stairsRoomIndices.add(idx);
  });

  const paths = floorOpenPathGrid(state, floorId);
  const exitStairs = stairsOn(state, floorId, 'up')?.pos;
  let routeDist: Grid | undefined;
  if (exitStairs !== undefined) {
    const toExit = buildGoalMap(paths, [exitStairs]);
    const routeTiles =
      toExit.get(arrivalPos.x, arrivalPos.y) === UNREACHABLE
        ? [arrivalPos]
        : [arrivalPos, ...pathAlong(paths, toExit, arrivalPos)];
    routeDist = buildGoalMap(paths, routeTiles);
  }

  const corridorTiles: Pos[] = [];
  const nonStairsRoomTiles: Pos[] = [];
  const allSafeTiles: Pos[] = [];

  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      if (terrain.get(x, y) !== Terrain.Floor) continue;
      const p = { x, y };
      if (takenFeatures.has(tileKey(p, width)) || avoid.some((a) => chebyshev(a, p) < stairsDistance)) continue;
      const roomIdx = rooms.findIndex((r) => inRoom(p, r));
      if (roomIdx === -1) {
        corridorTiles.push(p);
        allSafeTiles.push(p);
      } else if (!stairsRoomIndices.has(roomIdx)) {
        nonStairsRoomTiles.push(p);
        allSafeTiles.push(p);
      }
    }
  }

  if (allSafeTiles.length === 0) {
    // Allow safe non-stairs tiles inside large single-room hand-built test maps when no outside tiles exist.
    for (let y = 0; y < terrain.height; y++) {
      for (let x = 0; x < terrain.width; x++) {
        if (terrain.get(x, y) !== Terrain.Floor) continue;
        const p = { x, y };
        if (takenFeatures.has(tileKey(p, width)) || avoid.some((a) => chebyshev(a, p) < stairsDistance)) continue;
        allSafeTiles.push(p);
      }
    }
  }
  if (allSafeTiles.length === 0) return null;

  const eligibleRoomIndices = rooms
    .map((room, idx) => ({
      idx,
      tiles: roomTiles(room).filter(
        (t) =>
          terrain.get(t.x, t.y) === Terrain.Floor &&
          !takenFeatures.has(tileKey(t, width)) &&
          avoid.every((a) => chebyshev(a, t) >= stairsDistance),
      ),
    }))
    .filter(({ idx, tiles }) => !stairsRoomIndices.has(idx) && tiles.length > 0);

  // Bias room squad order toward the arrival -> stairsUp ascent route.
  eligibleRoomIndices.sort((a, b) => minRouteDistance(a.tiles, routeDist) - minRouteDistance(b.tiles, routeDist) || a.idx - b.idx);
  const split = Math.max(1, Math.ceil(eligibleRoomIndices.length / 2));
  const orderedRooms = [
    ...rng.shuffle(eligibleRoomIndices.slice(0, split)),
    ...rng.shuffle(eligibleRoomIndices.slice(split)),
  ].map(({ idx }) => rooms[idx] as DraftRoom);

  return {
    terrain,
    width,
    rooms,
    occ,
    stairsRoomIndices,
    paths,
    routeDist,
    corridorTiles,
    nonStairsRoomTiles,
    allSafeTiles,
    orderedRooms,
    nextGroupId: maxGroupId + 1,
  };
}
