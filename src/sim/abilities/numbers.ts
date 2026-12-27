/**
 * An ability effect's final numbers (ETH-037): the effect's own base, plus its scale (a share of an
 * attribute, the level or max HP), plus a roll of `spread`. Scaling is a pure function; the spread
 * draws once from the combat stream, so a cast's numbers are fixed before they are applied.
 */
import { Rng } from '../../core';
import type { AbilityEffect, AmountEffectKind, Effect, ZoneTickEffect } from '../../content';
import type { ActorEntity, RunState } from '../state';
import { levelOf } from '../stats/leveling';
import { attributeValue } from '../stats/attributes';
import { statValue } from '../stats/getStat';
import type { ResolvedAbility } from './state';

/** The value an effect's scale reads from `caster`. */
function scaleSource(state: RunState, caster: ActorEntity, from: NonNullable<AbilityEffect['scale']>['from']): number {
  if (from === 'level') return levelOf(caster);
  if (from === 'maxHp') return statValue(state, caster, 'hp');
  return attributeValue(caster, from);
}

/** The effect with its scaled and `abilityMod`-adjusted numbers, before any roll (what the AI weighs). At least 1. */
export function scaledEffect(state: RunState, caster: ActorEntity, entry: AbilityEffect, roll = 0, res?: ResolvedAbility): Effect {
  const { effect, scale } = entry;
  const into = scale?.into ?? 'amount';
  const baseInto = (effect as unknown as Record<string, number>)[into] ?? 1;
  const extra = scale === undefined ? 0 : scale.per * scaleSource(state, caster, scale.from);
  const rawInto = baseInto + extra + roll;
  const scaledInto = scale === undefined && roll === 0 ? baseInto : Math.max(1, scale?.round === 'round' ? Math.round(rawInto) : Math.floor(rawInto + 1e-9));

  const amtAdd = res?.effectAmountAdd ?? 0;
  const amtFor = (kind: AmountEffectKind): number => amtAdd + (res?.effectAmountFor[kind] ?? 0);
  const amtPct = res?.effectAmountPct ?? 0;
  const turnsAdd = res?.effectTurnsAdd ?? 0;
  const potencyAdd = res?.statusPotencyAdd ?? 0;
  const forStatus = (id: string): number => potencyAdd + (res?.statusPotencyFor[id] ?? 0);
  const turnsForStatus = (id: string): number => turnsAdd + (res?.statusTurnsFor[id] ?? 0);
  const extraZone = res?.extraZoneEffects ?? [];
  const hasResMods =
    amtAdd !== 0 ||
    amtPct !== 0 ||
    turnsAdd !== 0 ||
    potencyAdd !== 0 ||
    extraZone.length > 0 ||
    Object.keys(res?.effectAmountFor ?? {}).length > 0 ||
    Object.keys(res?.statusPotencyFor ?? {}).length > 0 ||
    Object.keys(res?.statusTurnsFor ?? {}).length > 0;

  if (scale === undefined && roll === 0 && !hasResMods) return effect;

  if (effect.kind === 'createZone') {
    const out: Record<string, unknown> = { ...effect };
    const baseTurns = into === 'turns' ? scaledInto : effect.turns;
    out.turns = Math.max(1, baseTurns + turnsAdd);
    const allEffects = extraZone.length > 0 ? [...effect.effects, ...extraZone] : effect.effects;
    if (hasResMods) {
      out.effects = allEffects.map((sub) => {
        const copy: Record<string, unknown> = { ...sub };
        if ('amount' in sub) {
          copy.amount = Math.max(1, Math.round((sub.amount + amtFor(sub.kind)) * (1 + amtPct / 100)));
        }
        if (sub.kind === 'applyStatus') {
          const subTurns = res?.statusTurnsFor[sub.status] ?? 0;
          if (subTurns !== 0) copy.turns = Math.max(1, sub.turns + subTurns);
          if (forStatus(sub.status) !== 0 || sub.potency !== undefined) {
            copy.potency = Math.max(0.1, Number(((sub.potency ?? 1) + forStatus(sub.status)).toFixed(4)));
          }
        }
        return copy as unknown as ZoneTickEffect;
      });
    }
    return out as unknown as Effect;
  }

  const out: Record<string, unknown> = { ...effect };
  if ('amount' in effect) {
    const baseAmt = into === 'amount' ? scaledInto : effect.amount;
    // No ability arcs (ETH-351 is worn gear only), so no talent can name it.
    out.amount = Math.max(1, Math.round((baseAmt + (effect.kind === 'arc' ? 0 : amtFor(effect.kind))) * (1 + amtPct / 100)));
  }
  if ('turns' in effect && effect.turns !== undefined) {
    const baseTurns = into === 'turns' ? scaledInto : effect.turns;
    const extraTurns = effect.kind === 'applyStatus' ? turnsForStatus(effect.status) : turnsAdd;
    out.turns = Math.max(1, baseTurns + extraTurns);
  }
  if (effect.kind === 'applyStatus' && (into === 'potency' || forStatus(effect.status) !== 0 || effect.potency !== undefined)) {
    const basePotency = into === 'potency' ? scaledInto : (effect.potency ?? 1);
    out.potency = Math.max(0.1, Number((basePotency + forStatus(effect.status)).toFixed(4)));
  }
  return out as unknown as Effect;
}

/** The effect with its numbers worked out for one cast, rolling `spread` once from the combat stream. */
export function rolledEffect(state: RunState, caster: ActorEntity, entry: AbilityEffect, res?: ResolvedAbility): Effect {
  const roll = entry.spread === undefined ? 0 : new Rng(state.rng.combat).int(-entry.spread, entry.spread);
  return scaledEffect(state, caster, entry, roll, res);
}
