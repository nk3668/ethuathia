import { STATUSES } from '../../content';
import type { EntityId, EventOf, SimEvent } from '../../sim';

export type DamageSource = 'attack' | 'ability' | 'consumable' | 'equipment' | 'status' | 'zone' | 'unknown';
export type HealingSource = 'direct' | 'status' | 'zone' | 'consumable' | 'passive' | 'unknown';

export interface DamageTally {
  damage: number;
  kills: number;
}

export interface Contribution {
  damageDealt: number;
  healingDone: number;
  kills: number;
  damageSources: Readonly<Partial<Record<DamageSource, DamageTally>>>;
  healingSources: Readonly<Partial<Record<HealingSource, number>>>;
  damageStatuses: Readonly<Record<string, DamageTally>>;
  healingStatuses: Readonly<Record<string, number>>;
}

export interface ActorMetrics extends Contribution {
  wardMitigated: number;
  hitsGuarded: number;
  controlLanded: number;
  debuffsLanded: number;
  damageTaken: number;
  abilityCasts: Readonly<Record<string, number>>;
}

interface StatusAction {
  turn: number;
  actor: EntityId;
  targets: readonly EntityId[] | null;
}

interface DamageAttribution {
  actor: EntityId | null;
  source: DamageSource;
  status?: string;
}

export interface RunMetrics {
  partyIds: readonly EntityId[];
  byActor: Readonly<Record<EntityId, ActorMetrics>>;
  totalKills: number;
  totalDamageDealt: number;
  totalHealingDone: number;
  unattributed: Contribution;
  /** Lethal HP events awaiting a kill or death event, including across host batches. */
  lethalByVictim: ReadonlyMap<EntityId, DamageAttribution>;
}

export const EMPTY_CONTRIBUTION: Contribution = {
  damageDealt: 0,
  healingDone: 0,
  kills: 0,
  damageSources: {},
  healingSources: {},
  damageStatuses: {},
  healingStatuses: {},
};

export const EMPTY_ACTOR_METRICS: ActorMetrics = {
  ...EMPTY_CONTRIBUTION,
  wardMitigated: 0,
  hitsGuarded: 0,
  controlLanded: 0,
  debuffsLanded: 0,
  damageTaken: 0,
  abilityCasts: {},
};

export const EMPTY_RUN_METRICS: RunMetrics = {
  partyIds: [],
  byActor: {},
  totalKills: 0,
  totalDamageDealt: 0,
  totalHealingDone: 0,
  unattributed: EMPTY_CONTRIBUTION,
  lethalByVictim: new Map(),
};

function addDamage(cur: Contribution, { source, status }: DamageAttribution, damage: number, kills: number): Contribution {
  const tally = (previous: DamageTally | undefined): DamageTally => ({
    damage: (previous?.damage ?? 0) + damage,
    kills: (previous?.kills ?? 0) + kills,
  });
  return {
    ...cur,
    damageDealt: cur.damageDealt + damage,
    kills: cur.kills + kills,
    damageSources: { ...cur.damageSources, [source]: tally(cur.damageSources[source]) },
    damageStatuses: status === undefined ? cur.damageStatuses : { ...cur.damageStatuses, [status]: tally(cur.damageStatuses[status]) },
  };
}

function addHealing(cur: Contribution, source: HealingSource, amount: number, status?: string): Contribution {
  return {
    ...cur,
    healingDone: cur.healingDone + amount,
    healingSources: { ...cur.healingSources, [source]: (cur.healingSources[source] ?? 0) + amount },
    healingStatuses: status === undefined ? cur.healingStatuses : { ...cur.healingStatuses, [status]: (cur.healingStatuses[status] ?? 0) + amount },
  };
}

function effectActor(event: EventOf<'damaged'> | EventOf<'healed'>): EntityId | null {
  return event.origin === undefined ? event.status?.by?.id ?? null : event.origin.actor;
}

function statusActionAfterStrike(event: EventOf<'attacked'>, previous: StatusAction | null): StatusAction {
  if (event.abilityStrike === true && previous !== null && previous.actor === event.actor && previous.turn === event.turn) {
    if (previous.targets === null || previous.targets.includes(event.target)) return previous;
    return { ...previous, targets: [...previous.targets, event.target] };
  }
  return { turn: event.turn, actor: event.actor, targets: [event.target] };
}

function healingSource(kind: NonNullable<EventOf<'healed'>['origin']>['kind'] | undefined): HealingSource {
  switch (kind) {
    case 'status':
    case 'zone':
    case 'consumable':
      return kind;
    case 'direct':
    case 'ability':
    case 'equipment':
      return 'direct';
    default:
      return 'unknown';
  }
}

/** Fold the full event stream independently of the rolling log. */
export function tallyRunMetrics(
  prev: RunMetrics,
  incoming: readonly SimEvent[],
  snapshotPartyIds?: readonly EntityId[],
): RunMetrics {
  if (incoming.length === 0) return prev;

  const party = new Set(prev.partyIds);
  for (const id of snapshotPartyIds ?? []) party.add(id);
  for (const event of incoming) {
    if (event.type === 'runStarted') {
      for (const member of event.party) party.add(member.actor);
    }
  }

  let changed = party.size !== prev.partyIds.length;
  const byActor = { ...prev.byActor };
  const lethalByVictim = new Map(prev.lethalByVictim);
  let { totalKills, totalDamageDealt, totalHealingDone, unattributed } = prev;
  // Approximate status counters keep the action context local to one batch.
  let statusAction: StatusAction | null = null;
  const actorMetrics = (id: EntityId): ActorMetrics => byActor[id] ?? EMPTY_ACTOR_METRICS;
  const patch = (id: EntityId, data: Partial<ActorMetrics>): void => {
    byActor[id] = { ...actorMetrics(id), ...data };
    changed = true;
  };

  const damage = (source: DamageAttribution, amount: number, kills: number): void => {
    if (source.actor !== null && !party.has(source.actor)) return;
    if (source.actor === null) {
      unattributed = addDamage(unattributed, source, amount, kills);
    } else {
      patch(source.actor, addDamage(actorMetrics(source.actor), source, amount, kills));
      totalKills += kills;
    }
    totalDamageDealt += amount;
    changed = true;
  };
  const loseHp = (victim: EntityId, source: DamageAttribution, amount: number, lethal: boolean): void => {
    if (amount <= 0) return;
    if (party.has(victim)) {
      patch(victim, { damageTaken: actorMetrics(victim).damageTaken + amount });
      return;
    }
    damage(source, amount, 0);
    if (lethal) {
      lethalByVictim.set(victim, source);
      changed = true;
    }
  };
  const heal = (target: EntityId, actor: EntityId | null, source: HealingSource, amount: number, status?: string): void => {
    if (amount <= 0 || !party.has(target) || (actor !== null && !party.has(actor))) return;
    if (actor === null) unattributed = addHealing(unattributed, source, amount, status);
    else patch(actor, addHealing(actorMetrics(actor), source, amount, status));
    totalHealingDone += amount;
    changed = true;
  };
  const settleKill = (victim: EntityId, fallback?: DamageAttribution): void => {
    const lethal = lethalByVictim.get(victim);
    if (lethal !== undefined) {
      lethalByVictim.delete(victim);
      changed = true;
    }
    // A party kill whose lethal damage no member dealt, such as a shove into a trap (ETH-046), is the killer's.
    const source = lethal === undefined || (fallback !== undefined && (lethal.actor === null || !party.has(lethal.actor))) ? fallback : lethal;
    if (source !== undefined && !party.has(victim)) damage(source, 0, 1);
  };

  for (const id of party) {
    if (byActor[id] === undefined) patch(id, {});
  }

  for (const event of incoming) {
    switch (event.type) {
      case 'ruleFired':
      case 'turnLost':
      case 'moved':
      case 'waited':
      case 'swapped':
      case 'doorOpened':
      case 'tookStairs':
      case 'encounterUsed':
      case 'statusExpired':
      case 'zoneExpired':
        statusAction = null;
        break;
      case 'abilityUsed':
      case 'abilityTriggered': {
        statusAction = null;
        if (!party.has(event.actor)) break;
        const casts = actorMetrics(event.actor).abilityCasts;
        patch(event.actor, { abilityCasts: { ...casts, [event.ability]: (casts[event.ability] ?? 0) + 1 } });
        const targets = event.type === 'abilityUsed' ? event.targets : event.other === undefined ? null : [event.other];
        statusAction = { turn: event.turn, actor: event.actor, targets };
        break;
      }
      case 'thrown':
      case 'used':
        statusAction = party.has(event.actor)
          ? { turn: event.turn, actor: event.actor, targets: event.type === 'thrown' ? [event.target] : null }
          : null;
        break;
      case 'attacked': {
        const source = event.abilityStrike === true ? 'ability' : 'attack';
        loseHp(event.target, { actor: event.actor, source }, event.damage, event.hp === 0);
        statusAction = party.has(event.actor) ? statusActionAfterStrike(event, statusAction) : null;
        break;
      }
      case 'damaged': {
        const origin = event.origin?.kind;
        const source = event.status !== undefined ? 'status' : origin === 'direct' ? 'unknown' : origin ?? 'unknown';
        const actor = effectActor(event);
        loseHp(event.actor, { actor, source, status: event.status?.id }, event.amount, event.lethal === true);
        if (actor === null || source === 'status' || source === 'zone' || source === 'equipment') statusAction = null;
        break;
      }
      case 'healed': {
        const kind = event.origin?.kind;
        const source = event.status !== undefined ? 'status' : healingSource(kind);
        heal(event.actor, effectActor(event), source, event.amount, event.status?.id);
        break;
      }
      case 'fatalSaved':
        heal(event.actor, event.actor, 'direct', event.healed);
        break;
      case 'corpseConsumed':
        heal(event.actor, event.actor, 'direct', event.healed);
        break;
      case 'recovered':
        heal(event.actor, event.actor, 'passive', event.amount);
        break;
      case 'revived':
        heal(event.actor, event.by, 'direct', event.hp);
        break;
      case 'shieldAbsorbed':
        if (party.has(event.actor)) patch(event.actor, { wardMitigated: actorMetrics(event.actor).wardMitigated + event.amount });
        break;
      case 'guarded':
        if (party.has(event.actor)) patch(event.actor, { hitsGuarded: actorMetrics(event.actor).hitsGuarded + 1 });
        break;
      case 'statusApplied':
        if (!party.has(event.actor) && event.selfApplied !== true && STATUSES.has(event.status) && statusAction !== null && statusAction.turn === event.turn &&
            (statusAction.targets === null || statusAction.targets.includes(event.actor))) {
          const def = STATUSES.get(event.status);
          if (!def.harmful) break;
          const isControl = def.disables !== undefined || def.immobilizes === true || def.behavior !== undefined;
          const cur = actorMetrics(statusAction.actor);
          patch(statusAction.actor, {
            debuffsLanded: cur.debuffsLanded + 1,
            controlLanded: cur.controlLanded + (isControl ? 1 : 0),
          });
        }
        break;
      case 'killed':
        settleKill(event.victim, event.byParty
          ? { actor: event.killer, source: event.status === undefined ? 'unknown' : 'status', status: event.status }
          : undefined);
        break;
      case 'died':
        settleKill(event.actor);
        break;
      default:
        break;
    }
  }

  return changed ? { partyIds: [...party], byActor, totalKills, totalDamageDealt, totalHealingDone, unattributed, lethalByVictim } : prev;
}
