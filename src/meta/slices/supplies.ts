/**
 * The `supplies` slice (ETH-173): town-stored consumables and reagents bought between runs (e.g.
 * Calling salt for Call Back), packed into the dungeon on Prepare and banked back on exit.
 */
import { z } from 'zod';
import { TOWN_SUPPLIES, townSupplyDef } from '../../content';
import type { RunResult } from '../../sim';
import { defineSlice } from '../slice';

export interface Supplies {
  /** Owned count per supply item id (`item.*`). Zero entries are omitted. */
  readonly stock: Readonly<Record<string, number>>;
}

const stockSchema = z.record(z.string(), z.number().int().positive()).superRefine((stock, ctx) => {
  for (const [itemId, qty] of Object.entries(stock)) {
    const def = townSupplyDef(itemId);
    if (def === undefined) {
      ctx.addIssue({ code: 'custom', path: [itemId], message: `unknown supply "${itemId}"` });
    } else if (qty > def.maxStock) {
      ctx.addIssue({ code: 'custom', path: [itemId], message: `${qty} exceeds max stock ${def.maxStock}` });
    }
  }
});

const suppliesExtrasSchema = z.object({
  returned: z.record(z.string(), z.number().int().nonnegative()).optional(),
  found: z.record(z.string(), z.number().int().nonnegative()).optional(),
});

/** Adds returned town supplies and dungeon-found supplies back into town stock (up to each supply's cap). Lost on wipe. */
export function recordSupplies(slice: Supplies, result: RunResult): Supplies {
  if (result.outcome === 'wipe') return slice;
  const parsed = suppliesExtrasSchema.safeParse(result.extras['run.supplies']);
  if (!parsed.success) return slice;
  const next: Record<string, number> = { ...slice.stock };
  for (const def of TOWN_SUPPLIES) {
    const add = (parsed.data.returned?.[def.item] ?? 0) + (parsed.data.found?.[def.item] ?? 0);
    if (add <= 0) continue;
    const total = Math.min(def.maxStock, (next[def.item] ?? 0) + add);
    if (total > 0) next[def.item] = total;
  }
  return { stock: next };
}

export const suppliesSlice = defineSlice<Supplies>({
  version: 1,
  schema: z.object({ stock: stockSchema }),
  init: () => ({ stock: {} }),
  onRunResult: (supplies, result) => recordSupplies(supplies, result),
});
