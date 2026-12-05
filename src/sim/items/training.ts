/**
 * Gear training (ETH-035): how well the wearer is trained with an item's family
 * (`trainingLevel`, `src/content/proficiency.ts`), as a derived item property (ETH-082's weapon
 * scaling is the other one), so combat (`getStat`), the AI's gear comparison (`compareGear`) and the
 * tooltip all read the same numbers through `gearBundleParts`:
 *
 * - **Untrained** (-1): the item keeps half of each stat's bonuses, rounded down. **Unfit** (-2): none.
 *   Drawbacks (negative modifiers) stay in full, so an untrained item is never worse than its own
 *   drawbacks. Weapon scaling is not touched: a weapon already scales with the wearer's attribute.
 * - **Gifted** (+1): +1 Accuracy on a weapon, +1 Evasion on armor.
 *
 * The penalty follows the caller's view of the item: it is worked out from the bundles `prior`
 * (the item's property parts, which skip what the viewer doesn't know when `knownOnly` is set), so
 * combat halves the true bonuses, hidden enchantments included, and the AI and tooltip halve only
 * what they can see. Identifying an item never changes how hard it really hits, and nothing leaks.
 *
 * Imports only content and `properties` types: `properties.ts` imports this file.
 */
import { gearFamily, GEAR_FAMILY_INFO, ITEMS, TRAINING_LEVEL_TEXT, trainingLevel } from '../../content';
import type { Bundle, ItemDef, Modifier, TrainingLevel } from '../../content';
import type { Entity } from '../state';
import type { ItemInstance } from './instance';
import type { ItemBundle, ItemDerivedProperty } from './properties';

/** The training of `wearer` with `item`: absent for a wearer with no class (a monster) and for gear with no family. */
export function itemTraining(wearer: Entity | undefined, item: ItemInstance): { level: TrainingLevel; source: string; label: string } | null {
  const adv = wearer?.adventurer;
  if (adv === undefined) return null;
  const family = gearFamily(ITEMS.get(item.def));
  if (family === undefined) return null;
  const t = trainingLevel(adv.classId, adv.raceId, family);
  const name = GEAR_FAMILY_INFO[family].label.toLowerCase();
  const source = t.parts.find((p) => p.step < 0)?.source ?? t.parts.find((p) => p.step > 0)?.source ?? adv.classId;
  const label = t.level === 1 ? `Gifted with ${name}` : t.level === -1 ? `Untrained with ${name}` : t.level === -2 ? `Unfit with ${name}` : `Trained with ${name}`;
  return { level: t.level, source, label };
}

/**
 * "Untrained with axes: half of each bonus, rounded down; drawbacks in full (Vanguard: not trained)", for
 * the item tooltip (ETH-035), or `null` for gear with no family and for a wearer with no class. Always
 * words, so a level never rests on color.
 */
export function trainingText(wearer: Entity | undefined, item: ItemInstance): string | null {
  const t = itemTraining(wearer, item);
  const adv = wearer?.adventurer;
  if (t === null || adv === undefined) return null;
  const family = gearFamily(ITEMS.get(item.def));
  if (family === undefined) return null;
  const why = trainingLevel(adv.classId, adv.raceId, family).parts.map((p) => p.label).join('; ');
  return `${t.label}: ${TRAINING_LEVEL_TEXT[t.level]}${why === '' ? '' : ` (${why})`}.`;
}

/** Each stat's total positive flat bonus across `bundles` (a bundle's `potency` applied). */
export function positiveBonuses(bundles: readonly ItemBundle[], def: ItemDef): Map<string, number> {
  const totals = new Map<string, number>();
  const add = (bundle: Bundle, potency: number): void => {
    for (const m of bundle.modifiers ?? ([] as readonly Modifier[])) {
      if (m.op !== 'add') continue;
      const value = m.value * potency;
      if (value > 0) totals.set(m.stat, (totals.get(m.stat) ?? 0) + value);
    }
  };
  if (def.bundle !== undefined) add(def.bundle, 1);
  for (const p of bundles) add(p.bundle, p.potency ?? 1);
  return totals;
}

/** What an untrained or unfit wearer loses from `bonuses`: half of each, rounded up (so half is kept, rounded down), or all of it. */
export function trainingPenalty(level: TrainingLevel, bonuses: ReadonlyMap<string, number>): Modifier[] {
  const out: Modifier[] = [];
  for (const [stat, total] of bonuses) {
    const lost = level === -2 ? total : total - Math.floor(total / 2);
    if (lost > 0) out.push({ stat, op: 'add', value: -lost } as Modifier);
  }
  return out;
}

/** The training property: a penalty for untrained gear, a bonus for gifted. */
export const PROP_TRAINING: ItemDerivedProperty = {
  id: 'prop.training',
  bundles({ item, wearer }, prior) {
    const t = itemTraining(wearer, item);
    if (t === null || t.level === 0) return [];
    const def = ITEMS.get(item.def);
    if (t.level === 1) {
      const family = gearFamily(def);
      const stat = family !== undefined && GEAR_FAMILY_INFO[family].kind === 'weapon' ? 'accuracy' : 'evasion';
      return [{ bundle: { modifiers: [{ stat, op: 'add', value: 1 } as Modifier] }, source: t.source, label: t.label }];
    }
    const modifiers = trainingPenalty(t.level, positiveBonuses(prior, def));
    return modifiers.length === 0 ? [] : [{ bundle: { modifiers }, source: t.source, label: t.label }];
  },
};
