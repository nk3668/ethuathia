/**
 * Named artifacts (ETH-045): rare, hand-written pieces of gear with fixed properties. An artifact
 * is not an item def of its own: it is an ordinary base item (`base`) that carries the artifact's
 * id (`prop.artifact`), so nothing about it shows until it is identified. Only one of each exists
 * per run, and the floor it lies on is a pure function of the run seed (`artifactFloor`).
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { bundleRefs, bundleSchema } from './bundles';
import type { Bundle } from './bundles';
import { curseBargainSchema, validCurseBargain } from './curseBargains';
import type { CurseBargain } from './curseBargains';
import { AFFIXES, affixFits } from './affixes';
import { DUNGEONS } from './dungeons';
import { baseEnchantmentFor, ENCHANTMENTS, enchantmentFits } from './enchantments';
import { ITEMS } from './items';
import type { ItemDef } from './items';
import type { ContentKind } from './kind';
import { defShape, idSchema, nonNegativeInt, positiveInt } from './schema';

export interface ArtifactDef extends Def {
  /** The item def it is made on (a piece of gear). */
  readonly base: string;
  /** Fixed effects, on top of the base item's own. */
  readonly bundle: Bundle;
  /** This exclusive is found cursed. Cleansing replaces its own bundle (ETH-463). */
  readonly curseBargain?: CurseBargain;
  /** A unique effect (ETH-351), apart from `bundle` so `RunConfig.legendaries` can switch it off. */
  readonly legendary?: LegendaryDef;
  /** A fixed `+N` enchantment, if any. */
  readonly enchant?: number;
  /** Fixed affixes (`{ id, roll }`), if any. */
  readonly affixes?: readonly { readonly id: string; readonly roll: number }[];
  /** Fixed special enchantments, if any. */
  readonly enchantments?: readonly { readonly id: string; readonly level: number }[];
  /** Worth added to the base item's, once identified. */
  readonly value: number;
  /** The first floor it can lie on, and the last (default: no limit). */
  readonly minDepth: number;
  readonly maxDepth?: number;
  /** Relative chance it exists in a run (0 = never placed in a cache: dropped by one boss only). */
  readonly weight: number;
  /**
   * The one dungeon this artifact belongs to (ETH-294), or none for a shared artifact. An exclusive never drops in any
   * other dungeon, is never cached (`weight` must be 0) and comes only on its seeded drop floor, which lies between
   * `minDepth` (the depth gate) and `maxDepth`: from the monsters of `exclusiveCarryChance` there, or, on a weapon or
   * armor, from a Treasure Vault's chest (ETH-304).
   */
  readonly dungeon?: string;
}

/** A legendary's unique effect (ETH-351). It works only in a run with `RunConfig.legendaries`. */
export interface LegendaryDef {
  /** What it does, in one player sentence: the Codex, the item tooltip and the pack comparison show it. */
  readonly text: string;
  /** What the baseline counts the effect as when it weighs gear, in evasion points (`gearValue.ts`). */
  readonly gearPoints: number;
  /** Triggers and conditional bonuses while it is worn. No plain modifiers: those belong in `bundle`. */
  readonly bundle?: Bundle;
  /** Once per run, a blow that would kill the wearer leaves it at this share of maximum HP instead. */
  readonly fatalSave?: { readonly hpShare: number };
  /** Traps the wearer sets off do nothing to them (ETH-461): read in `traps/spring.ts`. The trap is still used up. */
  readonly trapProof?: true;
  /** The effect needs a heal aimed at others, so gear weighing counts it only for an adventurer who has one (ETH-461). */
  readonly healersOnly?: true;
  /** The log line when its triggers fire (or its trap proofing turns a trap aside) (`{name}` is the wearer, `{other}` the foe). Left out, the effects' own lines name it. */
  readonly line?: string;
  /** The artifact exists only for its effect: a run without legendaries never drops it. */
  readonly only?: true;
}

export const ARTIFACTS = new Registry<ArtifactDef>('artifact');

/** True for a weapon or armor. A Treasure Vault's chest gives nothing else (ETH-304), so no named ring or amulet. */
export function isWeaponOrArmor(item: Pick<ItemDef, 'category'>): boolean {
  return item.category === 'weapon' || item.category === 'armor';
}

export const ARTIFACT_KIND: ContentKind<ArtifactDef> = {
  registry: ARTIFACTS,
  schema: z
    .strictObject({
      ...defShape('artifact'),
      base: z.string().min(1),
      bundle: bundleSchema,
      curseBargain: curseBargainSchema.optional(),
      legendary: z
        .strictObject({
          text: z.string().min(1),
          gearPoints: positiveInt,
          bundle: bundleSchema.optional(),
          fatalSave: z.strictObject({ hpShare: z.number().refine((n) => Number.isFinite(n) && n > 0 && n <= 1, 'hpShare must be in (0, 1]') }).optional(),
          trapProof: z.literal(true).optional(),
          healersOnly: z.literal(true).optional(),
          line: z.string().min(1).optional(),
          only: z.literal(true).optional(),
        })
        .refine((l) => l.bundle !== undefined || l.fatalSave !== undefined || l.trapProof !== undefined, { message: 'a legendary needs a bundle, a fatalSave or trapProof' })
        .refine((l) => (l.bundle?.modifiers ?? []).length === 0 && (l.bundle?.effects ?? []).length === 0, { message: 'a legendary bundle holds only triggers and conditional bonuses' })
        .optional(),
      enchant: z.number().int().min(1).max(5).optional(),
      affixes: z.array(z.strictObject({ id: z.string().min(1), roll: positiveInt })).optional(),
      enchantments: z.array(z.strictObject({ id: z.string().min(1), level: positiveInt })).optional(),
      value: nonNegativeInt,
      minDepth: positiveInt,
      maxDepth: positiveInt.optional(),
      weight: z.number().refine(Number.isFinite, 'must be a finite number').nonnegative('must not be negative'),
      dungeon: idSchema('dungeon').optional(),
    })
    .refine((d) => d.maxDepth === undefined || d.minDepth <= d.maxDepth, { message: 'minDepth must not be above maxDepth', path: ['minDepth'] })
    .refine((d) => d.curseBargain === undefined || (d.dungeon !== undefined && d.legendary === undefined && validCurseBargain(d.bundle, d.curseBargain)), {
      message: 'a curse bargain must be a non-legendary dungeon exclusive with weighed stat changes only',
      path: ['curseBargain'],
    }),
  refs: (def) => [
    { path: 'base', kind: 'item', id: def.base },
    ...(def.dungeon === undefined ? [] : [{ path: 'dungeon', kind: 'dungeon', id: def.dungeon }]),
    ...bundleRefs('bundle', def.bundle),
    ...(def.curseBargain === undefined ? [] : bundleRefs('curseBargain.cleansed', def.curseBargain.cleansed)),
    ...(def.legendary?.bundle === undefined ? [] : bundleRefs('legendary.bundle', def.legendary.bundle)),
    ...(def.affixes ?? []).map((a, i) => ({ path: `affixes[${i}].id`, kind: 'affix', id: a.id })),
    ...(def.enchantments ?? []).map((e, i) => ({ path: `enchantments[${i}].id`, kind: 'enchantment', id: e.id })),
  ],
  check(defs) {
    const problems: string[] = [];
    for (const def of defs) {
      const base = ITEMS.has(def.base) ? ITEMS.get(def.base) : undefined;
      // Switching legendaries off takes it out of the dungeon's pool, which only an exclusive has.
      if (def.legendary?.only === true && def.dungeon === undefined) problems.push(`${def.id}: a legendary-only artifact must be a dungeon exclusive`);
      if (def.dungeon !== undefined) {
        if (def.weight !== 0) problems.push(`${def.id}: an exclusive artifact must have weight 0 (it is never cached or rolled as a shared drop)`);
        if (def.maxDepth === undefined) problems.push(`${def.id}: an exclusive artifact needs a maxDepth`);
        else if (DUNGEONS.has(def.dungeon) && def.maxDepth > DUNGEONS.get(def.dungeon).depth.min) problems.push(`${def.id}: maxDepth ${def.maxDepth} is deeper than the shallowest "${def.dungeon}" run (${DUNGEONS.get(def.dungeon).depth.min} floors), so the drop floor might not exist`);
      }
      if (base !== undefined && base.gear === undefined) problems.push(`${def.id}: base item "${def.base}" is not gear`);
      if (base?.gear !== undefined && def.enchant !== undefined && baseEnchantmentFor(base) === undefined) problems.push(`${def.id}: enchant ${def.enchant} but "${def.base}" has no base enchantment`);
      for (const a of def.affixes ?? []) {
        if (base !== undefined && AFFIXES.has(a.id) && !affixFits(AFFIXES.get(a.id), base)) problems.push(`${def.id}: affix "${a.id}" does not fit "${def.base}"`);
        if (AFFIXES.has(a.id) && a.roll > (AFFIXES.get(a.id).tiers.at(-1)?.max ?? 0)) problems.push(`${def.id}: affix "${a.id}" roll ${a.roll} is above its highest tier`);
      }
      for (const e of def.enchantments ?? []) {
        if (base !== undefined && ENCHANTMENTS.has(e.id) && !enchantmentFits(ENCHANTMENTS.get(e.id), base)) problems.push(`${def.id}: enchantment "${e.id}" does not fit "${def.base}"`);
        if (ENCHANTMENTS.has(e.id) && e.level > ENCHANTMENTS.get(e.id).maxLevel) problems.push(`${def.id}: enchantment "${e.id}" level ${e.level} is above its maximum`);
      }
    }
    return problems;
  },
};

/** Registers an artifact def and returns it. */
export function defineArtifact(def: ArtifactDef): ArtifactDef {
  return ARTIFACTS.register(def);
}

// Numbers are first guesses, tuned in the M5 balance capstone (ETH-166).

export const ARTIFACT_EMBERBRAND = defineArtifact({
  id: 'artifact.emberbrand',
  name: 'Emberbrand',
  description: 'Forged by someone in a hurry, and it shows. The edge is uneven and the grip scorched, but anything it bites goes on smouldering.',
  hint: 'Something famous is said to lie in the Delve: a hatchet that never quite cools.',
  tags: ['weapon'],
  base: 'item.iron_hatchet',
  bundle: {
    modifiers: [{ stat: 'damage', op: 'add', value: 1 }],
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'applyStatus', status: 'status.burning', turns: 3, to: 'other' }] }],
  },
  enchant: 1,
  value: 160,
  minDepth: 3,
  maxDepth: 6,
  weight: 1,
});

export const ARTIFACT_WARDWALL = defineArtifact({
  id: 'artifact.wardwall',
  name: 'Wardwall',
  description: 'A shield of black oak studded with salt-white nails. Every blow that lands on it seems to land a little late.',
  hint: 'Something famous is said to lie in the Delve: a shield no door was ever closed against.',
  tags: ['armor'],
  base: 'item.round_shield',
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 3 },
      { stat: 'statusResist', op: 'add', value: 10 },
    ],
  },
  value: 150,
  minDepth: 3,
  maxDepth: 6,
  weight: 1,
});

export const ARTIFACT_QUIETSTEP = defineArtifact({
  id: 'artifact.quietstep',
  name: 'Quietstep',
  description: 'Soft boots resoled with something that is not leather. Whoever wears them is never quite where the blow lands.',
  hint: 'Something famous is said to lie in the Delve: boots that make no sound.',
  tags: ['armor'],
  base: 'item.soft_boots',
  bundle: {
    modifiers: [
      { stat: 'evasion', op: 'add', value: 3 },
      { stat: 'accuracy', op: 'add', value: 1 },
    ],
  },
  value: 130,
  minDepth: 2,
  maxDepth: 6,
  weight: 1,
});

export const ARTIFACT_LONG_PATIENCE = defineArtifact({
  id: 'artifact.long_patience',
  name: 'The Long Patience',
  description: 'Every apprentice who carried it left it a little warmer. The wood has gone dark and smooth, and it holds more than it should.',
  hint: 'Something famous is said to lie in the Delve: a staff worn smooth by many hands.',
  tags: ['weapon'],
  base: 'item.ashwood_staff',
  bundle: {
    modifiers: [
      { stat: 'mp', op: 'add', value: 6 },
      { stat: 'damage', op: 'add', value: 1 },
    ],
  },
  value: 170,
  minDepth: 4,
  maxDepth: 7,
  weight: 1,
});

export const ARTIFACT_HOLLOWGRACE = defineArtifact({
  id: 'artifact.hollowgrace',
  name: 'Hollowgrace',
  description: 'A hearth-stone amulet with a hollow in the middle where something used to rest. It mends a little every time its wearer is hurt.',
  hint: 'Something famous is said to lie in the Delve: an amulet that is always warm.',
  tags: ['jewelry'],
  base: 'item.hearthstone_amulet',
  bundle: {
    modifiers: [{ stat: 'hp', op: 'add', value: 8 }],
    triggers: [{ on: 'trigger.struck', effects: [{ kind: 'heal', amount: 1 }] }],
  },
  value: 160,
  minDepth: 3,
  maxDepth: 6,
  weight: 1,
});

/**
 * Dropped only by Ethan (ETH-109): `weight: 0` keeps it out of every cache and every other drop roll.
 * The strongest numbers of any artifact; "radiant and holy" is its flavor plus a small mend on every hit.
 */
export const ARTIFACT_ETHANS_APOLOGY = defineArtifact({
  id: 'artifact.ethans_apology',
  name: 'Ethan’s Apology',
  description:
    'A long blade that shines faintly, as holy things do in stories. It was handed over with a bow and a ' +
    'mumbled sorry: its owner never really wanted to fight, and has asked that you not take it personally.',
  hint: 'A holy blade said to be given up rather than won.',
  tags: ['weapon'],
  base: 'item.longsword',
  bundle: {
    modifiers: [
      { stat: 'damage', op: 'add', value: 3 },
      { stat: 'accuracy', op: 'add', value: 2 },
    ],
    triggers: [{ on: 'trigger.hit', effects: [{ kind: 'heal', amount: 1 }] }],
  },
  enchant: 3,
  value: 260,
  minDepth: 2,
  weight: 0,
});

export const ARTIFACT_CARRION_CROWN = defineArtifact({
  id: 'artifact.carrion_crown',
  name: 'Carrion Crown',
  description: 'A grim name on a plain iron cap, and the grimness is all in the name. It sits snugly and sharpens the eye.',
  hint: 'Something famous is said to lie in the Delve: a cap with an ugly name.',
  tags: ['armor'],
  base: 'item.iron_cap',
  bundle: {
    modifiers: [
      { stat: 'armor', op: 'add', value: 2 },
      { stat: 'accuracy', op: 'add', value: 2 },
    ],
  },
  value: 140,
  minDepth: 5,
  maxDepth: 8,
  weight: 1,
});
