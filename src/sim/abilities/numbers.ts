/**
 * An ability effect's final numbers (ETH-037): the effect's own base, plus its scale (a share of an
 * attribute, the level or max HP), plus a roll of `spread`. Scaling is a pure function; the spread
 * draws once from the combat stream, so a cast's numbers are fixed before they are applied.
 */
import { Rng } from '../../core';
import type { AbilityEffect, Effect } from '../../content';
import type { ActorEntity, RunState } from '../state';
import { levelOf } from '../stats/leveling';
import { attributeValue } from '../stats/attributes';
import { statValue } from '../stats/getStat';

/** The value an effect's scale reads from `caster`. */
function scaleSource(state: RunState, caster: ActorEntity, from: NonNullable<AbilityEffect['scale']>['from']): number {
  if (from === 'level') return levelOf(caster);
  if (from === 'maxHp') return statValue(state, caster, 'hp');
  return attributeValue(caster, from);
}

/** The effect with its scaled number, before any roll (what the AI weighs). At least 1. */
export function scaledEffect(state: RunState, caster: ActorEntity, entry: AbilityEffect, roll = 0): Effect {
  const { effect, scale } = entry;
  const into = scale?.into ?? 'amount';
  const base = (effect as unknown as Record<string, number>)[into] ?? 1;
  const extra = scale === undefined ? 0 : scale.per * scaleSource(state, caster, scale.from);
  const raw = base + extra + roll;
  const value = Math.max(1, scale?.round === 'round' ? Math.round(raw) : Math.floor(raw + 1e-9));
  if (scale === undefined && roll === 0) return effect;
  return { ...effect, [into]: value } as Effect;
}

/** The effect with its numbers worked out for one cast, rolling `spread` once from the combat stream. */
export function rolledEffect(state: RunState, caster: ActorEntity, entry: AbilityEffect): Effect {
  const roll = entry.spread === undefined ? 0 : new Rng(state.rng.combat).int(-entry.spread, entry.spread);
  return scaledEffect(state, caster, entry, roll);
}
