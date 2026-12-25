/**
 * Ordering the party down one staircase of a fork (ETH-418), from the map or the strip over it. Both read
 * the latest snapshot, so choosing the ordered staircase again takes the order back.
 */
import type { Pos } from '../../core';
import type { ForkRoute, Snapshot } from '../../sim';
import { useSimStore } from '../stores/simStore';

/** The branch down the staircase at `pos` on the shown floor, while an order can be given there, else `null`. */
export function forkStairsAt(snap: Snapshot, pos: Pos): ForkRoute | null {
  const { fork, features } = snap.floor;
  const sign = features.find((f) => f.pos.x === pos.x && f.pos.y === pos.y)?.sign;
  if (fork === undefined || sign === undefined || sign === null) return null;
  return sign.stratum === fork.branches[0].stratum ? 'usual' : 'alternate';
}

/** Orders the party down `route` at the shown floor's fork, or takes the order back if it is the standing one. */
export function chooseRoute(route: ForkRoute): void {
  const { snapshot, send } = useSimStore.getState();
  const fork = snapshot?.floor.fork;
  if (snapshot === null || fork === undefined) return;
  send({ type: 'orderRoute', floor: snapshot.floor.id, route: fork.order === route ? null : route });
}
