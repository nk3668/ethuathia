/**
 * The player's order at a route fork (ETH-418): which of its two staircases the party takes. It outranks the
 * route preference and the lead's stance (`routeChoice.ts`), only picks the route, and is spent when anyone
 * goes down (`forkChoice.ts`). Kept beside the routes, at `dungeon.routeOrders`.
 */
import type { CommandRecord } from '../commands';
import { knownFeatures } from '../perception';
import { contractsFailedBy } from '../quests/foe';
import type { FloorId, RunState } from '../state';
import { clearRouteOrder } from './forkChoice';
import { branchSigns, shownSigns } from './forkSigns';
import type { BranchSign } from './forkSigns';
import { isForkFloor, signsUnread } from './forkStairs';
import { branchName } from './routeChoice';
import type { ForkRoute } from './routeChoice';

export interface OrderRouteCommand {
  type: 'orderRoute';
  /** The fork floor the order is for. */
  floor: FloorId;
  /** The staircase to take, or `null` to take the order back. */
  route: ForkRoute | null;
}

export type RouteOrderEvent =
  /**
   * The player ordered the party down the stairs to stratum `stratum` (named `name`) at the fork on `floor`.
   * `fails`: the slay contracts that way would leave impossible (ETH-026).
   */
  | { type: 'routeOrdered'; floor: FloorId; stratum: string; name: string; fails?: string[] }
  /** The player took the order at `floor`'s fork back. */
  | { type: 'routeOrderCancelled'; floor: FloorId };

/** A fork the player can give an order at, as the UI sees it: what the two signs name and the order. */
export interface ForkView {
  /** The usual and the alternate branch. */
  branches: [BranchSign, BranchSign];
  /** The ordered one, or `null` while there is no order. */
  order: ForkRoute | null;
}

/** True if the party knows of a staircase down on `floorId`: one it has seen, or one a map shows it (ETH-417). */
function knowsStairsDown(state: RunState, floorId: FloorId): boolean {
  const memory = state.memory[floorId];
  return memory !== undefined && Object.values(knownFeatures(memory)).some(({ feature }) => feature.kind === 'stairs' && feature.dir === 'down');
}

/** Why no order can be given at the fork on `floorId`, or `null` if one can. */
function orderBlocker(state: RunState, floorId: FloorId): string | null {
  // One answer for every floor nobody has arrived on, so a refusal never says where an unreached fork is.
  if (!Object.hasOwn(state.domains.floors.arrived, floorId)) return 'Nobody has reached that floor';
  // Scouting reads signs before anyone is near them, so a fork gives no sign of itself until a staircase is known:
  // one answer for every such floor, forked or not.
  if (!knowsStairsDown(state, floorId)) return 'Nobody has found the stairs down on that floor yet';
  if (!isForkFloor(state, floorId)) return `Floor "${floorId}" has no fork`;
  if (state.dungeon.routes?.[floorId] !== undefined) return 'Those stairs have collapsed';
  if (state.domains.run.leaving !== null) return 'The party is heading out';
  if (signsUnread(state, floorId)) return 'Nobody has read the signs at this fork yet';
  return null;
}

/** The fork on `floorId` while an order can be given there, or `undefined`. */
export function forkView(state: RunState, floorId: FloorId): ForkView | undefined {
  if (state.domains.run.end !== null || orderBlocker(state, floorId) !== null) return undefined;
  const branches = shownSigns(state, floorId);
  return branches === undefined ? undefined : { branches, order: state.dungeon.routeOrders?.[floorId] ?? null };
}

export const ROUTE_ORDER_COMMANDS: CommandRecord<OrderRouteCommand> = {
  orderRoute: {
    type: 'orderRoute',
    apply(state, raw, emit) {
      for (const key of Object.keys(raw)) if (key !== 'type' && key !== 'floor' && key !== 'route') return `Unknown field "${key}"`;
      const { floor, route } = raw;
      if (typeof floor !== 'string') return '"floor" must be a floor id';
      if (route !== 'usual' && route !== 'alternate' && route !== null) return '"route" must be "usual", "alternate" or null';
      const blocker = orderBlocker(state, floor);
      if (blocker !== null) return blocker;

      // Nothing changes, and nothing is said, for the order already standing.
      if ((state.dungeon.routeOrders?.[floor] ?? null) === route) return null;
      if (route === null) {
        clearRouteOrder(state, floor);
        emit({ type: 'routeOrderCancelled', floor });
        return null;
      }
      (state.dungeon.routeOrders ??= {})[floor] = route;
      // A floor that passed `orderBlocker` has a sign for both ways.
      const { stratum } = (branchSigns(state, floor) as [BranchSign, BranchSign])[route === 'alternate' ? 1 : 0];
      const fails = contractsFailedBy(state, floor, route);
      emit({ type: 'routeOrdered', floor, stratum, name: branchName(state, floor, route), ...(fails.length === 0 ? {} : { fails }) });
      return null;
    },
  },
};
