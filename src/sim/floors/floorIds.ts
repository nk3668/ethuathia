/**
 * The two forms of a floor id, and the one parser of them (ETH-297). The main line is `d<depth>`;
 * a floor of a route fork's alternate stratum is `d<depth>b`, at the same depth as `d<depth>`.
 */
import type { FloorId } from '../state';

/** The id of the floor at `depth` on the main line: `d1`, `d2`, … */
export function floorIdAt(depth: number): FloorId {
  return `d${depth}`;
}

/** The id of the alternate stratum's floor at `depth`: `d5b`. Only a route fork has one. */
export function altFloorIdAt(depth: number): FloorId {
  return `d${depth}b`;
}

/** The depth a floor id names (`d4` and `d4b` → 4), or 0 for any other id. */
export function depthOfFloorId(floor: FloorId): number {
  const match = /^d(\d+)b?$/.exec(floor);
  return match === null ? 0 : Number(match[1]);
}
