/**
 * Dungeon variants (CLAUDE.md §2, "Starting a run", step 6): which dungeon a run descends into,
 * picked on the Prepare screen once more than one is available. A variant sets the dungeon's
 * depth range, Danger curve, optional monster ecology, optional encounter curves, and floor type
 * (`floorType`).
 *
 * A variant that an upgrade unlocks (`{ kind: 'unlock', id: 'dungeon.x' }`, e.g. from the
 * Cartographer) is offered only once that upgrade is owned; the others are open from the start.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import { milestoneRefs, milestoneSchema } from './milestones';
import type { Milestone } from './milestones';
import { defShape, idSchema, positiveInt, tagSchema } from './schema';

/** Inclusive floor count bounds for a dungeon variant. */
export interface DungeonDepthRange {
  readonly min: number;
  readonly max: number;
}

/** Linear Danger curve: floor `d` has Danger `start + (d - 1) * perFloor`. */
export interface DungeonDangerCurve {
  readonly start: number;
  readonly perFloor: number;
}

/** Optional tag filter and spawn-weight overrides for a dungeon variant. */
export interface DungeonEcology {
  /** Only monsters carrying at least one of these tags may spawn when provided. */
  readonly allowTags?: readonly string[];
  /** Monsters carrying any of these tags are excluded. */
  readonly denyTags?: readonly string[];
  /** Weight multipliers per matching tag (default 1). */
  readonly tagWeights?: Readonly<Record<string, number>>;
  /**
   * Monsters are drawn as if the Danger were at most this (ETH-230 stopgap: the bestiary is
   * thin above Danger 16). Never set in content: a stratum's `dangerCap` is merged in by
   * `floorEcology`, so the pool, out-of-depth and surge code all see it.
   */
  readonly dangerCap?: number;
}

/** Depth-ramped template probability curve over Danger. */
export interface TemplateRamp {
  readonly minDanger: number;
  readonly base: number;
  readonly perDanger: number;
  readonly max: number;
}

/** Out-of-depth (OOD) spawn curve over Danger. */
export interface OodCurve {
  readonly minDanger: number;
  readonly chance: number;
  readonly boost: number;
}

/** Return-trip surge parameters for post-contract ascents. */
export interface SurgeProfile {
  readonly dangerWindow: number;
  readonly templateBonus: number;
  readonly countMul: number;
  /** Extra share of the rolled wave, fractionally rounded on its own stream. */
  readonly extraFraction?: number;
  /**
   * Optional bottom-strata ecology drawn from during post-contract surges regardless of the local
   * floor's stratum ecology, so shallow floors meet real deep-floor pursuers (ETH-166 Underfold). Used only
   * after a full descent: a party that turns back above the bottom is chased from the last floors it reached,
   * those within `dangerWindow` Danger of the deepest (ETH-358).
   */
  readonly surgeEcology?: DungeonEcology;
  /**
   * Optional share (`0..1`) of a post-contract surge drawn from the local floor's ecology and
   * scaled up by the Danger gap (`bottomDanger - localDanger`) via a readable overlay.
   */
  readonly localShare?: number;
}

/** The share of room groups that start asleep in a dungeon with no `sleepChance` of its own (ETH-097). 0 switches sleeping off. */
export const DEFAULT_SLEEP_CHANCE = 0.25;

/** Data curves governing encounter budgets, templates, OOD spawns, patrols, and surge. */
export interface DungeonEncounterProfile {
  readonly budgetMul?: number;
  readonly templateRamp?: TemplateRamp;
  readonly ood?: OodCurve;
  readonly patrolMul?: number;
  readonly surge?: SurgeProfile;
  /**
   * The chance that a room group of this dungeon starts asleep (ETH-097). Leave out for
   * `DEFAULT_SLEEP_CHANCE`; 0 means nothing sleeps.
   */
  readonly sleepChance?: number;
}

/** One band of a dungeon: a `stratum.*` theme and how many floors it can span (hidden, rolled per run). */
export interface DungeonStratumRef {
  readonly stratum: string;
  readonly length: DungeonDepthRange;
  /**
   * The other stratum a run may take instead (ETH-297): the floor above has stairs to both, and they
   * rejoin below. Both branches have this band's length. The rules are in `forkRules.ts`.
   */
  readonly alternate?: string;
}

export interface DungeonDef extends Def {
  /** How many floors deep it goes (`{ min, max }`), rolled deterministically from the run seed. */
  readonly depth: DungeonDepthRange;
  /** Danger progression by floor (`start + (depth - 1) * perFloor`). */
  readonly danger: DungeonDangerCurve;
  /** The floor type its floors are built from (`floor.halls`). */
  readonly floorType: string;
  /** Optional monster ecology filter and tag weight multipliers. */
  readonly ecology?: DungeonEcology;
  /** Optional encounter density, template, OOD, patrol, and surge curves. */
  readonly encounters?: DungeonEncounterProfile;
  /**
   * Themed bands, top to bottom (ETH-229). When present, `depth` must equal the sums of the length
   * bounds. A dungeon without strata uses its own `ecology` and floor type throughout.
   */
  readonly strata?: readonly DungeonStratumRef[];
  /**
   * A milestone that keeps the dungeon off the Prepare screen until it is met (ETH-230); without
   * one the dungeon is open (or locked by an upgrade that unlocks its id).
   */
  readonly unlock?: Milestone;
  /**
   * Chart Fragments its relic pays (ETH-300): added to a full `recover` contract's reward (one with
   * no `depth`) in this dungeon.
   */
  readonly relicFragments?: number;
  /** Override the common relic price, independent of the rolled dungeon. */
  readonly relicRenown?: number;
  /** Fixed floor coefficient for the simple power curve (no legacy deep bonus). */
  readonly renownPerFloor?: number;
  /** Optional exponent for Renown per floor. Each run keeps the value it started with. */
  readonly renownExponent?: number;
}

export const DUNGEONS = new Registry<DungeonDef>('dungeon');

/** Whether the return surge of this dungeon sends Roused monsters (ETH-358): local ones scaled up, `surge.localShare` of the groups. */
export function sendsRoused(def: DungeonDef): boolean {
  const surge = def.encounters?.surge;
  return surge?.surgeEcology !== undefined && (surge.localShare ?? 0) > 0;
}

const depthBound = positiveInt.max(99, 'must be at most 99');
const positiveFinite = z.number().refine(Number.isFinite, 'must be a finite number').positive('must be above 0');
const nonNegativeFinite = z.number().refine(Number.isFinite, 'must be a finite number').nonnegative('must not be negative');
const unitChance = nonNegativeFinite.max(1, 'must be at most 1');

export const ecologySchema: z.ZodType<DungeonEcology> = z.strictObject({
  allowTags: z.array(tagSchema).min(1, 'leave it out to allow all tags').optional(),
  denyTags: z.array(tagSchema).optional(),
  tagWeights: z.record(tagSchema, nonNegativeFinite).optional(),
});

export const encountersSchema: z.ZodType<DungeonEncounterProfile> = z.strictObject({
  budgetMul: positiveFinite.optional(),
  templateRamp: z
    .strictObject({
      minDanger: positiveFinite,
      base: unitChance,
      perDanger: nonNegativeFinite,
      max: unitChance,
    })
    .refine((r) => r.base <= r.max, { message: 'templateRamp.base must not be above templateRamp.max', path: ['base'] })
    .optional(),
  ood: z
    .strictObject({
      minDanger: positiveFinite,
      chance: unitChance,
      boost: positiveFinite,
    })
    .optional(),
  patrolMul: nonNegativeFinite.optional(),
  sleepChance: unitChance.optional(),
  surge: z
    .strictObject({
      dangerWindow: nonNegativeFinite,
      templateBonus: unitChance,
      countMul: nonNegativeFinite,
      extraFraction: unitChance.optional(),
      surgeEcology: ecologySchema.optional(),
      localShare: unitChance.optional(),
    })
    .optional(),
});

export const DUNGEON_KIND: ContentKind<DungeonDef> = {
  registry: DUNGEONS,
  schema: z
    .strictObject({
      ...defShape('dungeon'),
      depth: z.strictObject({ min: depthBound, max: depthBound }),
      danger: z.strictObject({ start: positiveFinite, perFloor: nonNegativeFinite }),
      floorType: idSchema('floor'),
      ecology: ecologySchema.optional(),
      encounters: encountersSchema.optional(),
      unlock: milestoneSchema.optional(),
      relicFragments: positiveInt.optional(),
      relicRenown: positiveInt.optional(),
      renownPerFloor: positiveInt.optional(),
      renownExponent: positiveFinite.optional(),
      strata: z
        .array(
          z.strictObject({
            stratum: idSchema('stratum'),
            length: z.strictObject({ min: positiveInt.max(8, 'must be at most 8'), max: positiveInt.max(8, 'must be at most 8') }),
            alternate: idSchema('stratum').optional(),
          }),
        )
        .min(1, 'leave it out for a dungeon without strata')
        .optional(),
    })
    .refine((def) => def.depth.min <= def.depth.max, { message: 'depth.min must not be above depth.max', path: ['depth'] })
    .superRefine((def, ctx) => {
      if (def.strata === undefined) return;
      const ids = new Set<string>();
      def.strata.forEach((s, i) => {
        if (s.length.min > s.length.max) ctx.addIssue({ code: 'custom', message: 'length.min must not be above length.max', path: ['strata', i, 'length'] });
        if (ids.has(s.stratum)) ctx.addIssue({ code: 'custom', message: `stratum "${s.stratum}" is listed twice`, path: ['strata', i, 'stratum'] });
        ids.add(s.stratum);
      });
      const min = def.strata.reduce((n, s) => n + s.length.min, 0);
      const max = def.strata.reduce((n, s) => n + s.length.max, 0);
      if (def.depth.min !== min || def.depth.max !== max) {
        ctx.addIssue({ code: 'custom', message: `depth must be ${min}–${max}, the sum of its strata lengths`, path: ['depth'] });
      }
    }),
  refs: (def) => [
    { path: 'floorType', kind: 'floor type', id: def.floorType },
    ...(def.unlock === undefined ? [] : milestoneRefs('unlock', def.unlock)),
    ...(def.strata ?? []).map((s, i) => ({ path: `strata[${i}].stratum`, kind: 'stratum', id: s.stratum })),
    ...(def.strata ?? []).flatMap((s, i) => (s.alternate === undefined ? [] : [{ path: `strata[${i}].alternate`, kind: 'stratum', id: s.alternate }])),
  ],
};

/** Registers a dungeon variant and returns it. Its shape is checked by `validateContent`. */
export function defineDungeon(def: DungeonDef): DungeonDef {
  return DUNGEONS.register(def);
}

/** Old Delve only. Return targets scale by 1.65 instead of 1.10 after integer wave sizing. */
const OLD_DELVE_ENCOUNTERS = {
  budgetMul: 2.1,
  templateRamp: { minDanger: 3, base: 0.03, perDanger: 0.03, max: 0.3 },
  ood: { minDanger: 3, chance: 0.05, boost: 2 },
  patrolMul: 1,
  surge: { dangerWindow: 2, templateBonus: 0.1, countMul: 1.1, extraFraction: 0.65 },
} satisfies DungeonEncounterProfile;

/** The first dungeon, open from the start. */
export const DUNGEON_OLD_DELVE = defineDungeon({
  id: 'dungeon.old_delve',
  name: 'The Old Delve',
  description:
    'A worked-out mine below the town, winding levels of cut halls that something has moved back into. ' +
    'Every new company starts here.',
  hint: 'Unmapped levels of abandoned workings directly beneath the town.',
  tags: ['dungeon'],
  depth: { min: 9, max: 12 },
  danger: { start: 1, perFloor: 1 },
  floorType: 'floor.halls',
  // Three bands of 3-4 floors; their lengths are rolled per run and stay hidden (ETH-229).
  strata: [
    { stratum: 'stratum.upper_workings', length: { min: 3, max: 4 } },
    { stratum: 'stratum.middle_workings', length: { min: 3, max: 4 }, alternate: 'stratum.chandlery' },
    { stratum: 'stratum.lower_workings', length: { min: 3, max: 4 } },
  ],
  encounters: OLD_DELVE_ENCOUNTERS,
  renownExponent: 0.8,
});

/**
 * The second dungeon (ETH-230, design: docs/design/m55-deep.html): seven strata, 21 to 25 floors, Danger +1 per
 * floor. Its strata are placeholders (`src/content/underfoldStrata.ts`) that the theme items replace in place.
 * Opens with the first victory; until another dungeon exists that is always an Old Delve victory.
 */
export const DUNGEON_UNDERFOLD = defineDungeon({
  id: 'dungeon.underfold',
  name: 'The Underfold',
  description:
    'A second descent, folded in under the Old Delve’s last stair. The mine only ever touched its edges. ' +
    'Below them lie older halls, flooded and root-bound, and something that has waited longer than the miners did.',
  hint: 'A far deeper descent below the Old Delve, for companies that have outgrown it.',
  tags: ['dungeon'],
  depth: { min: 21, max: 25 },
  danger: { start: 4, perFloor: 1 },
  floorType: 'floor.halls',
  strata: [
    { stratum: 'stratum.mycelial_warren', length: { min: 3, max: 3 } },
    { stratum: 'stratum.drowned_cisterns', length: { min: 3, max: 4 } },
    { stratum: 'stratum.ash_kilns', length: { min: 3, max: 4 }, alternate: 'stratum.rime_larders' },
    { stratum: 'stratum.salt_catacombs', length: { min: 3, max: 3 } },
    { stratum: 'stratum.petrified_grove', length: { min: 3, max: 3 }, alternate: 'stratum.pale_orchard' },
    { stratum: 'stratum.black_fathoms', length: { min: 3, max: 4 } },
    { stratum: 'stratum.hollow_court', length: { min: 3, max: 4 } },
  ],
  encounters: {
    budgetMul: 1.55,
    templateRamp: { minDanger: 4, base: 0.12, perDanger: 0.03, max: 0.45 },
    ood: { minDanger: 4, chance: 0.06, boost: 2 },
    patrolMul: 1,
    surge: {
      dangerWindow: 3,
      templateBonus: 0.45,
      countMul: 1.8,
      surgeEcology: {
        allowTags: ['sworn', 'umbral', 'fathomkin', 'tidewrights', 'floodborn', 'deepkin'],
        tagWeights: { sworn: 1.6, umbral: 1.6, fathomkin: 1.2, tidewrights: 1.2, floodborn: 0.8, deepkin: 0.5 },
      },
      localShare: 0.3,
    },
  },
  unlock: { kind: 'winRuns', count: 1 },
  relicFragments: 15,
  relicRenown: 1200,
  renownExponent: 0.8,
  renownPerFloor: 30,
});
