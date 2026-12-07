/**
 * Pure town-supply buying and packing helpers (ETH-173): checking affordability/stock cap, buying
 * supplies in the Guild Hall, and deducting packed supplies on `startRun`.
 */
import { ITEMS, townSupplyDef } from '../content';
import type { StartStock } from '../sim';
import { subtractCurrencies } from './currencies';
import type { Profile } from './profile';
import { currenciesFromRewards } from './runResult';
import type { Supplies } from './slices/supplies';
import { canAfford, formatCurrencies, shortfall } from './upgrades';

export type SupplyBuyCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string };

/** How many copies of `itemId` the town pantry currently holds. */
export function supplyStock(profile: Pick<Profile, 'supplies'>, itemId: string): number {
  return profile.supplies.stock[itemId] ?? 0;
}

/** Whether `itemId` can be bought once from the town pantry right now, and why if not. */
export function canBuySupply(profile: Pick<Profile, 'supplies' | 'currencies'>, itemId: string): SupplyBuyCheck {
  const def = townSupplyDef(itemId);
  if (def === undefined || !ITEMS.has(itemId)) return { ok: false, reason: `Unknown supply "${itemId}".` };
  const stock = supplyStock(profile, itemId);
  if (stock >= def.maxStock) return { ok: false, reason: `Pantry is full (${stock}/${def.maxStock}).` };
  const cost = currenciesFromRewards(def.cost);
  if (!canAfford(profile.currencies, cost)) {
    return { ok: false, reason: `Need ${formatCurrencies(shortfall(profile.currencies, cost))} more.` };
  }
  return { ok: true };
}

/** Purchases one copy of `itemId` for the town pantry. Throws if `canBuySupply` fails. */
export function buySupply(profile: Profile, itemId: string): Profile {
  const check = canBuySupply(profile, itemId);
  if (!check.ok) throw new RangeError(check.reason);
  const def = townSupplyDef(itemId);
  if (def === undefined) throw new RangeError(`Unknown supply "${itemId}"`);
  const cost = currenciesFromRewards(def.cost);
  const count = supplyStock(profile, itemId) + 1;
  return {
    ...profile,
    currencies: subtractCurrencies(profile.currencies, cost),
    supplies: {
      stock: { ...profile.supplies.stock, [itemId]: count },
    },
  };
}

/** Deducts packed `townSupplies` quantities from `supplies` when a run starts, omitting zeros. */
export function deductSupplies(supplies: Supplies, packed: readonly StartStock[]): Supplies {
  if (packed.length === 0) return supplies;
  const next: Record<string, number> = { ...supplies.stock };
  for (const { item, qty } of packed) {
    const left = Math.max(0, (next[item] ?? 0) - qty);
    if (left > 0) next[item] = left;
    else Reflect.deleteProperty(next, item);
  }
  return { stock: next };
}
