/**
 * Bonus section types (ETH-302, docs/ARCHITECTURE.md §3.6 "Bonus sections"): sealed extensions
 * that generation puts beside some floors. A type names its layout builder, which is sim code
 * registered by id (`SECTION_BUILDERS`), and how big it is. Each section item (ETH-304 to ETH-308,
 * ETH-311, ETH-312) adds its own, in a file of its own such as `treasureVault.ts`.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { ENCOUNTERS } from './encounters';
import { FEATURES } from './features';
import type { ContentKind } from './kind';
import { defShape, idSchema, positiveInt } from './schema';

/** A section's size in tiles, its rock border included. */
export interface SectionSize {
  readonly w: number;
  readonly h: number;
}

export interface BonusSectionDef extends Def {
  /** Size beside the smallest floor (the Old Delve's 64x32) and the largest (112x56), linear by floor area between. */
  readonly size: { readonly small: SectionSize; readonly large: SectionSize };
  /**
   * The type's own gate (ETH-303): a `feature.*` id with `sealed` and `open` looks that differ in
   * character, not only in color. No two types share one.
   */
  readonly gate: string;
  /** Id of the sim's layout builder, `builder.*`. */
  readonly builder: string;
  /** The `encounter.*` the section is visited for (ETH-383): the party uses it, and its stance says what comes after. */
  readonly reward: string;
  /** True for a section whose reward needs a floor below: it is never put on the last one. */
  readonly needsNextFloor?: boolean;
  /**
   * Monsters that wait unseen in the section (ETH-307): `count` of them beside the smallest floor, more in a bigger
   * section, scaled to the floor's Danger when the first party member steps into the area the builder marks
   * (`SectionDraft.ambush`).
   */
  readonly ambush?: { readonly monster: string; readonly count: number };
  /** True for a section that mends the party: Cautious goes in while someone is hurt, not while all are well (ETH-376). */
  readonly heals?: boolean;
  /**
   * True for a section whose reward calls a fight (ETH-308). The AI uses it only when ready (the stance's
   * entry rule still holds, nobody is below the HP they flee at, the party is gathered, no threat is in
   * sight), and the visit stays open while a monster carrying a prize lives on the floor.
   */
  readonly challenge?: boolean;
}

export const BONUS_SECTIONS = new Registry<BonusSectionDef>('bonus section');

/**
 * The chance that each type is in a real run (ETH-406), rolled for each type on its own, so seven types give about 2.8
 * a run. `buildRunConfig` puts it in `RunConfig.bonusSections`, and each access chart's description states it.
 */
export const BONUS_SECTION_CHANCE = 0.4;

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
    gate: idSchema('feature'),
    builder: idSchema('builder'),
    reward: idSchema('encounter'),
    needsNextFloor: z.boolean().optional(),
    ambush: z.strictObject({ monster: idSchema('monster'), count: positiveInt }).optional(),
    heals: z.boolean().optional(),
    challenge: z.boolean().optional(),
  }),
  refs: (def) => [
    { path: 'gate', kind: 'feature', id: def.gate },
    { path: 'builder', kind: 'section builder', id: def.builder },
    { path: 'reward', kind: 'encounter', id: def.reward },
    ...(def.ambush === undefined ? [] : [{ path: 'ambush.monster', kind: 'monster', id: def.ambush.monster }]),
  ],
  check: (defs) => [...gateProblems(defs), ...rewardProblems(defs)],
};

/** A visit ends by the reward being used up, so one that never is would not end it. */
function rewardProblems(defs: readonly BonusSectionDef[]): string[] {
  return defs
    .filter((def) => ENCOUNTERS.has(def.reward) && ENCOUNTERS.get(def.reward).uses === 'unlimited') // The ref check reports an unknown one.
    .map((def) => `bonus section "${def.id}": reward "${def.reward}" needs a limited number of uses`);
}

/** Every type needs a gate of its own, readable sealed and open without color. */
function gateProblems(defs: readonly BonusSectionDef[]): string[] {
  const problems: string[] = [];
  const owners = new Map<string, string>();
  for (const def of defs) {
    const owner = owners.get(def.gate);
    if (owner !== undefined) problems.push(`bonus section "${def.id}": gate "${def.gate}" is already the gate of "${owner}"`);
    else owners.set(def.gate, def.id);
    if (!FEATURES.has(def.gate)) continue; // The ref check reports it.
    const { sealed, open } = FEATURES.get(def.gate).states ?? {};
    if (sealed === undefined || open === undefined) problems.push(`bonus section "${def.id}": gate "${def.gate}" needs a sealed and an open look`);
    else if (sealed.ch === open.ch) problems.push(`bonus section "${def.id}": gate "${def.gate}" looks the same sealed and open but for color`);
  }
  return problems;
}

/** Registers a section type and returns it. Its shape is checked by `validateContent`. */
export function defineBonusSection(def: BonusSectionDef): BonusSectionDef {
  return BONUS_SECTIONS.register(def);
}
