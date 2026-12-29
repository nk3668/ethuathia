/**
 * Timed statuses (buffs and debuffs). A status is a content def (`STATUSES`) carrying a bundle;
 * an actor holds active ones in `stats.statuses` with the turns left and a potency.
 *
 * - **Applying** follows the def's `stacking` rule within its group (see `StatusStacking`).
 * - **Ticking:** at the end of each of the holder's turns every status loses a turn, and one at 0
 *   expires with a `statusExpired` event. A status applied during the holder's own action counts
 *   that turn, so a 3-turn potion lasts the rest of that turn and the next two.
 * - **Triggers** in a status's bundle fire like any bundle's (`trigger.turn_start` each turn).
 * - **Until spent** (`StatusDef.untilSpent`, ETH-306): a shield with no turns (`remaining` 0). Only
 *   `grantLastingShield` puts it on, and only damage takes it off.
 */
import { DEFAULT_MAX_STACKS, MONSTERS, STATUSES, statusGroup, statusResistMode } from '../../content';
import { Rng } from '../../core';
import type { EventNames } from '../combat';
import { namesOf } from '../combat/overlay';
import type { Emit } from '../events';
import type { Entity, EntityId, RunState } from '../state';
import { registerInvariant } from '../invariants';
import { partyVisible } from '../perception';
import { getFloor } from '../entities';
import { clampVitals, newStatsPart, statValue } from './getStat';
import type { ActiveStatus, StatsPart, StatusSource, StatusView } from './types';

/** How an application landed: a new status, or merged into one of its group per its stacking rule. */
export type StatusApplyMode = 'new' | 'refreshed' | 'extended' | 'stacked';

/** The entity's stats part, created empty if it has none. */
export function ensureStats(entity: Entity): StatsPart {
  entity.stats ??= newStatsPart();
  return entity.stats;
}

/**
 * How many of `turns` a holder with `resist` percent status resistance (ETH-081, the
 * `statusResist` stat, from Grit) shrugs off: `turns × resist / 100`, rounded, leaving at least
 * one turn. Deterministic, so resisting draws nothing from the RNG.
 */
export function resistedTurns(turns: number, resist: number): number {
  if (resist <= 0 || turns <= 1) return 0;
  return Math.min(turns - 1, Math.round((turns * resist) / 100));
}

/**
 * Helpful statuses on unseen creatures stay quiet (ETH-139). Hobbled also stays quiet there,
 * since a Thurifer recovering from its swing could otherwise announce its position (ETH-331).
 */
function unseenStatus(state: RunState, entity: Entity, statusId: string, recovery = false): boolean {
  if (state.party.includes(entity.id) || !STATUSES.has(statusId) || (STATUSES.get(statusId).harmful && !recovery)) return false;
  return !inSight(state, entity);
}

export function inSight(state: RunState, entity: Entity): boolean {
  const { width } = getFloor(state, entity.floor).terrain;
  return partyVisible(state, entity.floor, entity.groveKeeper !== undefined).cells[entity.pos.y * width + entity.pos.x] === 1;
}

/** What a status or actor line needs to name a monster or keeper (ETH-414, ETH-391): nothing for one out of sight, so the event gives nothing away. */
export function monsterActorFields(state: RunState, entity: Entity, unseen = false): { actorDef?: string; names?: EventNames } {
  if (unseen || (!MONSTERS.has(entity.def) && entity.groveKeeper === undefined) || !inSight(state, entity)) return {};
  return { actorDef: entity.def, ...namesOf(entity) };
}

/** Whether a non-party actor is out of the party's sight, so events naming it stay quiet. */
function isUnseenNonParty(state: RunState, entity: Entity): boolean {
  return !state.party.includes(entity.id) && !inSight(state, entity);
}

/**
 * Applies status `statusId` to `entity` for `turns` of its turns at `potency`, following the
 * def's stacking rule, and emits `statusApplied`. A harmful status checks the holder's
 * `statusResist` unless `resistible` is false (a run's starting statuses): `'shorten'` cuts turns
 * via `resistedTurns`, while `'avoid'` draws on `state.rng.combat` against `statusResist`% to
 * shrug the status off whole (`statusResisted` without `by`). `by` is whoever inflicted it, if
 * someone else did; a merged status takes the latest applier (ETH-075). Does nothing to an entity
 * without a living actor part, and returns whether it applied. Throws on an unknown status id or
 * bad numbers.
 */
export function applyStatus(
  state: RunState,
  entity: Entity,
  statusId: string,
  turns: number,
  emit: Emit,
  potency = 1,
  resistible = true,
  /** Who inflicted it: an entity, or the source a death-left ground names (ETH-414). */
  by?: Entity | StatusSource,
  shieldAmount?: number,
  /** Skip the `statusApplied` line when the status merged into one already active as a plain refresh (ETH-139). */
  quietRefresh = false,
  /** What inflicts it is out of the party's sight (`EffectCtx.visible`): the line stays out of the log. */
  unseen = false,
): boolean {
  const def = STATUSES.get(statusId);
  if (def.untilSpent === true) throw new Error(`Status "${statusId}" lasts until spent: use grantLastingShield`);
  if (!Number.isInteger(turns) || turns <= 0) throw new Error(`Status "${statusId}" needs whole turns above 0, got ${turns}`);
  if (!Number.isFinite(potency) || potency <= 0) throw new Error(`Status "${statusId}" needs a potency above 0, got ${potency}`);
  const shield = def.shield === true ? (shieldAmount ?? Math.max(1, Math.round(potency))) : undefined;
  if (shield !== undefined && (!Number.isInteger(shield) || shield <= 0)) {
    throw new Error(`Shield status "${statusId}" needs whole shield above 0, got ${shield}`);
  }
  if (entity.actor === undefined || entity.actor.hp <= 0) return false;
  if (entity.groveKeeper !== undefined && def.harmful && by !== undefined) {
    const responsible = 'shover' in by && by.shover !== undefined ? by.shover : by.id;
    if (state.party.includes(responsible) || state.entities[responsible]?.actor?.faction === 'party') return false;
  }

  // A status the holder is protected from (a stun right after a stun, ETH-195): nothing lands, and the log says why.
  const blocker = (def.blockedBy ?? []).find((id) => (entity.stats?.statuses ?? []).some((s) => s.status === id));
  if (blocker !== undefined) {
    emit({
      type: 'statusResisted',
      actor: entity.id,
      status: statusId,
      by: blocker,
      ...(unseen ? { visible: false as const } : {}),
      ...monsterActorFields(state, entity, unseen),
    });
    return false;
  }

  let resisted = 0;
  if (def.harmful && resistible) {
    const resist = statValue(state, entity, 'statusResist');
    if (statusResistMode(def) === 'avoid') {
      // Guard on resist > 0 so 0%-resist targets draw nothing from the combat stream.
      if (resist > 0 && new Rng(state.rng.combat).chance(resist / 100)) {
        emit({
          type: 'statusResisted',
          actor: entity.id,
          status: statusId,
          chance: resist,
          ...(unseen ? { visible: false as const } : {}),
          ...monsterActorFields(state, entity, unseen),
        });
        return false;
      }
    } else {
      resisted = resistedTurns(turns, resist);
      turns -= resisted;
    }
  }

  const statuses = ensureStats(entity).statuses;
  const group = statusGroup(def);
  const same = statuses.filter((s) => statusGroup(STATUSES.get(s.status)) === group);
  const ground = by !== undefined && 'ground' in by ? by.ground : undefined;
  const trap = by !== undefined && 'trap' in by ? by.trap : undefined;
  const shover = by !== undefined && 'shover' in by ? by.shover : undefined;
  const source = by === undefined || by.id === entity.id ? undefined : { id: by.id, def: by.def, ...(ground === undefined ? {} : { ground }), ...(trap === undefined ? {} : { trap }), ...(shover === undefined ? {} : { shover }) };
  const effectivePotency = shield === undefined ? potency : 1;
  const fresh: ActiveStatus = {
    status: statusId,
    remaining: turns,
    potency: effectivePotency,
    ...(shield === undefined ? {} : { shield }),
    ...(source === undefined ? {} : { by: source }),
  };
  let mode: StatusApplyMode;
  let result: ActiveStatus;

  const first = same[0];
  if (first === undefined) {
    statuses.push(fresh);
    mode = 'new';
    result = fresh;
  } else if (def.stacking === 'stack') {
    if (same.length < (def.maxStacks ?? DEFAULT_MAX_STACKS)) {
      statuses.push(fresh);
    } else {
      // Full: the instance with the fewest turns left (the first such) makes way.
      const weakest = same.reduce((a, b) => (b.remaining < a.remaining ? b : a));
      statuses[statuses.indexOf(weakest)] = fresh;
    }
    mode = 'stacked';
    result = fresh;
  } else {
    first.remaining = def.stacking === 'extend' ? first.remaining + turns : Math.max(first.remaining, turns);
    if (shield !== undefined) {
      if (shield > (first.shield ?? 0)) {
        first.shield = shield;
        first.status = statusId;
      }
    } else if (effectivePotency > first.potency) {
      first.potency = effectivePotency;
      first.status = statusId;
    }
    if (source === undefined) delete first.by;
    else first.by = source;
    mode = def.stacking === 'extend' ? 'extended' : 'refreshed';
    result = first;
  }

  // Explicit self-ownership is needed for statuses that contribute HP changes.
  const resultingDef = result.status === statusId ? def : STATUSES.get(result.status);
  if (by?.id === entity.id && resultingDef.bundle.triggers?.some(
    (trigger) => trigger.effects.some((effect) => effect.kind === 'heal' || effect.kind === 'damage'),
  ) === true) {
    result.selfApplied = true;
  } else {
    delete result.selfApplied;
  }

  if (!(quietRefresh && mode === 'refreshed')) emit({
    type: 'statusApplied',
    actor: entity.id,
    status: result.status,
    turns: result.remaining,
    potency: result.potency,
    mode,
    ...(resisted > 0 ? { resisted } : {}),
    ...(def.harmful && by?.id === entity.id ? { selfApplied: true as const } : {}),
    ...(result.shield === undefined ? {} : { shield: result.shield }),
    ...(unseen || unseenStatus(state, entity, result.status, def.harmful && by?.id === entity.id) ? { visible: false as const } : {}),
    ...monsterActorFields(state, entity, unseen),
  });
  clampVitals(state, entity);
  return true;
}

/** True for a status with no duration (`StatusDef.untilSpent`). */
function isLasting(statusId: string): boolean {
  return STATUSES.has(statusId) && STATUSES.get(statusId).untilSpent === true;
}

/**
 * Puts a shield of `amount` that lasts until spent on `entity` (the Bell ward, ETH-306). One already
 * held is left as it is: nothing renews it. Returns whether it was put on.
 */
export function grantLastingShield(state: RunState, entity: Entity, statusId: string, amount: number, emit: Emit): boolean {
  if (!isLasting(statusId)) throw new Error(`Status "${statusId}" does not last until spent`);
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`Shield status "${statusId}" needs whole shield above 0, got ${amount}`);
  if (entity.actor === undefined || entity.actor.hp <= 0) return false;
  const statuses = ensureStats(entity).statuses;
  if (statuses.some((s) => s.status === statusId)) return false;
  statuses.push({ status: statusId, remaining: 0, potency: 1, shield: amount });
  emit({ type: 'statusApplied', actor: entity.id, status: statusId, turns: 0, potency: 1, mode: 'new', shield: amount });
  clampVitals(state, entity);
  return true;
}

/** What is left of `entity`'s shields that last until spent. */
export function lastingShield(entity: Entity): number {
  return (entity.stats?.statuses ?? []).reduce((sum, s) => (isLasting(s.status) ? sum + (s.shield ?? 0) : sum), 0);
}

/**
 * Absorbs up to `incoming` damage across any active `shield` statuses (`status.warded`, ETH-199):
 * those that run out by themselves first, then those that last until spent, emitting `shieldAbsorbed` for each shield hit and removing shields whose pool reaches 0. Returns
 * the total damage absorbed.
 */
export function absorbShield(
  entity: Entity,
  incoming: number,
  emit: Emit,
  source: string,
  unseen = false,
  actorFields?: { actorDef?: string; names?: EventNames },
): number {
  if (incoming <= 0 || entity.stats === undefined || entity.stats.statuses.length === 0) return 0;
  let left = incoming;
  let absorbedTotal = 0;
  const depleted: ActiveStatus[] = [];
  const shields = [...entity.stats.statuses].sort((a, b) => Number(isLasting(a.status)) - Number(isLasting(b.status)));
  for (const s of shields) {
    if (left <= 0) break;
    if (STATUSES.get(s.status).shield !== true || (s.shield ?? 0) <= 0) continue;
    const pool = s.shield as number;
    const absorbed = Math.min(left, pool);
    const remaining = pool - absorbed;
    s.shield = remaining;
    left -= absorbed;
    absorbedTotal += absorbed;
    if (remaining <= 0) depleted.push(s);
    emit({
      type: 'shieldAbsorbed',
      actor: entity.id,
      status: s.status,
      amount: absorbed,
      remaining,
      source,
      ...(unseen ? { visible: false as const } : actorFields),
    });
  }
  if (depleted.length > 0) {
    entity.stats.statuses = entity.stats.statuses.filter((s) => !depleted.includes(s));
  }
  return absorbedTotal;
}

/**
 * Removes every active status of `statusId`'s group from `entity` (a cure), emitting
 * `statusRemoved` for each. Returns how many were removed.
 */
export function removeStatus(state: RunState, entity: Entity, statusId: string, emit: Emit): number {
  const stats = entity.stats;
  if (stats === undefined) return 0;
  const group = statusGroup(STATUSES.get(statusId));
  const removed = stats.statuses.filter((s) => statusGroup(STATUSES.get(s.status)) === group && !isLasting(s.status));
  if (removed.length === 0) return 0;
  stats.statuses = stats.statuses.filter((s) => !removed.includes(s));
  const unseen = isUnseenNonParty(state, entity);
  const actorFields = unseen ? { visible: false as const } : monsterActorFields(state, entity);
  for (const s of removed) emit({ type: 'statusRemoved', actor: entity.id, status: s.status, ...actorFields });
  clampVitals(state, entity);
  return removed.length;
}

/**
 * Removes up to `max` (default all) of `entity`'s active statuses that `pick` accepts, oldest first
 * (the `removeStatus` effect, ETH-218), emitting `statusRemoved` with `source` for each. Returns how
 * many went.
 */
export function removeStatusesWhere(
  state: RunState,
  entity: Entity,
  pick: (statusId: string) => boolean,
  max: number | undefined,
  emit: Emit,
  source: string,
): number {
  const stats = entity.stats;
  if (stats === undefined) return 0;
  const removed = stats.statuses.filter((s) => STATUSES.has(s.status) && !isLasting(s.status) && pick(s.status)).slice(0, max ?? stats.statuses.length);
  if (removed.length === 0) return 0;
  stats.statuses = stats.statuses.filter((s) => !removed.includes(s));
  const unseen = isUnseenNonParty(state, entity);
  const actorFields = unseen ? { visible: false as const } : monsterActorFields(state, entity);
  for (const s of removed) emit({ type: 'statusRemoved', actor: entity.id, status: s.status, source, ...actorFields });
  clampVitals(state, entity);
  return removed.length;
}

/**
 * Expires any active status on `entity` marked `clearOnFloorChange` (e.g. Frail after Call Back,
 * ETH-173), emitting `statusExpired` and clamping vitals.
 */
export function clearFloorChangeStatuses(state: RunState, entity: Entity, emit: Emit): void {
  const stats = entity.stats;
  if (stats === undefined || stats.statuses.length === 0) return;
  const cleared = stats.statuses.filter((s) => STATUSES.has(s.status) && STATUSES.get(s.status).clearOnFloorChange === true);
  if (cleared.length === 0) return;
  stats.statuses = stats.statuses.filter((s) => !cleared.includes(s));
  for (const s of cleared) {
    const unseen = unseenStatus(state, entity, s.status);
    emit({ type: 'statusExpired', actor: entity.id, status: s.status, ...(unseen ? { visible: false as const } : {}), ...monsterActorFields(state, entity, unseen) });
  }
  clampVitals(state, entity);
}

/**
 * One turn passes for `entity`'s statuses: each loses a turn, and those at 0 expire with a
 * `statusExpired` event, in the order they were applied.
 */
export function tickStatuses(state: RunState, entity: Entity, emit: Emit): void {
  const stats = entity.stats;
  if (stats === undefined || stats.statuses.length === 0) return;
  const expired: ActiveStatus[] = [];
  for (const s of stats.statuses) {
    if (isLasting(s.status)) continue;
    s.remaining--;
    if (s.remaining <= 0) expired.push(s);
  }
  if (expired.length === 0) return;
  stats.statuses = stats.statuses.filter((s) => !expired.includes(s));
  for (const s of expired) {
    // The censer's self-inflicted Hobbled has no external inflicter. It can expire after the caster retreats out of sight.
    // Likewise the Drowsy of a spore bed (ETH-325) and the Burning of a fire vent (ETH-438), which nobody inflicted:
    // their end must not name a monster out of sight.
    const recovery = (s.status === 'status.hobbled' || s.status === 'status.drowsy' || s.status === 'status.burning') && s.by === undefined;
    const unseen = unseenStatus(state, entity, s.status, recovery);
    emit({ type: 'statusExpired', actor: entity.id, status: s.status, ...(unseen ? { visible: false as const } : {}), ...monsterActorFields(state, entity, unseen) });
  }
  // A status that leaves something behind (a stun's brief immunity, ETH-195).
  for (const s of expired) {
    const next = STATUSES.get(s.status).then;
    if (next !== undefined) applyStatus(state, entity, next.status, next.turns, emit, 1, false);
  }
  clampVitals(state, entity);
}

/** True while `entity` holds a status that makes it lose its turns (stun, ETH-195). Returns that status's id, or `null`. */
export function disablingStatus(entity: Entity): string | null {
  for (const s of entity.stats?.statuses ?? []) if (STATUSES.get(s.status).disables === true) return s.status;
  return null;
}

/** True while `entity` holds a status that blocks movement (`status.rooted`, ETH-199). Returns that status's id, or `null`. */
export function immobilizingStatus(entity: Entity): string | null {
  for (const s of entity.stats?.statuses ?? []) if (STATUSES.get(s.status).immobilizes === true) return s.status;
  return null;
}

/** True while `entity` holds a status that blocks abilities and monster powers (`status.silenced`, ETH-199). Returns that status's id, or `null`. */
export function silencingStatus(entity: Entity): string | null {
  for (const s of entity.stats?.statuses ?? []) if (STATUSES.get(s.status).disables === 'abilities') return s.status;
  return null;
}

/** Returns the guard's entity id when `entity` holds a `guards` status (`status.guarded`, ETH-199), or `null`. */
export function guardingSource(entity: Entity): EntityId | null {
  for (const s of entity.stats?.statuses ?? []) {
    if (STATUSES.get(s.status).guards === true && s.by !== undefined) return s.by.id;
  }
  return null;
}

/** Plain-data snapshot views of `entity`'s active statuses (ETH-057, ETH-199). */
export function statusViews(entity: Entity): StatusView[] {
  return (entity.stats?.statuses ?? []).map((s) => ({
    status: s.status,
    remaining: s.remaining,
    potency: s.potency,
    ...(s.shield === undefined ? {} : { shield: s.shield }),
  }));
}

/**
 * A status's inflicter (ETH-075) is someone else: a positive entity id with a def. The entity may
 * be gone (a slain monster's poison outlives it), so only the shape is checked.
 */
registerInvariant('stats.statusSources', (state) =>
  Object.values(state.entities).flatMap((entity) =>
    (entity.stats?.statuses ?? []).flatMap((s) => {
      if (s.selfApplied !== undefined && (s.selfApplied !== true || s.by !== undefined)) {
        return [`entity ${entity.id} has invalid self-application for status "${s.status}"`];
      }
      if (s.by === undefined) return [];
      if (!Number.isSafeInteger(s.by.id) || s.by.id <= 0 || typeof s.by.def !== 'string' || s.by.def === '') {
        return [`entity ${entity.id} has status "${s.status}" inflicted by ${JSON.stringify(s.by)}`];
      }
      return s.by.id === entity.id ? [`entity ${entity.id} inflicted status "${s.status}" on itself`] : [];
    }),
  ),
);
