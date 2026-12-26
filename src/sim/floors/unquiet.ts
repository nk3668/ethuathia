/**
 * The Unquiet Halls Omen (ETH-129): while a living party member is on a floor, new groups arrive out of the party's
 * sight on the rank's schedule, up to its cap for the visit. They are ordinary monsters: they pay XP and Trophies, don't
 * know where the party is, and the other monster Omens reach them as they do a floor's own. A floor left empty for the cooldown begins a new visit, and is refilled on arrival
 * (`maybeRespawnFloor`).
 *
 * The schedule is checked at the end of every actor's turn, for each floor a living party member stands on. It counts
 * from the turn the visit began, a short absence included. With the Omen off nothing here reads an RNG or writes state.
 * The cap is what lets the party finish a floor: these kills count as progress there (`floorNet.ts`).
 */
import { Rng, seedState } from '../../core';
import { MONSTERS } from '../../content';
import { eliteLootStream, withEliteLoot } from '../combat/eliteLoot';
import { spawnMonster } from '../combat/monsters';
import { monsterRiskOverlay } from '../combat/risk';
import type { Emit } from '../events';
import { registerInvariant } from '../invariants';
import type { FloorId, RunState } from '../state';
import { unquietEffect } from '../stats/omenEffects';
import { partyFloors, sendGroup } from './arrivals';
import { floorNode } from './dungeon';
import { longAbsence } from './respawn';

/** One floor's Unquiet Halls record, at `state.domains.floors.unquiet[floorId]`. */
export interface FloorUnquiet {
  /** Which visit to the floor this is, from 1. */
  visit: number;
  /** The turn this visit began. */
  since: number;
  /** Groups that have come due this visit, whether or not one could be placed. */
  groups: number;
}

/**
 * A living party member is arriving on `floorId`, reached before, with no other there: after an absence of the
 * cooldown or more this is a new visit, else the last one goes on.
 */
export function restartUnquiet(state: RunState, floorId: FloorId): void {
  if (unquietEffect(state) === undefined || !longAbsence(state, floorId)) return;
  const slice = state.domains.floors;
  const visit = (slice.unquiet?.[floorId]?.visit ?? 1) + 1;
  (slice.unquiet ??= {})[floorId] = { visit, since: state.turn, groups: 0 };
}

/** Sends a group on each party floor where one has come due. */
export function tickUnquiet(state: RunState, emit: Emit): void {
  const effect = unquietEffect(state);
  if (effect === undefined) return;
  for (const floorId of partyFloors(state)) {
    // Kept up while the party stands here: a floor whose last member died was never left by the stairs.
    state.domains.floors.lastVacated[floorId] = state.turn;
    const all = (state.domains.floors.unquiet ??= {});
    const visit = (all[floorId] ??= { visit: 1, since: state.domains.floors.arrived[floorId] ?? state.turn, groups: 0 });
    if (visit.groups >= effect.groups || state.turn - visit.since < (visit.groups + 1) * effect.every) continue;
    visit.groups++;
    if (sendNewcomers(state, floorId, visit) > 0) emit({ type: 'unquietArrived', floor: floorId, depth: floorNode(state, floorId).depth });
  }
}

/** Places one group on `floorId` and says how many arrived. It draws only from streams of this floor, visit and group. */
function sendNewcomers(state: RunState, floorId: FloorId, visit: FloorUnquiet): number {
  const depth = floorNode(state, floorId).depth;
  const stream = `unquiet/${floorId}/${visit.visit}/${visit.groups}`;
  return sendGroup(state, floorId, stream, Number.MAX_SAFE_INTEGER, ({ def, pos, templates, groupId, index }) => {
    // An elite carries its gear, as one of a refill does (ETH-052), and never an artifact.
    const risk = new Rng(seedState(state.seed, `risk/${stream}/${index}`));
    const armed = monsterRiskOverlay(state, MONSTERS.get(def.id), templates.length === 0 ? undefined : { templates }, risk, depth, 'floor');
    const loot = eliteLootStream(state.seed, `${stream}/${index}`);
    const overlay = withEliteLoot(armed, loot, { seed: state.seed, depth, artifacts: false });
    // A group of its own, so it wanders together and answers an attack on any of them.
    spawnMonster(state, def.id, floorId, pos, overlay, { groupId });
  });
}

/** Unquiet Halls records belong to built, reached floors and hold turns and counts that can have happened. */
registerInvariant('floors.unquiet', (state) => {
  const problems: string[] = [];
  for (const [id, visit] of Object.entries(state.domains.floors.unquiet ?? {})) {
    if (state.floors[id] === undefined || state.domains.floors.arrived[id] === undefined) problems.push(`floor "${id}" has an unquiet visit but was never reached`);
    if (!Number.isSafeInteger(visit.visit) || visit.visit < 1) problems.push(`floor "${id}" is on unquiet visit ${visit.visit}`);
    if (!Number.isSafeInteger(visit.since) || visit.since < 0 || visit.since > state.turn) problems.push(`floor "${id}" has an unquiet visit starting on turn ${visit.since}`);
    if (!Number.isSafeInteger(visit.groups) || visit.groups < 0) problems.push(`floor "${id}" counts ${visit.groups} unquiet groups`);
  }
  return problems;
});
