/**
 * Reagents and town-bought supplies (ETH-173): rare catalysts consumed by high-tier abilities,
 * bought in the Guild Hall pantry or found rarely in the dungeon.
 */
import { defineItem } from './itemTypes';

export const ITEM_CALLING_SALT = defineItem({
  id: 'item.calling_salt',
  name: 'Calling salt',
  description:
    'Pale crystal salt ground with ash from a guild hearth. A Lorekeeper who knows Call Back spends a pinch of it beside a fallen ally to bring them back.',
  hint: 'A sealed packet of pale hearth-ash and crystalline salt.',
  tags: ['reagent'],
  glyph: { ch: '*', color: '#e6d8a8' },
  category: 'reagent',
  weight: 1,
  value: 100,
  stack: 5,
  loot: { weight: 0.6, minDepth: 3 },
});

/** One town-purchasable supply entry shown in the Guild Hall and packed on Prepare. */
export interface TownSupplyDef {
  readonly item: string;
  readonly cost: Readonly<Record<string, number>>;
  readonly maxStock: number;
  readonly maxPack: number;
  readonly description: string;
}

export const TOWN_SUPPLIES: readonly TownSupplyDef[] = [
  {
    item: ITEM_CALLING_SALT.id,
    cost: { trophies: 150 },
    maxStock: 10,
    maxPack: 3,
    description:
      'Carried into the dungeon for a Lorekeeper’s Call Back capstone. Unused packets return to town stock on victory or retreat, and are lost on a wipe.',
  },
];

/** The `TownSupplyDef` for `itemId`, or `undefined` if not sold as town supplies. */
export function townSupplyDef(itemId: string): TownSupplyDef | undefined {
  return TOWN_SUPPLIES.find((s) => s.item === itemId);
}
