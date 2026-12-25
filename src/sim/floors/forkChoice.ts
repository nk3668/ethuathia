/**
 * Choosing at a route fork (ETH-297): the first member to go down settles the route, and the other
 * staircase collapses, so nobody can take it after that. A player's order there is spent (ETH-418).
 */
import type { Pos } from '../../core';
import { FEATURE_COLLAPSED_STAIRS } from '../../content';
import { getEntity, getFloor } from '../entities';
import { getMemory } from '../perception';
import type { FloorId, RememberedFeature, RunState } from '../state';
import { isForkFloor, tileIndex } from './route';

/** Forgets the player's order at the fork on `forkFloor`, if there is one. */
export function clearRouteOrder(state: RunState, forkFloor: FloorId): void {
  const orders = state.dungeon.routeOrders;
  if (orders === undefined) return;
  const rest = Object.entries(orders).filter(([id]) => id !== forkFloor);
  if (rest.length === 0) delete state.dungeon.routeOrders;
  else state.dungeon.routeOrders = Object.fromEntries(rest);
}

/** Turns the remembered or surveyed staircase at tile `i` into the rubble it now is. */
function collapseRemembered(features: Record<number, RememberedFeature> | undefined, i: number): void {
  if (features?.[i]?.feature.kind === 'stairs') features[i] = { def: FEATURE_COLLAPSED_STAIRS.id, feature: { kind: 'scenery' } };
}

/**
 * Settles the route when someone takes the stairs down on `floorId` that lead to `to`: records the
 * branch, brings down the other staircase (and what the party remembers or has mapped of it) and
 * drops any map still waiting for the branch not taken. Returns where the rubble now lies, or
 * `null` when there was nothing to settle: no fork here, or it was settled before.
 */
export function settleRoute(state: RunState, floorId: FloorId, to: FloorId): Pos | null {
  if (!isForkFloor(state, floorId) || state.dungeon.routes?.[floorId] !== undefined) return null;
  const branches = state.dungeon.nodes[floorId]?.down ?? [];
  (state.dungeon.routes ??= {})[floorId] = to === branches[1] ? 'alternate' : 'usual';
  clearRouteOrder(state, floorId);

  let rubble: Pos | null = null;
  const memory = getMemory(state, floorId);
  for (const id of getFloor(state, floorId).entities) {
    const entity = getEntity(state, id);
    if (entity.feature?.kind !== 'stairs' || entity.feature.dir !== 'down' || entity.feature.to === to) continue;
    entity.def = FEATURE_COLLAPSED_STAIRS.id;
    entity.feature = { kind: 'scenery' };
    const i = tileIndex(entity.pos, memory.terrain.width);
    collapseRemembered(memory.features, i);
    collapseRemembered(memory.mapped?.features, i);
    rubble = { x: entity.pos.x, y: entity.pos.y };
  }

  const slice = state.domains.floors;
  if (slice.mapPending !== undefined) {
    slice.mapPending = slice.mapPending.filter((id) => id === to || !branches.includes(id));
    if (slice.mapPending.length === 0) delete slice.mapPending;
  }
  return rubble;
}
