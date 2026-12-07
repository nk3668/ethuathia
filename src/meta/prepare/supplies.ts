/**
 * The Supplies section on Prepare (ETH-173): how many town-bought reagents (such as Calling salt)
 * to pack into the next run, clamped to what the town pantry holds.
 */
import { z } from 'zod';
import { ABILITIES, CLASSES, TALENTS, TOWN_SUPPLIES, townSupplyDef } from '../../content';
import { idSchema } from '../../content/schema';
import type { Profile } from '../profile';
import { supplyStock } from '../supplies';
import { defineRunChoice } from './choice';

export interface SuppliesChoice {
  /** Desired pack count per supply item id; absent means auto-default (1 if party needs it, else 0). */
  readonly pack: Readonly<Record<string, number>>;
}

export interface PartyMemberLike {
  readonly classId?: string | null;
  readonly abilities?: readonly string[];
  readonly talents?: Readonly<Record<string, number>>;
}

/** True if any member of `party` knows (from class, abilities or talents) an ability requiring `itemId`. */
export function partyNeedsReagent(party: readonly PartyMemberLike[], itemId: string): boolean {
  return party.some((m) => {
    const ids: string[] = [];
    if (typeof m.classId === 'string' && CLASSES.has(m.classId)) {
      ids.push(...(CLASSES.get(m.classId).abilities ?? []));
    }
    if (m.abilities !== undefined) ids.push(...m.abilities);
    for (const [tId, rank] of Object.entries(m.talents ?? {})) {
      if (rank <= 0 || !TALENTS.has(tId)) continue;
      for (const g of TALENTS.get(tId).grants) {
        if (g.kind === 'ability') ids.push(g.ability);
      }
    }
    return ids.some((id) => ABILITIES.has(id) && ABILITIES.get(id).reagent === itemId);
  });
}

/**
 * How many copies of `itemId` will actually be packed for `party`: clamps explicit picks to
 * `[0, min(stock, maxPack)]`, and defaults to `1` (if `stock > 0`) when the party has an ability
 * needing `itemId`.
 */
export function effectivePackCount(
  profile: Pick<Profile, 'supplies'>,
  choice: SuppliesChoice,
  party: readonly PartyMemberLike[],
  itemId: string,
): number {
  const def = townSupplyDef(itemId);
  if (def === undefined) return 0;
  const stock = supplyStock(profile, itemId);
  if (stock <= 0) return 0;
  const limit = Math.min(stock, def.maxPack);
  if (Object.hasOwn(choice.pack, itemId)) {
    const wanted = choice.pack[itemId] ?? 0;
    return Math.max(0, Math.min(limit, Math.floor(wanted)));
  }
  return partyNeedsReagent(party, itemId) ? Math.min(limit, 1) : 0;
}

export const SUPPLIES_CHOICE = defineRunChoice<SuppliesChoice>({
  schema: z.object({ pack: z.record(idSchema('item'), z.number().int().min(0)) }),
  init: () => ({ pack: {} }),
  apply({ profile, config }, choice) {
    const packed: { item: string; qty: number }[] = [];
    for (const def of TOWN_SUPPLIES) {
      const qty = effectivePackCount(profile, choice, config.party, def.item);
      if (qty > 0) packed.push({ item: def.item, qty });
    }
    if (packed.length > 0) config.townSupplies = [...(config.townSupplies ?? []), ...packed];
  },
});
