/**
 * The combat domain: monsters, melee attacks, damage and death (ETH-060); monster roles come
 * with ETH-040. docs/ARCHITECTURE.md, Contracts, "Combat" describes the API.
 *
 * - `monsters.ts`: monster entities from their defs, `spawnMonster`, the `gen.monsters` step.
 * - `rules.ts`: the conditions and rule actions for fighting, fleeing and wandering.
 * - `death.ts`: `killActor`, `reapDead` and `isPartyWiped`.
 * - `roles.ts`: the conditions and rule actions behind monster roles (ETH-040).
 * - Here: the events, the `attack`, `bolt` and `aid` actions, the state and snapshot slices, the
 *   turn hooks (death sweep, sightings, recovery) and the invariants.
 *
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import { Rng } from '../../core';
import type { Pos } from '../../core';
import { ITEMS, MONSTERS } from '../../content';
import type { ActionRecord } from '../actions';
import type { CommandRecord } from '../commands';
import { isStep } from '../coreActions';
import type { SimDomain, SnapshotCtx, TurnCtx } from '../domain';
import { actorsAt, getFloor } from '../entities';
import { registerInvariant } from '../invariants';
import { defineChronicleKind, momentAt } from '../run/chronicle';
import type { ChronicleRules } from '../run/chronicle';
import { fieldOfView, sightRadius } from '../perception';
import type { ActorEntity, EntityId, FloorId, RunConfig, RunState } from '../state';
import type { Emit } from '../events';
import { fireTrigger, runEffect } from '../stats/effects';
import { absorbShield, applyStatus, disablingStatus, guardingSource, silencingStatus } from '../stats/statuses';
import { statValue } from '../stats/getStat';
import { STAT_IDS } from '../stats/statIds';
import type { TriggerKindDef } from '../stats/types';
import { actorName, killActor, reapDead } from './death';
import type { DroppedLoot } from './death';
import { THROW_ACTION } from './throw';
import type { ThrowRequest } from './throw';
import { FLEE_ACTION } from './flee';
import type { FleeRequest } from './flee';
import {
  alertMonsterOnDamage,
  GROUP_CONDITIONS,
  GROUP_RULE_ACTIONS,
  groupInvariantProblems,
  patrolInvariantProblems,
  updateMonsterTurnState,
} from './groupAi';
import { GEN_MONSTERS } from './monsters';
import type { MonsterPart } from './monsters';
import { CHRONICLE_OOD_SIGHTED } from './ood';
import { RISK_PLAN_HOOK } from './risk';
import { namesOf, overlayProblems, PROVIDER_OVERLAY, SOURCE_MONSTER_INNATE, SOURCE_TEMPLATES, templateMetKey, templatesField } from './overlay';
import type { ShownName } from './overlay';
import { boltable, canSee, isAlly, rolePowers, ROLE_CONDITIONS, ROLE_RULE_ACTIONS } from './roles';
import { TACTIC_ROLE_CONDITIONS, TACTIC_ROLE_RULE_ACTIONS } from './tacticRoles';
import { HABIT_CONDITIONS, HABIT_RULE_ACTIONS } from './habitRules';
import { CONTROL_CONDITIONS, CONTROL_RULE_ACTIONS } from './controlRules';
import { adjacentEnemies, COMBAT_CONDITIONS, COMBAT_RULE_ACTIONS, distance, hpPercent, isHostile } from './rules';
import { ESCAPE_CONDITIONS } from './escape';
import { RECOVER_CONDITIONS, RECOVER_RULE_ACTIONS } from './recover';
import { STATUS_AI_CONDITIONS, STATUS_AI_RULE_ACTIONS } from './statusAi';

export * from './death';
export * from './encounters';
export * from './flee';
export * from './fleeConfig';
export * from './groupAi';
export * from './monsters';
export * from './ood';
export * from './overlay';
export * from './risk';
export * from './roles';
export * from './rules';
export * from './statusAi';
export * from './threat';

/**
 * How an event names the monsters in it whose overlay changes their name (ETH-117), keyed by
 * entity id (`namesOf`). Left out when no one's does, so plain monsters' events are unchanged.
 */
export type EventNames = Record<EntityId, ShownName>;

/** The events this domain emits (bodies, without `turn`). Each has wording in `ui/shell/logText/combat.ts`. */
export type CombatEvent =
  /**
   * `actor` hit `target` for `damage`, leaving it at `hp` of `maxHp`. `floor` and `pos` are the
   * target's place. The defs name both sides for the log after either has died. `ranged` is set
   * for a bolt from a distance (ETH-040).
   */
  | {
      type: 'attacked';
      actor: EntityId;
      actorDef: string;
      target: EntityId;
      targetDef: string;
      damage: number;
      hp: number;
      maxHp: number;
      floor: FloorId;
      pos: Pos;
      ranged?: boolean;
      names?: EventNames;
    }
  /** `actor` swung at (or, `ranged`, bolted) `target` and missed. */
  | { type: 'missed'; actor: EntityId; actorDef: string; target: EntityId; targetDef: string; ranged?: boolean; names?: EventNames }
  /**
   * `actor` used a support power on its ally `target` (ETH-040): `mend` heals it (a `healed`
   * event follows), `bolster` gives it a status (a `statusApplied` follows).
   */
  | {
      type: 'aided';
      actor: EntityId;
      actorDef: string;
      target: EntityId;
      targetDef: string;
      power: AidPower;
      floor: FloorId;
      pos: Pos;
      names?: EventNames;
    }
  /** `actor` threw one `item` (a flask, ETH-195) at the enemy `target`; the item's effects' events follow. */
  | {
      type: 'thrown';
      actor: EntityId;
      actorDef: string;
      target: EntityId;
      targetDef: string;
      item: string;
      name?: string;
      floor: FloorId;
      pos: Pos;
      names?: EventNames;
    }
  /**
   * A monster (`actor`, def `def`, called `name`) died at `pos` and left the run, from `cause` (a
   * content id: the killer's def, a status, or `combat.unknown`). A party member at 0 HP falls
   * instead: the run domain's `fell`. ETH-117: `proper` when `name` is its own name, `templates`
   * its template ids, `drops` what it carried, now lying where it fell.
   */
  | {
      type: 'died';
      actor: EntityId;
      def: string;
      name: string;
      cause: string;
      killer: EntityId | null;
      floor: FloorId;
      pos: Pos;
      proper?: true;
      templates?: string[];
      drops?: DroppedLoot[];
    }
  /**
   * `killer` struck the blow that killed `victim` (a monster or a party member). `byParty` is
   * true when the killer is in the party; `threat` is the victim's monster threat (0 for
   * adventurers; `monsterThreat`, with its templates, ETH-117). The kills tracker credits Trophies
   * from it. `ranged` is set when the blow was a bolt (ETH-075).
   */
  | {
      type: 'killed';
      killer: EntityId;
      killerDef: string;
      byParty: boolean;
      victim: EntityId;
      victimDef: string;
      threat: number;
      floor: FloorId;
      pos: Pos;
      ranged?: boolean;
      names?: EventNames;
    }
  /**
   * A party member (`actor`) saw `monster` (def `def`) for the first time, at `pos`. `templates`
   * (ETH-117) are the monster's template ids, which the Codex marks seen too. `ood` is set when
   * the monster spawned out-of-depth (ETH-134).
   */
  | { type: 'monsterSighted'; actor: EntityId; monster: EntityId; def: string; floor: FloorId; pos: Pos; templates?: string[]; names?: EventNames; ood?: true }
  /** An adventurer caught their breath and got back `amount` HP (natural recovery). */
  | { type: 'recovered'; actor: EntityId; amount: number }
  /**
   * `actor` tried to flee but `enemy` (def `enemyDef`), next to it, held it back: it failed its
   * `chance`% Flee check (ETH-081, Finesse) and lost the turn at `pos`.
   */
  | { type: 'fleeFailed'; actor: EntityId; enemy: EntityId; enemyDef: string; chance: number; floor: FloorId; pos: Pos; names?: EventNames }
  /** `actor` stepped in to take a blow aimed at `protected` from `attacker` (`status.guarded`, ETH-199). */
  | {
      type: 'guarded';
      actor: EntityId;
      actorDef: string;
      protected: EntityId;
      protectedDef: string;
      attacker: EntityId;
      attackerDef: string;
      floor: FloorId;
      pos: Pos;
      names?: EventNames;
    };

/** Strike the creature one step away in `dir`. */
export interface AttackRequest {
  id: 'attack';
  dir: Pos;
}

/** Attack an enemy from a distance with the actor's bolt power (casters, ETH-040). */
export interface BoltRequest {
  id: 'bolt';
  target: EntityId;
}

/** A support power: `mend` heals an ally, `bolster` spurs one on. */
export type AidPower = 'mend' | 'bolster';

/** Use a support power on an ally (supports, ETH-040). */
export interface AidRequest {
  id: 'aid';
  target: EntityId;
  power: AidPower;
}

/** The action requests this domain defines. */
export type CombatRequest = AttackRequest | BoltRequest | AidRequest | FleeRequest | ThrowRequest;

/** The commands this domain accepts. */
export type CombatCommand = never;

/** This domain's slice of the run state, at `state.domains.combat`. Nothing yet: monsters carry their own part. */
export interface CombatState {}

/** This domain's slice of the snapshot, at `snapshot.domains.combat`. Visible actors' HP is on `ActorView`. */
export interface CombatSnapshot {}

/** Optional parts this domain adds to `Entity`. */
export interface CombatParts {
  /** On monsters: per-monster combat state. */
  monster?: MonsterPart;
}

/** Fields this domain adds to `RunConfig`. */
export interface CombatConfig {
  /** `false` builds generated floors without monsters (tests of other systems). Default true. */
  monsters?: boolean;
}

/** This domain's row in `DomainTypes` (`src/sim/domain.ts`). */
export interface CombatTypes {
  event: CombatEvent;
  request: CombatRequest;
  command: CombatCommand;
  state: CombatState;
  snapshot: CombatSnapshot;
}

// ---------------------------------------------------------------------------------------------
// Attack resolution

/** The chance to hit when accuracy equals evasion. */
export const BASE_HIT_CHANCE = 0.7;
/** How much each point of accuracy over the target's evasion adds to the chance to hit. */
export const HIT_PER_POINT = 0.05;
export const MIN_HIT_CHANCE = 0.05;
export const MAX_HIT_CHANCE = 0.95;

/** The chance that a blow with `accuracy` lands on a target with `evasion`. */
export function hitChance(accuracy: number, evasion: number): number {
  return Math.min(MAX_HIT_CHANCE, Math.max(MIN_HIT_CHANCE, BASE_HIT_CHANCE + (accuracy - evasion) * HIT_PER_POINT));
}

/**
 * Every blow that lands rolls 1 to `BASE_BLOW` before the attacker's `damage` stat is added: what
 * any creature does with fists, teeth or claws. Weapons (ETH-043) and attributes raise `damage`.
 */
export const BASE_BLOW = 3;

/** A blow's damage before armor: 1 to `BASE_BLOW`, plus the `damage` stat, at least 1. One draw. */
export function rollDamage(rng: Rng, damage: number): number {
  return Math.max(1, rng.int(1, BASE_BLOW) + damage);
}

/** The damage a blow does after `armor`: never below 1. */
export function afterArmor(raw: number, armor: number): number {
  return Math.max(1, raw - armor);
}

function targetAt(state: RunState, actor: ActorEntity, dir: Pos): ActorEntity | undefined {
  const pos = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
  const floor = getFloor(state, actor.floor);
  if (pos.x < 0 || pos.y < 0 || pos.x >= floor.terrain.width || pos.y >= floor.terrain.height) return undefined;
  return actorsAt(state, actor.floor, pos).find((e): e is ActorEntity => e.actor !== undefined && e.actor.hp > 0 && isHostile(actor, e));
}

export const COMBAT_ACTIONS: ActionRecord<CombatRequest> = {
  attack: {
    id: 'attack',
    name: 'Attack',
    description:
      'Strike an enemy on a neighboring tile, diagonals included. The chance to hit is 70% plus 5% for each point ' +
      'of accuracy over the target’s evasion (5% to 95%). A blow that lands does 1 to 3 plus the damage stat, ' +
      'less the target’s armor, but always at least 1. At 0 HP the target dies.',
    tags: [],
    cost: 100,
    parse: (raw) =>
      isStep(raw.dir) ? { id: 'attack', dir: { x: raw.dir.x, y: raw.dir.y } } : 'The direction must be one step: x and y each -1, 0 or 1, not both 0',
    validate: ({ state, actor }, { dir }) => (targetAt(state, actor, dir) === undefined ? 'There is no enemy there' : null),
    execute: ({ state, actor, emit }, { dir }) => {
      const target = targetAt(state, actor, dir);
      if (target !== undefined) strike(state, actor, target, emit, false);
    },
  },
  bolt: {
    id: 'bolt',
    name: 'Bolt',
    description:
      'Attack an enemy in sight from a distance, up to the attacker’s bolt range. Hits and damage are worked out ' +
      'as for a blow; creatures in between don’t block it. Only creatures with a ranged attack (casters) can do this.',
    tags: [],
    cost: 100,
    parse: (raw) => (isEntityId(raw.target) ? { id: 'bolt', target: raw.target } : 'The target must be an entity id'),
    validate: ({ state, actor }, { target }) => {
      if (silencingStatus(actor) !== null) return 'Silenced: cannot use powers';
      const { bolt } = rolePowers(actor);
      if (bolt === undefined) return 'Only creatures with a ranged attack can do that';
      const t = state.entities[target];
      if (t === undefined || !boltable(actor, t)) return 'There is no enemy to bolt there';
      if (distance(t.pos, actor.pos) > bolt.range || !canSee(state, actor, t)) return 'That enemy is out of sight or range';
      return null;
    },
    execute: ({ state, actor, emit }, { target }) => {
      const t = state.entities[target];
      if (t?.actor !== undefined) strike(state, actor, t as ActorEntity, emit, true);
    },
  },
  aid: {
    id: 'aid',
    name: 'Aid',
    description:
      'Use a support power on an ally in sight and within reach: mend heals them, bolster spurs them on with a ' +
      'status. Only creatures with that power (supports) can do this.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (!isEntityId(raw.target)) return 'The target must be an entity id';
      return raw.power === 'mend' || raw.power === 'bolster'
        ? { id: 'aid', target: raw.target, power: raw.power }
        : 'The power must be "mend" or "bolster"';
    },
    validate: ({ state, actor }, { target, power }) => {
      if (silencingStatus(actor) !== null) return 'Silenced: cannot use powers';
      const powers = rolePowers(actor);
      const reach = power === 'mend' ? powers.mend?.range : powers.bolster?.range;
      if (reach === undefined) return `Only creatures that can ${power} can do that`;
      const t = state.entities[target];
      if (t === undefined || !isAlly(actor, t)) return 'There is no ally there';
      if (distance(t.pos, actor.pos) > reach || !canSee(state, actor, t)) return 'That ally is out of sight or reach';
      if (power === 'mend' && hpPercent(state, t as ActorEntity) >= 100) return 'That ally isn’t hurt';
      return null;
    },
    execute: ({ state, actor, emit }, { target, power }) => {
      const t = state.entities[target];
      if (t === undefined) return;
      emit({
        type: 'aided',
        actor: actor.id,
        actorDef: actor.def,
        target: t.id,
        targetDef: t.def,
        power,
        floor: t.floor,
        pos: { x: t.pos.x, y: t.pos.y },
        ...namesOf(actor, t),
      });
      const { mend, bolster } = rolePowers(actor);
      if (power === 'mend' && mend !== undefined) {
        runEffect({ state, emit, self: actor.id, other: t.id, source: actor.def, potency: 1 }, { kind: 'heal', amount: mend.amount, to: 'other' });
      } else if (power === 'bolster' && bolster !== undefined) {
        applyStatus(state, t, bolster.status, bolster.turns, emit, 1, true, actor);
      }
    },
  },
  flee: FLEE_ACTION,
  throw: THROW_ACTION,
};

function isEntityId(value: unknown): value is EntityId {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

/**
 * One blow (or, `ranged`, one bolt) from `actor` at `target`: the hit roll, damage after armor,
 * the hit and struck triggers, and death. Draws from the combat stream: one roll to hit, one for
 * damage when it lands.
 */
function strike(state: RunState, actor: ActorEntity, target: ActorEntity, emit: Emit, ranged: boolean): void {
  const guardId = guardingSource(target);
  if (guardId !== null && guardId !== actor.id) {
    const guard = state.entities[guardId];
    if (
      guard?.actor !== undefined &&
      guard.actor.hp > 0 &&
      guard.floor === target.floor &&
      distance(guard.pos, target.pos) <= 1 &&
      disablingStatus(guard) === null
    ) {
      emit({
        type: 'guarded',
        actor: guard.id,
        actorDef: guard.def,
        protected: target.id,
        protectedDef: target.def,
        attacker: actor.id,
        attackerDef: actor.def,
        floor: guard.floor,
        pos: { x: guard.pos.x, y: guard.pos.y },
        ...namesOf(actor, target, guard),
      });
      target = guard as ActorEntity;
    }
  }
  const rng = new Rng(state.rng.combat);
  const how = ranged ? { ranged: true } : {};
  const chance = hitChance(statValue(state, actor, 'accuracy'), statValue(state, target, 'evasion'));
  if (!rng.chance(chance)) {
    emit({ type: 'missed', actor: actor.id, actorDef: actor.def, target: target.id, targetDef: target.def, ...how, ...namesOf(actor, target) });
    return;
  }
  const raw = afterArmor(rollDamage(rng, statValue(state, actor, 'damage')), statValue(state, target, 'armor'));
  const absorbed = absorbShield(target, raw, emit, actor.def);
  const dealt = Math.min(target.actor.hp, raw - absorbed);
  target.actor.hp -= dealt;
  emit({
    type: 'attacked',
    actor: actor.id,
    actorDef: actor.def,
    target: target.id,
    targetDef: target.def,
    damage: dealt,
    hp: target.actor.hp,
    maxHp: statValue(state, target, 'hp'),
    floor: target.floor,
    pos: { x: target.pos.x, y: target.pos.y },
    ...how,
    ...namesOf(actor, target),
  });
  alertMonsterOnDamage(state, target, actor);
  // A blow wholly absorbed by a Ward does nothing beyond the absorb (ETH-199).
  if (dealt > 0) {
    if (target.actor.hp > 0) fireTrigger(state, target, TRIGGER_STRUCK.id, emit, actor.id);
    if (actor.actor.hp > 0) fireTrigger(state, actor, TRIGGER_HIT.id, emit, target.id);
  }
  const floor = actor.floor;
  if (state.entities[target.id] !== undefined && target.actor.hp <= 0) {
    killActor(state, target, emit, { cause: actor.def, killer: actor, ranged });
  }
  reapDead(state, floor, emit);
}

export const COMBAT_COMMANDS: CommandRecord<CombatCommand> = {};

/** The state slice for a new run. */
export function initCombat(_config: RunConfig): CombatState {
  return {};
}

/** The snapshot slice. Shares nothing with the state. */
export function combatSnapshot(_ctx: SnapshotCtx): CombatSnapshot {
  return {};
}

// ---------------------------------------------------------------------------------------------
// Triggers and turn hooks

export const TRIGGER_HIT: TriggerKindDef = {
  id: 'trigger.hit',
  name: 'Hit',
  description: 'When the holder lands a blow, after the damage. The one struck is the other party.',
  tags: [],
};

export const TRIGGER_STRUCK: TriggerKindDef = {
  id: 'trigger.struck',
  name: 'Struck',
  description: 'When a blow lands on the holder and it survives. The attacker is the other party.',
  tags: [],
};

/** An adventurer with no enemy next to them gets back 1 HP every this many game turns. */
export const RECOVERY_INTERVAL = 12;

/** Turn start: reap any 0 HP actors, then refresh group alerts and patrol progress for living monsters. */
function combatTurnStart({ state, actor, emit }: TurnCtx): void {
  reapDead(state, actor.floor, emit);
  if (state.entities[actor.id] !== undefined && actor.actor.hp > 0 && actor.monster !== undefined) {
    updateMonsterTurnState(state, actor);
  }
}

/**
 * Turn end: deaths from the action's triggers, then for a party member, monsters it sees for
 * the first time and natural recovery.
 */
function combatTurnEnd({ state, actor, emit }: TurnCtx): void {
  reapDead(state, actor.floor, emit);
  if (state.entities[actor.id] === undefined || actor.actor.faction !== 'party' || actor.actor.hp <= 0) return;
  noticeMonsters(state, actor, emit);
  if (state.turn % RECOVERY_INTERVAL === 0 && actor.actor.hp < statValue(state, actor, 'hp') && adjacentEnemies(state, actor).length === 0) {
    actor.actor.hp += 1;
    emit({ type: 'recovered', actor: actor.id, amount: 1 });
  }
}

/** Emits `monsterSighted` for each monster `viewer` can see that the party hasn't seen yet. */
function noticeMonsters(state: RunState, viewer: ActorEntity, emit: TurnCtx['emit']): void {
  const radius = sightRadius(state, viewer);
  const unseen = getFloor(state, viewer.floor)
    .entities.map((id) => state.entities[id])
    .filter((e) => e?.monster !== undefined && !e.monster.sighted && e.actor !== undefined && distance(e.pos, viewer.pos) <= radius);
  if (unseen.length === 0) return;
  const { width } = getFloor(state, viewer.floor).terrain;
  const seen = new Set(fieldOfView(state, viewer).map((p) => p.y * width + p.x));
  for (const m of unseen) {
    if (m?.monster === undefined || !seen.has(m.pos.y * width + m.pos.x)) continue;
    m.monster.sighted = true;
    emit({
      type: 'monsterSighted',
      actor: viewer.id,
      monster: m.id,
      def: m.def,
      floor: m.floor,
      pos: { x: m.pos.x, y: m.pos.y },
      ...templatesField(m),
      ...namesOf(m),
      ...(m.monster.ood === true ? { ood: true as const } : {}),
    });
  }
}

// ---------------------------------------------------------------------------------------------
// Invariants (docs/ARCHITECTURE.md §11.1)

/**
 * Dead monsters are gone: no actor outside the party stays in the run at 0 HP between steps.
 * (Fallen party members stay, at 0 HP, for the run domain.)
 */
registerInvariant('combat.noDead', (state) =>
  Object.values(state.entities)
    .filter((e) => e.actor !== undefined && e.actor.hp <= 0 && !state.party.includes(e.id))
    .map((e) => `actor ${e.id} (${actorName(e)}) is at ${e.actor?.hp} HP but still in the run`),
);

/** Monsters are monster-faction actors of a known def with a monster part, and only they have one. */
registerInvariant('combat.monsters', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    const isMonster = MONSTERS.has(e.def);
    if (isMonster && (e.actor?.faction !== 'monster' || e.monster === undefined || e.ai === undefined || e.stats === undefined)) {
      problems.push(`monster ${e.id} (${e.def}) is missing its actor, monster, ai or stats part`);
    }
    if (!isMonster && e.monster !== undefined) problems.push(`entity ${e.id} (${e.def}) has a monster part but is not a monster`);
  }
  return problems;
});

/**
 * Overlays are well formed (ETH-117): at most `MAX_TEMPLATES` known templates that fit the def,
 * known stats with finite changes, known bundles, a sane threat and loot tier, valid carried
 * items, and every stat of the monster finite.
 */
registerInvariant('combat.overlay', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    const overlay = e.monster?.overlay;
    if (overlay === undefined) continue;
    for (const p of overlayProblems(overlay, e.def)) problems.push(`monster ${e.id} (${e.def}) ${p}`);
    for (const stat of STAT_IDS) {
      const value = statValue(state, e, stat);
      if (!Number.isFinite(value)) problems.push(`monster ${e.id} (${e.def}) has ${stat} ${value}`);
    }
  }
  return problems;
});

registerInvariant('combat.groups', groupInvariantProblems);
registerInvariant('combat.patrols', patrolInvariantProblems);

/** The share of max HP under which a blow on an adventurer leaves them near death (a highlight, ETH-047). */
export const NEAR_DEATH_FRACTION = 0.25;

/** True when an `attacked` blow left an adventurer (not a monster) alive with under `NEAR_DEATH_FRACTION` of their HP. */
export function isNearDeathBlow(e: { targetDef: string; hp: number; maxHp: number }): boolean {
  return !MONSTERS.has(e.targetDef) && e.hp > 0 && e.hp < e.maxHp * NEAR_DEATH_FRACTION;
}

/**
 * A run chronicle moment (ETH-120): a blow left an adventurer near death. `actors` are the
 * adventurer and the attacker, `ids` the attacker's def, `amount` the HP left.
 */
export const CHRONICLE_NEAR_DEATH = defineChronicleKind({ id: 'nearDeath', priority: 30 });

/** Which of this domain's events are run chronicle moments. */
export const COMBAT_CHRONICLE: ChronicleRules = {
  attacked: (e) => (isNearDeathBlow(e) ? momentAt(CHRONICLE_NEAR_DEATH, e, [e.target, e.actor], [e.actorDef], { amount: e.hp }) : null),
  monsterSighted: (e) => (e.ood === true ? momentAt(CHRONICLE_OOD_SIGHTED, e, [e.actor, e.monster], [e.def]) : null),
};

/** What this domain registers with the shared code, in this order. */
export const COMBAT_DOMAIN: SimDomain<CombatTypes> = {
  actions: COMBAT_ACTIONS,
  commands: COMBAT_COMMANDS,
  init: initCombat,
  snapshot: combatSnapshot,
  conditions: [
    ...COMBAT_CONDITIONS,
    ...RECOVER_CONDITIONS,
    ...ESCAPE_CONDITIONS,
    ...ROLE_CONDITIONS,
    ...GROUP_CONDITIONS,
    ...TACTIC_ROLE_CONDITIONS,
    ...HABIT_CONDITIONS,
    ...CONTROL_CONDITIONS,
    ...STATUS_AI_CONDITIONS,
  ],
  ruleActions: [
    ...COMBAT_RULE_ACTIONS,
    ...RECOVER_RULE_ACTIONS,
    ...ROLE_RULE_ACTIONS,
    ...GROUP_RULE_ACTIONS,
    ...TACTIC_ROLE_RULE_ACTIONS,
    ...HABIT_RULE_ACTIONS,
    ...CONTROL_RULE_ACTIONS,
    ...STATUS_AI_RULE_ACTIONS,
  ],
  genSteps: [GEN_MONSTERS],
  floorPlanHooks: [RISK_PLAN_HOOK],
  triggers: [TRIGGER_HIT, TRIGGER_STRUCK],
  statProviders: [PROVIDER_OVERLAY],
  bundleSources: [SOURCE_MONSTER_INNATE, SOURCE_TEMPLATES],
  turnStart: combatTurnStart,
  turnEnd: combatTurnEnd,
  discoveries: {
    // A templated monster also discovers its templates, and which of them were met on this kind (ETH-117).
    monsterSighted: (e) =>
      MONSTERS.has(e.def)
        ? [
            { id: e.def, mark: 'seen' },
            ...(e.templates ?? []).flatMap((t) => [
              { id: t, mark: 'seen' as const },
              { id: templateMetKey(e.def, t), mark: 'seen' as const },
            ]),
          ]
        : [],
    killed: (e) => (MONSTERS.has(e.victimDef) ? [{ id: e.victimDef, mark: 'killed' }] : []),
    thrown: (e) => (ITEMS.has(e.item) ? [{ id: e.item, mark: 'used' }] : []),
  },
  chronicle: COMBAT_CHRONICLE,
  chronicleKinds: [CHRONICLE_NEAR_DEATH, CHRONICLE_OOD_SIGHTED],
};

