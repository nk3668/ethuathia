import { healAmount, ITEMS } from '../../content';
import { ITEM_QUALITY_INFO } from '../../sim';
import type { GearCompareKind, ItemQuality, ItemView } from '../../sim';

/** A note for a Use order that would do nothing: a healing item whose type is known, for someone at full HP (ETH-244). Never for an unknown type. */
export function wasted(item: ItemView, who: string, fullHp: boolean): string {
  if (!fullHp || item.typeUnknown === true || !ITEMS.has(item.def) || healAmount(ITEMS.get(item.def)) <= 0) return '';
  return ` ${who} is at full HP, so this would be wasted.`;
}

/** Decorative glyph for an item's visible quality tier (ETH-384). Empty for common or non-gear. */
export function qualitySymbol(quality: ItemQuality | undefined): string {
  return quality === undefined ? '' : ITEM_QUALITY_INFO[quality].symbol;
}

/** Decorative pip indicating whether candidate gear is an upgrade, downgrade, or sidegrade (ETH-384). */
export function comparePip(compare: GearCompareKind | undefined): string {
  if (compare === 'upgrade') return '▲';
  if (compare === 'downgrade') return '▼';
  if (compare === 'sidegrade') return '≈';
  return '';
}

/** Joins an item's quality label, state/scaling/training note, and gear comparison delta note (ETH-384). */
export function withQualityNote(quality: ItemQuality | undefined, note: string | undefined, compareNote?: string): string | undefined {
  const parts = [
    ...(quality !== undefined && quality !== 'common' ? [`Quality: ${ITEM_QUALITY_INFO[quality].label}.`] : []),
    ...(note !== undefined && note !== '' ? [note] : []),
    ...(compareNote !== undefined && compareNote !== '' ? [compareNote] : []),
  ];
  return parts.length === 0 ? undefined : parts.join(' ');
}
