/**
 * The combat domain: monsters, melee attacks, damage and death (ETH-060); monster roles come
 * with ETH-040. docs/ARCHITECTURE.md, Contracts, "Combat" describes the API.
 *
 * - `monsters.ts`: monster entities from their defs, `spawnMonster`, the `gen.monsters` step.
 * - `rules.ts`: the conditions and rule actions for fighting, fleeing and wandering.
 * - `death.ts`: `killActor`, `reapDead` and `isPartyWiped`.
 * - `roles.ts`: the conditions and rule actions behind monster roles (ETH-040).
 * - Here: the events, the `attack` action, the state and snapshot slices, the
 *   turn hooks (death sweep, sightings, recovery) and the invariants.
 *
 * Never import `domains.ts` or `index.ts` from this folder.
 */
import type { Pos } from '../../core';
import { ABILITIES, eliteTierOfTemplates, FEATURE_COMPANION, FEATURE_CORPSE, FEATURE_GROUND_ZONE, FEATURE_GROVE_KEEPERS, isHatchAbility, ITEMS, MONSTERS } from '../../content';
import type { ZoneAffects } from '../../content';
import type { CommandRecord } from '../commands';
import type { SimDomain, SnapshotCtx, TurnCtx } from '../domain';
import { getFloor } from '../entities';
import { defineChronicleKind, momentAt } from '../run/chronicle';
import type { ChronicleRules } from '../run/chronicle';
import { fieldOfView, partyVisible, sightRadius } from '../perception';
import { DEFS } from '../state';
import type { ActorEntity, EntityId, Faction, FloorId, RunConfig, RunState } from '../state';
import { statValue } from '../stats/getStat';
import type { EffectHandler } from '../stats/types';
import {
  CORPSE_RULE_ACTIONS,
  decayCorpses,
  noticeCorpses,
} from './corpses';
import type { CorpseRecord, CorpseView } from './corpses';
import { reapDead } from './death';
import { ACT_COMPANION_ENGAGE, ACT_FOLLOW_LEADER, companionsSnapshot, COND_COMPANION_FAR, updateCompanions } from './companions';
import { isCompanion } from './companionParts';
import type { CompanionPart } from './companionParts';
import type { CompanionEvent, CompanionView } from './companions';
import { thrivingRegen } from './thrivingDark';
import type { DroppedLoot } from './death';
import { ABILITY_CONDITIONS, ABILITY_RULE_ACTIONS } from '../abilities/ai';
import { EFFECT_CUT_COOLDOWNS, EFFECT_RESTORE_MP } from '../abilities/mpEffects';
import { EFFECT_HATCH } from '../abilities/hatch';
import { EFFECT_PULL } from '../abilities/pull';
import { EFFECT_PUSH_BACK } from '../abilities/pushBack';
import { STILL_CONDITIONS, STILL_RULE_ACTIONS } from './stillRules';
import { EFFECT_REVIVE } from '../abilities/reviveEffects';
import { regenMonsterMp, regenMp, tickCooldowns } from '../abilities/regen';
import { interceptFall } from '../abilities/triggers';
import { TRIGGER_ABILITY_HEAL, TRIGGER_KILL } from './death';
import { EFFECT_ARC, interceptFatalSave } from './legendary';
import { scorchOnVent } from '../vents';
import '../abilities/state';
import { TRIGGER_BELOW_HALF_DEF, TRIGGER_FIRST_BLOW_DEF, TRIGGER_HIT, TRIGGER_STRUCK } from './strike';
import { SHOOT_CONDITIONS, SHOOT_RULE_ACTIONS } from './shoot';
import {
  GROUP_CONDITIONS,
  GROUP_RULE_ACTIONS,
  updateMonsterTurnState,
} from './groupAi';
import { LEASH_CONDITIONS, LEASH_RULE_ACTIONS } from './leash';
import { sleepTurn } from './sleep';
import { penalizeSleepers, SLEEP_CONDITIONS, SLEEP_RULE_ACTIONS } from './sleepRules';
import { GEN_MONSTERS } from './monsters';
import type { MonsterPart } from './monsters';
import { CHRONICLE_OOD_SIGHTED } from './ood';
import { CHRONICLE_BOSS_SLAIN, CHRONICLE_ELITE_SIGHTED, CHRONICLE_ELITE_SLAIN } from './elite';
import { isBossDef } from './boss';
import { ELITE_LOOT_HOOK } from './eliteLoot';
import { MINI_BOSS_HOOK } from './miniBoss';
import { RARE_UNIQUE_HOOK } from './rareUnique';
import { RISK_PLAN_HOOK } from './risk';
import { momentShown, namesOf, PROVIDER_OVERLAY, SOURCE_MONSTER_INNATE, SOURCE_TEMPLATES, templateMetKey, templatesField } from './overlay';
import type { ShownName } from './overlay';
import { ROLE_CONDITIONS, ROLE_RULE_ACTIONS } from './roles';
import { ROLE_SPELL_ACTIONS } from './roleSpells';
import { TACTIC_ROLE_CONDITIONS, TACTIC_ROLE_RULE_ACTIONS } from './tacticRoles';
import { HABIT_CONDITIONS, HABIT_RULE_ACTIONS } from './habitRules';
import { CONTROL_CONDITIONS, CONTROL_RULE_ACTIONS } from './controlRules';
import { adjacentEnemies, COMBAT_CONDITIONS, COMBAT_RULE_ACTIONS, distance } from './rules';
import { ESCAPE_CONDITIONS } from './escape';
import { ESCORT_CONDITIONS, ESCORT_RULE_ACTIONS } from './escort';
import { RECOVER_CONDITIONS, RECOVER_RULE_ACTIONS } from './recover';
import { STATUS_AI_CONDITIONS, STATUS_AI_RULE_ACTIONS } from './statusAi';
import {
  EFFECT_CREATE_ZONE,
  tickGroundZones,
  zonesSnapshot,
} from './zones';
import type { GroundZoneRecord, GroundZoneView, ZoneDisposition } from './zones';
import { VENT_CONDITIONS, VENT_RULE_ACTIONS } from './ventAi';
import { penalizeHarmfulZones, ZONE_CONDITIONS, ZONE_RULE_ACTIONS } from './zoneAi';
import { ZONE_HUNT_CONDITIONS, ZONE_HUNT_RULE_ACTIONS } from './zoneHunt';
import { RALLY_CONDITIONS, RALLY_RULE_ACTIONS } from './rally';
import { COMBAT_ACTIONS } from './actions';
import type { CombatRequest } from './actions';
import type { WakeReason } from './wake';
import './invariants';

export * from './actions';
export { boltName, boltOf, boltOfDef, monsterAbilityDefs } from './monsterPowers';

export * from './corpses';
export { dangerGapOverlay, ownDanger, ROUSED_ACCURACY_PER_DANGER, ROUSED_DAMAGE_PER_DANGER, ROUSED_DANGER_PER_ARMOR, ROUSED_HP_PER_DANGER, scaledToDanger } from './dangerScaling';
export * from './death';
export { habitYields } from './habitRules';
export * from './encounters';
export { surgeFloor } from './encounterSurge';
export { detectFloorRooms } from './surgeContext';
export { DEFAULT_SURGE_PROFILE, livingPartyCount, RETURN_SURGE_PARTY_COUNT_STEP, RETURN_SURGE_PARTY_TEMPLATE_STEP, returnSurgeParty } from './surgePlan';
export * from './flee';
export * from './fleeConfig';
export * from './groupAi';
export * from './monsters';
export * from './ood';
export * from './elite';
export { rollEliteCarries, withEliteLoot } from './eliteLoot';
export * from './overlay';
export * from './risk';
export * from './shoot';
export * from './strike';
export * from './roles';
export * from './roleSpells';
export * from './rules';
export * from './statusAi';
export * from './threat';
export * from './zones';
export * from './zoneAi';
export * from './zoneHunt';
export * from './zoneHold';
export * from './sleep';
export * from './sleepRules';
export * from './wake';

/**
 * How an event names the monsters in it whose overlay changes their name (ETH-117), keyed by
 * entity id (`namesOf`). Left out when no one's does, so plain monsters' events are unchanged.
 */
export type EventNames = Record<EntityId, ShownName>;

/** The events this domain emits (bodies, without `turn`). Each has wording in `ui/shell/logText/combat.ts`. */
export type CombatEvent =
  | CompanionEvent
  /**
   * `actor` hit `target` for `damage`, leaving it at `hp` of `maxHp`. `floor` and `pos` are the
   * target's place. The defs name both sides for the log after either has died. `ranged` is set
   * for a bolt from a distance (ETH-040), or a shot from a ranged weapon, whose item def is `weapon` (ETH-208).
   */
  | {
      type: 'attacked';
      actor: EntityId;
      actorDef: string;
      target: EntityId;
      targetDef: string;
      damage: number;
      /** True for a weapon strike performed as part of an ability. */
      abilityStrike?: true;
      hp: number;
      maxHp: number;
      floor: FloorId;
      pos: Pos;
      ranged?: boolean;
      weapon?: string;
      /** Conditional bonuses that applied to this blow (ETH-218), by the talent that gave them; left out when none. */
      bonuses?: readonly { source: string; stat: 'damage' | 'accuracy'; amount: number }[];
      names?: EventNames;
    }
  /** `actor` swung at (or, `ranged`, bolted) `target` and missed. */
  | { type: 'missed'; actor: EntityId; actorDef: string; target: EntityId; targetDef: string; ranged?: boolean; weapon?: string; names?: EventNames }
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
      companion?: CompanionPart['kind'];
      killer: EntityId | null;
      killerDef?: string;
      names?: EventNames;
      floor: FloorId;
      pos: Pos;
      proper?: true;
      templates?: string[];
      drops?: DroppedLoot[];
    }
  /**
   * `killer` struck the blow that killed `victim` (a monster or a party member). `byParty` is
   * true when the killer is a party member or companion; `threat` is the victim's monster threat (0 for
   * adventurers; `monsterThreat`, with its templates, ETH-117). The kills tracker credits Trophies
   * from it. `ranged` is set when the blow was a bolt (ETH-075).
   */
  | {
      type: 'killed';
      killer: EntityId;
      killerDef: string;
      byParty: boolean;
      companionKiller?: true;
      victim: EntityId;
      victimDef: string;
      companionVictim?: true;
      threat: number;
      floor: FloorId;
      pos: Pos;
      ranged?: boolean;
      /** The status whose tick killed the victim, if applicable (ETH-262). */
      status?: string;
      /** The victim was hatched (ETH-416): it counts as a kill and pays nothing. */
      hatched?: true;
      /** The victim was a Short Leash hunter (ETH-067): it counts as a kill and pays nothing. */
      hunter?: true;
      /** Classifications requested by active bounties; absent on other kills. */
      bountyMiniBoss?: true;
      bountyElite?: true;
      names?: EventNames;
    }
  /**
   * A party member (`actor`) saw `monster` (def `def`) for the first time, at `pos`. `templates`
   * (ETH-117) are the monster's template ids, which the Codex marks seen too. `ood` is set when
   * the monster spawned out-of-depth (ETH-134).
   */
  | { type: 'monsterSighted'; actor: EntityId; monster: EntityId; def: string; floor: FloorId; pos: Pos; templates?: string[]; names?: EventNames; ood?: true; asleep?: true }
  /**
   * A sleeping monster woke (ETH-097): `monster` (def `def`), because of `cause` (`by` is the party member whose step or blow did it, when known).
   * `kin` packmates of its group woke with it. When the one struck died in its sleep, `monster` is the first packmate woken. Zone wakes name the zone. Other indirect wakes have cause 'ally'.
   */
  | ({ type: 'monsterWoke'; monster: EntityId; def: string; kin: number; by?: EntityId; floor: FloorId; pos: Pos; names?: EventNames } & WakeReason)
  /**
   * The party's rally on a boss or an elite (ETH-238, `rally.ts`), one event per phase: it began (`gather`, with `other`
   * the first member still out of place), the party is gathered and `engaged` the foe, gave up after `turns` turns
   * (`gaveUp`), or `calledOff` because `other` is under attack. `actor` is whoever decided first, `foe` the foe (def `def`).
   */
  | { type: 'bossRally'; phase: 'gather' | 'engaged' | 'gaveUp' | 'calledOff'; actor: EntityId; foe: EntityId; def: string; other?: EntityId; turns?: number; floor: FloorId; pos: Pos; names?: EventNames }
  /** `actor` struck `target` in its sleep (ETH-097): the blow that follows always hits, for double damage. */
  | { type: 'ambushStrike'; actor: EntityId; actorDef: string; target: EntityId; targetDef: string; floor: FloorId; pos: Pos; names?: EventNames }
  /** An adventurer caught their breath and got back `amount` HP (natural recovery). */
  | { type: 'recovered'; actor: EntityId; amount: number }
  /**
   * `actor` tried to flee but `enemy` (def `enemyDef`), next to it, held it back: it failed its
   * `chance`% Flee check (ETH-081, Finesse) and lost the turn at `pos`.
   */
  /**
   * `actor` used its ability `ability` (ETH-037) on `targets` (the members of its affected set; for
   * a weapon blow the events of the blow follow, then the effects').
   */
  | { type: 'abilityUsed'; actor: EntityId; actorDef: string; ability: string; targets: EntityId[]; targetDef?: string; floor: FloorId; pos: Pos; names?: EventNames; /** False when a monster caster is outside party sight (ETH-422). */ visible?: false }
  /**
   * A monster's MP fell below the cost of its cheapest ability with `ability`, its last cast (ETH-228):
   * "The Grave cantor's bone-knit falters: it is spent." It fires once per drop, and can fire again after MP has come back.
   */
  | { type: 'monsterSpent'; actor: EntityId; actorDef: string; ability: string; floor: FloorId; pos: Pos; names?: EventNames }
  /**
   * A legendary's effect fired (ETH-351, `ArtifactDef.legendary.line`). `other` is the foe an `arc` forked to.
   */
  | { type: 'legendaryFired'; actor: EntityId; actorDef: string; artifact: string; other?: EntityId; otherDef?: string; floor: FloorId; pos: Pos; names?: EventNames }
  /**
   * A worn item's save kept its wearer standing (ETH-351): they are on `hp` now, of which `healed` was raised. It is
   * sent before the blow's own `attacked` or `damaged`.
   */
  | { type: 'fatalSaved'; actor: EntityId; actorDef: string; artifact: string; hp: number; healed: number; floor: FloorId; pos: Pos }
  /** `actor`'s triggered ability `ability` fired by itself (a kill, an ally about to fall: `other`, ETH-037). */
  | { type: 'abilityTriggered'; actor: EntityId; actorDef: string; ability: string; other?: EntityId; floor: FloorId; pos: Pos; /** False when a monster holder is outside party sight (ETH-422). */ visible?: false }
  /** A conditional bonus changed the amount of `ability`'s effect (ETH-218): `amount` points of `stat`, from the talent `source`. */
  | { type: 'bonusApplied'; actor: EntityId; actorDef: string; ability: string; source: string; stat: 'damage' | 'healing'; amount: number }
  /** A kill (ETH-218) or the effect of `source` (ETH-203) took `turns` off the running cooldown of `ability`, leaving `left` (0: ready). */
  | { type: 'cooldownCut'; actor: EntityId; actorDef: string; ability: string; turns: number; left: number; source?: string }
  /** `actor` regained `amount` MP from `source` (ETH-203). */
  | { type: 'mpRestored'; actor: EntityId; actorDef: string; amount: number; source: string }
  /** `actor` was pushed back `tiles` tiles from `from` to `to` by `source`; `tiles` 0 means it held its ground (ETH-037). */
  | { type: 'pushedBack'; actor: EntityId; actorDef: string; from: Pos; to: Pos; tiles: number; floor: FloorId; source: string; names?: EventNames }
  /**
   * `by` dragged `actor` `tiles` tiles from `from` to `to` with `source`; `tiles` 0 means it held its ground (ETH-415).
   * `byDef` (and the puller's entry in `names`) is omitted when the puller is outside party sight, and `visible: false`
   * marks an out-of-sight pull so the log stays silent (ETH-441).
   */
  | { type: 'pulled'; actor: EntityId; actorDef: string; by: EntityId; byDef?: string; from: Pos; to: Pos; tiles: number; floor: FloorId; source: string; names?: EventNames; visible?: false }
  /**
   * A monster brought out another (ETH-416). Only what the party can see is named: `actor` and `actorDef` with the
   * one that did it in view, `brood`, `broodDef` and `pos` with the new one in view. Not sent when neither is.
   */
  | { type: 'hatched'; actor?: EntityId; actorDef?: string; brood?: EntityId; broodDef?: string; ability?: string; floor: FloorId; pos?: Pos; names?: EventNames }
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
    }
  /** `actor` consumed a slain monster's remains (`monsterDef`), restoring `healed` HP (ETH-179). */
  | {
      type: 'corpseConsumed';
      actor: EntityId;
      monsterDef: string;
      monsterName: string;
      proper?: true;
      healed: number;
      hp: number;
      maxHp: number;
      floor: FloorId;
      pos: Pos;
    }
  /** A lasting ground zone was placed (or refreshed) on `floor` at `pos` (`ETH-209`). */
  | {
      type: 'zoneCreated';
      zoneId: number;
      name: string;
      source: string;
      faction: Faction;
      affects: ZoneAffects;
      disposition: ZoneDisposition;
      radius: number;
      turns: number;
      floor: FloorId;
      pos: Pos;
      /** Set to `false` when no tile of the zone is in party sight (`ETH-219`). */
      visible?: false;
    }
  /** A ground zone on `floor` ran out of turns or was evicted (`ETH-209`). */
  | {
      type: 'zoneExpired';
      zoneId: number;
      name: string;
      source: string;
      disposition: ZoneDisposition;
      floor: FloorId;
      pos: Pos;
      /** Set to `false` when no tile of the zone is in party sight (`ETH-219`). */
      visible?: false;
    };

/** The commands this domain accepts. */
export type CombatCommand = never;

/** This domain's slice of the run state, at `state.domains.combat`. */
export interface CombatState {
  /** Slain living monsters' bodies awaiting consumption or decay (ETH-179). Omitted when empty. */
  corpses?: CorpseRecord[];
  /** Active lasting ground zones on dungeon floors (ETH-209). Omitted when empty. */
  zones?: GroundZoneRecord[];
  /** Monotonic per-run id counter for ground zones, omitted until a zone is created. */
  nextZoneId?: number;
}

/** This domain's slice of the snapshot, at `snapshot.domains.combat`. */
export interface CombatSnapshot {
  /** Living companions across all floors, omitted when none. */
  companions?: readonly CompanionView[];
  /** Corpses on currently visible tiles of the shown floor (ETH-179). Omitted when none. */
  corpses?: readonly CorpseView[];
  /** Ground zones with at least one visible tile on the shown floor (ETH-209). Omitted when none. */
  zones?: readonly GroundZoneView[];
}

/** Optional parts this domain adds to `Entity`. */
export interface CombatParts {
  /** On monsters: per-monster combat state. */
  monster?: MonsterPart;
  companion?: CompanionPart;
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

export const COMBAT_COMMANDS: CommandRecord<CombatCommand> = {};

/** The state slice for a new run. */
export function initCombat(_config: RunConfig): CombatState {
  return {};
}

/** The snapshot slice. Shares nothing with the state. */
export function combatSnapshot({ state, floor }: SnapshotCtx): CombatSnapshot {
  const list = state.domains.combat.corpses;
  const zones = zonesSnapshot(state, floor);
  const companions = companionsSnapshot(state);
  if ((list === undefined || list.length === 0) && zones === undefined && companions.length === 0) return {};
  const corpses: CorpseView[] = [];
  if (list !== undefined && list.length > 0) {
    const visible = partyVisible(state, floor);
    const { width } = getFloor(state, floor).terrain;
    for (const c of list) {
      if (c.floor !== floor || visible.cells[c.pos.y * width + c.pos.x] !== 1) continue;
      corpses.push({
        pos: { x: c.pos.x, y: c.pos.y },
        monsterDef: c.monsterDef,
        name: c.name,
        ...(c.proper === true ? { proper: true as const } : {}),
        heal: c.heal,
        turnsLeft: c.turnsLeft,
      });
    }
  }
  return {
    ...(corpses.length > 0 ? { corpses } : {}),
    ...(zones !== undefined ? { zones } : {}),
    ...(companions.length > 0 ? { companions } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Triggers and turn hooks

/** An adventurer with no enemy next to them gets back 1 HP every this many game turns. */
export const RECOVERY_INTERVAL = 12;

/** Turn start: reap any 0 HP actors, then refresh group alerts and patrol progress for living monsters. */
function combatTurnStart(ctx: TurnCtx): void {
  const { state, actor, emit, events, eventStart } = ctx;
  tickCooldowns(ctx);
  reapDead(state, actor.floor, emit, events, eventStart);
  updateCompanions(state, emit);
  // Starting a turn on a fire vent keeps the walker alight (ETH-311).
  if (state.entities[actor.id] !== undefined) scorchOnVent(state, actor, emit);
  if (state.entities[actor.id] !== undefined && actor.actor.hp > 0 && actor.monster !== undefined && !isCompanion(actor)) {
    updateMonsterTurnState(state, actor, (sleeper) => sleepTurn(state, sleeper, emit));
    // Before statuses tick down, so the turn a fire goes out on still counts as burning.
    thrivingRegen(state, actor);
  }
}

/**
 * Turn end: deaths from the action's triggers, then for a party member, monsters it sees for
 * the first time and natural recovery.
 */
function combatTurnEnd(ctx: TurnCtx): void {
  const { state, actor, emit, events, eventStart } = ctx;
  reapDead(state, actor.floor, emit, events, eventStart);
  if (state.entities[actor.id] !== undefined && (actor.actor.faction === 'monster' || isCompanion(actor))) regenMonsterMp(ctx);
  if (state.entities[actor.id] === undefined || actor.actor.faction !== 'party' || actor.actor.hp <= 0) return;
  if (state.party.includes(actor.id)) {
    noticeMonsters(state, actor, emit);
    noticeCorpses(state, actor);
    decayCorpses(state);
    tickGroundZones(state, emit);
    regenMp(ctx);
  }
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
    .filter((e) => e?.monster !== undefined && !e.monster.sighted && !isCompanion(e) && e.actor !== undefined && distance(e.pos, viewer.pos) <= radius);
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
      ...(m.monster.asleep === true ? { asleep: true as const } : {}),
    });
  }
}

/** The share of max HP under which a blow on an adventurer leaves them near death (a highlight, ETH-047). */
export const NEAR_DEATH_FRACTION = 0.25;

/** True when an `attacked` blow left an adventurer (not a monster) alive with under `NEAR_DEATH_FRACTION` of their HP. */
export function isNearDeathBlow(e: { targetDef: string; hp: number; maxHp: number }): boolean {
  return e.targetDef === DEFS.adventurer && e.hp > 0 && e.hp < e.maxHp * NEAR_DEATH_FRACTION;
}

/**
 * A run chronicle moment (ETH-120): a blow left an adventurer near death. `actors` are the
 * adventurer and the attacker, `ids` the attacker's def, `amount` the HP left.
 */
export const CHRONICLE_NEAR_DEATH = defineChronicleKind({ id: 'nearDeath', priority: 30 });

/** A run chronicle moment (ETH-109): the party met a rare unique (Ethan). `ids` is its def. */
export const CHRONICLE_RARE_MET = defineChronicleKind({ id: 'rareMet', priority: 40 });

/** Which of this domain's events are run chronicle moments. */
export const COMBAT_CHRONICLE: ChronicleRules = {
  attacked: (e) =>
    isNearDeathBlow(e)
      ? momentAt(CHRONICLE_NEAR_DEATH, e, [e.target, e.actor], [e.actorDef], { amount: e.hp, ...momentShown(e.actorDef, e.names?.[e.actor]) })
      : null,
  // An item's save (ETH-351) is a near-death moment too: `ids` is then the artifact, not an attacker.
  fatalSaved: (e) => momentAt(CHRONICLE_NEAR_DEATH, e, [e.actor], [e.artifact], { amount: e.hp }),
  monsterSighted: (e) => {
    const extra = momentShown(e.def, e.names?.[e.monster]);
    if (MONSTERS.has(e.def) && MONSTERS.get(e.def).rare !== undefined) return momentAt(CHRONICLE_RARE_MET, e, [e.actor, e.monster], [e.def], extra);
    if (e.ood === true) return momentAt(CHRONICLE_OOD_SIGHTED, e, [e.actor, e.monster], [e.def], extra);
    return eliteTierOfTemplates(e.templates) >= 2 ? momentAt(CHRONICLE_ELITE_SIGHTED, e, [e.actor, e.monster], [e.def, ...(e.templates ?? [])], extra) : null;
  },
  // A kill of an elite or a stratum's mini-boss (ETH-052): `ids` are its def and its templates.
  died: (e) => {
    if (e.companion !== undefined) return null;
    const actors = e.killer === null ? [] : [e.killer];
    if (isBossDef(e.def)) return momentAt(CHRONICLE_BOSS_SLAIN, e, actors, [e.def]);
    if (eliteTierOfTemplates(e.templates) < 2) return null;
    const extra = momentShown(e.def, { name: e.name, ...(e.proper === true ? { proper: true as const } : {}) });
    return momentAt(CHRONICLE_ELITE_SLAIN, e, actors, [e.def, ...(e.templates ?? [])], extra);
  },
};

/** What this domain registers with the shared code, in this order. */
export const COMBAT_DOMAIN: SimDomain<CombatTypes> = {
  actions: COMBAT_ACTIONS,
  commands: COMBAT_COMMANDS,
  init: initCombat,
  snapshot: combatSnapshot,
  conditions: [
    ...COMBAT_CONDITIONS,
    COND_COMPANION_FAR,
    ...STILL_CONDITIONS,
    ...RECOVER_CONDITIONS,
    ...ESCORT_CONDITIONS,
    ...ESCAPE_CONDITIONS,
    ...ROLE_CONDITIONS,
    ...GROUP_CONDITIONS, ...LEASH_CONDITIONS,
    ...TACTIC_ROLE_CONDITIONS,
    ...SHOOT_CONDITIONS,
    ...HABIT_CONDITIONS,
    ...SLEEP_CONDITIONS,
    ...CONTROL_CONDITIONS,
    ...STATUS_AI_CONDITIONS,
    ...ZONE_CONDITIONS,
    ...VENT_CONDITIONS,
    ...ZONE_HUNT_CONDITIONS,
    ...ABILITY_CONDITIONS,
    ...RALLY_CONDITIONS,
  ],
  ruleActions: [
    ...COMBAT_RULE_ACTIONS,
    ACT_COMPANION_ENGAGE,
    ACT_FOLLOW_LEADER,
    ...STILL_RULE_ACTIONS,
    ...RECOVER_RULE_ACTIONS,
    ...ESCORT_RULE_ACTIONS,
    ...ROLE_RULE_ACTIONS,
    ...ROLE_SPELL_ACTIONS,
    ...GROUP_RULE_ACTIONS, ...LEASH_RULE_ACTIONS,
    ...TACTIC_ROLE_RULE_ACTIONS,
    ...SHOOT_RULE_ACTIONS,
    ...HABIT_RULE_ACTIONS,
    ...SLEEP_RULE_ACTIONS,
    ...CONTROL_RULE_ACTIONS,
    ...ABILITY_RULE_ACTIONS,
    ...RALLY_RULE_ACTIONS,
    ...STATUS_AI_RULE_ACTIONS,
    ...CORPSE_RULE_ACTIONS,
    ...ZONE_RULE_ACTIONS,
    ...VENT_RULE_ACTIONS,
    ...ZONE_HUNT_RULE_ACTIONS,
  ],
  genSteps: [GEN_MONSTERS],
  floorPlanHooks: [RISK_PLAN_HOOK, RARE_UNIQUE_HOOK, ELITE_LOOT_HOOK],
  stratumBossHooks: [MINI_BOSS_HOOK],
  triggers: [TRIGGER_HIT, TRIGGER_STRUCK, TRIGGER_FIRST_BLOW_DEF, TRIGGER_BELOW_HALF_DEF, TRIGGER_KILL, TRIGGER_ABILITY_HEAL],
  effectHandlers: [
    EFFECT_PUSH_BACK as EffectHandler,
    EFFECT_PULL as EffectHandler,
    EFFECT_HATCH as EffectHandler,
    EFFECT_CREATE_ZONE as EffectHandler,
    EFFECT_RESTORE_MP as EffectHandler,
    EFFECT_CUT_COOLDOWNS as EffectHandler,
    EFFECT_REVIVE as EffectHandler,
    EFFECT_ARC as EffectHandler,
  ],
  // In order: a class's own save, then an ally's, and only then an item's, so it isn't wasted (ETH-351).
  damageInterceptors: [interceptFall, interceptFatalSave],
  pathPenalties: [penalizeHarmfulZones, penalizeSleepers],
  statProviders: [PROVIDER_OVERLAY],
  bundleSources: [SOURCE_MONSTER_INNATE, SOURCE_TEMPLATES],
  turnStart: combatTurnStart,
  turnEnd: combatTurnEnd,
  discoveries: {
    companionJoined: () => [{ id: FEATURE_COMPANION.id, mark: 'seen' }],
    // A templated monster also discovers its templates, and which of them were met on this kind (ETH-117).
    monsterSighted: (e) =>
      MONSTERS.has(e.def)
        ? [
            { id: e.def, mark: 'seen' },
            { id: MONSTERS.get(e.def).family, mark: 'seen' as const },
            ...(e.templates ?? []).flatMap((t) => [
              { id: t, mark: 'seen' as const },
              { id: templateMetKey(e.def, t), mark: 'seen' as const },
            ]),
          ]
        : [],
    killed: (e) => (e.companionVictim !== true && MONSTERS.has(e.victimDef) && e.killerDef !== FEATURE_GROVE_KEEPERS.id ? [{ id: e.victimDef, mark: 'killed' }] : []),
    thrown: (e) => (ITEMS.has(e.item) ? [{ id: e.item, mark: 'used' }] : []),
    // A hatch can be cast out of sight, and its entry names both sides, so only `hatched` discovers it (ETH-416).
    // Any ability cast or triggered by an unseen monster carries `visible: false` and discovers nothing (ETH-422).
    abilityUsed: (e) => (e.visible !== false && ABILITIES.has(e.ability) && !isHatchAbility(ABILITIES.get(e.ability)) ? [{ id: e.ability, mark: 'used' }] : []),
    hatched: (e) => (e.ability !== undefined && ABILITIES.has(e.ability) ? [{ id: e.ability, mark: 'used' }] : []),
    abilityTriggered: (e) => (e.visible !== false && ABILITIES.has(e.ability) ? [{ id: e.ability, mark: 'used' }] : []),
    corpseConsumed: () => [{ id: FEATURE_CORPSE.id, mark: 'used' }],
    zoneCreated: (e) => (e.visible === false ? [] : [{ id: FEATURE_GROUND_ZONE.id, mark: 'seen' }]),
  },
  chronicle: COMBAT_CHRONICLE,
  chronicleKinds: [CHRONICLE_NEAR_DEATH, CHRONICLE_OOD_SIGHTED, CHRONICLE_RARE_MET, CHRONICLE_ELITE_SIGHTED, CHRONICLE_ELITE_SLAIN, CHRONICLE_BOSS_SLAIN],
};

