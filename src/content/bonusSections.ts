/**
 * Bonus section types (ETH-302, docs/ARCHITECTURE.md §3.6 "Bonus sections"): sealed extensions
 * that generation puts beside some floors. A type names its layout builder, which is sim code
 * registered by id (`SECTION_BUILDERS`), and how big it is. No real type is registered yet: each
 * section item (ETH-304 to ETH-308, ETH-311, ETH-312) adds its own.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import { defShape, idSchema } from './schema';

/** A section's size in tiles, its rock border included. */
export interface SectionSize {
  readonly w: number;
  readonly h: number;
}

export interface BonusSectionDef extends Def {
  /** Size beside the smallest floor (the Old Delve's 64x32) and the largest (112x56), linear by floor area between. */
  readonly size: { readonly small: SectionSize; readonly large: SectionSize };
  /** Id of the sim's layout builder, `builder.*`. */
  readonly builder: string;
  /** True for a section whose reward needs a floor below: it is never put on the last one. */
  readonly needsNextFloor?: boolean;
}

export const BONUS_SECTIONS = new Registry<BonusSectionDef>('bonus section');

/** A rock border round a hall 3 tiles wide. */
const side = z.number().int('must be a whole number').min(5, 'must be at least 5');
const sizeSchema = z.strictObject({ w: side, h: side });

export const BONUS_SECTION_KIND: ContentKind<BonusSectionDef> = {
  registry: BONUS_SECTIONS,
  schema: z.strictObject({
    ...defShape('section'),
    size: z
      .strictObject({ small: sizeSchema, large: sizeSchema })
      .refine((s) => s.small.w <= s.large.w && s.small.h <= s.large.h, { message: 'small must not be bigger than large' }),
    builder: idSchema('builder'),
    needsNextFloor: z.boolean().optional(),
  }),
  refs: (def) => [{ path: 'builder', kind: 'section builder', id: def.builder }],
};

/** Registers a section type and returns it. Its shape is checked by `validateContent`. */
export function defineBonusSection(def: BonusSectionDef): BonusSectionDef {
  return BONUS_SECTIONS.register(def);
}
