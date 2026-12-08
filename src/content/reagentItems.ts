/**
 * Reagents and town-bought supplies (ETH-173): rare catalysts consumed by high-tier abilities,
 * bought in the Guild Hall pantry or found rarely in the dungeon.
 */
import { defineItem, ITEMS } from './itemTypes';
import { CURRENCY_KEY } from './upgrades';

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
    // Nate 2026-12-07: one packet a run for now; a later unlock may raise it to 2 or 3.
    maxPack: 1,
    description:
      'Carried into the dungeon for a Lorekeeper’s Call Back capstone. Unused packets return to town stock on victory or retreat (up to the pantry cap; overflow sells for Trophies), and are lost on a wipe or if carried by a fallen adventurer.',
  },
];

/** Validates `TOWN_SUPPLIES` entries against item defs, currencies, and stock/pack bounds. */
export function townSupplyProblems(supplies: readonly TownSupplyDef[] = TOWN_SUPPLIES): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const s of supplies) {
    if (seen.has(s.item)) problems.push(`duplicate item "${s.item}"`);
    seen.add(s.item);
    if (!ITEMS.has(s.item)) {
      problems.push(`"${s.item}": unknown item`);
    } else if (ITEMS.get(s.item).category !== 'reagent') {
      problems.push(`"${s.item}": item category must be "reagent"`);
    }
    const entries = Object.entries(s.cost);
    if (entries.length === 0) {
      problems.push(`"${s.item}": cost must not be empty`);
    } else {
      for (const [currency, amount] of entries) {
        if (!CURRENCY_KEY.test(currency)) {
          problems.push(`"${s.item}": invalid cost currency "${currency}"`);
        }
        if (!Number.isSafeInteger(amount) || amount <= 0) {
          problems.push(`"${s.item}": cost for "${currency}" must be a positive integer`);
        }
      }
    }
    if (!Number.isSafeInteger(s.maxStock) || s.maxStock <= 0) {
      problems.push(`"${s.item}": maxStock must be a positive integer`);
    }
    if (!Number.isSafeInteger(s.maxPack) || s.maxPack <= 0) {
      problems.push(`"${s.item}": maxPack must be a positive integer`);
    } else if (Number.isSafeInteger(s.maxStock) && s.maxStock > 0 && s.maxPack > s.maxStock) {
      problems.push(`"${s.item}": maxPack (${s.maxPack}) must not exceed maxStock (${s.maxStock})`);
    }
    if (s.description.trim() === '') {
      problems.push(`"${s.item}": description must not be empty`);
    }
  }
  return problems;
}

/** The `TownSupplyDef` for `itemId`, or `undefined` if not sold as town supplies. */
export function townSupplyDef(itemId: string): TownSupplyDef | undefined {
  return TOWN_SUPPLIES.find((s) => s.item === itemId);
}
