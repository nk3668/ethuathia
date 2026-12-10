import { healAmount, ITEMS } from '../../content';
import type { ItemView } from '../../sim';

/** A note for a Use order that would do nothing: a healing item whose type is known, for someone at full HP (ETH-244). Never for an unknown type. */
export function wasted(item: ItemView, who: string, fullHp: boolean): string {
  if (!fullHp || item.typeUnknown === true || !ITEMS.has(item.def) || healAmount(ITEMS.get(item.def)) <= 0) return '';
  return ` ${who} is at full HP, so this would be wasted.`;
}
