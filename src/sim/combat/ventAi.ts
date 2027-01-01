/**
 * Getting off fire vents (ETH-311). Pathing keeps a walker off them; this is for one already standing on a vent with
 * a decision that would leave it there. A walk in progress is left alone, so a crossing made for want of another way
 * carries on rather than turning back at every step.
 */
import { DIRS_8 } from '../../core';
import type { Grid, Pos } from '../../core';
import { STATUS_BURNING } from '../../content';
import type { ActionRequest } from '../actions';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import { RULE_ACTIONS } from '../registries';
import type { AiActor, AiCtx, Resolved, Rule } from '../ai/types';
import { stepBlocker } from '../coreActions';
import { aiPathGrid, isFighting, isLooting, nameOf } from '../ai/navigate';
import { blockerAt, featureAt, walksFire } from '../entities';
import { buildGoalMap, buildThreatFleeMap, canStep, fleeingGrid, pathAlong, trapsClosed, ventsClosed } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { immobilizingStatus } from '../stats/statuses';
import { canSee } from '../perception';
import { isVent } from '../vents';
import { adjacentEnemies, distance, pathGridFor } from './rules';
import { shotRange } from './shoot';
import { isAsleep, isDormant } from './wake';

/** What one turn of Burning takes. */
const BURN_PER_TURN = STATUS_BURNING.bundle.triggers?.[0]?.effects.reduce((n, e) => n + (e.kind === 'damage' ? (e.amount as number) : 0), 0) ?? 0;

/** What running over `vents` vent tiles in a row costs: a bite on each, and one more after the last. */
export const burnAhead = (vents: number): number => BURN_PER_TURN * (vents + 1);

/** True if `actor` stands on a vent that burns it and it can act on that. */
export function onBurningVent(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  return isVent(state, actor.floor, actor.pos) && !walksFire(actor) && !isAsleep(actor) && !isDormant(actor) && immobilizingStatus(actor) === null;
}

/** The first step of the shortest walk to a free tile that is no vent, over the ground `actor` paths on. */
export function ventExit(ctx: AiCtx, paths: PathGrid = pathGridFor(ctx)): { dir: Pos; to: Pos } | null {
  // Across a known trap only when there is no other way off (ETH-046).
  return exitOver(ctx, trapsClosed(paths)) ?? (paths.traps === undefined ? null : exitOver(ctx, paths));
}

function exitOver(ctx: AiCtx, paths: PathGrid): { dir: Pos; to: Pos } | null {
  const { state, actor } = ctx;
  const { width } = paths;
  const seen = new Set<number>([actor.pos.y * width + actor.pos.x]);
  const queue: { at: Pos; first: { dir: Pos; to: Pos } | null }[] = [{ at: actor.pos, first: null }];
  for (const { at, first } of queue) {
    for (const dir of DIRS_8) {
      if (!canStep(paths, at.x, at.y, dir)) continue;
      const to = { x: at.x + dir.x, y: at.y + dir.y };
      const key = to.y * width + to.x;
      if (seen.has(key) || blockerAt(state, actor, actor.floor, to) !== undefined) continue;
      if (first === null && stepBlocker(state, actor.floor, actor.pos, dir) !== null && featureAt(state, actor.floor, to)?.feature?.kind !== 'door') continue;
      seen.add(key);
      const step = first ?? { dir: { x: dir.x, y: dir.y }, to };
      if (!isVent(state, actor.floor, to)) return step;
      queue.push({ at: to, first: step });
    }
  }
  return null;
}

/** The step (or door to open) that takes `actor` off its vent, as a decision. */
function stepOff(ctx: AiCtx, exit: { dir: Pos; to: Pos }, detail: string): Resolved {
  const door = featureAt(ctx.state, ctx.actor.floor, exit.to)?.feature;
  const id = door?.kind === 'door' && !door.open ? 'openDoor' : 'move';
  return { request: { id, dir: exit.dir }, detail, goal: exit.to };
}

/** A dry neighbour of `actor` from which `fits` still holds. */
function dryNeighbour(ctx: AiCtx, paths: PathGrid, fits: (to: Pos) => boolean): { dir: Pos; to: Pos } | null {
  const { state, actor } = ctx;
  const open = trapsClosed(paths);
  for (const dir of DIRS_8) {
    if (!canStep(open, actor.pos.x, actor.pos.y, dir) || stepBlocker(state, actor.floor, actor.pos, dir) !== null) continue;
    const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
    if (!isVent(state, actor.floor, to) && blockerAt(state, actor, actor.floor, to) === undefined && fits(to)) return { dir: { x: dir.x, y: dir.y }, to };
  }
  return null;
}

/**
 * What to do instead of `request`, decided by the rule action `action`, when it would keep `actor` on a vent; `null`
 * to carry it out. Waiting and wandering always give way. A blow or a shot moves to dry ground only if it can still be
 * made from there, and anything else is left alone, until the next burns would be the last: then nothing comes first.
 */
export function ventRetreat(ctx: AiCtx, request: ActionRequest | null, action: string | null): Resolved | null {
  if (!onBurningVent(ctx)) return null;
  const { state, actor } = ctx;
  const paths = pathGridFor(ctx);
  const idle = request === null || request.id === 'wait' || action === 'act.wander';
  if (idle || actor.actor.hp <= burnAhead(1)) {
    // Walking on is a way off too: only a standing decision is overridden.
    if (!idle && (request?.id === 'move' || request?.id === 'flee' || request?.id === 'openDoor' || request?.id === 'swap')) return null;
    const exit = ventExit(ctx, paths);
    return exit === null ? null : stepOff(ctx, exit, 'stepping off the fire vent');
  }
  if (request.id === 'attack') {
    const { dir } = request as ActionRequest & { dir: Pos };
    const foe = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
    const target = adjacentEnemies(state, actor).find((e) => e.pos.x === foe.x && e.pos.y === foe.y);
    if (target === undefined) return null;
    const to = dryNeighbour(ctx, paths, (p) => distance(p, target.pos) === 1);
    return to === null ? null : stepOff(ctx, to, `stepping off the fire vent, still beside ${nameOf(target)}`);
  }
  if (request.id === 'shoot') {
    const target = state.entities[(request as ActionRequest & { target: number }).target];
    if (target?.actor === undefined) return null;
    const range = shotRange(state, actor);
    const to = dryNeighbour(ctx, paths, (p) => {
      const d = distance(p, target.pos);
      return d >= 2 && d <= range && canSee(state, { ...actor, pos: p } as AiActor, target.pos);
    });
    return to === null ? null : stepOff(ctx, to, `stepping off the fire vent, ${nameOf(target)} still in line`);
  }
  return null;
}

/**
 * True if `request` is an adventurer's step onto a vent on a walk to `goal` that the burns would not let it finish. Flights
 * answer for themselves (`planFlight`), and monsters chase as far as they can.
 */
export function walkWouldKill(ctx: AiCtx, request: ActionRequest, goal: Pos | undefined): boolean {
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || (request.id !== 'move' && request.id !== 'swap') || walksFire(actor)) return false;
  const { dir } = request as ActionRequest & { dir: Pos };
  const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
  if (!isVent(state, actor.floor, to)) return false;
  const paths = pathGridFor(ctx);
  const rest = goal === undefined ? [] : pathAlong(paths, buildGoalMap(paths, [goal]), to);
  return burnAhead([to, ...rest].filter((p) => isVent(state, actor.floor, p)).length) >= actor.actor.hp;
}

/**
 * True if `ally` can be counted on to move off its tile: its last decision was a walk that is not held up. One waiting
 * on `actor` counts too when its walk comes through `actor`'s tile, as the two then trade places (`walkSwapSafe`);
 * were it not counted, two members meeting across a vent could wait for each other for ever.
 */
function movingOn(ctx: AiCtx, ally: AiActor): boolean {
  const { state, actor } = ctx;
  if (ally.ai.possessed === true || immobilizingStatus(ally) !== null || isFighting(ally) || isLooting(ally)) return false;
  const { intent, waitingFor } = ally.ai.memory;
  if (intent === null || intent.goal === undefined || intent.idle === true) return false;
  if (!RULE_ACTIONS.has(intent.action) || RULE_ACTIONS.get(intent.action).idle) return false;
  if (waitingFor === null) return true;
  if (waitingFor !== actor.id) return false;
  const paths = aiPathGrid({ state, actor: ally });
  return pathAlong(paths, buildGoalMap(paths, [intent.goal]), ally.pos).some((p) => p.x === actor.pos.x && p.y === actor.pos.y);
}

/**
 * The ally that would hold `actor` up if it stepped from dry ground onto the vent at `to`, on its walk down `map`
 * (ETH-470): one in sight that is not moving on, with a vent on the tile before it. A trade from there would put that
 * ally onto the vent, so there is no way past. The whole walk counts, not only the vents about to be entered: held up
 * between two vents, an adventurer that gave up would burn again on the way back. `undefined` if the step is fine.
 */
export function allyHoldingVents(ctx: AiCtx, paths: PathGrid, map: Grid, to: Pos): AiActor | undefined {
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || walksFire(actor) || !isVent(state, actor.floor, to) || isVent(state, actor.floor, actor.pos)) return undefined;
  // The ally on `to` itself is the caller's business: this looks past it.
  let before = to;
  for (const tile of pathAlong(paths, map, to)) {
    if (isVent(state, actor.floor, before)) {
      const other = blockerAt(state, actor, actor.floor, tile);
      if (other !== undefined && other.ai !== undefined && state.party.includes(other.id) && canSee(state, actor, tile) && !movingOn(ctx, other as AiActor)) {
        return other as AiActor;
      }
    }
    before = tile;
  }
  return undefined;
}

/**
 * The ground for one flight from `dangers`, and the step `pick` takes over it. A route whose vents would burn the runner
 * down is closed to it: with vents shut it takes a dry way or none, and from a vent it takes the shortest way off.
 */
export function planFlight<E extends { dir: Pos }>(
  ctx: AiCtx,
  dangers: readonly Pos[],
  pick: (paths: PathGrid, flee: Grid) => E | null,
): { paths: PathGrid; flee: Grid; escape: E | null; off: { dir: Pos; to: Pos } | null } {
  const { state, actor } = ctx;
  const grid = pathGridFor(ctx);
  const over = (paths: PathGrid) => {
    const flee = buildThreatFleeMap(paths, dangers);
    return { paths, flee, escape: pick(paths, flee), off: null };
  };
  const open = over(fleeingGrid(grid));
  if (open.paths.vents === undefined || open.escape === null) return open;
  const to = { x: actor.pos.x + open.escape.dir.x, y: actor.pos.y + open.escape.dir.y };
  const crossed = [to, ...pathAlong(open.paths, open.flee, to)].filter((p) => isVent(state, actor.floor, p)).length;
  if (crossed === 0 || burnAhead(crossed) < actor.actor.hp) return open;
  const dry = over(ventsClosed(grid));
  return onBurningVent(ctx) ? { ...dry, off: ventExit(ctx, grid) } : dry;
}

/** From a vent with a walk ahead that would kill: the shortest way off instead. */
export function turnBack(ctx: AiCtx): Resolved | null {
  const exit = ventExit(ctx);
  return exit === null ? null : stepOff(ctx, exit, 'getting off the fire vent before it can kill');
}

/** True while standing on a fire vent that burns. */
export const COND_ON_VENT = defineCondition({
  id: 'cond.on_vent',
  name: 'On a fire vent',
  description: 'True while standing on a fire vent, for anyone a vent can burn.',
  parse: noParams,
  evaluate: (ctx) => (onBurningVent(ctx) ? { ok: true, detail: '' } : { ok: false, detail: '' }),
  describe: () => 'standing on a fire vent',
});

export const ACT_LEAVE_VENT = defineRuleAction({
  id: 'act.leave_vent',
  name: 'Leave the vent',
  description:
    'Step off a fire vent rather than stand on it: ahead of every wait, rest and idle stroll, and of a blow or shot that can be ' +
    'made just as well from dry ground. A walk under way across vents carries on. With the next burns enough to kill, it ' +
    'comes before anything but moving.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    if (!onBurningVent(ctx)) return null;
    const exit = ventExit(ctx);
    return exit === null ? null : stepOff(ctx, exit, 'stepping off the fire vent');
  },
  describe: () => 'step off a fire vent',
});

/** The row the override is traced under. It is not walked with the other baseline rows: `ventRetreat` decides when it applies. */
export const VENT_BASELINE: readonly Rule[] = [{ condition: { id: COND_ON_VENT.id }, action: { id: ACT_LEAVE_VENT.id }, enabled: true }];

export const VENT_CONDITIONS = [COND_ON_VENT];
export const VENT_RULE_ACTIONS = [ACT_LEAVE_VENT];
