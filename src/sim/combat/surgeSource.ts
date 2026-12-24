/**
 * Where a mid-depth return surge's pursuers come from (ETH-358, "Pursuers from below"): a party that
 * turns back above the bottom is chased up by monsters from the last floors it reached.
 */
import type { Rng } from '../../core';
import type { DungeonEcology } from '../../content';
import { floorDanger, floorEcology } from '../floors/dungeon';
import { routeFloorId } from '../floors/route';
import type { RunState } from '../state';
import { monstersForDanger } from './monsters';

/** One reached floor to draw pursuers from: its ecology at its own Danger. */
export interface SurgeSource {
  readonly ecology: DungeonEcology | undefined;
  readonly danger: number;
}

/**
 * The reached floors a mid-depth surge on floor `depth` may draw from, shallowest first: those from
 * `depth` to `reachedBottom` whose Danger is within `dangerWindow` of the deepest reached floor's.
 * Never empty: `reachedBottom` is always one of them.
 */
export function surgeSourceFloors(state: RunState, depth: number, reachedBottom: number, dangerWindow: number): number[] {
  const lowest = floorDanger(state, reachedBottom) - dangerWindow;
  const floors = [reachedBottom];
  for (let from = reachedBottom - 1; from >= depth && floorDanger(state, from) >= lowest; from--) floors.unshift(from);
  return floors;
}

/**
 * Picks one of `floors` (one `rng` draw) and returns its ecology and Danger. A floor whose ecology has
 * nobody at its own Danger passes to the nearest other floor in the list that does (the deeper one on a
 * tie, with no further draws). `undefined` when none of them does: the caller sends Roused locals.
 */
export function pickSurgeSource(state: RunState, floors: readonly number[], rng: Rng): SurgeSource | undefined {
  const chosen = floors[rng.int(0, floors.length - 1)] as number;
  const byCloseness = [...floors].sort((a, b) => Math.abs(a - chosen) - Math.abs(b - chosen) || b - a);
  for (const from of byCloseness) {
    const ecology = floorEcology(state, routeFloorId(state, from));
    const danger = floorDanger(state, from);
    if (monstersForDanger(danger, ecology).length > 0) return { ecology, danger };
  }
  return undefined;
}
