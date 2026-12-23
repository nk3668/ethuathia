import { healAmount, ITEMS } from '../../content';
import { ITEM_QUALITY_INFO } from '../../sim';
import type { ItemQuality, ItemView } from '../../sim';

/** A note for a Use order that would do nothing: a healing item whose type is known, for someone at full HP (ETH-244). Never for an unknown type. */
export function wasted(item: ItemView, who: string, fullHp: boolean): string {
  if (!fullHp || item.typeUnknown === true || !ITEMS.has(item.def) || healAmount(ITEMS.get(item.def)) <= 0) return '';
  return ` ${who} is at full HP, so this would be wasted.`;
}

/** Decorative glyph for an item's visible quality tier (ETH-384). Empty for common or non-gear. */
export function qualitySymbol(quality: ItemQuality | undefined): string {
  return quality === undefined ? '' : ITEM_QUALITY_INFO[quality].symbol;
}

/** Prepends `Quality: <Label>.` to an item's tooltip note for non-common gear (ETH-384). */
export function withQualityNote(quality: ItemQuality | undefined, note: string | undefined): string | undefined {
  if (quality === undefined || quality === 'common') return note;
  const label = `Quality: ${ITEM_QUALITY_INFO[quality].label}.`;
  return note === undefined || note === '' ? label : `${label} ${note}`;
}
