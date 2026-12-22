/**
 * Affixes (ETH-045): the light "magic item" system. An affix is a bundle with a value range that
 * an item rolls on top of its base type: a prefix ("Brutal") or a suffix ("of Embers"). Items carry
 * `{ id, roll }` entries (`prop.affixes`); a roll is a whole number of "points" inside the tier range
 * for the depth the item was found at, and the effect is the one-point `bundle` scaled by the roll
 * (modifiers linearly, triggers at `potency = roll`), exactly as an enchantment rank is.
 *
 * Affixes are a separate system from the special enchantments in `enchantments.ts`, which stay as
 * they are. An item may carry both; `bundleKeys` keeps the two from stacking the same stat.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { bundleRefs, bundleSchema } from './bundles';
import type { Bundle } from './bundles';
import { ENCHANT_TARGETS } from './enchantments';
import type { EnchantTarget } from './enchantments';
import type { ItemDef } from './items';
import type { ContentKind } from './kind';
import { defShape, nonNegativeInt, positiveInt } from './schema';

export const AFFIX_SLOTS = ['prefix', 'suffix'] as const;
export type AffixSlot = (typeof AFFIX_SLOTS)[number];

/** The roll range an affix has from `minDepth` on (until a deeper tier takes over). */
export interface AffixTier {
  readonly minDepth: number;
  readonly min: number;
  readonly max: number;
}

export interface AffixDef extends Def {
  readonly slot: AffixSlot;
  /** The word shown in the item's name: "Brutal", "of Embers". */
  readonly word: string;
  /** Gear categories or specific gear types that can carry it. */
  readonly appliesTo: readonly EnchantTarget[];
  /** The effect of one point of roll. */
  readonly bundle: Bundle;
  /** Roll ranges by depth, shallowest first. The roll is uniform in the deepest tier the depth reaches. */
  readonly tiers: readonly AffixTier[];
  /** Relative loot weight (0 = never rolled at random: hand-made items only). */
  readonly weight: number;
  /** Worth added per point of roll, once the item is identified. */
  readonly valuePerPoint: number;
}

export const AFFIXES = new Registry<AffixDef>('affix');

/** The most points any affix can roll. */
export const MAX_AFFIX_ROLL = 10;

const tierSchema = z.strictObject({
  minDepth: positiveInt,
  min: positiveInt.max(MAX_AFFIX_ROLL),
  max: positiveInt.max(MAX_AFFIX_ROLL),
});

export const AFFIX_KIND: ContentKind<AffixDef> = {
  registry: AFFIXES,
  schema: z
    .strictObject({
      ...defShape('affix'),
      slot: z.enum(AFFIX_SLOTS),
      word: z.string().trim().min(1),
      appliesTo: z.array(z.enum(ENCHANT_TARGETS)).min(1, 'must target at least one gear type or category'),
      bundle: bundleSchema,
      tiers: z.array(tierSchema).min(1, 'needs at least one tier'),
      weight: z.number().refine(Number.isFinite, 'must be a finite number').nonnegative('must not be negative'),
      valuePerPoint: nonNegativeInt,
    })
    .refine((d) => d.tiers.every((t) => t.min <= t.max), { message: 'a tier min must not be above its max', path: ['tiers'] })
    .refine((d) => d.tiers.every((t, i) => i === 0 || t.minDepth > (d.tiers[i - 1] as AffixTier).minDepth), {
      message: 'tier minDepth must increase',
      path: ['tiers'],
    })
    .refine((d) => (d.bundle.modifiers?.length ?? 0) + (d.bundle.triggers?.length ?? 0) > 0, {
      message: 'an affix needs a modifier or a trigger',
      path: ['bundle'],
    }),
  refs: (def) => bundleRefs('bundle', def.bundle),
};

/** Registers an affix def and returns it. Shape and refs are checked by `validateContent`. */
export function defineAffix(def: AffixDef): AffixDef {
  return AFFIXES.register(def);
}

/** True if `appliesTo` names `def`'s gear type or category. */
export function targetsFit(appliesTo: readonly EnchantTarget[], def: ItemDef): boolean {
  if (def.gear === undefined) return false;
  return appliesTo.includes(def.gear.type) || appliesTo.includes(def.category as EnchantTarget);
}

/** True if `affix` can appear on `def`. */
export function affixFits(affix: AffixDef, def: ItemDef): boolean {
  return targetsFit(affix.appliesTo, def);
}

/** The tier whose range applies at `depth`, or `undefined` while the affix is deeper than that. */
export function affixTierAt(affix: AffixDef, depth: number): AffixTier | undefined {
  let found: AffixTier | undefined;
  for (const tier of affix.tiers) if (depth >= tier.minDepth) found = tier;
  return found;
}

/** The affixes that can roll on `def` at `depth` (weight above 0, a tier reached), in registration order. */
export function affixesFor(def: ItemDef, depth: number): AffixDef[] {
  return AFFIXES.all().filter((a) => a.weight > 0 && affixFits(a, def) && affixTierAt(a, depth) !== undefined);
}

/**
 * What a bundle changes, as comparable keys: `mod:<stat>` per modifier and `trig:<event>:<what>`
 * per trigger effect. Two sources with a shared key overlap, and an item never carries both
 * (`rollAffixes`, ETH-045): so Keen and Precise, or Honed and Brutal, can't both be on one item.
 */
export function bundleKeys(bundle: Bundle): Set<string> {
  const keys = new Set<string>();
  for (const m of bundle.modifiers ?? []) keys.add(`mod:${m.stat}`);
  for (const t of bundle.triggers ?? []) {
    for (const e of t.effects) keys.add(`trig:${t.on}:${e.kind === 'applyStatus' ? e.status : e.kind}`);
  }
  return keys;
}

// ---------------------------------------------------------------------------------------------
// Starter affixes. Numbers are first guesses, tuned in the M5 balance capstone (ETH-166).

export const AFFIX_BRUTAL = defineAffix({
  id: 'affix.brutal',
  name: 'Brutal',
  description: 'Weighted and balanced to hit harder. Adds Damage for each point of its roll.',
  hint: 'A weapon with a heavy, cruel edge.',
  tags: ['weapon'],
  slot: 'prefix',
  word: 'Brutal',
  appliesTo: ['weapon'],
  bundle: { modifiers: [{ stat: 'damage', op: 'add', value: 1 }] },
  tiers: [
    { minDepth: 2, min: 1, max: 1 },
    { minDepth: 5, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 3 },
    { minDepth: 19, min: 3, max: 4 },
  ],
  weight: 4,
  valuePerPoint: 25,
});

export const AFFIX_PRECISE = defineAffix({
  id: 'affix.precise',
  name: 'Precise',
  description: 'True in the hand and easy to aim. Adds Accuracy for each point of its roll.',
  hint: 'A weapon or ring that seems to guide the eye.',
  tags: ['weapon', 'jewelry'],
  slot: 'prefix',
  word: 'Precise',
  appliesTo: ['weapon', 'jewelry'],
  bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: 1 }] },
  tiers: [
    { minDepth: 2, min: 1, max: 1 },
    { minDepth: 5, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 3 },
    { minDepth: 19, min: 3, max: 4 },
  ],
  weight: 3,
  valuePerPoint: 20,
});

export const AFFIX_STALWART = defineAffix({
  id: 'affix.stalwart',
  name: 'Stalwart',
  description: 'Double-stitched or reinforced at every seam. Adds Armor for each point of its roll.',
  hint: 'Armor that looks built to outlast its wearer.',
  tags: ['armor'],
  slot: 'prefix',
  word: 'Stalwart',
  appliesTo: ['armor'],
  bundle: { modifiers: [{ stat: 'armor', op: 'add', value: 1 }] },
  tiers: [
    { minDepth: 2, min: 1, max: 1 },
    { minDepth: 5, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 3 },
    { minDepth: 19, min: 3, max: 4 },
  ],
  weight: 4,
  valuePerPoint: 25,
});

export const AFFIX_FLEET = defineAffix({
  id: 'affix.fleet',
  name: 'Fleet',
  description: 'Light, close-fitting and quiet on stone. Adds Evasion for each point of its roll.',
  hint: 'Footwear or light armor that hardly seems to weigh anything.',
  tags: ['armor'],
  slot: 'prefix',
  word: 'Fleet',
  appliesTo: ['boots', 'lightArmor'],
  bundle: { modifiers: [{ stat: 'evasion', op: 'add', value: 1 }] },
  tiers: [
    { minDepth: 2, min: 1, max: 1 },
    { minDepth: 5, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 3 },
    { minDepth: 19, min: 3, max: 4 },
  ],
  weight: 3,
  valuePerPoint: 20,
});

export const AFFIX_HARDY = defineAffix({
  id: 'affix.hardy',
  name: 'Hardy',
  description: 'Gear that seems to lend its wearer some of its own stubbornness. Adds Max HP for each point of its roll.',
  hint: 'Armor or jewelry with a reassuring weight.',
  tags: ['armor', 'jewelry'],
  slot: 'prefix',
  word: 'Hardy',
  appliesTo: ['armor', 'jewelry'],
  bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 3 }] },
  tiers: [
    { minDepth: 2, min: 1, max: 1 },
    { minDepth: 4, min: 1, max: 2 },
    { minDepth: 7, min: 2, max: 3 },
    { minDepth: 14, min: 3, max: 4 },
    { minDepth: 19, min: 4, max: 5 },
  ],
  weight: 3,
  valuePerPoint: 12,
});

export const AFFIX_MYSTIC = defineAffix({
  id: 'affix.mystic',
  name: 'Mystic',
  description: 'A faint hum of stored power. Adds Max MP for each point of its roll.',
  hint: 'A ring, amulet or staff that hums when held still.',
  tags: ['jewelry', 'weapon'],
  slot: 'prefix',
  word: 'Mystic',
  appliesTo: ['jewelry', 'staff'],
  bundle: { modifiers: [{ stat: 'mp', op: 'add', value: 2 }] },
  tiers: [
    { minDepth: 2, min: 1, max: 1 },
    { minDepth: 5, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 3 },
    { minDepth: 19, min: 3, max: 4 },
  ],
  weight: 3,
  valuePerPoint: 10,
});

export const AFFIX_OF_EMBERS = defineAffix({
  id: 'affix.of_embers',
  name: 'of Embers',
  description: 'Glows faintly when swung. Landing a blow sets the target burning for 3 turns, hotter with each point of its roll.',
  hint: 'A weapon with a dull orange glow along its edge.',
  tags: ['weapon', 'trigger'],
  slot: 'suffix',
  word: 'of Embers',
  appliesTo: ['weapon'],
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 3, to: 'other' }] }] },
  tiers: [
    { minDepth: 3, min: 1, max: 1 },
    { minDepth: 6, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 2 },
    { minDepth: 19, min: 2, max: 3 },
  ],
  weight: 2,
  valuePerPoint: 35,
});

export const AFFIX_OF_GASHING = defineAffix({
  id: 'affix.of_gashing',
  name: 'of Gashing',
  description: 'Cuts that refuse to close. Landing a blow makes the target bleed for 3 turns, worse with each point of its roll.',
  hint: 'A weapon whose wounds are slow to stop.',
  tags: ['weapon', 'trigger'],
  slot: 'suffix',
  word: 'of Gashing',
  appliesTo: ['weapon'],
  bundle: { triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.bleeding', turns: 3, to: 'other' }] }] },
  tiers: [
    { minDepth: 3, min: 1, max: 1 },
    { minDepth: 6, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 2 },
    { minDepth: 19, min: 2, max: 3 },
  ],
  weight: 2,
  valuePerPoint: 35,
});

export const AFFIX_OF_THE_BEAR = defineAffix({
  id: 'affix.of_the_bear',
  name: 'of the Bear',
  description: 'Broad and stout, like the beast it is named for. Adds Armor and Max HP for each point of its roll.',
  hint: 'Heavy armor or jewelry that makes its wearer feel broader.',
  tags: ['armor', 'jewelry'],
  slot: 'suffix',
  word: 'of the Bear',
  appliesTo: ['armor', 'jewelry'],
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 1 },
      { stat: 'hp', op: 'add', value: 2 },
    ],
  },
  tiers: [
    { minDepth: 4, min: 1, max: 1 },
    { minDepth: 7, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 3 },
    { minDepth: 19, min: 3, max: 4 },
  ],
  weight: 2,
  valuePerPoint: 30,
});

export const AFFIX_OF_MENDING = defineAffix({
  id: 'affix.of_mending',
  name: 'of Mending',
  description: 'Closes small wounds on its own. Each time its wearer is struck it restores HP equal to its roll.',
  hint: 'A trinket that warms when its wearer is hurt.',
  tags: ['jewelry', 'trigger'],
  slot: 'suffix',
  word: 'of Mending',
  appliesTo: ['jewelry'],
  bundle: { triggers: [{ on: 'trigger.struck', effects: [{ kind: 'heal', amount: 1 }] }] },
  tiers: [
    { minDepth: 4, min: 1, max: 2 },
    { minDepth: 14, min: 2, max: 3 },
    { minDepth: 19, min: 3, max: 4 },
  ],
  weight: 2,
  valuePerPoint: 35,
});

// Deep-only affixes (ETH-166 Underfold): gated at minDepth >= 14 so Old Delve pools are untouched.

export const AFFIX_RESOLUTE = defineAffix({
  id: 'affix.resolute',
  name: 'Resolute',
  description: 'Steady against dread, brine and hexes. Adds Status Resistance for each point of its roll.',
  hint: 'Armor or jewelry sealed against deep-floor afflictions.',
  tags: ['armor', 'jewelry'],
  slot: 'prefix',
  word: 'Resolute',
  appliesTo: ['armor', 'jewelry'],
  bundle: { modifiers: [{ stat: 'statusResist', op: 'add', value: 6 }] },
  tiers: [
    { minDepth: 14, min: 1, max: 2 },
    { minDepth: 19, min: 2, max: 3 },
  ],
  weight: 3,
  valuePerPoint: 25,
});

export const AFFIX_UNYIELDING = defineAffix({
  id: 'affix.unyielding',
  name: 'Unyielding',
  description: 'Built for deep breaches where blows rain hard. Adds Armor and Max HP for each point of its roll.',
  hint: 'Heavy plates or stout wards forged for the deepest strata.',
  tags: ['armor'],
  slot: 'prefix',
  word: 'Unyielding',
  appliesTo: ['heavyArmor', 'mediumArmor', 'shield'],
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 1 },
      { stat: 'hp', op: 'add', value: 4 },
    ],
  },
  tiers: [
    { minDepth: 14, min: 1, max: 2 },
    { minDepth: 19, min: 2, max: 3 },
  ],
  weight: 3,
  valuePerPoint: 35,
});

export const AFFIX_OF_THE_ABYSS = defineAffix({
  id: 'affix.of_the_abyss',
  name: 'of the Abyss',
  description: 'Cold and exact as the dark beneath the lake. Adds Damage and Accuracy for each point of its roll.',
  hint: 'A weapon or ring touched by the deepest dark.',
  tags: ['weapon', 'jewelry'],
  slot: 'suffix',
  word: 'of the Abyss',
  appliesTo: ['weapon', 'jewelry'],
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 1 },
      { stat: 'accuracy', op: 'add', value: 1 },
    ],
  },
  tiers: [
    { minDepth: 14, min: 1, max: 2 },
    { minDepth: 19, min: 2, max: 3 },
  ],
  weight: 2,
  valuePerPoint: 40,
});
