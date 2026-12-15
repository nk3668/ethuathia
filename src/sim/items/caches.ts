/**
 * Guarded caches (ETH-045): where an artifact is found.
 *
 * A cache is a marker feature (`feature.cache`), the artifact lying on its tile as an ordinary floor
 * item, and a pack of monsters set to guard the room, built by the same threat-budget encounter
 * code room encounters use. Nothing else about it is special: the artifact is picked up by the
 * usual rules, and the marker turns `open` when it is taken.
 *
 * Which artifact lies on which floor is a pure function of the run seed (`cacheArtifactFor`). The
 * room, the tile and the guards draw from a stream of their own (`items/cache/<floor>`), never the
 * layout or loot streams, so a floor with no cache, or a run with caches off, is exactly as before.
 */
import { MONSTERS } from '../../content';
import { Rng } from '../../core';
import type { Pos } from '../../core';
import { floorThreatBudget, partySizeBudgetMul, populateRoomSquad } from '../combat/encounters';
import { pickBlueprint, recordPlacement, tileKey } from '../combat/encounterShared';
import type { OccupancyTracker } from '../combat/encounterShared';
import { monstersForDanger } from '../combat/monsters';
import { featureAt } from '../entities';
import type { Emit } from '../events';
import { readParams } from '../gen/params';
import { inRoom, roomInterior, roomTiles } from '../gen/roomGeometry';
import { defineGenStep } from '../gen/types';
import type { DraftRoom, FloorDraft } from '../gen/types';
import { DEFS, Terrain } from '../state';
import type { EntityId, FloorId, RunState } from '../state';
import { cacheArtifactFor, makeArtifact } from './artifact';

/** The guards' threat budget as a share of the floor's whole budget (a room encounter averages about a fifth), before the multiplier. */
export const CACHE_GUARD_ROOM_SHARE = 0.2;
/** The multiplier on that share: a cache is guarded harder than an ordinary room. Provisional (ETH-166). */
export const CACHE_GUARD_BUDGET_MUL = 1.5;

/** The highest monster group id already used by `draft`'s spawns (0 for none). */
function lastGroupId(draft: FloorDraft): number {
  let last = 0;
  for (const s of draft.spawns) last = Math.max(last, s.monster?.groupId ?? 0);
  return last;
}

/** Whether `room` may hold a cache: it has a free floor tile and no stairs, and isn't where the party arrives. */
function cacheRooms(draft: FloorDraft): DraftRoom[] {
  const arrival = draft.features.find((f) => f.feature.kind === 'stairs' && f.feature.dir === 'up')?.pos ?? draft.starts[0];
  const stairs = draft.features.filter((f) => f.feature.kind === 'stairs').map((f) => f.pos);
  return draft.rooms.filter((room) => {
    if (arrival !== undefined && inRoom(arrival, room)) return false;
    if (stairs.some((s) => inRoom(s, room))) return false;
    return freeTiles(draft, room).length > 0;
  });
}

/** Floor tiles of `room` with no feature, start or item on them. */
function freeTiles(draft: FloorDraft, room: DraftRoom): Pos[] {
  const taken = new Set<number>();
  const { terrain } = draft;
  for (const f of draft.features) taken.add(tileKey(f.pos, terrain.width));
  for (const s of draft.starts) taken.add(tileKey(s, terrain.width));
  for (const it of draft.items) taken.add(tileKey(it.pos, terrain.width));
  return roomTiles(room).filter((t) => terrain.get(t.x, t.y) === Terrain.Floor && !taken.has(tileKey(t, terrain.width)));
}

/** The guard squad for `room`: the encounter builder at the cache's budget, avoiding the tiles already taken. Returns how many it placed. */
function placeGuards(draft: FloorDraft, room: DraftRoom, markerAt: Pos, budgetMul: number, rng: Rng): number {
  const danger = Math.max(1, draft.danger);
  const ecology = draft.dungeon?.ecology;
  const pool = monstersForDanger(danger, ecology);
  if (pool.length === 0) return 0;
  const width = draft.terrain.width;
  const stairs = draft.features.filter((f) => f.feature.kind === 'stairs').map((f) => f.pos);
  const occ: OccupancyTracker = {
    width,
    takenFeatures: new Set([...draft.features.map((f) => tileKey(f.pos, width)), tileKey(markerAt, width)]),
    stairs,
    avoid: stairs,
    stairsDistance: 7,
    tiles: new Map(),
  };
  for (const s of draft.spawns) if (MONSTERS.has(s.def)) recordPlacement(occ, MONSTERS.get(s.def), s.pos);
  const mul = (draft.dungeon?.encounters?.budgetMul ?? 1) * (draft.risk?.budgetMul ?? 1) * budgetMul * partySizeBudgetMul(draft.partySize, draft.partyBudgetStep);
  const roomBudget = Math.max(2, Math.round(floorThreatBudget(danger, mul) * CACHE_GUARD_ROOM_SHARE));
  const before = draft.spawns.length;
  const bp = pickBlueprint(danger, pool, roomBudget, rng);
  populateRoomSquad(draft, occ, room, lastGroupId(draft) + 1, bp, danger, pool, ecology, roomBudget, roomBudget, 0, rng);
  return draft.spawns.length - before;
}

export const GEN_CACHES = defineGenStep({
  id: 'gen.caches',
  name: 'Place a guarded cache',
  description:
    'On the floor a named artifact lies on in this run (if any), marks a chamber with a guarded cache: the artifact on a tile and a pack of monsters set to guard the room. Draws only from its own seeded stream.',
  parse(raw) {
    return readParams(raw, { guardBudgetMul: { default: CACHE_GUARD_BUDGET_MUL, min: 0.1, max: 10 } });
  },
  run(draft, p) {
    if (draft.seed === undefined) return;
    const artifact = cacheArtifactFor(draft.seed, draft.depth);
    if (artifact === undefined) return;
    const floorId = draft.floorId ?? '';
    // With a route fork two floors can share a depth: exactly one of them, picked from the seed, holds the cache.
    const siblings = [...(draft.siblingFloors ?? [floorId])].sort();
    if (siblings[Rng.seeded(draft.seed, `items/cache-floor/${draft.depth}`).int(0, siblings.length - 1)] !== floorId) return;
    const rng = Rng.seeded(draft.seed, `items/cache/${floorId}`);
    const allRooms = cacheRooms(draft);
    if (allRooms.length === 0) return;
    // A room with no encounter of its own, when there is one, so the guards are the only pack in it.
    const quiet = allRooms.filter((r) => !draft.spawns.some((sp) => inRoom(sp.pos, r)));
    const rooms = quiet.length > 0 ? quiet : allRooms;
    const room = rng.pick(rooms);
    const pos = rng.pick(freeTiles(draft, room));
    // Guards first: a cache nobody can guard is not placed.
    if (placeGuards(draft, room, pos, p.guardBudgetMul, rng) === 0) return;
    draft.features.push({ def: DEFS.cache, pos, feature: { kind: 'cache', open: false, room: roomInterior(room, pos) } });
    draft.items.push({ pos, item: makeArtifact(artifact) });
  },
});

/** The cache marker on `pos`, if it is there and still closed. */
function closedCacheAt(state: RunState, floor: FloorId, pos: Pos) {
  const e = featureAt(state, floor, pos);
  return e?.feature?.kind === 'cache' && !e.feature.open ? e : undefined;
}

/** Marks the cache on `pos` open once something is taken from it, and says so. */
export function openCacheAt(state: RunState, floor: FloorId, pos: Pos, actor: EntityId, emit: Emit): void {
  const cache = closedCacheAt(state, floor, pos);
  if (cache?.feature?.kind !== 'cache') return;
  cache.feature.open = true;
  emit({ type: 'cacheOpened', actor, floor, pos: { x: pos.x, y: pos.y } });
}

/** True if `pos` holds a closed cache marker (for `noticeItems`). */
export function hasClosedCacheAt(state: RunState, floor: FloorId, pos: Pos): boolean {
  return closedCacheAt(state, floor, pos) !== undefined;
}

