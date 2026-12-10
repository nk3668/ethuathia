/**
 * Selling carried items when the party leaves the dungeon (ETH-171, CLAUDE.md §3: "Gear does not
 * carry over"). On a victory or a retreat everything the living party members carry or wear, and the party stash
 * (ETH-245), is sold for Trophies at its value; on a wipe the packs are all lost, but the stash is sold at half price
 * (`stashSale`).
 *
 * - `soldOnExit` is the one predicate that says whether an item is sold. Kit items (ETH-176) and
 *   items worth nothing (quest relics) and gold are not; heirlooms (M7) will be the next exception.
 * - The price is the def's base `value` per item: enchantment and affixes don't change it yet.
 */
import { ITEM_GOLD, ITEMS, itemValueToTrophies, TOWN_SUPPLIES, townSupplyDef, VALUE_PER_TROPHY } from '../../content';
import type { RunOutcome } from '../run/result';
import type { RunState } from '../state';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { isKitItem } from './kit';
import { inventoryOf } from './inventory';
import { stashItems } from './stash';
import { wornItems } from './equipment';

/** The item sale recorded in `RunResult.extras['run.items']` (ETH-171). */
export interface ItemSaleRecord {
  /** How many items (counting each one in a stack) were sold, or lost on a wipe. */
  readonly items: number;
  /** Their summed base value. */
  readonly value: number;
  /** The Trophies it paid: `0` on a wipe. */
  readonly trophies: number;
  /** Value per Trophy (`VALUE_PER_TROPHY`). */
  readonly rate: number;
  /** The Smithy's trade bonus in percent (ETH-159), already in `trophies`; absent when there is none. */
  readonly bonus?: number;
}

/**
 * The party stash sold on a wipe (ETH-245), in `RunResult.extras['run.stash']`: the one exception to "a wipe loses what the party
 * carries" (CLAUDE.md §3). Half the value pays Trophies, with no Smithy bonus and no Omen multiplier. On a victory or a retreat the
 * stash is sold with the packs, at full price, and this record is absent.
 */
export interface StashSaleRecord {
  readonly items: number;
  /** Their summed base value, before halving. */
  readonly value: number;
  /** The Trophies it paid: half the value, rounded down once. */
  readonly trophies: number;
  readonly rate: number;
}

/** Items in the stash that are sold on the way out: kit, gold, worthless items and reagents never are. */
function stashSold(state: RunState): ItemInstance[] {
  return stashItems(state).filter(soldOnExit);
}

/** The stash's half-price sale on a wipe, or `null` when it is not a wipe or nothing in the stash sells. */
export function stashSale(state: RunState, outcome: RunOutcome): StashSaleRecord | null {
  if (outcome !== 'wipe') return null;
  const sold = stashSold(state);
  const items = sold.reduce((n, item) => n + item.qty, 0);
  if (items === 0) return null;
  const value = sold.reduce((sum, item) => sum + itemDef(item).value * item.qty, 0);
  return { items, value, trophies: itemValueToTrophies(Math.floor(value / 2), VALUE_PER_TROPHY), rate: VALUE_PER_TROPHY };
}

/** The trade bonus (percent) the run's config carries (Smithy Smelting Pit, ETH-159): 0 when none. Not Omen-multiplied. */
export function tradeBonusOf(state: RunState): number {
  const bonus = state.config.tradeBonus;
  return typeof bonus === 'number' && Number.isFinite(bonus) && bonus > 0 ? bonus : 0;
}

/** True if `item` is sold for Trophies when the party leaves. Kit, gold, worthless items, and reagents are excluded. */
export function soldOnExit(item: ItemInstance): boolean {
  if (isKitItem(item)) return false;
  const def = itemDef(item);
  return def.id !== ITEM_GOLD.id && def.category !== 'reagent' && def.value > 0;
}

/** Settlement of town-supplied and dungeon-found supplies at run end (ETH-173). */
export interface SuppliesSettlementRecord {
  readonly returned: Readonly<Record<string, number>>;
  readonly banked: Readonly<Record<string, number>>;
  readonly sold: Readonly<Record<string, number>>;
  readonly lost: Readonly<Record<string, number>>;
}

/**
 * Settles `TOWN_SUPPLIES` items carried by party members at run end (ETH-173):
 * - On `'wipe'`, every supply in any party member's pack goes into `lost`.
 * - On `'victory'` or `'retreat'`, fallen (`actor.hp <= 0`) members' supplies go into `lost`;
 *   living members' kit-marked supplies go into `returned` and non-kit finds split between
 *   `banked` (up to `supplyRoom` minus `returned`) and overflow `sold` for Trophies.
 */
export function settleSupplies(state: RunState, outcome: RunOutcome): SuppliesSettlementRecord | null {
  const returned: Record<string, number> = {};
  const foundRaw: Record<string, number> = {};
  const lost: Record<string, number> = {};
  for (const id of state.party) {
    const entity = state.entities[id];
    if (entity === undefined) continue;
    const isFallen = outcome === 'wipe' || entity.actor === undefined || entity.actor.hp <= 0;
    for (const item of inventoryOf(entity)) {
      if (townSupplyDef(item.def) === undefined) continue;
      const bucket = isFallen ? lost : isKitItem(item) ? returned : foundRaw;
      bucket[item.def] = (bucket[item.def] ?? 0) + item.qty;
    }
  }
  const banked: Record<string, number> = {};
  const sold: Record<string, number> = {};
  for (const def of TOWN_SUPPLIES) {
    const room = state.config.supplyRoom?.[def.item] ?? def.maxStock;
    const ret = returned[def.item] ?? 0;
    const fnd = foundRaw[def.item] ?? 0;
    const bank = Math.min(fnd, Math.max(0, room - ret));
    const overflow = fnd - bank;
    if (bank > 0) banked[def.item] = bank;
    if (overflow > 0) sold[def.item] = overflow;
  }
  if (
    Object.keys(returned).length === 0 &&
    Object.keys(banked).length === 0 &&
    Object.keys(sold).length === 0 &&
    Object.keys(lost).length === 0
  ) {
    return null;
  }
  return { returned, banked, sold, lost };
}

/**
 * What the party's items come to. `outcome` decides whose: the living members' on a victory or a
 * retreat (the fallen's items are lost with them), everyone's on a wipe, where it is the amount
 * lost and `trophies` is `0`. On non-wipe outcomes, dungeon-found supply overflow (`settleSupplies().sold`)
 * is sold alongside carried gear. The Trophies are rounded down once, over the whole sum.
 */
export function itemSale(state: RunState, outcome: RunOutcome): ItemSaleRecord {
  const bonus = outcome === 'wipe' ? 0 : tradeBonusOf(state);
  let items = 0;
  let value = 0;
  for (const id of state.party) {
    const entity = state.entities[id];
    if (entity === undefined) continue;
    if (outcome !== 'wipe' && (entity.actor === undefined || entity.actor.hp <= 0)) continue;
    const carried = [...inventoryOf(entity), ...wornItems(entity).map((w) => w.item)];
    for (const item of carried) {
      if (!soldOnExit(item)) continue;
      items += item.qty;
      value += itemDef(item).value * item.qty;
    }
  }
  if (outcome !== 'wipe') {
    // The party stash goes out with the packs, at full price (ETH-245); on a wipe it is sold separately (`stashSale`).
    for (const item of stashSold(state)) {
      items += item.qty;
      value += itemDef(item).value * item.qty;
    }
    const settled = settleSupplies(state, outcome);
    if (settled !== null) {
      for (const [itemId, qty] of Object.entries(settled.sold)) {
        if (qty <= 0 || !ITEMS.has(itemId)) continue;
        items += qty;
        value += ITEMS.get(itemId).value * qty;
      }
    }
  }
  return { items, value, trophies: outcome === 'wipe' ? 0 : itemValueToTrophies(value, VALUE_PER_TROPHY, bonus), rate: VALUE_PER_TROPHY, ...(bonus > 0 ? { bonus } : {}) };
}
