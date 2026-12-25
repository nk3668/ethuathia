/**
 * The Short Leash Omen (ETH-067): each visit to a floor has a time limit (`leashClock`). The log warns 50 turns ahead;
 * once the time is up, hunting packs arrive out of the party's sight and track it until it moves on. Hunters fit the
 * floor's monsters and Danger, carry nothing and pay nothing when they die (`MonsterPart.hunter`).
 *
 * The clock is checked at the end of every actor's turn, for each floor a living party member stands on, so a split
 * party has a clock on each. With the Omen off nothing here reads an RNG or writes state. It never retreats the run:
 * the baseline only treats the limit as its floor cap (`cond.floor_overstayed`).
 */
import { Grid, Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import { MONSTERS } from '../../content';
import type { MonsterRole } from '../../content';
import { canPlaceOnTile, chebyshev, pickClusteredTile, pickMonsterForSlot, recordPlacement, tileKey } from '../combat/encounterShared';
import type { OccupancyTracker } from '../combat/encounterShared';
import { floorOpenPathGrid } from '../combat/groupAi';
import { DEFAULT_RESPAWN_STAIRS_DISTANCE, monstersForDanger, nextGroupId, spawnMonster, templateChanceFor } from '../combat/monsters';
import { rollTemplates } from '../combat/overlay';
import { isStanding, sharesTile } from '../entities';
import type { Emit } from '../events';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { registerInvariant } from '../invariants';
import { partyVisible } from '../perception';
import { Terrain } from '../state';
import type { ActorEntity, FloorId, RunState } from '../state';
import { floorRisk, leashEffect } from '../stats/omenEffects';
import { floorDanger, floorDungeon, floorEcology, floorNode } from './dungeon';
import { leashClock } from './floorClock';

/** How far ahead of the first pack the log warns. */
export const LEASH_WARNING_TURNS = 50;

/** No pack arrives, or only part of one, while this many hunters already live on the floor. */
export const MAX_FLOOR_HUNTERS = 12;

/** One floor's Short Leash record, at `state.domains.floors.leash[floorId]`. */
export interface FloorLeash {
  /** Which visit to the floor this is, from 1. */
  visit: number;
  /** The turn this visit began. */
  since: number;
  /** Packs that have come due this visit, whether or not one could be placed. */
  packs: number;
  /** Set once the warning for this visit has been given. */
  warned?: true;
  /** The limit the warning and the packs above were timed by. */
  limit?: number;
  /** Packs that came under a smaller limit, so don't count against this one. */
  early?: number;
}

/**
 * A bonus section opened mid-visit makes the floor larger and its limit longer. The warning is given again ahead of
 * the new limit and the packs are timed from it. If that limit has passed too, the next pack is the first one still
 * ahead on the new schedule.
 */
function retime(visit: FloorLeash, limit: number, every: number, elapsed: number): void {
  if (visit.limit !== undefined && limit > visit.limit) {
    delete visit.warned;
    const passed = elapsed < limit ? 0 : Math.floor((elapsed - limit) / every) + 1;
    const early = visit.packs - Math.min(visit.packs, passed);
    if (early > 0) visit.early = early;
    else delete visit.early;
  }
  visit.limit = limit;
}

/** This visit's record for `floorId`, made on the first visit's first need. */
function record(state: RunState, floorId: FloorId): FloorLeash {
  const all = (state.domains.floors.leash ??= {});
  return (all[floorId] ??= { visit: 1, since: state.domains.floors.arrived[floorId] ?? state.turn, packs: 0 });
}

/** Starts the clock again: a living party member is arriving on `floorId`, reached before, with no other there. */
export function restartLeash(state: RunState, floorId: FloorId): void {
  if (leashEffect(state) === undefined) return;
  const slice = state.domains.floors;
  const visit = (slice.leash?.[floorId]?.visit ?? 1) + 1;
  (slice.leash ??= {})[floorId] = { visit, since: state.turn, packs: 0 };
}

/** The floors a living party member stands on, in party order. */
function partyFloors(state: RunState): FloorId[] {
  const out: FloorId[] = [];
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor !== undefined && e.actor.hp > 0 && !out.includes(e.floor)) out.push(e.floor);
  }
  return out;
}

/** Gives the warning, and sends a pack, on each party floor where one has come due. */
export function tickShortLeash(state: RunState, emit: Emit): void {
  if (leashEffect(state) === undefined) return;
  for (const floorId of partyFloors(state)) {
    const clock = leashClock(state, floorId);
    if (clock === undefined || clock.elapsed < clock.limit - LEASH_WARNING_TURNS) continue;
    const visit = record(state, floorId);
    retime(visit, clock.limit, clock.every, clock.elapsed);
    const depth = floorNode(state, floorId).depth;
    if (clock.elapsed < clock.limit) {
      if (visit.warned !== true) {
        visit.warned = true;
        emit({ type: 'floorTimeLow', floor: floorId, depth, left: clock.limit - clock.elapsed });
      }
      continue;
    }
    if (clock.elapsed < clock.limit + (visit.packs - (visit.early ?? 0)) * clock.every) continue;
    visit.packs++;
    if (sendPack(state, floorId, visit) > 0) emit({ type: 'huntersArrived', floor: floorId, depth });
  }
}

/** Living hunters on `floorId`. */
export function huntersOn(state: RunState, floorId: FloorId): number {
  return (state.floors[floorId]?.entities ?? []).filter((id) => {
    const e = state.entities[id];
    return e?.monster?.hunter === true && (e.actor?.hp ?? 0) > 0;
  }).length;
}

/**
 * Places one hunting pack on `floorId` and says how many arrived: none when the floor holds `MAX_FLOOR_HUNTERS`
 * already, has no tile to arrive on, no monster to send, or the run has none (`RunConfig.monsters: false`). It draws
 * only from a stream of this floor, visit and pack.
 */
function sendPack(state: RunState, floorId: FloorId, visit: FloorLeash): number {
  if (state.config.monsters === false) return 0;
  const room = MAX_FLOOR_HUNTERS - huntersOn(state, floorId);
  if (room <= 0) return 0;
  const depth = floorNode(state, floorId).depth;
  const danger = floorDanger(state, depth);
  const ecology = floorEcology(state, floorId);
  const pool = monstersForDanger(danger, ecology).filter((def) => def.unique !== true);
  if (pool.length === 0) return 0;

  const party = state.party.flatMap((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && e.floor === floorId ? [e as ActorEntity] : [];
  });
  const { terrain, occ, tiles } = arrivalTiles(state, floorId, party);
  if (tiles.length === 0) return 0;

  const rng = new Rng(seedState(state.seed, `leash/${floorId}/${visit.visit}/${visit.packs}`));
  const size = Math.min(room, danger < 5 ? 1 : rng.int(2, 3));
  const roles: readonly MonsterRole[] = danger < 5 ? ['skirmisher', 'brute'] : ['skirmisher'];
  const chance = templateChanceFor(floorDungeon(state, floorId), danger, 0, floorRisk(state));
  const groupId = nextGroupId(state, floorId);
  let anchor: Pos | undefined;
  let placed = 0;
  for (let i = 0; i < size; i++) {
    const def = pickMonsterForSlot(roles, pool, danger, rng, ecology);
    if (def === undefined) break;
    const pos = pickClusteredTile(terrain, occ, def, tiles, anchor, rng);
    if (pos === undefined) continue;
    anchor ??= pos;
    const templates = rollTemplates(def, rng, chance);
    // It sets off toward the nearest of them at once; `updateMonsterTurnState` keeps it on the party after that.
    const target = [...party].sort((a, b) => chebyshev(a.pos, pos) - chebyshev(b.pos, pos) || a.id - b.id)[0] as ActorEntity;
    spawnMonster(state, def.id, floorId, pos, templates.length === 0 ? undefined : { templates }, {
      groupId,
      hunter: true,
      alert: { pos: { x: target.pos.x, y: target.pos.y }, untilTurn: state.turn + 1 },
    });
    recordPlacement(occ, def, pos);
    placed++;
  }
  return placed;
}

/**
 * Where a pack may arrive: open floor out of the party's sight, clear of the stairs and of the party, that can walk to
 * it, the nearer half by walking distance so the hunt reaches the party. The walk is a monster's, so a clearing's own
 * tiles can't be entered on it (`floorPathGrid`), but it does reach a curtain's tile: `takenFeatures` is what keeps a
 * pack off that one, the curtain being a feature. Don't drop that check.
 */
function arrivalTiles(state: RunState, floorId: FloorId, party: readonly ActorEntity[]): { terrain: Grid; occ: OccupancyTracker; tiles: Pos[] } {
  const floor = state.floors[floorId] as NonNullable<RunState['floors'][FloorId]>;
  const terrain = Grid.wrap(floor.terrain);
  const width = terrain.width;
  const takenFeatures = new Set<number>();
  const avoid: Pos[] = party.map((m) => m.pos);
  const tiles = new Map<number, { count: number; allShare: boolean }>();
  for (const id of floor.entities) {
    const e = state.entities[id];
    if (e === undefined) continue;
    if (e.feature !== undefined) {
      takenFeatures.add(tileKey(e.pos, width));
      if (e.feature.kind === 'stairs') avoid.push(e.pos);
    }
    if (!isStanding(e)) continue;
    const k = tileKey(e.pos, width);
    const existing = tiles.get(k);
    if (existing === undefined) tiles.set(k, { count: 1, allShare: sharesTile(e) });
    else tiles.set(k, { count: existing.count + 1, allShare: existing.allShare && sharesTile(e) });
  }
  const occ: OccupancyTracker = { width, takenFeatures, stairs: [], avoid, stairsDistance: DEFAULT_RESPAWN_STAIRS_DISTANCE, tiles };
  const seen = partyVisible(state, floorId);
  const walk = buildGoalMap(floorOpenPathGrid(state, floorId), party.map((m) => m.pos));
  const open: Pos[] = [];
  // Any pool monster stands on plain floor, so one probe answers for the tile's features, distance and occupancy.
  const probe = MONSTERS.all()[0];
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < width; x++) {
      const p = { x, y };
      if (terrain.get(x, y) !== Terrain.Floor || seen.cells[y * width + x] === 1 || walk.get(x, y) === UNREACHABLE) continue;
      if (probe !== undefined && !canPlaceOnTile(terrain, occ, probe, p)) continue;
      open.push(p);
    }
  }
  open.sort((a, b) => walk.get(a.x, a.y) - walk.get(b.x, b.y) || a.y - b.y || a.x - b.x);
  return { terrain, occ, tiles: open.slice(0, Math.ceil(open.length / 2)) };
}

/** Leash records belong to built, reached floors and hold turns and counts that can have happened. */
registerInvariant('floors.short_leash', (state) => {
  const problems: string[] = [];
  for (const [id, leash] of Object.entries(state.domains.floors.leash ?? {})) {
    if (state.floors[id] === undefined || state.domains.floors.arrived[id] === undefined) problems.push(`floor "${id}" has a leash clock but was never reached`);
    if (!Number.isSafeInteger(leash.visit) || leash.visit < 1) problems.push(`floor "${id}" is on visit ${leash.visit}`);
    if (!Number.isSafeInteger(leash.since) || leash.since < 0 || leash.since > state.turn) problems.push(`floor "${id}" has a visit starting on turn ${leash.since}`);
    if (!Number.isSafeInteger(leash.packs) || leash.packs < 0) problems.push(`floor "${id}" counts ${leash.packs} packs`);
    if (leash.limit !== undefined && (!Number.isSafeInteger(leash.limit) || leash.limit < 1)) problems.push(`floor "${id}" is timed by a limit of ${leash.limit}`);
    if (leash.early !== undefined && (!Number.isSafeInteger(leash.early) || leash.early < 1 || leash.early > leash.packs)) problems.push(`floor "${id}" sets aside ${leash.early} packs of ${leash.packs}`);
    if (leash.warned !== undefined && leash.warned !== true) problems.push(`floor "${id}" has warned ${String(leash.warned)}`);
  }
  return problems;
});
