/**
 * The pack and stash hover comparison (ETH-384): a candidate piece of gear against everything it
 * would replace, in words. Display only; the AI's upgrade rules are in `gearUpgrade.ts`.
 *
 * It never states more than the player knows. Stats come from the known-only view, so hidden
 * properties are left out, and an unidentified item never gets a firm verdict: the text depends on
 * what it looks like, never on what it hides. Triggers and effects aren't numbers, so a pair that
 * has any gets the mixed verdict and says which side has them. An off-hand item under a two-handed
 * weapon can't be put on at all (the equip action refuses), so it says that instead of comparing.
 */
import { EQUIP_SLOT_INFO, isTwoHanded } from '../../content';
import type { Entity, RunState } from '../state';
import { isStatId, STAT_INFO } from '../stats/statIds';
import { isKnownCursed } from './enchant';
import { knownCursedBargain } from './bargain';
import { equippedIn, gearBundleParts, slotFor } from './equipment';
import { compareTotals, statTotals } from './gearVerdict';
import { GEAR_VALUE_EPSILON, weighTotals } from './gearValue';
import { isInstanceTypeKnown, isItemIdentified } from './identify';
import { legendaryText } from './legendary';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { itemName } from './name';

/** Verdict badge kind for comparing a pack or stash item against what is currently equipped. */
export type GearCompareKind = 'upgrade' | 'downgrade' | 'sidegrade' | 'same';

/** Concise hover comparison between a candidate piece of gear and the worn gear it would replace. */
export interface GearCompareSummary {
  readonly kind: GearCompareKind;
  /** Plain-English delta note, e.g. "▲ Upgrade vs Quilted jerkin: Armor +2, Evasion −1, Max HP +6." */
  readonly note: string;
}

/** True if the known bundles of `item` do something the stat totals don't cover. */
function hasSpecialEffect(state: RunState, entity: Entity, item: ItemInstance): boolean {
  return legendaryText(state, item) !== null || gearBundleParts(state, entity, item, true).some((p) => (p.bundle.triggers?.length ?? 0) > 0 || (p.bundle.effects?.length ?? 0) > 0);
}

/** Known-only stat totals of `items` worn together. */
function combinedTotals(state: RunState, entity: Entity, items: readonly ItemInstance[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const item of items) {
    for (const [key, value] of statTotals(state, entity, item, true, false, true) ?? []) {
      const before = out.get(key);
      out.set(key, before === undefined ? value : key.startsWith('mul:') ? before * value : before + value);
    }
  }
  return out;
}

function deltaTexts(ta: ReadonlyMap<string, number>, tb: ReadonlyMap<string, number>): string[] {
  const deltas: string[] = [];
  for (const key of new Set([...ta.keys(), ...tb.keys()])) {
    const [op = '', stat = ''] = key.split(':');
    const statLabel = isStatId(stat) ? STAT_INFO[stat].label : stat;
    if (op === 'mul') {
      const deltaPct = Math.round(((ta.get(key) ?? 1) - (tb.get(key) ?? 1)) * 100);
      if (deltaPct !== 0) deltas.push(`${statLabel} ${deltaPct > 0 ? '+' : '−'}${Math.abs(deltaPct)}%`);
    } else {
      const delta = (ta.get(key) ?? 0) - (tb.get(key) ?? 0);
      if (Math.abs(delta) > 1e-9) {
        const unit = isStatId(stat) && STAT_INFO[stat].percent === true ? '%' : '';
        deltas.push(`${statLabel} ${delta > 0 ? '+' : '−'}${Number(Math.abs(delta).toFixed(2))}${unit}`);
      }
    }
  }
  return deltas;
}

function statVerdict(ta: Map<string, number>, tb: Map<string, number>, entity: Entity): { kind: GearCompareKind; label: string } {
  const cmp = compareTotals(ta, tb);
  if (cmp === 'better') return { kind: 'upgrade', label: '▲ Upgrade' };
  if (cmp === 'worse') return { kind: 'downgrade', label: '▼ Downgrade' };
  if (cmp === 'same') return { kind: 'same', label: '= Same stats' };
  const w = weighTotals(ta, tb, entity);
  const role = w?.role === undefined ? '' : ` (${w.role})`;
  if (w !== null && w.net > GEAR_VALUE_EPSILON) return { kind: 'upgrade', label: `▲ Upgrade${role}` };
  if (w !== null && w.net < -GEAR_VALUE_EPSILON) return { kind: 'downgrade', label: `▼ Downgrade${role}` };
  return { kind: 'sidegrade', label: '≈ Sidegrade' };
}

/**
 * Visible stat-delta comparison between `item` and what `entity` would take off to wear it: the item
 * in its target slot (`slotFor`), and the off-hand item too for a two-handed weapon. `null` if it
 * isn't gear or its base type is unknown.
 */
export function gearCompareSummary(state: RunState, entity: Entity, item: ItemInstance): GearCompareSummary | null {
  const def = itemDef(item);
  if (def.gear === undefined) return null;
  if (!isInstanceTypeKnown(state, item)) return null;
  const slot = slotFor(entity, item);
  if (slot === null) return null;
  const main = slot === 'offHand' ? equippedIn(entity, 'mainHand') : null;
  if (main !== null && isTwoHanded(itemDef(main))) {
    const blocker = itemName(state, main, entity);
    const why = `take off ${blocker} first, as it takes both hands.`;
    return isKnownCursed(state, item)
      ? { kind: 'downgrade', note: `▼ Cursed. Can't be equipped yet: ${why}` }
      : { kind: 'sidegrade', note: `≈ Can't equip yet: ${why}` };
  }
  const worn = equippedIn(entity, slot);
  const off = slot === 'mainHand' && isTwoHanded(def) ? equippedIn(entity, 'offHand') : null;
  const replaced = [worn, off].filter((i): i is ItemInstance => i !== null);
  const ta = combinedTotals(state, entity, [item]);
  const tb = combinedTotals(state, entity, replaced);

  const names = replaced.map((i) => itemName(state, i, entity));
  const target = names.length === 0 ? `empty ${EQUIP_SLOT_INFO[slot].label.toLowerCase()} slot` : names.join(' and ');

  // The flag alone decides, never whether anything is hidden under it.
  const unknown = [item, ...replaced].some((i) => !isItemIdentified(state, i));
  const special = [
    ...(hasSpecialEffect(state, entity, item) ? [{ item, name: 'this item' }] : []),
    ...replaced.filter((i) => hasSpecialEffect(state, entity, i)).map((i) => ({ item: i, name: itemName(state, i, entity) })),
  ];

  let verdict: { kind: GearCompareKind; label: string };
  const bargain = knownCursedBargain(state, item);
  if (isKnownCursed(state, item) && bargain === undefined) verdict = { kind: 'downgrade', label: '▼ Cursed' };
  else if (unknown) verdict = { kind: 'sidegrade', label: '≈ Uncertain' };
  else if (special.length > 0) verdict = { kind: 'sidegrade', label: '≈ Sidegrade' };
  else verdict = statVerdict(ta, tb, entity);

  const deltas = deltaTexts(ta, tb);
  const sentences = [
    ...(bargain === undefined ? [] : ['Cursed. Equipping locks the slot until cleansed.']),
    deltas.length > 0
      ? `${verdict.label} vs ${target}: ${deltas.join(', ')}.`
      : verdict.kind === 'same'
        ? `= Same stats as ${target}.`
        : `${verdict.label} vs ${target}.`,
    ...(unknown ? ['Covers known stats only.'] : []),
    // A legendary's effect is known and written out (ETH-351); anything else is only said to be there.
    ...special.map(({ item: of, name }) => {
      const subject = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
      const legendary = legendaryText(state, of);
      return legendary === null ? `${subject} has a special effect these numbers don't cover.` : `${subject}’s effect: ${legendary}`;
    }),
  ];
  return { kind: verdict.kind, note: sentences.join(' ') };
}
