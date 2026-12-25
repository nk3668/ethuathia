/**
 * The signs at a fork's staircases (ETH-413): each names its stratum and route type, and the other's.
 * The party has read them once it has seen either staircase, which its memory of the fork floor already
 * says, so nothing more is stored. A staircase on a map alone has not been seen.
 */
import type { Pos } from '../../core';
import type { Emit } from '../events';
import { getMemory } from '../perception';
import type { EntityId, FeaturePart, FloorId, RememberedFeature, RunState } from '../state';
import { isForkFloor } from './route';
import { forkRouteTypes } from './routeTypes';
import { stratumAt } from './stratum';

/** One branch of a fork as its sign names it: never its length, depth or floors. */
export interface BranchSign {
  /** Content id of the stratum. */
  stratum: string;
  /** Content id of the route type. */
  routeType: string;
}

/** What one staircase's sign says. `other` is the branch going down here collapses, until it has. */
export interface StairsSign extends BranchSign {
  other?: BranchSign;
}

/** The usual and the alternate branch below the fork on `forkFloor`. */
function branchSigns(state: RunState, forkFloor: FloorId): [BranchSign, BranchSign] | undefined {
  const span = stratumAt(state, (state.dungeon.nodes[forkFloor]?.depth ?? 0) + 1);
  if (span?.alternate === undefined) return undefined;
  const [usual, alternate] = forkRouteTypes(state, forkFloor);
  return [
    { stratum: span.stratum, routeType: usual },
    { stratum: span.alternate, routeType: alternate },
  ];
}

/** Where `features` holds a fork staircase the party has seen (only those keep a target), as a tile index. */
function seenForkStairs(features: Record<number, RememberedFeature>): number | undefined {
  const found = Object.entries(features).find(([, f]) => f.feature.kind === 'stairs' && f.feature.to !== undefined);
  return found === undefined ? undefined : Number(found[0]);
}

/** True if `floorId` has a fork whose signs nobody has read yet. */
export function signsUnread(state: RunState, floorId: FloorId): boolean {
  return isForkFloor(state, floorId) && seenForkStairs(getMemory(state, floorId).features) === undefined;
}

/** Announces the signs of `floorId`'s fork, if the party's memory holds one of its staircases. */
export function announceSigns(state: RunState, floorId: FloorId, actor: EntityId, emit: Emit): void {
  if (!isForkFloor(state, floorId)) return;
  const memory = getMemory(state, floorId);
  const i = seenForkStairs(memory.features);
  const signs = branchSigns(state, floorId);
  if (i === undefined || signs === undefined) return;
  const pos: Pos = { x: i % memory.terrain.width, y: Math.floor(i / memory.terrain.width) };
  emit({ type: 'forkSignsRead', actor, floor: floorId, pos, usual: signs[0], alternate: signs[1] });
}

/**
 * The sign of the staircase `part` on `floorId`: `null` while unread, `undefined` for anything but a
 * staircase down at a fork.
 */
export function stairsSign(state: RunState, floorId: FloorId, part: FeaturePart): StairsSign | null | undefined {
  if (part.kind !== 'stairs' || part.to === undefined || !isForkFloor(state, floorId)) return undefined;
  if (signsUnread(state, floorId)) return null;
  const signs = branchSigns(state, floorId);
  if (signs === undefined) return undefined;
  const mine = state.dungeon.nodes[part.to]?.alternate === true ? 1 : 0;
  // Once the route is settled the other staircase is rubble, so there is nothing left to collapse.
  const [own, other] = mine === 0 ? signs : [signs[1], signs[0]];
  return state.dungeon.routes?.[floorId] === undefined ? { ...own, other } : own;
}
