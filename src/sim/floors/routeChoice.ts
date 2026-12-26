/**
 * Which branch the party plans on at a fork nobody has gone down yet (ETH-298): the player's order
 * (ETH-418, `routeOrder.ts`), else the branch a slay contract's foe is down (ETH-026), else the route
 * preference, else, when that is by stance, the branch a route bounty asks for (ETH-031), else the lead's stance
 * (`content/routeRules.ts`).
 * Changes nothing, and reads only what the signs say.
 */
import { BOUNTIES, DEFAULT_ROUTE_PREFERENCE, ROUTE_TYPES, routeTypesWanted, TACTICS } from '../../content';
import { stanceOf } from '../ai/stanceParams';
import type { AiActor } from '../ai/types';
import { bountyBranch } from '../quests/bounties';
import { contractDef } from '../quests/contracts';
import { contractBranch } from '../quests/foe';
import type { Entity, FloorId, RunState } from '../state';
import { signsUnread } from './forkStairs';
import { forkRouteTypes } from './routeTypes';
import { floorStratumDef } from './stratum';

/** One of a fork's two branches. */
export type ForkRoute = 'usual' | 'alternate';

/** The branch planned on, and why: for the trace and the log. No reason when nothing chose it. */
export interface RoutePlan {
  route: ForkRoute;
  reason?: string;
  /** True when the player's order chose it. */
  ordered?: true;
}

/** The name of the stratum down the `route` staircase of the fork on `forkFloor`. */
export function branchName(state: RunState, forkFloor: FloorId, route: ForkRoute): string {
  const to = state.dungeon.nodes[forkFloor]?.down[route === 'alternate' ? 1 : 0];
  return (to === undefined ? undefined : floorStratumDef(state, to)?.name) ?? 'the other stratum';
}

/** The first living party member on `floorId`, else the first living one anywhere. */
function lead(state: RunState, floorId: FloorId): Entity | undefined {
  const living = state.party.map((id) => state.entities[id]).filter((e): e is Entity => (e?.actor?.hp ?? 0) > 0);
  return living.find((e) => e.floor === floorId) ?? living[0];
}

const stanceName = (stance: string): string => (TACTICS.has(stance) ? TACTICS.get(stance).name : 'Steady');

/** What the party would take with the signs read. */
function wantedRoute(state: RunState, forkFloor: FloorId): RoutePlan {
  const order = state.dungeon.routeOrders?.[forkFloor];
  if (order !== undefined) return { route: order, reason: 'Your order', ordered: true };
  const forContract = contractBranch(state, forkFloor);
  if (forContract !== undefined) return { route: forContract.route, reason: `Contract: ${contractDef(forContract.contract).name}` };
  const preference = state.config.routePreference ?? DEFAULT_ROUTE_PREFERENCE;
  if (preference === 'usual') return { route: 'usual', reason: 'Route preference: always the usual stratum' };
  if (preference === 'alternate') return { route: 'alternate', reason: 'Route preference: always the other stratum' };

  const forBounty = preference === 'stance' ? bountyBranch(state, forkFloor) : undefined;
  if (forBounty !== undefined) return { route: forBounty.route, reason: `Bounty: ${BOUNTIES.get(forBounty.bounty).name}` };

  const member = lead(state, forkFloor);
  const stance = member?.ai === undefined ? '' : stanceOf(member as AiActor);
  const wanted = routeTypesWanted(stance);
  if (preference === 'stance' && (wanted === null || wanted.length === 0)) {
    return wanted === null ? { route: 'usual' } : { route: 'usual', reason: `${stanceName(stance)} takes the usual stratum` };
  }

  const types = forkRouteTypes(state, forkFloor);
  const branchOf = (type: string): ForkRoute => (types.indexOf(type) === 1 ? 'alternate' : 'usual');
  const typeName = (type: string) => `the ${ROUTE_TYPES.get(type).name}`;
  let missing = '';
  if (preference !== 'stance') {
    if (types.includes(preference)) return { route: branchOf(preference), reason: `Route preference: ${typeName(preference)}` };
    missing = `Route preference: ${typeName(preference)} isn’t offered, so `;
  }
  if (wanted === null) return { route: 'usual' };
  const type = wanted.find((t) => types.includes(t));
  if (type === undefined) return { route: 'usual', reason: `${missing}${stanceName(stance)} takes the usual stratum` };
  return { route: branchOf(type), reason: `${missing}${stanceName(stance)} prefers ${typeName(type)}` };
}

/**
 * The branch the party plans on at the unsettled fork on `forkFloor`. While the signs are unread it
 * is the usual one, whatever anyone would rather.
 */
export function plannedRoute(state: RunState, forkFloor: FloorId): RoutePlan {
  return signsUnread(state, forkFloor) ? { route: 'usual' } : wantedRoute(state, forkFloor);
}

/** `plannedRoute`'s branch alone. Asked often, so the memory is only searched when it could change the answer. */
export function plannedBranch(state: RunState, forkFloor: FloorId): ForkRoute {
  const { route } = wantedRoute(state, forkFloor);
  return route === 'alternate' && signsUnread(state, forkFloor) ? 'usual' : route;
}
