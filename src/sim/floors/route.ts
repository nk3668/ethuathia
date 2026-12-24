/**
 * The party's route through the dungeon (ETH-297): which floor stands at a depth. Anything that
 * turns a depth into a floor asks here, so it never assumes the dungeon is a straight line.
 *
 * A **fork floor** has two staircases down, into two strata that rejoin on one floor below. The
 * first member to take one settles the route (`forkChoice.ts`); until then the fixed choice
 * (`RunConfig.forkRoute`) is what the party plans on.
 */
import type { Pos } from '../../core';
import type { FeaturePart, FloorId, RunState } from '../state';
import { altFloorIdAt, floorIdAt } from './floorIds';

/** One of a fork's two branches. */
export type ForkRoute = 'usual' | 'alternate';

/** True if `floorId` has two staircases down. */
export function isForkFloor(state: RunState, floorId: FloorId): boolean {
  return (state.dungeon.nodes[floorId]?.down.length ?? 0) > 1;
}

/** The branch the party has taken at the fork on `forkFloor`, or the one it plans to take. */
export function routeAt(state: RunState, forkFloor: FloorId): ForkRoute {
  return state.dungeon.routes?.[forkFloor] ?? state.config.forkRoute ?? 'usual';
}

/** The floor at `depth` on the party's route. */
export function routeFloorId(state: RunState, depth: number): FloorId {
  const forked = state.dungeon.strata.find((s) => s.alternate !== undefined && depth >= s.from && depth <= s.to);
  return forked !== undefined && routeAt(state, floorIdAt(forked.from - 1)) === 'alternate' ? altFloorIdAt(depth) : floorIdAt(depth);
}

/** False only for the staircase down on a fork floor that the party's route doesn't take. */
export function isRouteStairs(state: RunState, floorId: FloorId, feature: FeaturePart): boolean {
  if (feature.kind !== 'stairs' || feature.to === undefined) return true;
  const node = state.dungeon.nodes[floorId];
  return node === undefined || feature.to === routeFloorId(state, node.depth + 1);
}

/** The tile index of `pos` on a grid `width` wide. */
export function tileIndex(pos: Pos, width: number): number {
  return pos.y * width + pos.x;
}
