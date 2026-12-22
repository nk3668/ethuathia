/**
 * What an adventurer's abilities are and what state they keep (ETH-037): the ids on its
 * `adventurer.abilities`, the cooldowns on `actor.cooldowns` and the MP clock on `actor.mpClock`.
 * `resolveAbility` is the one place the numbers of an ability are read through, so talent upgrades
 * (ETH-088) can change them without touching the engine.
 */
import { ABILITIES, monsterAbilityIds, MONSTERS, TALENTS } from '../../content';
import type { AbilityDef, AbilityEffect, AmountEffectKind, ZoneTickEffect } from '../../content';
import { templatesOf } from '../combat/overlay';
import { registerInvariant } from '../invariants';
import type { ActorEntity, Entity, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { weaponRangeOf } from './neighbours';

/** MP comes back after this many own turns with no foe in sight (CLAUDE.md, option B)... */
export const MP_INTERVAL_CALM = 3;
/** ...or this many with a foe in sight. Resting adds 2 to the clock a turn instead of 1. */
export const MP_INTERVAL_FIGHT = 8;
/** The fewest turns the in-fight interval can shrink to (stat `mpRecovery`, ETH-203). */
export const MP_INTERVAL_FIGHT_MIN = 2;

/** The ability ids `entity` has: an adventurer's, or a monster's own plus its templates' (ETH-228). */
export function abilityIdsOf(entity: Entity): readonly string[] {
  if (entity.adventurer !== undefined) return entity.adventurer.abilities ?? [];
  if (entity.monster === undefined || !MONSTERS.has(entity.def)) return [];
  const def = MONSTERS.get(entity.def);
  if (def.abilities === undefined && entity.monster.overlay === undefined) return [];
  return monsterAbilityIds(def, templatesOf(entity));
}

/** The abilities `entity` has, in the order it got them. Unknown ids are skipped. */
export function abilitiesOf(entity: Entity): AbilityDef[] {
  return abilityIdsOf(entity).filter((id) => ABILITIES.has(id)).map((id) => ABILITIES.get(id));
}

/** Own turns left before `entity` can use ability `id` again; 0 when it is ready. */
export function cooldownLeft(entity: Entity, id: string): number {
  return entity.actor?.cooldowns?.[id] ?? 0;
}

/** An ability's numbers for one caster, after active talent `abilityMod` adjustments (ETH-088). */
export interface ResolvedAbility {
  /** Tiles; 0 for self. A ranged-weapon ability has the wielded weapon's range (0 without one). */
  range: number;
  radius: number;
  cooldown: number;
  mp: number;
  strikeDamageAdd: number;
  strikeDamagePct: number;
  strikeAccuracyAdd: number;
  strikeAccuracyPct: number;
  effectAmountAdd: number;
  /** Amount added to effects of one kind only (a grant with `amountKinds`, ETH-356). */
  effectAmountFor: Partial<Record<AmountEffectKind, number>>;
  effectAmountPct: number;
  effectTurnsAdd: number;
  /** Duration turns added to one named status only (a grant with `turnsStatuses`, ETH-204). */
  statusTurnsFor: Record<string, number>;
  statusPotencyAdd: number;
  /** Potency added to one named status only (a grant with `potencyStatuses`, ETH-203). */
  statusPotencyFor: Record<string, number>;
  /** Turns each kill by the caster takes off this ability's running cooldown (ETH-218). */
  cutOnKill: number;
  /** Percentage points added to the ability's `hpBelow` use-when thresholds (ETH-202). */
  hpBelowAdd: number;
  /** Self-heals also heal living visible allies within `allySplashRadius` for `allySplashPct`% (ETH-200). */
  allySplashRadius: number;
  allySplashPct: number;
  /** Effects talents add to this ability (ETH-203), run after its own, rank-multiplied where `perRank`. */
  extraEffects: AbilityEffect[];
  /** Tick effects talents add to `createZone` abilities (ETH-204). */
  extraZoneEffects: ZoneTickEffect[];
}

export function resolveAbility(state: RunState, caster: ActorEntity, def: AbilityDef): ResolvedAbility {
  let rangeAdd = 0;
  let radiusAdd = 0;
  let cooldownAdd = 0;
  let cooldownPct = 0;
  let mpAdd = 0;
  let strikeDamageAdd = 0;
  let strikeDamagePct = 0;
  let strikeAccuracyAdd = 0;
  let strikeAccuracyPct = 0;
  let effectAmountAdd = 0;
  const effectAmountFor: Partial<Record<AmountEffectKind, number>> = {};
  let effectAmountPct = 0;
  let effectTurnsAdd = 0;
  const statusTurnsFor: Record<string, number> = {};
  let statusPotencyAdd = 0;
  const statusPotencyFor: Record<string, number> = {};
  let cutOnKill = 0;
  let hpBelowAdd = 0;
  let allySplashRadius = 0;
  let allySplashPct = 0;
  const extraEffects: AbilityEffect[] = [];
  const extraZoneEffects: ZoneTickEffect[] = [];

  for (const [id, rank] of Object.entries(caster.adventurer?.talents ?? {})) {
    if (rank <= 0 || !TALENTS.has(id)) continue;
    for (const grant of TALENTS.get(id).grants) {
      if (grant.kind !== 'abilityMod' || !grant.abilities.includes(def.id)) continue;
      rangeAdd += (grant.rangeAdd ?? 0) * rank;
      radiusAdd +=
        (grant.radiusAdd ?? 0) * rank +
        (grant.radiusByRank === undefined ? 0 : (grant.radiusByRank[Math.min(rank, grant.radiusByRank.length) - 1] ?? 0));
      cooldownAdd +=
        (grant.cooldownAdd ?? 0) * rank +
        (grant.cooldownByRank === undefined ? 0 : (grant.cooldownByRank[Math.min(rank, grant.cooldownByRank.length) - 1] ?? 0));
      cooldownPct += (grant.cooldownPct ?? 0) * rank;
      mpAdd += (grant.mpAdd ?? 0) * rank;
      strikeDamageAdd += (grant.strikeDamageAdd ?? 0) * rank;
      strikeDamagePct += (grant.strikeDamagePct ?? 0) * rank;
      strikeAccuracyAdd += (grant.strikeAccuracyAdd ?? 0) * rank;
      strikeAccuracyPct += (grant.strikeAccuracyPct ?? 0) * rank;
      if (grant.amountKinds === undefined) effectAmountAdd += (grant.effectAmountAdd ?? 0) * rank;
      else for (const kind of grant.amountKinds) effectAmountFor[kind] = (effectAmountFor[kind] ?? 0) + (grant.effectAmountAdd ?? 0) * rank;
      effectAmountPct += (grant.effectAmountPct ?? 0) * rank;
      const turnsDelta =
        (grant.effectTurnsAdd ?? 0) * rank +
        (grant.effectTurnsByRank === undefined ? 0 : (grant.effectTurnsByRank[Math.min(rank, grant.effectTurnsByRank.length) - 1] ?? 0));
      if (grant.turnsStatuses === undefined) effectTurnsAdd += turnsDelta;
      else for (const st of grant.turnsStatuses) statusTurnsFor[st] = (statusTurnsFor[st] ?? 0) + turnsDelta;
      if (grant.potencyStatuses === undefined) statusPotencyAdd += (grant.statusPotencyAdd ?? 0) * rank;
      else for (const st of grant.potencyStatuses) statusPotencyFor[st] = (statusPotencyFor[st] ?? 0) + (grant.statusPotencyAdd ?? 0) * rank;
      cutOnKill += (grant.cutOnKill ?? 0) * rank;
      hpBelowAdd += (grant.hpBelowAdd ?? 0) * rank;
      allySplashRadius += (grant.allySplashRadius ?? 0) * rank;
      allySplashPct += (grant.allySplashPct ?? 0) * rank;
      for (const add of grant.addEffects ?? []) {
        const e = add.effect;
        const effect = add.perRank === true ? { ...e, turns: e.turns * rank } : e;
        extraEffects.push({ effect, ...(add.scale === undefined ? {} : { scale: add.scale }), ...(add.splashOnly === true ? { splashOnly: true as const } : {}) });
      }
      if (grant.addZoneEffects !== undefined) extraZoneEffects.push(...grant.addZoneEffects);
    }
  }

  const baseRange = def.range === 'weapon' ? weaponRangeOf(state, caster) : (def.range ?? 0);
  const range =
    def.range === undefined ? 0 : def.range === 'weapon' && baseRange === 0 ? 0 : Math.max(0, baseRange + rangeAdd);
  const baseRadius = def.radius === 'sight' ? statValue(state, caster, 'sight') : (def.radius ?? 0);
  const radius = def.radius === undefined && radiusAdd === 0 ? 0 : Math.max(0, baseRadius + radiusAdd);
  return {
    range,
    radius,
    cooldown: def.cooldown === 0 ? 0 : Math.max(1, Math.round((def.cooldown + cooldownAdd) * (1 + cooldownPct / 100))),
    mp: Math.max(0, (def.mp ?? 0) + mpAdd),
    strikeDamageAdd,
    strikeDamagePct,
    strikeAccuracyAdd,
    strikeAccuracyPct,
    effectAmountAdd,
    effectAmountFor,
    effectAmountPct,
    effectTurnsAdd,
    statusTurnsFor,
    statusPotencyAdd,
    statusPotencyFor,
    cutOnKill,
    hpBelowAdd,
    allySplashRadius,
    allySplashPct,
    extraEffects,
    extraZoneEffects,
  };
}

/**
 * The longest a cooldown on `def` may run for `caster`: the larger of the def's own and the resolved
 * one (`resolveAbility`), so a talent that lengthens a cooldown never trips the `combat.abilities`
 * invariant, and one that shortens it never makes a cooldown already running look too long. The one
 * place that bound is read; effects that change a cooldown while it runs (ETH-218) rely on it.
 */
export function cooldownCap(state: RunState, caster: ActorEntity, def: AbilityDef): number {
  return Math.max(def.cooldown, resolveAbility(state, caster, def).cooldown);
}

/** Final strike accuracy and damage bonus options passed to `strikeBlow` and AI damage scoring. */
export function strikeModifiers(
  state: RunState,
  caster: ActorEntity,
  def: AbilityDef,
  res: ResolvedAbility,
): { accuracy: number; damage: number } {
  const flatAcc = (def.strike?.accuracy ?? 0) + res.strikeAccuracyAdd;
  const flatDmg = (def.strike?.damage ?? 0) + res.strikeDamageAdd;
  const pctAcc =
    res.strikeAccuracyPct === 0 ? 0 : Math.round((statValue(state, caster, 'accuracy') + flatAcc) * (res.strikeAccuracyPct / 100));
  const pctDmg =
    res.strikeDamagePct === 0 ? 0 : Math.round((statValue(state, caster, 'damage') + flatDmg) * (res.strikeDamagePct / 100));
  return { accuracy: flatAcc + pctAcc, damage: flatDmg + pctDmg };
}

/** True if `holder` already used the `oncePerFloor` ability `id` on the floor it is on (ETH-218). */
export function usedOnThisFloor(holder: ActorEntity, id: string): boolean {
  return holder.actor.floorUses?.[id]?.includes(holder.floor) === true;
}

/** Records that `holder` used the `oncePerFloor` ability `id` on its current floor. */
export function markFloorUse(holder: ActorEntity, id: string): void {
  const uses = ((holder.actor.floorUses ??= {})[id] ??= []);
  if (!uses.includes(holder.floor)) uses.push(holder.floor);
}

/** Starts `def`'s cooldown on `caster`. */
export function startCooldown(caster: ActorEntity, def: AbilityDef, cooldown: number): void {
  (caster.actor.cooldowns ??= {})[def.id] = cooldown;
}

/**
 * Abilities are well formed: ids known and only on adventurers, cooldowns for owned abilities and
 * within the def's cooldown, MP whole and within its maximum, the clock only below maximum MP.
 */
registerInvariant('combat.abilities', (state) => {
  const problems: string[] = [];
  for (const e of Object.values(state.entities)) {
    const owned = e.adventurer !== undefined ? e.adventurer.abilities : abilityIdsOf(e);
    if (e.adventurer?.abilities !== undefined) {
      if (owned?.length === 0) problems.push(`actor ${e.id} has an empty abilities list`);
    }
    for (const id of owned ?? []) if (!ABILITIES.has(id)) problems.push(`actor ${e.id} has unknown ability "${id}"`);
    const actor = e.actor;
    if (actor === undefined) continue;
    for (const [id, left] of Object.entries(actor.cooldowns ?? {})) {
      const limit = ABILITIES.has(id) ? cooldownCap(state, e as ActorEntity, ABILITIES.get(id)) : 0;
      if (owned?.includes(id) !== true) problems.push(`actor ${e.id} has a cooldown for "${id}", which it does not have`);
      else if (!Number.isSafeInteger(left) || left < 1 || left > limit) problems.push(`actor ${e.id} has cooldown ${left} for "${id}" (limit ${limit})`);
    }
    if (actor.floorUses !== undefined && Object.keys(actor.floorUses).length === 0) {
      problems.push(`actor ${e.id} has an empty floorUses map`);
    }
    for (const [id, floors] of Object.entries(actor.floorUses ?? {})) {
      const def = ABILITIES.has(id) ? ABILITIES.get(id) : undefined;
      if (owned?.includes(id) !== true || def?.oncePerFloor !== true) problems.push(`actor ${e.id} has floor uses for "${id}", which is not one of its once-a-floor abilities`);
      else if (!Array.isArray(floors) || floors.length === 0 || new Set(floors).size !== floors.length || floors.some((f) => typeof f !== 'string' || f === '')) {
        problems.push(`actor ${e.id} has malformed floor uses for "${id}"`);
      }
    }
    if (!Number.isFinite(actor.mp) || !Number.isInteger(actor.mp) || actor.mp < 0) problems.push(`actor ${e.id} has mp ${actor.mp}`);
    else if (e.stats !== undefined && actor.mp > statValue(state, e, 'mp')) problems.push(`actor ${e.id} has mp ${actor.mp} above its maximum`);
    const clock = actor.mpClock;
    if (clock !== undefined) {
      if (!Number.isSafeInteger(clock) || clock < 0 || clock >= MP_INTERVAL_FIGHT) problems.push(`actor ${e.id} has mpClock ${clock}`);
      else if (e.stats !== undefined && actor.mp >= statValue(state, e, 'mp')) problems.push(`actor ${e.id} has an mpClock at full MP`);
    }
  }
  return problems;
});
