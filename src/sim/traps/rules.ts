/**
 * What the party does about traps (ETH-046). Paths already go round a known one (`goalMap.ts`), so a step that would
 * still land on one means it blocks the only way. Then the member with the best Disarm on the floor comes and tries,
 * while the blocked one waits `TRAP_DISARM_PATIENCE` turns before trying itself. One try always ends the trap, so
 * nobody waits for ever. Searching is at telling moments: once after a trap is found or sprung, and once before a
 * guarded cache.
 *
 * Only the party's memory is read: nothing here knows of a trap nobody has found. None of it turns the run back, and
 * a snare's hold doesn't set off the bottom floor's nothing-left retreat.
 */
import { TRAPS, TRAP_DISARM_PATIENCE, TRAP_SEARCH_RANGE } from '../../content';
import type { Pos } from '../../core';
import type { ActionRequest } from '../actions';
import { avoidedCacheRooms } from '../ai/cacheAvoid';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiActor, AiCtx, Resolved, Rule } from '../ai/types';
import { adjacentEnemies, distance, visibleEnemies } from '../combat/rules';
import { visibleThreats } from '../combat/threat';
import { onBurningVent } from '../combat/ventAi';
import { boltRange } from '../combat/monsterPowers';
import { harmfulZonesAt } from '../combat/zoneAi';
import { blockerAt, getFloor } from '../entities';
import { headingOut, partyOnFloor } from '../floors/rules';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { CONDITIONS } from '../registries';
import type { ActorEntity, FloorId, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { immobilizingStatus } from '../stats/statuses';
import { cachesNear, roomGap } from './caches';
import type { CacheNear } from './caches';
import { knownTrapAt, trapWorkOf } from './record';

/** Turns without anyone blocked after which a wait starts over. */
const JOB_GAP = 10;

const trapName = (trap: string): string => TRAPS.get(trap).name.toLowerCase();

/** The members on the floor the AI is free to send: living, and not under the player's control. */
function free(state: RunState, floorId: FloorId): AiActor[] {
  return partyOnFloor(state, floorId).filter((m): m is AiActor => m.ai !== undefined && m.ai.possessed !== true);
}

/** The one with the most of `stat`, the first in party order on a tie. */
function best(state: RunState, members: readonly AiActor[], stat: 'disarm' | 'trapSpot'): AiActor | undefined {
  let top: AiActor | undefined;
  for (const m of members) if (top === undefined || statValue(state, m, stat) > statValue(state, top, stat)) top = m;
  return top;
}

/** True while a trap's own status keeps `actor` from moving. */
function trapHolds(actor: ActorEntity): boolean {
  const held = immobilizingStatus(actor);
  return held !== null && actor.stats?.statuses.some((s) => s.status === held && s.by?.trap !== undefined) === true;
}

/** True if a foe anyone on the floor sees has `actor` within reach of its bolt. */
function inBoltRange({ state, actor }: AiCtx): boolean {
  return partyOnFloor(state, actor.floor).some((m) =>
    visibleEnemies(state, m).some((e) => {
      const range = boltRange(e);
      return range !== undefined && distance(e.pos, actor.pos) <= range;
    }),
  );
}

/**
 * True while standing somewhere that can't be waited on: a fire vent or harmful ground, or with a foe to think of
 * (one beside, a threat in sight, or a bolt that reaches here).
 */
const cannotWait = (ctx: AiCtx): boolean =>
  onBurningVent(ctx) ||
  harmfulZonesAt(ctx.state, ctx.actor).length > 0 ||
  adjacentEnemies(ctx.state, ctx.actor).length > 0 ||
  visibleThreats(ctx.state, ctx.actor).length > 0 ||
  inBoltRange(ctx);

/**
 * A swap that would take the place of someone waiting at a trap, turned into a wait behind them: otherwise a queue
 * trades places every turn. The disarmer, and whoever the waiter waits for, still get through.
 */
function queueBehind(ctx: AiCtx, to: Pos, action: string | null): Resolved | null {
  const { state, actor } = ctx;
  if (action === 'act.go_disarm' || cannotWait(ctx)) return null;
  const other = blockerAt(state, actor, actor.floor, to);
  if (other?.ai === undefined || other.ai.possessed === true || other.ai.memory.intent?.action !== 'act.wait_at_trap') return null;
  const { waitingFor } = other.ai.memory;
  if (waitingFor === null || waitingFor === actor.id) return null;
  return { request: { id: 'wait' }, detail: `waiting behind ${nameOf(other)}, who is held up by a trap`, waitingFor: other.id, idle: true };
}

const dirTo = (from: Pos, to: Pos): Pos => ({ x: to.x - from.x, y: to.y - from.y });

/**
 * What `actor` does instead of `request` when that step would land on a known trap: disarm it, or wait for whoever
 * will. `null` when the step is safe, or the actor is running for its life. It also turns down the bottom floor's
 * nothing-left retreat (`cond.bottom_floor`) while a trap holds someone there: the held one, or an ally it stands in
 * the way of, has nothing else to do for those turns. Every other retreat goes ahead.
 */
export function trapOverride(ctx: AiCtx, request: ActionRequest | null, action: string | null, condition: string | null): Resolved | null {
  const { state, actor } = ctx;
  if (state.config.traps !== true || actor.actor.faction !== 'party' || actor.ai.possessed === true) return null;
  // A snare leaves no way forward for its turns, which reads as a floor with nothing left to do.
  if (action === 'act.retreat_run' && condition === 'cond.bottom_floor' && !headingOut(state)) {
    const held = partyOnFloor(state, actor.floor).find(trapHolds);
    if (held !== undefined) {
      return { request: { id: 'wait' }, detail: held.id === actor.id ? 'held fast by a trap' : `waiting while a trap holds ${nameOf(held)}`, idle: true };
    }
  }
  if (request === null || (request.id !== 'move' && request.id !== 'swap')) return null;
  if (action === 'act.flee' || action === 'act.flee_fear') return null;
  const to = { x: actor.pos.x + request.dir.x, y: actor.pos.y + request.dir.y };
  const trap = knownTrapAt(state, actor.floor, to);
  if (trap === null) return request.id === 'swap' ? queueBehind(ctx, to, action) : null;
  const chosen = best(state, free(state, actor.floor), 'disarm');
  const job = getFloor(state, actor.floor).trapWork?.jobs.find((j) => j.x === to.x && j.y === to.y);
  const waitedOut = job !== undefined && state.turn - job.last <= JOB_GAP && state.turn - job.since >= TRAP_DISARM_PATIENCE;
  const disarm = { id: 'disarm' as const, dir: dirTo(actor.pos, to) };
  if (chosen === undefined || chosen.id === actor.id || waitedOut || cannotWait(ctx)) {
    return { request: disarm, detail: `disarming the ${trapName(trap)} in the way`, goal: to };
  }
  return { request: { id: 'wait' }, detail: `waiting for ${nameOf(chosen)} to disarm the ${trapName(trap)} in the way`, waitingFor: chosen.id, goal: to, idle: true };
}

/** Notes that `actor` is held up at the trap at `pos`: the turn its wait began, and that it still goes on. */
export function noteTrapWait({ state, actor }: AiCtx, pos: Pos): void {
  const work = trapWorkOf(getFloor(state, actor.floor));
  const job = work.jobs.find((j) => j.x === pos.x && j.y === pos.y);
  if (job === undefined) {
    work.jobs.push({ x: pos.x, y: pos.y, since: state.turn, last: state.turn });
    return;
  }
  if (state.turn - job.last > JOB_GAP) job.since = state.turn;
  job.last = state.turn;
}

/** True while `actor` has a reason of its own to stay put: it rests. */
function resting(ctx: AiCtx): boolean {
  return ['cond.recovering', 'cond.boxed_in', 'cond.cycle_blocked'].some((id) => CONDITIONS.get(id).evaluate(ctx, {}).ok);
}

/** The blocking traps `actor` is the one to go and disarm, longest awaited first. */
function calls(ctx: AiCtx): { pos: Pos; trap: string }[] {
  const { state, actor } = ctx;
  if (state.config.traps !== true) return [];
  const jobs = getFloor(state, actor.floor).trapWork?.jobs ?? [];
  const current = jobs.filter((j) => state.turn - j.last <= JOB_GAP);
  if (current.length === 0 || best(state, free(state, actor.floor), 'disarm')?.id !== actor.id || resting(ctx)) return [];
  return current
    .sort((a, b) => a.since - b.since)
    .flatMap((j) => {
      const trap = knownTrapAt(state, actor.floor, j);
      return trap === null ? [] : [{ pos: { x: j.x, y: j.y }, trap }];
    });
}

/** The way to a tile beside the first called-for trap that can be reached. */
function disarmWalk(ctx: AiCtx): Resolved | null {
  const { state, actor } = ctx;
  for (const { pos, trap } of calls(ctx)) {
    const detail = `going to disarm the ${trapName(trap)}`;
    if (distance(actor.pos, pos) === 1) return { request: { id: 'disarm', dir: dirTo(actor.pos, pos) }, detail: `disarming the ${trapName(trap)}`, goal: pos };
    const paths = aiPathGrid(ctx);
    const goals: Pos[] = [];
    for (let y = pos.y - 1; y <= pos.y + 1; y++) {
      for (let x = pos.x - 1; x <= pos.x + 1; x++) {
        if (x < 0 || y < 0 || x >= paths.width || y >= paths.height || (x === pos.x && y === pos.y)) continue;
        if (paths.cost[y * paths.width + x] !== 0 && knownTrapAt(state, actor.floor, { x, y }) === null) goals.push({ x, y });
      }
    }
    const map = buildGoalMap(paths, goals);
    if (map.get(actor.pos.x, actor.pos.y) === UNREACHABLE) continue;
    const walk = followMap(ctx, paths, map, detail);
    if (walk !== null) return walk;
  }
  return null;
}

/** True when nothing threatens: nobody on the floor sees an enemy and `actor` is not running. */
function calm({ state, actor }: AiCtx): boolean {
  if (actor.ai.memory.fleeing !== null || visibleThreats(state, actor).length > 0) return false;
  return partyOnFloor(state, actor.floor).every((m) => visibleEnemies(state, m).length === 0);
}

/** True if `actor` is the best spotter among the free members `near` takes in. */
function bestSpotter(state: RunState, actor: ActorEntity, near: (m: ActorEntity) => boolean): boolean {
  return near(actor) && best(state, free(state, actor.floor).filter(near), 'trapSpot')?.id === actor.id;
}

/** What `actor` should search for now: a trap's spot or a cache it is walking up to, or `null`. */
function searchDue(ctx: AiCtx): 'trap' | 'cache' | null {
  const { state, actor } = ctx;
  if (state.config.traps !== true) return null;
  const spots = getFloor(state, actor.floor).trapWork?.spots ?? [];
  const spot = spots.some((s) => s.done !== true && bestSpotter(state, actor, (m) => distance(m.pos, s) <= TRAP_SEARCH_RANGE));
  const avoided = avoidedCacheRooms(ctx);
  const approaching = (c: CacheNear): boolean =>
    roomGap(c.room, actor.pos) > 0 &&
    !spots.some((s) => s.x === c.x && s.y === c.y && s.done === true) &&
    // A cache the stance steers round isn't being walked up to.
    !avoided.some((r) => r.x === c.room.x && r.y === c.room.y) &&
    bestSpotter(state, actor, (m) => roomGap(c.room, m.pos) <= TRAP_SEARCH_RANGE);
  const cache = !spot && cachesNear(state, actor).some(approaching);
  if (!spot && !cache) return null;
  return calm(ctx) ? (spot ? 'trap' : 'cache') : null;
}

const no = { ok: false, detail: '' } as const;

/** True while a step would land on a known trap. The engine applies it over whatever rule asked for the step. */
export const COND_TRAP_BLOCKS = defineCondition({
  id: 'cond.trap_blocks',
  name: 'Trap in the only way',
  description: 'True when the next step the party member would take lands on a trap it knows of, which means no reasonable way round it.',
  parse: noParams,
  evaluate: () => no,
  describe: () => 'a trap blocks the way',
});

export const ACT_DEAL_WITH_TRAP = defineRuleAction({
  id: 'act.wait_at_trap',
  name: 'Trap in the way',
  description:
    'The member with the best Disarm on the floor tries to disarm the trap: the blocked one waits for them up to ' +
    `${TRAP_DISARM_PATIENCE} turns, then tries itself. Someone fleeing crosses it instead. Waiting here never counts as being stuck.`,
  idle: true,
  parse: noParams,
  resolve: () => null,
  describe: () => 'deal with the trap in the way',
});

export const COND_DISARM_WANTED = defineCondition({
  id: 'cond.disarm_wanted',
  name: 'Ally held up by a trap',
  description: 'True for the member with the best Disarm on the floor while someone is held up by a trap, unless it is resting.',
  parse: noParams,
  evaluate: (ctx) => (calls(ctx).length === 0 ? no : { ok: true, detail: '' }),
  describe: () => 'a trap holds someone up',
});

export const ACT_GO_DISARM = defineRuleAction({
  id: 'act.go_disarm',
  name: 'Disarm for the party',
  description: 'Walk to the trap holding someone up and try once to disarm it. A failure springs it on you.',
  parse: noParams,
  resolve: (ctx) => disarmWalk(ctx),
  describe: () => 'disarm the trap holding someone up',
});

export const COND_SEARCH_DUE = defineCondition({
  id: 'cond.search_due',
  name: 'Worth a search',
  description:
    'True, with no threat about, once after a trap is found or sprung and once before walking up to a guarded cache, ' +
    `for the best spotter within ${TRAP_SEARCH_RANGE} tiles.`,
  parse: noParams,
  evaluate(ctx) {
    const due = searchDue(ctx);
    return due === null ? no : { ok: true, detail: due === 'trap' ? 'a trap was here' : 'a guarded cache is near' };
  },
  describe: () => 'there is reason to search for traps',
});

export const ACT_SEARCH_TRAPS = defineRuleAction({
  id: 'act.search_traps',
  name: 'Search for traps',
  description: 'Spend a turn looking hard for traps.',
  parse: noParams,
  resolve: () => ({ request: { id: 'search' }, detail: 'searching for traps' }),
  describe: () => 'search for traps',
});

export const TRAP_CONDITIONS = [COND_TRAP_BLOCKS, COND_DISARM_WANTED, COND_SEARCH_DUE];
export const TRAP_RULE_ACTIONS = [ACT_DEAL_WITH_TRAP, ACT_GO_DISARM, ACT_SEARCH_TRAPS];

/**
 * The baseline's rows: the override (applied over any step, `chooseRule`), going to disarm, and searching (both ahead of
 * the way out and every errand). Indexed past the rest of the baseline.
 */
export const TRAP_BASELINE: readonly [Rule, Rule, Rule] = [
  { condition: { id: COND_TRAP_BLOCKS.id }, action: { id: ACT_DEAL_WITH_TRAP.id }, enabled: true },
  { condition: { id: COND_DISARM_WANTED.id }, action: { id: ACT_GO_DISARM.id }, enabled: true },
  { condition: { id: COND_SEARCH_DUE.id }, action: { id: ACT_SEARCH_TRAPS.id }, enabled: true },
];
