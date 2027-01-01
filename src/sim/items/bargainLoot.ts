import { enchantmentFits, ENCHANT_IRONBOUND, ENCHANT_WILD_SWING } from '../../content';
import type { ItemDef } from '../../content';
import { Rng } from '../../core';
import type { ItemInstance } from './instance';

/** Convert a curse already rolled by gen.loot without drawing from the ordinary loot stream. */
export function applyFloorBargain(item: ItemInstance, def: ItemDef, depth: number, seed: number, floor: string, index: number): void {
  if (item.blessing !== 'cursed' || item.artifact !== undefined || item.kit === true || item.enchantments !== undefined) return;
  const bargain = [ENCHANT_WILD_SWING, ENCHANT_IRONBOUND].find((e) => depth >= (e.minDepth ?? 1) && enchantmentFits(e, def));
  if (bargain === undefined || !Rng.seeded(seed, `items/bargain/${floor}/${index}`).chance(0.25)) return;
  // This was the ordinary random curse penalty. Independent enhancements can be added later.
  delete item.enchant;
  item.enchantments = [{ id: bargain.id, level: 1 }];
}
