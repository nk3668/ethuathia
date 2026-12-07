/**
 * Pure town-supply buying and packing helpers (ETH-173): checking affordability/stock cap, buying
 * supplies in the Guild Hall, and deducting packed supplies on `startRun`.
 */
import { ITEMS, TOWN_SUPPLIES, townSupplyDef } from '../content';
import type { StartStock } from '../sim';
import { subtractCurrencies } from './currencies';
import type { Profile } from './profile';
import { currenciesFromRewards } from './runResult';
import type { Supplies } from './slices/supplies';
import { ownsTalentTrees } from './talents';
import { canAfford, formatCurrencies, shortfall } from './upgrades';

export type SupplyBuyCheck =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string };

/** How many copies of `itemId` the town pantry currently holds (0 for unknown ids, clamped to `maxStock`). */
export function supplyStock(profile: Pick<Profile, 'supplies'>, itemId: string): number {
  const def = townSupplyDef(itemId);
  if (def === undefined) return 0;
  return Math.min(def.maxStock, Math.max(0, profile.supplies.stock[itemId] ?? 0));
}

/** True once Training Grounds is owned or the pantry already holds at least one supply. */
export function suppliesUnlocked(profile: Pick<Profile, 'upgrades' | 'supplies'>): boolean {
  return ownsTalentTrees(profile) || TOWN_SUPPLIES.some((def) => supplyStock(profile, def.item) > 0);
}

/**
 * Whether `itemId` can be bought once from the town pantry right now, and why if not. While a run is
 * going (`runActive`) buying is closed: the run's `supplyRoom` was fixed at its start, so a mid-run
 * purchase could push returned and banked packets past the cap and make them vanish.
 */
export function canBuySupply(
  profile: Pick<Profile, 'supplies' | 'currencies' | 'upgrades'>,
  itemId: string,
  options: { readonly runActive?: boolean } = {},
): SupplyBuyCheck {
  const def = townSupplyDef(itemId);
  if (def === undefined || !ITEMS.has(itemId)) return { ok: false, reason: `Unknown supply "${itemId}".` };
  if (!suppliesUnlocked(profile)) return { ok: false, reason: 'Unlock Training Grounds in the Guild Hall first.' };
  if (options.runActive === true) return { ok: false, reason: 'The pantry is closed during a run: packets coming back need its room.' };
  const stock = supplyStock(profile, itemId);
  if (stock >= def.maxStock) return { ok: false, reason: `Pantry is full (${stock}/${def.maxStock}).` };
  const cost = currenciesFromRewards(def.cost);
  if (!canAfford(profile.currencies, cost)) {
    return { ok: false, reason: `Need ${formatCurrencies(shortfall(profile.currencies, cost))} more.` };
  }
  return { ok: true };
}

/** Purchases one copy of `itemId` for the town pantry. Throws if `canBuySupply` fails. */
export function buySupply(profile: Profile, itemId: string, options: { readonly runActive?: boolean } = {}): Profile {
  const check = canBuySupply(profile, itemId, options);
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

/** Deducts packed `townSupplies` quantities from `supplies` when a run starts, clamping over-cap counts and omitting zeros. */
export function deductSupplies(supplies: Supplies, packed: readonly StartStock[]): Supplies {
  if (packed.length === 0) return supplies;
  const next: Record<string, number> = { ...supplies.stock };
  for (const { item, qty } of packed) {
    const def = townSupplyDef(item);
    const raw = Math.max(0, next[item] ?? 0);
    const current = def === undefined ? raw : Math.min(def.maxStock, raw);
    const left = Math.max(0, current - qty);
    if (left > 0) next[item] = left;
    else Reflect.deleteProperty(next, item);
  }
  return { stock: next };
}
