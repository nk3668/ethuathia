/**
 * Which floors fork, and whether the party has read a fork's signs: by seeing one of its staircases, or from the
 * stratum above with the Cartographer's scouting (ETH-417). It reads the party's memory, the run config and how
 * deep the party has been, so both the signs (`forkSigns.ts`) and the choice (`routeChoice.ts`) can ask.
 */
import type { FloorId, RememberedFeature, RunState } from '../state';
import { stratumAt } from './stratum';

/** True if `floorId` has two staircases down. */
export function isForkFloor(state: RunState, floorId: FloorId): boolean {
  return (state.dungeon.nodes[floorId]?.down.length ?? 0) > 1;
}

/** Where `features` holds a fork staircase the party has seen (only those keep a target), as a tile index. */
export function seenForkStairs(features: Record<number, RememberedFeature>): number | undefined {
  const found = Object.entries(features).find(([, f]) => f.feature.kind === 'stairs' && f.feature.to !== undefined);
  return found === undefined ? undefined : Number(found[0]);
}

/**
 * True once scouting has read the signs of `floorId`'s fork (ETH-417): the party has entered the stratum that ends
 * on that floor. It asks how deep the party has been, so it stays true on the climb back.
 */
export function scoutedFork(state: RunState, floorId: FloorId): boolean {
  if (state.config.forkScouting === undefined || !isForkFloor(state, floorId)) return false;
  const above = stratumAt(state, state.dungeon.nodes[floorId]?.depth ?? 0);
  return above !== undefined && state.domains.floors.deepest >= above.from;
}

/**
 * True if `floorId` has a fork whose signs nobody has read yet. Seeing either staircase reads both
 * signs (ETH-413); a staircase on a map alone has not been seen. Scouting reads them without either.
 */
export function signsUnread(state: RunState, floorId: FloorId): boolean {
  return isForkFloor(state, floorId) && !scoutedFork(state, floorId) && seenForkStairs(state.memory[floorId]?.features ?? {}) === undefined;
}
