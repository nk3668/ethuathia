/**
 * What a meal does in this run (ETH-053) and would do for someone right now (ETH-054). Pure helpers
 * shared by the `use` action, the AI's tag resolver (`ai/abilities.ts`) and the food rules. Every
 * reader of a meal's effects goes through `mealAsEaten`, so the Ravenous Omen is applied in one
 * place. It imports nothing from the AI layer.
 */
import { healAmount, STATUSES, statusGroup } from '../../content';
import type { Effect, ItemDef } from '../../content';
import { scaledAmount } from '../stats/effects';
import { ravenousEffect } from '../stats/omenEffects';
import type { Entity, RunState } from '../state';

/** A meal is not eaten while its buff has more than this many turns left (it would be wasted), unless the meal is stronger. */
export const FOOD_REFRESH_TURNS = 5;

type StatusEffect = Extract<Effect, { kind: 'applyStatus' }>;

/**
 * How using `def` runs in this run: its effects, and what multiplies their turns and amounts (on top of
 * a blessing or curse, so the two round once). Only food changes, and only under the Ravenous Omen,
 * which may also cap a status's strength. Anything else is the def's own effects at 1.
 */
export function mealAsEaten(state: RunState, def: ItemDef): { effects: readonly Effect[]; potency: number } {
  const effects = def.bundle?.effects ?? [];
  const omen = def.category === 'food' ? ravenousEffect(state) : undefined;
  if (omen === undefined) return { effects, potency: 1 };
  const cap = omen.maxPotency;
  return {
    effects: cap === undefined ? effects : effects.map((e) => (e.kind === 'applyStatus' && (e.potency ?? 1) > cap ? { ...e, potency: cap } : e)),
    potency: omen.scale,
  };
}

/** `mealAsEaten` with the numbers worked out, as eating a plain copy gives them: what the AI and the tooltip read. */
export function mealEffects(state: RunState, def: ItemDef): readonly Effect[] {
  const { effects, potency } = mealAsEaten(state, def);
  if (potency === 1) return effects;
  return effects.map((e) =>
    e.kind === 'heal' ? { ...e, amount: scaledAmount(e.amount, potency) } : e.kind === 'applyStatus' ? { ...e, turns: scaledAmount(e.turns, potency) } : e,
  );
}

/** `healAmount` of `def` as this run applies it. */
export function mealHeal(state: RunState, def: ItemDef): number {
  return healAmount({ ...def, bundle: { ...def.bundle, effects: [...mealEffects(state, def)] } });
}

/** A "don't renew with more than this left" limit for `def`: shortened food shortens it by the same share. */
export function mealRefreshTurns(state: RunState, def: ItemDef, turns: number): number {
  return turns * mealAsEaten(state, def).potency;
}

/**
 * Under the Ravenous Omen a meal is also not renewed while a buff it would give for `turns` still has
 * half that long or more to run: the shortened margin alone would let a very short meal (a honey cake)
 * be eaten again with most of the last one unused. Never true for other items or without the Omen.
 */
function mostlyUnused(state: RunState, def: ItemDef, remaining: number, turns: number): boolean {
  return def.category === 'food' && ravenousEffect(state) !== undefined && remaining * 2 >= turns;
}

/** `mostlyUnused` for one status `def` gives, for callers that look at a single running status. */
export function mealStillFresh(state: RunState, def: ItemDef, status: string, remaining: number): boolean {
  return mealEffects(state, def).some((e) => e.kind === 'applyStatus' && e.status === status && mostlyUnused(state, def, remaining, e.turns));
}

/** The statuses eating `def` puts on the eater: its `applyStatus` effects aimed at the user. Empty for a meal that only heals. */
export function foodStatusEffects(state: RunState, def: ItemDef): StatusEffect[] {
  if (def.category !== 'food') return [];
  return mealEffects(state, def).filter((e): e is StatusEffect => e.kind === 'applyStatus' && e.to !== 'other' && STATUSES.has(e.status));
}

/** What `effect` would do to `actor`: nothing (the same kind runs on with enough time and strength), a renewal, or a new buff. */
function effectGain(state: RunState, def: ItemDef, actor: Entity, effect: StatusEffect): 'none' | 'renews' | 'new' {
  const group = statusGroup(STATUSES.get(effect.status));
  const active = (actor.stats?.statuses ?? []).find((s) => statusGroup(STATUSES.get(s.status)) === group);
  if (active === undefined) return 'new';
  const potency = effect.potency ?? 1;
  const enough = active.remaining > mealRefreshTurns(state, def, FOOD_REFRESH_TURNS) || mostlyUnused(state, def, active.remaining, effect.turns);
  return enough && active.potency >= potency ? 'none' : 'renews';
}

/** True if eating `def` would add nothing: it has buff effects and each is already running with time to spare at equal or higher strength. */
export function foodAddsNothing(state: RunState, actor: Entity, def: ItemDef): boolean {
  const effects = foodStatusEffects(state, def);
  return effects.length > 0 && effects.every((e) => effectGain(state, def, actor, e) === 'none');
}

/** How much a meal is worth eating now: potency x turns over the effects that would change something. 0 if none would. */
export function foodWorth(state: RunState, actor: Entity, def: ItemDef): number {
  return foodStatusEffects(state, def).reduce((sum, e) => (effectGain(state, def, actor, e) === 'none' ? sum : sum + (e.potency ?? 1) * e.turns), 0);
}
