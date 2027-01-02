/**
 * One blow from one actor at another (ETH-060, ETH-208): the rolls (`hitChance`, `rollDamage`,
 * `afterArmor`), the `hit` and `struck` triggers, and `strike`, which every melee swing, monster
 * bolt and ranged shot goes through. Abilities that "use the wielded weapon" (ETH-037) call `strike`.
 */
import { Rng } from '../../core';
import type { RunState, ActorEntity } from '../state';
import type { Emit } from '../events';
import { checkBelowHalf, fireOnce, fireTrigger, interceptDamage, TRIGGER_BELOW_HALF, TRIGGER_FIRST_BLOW } from '../stats/effects';
import { absorbShield, disablingStatus, guardingSource, lastingShield, monsterActorFields } from '../stats/statuses';
import { clampPartyVitals, statValue } from '../stats/getStat';
import type { TriggerKindDef } from '../stats/types';
import { applyConditional, conditionalFor } from './conditional';
import type { AppliedBonus } from './conditional';
import { alertMonsterOnDamage } from './groupAi';
import { AMBUSH_DAMAGE_MUL, makeNoise } from './sleep';
import { killActor, reapDead } from './death';
import { wakeDormant } from './wake';
import { namesOfIn } from './overlay';
import { distance } from './rules';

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

/**
 * Armor half-point constant (`K`) for diminishing-returns mitigation:
 * `mitigation% = armor / (armor + K)`, i.e. damage taken is `raw × K / (K + armor)`.
 * At `K = 8`, 8 armor halves physical damage, 16 reduces it by two-thirds, and 24 by three-quarters.
 */
export const ARMOR_HALF_POINT = 8;

/** The damage a blow does after `armor`: scaled by `K / (K + armor)`, rounded down, never below 1. */
export function afterArmor(raw: number, armor: number): number {
  return Math.max(1, Math.floor((raw * ARMOR_HALF_POINT) / (ARMOR_HALF_POINT + Math.max(0, armor))));
}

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

export const TRIGGER_FIRST_BLOW_DEF: TriggerKindDef = {
  id: TRIGGER_FIRST_BLOW,
  name: 'First blow',
  description: 'The first time the holder, a monster, lands a blow or has one land on it. Once for each monster. The other one in the blow is the other party.',
  tags: [],
};

export const TRIGGER_BELOW_HALF_DEF: TriggerKindDef = {
  id: TRIGGER_BELOW_HALF,
  name: 'Below half',
  description: 'The first time the holder, a monster, is left below half its HP by anything, and survives. Once for each monster.',
  tags: [],
};

/** How much a shot at an adjacent foe loses in accuracy (ETH-208): a ranged weapon is clumsy up close. */
export const POINT_BLANK_PENALTY = 2;

/** What sets one blow apart from a plain melee swing. */
export interface StrikeOptions {
  /** A bolt or a shot from a distance: the events say so. */
  ranged?: boolean;
  /** The wielded ranged weapon's def, named by the events (ETH-208). */
  weapon?: string;
  /** Taken off the attacker's accuracy for this blow (`POINT_BLANK_PENALTY`). */
  accuracyPenalty?: number;
  /** Added to the attacker's damage stat before the roll (an ability's blow, ETH-037). */
  damageBonus?: number;
  /** The ability whose blow this is: conditional modifiers that name abilities apply to it (ETH-218). */
  ability?: string;
  /** When true, bypasses the target's armor (monster bolts, ETH-166); accuracy/evasion and wards still apply. */
  ignoreArmor?: boolean;
}

/** The bonuses a blow got, for the `attacked` event: a multiplier is shown as the points it added to `base`. */
function bonusEntries(parts: readonly AppliedBonus[], stat: 'damage' | 'accuracy', base: number): { source: string; stat: 'damage' | 'accuracy'; amount: number }[] {
  return parts.map((p) => ({ source: p.source, stat, amount: p.op === 'add' ? p.value : Math.round(base * (p.value - 1)) })).filter((b) => b.amount !== 0);
}

/**
 * One blow (or, `ranged`, one bolt or shot) from `actor` at `target`: the hit roll, damage after
 * armor, the hit and struck triggers, and death. Draws from the combat stream: one roll to hit, one
 * for damage when it lands. The damage stat already includes the wielded weapon, so an ability that
 * "uses the wielded weapon" (ETH-037) calls this too.
 */
export function strike(state: RunState, actor: ActorEntity, target: ActorEntity, emit: Emit, options: StrikeOptions = {}): void {
  if (target.groveKeeper !== undefined && actor.actor.faction === 'party') return;
  const guardId = guardingSource(target);
  if (guardId !== null && guardId !== actor.id) {
    const guard = state.entities[guardId];
    if (
      guard?.actor !== undefined &&
      guard.actor.hp > 0 &&
      (guard.groveKeeper === undefined || actor.actor.faction !== 'party') &&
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
        ...namesOfIn(state, actor, target, guard),
      });
      target = guard as ActorEntity;
    }
  }
  const rng = new Rng(state.rng.combat);
  const ranged = options.ranged === true;
  const how = { ...(ranged ? { ranged: true } : {}), ...(options.weapon === undefined ? {} : { weapon: options.weapon }) };
  const accuracyBonus = conditionalFor(state, actor, target, 'accuracy', options.ability);
  const baseAccuracy = statValue(state, actor, 'accuracy') - (options.accuracyPenalty ?? 0);
  const accuracy = accuracyBonus.parts.length === 0 ? baseAccuracy : applyConditional(baseAccuracy, accuracyBonus);
  const chance = hitChance(accuracy, statValue(state, target, 'evasion'));
  // A blow on a sleeper from the party always hits, for double damage (ETH-097).
  const ambush = target.monster?.asleep === true && actor.actor.faction === 'party';
  if (ambush) emit({ type: 'ambushStrike', actor: actor.id, actorDef: actor.def, target: target.id, targetDef: target.def, floor: target.floor, pos: { x: target.pos.x, y: target.pos.y }, ...namesOfIn(state, actor, target) });
  if (!ambush && !rng.chance(chance)) {
    emit({ type: 'missed', actor: actor.id, actorDef: actor.def, target: target.id, targetDef: target.def, ...how, ...namesOfIn(state, actor, target) });
    makeNoise(state, target.floor, target.pos, emit, actor);
    return;
  }
  const damageBonus = conditionalFor(state, actor, target, 'damage', options.ability);
  const rolled = rollDamage(rng, statValue(state, actor, 'damage') + (options.damageBonus ?? 0) + damageBonus.add);
  const mul = damageBonus.mul * (ambush ? AMBUSH_DAMAGE_MUL : 1);
  const power = mul === 1 ? rolled : Math.max(1, Math.round(rolled * mul));
  const raw = options.ignoreArmor === true ? Math.max(1, power) : afterArmor(power, statValue(state, target, 'armor'));
  const bonuses = [
    ...bonusEntries(damageBonus.parts, 'damage', rolled),
    ...bonusEntries(accuracyBonus.parts, 'accuracy', baseAccuracy + accuracyBonus.add),
  ];
  const lastingBefore = lastingShield(target);
  const absorbed = absorbShield(target, raw, emit, actor.def, false, monsterActorFields(state, target));
  // What got past the timed wards into one that lasts until spent: that one stops damage only (ETH-306).
  const bellTook = lastingBefore - lastingShield(target);
  const dealt = interceptDamage(state, target, Math.min(target.actor.hp, raw - absorbed), emit);
  target.actor.hp -= dealt;
  if (target.actor.hp <= 0 && state.party.includes(target.id)) clampPartyVitals(state);
  emit({
    type: 'attacked',
    actor: actor.id,
    actorDef: actor.def,
    target: target.id,
    targetDef: target.def,
    damage: dealt,
    ...(options.ability === undefined ? {} : { abilityStrike: true }),
    hp: target.actor.hp,
    maxHp: statValue(state, target, 'hp'),
    floor: target.floor,
    pos: { x: target.pos.x, y: target.pos.y },
    ...how,
    ...(bonuses.length === 0 ? {} : { bonuses }),
    ...namesOfIn(state, actor, target),
  });
  if (dealt > 0) wakeDormant(state, target, 'damage', emit, actor);
  alertMonsterOnDamage(state, target, actor, emit);
  makeNoise(state, target.floor, target.pos, emit, actor);
  // A blow wholly absorbed by a Ward does nothing beyond the absorb (ETH-199). The Bell ward stops
  // only the damage, so a blow that reaches it still strikes and still lands its effects.
  if (dealt > 0 || bellTook > 0) {
    if (target.actor.hp > 0) fireTrigger(state, target, TRIGGER_STRUCK.id, emit, actor.id);
    // A struck effect such as Thorned or Barbed credits a lethal retaliation to the defender.
    if (actor.actor.hp <= 0 && state.entities[actor.id] !== undefined) {
      killActor(state, actor, emit, { cause: target.def, killer: target });
    }
    if (actor.actor.hp > 0) fireTrigger(state, actor, TRIGGER_HIT.id, emit, target.id);
    fireOnce(state, target, TRIGGER_FIRST_BLOW, emit, actor.id);
    fireOnce(state, actor, TRIGGER_FIRST_BLOW, emit, target.id);
  }
  checkBelowHalf(state, target, emit);
  const floor = actor.floor;
  if (state.entities[target.id] !== undefined && target.actor.hp <= 0) {
    killActor(state, target, emit, { cause: actor.def, killer: actor, ranged });
  }
  reapDead(state, floor, emit);
}

