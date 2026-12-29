/**
 * The line a meal's tooltip adds during a run under the Ravenous Omen (ETH-053). The food's own
 * description keeps its usual numbers, so this says what the meal gives here. Nothing hidden: every
 * figure comes from content and the run's Omens.
 */
import { ITEMS, STATUS_REGENERATING, STATUSES } from '../../content';
import type { Effect, ItemDef } from '../../content';
import { ravenousEffect } from '../stats/omenEffects';
import type { RunState } from '../state';
import { bundleStatsText } from './gearVerdict';
import { mealEffects } from './foodState';

/** One effect in words: "heals 1 HP", or a status: "Hearty (Damage +1) for 30 turns". */
function effectLine(effect: Effect): string | null {
  if (effect.kind === 'heal') return `heals ${effect.amount} HP`;
  if (effect.kind !== 'applyStatus' || !STATUSES.has(effect.status)) return null;
  const status = STATUSES.get(effect.status);
  const potency = effect.potency ?? 1;
  const strength =
    status.id === STATUS_REGENERATING.id
      ? `${potency} HP a turn`
      : bundleStatsText([{ modifiers: (status.bundle?.modifiers ?? []).map((m) => ({ ...m, value: m.value * potency })) }]);
  return `${status.name}${strength === null ? '' : ` (${strength})`} for ${effect.turns} turns`;
}

/** What `def` gives in this run, or `null` when the Omen is off or it isn't food. */
export function mealNote(state: RunState, def: ItemDef): string | null {
  if (def.category !== 'food' || ravenousEffect(state) === undefined) return null;
  const effects = mealEffects(state, def);
  const heals = effects.filter((e) => e.kind === 'heal').flatMap((e) => effectLine(e) ?? []);
  const statuses = effects.filter((e) => e.kind !== 'heal').flatMap((e) => effectLine(e) ?? []);
  const parts = [...heals, ...(statuses.length === 0 ? [] : [`gives ${statuses.join(' and ')}`])];
  return parts.length === 0 ? null : `Under Ravenous, it ${parts.join(' and ')}.`;
}

/** The snapshot's notes for every food, or nothing when the Omen is off. */
export function mealNotesField(state: RunState): { mealNotes?: Record<string, string> } {
  if (ravenousEffect(state) === undefined) return {};
  const notes = ITEMS.all().flatMap((def) => {
    const note = mealNote(state, def);
    return note === null ? [] : [[def.id, note] as const];
  });
  return { mealNotes: Object.fromEntries(notes) };
}
