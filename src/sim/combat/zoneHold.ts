/**
 * Holding outside a damaging ground zone until it fades (ETH-328). Exploring and walking to the stairs never step from safe
 * ground onto a tile of a live, visible zone that still hurts (a Thornsower's Thornseed patch): the adventurer waits next to
 * it, because such zones are short. The wait is counted per blocked zone (`ZONE_HOLD_MAX` decisions on the same zones, for a
 * zone that keeps being re-laid), then the adventurer walks through exactly those zones. Status-only zones are left to
 * ETH-323's tolerance; zones are read only where the party can see them.
 *
 * `act.descend` also waits at a patch, so everything that walks via it (`cond.floor_overstayed`, ETH-322's floor net) does too;
 * that is deliberate (no walking through damage carelessly) and bounded by the same give-up.
 */
import type { Pos } from '../../core';
import { getFloor } from '../entities';
import type { Emit } from '../events';
import { cachedPartyVisible } from '../perception';
import type { AiCtx, AiMemory, Resolved, RuleRef } from '../ai/types';
import type { Entity, RunState } from '../state';
import { adjacentEnemies } from './rules';
import { zoneCovers, zoneHarmfulFor } from './zones';
import type { GroundZoneRecord } from './zones';
import { harmfulZonesAt, walksThroughZone, zoneStatusOnly } from './zoneAi';

/** Held decisions on the same zone(s), within `ZONE_HOLD_WINDOW` turns of each other, after which the adventurer walks through them. */
export const ZONE_HOLD_MAX = 12;
/** Turns between held decisions after which the count starts over. */
export const ZONE_HOLD_WINDOW = 30;
/** Turns the adventurer walks through the zones it gave up on, without holding for them. */
export const ZONE_HOLD_OFF_TURNS = 40;

type Hold = NonNullable<NonNullable<AiMemory['zoneDodge']>['hold']>;

/** The rule actions whose result `zoneHold` can turn into a wait (`act.floor_net` walks down with `act.descend`'s result, `act.visit_section` to a gate and behind it, `act.await_section` after an enemy in its way, `act.use_section_reward` to the reward). */
const HOLDING_ACTIONS: readonly string[] = ['act.explore', 'act.descend', 'act.floor_net', 'act.visit_section', 'act.await_section', 'act.use_section_reward'];

/** True while `entity`'s last decision was a wait for a zone to fade (an idle explore or descend: the stuck check leaves it alone, and it is bounded by `ZONE_HOLD_MAX`). */
export function zoneHolding(entity: Entity): boolean {
  const intent = entity.ai?.memory.intent;
  return intent?.idle === true && HOLDING_ACTIONS.includes(intent.action);
}

/** True if `entity`, or whoever it waits for (a few links down a corridor queue), is waiting for a zone to fade: the ones behind are not stuck either. */
export function zoneHoldAhead(state: RunState, entity: Entity, depth = 3): boolean {
  if (zoneHolding(entity)) return true;
  const waitingFor = entity.ai?.memory.waitingFor ?? null;
  if (waitingFor === null || depth <= 0) return false;
  const next = state.entities[waitingFor];
  return next?.actor !== undefined && next.actor.hp > 0 && zoneHoldAhead(state, next, depth - 1);
}

/** Live, visible zones at `to` that still hurt `actor` (damage, push, poison and the like: anything but a mild status) and that it has not given up on, longest-lived first. */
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
 * Turns `step` (an exploring or stairs-walking move or swap) into a wait when it would step from safe ground onto a tile of a
 * live, visible zone that still hurts and that the adventurer has not given up on. Nothing for a party heading out, a fleeing or
 * fighting adventurer, or one already standing in such a zone (`act.leave_zone` comes first). The wait is counted by
 * `noteHoldChoice` once chosen.
 */
export function zoneHold(ctx: AiCtx, step: Resolved | null): Resolved | null {
  if (step === null || (step.request.id !== 'move' && step.request.id !== 'swap')) return null;
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || state.domains.run.leaving !== null || actor.ai.memory.fleeing !== null) return null;
  const { dir } = step.request;
  const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
  const zones = dangerousZonesAt(ctx, to);
  const longest = zones[0];
  if (longest === undefined) return null;
  if (harmfulZonesAt(state, actor).some((z) => !zoneStatusOnly(z)) || adjacentEnemies(state, actor).length > 0) return null;
  const unit = longest.turnsLeft === 1 ? 'turn' : 'turns';
  return {
    request: { id: 'wait' },
    idle: true,
    detail: `waiting for the ${longest.name.replace(/^the /i, '')} to fade (${longest.turnsLeft} ${unit}); ${step.detail}`,
    zoneHold: {
      name: longest.name,
      ids: zones.map((z) => z.id).sort((a, b) => a - b),
      zones: zones.map((z) => ({ owner: z.owner, source: z.source })),
    },
    ...(step.goal === undefined ? {} : { goal: step.goal }),
  };
}

/**
 * Bookkeeping after the engine picks a rule: counts the held decisions on the same blocked zone(s) (a different or new zone, or
 * a quiet `ZONE_HOLD_WINDOW`, starts the count over) and, at `ZONE_HOLD_MAX`, gives up on every zone covering the blocked tile at once
 * for `ZONE_HOLD_OFF_TURNS` and says so in one `zoneHoldEnded` event (not a `stuck` event: nothing was dropped). An active give-up is kept.
 */
export function noteHoldChoice(ctx: AiCtx, held: Resolved['zoneHold'], rule: RuleRef, emit: Emit): void {
  if (held === undefined) return;
  const { state, actor } = ctx;
  const memory = actor.ai.memory;
  const prev = memory.zoneDodge;
  const dodge = prev !== undefined && prev.floor === actor.floor ? prev : { floor: actor.floor, leaves: 0, since: state.turn };
  const old = dodge.hold;
  const key = held.ids.join(',');
  const same = old !== undefined && old.key === key && state.turn - old.last <= ZONE_HOLD_WINDOW;
  const hold: Hold = { turns: (same ? old.turns : 0) + 1, last: state.turn, key };
  if (old?.through !== undefined && old.through.until > state.turn) hold.through = old.through;
  dodge.hold = hold;
  memory.zoneDodge = dodge;
  if (hold.turns < ZONE_HOLD_MAX) return;
  hold.turns = 0;
  const kept = hold.through?.zones ?? [];
  hold.through = { until: state.turn + ZONE_HOLD_OFF_TURNS, zones: [...kept, ...held.zones.filter((z) => !kept.some((k) => k.owner === z.owner && k.source === z.source))] };
  const detail = `Waited ${ZONE_HOLD_MAX} times for the ${held.name.replace(/^the /i, '')} to fade and it is still there: walking through it now (it is no longer dodged), not waiting for it for another ${ZONE_HOLD_OFF_TURNS} turns.`;
  emit({ type: 'zoneHoldEnded', actor: actor.id, rule: { ...rule }, zone: held.name, turns: ZONE_HOLD_MAX, detail, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/** What is wrong with `memory.zoneDodge.hold` at `turn`, or null (the engine invariant). */
export function zoneHoldProblem(memory: { zoneDodge?: AiMemory['zoneDodge'] }, turn: number): string | null {
  const h = memory.zoneDodge?.hold;
  if (h === undefined) return null;
  if (!Number.isSafeInteger(h.turns) || h.turns < 0 || h.turns >= ZONE_HOLD_MAX || !Number.isSafeInteger(h.last) || h.last > turn || typeof h.key !== 'string') return 'has invalid zoneDodge.hold';
  const t = h.through;
  if (t !== undefined && (!Number.isSafeInteger(t.until) || t.until > turn + ZONE_HOLD_OFF_TURNS || !t.zones.every((z) => Number.isSafeInteger(z.owner) && typeof z.source === 'string'))) return 'has invalid zoneDodge.hold.through';
  return null;
}
