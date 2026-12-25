/**
 * Which floors fork, and whether the party has seen a fork's staircases. It reads the party's memory
 * and nothing else, so both the signs (`forkSigns.ts`) and the choice (`routeChoice.ts`) can ask.
 */
import type { FloorId, RememberedFeature, RunState } from '../state';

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
 * True if `floorId` has a fork whose signs nobody has read yet. Seeing either staircase reads both
 * signs (ETH-413); a staircase on a map alone has not been seen.
 */
export function signsUnread(state: RunState, floorId: FloorId): boolean {
  return isForkFloor(state, floorId) && seenForkStairs(state.memory[floorId]?.features ?? {}) === undefined;
}
