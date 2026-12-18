/**
 * Going for a zone's owner (ETH-323). Once an adventurer has stopped dodging a damage-free harmful ground zone (a Thurifer's
 * censer smoke, see `zoneAi.ts`), the foe that laid it becomes a priority target: `cond.zone_owner_in_sight` ->
 * `act.hunt_zone_owner`, a baseline rule after `act.attack_adjacent`. The owner comes from the zone record, never from a
 * monster id, and only a foe the party can see and a zone it can see count (no hidden-state peeking).
 */
import { STATUSES } from '../../content';
import type { ItemDef } from '../../content';
import { statusWouldLand } from '../abilities/useWhen';
import { bestItemByTag, requestOf } from '../ai/abilities';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { engageDistance, tacticsOf } from '../ai/tactics';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, AiMemory, ConditionDef, Resolved, RuleActionDef, RuleRef } from '../ai/types';
import type { Emit } from '../events';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { cachedPartyVisible } from '../perception';
import type { ActorEntity } from '../state';
import { getFloor } from '../entities';
import { disablingStatus, immobilizingStatus } from '../stats/statuses';
import { distance, fleeingNow, visibleEnemies } from './rules';
import { wieldedRanged } from './shoot';
import { cachedZoneTiles, zoneCovers, zoneHarmfulFor } from './zones';
import { toleratesZones, zoneStatusOnly } from './zoneAi';

/** Decisions spent pursuing a zone's owner (walking, using supplies, or held up on the way) without reaching it before the chase gives up. */
export const ZONE_HUNT_TURNS = 30;
/** Turns the chase stays off after giving up. */
export const ZONE_HUNT_MEMORY = 200;
/** A Range pick with an `engage` distance above this (Back line, Keep away) keeps its distance instead of chasing. */
const HUNT_MAX_ENGAGE = 2;
/** Roles that do their own work and never chase: tolerance alone applies to them. */
const NO_HUNT_ROLES: readonly string[] = ['tactic.healer', 'tactic.scout'];

/**
 * The visible foe that laid a damage-free harmful zone `actor` is no longer dodging, or null. Zones count when they cover the
 * actor or the party can see one of their tiles; the one under the actor comes first, then the nearest. Nothing when the actor
 * is not tolerating such zones, the run is heading out, the chase gave up (`huntOff`), the actor keeps its distance (Back line,
 * Keep away, Healer, Scout) or wields a ranged weapon (the shoot rule handles the foe).
 */
export function zoneOwnerInSight(ctx: AiCtx): ActorEntity | null {
  const { state, actor, cache } = ctx;
  if (actor.actor.faction !== 'party' || state.domains.run.leaving !== null) return null;
  if (!toleratesZones(state, actor)) return null;
  const dodge = actor.ai.memory.zoneDodge;
  if (dodge?.huntOff !== undefined && dodge.huntOff > state.turn) return null;
  const list = state.domains.combat.zones;
  if (list === undefined || list.length === 0) return null;
  if (engageDistance(ctx) > HUNT_MAX_ENGAGE || NO_HUNT_ROLES.includes(tacticsOf(ctx).role.id)) return null;
  if (wieldedRanged(actor) !== null) return null;
  const foes = visibleEnemies(state, actor, cache);
  if (foes.length === 0) return null;
  const visible = cachedPartyVisible(state, actor.floor, cache);
  const { width } = getFloor(state, actor.floor).terrain;
  const candidates: { dist: number; under: number; owner: ActorEntity }[] = [];
  for (const z of list) {
    if (z.floor !== actor.floor || !zoneHarmfulFor(z, actor) || !zoneStatusOnly(z)) continue;
    const owner = foes.find((f) => f.id === z.owner);
    if (owner === undefined) continue;
    const under = zoneCovers(state, z, actor.pos);
    if (!under && !cachedZoneTiles(state, actor.floor, z.pos, z.radius, cache).some((t) => visible.cells[t.y * width + t.x] === 1)) continue;
    candidates.push({ dist: distance(owner.pos, actor.pos), under: under ? 0 : 1, owner });
  }
  candidates.sort((a, b) => a.under - b.under || a.dist - b.dist || a.owner.id - b.owner.id);
  return candidates[0]?.owner ?? null;
}

/** True while the adventurer has stopped dodging a damage-free harmful zone and the foe that laid it is in sight. */
export const COND_ZONE_OWNER_IN_SIGHT = defineCondition({
  id: 'cond.zone_owner_in_sight',
  name: 'Zone owner in sight',
  description:
    'True when the adventurer has stopped dodging a damage-free harmful ground zone (smoke, mist), the foe that laid it is in sight, and the zone covers ' +
    'the adventurer or can be seen. Not true for a Back line or Keep away adventurer, a Healer or Scout, one with a ranged weapon, or while the party heads out.',
  parse: noParams,
  evaluate(ctx) {
    const owner = zoneOwnerInSight(ctx);
    return owner === null ? { ok: false, detail: '' } : { ok: true, detail: `${nameOf(owner)} laid the zone` };
  },
  describe: () => 'the foe whose smoke or mist I walk through is in sight',
});

function changesSpeed(statusId: string, slows: boolean): boolean {
  return (STATUSES.get(statusId).bundle.modifiers ?? []).some((m) => m.stat === 'speed' && m.op === 'mul' && (slows ? m.value < 1 : m.value > 1));
}

/** A known supply can buy time if it adds a speed status that the recipient does not already hold. */
function addsSpeedStatus(target: ActorEntity, def: ItemDef, slows: boolean): boolean {
  return (def.bundle?.effects ?? []).some((effect) => {
    if (effect.kind !== 'applyStatus' || (effect.to === 'other') !== slows || !statusWouldLand(target, effect.status)) return false;
    return changesSpeed(effect.status, slows);
  });
}

/** Slow the owner first, then hasten the pursuer, using only known, usable pack items. */
function pursuitSupply(ctx: AiCtx, owner: ActorEntity): Resolved | null {
  // Use the closing window while the foe is visibly impaired; a second preparation would spend it.
  if (disablingStatus(owner) !== null || immobilizingStatus(owner) !== null || owner.stats?.statuses.some((s) => changesSpeed(s.status, true))) return null;
  const slow = bestItemByTag(ctx, 'control', owner, (_item, def) => addsSpeedStatus(owner, def, true));
  if (slow !== null) return { request: requestOf(slow, owner), detail: `slowing ${nameOf(owner)} with ${slow.reason} to catch it`, goal: owner.pos };
  const haste = bestItemByTag(ctx, 'buff', undefined, (_item, def) => addsSpeedStatus(ctx.actor, def, false));
  return haste === null ? null : { request: requestOf(haste), detail: `speeding up with ${haste.reason} to catch ${nameOf(owner)}`, goal: owner.pos };
}

/** Go for the foe whose zone has been tolerated: walk up to it (a fight in reach comes first, as the rule sits after `act.attack_adjacent`). */
export const ACT_HUNT_ZONE_OWNER = defineRuleAction({
  id: 'act.hunt_zone_owner',
  name: 'Go for the zone owner',
  description:
    'Once the adventurer has stopped dodging a damage-free harmful ground zone (a Thurifer and its censer smoke), walk up to the foe that laid it ' +
    '(the owner of the zone under them, else the nearest in sight) and strike it. At least 3 tiles away, first use a known supply that slows the owner, else one that hastens the pursuer, while the owner is free to retreat and the effect is not active. Close in while the foe is already slowed, held or stunned. Fighting a foe in reach comes first. Back line and Keep away adventurers, ' +
    `Healers, Scouts and ranged weapon users do not chase. Gives up after ${ZONE_HUNT_TURNS} decisions without reaching it (walking, using supplies or held up), for ${ZONE_HUNT_MEMORY} turns.`,
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { actor } = ctx;
    const owner = zoneOwnerInSight(ctx);
    if (owner === null || distance(owner.pos, actor.pos) <= 1 || immobilizingStatus(actor) !== null) return null;
    const paths = aiPathGrid(ctx);
    const map = buildGoalMap(paths, [owner.pos]);
    if (map.get(actor.pos.x, actor.pos.y) === UNREACHABLE) return null;
    const pursuit = followMap(ctx, paths, map, `going for ${nameOf(owner)}: its smoke`);
    if (pursuit?.request.id === 'move' && distance(owner.pos, actor.pos) >= 3 && !fleeingNow(ctx.state, actor)) return pursuitSupply(ctx, owner) ?? pursuit;
    return pursuit;
  },
  describe: () => 'go for the foe whose smoke I walk through',
});

/**
 * Bookkeeping after the engine picks a rule: counts the decisions of `act.hunt_zone_owner` (moves, supplies and waits alike) and gives
 * the chase up at `ZONE_HUNT_TURNS`, saying so in one `stuck` event. Striking a foe in reach resets the count.
 */
export function noteHuntChoice(ctx: AiCtx, action: string, requestId: string, rule: RuleRef, emit: Emit): void {
  const { state, actor } = ctx;
  const dodge = actor.ai.memory.zoneDodge;
  if (dodge === undefined) return;
  if (requestId === 'attack') {
    delete dodge.hunt;
    return;
  }
  if (action !== 'act.hunt_zone_owner') return;
  dodge.hunt = (dodge.hunt ?? 0) + 1;
  if (dodge.hunt < ZONE_HUNT_TURNS) return;
  delete dodge.hunt;
  dodge.huntOff = state.turn + ZONE_HUNT_MEMORY;
  const detail = `Went for the foe whose zone I walk through for ${ZONE_HUNT_TURNS} turns without reaching it. Giving up the chase for ${ZONE_HUNT_MEMORY} turns.`;
  emit({ type: 'stuck', actor: actor.id, rule: { ...rule }, action, turns: ZONE_HUNT_TURNS, detail, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/** What is wrong with the hunt fields of `memory.zoneDodge` at `turn`, or null (the engine invariant). */
export function zoneHuntProblem(memory: { zoneDodge?: AiMemory['zoneDodge'] }, turn: number): string | null {
  const d = memory.zoneDodge;
  if (d === undefined) return null;
  if (d.hunt !== undefined && (!Number.isSafeInteger(d.hunt) || d.hunt < 0 || d.hunt >= ZONE_HUNT_TURNS)) return 'has invalid zoneDodge.hunt';
  if (d.huntOff !== undefined && (!Number.isSafeInteger(d.huntOff) || d.huntOff > turn + ZONE_HUNT_MEMORY)) return 'has invalid zoneDodge.huntOff';
  return null;
}

export const ZONE_HUNT_CONDITIONS: readonly ConditionDef[] = [COND_ZONE_OWNER_IN_SIGHT];
export const ZONE_HUNT_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_HUNT_ZONE_OWNER];
