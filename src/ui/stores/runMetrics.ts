import { STATUSES } from '../../content';
import type { EntityId, SimEvent } from '../../sim';

export interface ActorMetrics {
  damageDealt: number;
  weaponDamage: number;
  abilityDamage: number;
  healingDone: number;
  wardMitigated: number;
  hitsGuarded: number;
  controlLanded: number;
  debuffsLanded: number;
  kills: number;
  damageTaken: number;
  abilityCasts: Readonly<Record<string, number>>;
}

export interface LastActorAction {
  turn: number;
  actor: EntityId;
  source: string;
  kind: 'ability' | 'weapon' | 'item';
  /** Explicit target ids when known; `null` when unscoped (e.g. `used`). */
  targets: readonly EntityId[] | null;
}

export interface RunMetrics {
  partyIds: readonly EntityId[];
  byActor: Readonly<Record<EntityId, ActorMetrics>>;
  totalKills: number;
  totalDamageDealt: number;
  totalHealingDone: number;
  unattributedDamage: number;
  unattributedHealing: number;
  lastAction: LastActorAction | null;
}

export const EMPTY_ACTOR_METRICS: ActorMetrics = {
  damageDealt: 0,
  weaponDamage: 0,
  abilityDamage: 0,
  healingDone: 0,
  wardMitigated: 0,
  hitsGuarded: 0,
  controlLanded: 0,
  debuffsLanded: 0,
  kills: 0,
  damageTaken: 0,
  abilityCasts: {},
};

export const EMPTY_RUN_METRICS: RunMetrics = {
  partyIds: [],
  byActor: {},
  totalKills: 0,
  totalDamageDealt: 0,
  totalHealingDone: 0,
  unattributedDamage: 0,
  unattributedHealing: 0,
  lastAction: null,
};

function isControlStatus(statusId: string): boolean {
  if (!STATUSES.has(statusId)) return false;
  const def = STATUSES.get(statusId);
  return def.disables !== undefined || def.immobilizes === true || def.behavior !== undefined;
}

function isHarmfulStatus(statusId: string): boolean {
  return STATUSES.has(statusId) && STATUSES.get(statusId).harmful;
}

/**
 * Incrementally folds `incoming` sim events into `prev` so live "This Run" metrics never drop
 * when `simStore.events` rolls past `EVENT_BUFFER_SIZE`.
 */
export function tallyRunMetrics(
  prev: RunMetrics,
  incoming: readonly SimEvent[],
  snapshotPartyIds?: readonly EntityId[],
): RunMetrics {
  if (incoming.length === 0) return prev;

  const partySet = new Set<EntityId>(prev.partyIds);
  if (snapshotPartyIds !== undefined) {
    for (const id of snapshotPartyIds) partySet.add(id);
  }
  for (const e of incoming) {
    if (e.type === 'runStarted') {
      for (const member of e.party) partySet.add(member.actor);
    }
  }

  let changed = partySet.size !== prev.partyIds.length;
  const byActor: Record<EntityId, ActorMetrics> = { ...prev.byActor };
  let totalKills = prev.totalKills;
  let totalDamageDealt = prev.totalDamageDealt;
  let totalHealingDone = prev.totalHealingDone;
  let unattributedDamage = prev.unattributedDamage;
  let unattributedHealing = prev.unattributedHealing;
  let lastAction = prev.lastAction;
  // Status attribution never crosses batch boundaries and clears on unrelated actions/ticks.
  let statusAction: LastActorAction | null = null;

  const ensure = (id: EntityId): ActorMetrics => {
    const existing = byActor[id];
    if (existing !== undefined) return existing;
    const fresh: ActorMetrics = { ...EMPTY_ACTOR_METRICS, abilityCasts: {} };
    byActor[id] = fresh;
    changed = true;
    return fresh;
  };

  const patch = (id: EntityId, updater: (cur: ActorMetrics) => ActorMetrics): void => {
    const cur = ensure(id);
    byActor[id] = updater(cur);
    changed = true;
  };

  for (const id of partySet) {
    if (byActor[id] === undefined) ensure(id);
  }

  for (const e of incoming) {
    switch (e.type) {
      case 'ruleFired':
      case 'turnLost':
      case 'moved':
      case 'waited':
      case 'swapped':
      case 'doorOpened':
      case 'tookStairs':
      case 'drankFountain':
      case 'statusExpired':
      case 'zoneExpired':
        if (lastAction !== null) {
          lastAction = null;
          changed = true;
        }
        statusAction = null;
        break;
      case 'aided':
        if (!partySet.has(e.actor)) {
          if (lastAction !== null) {
            lastAction = null;
            changed = true;
          }
          statusAction = null;
        }
        break;
      case 'abilityUsed':
        if (partySet.has(e.actor)) {
          patch(e.actor, (cur) => ({
            ...cur,
            abilityCasts: { ...cur.abilityCasts, [e.ability]: (cur.abilityCasts[e.ability] ?? 0) + 1 },
          }));
          lastAction = { turn: e.turn, actor: e.actor, source: e.ability, kind: 'ability', targets: e.targets };
          statusAction = lastAction;
          changed = true;
        } else {
          if (lastAction !== null) {
            lastAction = null;
            changed = true;
          }
          statusAction = null;
        }
        break;
      case 'abilityTriggered':
        if (partySet.has(e.actor)) {
          patch(e.actor, (cur) => ({
            ...cur,
            abilityCasts: { ...cur.abilityCasts, [e.ability]: (cur.abilityCasts[e.ability] ?? 0) + 1 },
          }));
          lastAction = {
            turn: e.turn,
            actor: e.actor,
            source: e.ability,
            kind: 'ability',
            targets: e.other === undefined ? null : [e.other],
          };
          statusAction = lastAction;
          changed = true;
        } else {
          if (lastAction !== null) {
            lastAction = null;
            changed = true;
          }
          statusAction = null;
        }
        break;
      case 'thrown':
        if (partySet.has(e.actor)) {
          lastAction = { turn: e.turn, actor: e.actor, source: e.item, kind: 'item', targets: [e.target] };
          statusAction = lastAction;
          changed = true;
        } else {
          if (lastAction !== null) {
            lastAction = null;
            changed = true;
          }
          statusAction = null;
        }
        break;
      case 'used':
        if (partySet.has(e.actor)) {
          lastAction = { turn: e.turn, actor: e.actor, source: e.item, kind: 'item', targets: null };
          statusAction = lastAction;
          changed = true;
        } else {
          if (lastAction !== null) {
            lastAction = null;
            changed = true;
          }
          statusAction = null;
        }
        break;
      case 'attacked': {
        const actorInParty = partySet.has(e.actor);
        const targetInParty = partySet.has(e.target);
        if (actorInParty) {
          const isAbilityStrike =
            lastAction !== null && lastAction.kind === 'ability' && lastAction.turn === e.turn && lastAction.actor === e.actor;
          patch(e.actor, (cur) => ({
            ...cur,
            damageDealt: cur.damageDealt + e.damage,
            weaponDamage: cur.weaponDamage + (isAbilityStrike ? 0 : e.damage),
            abilityDamage: cur.abilityDamage + (isAbilityStrike ? e.damage : 0),
          }));
          totalDamageDealt += e.damage;
          // Preserve ability source when an ability includes a weapon strike (`cast.ts`).
          if (isAbilityStrike && lastAction !== null) {
            if (lastAction.targets !== null && !lastAction.targets.includes(e.target)) {
              lastAction = { ...lastAction, targets: [...lastAction.targets, e.target] };
            }
          } else {
            lastAction = {
              turn: e.turn,
              actor: e.actor,
              source: e.weapon ?? e.actorDef,
              kind: 'weapon',
              targets: [e.target],
            };
          }
          statusAction = lastAction;
          changed = true;
        } else {
          if (lastAction !== null) {
            lastAction = null;
            changed = true;
          }
          statusAction = null;
        }
        if (targetInParty) {
          patch(e.target, (cur) => ({ ...cur, damageTaken: cur.damageTaken + e.damage }));
        }
        break;
      }
      case 'damaged':
        if (partySet.has(e.actor)) {
          patch(e.actor, (cur) => ({ ...cur, damageTaken: cur.damageTaken + e.amount }));
        } else {
          if (lastAction !== null && lastAction.turn === e.turn && lastAction.source === e.source) {
            const actorId = lastAction.actor;
            patch(actorId, (cur) => ({
              ...cur,
              damageDealt: cur.damageDealt + e.amount,
              abilityDamage: cur.abilityDamage + e.amount,
            }));
          } else {
            unattributedDamage += e.amount;
            statusAction = null;
          }
          totalDamageDealt += e.amount;
          changed = true;
        }
        break;
      case 'healed':
        if (partySet.has(e.actor)) {
          if (lastAction !== null && lastAction.turn === e.turn && lastAction.source === e.source) {
            const healerId = lastAction.actor;
            patch(healerId, (cur) => ({ ...cur, healingDone: cur.healingDone + e.amount }));
          } else if (e.source.startsWith('item.') || e.source.startsWith('draught.')) {
            patch(e.actor, (cur) => ({ ...cur, healingDone: cur.healingDone + e.amount }));
          } else {
            unattributedHealing += e.amount;
          }
          totalHealingDone += e.amount;
          changed = true;
        }
        break;
      case 'corpseConsumed':
        if (partySet.has(e.actor) && e.healed > 0) {
          patch(e.actor, (cur) => ({ ...cur, healingDone: cur.healingDone + e.healed }));
          totalHealingDone += e.healed;
          changed = true;
        }
        break;
      case 'shieldAbsorbed':
        if (partySet.has(e.actor)) {
          patch(e.actor, (cur) => ({ ...cur, wardMitigated: cur.wardMitigated + e.amount }));
        }
        break;
      case 'guarded':
        if (partySet.has(e.actor)) {
          patch(e.actor, (cur) => ({ ...cur, hitsGuarded: cur.hitsGuarded + 1 }));
        }
        break;
      case 'statusApplied':
        if (!partySet.has(e.actor) && isHarmfulStatus(e.status)) {
          if (
            statusAction !== null &&
            statusAction.turn === e.turn &&
            (statusAction.targets === null || statusAction.targets.includes(e.actor))
          ) {
            const control = isControlStatus(e.status) ? 1 : 0;
            patch(statusAction.actor, (cur) => ({
              ...cur,
              debuffsLanded: cur.debuffsLanded + 1,
              controlLanded: cur.controlLanded + control,
            }));
          }
        }
        break;
      case 'killed':
        if (e.byParty && partySet.has(e.killer)) {
          patch(e.killer, (cur) => ({ ...cur, kills: cur.kills + 1 }));
          totalKills += 1;
          changed = true;
        }
        break;
      default:
        break;
    }
  }

  if (!changed) return prev;
  return {
    partyIds: [...partySet],
    byActor,
    totalKills,
    totalDamageDealt,
    totalHealingDone,
    unattributedDamage,
    unattributedHealing,
    lastAction,
  };
}
