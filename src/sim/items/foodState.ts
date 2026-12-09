/**
 * What a meal would do for someone right now (ETH-054). Pure helpers over the actor's active
 * statuses, shared by the AI's tag resolver (`ai/abilities.ts`) and the food rules (`foodRules.ts`).
 * It imports nothing from the AI layer.
 */
import { STATUSES, statusGroup } from '../../content';
import type { Effect, ItemDef } from '../../content';
import type { Entity } from '../state';

/** A meal is not eaten while its buff has more than this many turns left (it would be wasted), unless the meal is stronger. */
export const FOOD_REFRESH_TURNS = 5;

type StatusEffect = Extract<Effect, { kind: 'applyStatus' }>;

/** The statuses eating `def` puts on the eater: its `applyStatus` effects aimed at the user. Empty for a meal that only heals. */
export function foodStatusEffects(def: ItemDef): StatusEffect[] {
  if (def.category !== 'food') return [];
  return (def.bundle?.effects ?? []).filter((e): e is StatusEffect => e.kind === 'applyStatus' && e.to !== 'other' && STATUSES.has(e.status));
}

/** What `effect` would do to `actor`: nothing (the same kind runs on with enough time and strength), a renewal, or a new buff. */
function effectGain(actor: Entity, effect: StatusEffect): 'none' | 'renews' | 'new' {
  const group = statusGroup(STATUSES.get(effect.status));
  const active = (actor.stats?.statuses ?? []).find((s) => statusGroup(STATUSES.get(s.status)) === group);
  if (active === undefined) return 'new';
  const potency = effect.potency ?? 1;
  return active.remaining > FOOD_REFRESH_TURNS && active.potency >= potency ? 'none' : 'renews';
}

/** True if eating `def` would add nothing: it has buff effects and each is already running with time to spare at equal or higher strength. */
export function foodAddsNothing(actor: Entity, def: ItemDef): boolean {
  const effects = foodStatusEffects(def);
  return effects.length > 0 && effects.every((e) => effectGain(actor, e) === 'none');
}

/** How much a meal is worth eating now: potency x turns over the effects that would change something. 0 if none would. */
export function foodWorth(actor: Entity, def: ItemDef): number {
  return foodStatusEffects(def).reduce((sum, e) => (effectGain(actor, e) === 'none' ? sum : sum + (e.potency ?? 1) * e.turns), 0);
}
