/**
 * Going back for a hurt party member on the way home (ETH-370). A member resting because it cannot get past a foe
 * (`cond.cycle_blocked_leaving`) keeps an escort record (`AiMemory.escort`). The others walk back to it and, once every
 * one of them who can reach it is within the formation's close distance, the rest is lifted (`escort.on`) and they all head
 * for the stairs up, nobody walking on ahead. A flight during an escort fails it: the member rests again. After
 * `ESCORT_FAIL_LIMIT` failures on a floor the others stay beside it until it has recovered. None of this turns a party
 * back: it all needs the party to be heading out already, and a lone adventurer never gets a record. A member still
 * resting comes first (ETH-382): escorts go to it, and a member already being escorted rests beside it until both can go.
 */
import type { Pos } from '../../core';
import { followMap, aiPathGrid, nameOf } from '../ai/navigate';
import { partyCohesionOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, AiMemory, ConditionDef, Resolved, RuleActionDef } from '../ai/types';
import { knownStairs, names, partyOnFloor } from '../floors/rules';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { RULE_ACTIONS } from '../registries';
import type { ActorEntity, RunState } from '../state';
import { ESCORT_APART_TURNS, ESCORT_FAIL_LIMIT, FLEE_HOPELESS_RECOVER_PERCENT } from './fleeConfig';
import { hpPercent } from './rules';

const gap = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/**
 * `member`'s escort record while it counts: the party is heading out, the member is blocked or already walking out and has not
 * recovered, and the player is not playing it. `null` otherwise.
 */
function escortOf(state: RunState, member: ActorEntity): NonNullable<AiMemory['escort']> | null {
  const ai = member.ai;
  if (state.domains.run.leaving === null || ai === undefined || ai.possessed === true) return null;
  const { escort, fleeCycle } = ai.memory;
  if (escort === undefined || (escort.on !== true && fleeCycle?.blocked === undefined)) return null;
  return hpPercent(state, member) < FLEE_HOPELESS_RECOVER_PERCENT ? escort : null;
}

/** Whether `actor` can walk to `to`, over the ground the party knows. */
function reaches(ctx: AiCtx, to: Pos): boolean {
  return buildGoalMap(aiPathGrid(ctx), [to]).get(ctx.actor.pos.x, ctx.actor.pos.y) !== UNREACHABLE;
}

/** The other living party members on the actor's floor that it can reach. */
function others(ctx: AiCtx): ActorEntity[] {
  return partyOnFloor(ctx.state, ctx.actor.floor).filter((m) => m.id !== ctx.actor.id && reaches(ctx, m.pos));
}

/**
 * The member `actor` should be with: one with an escort record it can reach, a resting one before one already being
 * escorted, then the nearest. A member being escorted itself looks only for a resting one, so two that need an escort
 * wait together (ETH-382). `null` for a member that is resting itself, or fleeing.
 */
function patientFor(ctx: AiCtx): { patient: ActorEntity; record: NonNullable<AiMemory['escort']> } | null {
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || state.domains.run.leaving === null) return null;
  const own = escortOf(state, actor);
  if (actor.ai.memory.fleeing !== null || (own !== null && own.on !== true)) return null;
  let best: { patient: ActorEntity; record: NonNullable<AiMemory['escort']> } | null = null;
  for (const other of partyOnFloor(state, actor.floor)) {
    const record = other.id === actor.id ? null : escortOf(state, other);
    if (record === null || (own !== null && record.on === true)) continue;
    if (best !== null) {
      const rank = Number(record.on === true) - Number(best.record.on === true);
      if (rank > 0 || (rank === 0 && gap(other.pos, actor.pos) >= gap(best.patient.pos, actor.pos))) continue;
    }
    if (reaches(ctx, other.pos)) best = { patient: other, record };
  }
  return best;
}

const hpOf = (state: RunState, member: ActorEntity) => Math.round(hpPercent(state, member));

/** The party member a swap would trade places with. */
function swapped({ state, actor }: AiCtx, { request }: Resolved): ActorEntity | undefined {
  if (request.id !== 'swap') return undefined;
  const to = { x: actor.pos.x + request.dir.x, y: actor.pos.y + request.dir.y };
  return partyOnFloor(state, actor.floor).find((m) => m.pos.x === to.x && m.pos.y === to.y);
}

/** Whether the other helper is going back for the same ally, before or during the escort. */
function goingBackFor(state: RunState, helper: ActorEntity, patient: ActorEntity): boolean {
  const ai = helper.ai;
  const action = ai?.memory.intent?.action;
  if (!ai || (action !== ACT_GO_BACK_FOR_ALLY.id && action !== ACT_ESCORT_ALLY.id)) return false;
  return patientFor({ state, actor: { ...helper, ai } })?.patient.id === patient.id;
}

/**
 * A step toward `patient`, or `null` once settled. Beyond the close distance it queues behind a nearer member.
 * When returning to an ally, it also queues behind a helper going to that ally around a bend, where two
 * neighboring tiles can be equally near (ETH-469). Within the close distance it closes up only onto free ground.
 */
function approach(ctx: AiCtx, patient: ActorEntity, detail: string): Resolved | null {
  const { actor, state } = ctx;
  const distance = gap(patient.pos, actor.pos);
  if (distance <= 1) return null;
  const close = partyCohesionOf(actor).close;
  const paths = aiPathGrid(ctx);
  const step = followMap(ctx, paths, buildGoalMap(paths, [patient.pos]), detail);
  if (step === null) return null;
  const { request } = step;
  if (distance <= close) return request.id === 'move' || request.id === 'openDoor' ? step : null;
  const ahead = swapped(ctx, step);
  if (ahead !== undefined && (gap(patient.pos, ahead.pos) < distance || goingBackFor(state, ahead, patient))) {
    return { request: { id: 'wait' }, detail: `${detail}; queueing behind ${nameOf(ahead)}`, waitingFor: ahead.id };
  }
  return step;
}

/** Where `resolved` would leave the actor standing: a move or a swap goes one tile, everything else stays put. */
function landing(actor: ActorEntity, { request }: Resolved): Pos {
  return request.id === 'move' || request.id === 'swap'
    ? { x: actor.pos.x + request.dir.x, y: actor.pos.y + request.dir.y }
    : actor.pos;
}

/** Whether `member` is queued behind `actor`, itself or through others: waiting for it would hold both up for ever. */
function queuedBehind(state: RunState, member: ActorEntity, actor: ActorEntity): boolean {
  let next = member.ai?.memory.waitingFor ?? null;
  for (let i = 0; i < state.party.length && next !== null; i++) {
    if (next === actor.id) return true;
    next = state.entities[next]?.ai?.memory.waitingFor ?? null;
  }
  return false;
}

/** The ordinary walk to the stairs up, or `null` while there is nothing to do but wait there. */
function homeward(ctx: AiCtx): Resolved | null {
  const step = RULE_ACTIONS.get('act.retreat_run').resolve(ctx, undefined);
  return step !== null && 'request' in step ? step : null;
}

export const COND_BEING_ESCORTED = defineCondition({
  id: 'cond.being_escorted',
  name: 'Being escorted',
  description: 'True for a hurt adventurer that the rest of the party has come back for on the way out, while they walk out together.',
  parse: noParams,
  evaluate({ state, actor }) {
    // Also for the few turns the others are on the other side of the stairs: `checkEscort` ends an escort that is over.
    return { ok: escortOf(state, actor)?.on === true, detail: '' };
  },
  describe: () => 'the party has come back to escort me',
});

export const COND_ALLY_STRANDED = defineCondition({
  id: 'cond.ally_stranded',
  name: 'An ally is stranded',
  description:
    'True on the way out while a party member on this floor is resting because it cannot get past a foe, and this adventurer can reach it.',
  parse: noParams,
  evaluate(ctx) {
    const found = patientFor(ctx);
    return { ok: found !== null && found.record.on !== true, detail: '' };
  },
  describe: () => 'an ally cannot get past a foe on the way out',
});

export const COND_ESCORTING = defineCondition({
  id: 'cond.escorting',
  name: 'Escorting an ally',
  description: 'True while the party walks a hurt member out of the dungeon after coming back for it.',
  parse: noParams,
  evaluate(ctx) {
    return { ok: patientFor(ctx)?.record.on === true, detail: '' };
  },
  describe: () => 'escorting a hurt ally',
});

export const ACT_GO_BACK_FOR_ALLY = defineRuleAction({
  id: 'act.go_back_for_ally',
  name: 'Go back for an ally',
  description:
    'Walk back to a party member who is resting because it cannot get past a foe on the way out, and wait beside it. Once everyone who can ' +
    'reach it is close, they escort it out together. A hurt adventurer that is already being escorted rests beside it too, so both set off together. ' +
    `After ${ESCORT_FAIL_LIMIT} failed escorts on a floor they stay with it until it has recovered. ` +
    'Waiting here never counts as being stuck.',
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const found = patientFor(ctx);
    if (found === null) return null;
    const { patient, record } = found;
    const who = nameOf(patient);
    const hp = hpOf(ctx.state, patient);
    // A member being escorted itself (ETH-382) goes back to rest beside this one.
    const escorted = escortOf(ctx.state, ctx.actor) !== null;
    const step = approach(ctx, patient, `going back to ${who}, who can't get past a foe on the way out (HP ${hp}%)`);
    if (step !== null) return step;
    const why = escorted
      ? `resting beside ${who} until we can both set off (HP ${hp}%)`
      : record.failed >= ESCORT_FAIL_LIMIT
        ? `staying with ${who} until they recover, escorting them failed ${record.failed} times (HP ${hp}%)`
        : `waiting with ${who} to escort them out (HP ${hp}%)`;
    return { request: { id: 'wait' }, detail: why, waitingFor: patient.id };
  },
  describe: () => 'go back for a stranded ally',
});

export const ACT_ESCORT_ALLY = defineRuleAction({
  id: 'act.escort_ally',
  name: 'Escort an ally',
  description:
    'Head for the stairs up with a hurt party member, never walking farther from it than the formation\'s close distance, and go back to it if it falls behind.',
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const found = patientFor(ctx);
    if (found === null) return null;
    const { actor, state } = ctx;
    const { patient } = found;
    const who = nameOf(patient);
    const back = approach(ctx, patient, `going back to ${who}, who is being escorted out (HP ${hpOf(state, patient)}%)`);
    const close = partyCohesionOf(actor).close;
    if (back !== null && gap(patient.pos, actor.pos) > close) return back;
    const step = homeward(ctx);
    if (step !== null) {
      // The escort all go the same way, so it queues rather than swaps (two would swap back and forth for ever); only the
      // one being escorted pushes through. And nobody walks on ahead of them.
      const ahead = swapped(ctx, step);
      if (ahead !== undefined) {
        return { request: { id: 'wait' }, detail: `escorting ${who} out, queueing behind ${nameOf(ahead)}`, waitingFor: ahead.id };
      }
      if (gap(patient.pos, landing(actor, step)) <= close) return { ...step, detail: `escorting ${who} out, ${step.detail}` };
    }
    return { request: { id: 'wait' }, detail: `escorting ${who} out, waiting for them to keep up`, waitingFor: patient.id };
  },
  describe: () => 'escort a hurt ally out',
});

export const ACT_HEAD_OUT_ESCORTED = defineRuleAction({
  id: 'act.head_out_escorted',
  name: 'Set off with an escort',
  description:
    'Head for the stairs up with the party around: a hurt adventurer that could not get past a foe stops resting once the others have come back for it, and waits for anyone who falls behind. While another member is still resting that way, it rests beside them first.',
  idle: false,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { actor, state } = ctx;
    // Someone else still needs the escort: don't walk on, or wait for those who are with them (ETH-382).
    if (patientFor(ctx) !== null) return null;
    const present = others(ctx);
    const escort = present.filter((m) => escortOf(state, m) === null);
    // With everyone here being escorted (a party of two, say) nobody has gone ahead: they are leaving together.
    const beside =
      escort.length > 0
        ? `escorted by ${names(escort)}`
        : present.length > 0
          ? `heading out together with ${names(present)}`
          : 'keeping on while the others take the stairs';
    const step = homeward(ctx);
    if (step === null) {
      return { request: { id: 'wait' }, detail: `${beside}, waiting at the stairs up`, idle: true };
    }
    const to = landing(actor, step);
    const close = partyCohesionOf(actor).close;
    // With two being escorted, one already able to take the stairs does (ETH-382): an escort may be held back by the other at
    // the stairs, so waiting for it would hold everyone up.
    const takes = step.request.id === 'stairs' && others(ctx).some((m) => escortOf(state, m) !== null);
    const behind = takes ? undefined : escort.find((m) => gap(m.pos, to) > close && gap(m.pos, to) >= gap(m.pos, actor.pos) && !queuedBehind(state, m, actor));
    if (behind !== undefined) {
      return { request: { id: 'wait' }, detail: `waiting for ${nameOf(behind)}, who is escorting me`, waitingFor: behind.id, idle: true };
    }
    return { ...step, detail: `${beside}, ${step.detail}` };
  },
  describe: () => 'head out with the escort',
});

/** Starts an escort record when the actor takes the rest of the way out (not for a lone adventurer). */
export function noteEscortRest({ state, actor }: AiCtx, condition: string): void {
  if (condition !== 'cond.cycle_blocked_leaving' || partyOnFloor(state, actor.floor).length < 2) return;
  if (actor.ai.memory.escort?.floor !== actor.floor) actor.ai.memory.escort = { floor: actor.floor, failed: 0 };
}

/**
 * Whether the hurt actor's escort is over, with nothing failed: nobody else is left alive, those on its floor cannot
 * reach it, or it has had the floor to itself for `ESCORT_APART_TURNS` (the stairs are taken one at a time).
 */
function escortGone(ctx: AiCtx, record: NonNullable<AiMemory['escort']>): boolean {
  const { state, actor } = ctx;
  if (others(ctx).length > 0) {
    delete record.apart;
    return false;
  }
  const elsewhere = state.party.some((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && e.floor !== actor.floor;
  });
  if (!elsewhere || partyOnFloor(state, actor.floor).length > 1) return true;
  record.apart ??= state.turn;
  return state.turn - record.apart >= ESCORT_APART_TURNS;
}

/**
 * The hurt member's own check before it decides. An escort it is on ends when there is nobody left to escort it
 * (`escortGone`), and fails when it starts to flee. One starts when its last
 * decision was to rest and everyone on the floor who can reach it is close, with a known way up, fewer than
 * `ESCORT_FAIL_LIMIT` failures on this floor. An escort carries over the stairs, with the floor's count started over.
 */
export function checkEscort(ctx: AiCtx): void {
  const { state, actor } = ctx;
  const record = escortOf(state, actor);
  if (record === null) return;
  const memory = actor.ai.memory;
  if (record.on === true) {
    // Across stairs the old foe no longer warrants another rest or a failed attempt here.
    if (memory.fleeCycle?.blocked === undefined) {
      if (memory.fleeing !== null || escortGone(ctx, record)) delete memory.escort;
      return;
    }
    if (escortGone(ctx, record)) {
      delete record.on;
      delete record.apart;
      return;
    }
    if (memory.fleeing === null) return;
    delete record.on;
    delete record.apart;
    record.failed++;
    return;
  }
  if (memory.fleeing !== null || record.failed >= ESCORT_FAIL_LIMIT || memory.intent?.action !== 'act.rest') return;
  const stairs = knownStairs(state, actor.floor, 'up');
  if (stairs === null || !reaches(ctx, stairs)) return;
  const party = others(ctx);
  const close = partyCohesionOf(actor).close;
  if (party.length > 0 && party.every((m) => gap(m.pos, actor.pos) <= close)) record.on = true;
}

/** Why `memory.escort` is malformed, or `null`. */
export function escortProblem(memory: AiMemory, turn: number): string | null {
  const escort = memory.escort;
  if (escort === undefined) return null;
  const sane =
    typeof escort.floor === 'string' &&
    Number.isSafeInteger(escort.failed) &&
    escort.failed >= 0 &&
    escort.failed <= ESCORT_FAIL_LIMIT &&
    (escort.on === undefined || escort.on === true) &&
    (escort.apart === undefined || (escort.on === true && Number.isSafeInteger(escort.apart) && escort.apart <= turn)) &&
    (escort.on === true || memory.fleeCycle !== undefined);
  return sane ? null : 'has invalid escort';
}

export const ESCORT_CONDITIONS: readonly ConditionDef[] = [COND_BEING_ESCORTED, COND_ALLY_STRANDED, COND_ESCORTING];
export const ESCORT_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_HEAD_OUT_ESCORTED, ACT_GO_BACK_FOR_ALLY, ACT_ESCORT_ALLY];
