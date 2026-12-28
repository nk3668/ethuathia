/**
 * The Short Leash Omen (ETH-067): each visit to a floor has a time limit (`leashClock`). The log warns 50 turns ahead;
 * once the time is up, hunting packs arrive out of the party's sight and track it until it moves on. Hunters fit the
 * floor's monsters and Danger, carry nothing and pay nothing when they die (`MonsterPart.hunter`).
 *
 * The clock is checked at the end of every actor's turn, for each floor a living party member stands on, so a split
 * party has a clock on each. With the Omen off nothing here reads an RNG or writes state. It never retreats the run:
 * the baseline only treats the limit as its floor cap (`cond.floor_overstayed`).
 */
import { chebyshev } from '../combat/encounterShared';
import { spawnMonster } from '../combat/monsters';
import type { Emit } from '../events';
import { registerInvariant } from '../invariants';
import type { ActorEntity, FloorId, RunState } from '../state';
import { leashEffect } from '../stats/omenEffects';
import { partyFloors, sendGroup } from './arrivals';
import { floorNode } from './dungeon';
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
 * already, or `sendGroup` can place nothing. It draws only from a stream of this floor, visit and pack.
 */
function sendPack(state: RunState, floorId: FloorId, visit: FloorLeash): number {
  const room = MAX_FLOOR_HUNTERS - huntersOn(state, floorId);
  if (room <= 0) return 0;
  return sendGroup(state, floorId, `leash/${floorId}/${visit.visit}/${visit.packs}`, room, ({ def, pos, templates, groupId }, party) => {
    // It sets off toward the nearest of them at once; `updateMonsterTurnState` keeps it on the party after that.
    const target = [...party].sort((a, b) => chebyshev(a.pos, pos) - chebyshev(b.pos, pos) || a.id - b.id)[0] as ActorEntity;
    spawnMonster(state, def.id, floorId, pos, templates.length === 0 ? undefined : { templates }, {
      groupId,
      hunter: true,
      alert: { pos: { x: target.pos.x, y: target.pos.y }, untilTurn: state.turn + 1 },
    });
  });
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
