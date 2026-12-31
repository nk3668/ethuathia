/**
 * Gear training (ETH-035): how well the wearer is trained with an item's family
 * (`trainingLevel`, `src/content/proficiency.ts`), as a derived item property (ETH-082's weapon
 * scaling is the other one), so combat (`getStat`), the AI's gear comparison (`compareGear`) and the
 * tooltip all read the same numbers through `gearBundleParts`:
 *
 * - **Untrained** (-1): the item keeps half of each stat's bonuses, flat ones rounded down. **Unfit**
 *   (-2): none. This covers flat and percentage bonuses. Drawbacks stay in full, so an untrained item is
 *   never worse than its own drawbacks. Weapon scaling is not touched: a weapon already scales with the
 *   wearer's attribute. Conditional bonuses and triggers are not reduced.
 * - **Gifted** (+1): +1 Accuracy on a weapon, +1 Evasion on armor.
 *
 * The penalty follows the caller's view of the item: it is worked out from the bundles `prior`
 * (the item's property parts, which skip what the viewer doesn't know when `knownOnly` is set), so
 * combat halves the true bonuses, hidden enchantments included, and the AI and tooltip halve only
 * what they can see. Identifying an item never changes how hard it really hits, and nothing leaks.
 *
 * Imports only content, `properties` types and the leaf `getStat`: `properties.ts` imports this file.
 */
import { CLASSES, gearFamily, GEAR_FAMILY_INFO, ITEMS, RACES, TRAINING_LEVEL_TEXT, trainingLevel } from '../../content';
import type { Bundle, GearFamily, ItemDef, Modifier, TrainingLevel } from '../../content';
import { scaleModifier } from '../stats/getStat';
import type { Entity } from '../state';
import type { ItemInstance } from './instance';
import type { ItemBundle, ItemDerivedProperty } from './properties';

/** How well a class and race are trained with a family, as the training property credits it. */
export interface GearTraining {
  readonly level: TrainingLevel;
  readonly source: string;
  readonly label: string;
}

/** Each class, race and family's training, worked out once (ETH-352): it depends only on content. */
const trainings = new Map<string, GearTraining>();

function gearTraining(classId: string, raceId: string, family: GearFamily): GearTraining {
  const key = `${classId} ${raceId} ${family}`;
  const cached = trainings.get(key);
  if (cached !== undefined) return cached;
  const t = trainingLevel(classId, raceId, family);
  const name = GEAR_FAMILY_INFO[family].label.toLowerCase();
  const source = t.parts.find((p) => p.step < 0)?.source ?? t.parts.find((p) => p.step > 0)?.source ?? classId;
  const label = t.level === 1 ? `Gifted with ${name}` : t.level === -1 ? `Untrained with ${name}` : t.level === -2 ? `Unfit with ${name}` : `Trained with ${name}`;
  const out: GearTraining = { level: t.level, source, label };
  // A class or race not registered yet could still be, so only a known pair is kept.
  if (CLASSES.has(classId) && RACES.has(raceId)) trainings.set(key, out);
  return out;
}

/** The training of `wearer` with `item`: absent for a wearer with no class (a monster) and for gear with no family. */
export function itemTraining(wearer: Entity | undefined, item: ItemInstance): GearTraining | null {
  const adv = wearer?.adventurer;
  if (adv === undefined) return null;
  const family = gearFamily(ITEMS.get(item.def));
  return family === undefined ? null : gearTraining(adv.classId, adv.raceId, family);
}

/**
 * "Untrained with axes: half of each bonus (flat ones rounded down); drawbacks in full (Vanguard: not trained)", for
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

/**
 * Why `wearer` gets less than full from `item`, for the AI trace: "untrained with axes (Vanguard: not
 * trained)" or "unfit with bows (Vanguard: not trained; Stonekin: poor)", or `null` if the wearer is
 * trained or gifted, or the item has no family.
 */
export function trainingShortfall(wearer: Entity | undefined, item: ItemInstance): string | null {
  const t = itemTraining(wearer, item);
  const adv = wearer?.adventurer;
  if (t === null || adv === undefined || t.level >= 0) return null;
  const why = trainingLevel(adv.classId, adv.raceId, gearFamily(ITEMS.get(item.def))).parts.map((p) => p.label).join('; ');
  return `${t.label.charAt(0).toLowerCase()}${t.label.slice(1)}${why === '' ? '' : ` (${why})`}`;
}

/**
 * Each stat's net bonus of one `op` across `bundles` and the def's own bundle (a bundle's `potency` applied),
 * for the stats whose net is a bonus: above 0 for `add` values, which are summed, and above 1 for `mul`
 * values, which are multiplied together. Everything combines first, so a curse or a negative enchantment
 * on a stat eats into that stat's bonus before the training penalty, and a net drawback is never touched.
 */
export function positiveBonuses(bundles: readonly ItemBundle[], def: ItemDef, op: Modifier['op'] = 'add'): Map<string, number> {
  const neutral = op === 'mul' ? 1 : 0;
  const net = new Map<string, number>();
  const gather = (bundle: Bundle, potency: number): void => {
    for (const m of bundle.modifiers ?? ([] as readonly Modifier[])) {
      if (m.op !== op) continue;
      const value = scaleModifier(m.op, m.value, potency);
      const before = net.get(m.stat) ?? neutral;
      net.set(m.stat, op === 'mul' ? before * value : before + value);
    }
  };
  if (def.bundle !== undefined) gather(def.bundle, 1);
  for (const p of bundles) gather(p.bundle, p.potency ?? 1);
  const totals = new Map<string, number>();
  // A multiplier and the one that cancels it can leave float dust above 1.
  for (const [stat, value] of net) if (value - neutral > 1e-9) totals.set(stat, value);
  return totals;
}

/**
 * What an untrained or unfit wearer loses from `bonuses` of one `op`; nothing at level 0 or above. Untrained
 * keeps half of each: a flat bonus rounded down, a percentage one exactly (×1.04 keeps ×1.02). Unfit keeps
 * none. A `mul` penalty is what turns the item's net multiplier into the kept one.
 */
export function trainingPenalty(level: TrainingLevel, bonuses: ReadonlyMap<string, number>, op: Modifier['op'] = 'add'): Modifier[] {
  if (level >= 0) return [];
  const out: Modifier[] = [];
  for (const [stat, total] of bonuses) {
    if (op === 'mul') {
      const kept = level === -2 ? 1 : 1 + (total - 1) / 2;
      out.push({ stat, op, value: kept / total } as Modifier);
      continue;
    }
    const lost = level === -2 ? total : total - Math.floor(total / 2);
    if (lost > 0) out.push({ stat, op, value: -lost } as Modifier);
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
    const modifiers = [...trainingPenalty(t.level, positiveBonuses(prior, def)), ...trainingPenalty(t.level, positiveBonuses(prior, def, 'mul'), 'mul')];
    return modifiers.length === 0 ? [] : [{ bundle: { modifiers }, source: t.source, label: t.label }];
  },
};
