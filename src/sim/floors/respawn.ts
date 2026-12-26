/**
 * Return-trip floor repopulation (ETH-025) & deep surge (ETH-136):
 * - When the party ascends onto an already-visited floor after completing its contracts (and not
 *   under `respawn.continuous`), `surgeFloor` repopulates the floor with an escalated surge wave
 *   anchored near `bottomDanger` (unless `respawn.depthShift` is explicitly overridden), elevated
 *   template rates, route-biased cohesive squads, and hunter patrols while strictly honoring
 *   `stairsDistance` and stairs safety. Each floor surges once.
 * - Voluntary Retreat before contract completion remains un-surged.
 * - Unquiet Halls (ETH-129) or `RespawnConfig.continuous` repopulates on any other revisit after a
 *   cooldown using local `floorDanger + depthShift` via `respawnFloor`. With the Omen, the first
 *   climb onto each floor with the contracts done still surges, however recently it was left or
 *   whatever was refilled before. A refill under the Omen is open to the other monster Omens.
 * - `"The dungeon stirs."` (`dungeonStirred`) is announced once per run on the first repopulated
 *   floor, while every repopulated floor emits quiet `floorRespawned` (`surged: true` on surges).
 */
import type { Pos } from '../../core';
import { surgeFloor } from '../combat/encounterSurge';
import { respawnFloor } from '../combat/monsters';
import type { RespawnOptions } from '../combat/monsters';
import type { Emit } from '../events';
import { contractsComplete } from '../quests/contracts';
import type { FloorId, RunState } from '../state';
import { unquietEffect } from '../stats/omenEffects';
import { floorNode } from './dungeon';
import type { StairsDir } from './dungeon';

/** Default game turns a floor must stay vacated before it is refilled (Unquiet Halls, `continuous`). */
export const CONSTANT_RESPAWN_COOLDOWN = 50;

/** Tunable floor-repopulation settings (`RunConfig.respawn`, ETH-025). */
export interface RespawnConfig extends RespawnOptions {
  /** `false` disables return-trip repopulation (e.g. for focused tests). Default true. */
  enabled?: boolean;
  /** `true` enables constant repopulation on revisit, with no surge (for tests). */
  continuous?: boolean;
  /** Turns a floor must remain vacated before it is refilled. Default `CONSTANT_RESPAWN_COOLDOWN`. */
  cooldown?: number;
}

/** Whether `floorId` has stood empty long enough to be refilled; true when it was never recorded as left. */
export function longAbsence(state: RunState, floorId: FloorId): boolean {
  const vacated = state.domains.floors.lastVacated[floorId];
  const cooldown = state.config.respawn?.cooldown ?? CONSTANT_RESPAWN_COOLDOWN;
  return vacated === undefined || state.turn - vacated >= cooldown;
}

/**
 * Checks whether re-entering `floorId` at `arrivalPos` should repopulate it, and if so spawns
 * the wave (deep surge on post-contract ascent, or local respawn under Unquiet Halls or `continuous`)
 * and emits `dungeonStirred` (once per run) and `floorRespawned`.
 */
export function maybeRespawnFloor(
  state: RunState,
  floorId: FloorId,
  arrivalPos: Pos,
  wasEmpty: boolean,
  firstVisit: boolean,
  emit: Emit,
  dir: StairsDir = 'up',
): number {
  if (firstVisit || !wasEmpty || state.config.monsters === false) return 0;
  const cfg = state.config.respawn;
  if (cfg?.enabled === false) return 0;

  const slice = state.domains.floors;
  const continuous = cfg?.continuous === true;
  const unquiet = unquietEffect(state) !== undefined;
  const prior = slice.respawns[floorId] ?? 0;
  // Under Unquiet Halls a floor may have been refilled already, so the surge keeps a record of its own.
  const unsurged = unquiet ? slice.surged?.[floorId] !== true : prior === 0;
  const surged = !continuous && dir === 'up' && unsurged && contractsComplete(state);
  if (!surged && !((continuous || unquiet) && longAbsence(state, floorId))) return 0;

  const wave = prior + 1;
  const count = surged
    ? surgeFloor(state, floorId, arrivalPos, wave, cfg)
    : respawnFloor(state, floorId, arrivalPos, wave, cfg, unquiet);
  if (count <= 0) return 0;

  slice.respawns[floorId] = wave;
  if (surged && unquiet) (slice.surged ??= {})[floorId] = true;
  const depth = floorNode(state, floorId).depth;
  const surgeTag = surged ? { surged: true as const } : {};
  if (!slice.stirAnnounced) {
    slice.stirAnnounced = true;
    emit({ type: 'dungeonStirred', floor: floorId, depth, ...surgeTag });
  }
  emit({ type: 'floorRespawned', floor: floorId, depth, count, wave, ...surgeTag });
  return count;
}
