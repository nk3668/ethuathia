import { z } from 'zod';
import { modifierSchema } from './bundles';
import type { Bundle, Modifier } from './bundles';
import { isWeighedChange } from './gearWeights';
import { positiveInt } from './schema';

/** A piece's normal bundle is the bargain while cursed. Cleansing replaces that bundle. */
export interface CurseBargain {
  readonly cleansed: { readonly modifiers: readonly Modifier[] };
  /** How much armor an adventurer needs after putting it on for the AI to accept the lock. */
  readonly minArmor?: number;
}

export const curseBargainSchema: z.ZodType<CurseBargain> = z.strictObject({
  cleansed: z.strictObject({ modifiers: z.array(modifierSchema).min(1) }),
  minArmor: positiveInt.optional(),
});

/** The baseline can judge only unconditional, weighed stat changes on these two bundles. */
export function validCurseBargain(cursed: Bundle, bargain: CurseBargain): boolean {
  return cursed.conditional === undefined && cursed.effects === undefined && cursed.triggers === undefined &&
    (cursed.modifiers?.length ?? 0) > 0 && [...(cursed.modifiers ?? []), ...bargain.cleansed.modifiers].every((m) => isWeighedChange(m.op, m.stat));
}
