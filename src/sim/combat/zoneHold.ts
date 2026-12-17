/**
 * Holding outside a damaging ground zone until it fades (ETH-328). Exploring and walking to the stairs never step from safe
 * ground onto a tile of a live, visible zone that still hurts (a Thornsower's Thornseed patch): the adventurer waits next to
 * it, because such zones are short. The wait is bounded (`ZONE_HOLD_MAX` decisions) for a zone that keeps being laid, then the
 * adventurer walks on. Status-only zones are left to ETH-323's tolerance; zones are read only where the party can see them.
 */
import type { Pos } from '../../core';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import { cachedPartyVisible } from '../perception';
import type { AiCtx, AiMemory, Resolved, RuleRef } from '../ai/types';
import type { ActorEntity, RunState } from '../state';
import { adjacentEnemies } from './rules';
import { zoneCovers, zoneHarmfulFor } from './zones';
import type { GroundZoneRecord } from './zones';
import { allHarmfulZonesAt, walksThroughZone, zoneStatusOnly } from './zoneAi';

/** Held decisions at one zone area, within `ZONE_HOLD_WINDOW` turns of each other, after which the adventurer walks through. */
export const ZONE_HOLD_MAX = 12;
/** Turns between held decisions after which the count starts over. */
export const ZONE_HOLD_WINDOW = 30;
/** Turns the adventurer walks through zones without holding after giving up the wait. */
export const ZONE_HOLD_OFF_TURNS = 40;

type Hold = NonNullable<NonNullable<AiMemory['zoneDodge']>['hold']>;

/** The zone hold count of `memory` as of `turn`: 0 once the window has passed. */
function heldSoFar(hold: Hold | undefined, turn: number): number {
  return hold === undefined || turn - hold.last > ZONE_HOLD_WINDOW ? 0 : hold.turns;
}

/** True while `actor` is in the middle of waiting for a zone to fade, so the stuck check must not count it (it is bounded by `ZONE_HOLD_MAX`). */
export function zoneHolding(state: RunState, actor: ActorEntity): boolean {
  const hold = actor.ai?.memory.zoneDodge?.hold;
  return hold !== undefined && hold.turns > 0 && state.turn - hold.last <= 2;
}

/** Live, visible zones at `to` that still hurt `actor` (damage, push, poison and the like: anything but a mild status), longest-lived first. */
function dangerousZonesAt(ctx: AiCtx, to: Pos): GroundZoneRecord[] {
  const { state, actor, cache } = ctx;
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return [];
  const { width } = getFloor(state, actor.floor).terrain;
  if (cachedPartyVisible(state, actor.floor, cache).cells[to.y * width + to.x] !== 1) return [];
  return list
    .filter((z) => z.floor === actor.floor && zoneHarmfulFor(z, actor) && !zoneStatusOnly(z) && !walksThroughZone(state, actor, z) && zoneCovers(state, z, to))
    .sort((a, b) => b.turnsLeft - a.turnsLeft || a.id - b.id);
}

/**
 * Turns `step` (an exploring or stairs-walking move) into a wait when it would step from safe ground onto a tile of a live,
 * visible zone that still hurts. Nothing for a party heading out, a fleeing or fighting adventurer, one already in such a
 * zone (`act.leave_zone` comes first) or after the wait gave up. The wait is counted by `noteHoldChoice` once chosen.
 */
export function zoneHold(ctx: AiCtx, step: Resolved | null): Resolved | null {
  if (step === null || step.request.id !== 'move') return null;
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || state.domains.run.leaving !== null || actor.ai.memory.fleeing !== null) return null;
  const { dir } = step.request;
  const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
  const zones = dangerousZonesAt(ctx, to);
  const longest = zones[0];
  if (longest === undefined) return null;
  if (allHarmfulZonesAt(state, actor).some((z) => !zoneStatusOnly(z)) || adjacentEnemies(state, actor).length > 0) return null;
  const unit = longest.turnsLeft === 1 ? 'turn' : 'turns';
  return {
    request: { id: 'wait' },
    detail: `waiting for the ${longest.name.replace(/^the /i, '')} to fade (${longest.turnsLeft} ${unit}); ${step.detail}`,
    zoneHold: { name: longest.name, owner: longest.owner, source: longest.source },
    ...(step.goal === undefined ? {} : { goal: step.goal }),
  };
}

/**
 * Bookkeeping after the engine picks a rule: counts the held decisions and, at `ZONE_HOLD_MAX`, ends the wait for
 * `ZONE_HOLD_OFF_TURNS` and says so in one `zoneHoldEnded` event (not a `stuck` event: nothing was dropped).
 */
export function noteHoldChoice(ctx: AiCtx, held: Resolved['zoneHold'], rule: RuleRef, emit: Emit): void {
  if (held === undefined) return;
  const { state, actor } = ctx;
  const memory = actor.ai.memory;
  const prev = memory.zoneDodge;
  const dodge = prev !== undefined && prev.floor === actor.floor ? prev : { floor: actor.floor, leaves: 0, since: state.turn };
  const turns = heldSoFar(dodge.hold, state.turn) + 1;
  const hold: Hold = { turns, last: state.turn };
  dodge.hold = hold;
  memory.zoneDodge = dodge;
  if (turns < ZONE_HOLD_MAX) return;
  hold.turns = 0;
  hold.off = state.turn + ZONE_HOLD_OFF_TURNS;
  hold.owner = held.owner;
  hold.source = held.source;
  const detail = `Waited ${ZONE_HOLD_MAX} turns for the ${held.name.replace(/^the /i, '')} to fade and it is still there: walking through it now (it is no longer dodged), not waiting for another ${ZONE_HOLD_OFF_TURNS} turns.`;
  emit({ type: 'zoneHoldEnded', actor: actor.id, rule: { ...rule }, zone: held.name, turns: ZONE_HOLD_MAX, detail, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/** What is wrong with `memory.zoneDodge.hold` at `turn`, or null (the engine invariant). */
export function zoneHoldProblem(memory: { zoneDodge?: AiMemory['zoneDodge'] }, turn: number): string | null {
  const h = memory.zoneDodge?.hold;
  if (h === undefined) return null;
  if (!Number.isSafeInteger(h.turns) || h.turns < 0 || h.turns >= ZONE_HOLD_MAX || !Number.isSafeInteger(h.last) || h.last > turn) return 'has invalid zoneDodge.hold';
  if (h.off !== undefined && (!Number.isSafeInteger(h.off) || h.off > turn + ZONE_HOLD_OFF_TURNS || !Number.isSafeInteger(h.owner) || typeof h.source !== 'string')) return 'has invalid zoneDodge.hold.off';
  return null;
}
