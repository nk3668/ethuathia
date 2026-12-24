/**
 * The party's route through the dungeon (ETH-297): which floor stands at a depth. Anything that
 * turns a depth into a floor asks here, so it never assumes the dungeon is a straight line.
 */
import type { FloorId, RunState } from '../state';
import { floorIdAt } from './floorIds';

/** The floor at `depth` on the party's route. */
export function routeFloorId(_state: RunState, depth: number): FloorId {
  return floorIdAt(depth);
}
