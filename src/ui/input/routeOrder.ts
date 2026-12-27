/**
 * Ordering the party down one staircase of a fork (ETH-418), from the map or the strip over it.
 *
 * A command waits for the next step, so while the run is paused no snapshot shows it. Until the sim reports
 * what became of it, `simStore.askedAnswers` holds what was asked for, and everything that shows the order
 * reads it through `withAskedRoutes`: choosing the ordered staircase again then takes the order back.
 */
import type { Pos } from '../../core';
import { promptId } from '../../sim';
import type { ForkRoute, Snapshot } from '../../sim';
import { useSimStore } from '../stores/simStore';
import type { AskedAnswers } from '../stores/simStore';

/** `snap` showing the order last asked for at the shown floor's fork, where the sim hasn't answered yet. */
export function withAskedRoutes(snap: Snapshot, asked: AskedAnswers): Snapshot {
  const { fork, id, features } = snap.floor;
  const order = asked[promptId('fork', id)] as ForkRoute | null | undefined;
  if (fork === undefined || order === undefined || order === fork.order) return snap;
  const stratum = order === null ? undefined : fork.branches[order === 'alternate' ? 1 : 0].stratum;
  const marked = features.map((feature) => {
    const rest = { ...feature };
    delete rest.ordered;
    return stratum !== undefined && rest.sign?.stratum === stratum ? { ...rest, ordered: true as const } : rest;
  });
  return { ...snap, floor: { ...snap.floor, fork: { ...fork, order }, features: marked } };
}

/** The branch down the staircase at `pos` on the shown floor, while an order can be given there, else `null`. */
export function forkStairsAt(snap: Snapshot, pos: Pos): ForkRoute | null {
  const { fork, features } = snap.floor;
  const sign = features.find((f) => f.pos.x === pos.x && f.pos.y === pos.y)?.sign;
  if (fork === undefined || sign === undefined || sign === null) return null;
  return sign.stratum === fork.branches[0].stratum ? 'usual' : 'alternate';
}

/** Orders the party down `route` at the shown floor's fork, or takes the order back if it is the standing one. */
export function chooseRoute(route: ForkRoute): void {
  const { snapshot, askedAnswers, error, send, askAnswer, releasePrompt } = useSimStore.getState();
  // A stopped run takes no commands, so there is nothing to show.
  if (snapshot === null || error !== null) return;
  const fork = withAskedRoutes(snapshot, askedAnswers).floor.fork;
  if (fork === undefined) return;
  const floor = snapshot.floor.id;
  const next = fork.order === route ? null : route;
  askAnswer(promptId('fork', floor), next);
  send({ type: 'orderRoute', floor, route: next });
  // After the order, so the run resumes with it queued.
  if (next !== null) releasePrompt(promptId('fork', floor));
}
