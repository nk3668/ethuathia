/**
 * Class talent trees and talent nodes (ETH-088, docs/ARCHITECTURE.md §2.1, §5).
 *
 * Each class has three five-row talent trees (`TALENT_TREES`). Every talent node (`TALENTS`)
 * sits at `(row, column)` inside one tree, has a `kind` (`ability`, `upgrade`, `passive`,
 * `capstone`), optional `maxRank`, same-tree `requires`, optional `exclusiveGroup` pick-one,
 * and one or more grants (`bundle`, `ability`, `abilityMod`).
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { abilityScaleSchema, isMonsterAbilityId, MAX_ABILITY_RADIUS } from './abilities';
import type { AbilityScale } from './abilities';
import type { Bundle, Effect, Modifier, ZoneTickEffect } from './bundles';
import { bundleRefs, bundleSchema, effectRefs, effectSchema, modifierSchema, zoneTickEffectSchema } from './bundles';
import type { ContentKind, ContentRef } from './kind';
import { defShape, idSchema, positiveInt } from './schema';
import { checkTalentNodes, checkTalentTrees } from './talentChecks';

/** Maximum spendable talent points per adventurer (Class Mastery levels 1..40). */
export const MASTERY_TALENT_CAP = 40;
export const MAX_TALENT_POINTS = MASTERY_TALENT_CAP;

/** Max HP gained per Class Mastery level above `MASTERY_TALENT_CAP`. */
export const MASTERY_OVERFLOW_HP = 1;

/** Number of rows per talent tree and maximum ranks allowed on a single node. */
export const MAX_TALENT_ROWS = 5;
export const MAX_TALENT_RANKS = 5;

/** Minimum total points in strictly shallower rows of the same tree before spending in row 1..5. */
export const TALENT_ROW_GATES = [0, 4, 8, 13, 20] as const;

export const TALENT_NODE_KINDS = ['ability', 'upgrade', 'passive', 'capstone'] as const;
export type TalentNodeKind = (typeof TALENT_NODE_KINDS)[number];

export interface TalentTreeDef extends Def {
  readonly classId: string;
  /** Tab/display order within the class (0 to 2). */
  readonly order: 0 | 1 | 2;
}

/**
 * An effect a talent adds to an ability (ETH-203): a status or a ward, run on the same affected set
 * as the ability's own effects (`to: 'other'` on each member, `to: 'self'` on the caster). With
 * `perRank`, its `turns` are multiplied by the rank held; otherwise it is added once.
 */
export interface AbilityModEffect {
  readonly effect: Extract<Effect, { kind: 'applyStatus' | 'ward' }>;
  readonly scale?: AbilityScale;
  readonly perRank?: true;
  /** Only the foes around the primary target get it, not the target itself (ETH-202; see `AbilityEffect.splashOnly`). */
  readonly splashOnly?: true;
}

/** The effect kinds that carry an `amount`, so a talent's flat bonus can be limited to some of them. */
export const AMOUNT_EFFECT_KINDS = ['heal', 'damage', 'ward', 'restoreMp'] as const;
export type AmountEffectKind = (typeof AMOUNT_EFFECT_KINDS)[number];

export interface AbilityModGrant {
  readonly kind: 'abilityMod';
  readonly abilities: readonly string[];
  readonly rangeAdd?: number;
  readonly radiusAdd?: number;
  readonly radiusByRank?: readonly number[];
  readonly cooldownAdd?: number;
  /** Cooldown change at each rank held, not summed: rank r uses entry r (the last entry past the end). */
  readonly cooldownByRank?: readonly number[];
  readonly cooldownPct?: number;
  readonly mpAdd?: number;
  readonly strikeDamageAdd?: number;
  readonly strikeDamagePct?: number;
  readonly strikeAccuracyAdd?: number;
  readonly strikeAccuracyPct?: number;
  readonly effectAmountAdd?: number;
  /** With `effectAmountAdd`: only effects of these kinds gain the amount (ETH-356). Left out: every effect with an amount. */
  readonly amountKinds?: readonly AmountEffectKind[];
  readonly effectAmountPct?: number;
  readonly effectTurnsAdd?: number;
  readonly effectTurnsByRank?: readonly number[];
  /** With `effectTurnsAdd` / `effectTurnsByRank`: only these statuses gain the turns (ETH-204). Left out: every duration effect. */
  readonly turnsStatuses?: readonly string[];
  readonly statusPotencyAdd?: number;
  /** With `statusPotencyAdd`: only these statuses gain the potency (ETH-203). Left out: every status the ability applies. */
  readonly potencyStatuses?: readonly string[];
  /** Each kill by the holder takes this many turns off these abilities' running cooldowns, per rank (ETH-218). */
  readonly cutOnKill?: number;
  /** Percentage points per rank added to the threshold of the ability's `hpBelow` use-when clauses, up to 100 (ETH-202, Headsman). */
  readonly hpBelowAdd?: number;
  /** Self-heals also heal living visible allies within `allySplashRadius` for `allySplashPct`% (ETH-200). */
  readonly allySplashRadius?: number;
  readonly allySplashPct?: number;
  /** Effects added to these abilities for the holder (ETH-203). */
  readonly addEffects?: readonly AbilityModEffect[];
  /** Tick effects added to `createZone` abilities for the holder (ETH-204, Cleansing Spring). */
  readonly addZoneEffects?: readonly ZoneTickEffect[];
}

/**
 * Augments an existing status while it is active on matching actors (ETH-200): e.g. Warlord's
 * Presence adding +1 damage to `status.inspired` on party members, or Shieldbreaker subtracting 1
 * evasion from `status.exposed` on foes.
 */
export interface StatusModGrant {
  readonly kind: 'statusMod';
  readonly status: string;
  readonly scope: 'self' | 'party' | 'foes';
  readonly modifiers: readonly Modifier[];
}

export type TalentGrant =
  | { readonly kind: 'bundle'; readonly bundle: Bundle; readonly scope?: 'self' | 'party' | 'allies' }
  | { readonly kind: 'ability'; readonly ability: string }
  /** Unlocks a tactic option for the adventurer who holds the node (ETH-038). See `tacticFit.ts`. */
  | { readonly kind: 'tactic'; readonly tactic: string }
  | StatusModGrant
  /**
   * A node whose effect is a stat provider in `src/sim/stats` (it reads the held rank itself), so it carries no modifier.
   * `text` is the per-rank wording shown in the Codex and Prepare ("+10% speed with no foe in sight").
   */
  | { readonly kind: 'provider'; readonly provider: string; readonly text: string }
  | AbilityModGrant;

export interface TalentDef extends Def {
  readonly tree: string;
  readonly kind: TalentNodeKind;
  /** 1-based row in the tree (1 to 5). */
  readonly row: number;
  /** 0-based column in the tree grid. */
  readonly column: number;
  readonly maxRank?: number;
  readonly exclusiveGroup?: string;
  readonly requires?: readonly string[];
  /**
   * A placeholder node that can't be bought yet (ETH-203): the text says why ("Arrives with ETH-173").
   * It has no grants, never counts as spendable (not in builds, recruit rolls, `fullTreeBuild`), and
   * the item that builds it removes this field and adds the grants.
   */
  readonly locked?: string;
  readonly grants: readonly TalentGrant[];
}

export const TALENT_TREES = new Registry<TalentTreeDef>('talent tree');
export const TALENTS = new Registry<TalentDef>('talent');

/** Maximum ranks a talent node takes (`maxRank`, or 1 when omitted). */
export function talentMaxRank(def: Pick<TalentDef, 'maxRank'>): number {
  return def.maxRank ?? 1;
}

/** Minimum total points required in rows `< row` of the same tree (`row` in 1..5). */
export function talentRowGate(row: number): number {
  return TALENT_ROW_GATES[row - 1] ?? 0;
}

/** Registered talent trees for `classId`, sorted by `order`. */
export function classTalentTrees(classId: string): TalentTreeDef[] {
  return TALENT_TREES.all()
    .filter((tree) => tree.classId === classId)
    .sort((a, b) => a.order - b.order);
}

/** Registered talents in `treeId`, sorted by row then column. */
export function treeTalents(treeId: string): TalentDef[] {
  return TALENTS.all()
    .filter((talent) => talent.tree === treeId)
    .sort((a, b) => a.row - b.row || a.column - b.column);
}

/** Registers a talent tree def and returns it. */
export function defineTalentTree(def: TalentTreeDef): TalentTreeDef {
  return TALENT_TREES.register(def);
}

/** Registers a talent def and returns it. */
export function defineTalent(def: TalentDef): TalentDef {
  return TALENTS.register(def);
}

const finiteNumber = z.number().refine(Number.isFinite, 'must be a finite number');
const signedInt = z.number().int('must be a whole number');

const groupSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$/, 'must be lowercase words joined by "." (e.g. "talent_tree.vanguard_bulwark.row3")');

const talentBundleSchema = bundleSchema.refine(
  (b) => (b.modifiers?.length ?? 0) + (b.conditional?.length ?? 0) + (b.triggers?.length ?? 0) + (b.effects?.length ?? 0) > 0,
  'must change at least one stat, effect, or trigger',
);

const ABILITY_MOD_VALUE_KEYS = [
  'rangeAdd',
  'radiusAdd',
  'radiusByRank',
  'cooldownAdd',
  'cooldownByRank',
  'cooldownPct',
  'mpAdd',
  'strikeDamageAdd',
  'strikeDamagePct',
  'strikeAccuracyAdd',
  'strikeAccuracyPct',
  'effectAmountAdd',
  'effectAmountPct',
  'effectTurnsAdd',
  'effectTurnsByRank',
  'statusPotencyAdd',
  'cutOnKill',
  'hpBelowAdd',
  'allySplashRadius',
  'allySplashPct',
  'addEffects',
  'addZoneEffects',
] as const;

function hasAbilityModField(grant: AbilityModGrant): boolean {
  return ABILITY_MOD_VALUE_KEYS.some((key) => grant[key] !== undefined);
}

const abilityModObjectSchema = z.strictObject({
  kind: z.literal('abilityMod'),
  abilities: z.array(idSchema('ability')).min(1, 'must name at least one ability'),
  rangeAdd: signedInt.optional(),
  radiusAdd: signedInt.optional(),
  radiusByRank: z.array(signedInt).min(1).optional(),
  cooldownAdd: signedInt.optional(),
  cooldownByRank: z.array(signedInt).min(1).optional(),
  cooldownPct: finiteNumber.optional(),
  mpAdd: signedInt.optional(),
  strikeDamageAdd: signedInt.optional(),
  strikeDamagePct: finiteNumber.optional(),
  strikeAccuracyAdd: signedInt.optional(),
  strikeAccuracyPct: finiteNumber.optional(),
  effectAmountAdd: signedInt.optional(),
  amountKinds: z.array(z.enum(AMOUNT_EFFECT_KINDS)).min(1, 'must name at least one effect kind').optional(),
  effectAmountPct: finiteNumber.optional(),
  effectTurnsAdd: signedInt.optional(),
  effectTurnsByRank: z.array(signedInt).min(1).optional(),
  turnsStatuses: z.array(z.string().min(1)).min(1, 'must name at least one status').optional(),
  statusPotencyAdd: finiteNumber.optional(),
  potencyStatuses: z.array(z.string().min(1)).min(1, 'must name at least one status').optional(),
  cutOnKill: positiveInt.optional(),
  hpBelowAdd: positiveInt.max(100, 'must be at most 100').optional(),
  allySplashRadius: positiveInt.max(MAX_ABILITY_RADIUS).optional(),
  allySplashPct: z.number().int('must be a whole number').min(1, 'must be at least 1').max(100, 'must be at most 100').optional(),
  addEffects: z
    .array(
      z.strictObject({
        effect: effectSchema.refine((e) => e.kind === 'applyStatus' || e.kind === 'ward', 'an added effect must be applyStatus or ward'),
        scale: abilityScaleSchema.optional(),
        perRank: z.literal(true).optional(),
        splashOnly: z.literal(true).optional(),
      }),
    )
    .min(1, 'must add at least one effect')
    .optional(),
  addZoneEffects: z.array(zoneTickEffectSchema).min(1, 'must add at least one zone effect').optional(),
});

const talentGrantSchema: z.ZodType<TalentGrant> = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('bundle'),
      bundle: talentBundleSchema,
      scope: z.enum(['self', 'party', 'allies']).optional(),
    }),
    z.strictObject({
      kind: z.literal('ability'),
      ability: idSchema('ability'),
    }),
    z.strictObject({
      kind: z.literal('tactic'),
      tactic: idSchema('tactic'),
    }),
    z.strictObject({
      kind: z.literal('statusMod'),
      status: idSchema('status'),
      scope: z.enum(['self', 'party', 'foes']),
      modifiers: z.array(modifierSchema).min(1, 'must modify at least one stat'),
    }),
    z.strictObject({
      kind: z.literal('provider'),
      provider: z.string().regex(/^stats\.[a-z][a-z0-9_]*$/, 'must be a stat provider id such as "stats.trailwise"'),
      text: z.string().trim().min(8, 'must say what one rank does'),
    }),
    abilityModObjectSchema,
  ])
  .refine((g) => g.kind !== 'abilityMod' || hasAbilityModField(g), 'abilityMod must modify at least one ability value')
  .refine(
    (g) => g.kind !== 'abilityMod' || (g.allySplashRadius === undefined) === (g.allySplashPct === undefined),
    'allySplashRadius and allySplashPct must be set together',
  )
  .refine((g) => g.kind !== 'abilityMod' || g.amountKinds === undefined || g.effectAmountAdd !== undefined, 'amountKinds needs effectAmountAdd')
  .refine((g) => g.kind !== 'abilityMod' || g.potencyStatuses === undefined || g.statusPotencyAdd !== undefined, 'potencyStatuses needs statusPotencyAdd')
  .refine(
    (g) => g.kind !== 'abilityMod' || g.turnsStatuses === undefined || g.effectTurnsAdd !== undefined || g.effectTurnsByRank !== undefined,
    'turnsStatuses needs effectTurnsAdd or effectTurnsByRank',
  );

export const talentTreeSchema: z.ZodType<TalentTreeDef> = z.strictObject({
  ...defShape('talent_tree'),
  classId: idSchema('class'),
  order: z.union([z.literal(0), z.literal(1), z.literal(2)]),
});

export const talentSchema: z.ZodType<TalentDef> = z
  .strictObject({
  ...defShape('talent'),
  hint: z.string().trim().min(1, 'must not be empty'),
  tree: idSchema('talent_tree'),
  kind: z.enum(TALENT_NODE_KINDS),
  row: z.number().int('must be a whole number').min(1, 'must be 1 to 5').max(MAX_TALENT_ROWS, `must be at most ${MAX_TALENT_ROWS}`),
  column: z.number().int('must be a whole number').nonnegative('must not be negative'),
  maxRank: positiveInt.max(MAX_TALENT_RANKS, `must be at most ${MAX_TALENT_RANKS}`).optional(),
  exclusiveGroup: groupSchema.optional(),
  requires: z.array(idSchema('talent')).optional(),
  locked: z.string().trim().min(1, 'must not be empty').optional(),
  grants: z.array(talentGrantSchema),
  })
  .refine((t) => (t.locked === undefined ? t.grants.length > 0 : t.grants.length === 0), {
    message: 'must grant something, unless it is a locked placeholder (which grants nothing)',
    path: ['grants'],
  });

/** Tree-wide structural checks across `TalentDef` definitions. */
export function checkTalents(defs: readonly TalentDef[]): string[] {
  const monsterGrants = defs.flatMap((d) =>
    d.grants.flatMap((g) => (g.kind === 'ability' ? [g.ability] : g.kind === 'abilityMod' ? g.abilities : [])).filter(isMonsterAbilityId).map((id) => `talent "${d.id}": ${id} is a monster ability`),
  );
  return [...checkTalentNodes(defs), ...monsterGrants];
}

export const TALENT_TREE_KIND: ContentKind<TalentTreeDef> = {
  registry: TALENT_TREES,
  schema: talentTreeSchema,
  refs: (def) => [{ path: 'classId', kind: 'class', id: def.classId }],
  check: checkTalentTrees,
};

function talentRefs(def: TalentDef): ContentRef[] {
  const refs: ContentRef[] = [{ path: 'tree', kind: 'talent tree', id: def.tree }];
  (def.requires ?? []).forEach((id, i) => refs.push({ path: `requires[${i}]`, kind: 'talent', id }));
  def.grants.forEach((grant, i) => {
    if (grant.kind === 'bundle') refs.push(...bundleRefs(`grants[${i}].bundle`, grant.bundle));
    else if (grant.kind === 'ability') refs.push({ path: `grants[${i}].ability`, kind: 'ability', id: grant.ability });
    else if (grant.kind === 'tactic') refs.push({ path: `grants[${i}].tactic`, kind: 'tactic', id: grant.tactic });
    else if (grant.kind === 'statusMod') {
      refs.push({ path: `grants[${i}].status`, kind: 'status', id: grant.status });
      grant.modifiers.forEach((m, j) => refs.push({ path: `grants[${i}].modifiers[${j}].stat`, kind: 'stat', id: m.stat }));
    } else if (grant.kind === 'provider') return;
    else {
      grant.potencyStatuses?.forEach((id, j) => refs.push({ path: `grants[${i}].potencyStatuses[${j}]`, kind: 'status', id }));
      grant.turnsStatuses?.forEach((id, j) => refs.push({ path: `grants[${i}].turnsStatuses[${j}]`, kind: 'status', id }));
      grant.abilities.forEach((id, j) => refs.push({ path: `grants[${i}].abilities[${j}]`, kind: 'ability', id }));
      if (grant.addEffects !== undefined) refs.push(...effectRefs(`grants[${i}].addEffects`, grant.addEffects.map((a) => a.effect)));
      if (grant.addZoneEffects !== undefined) refs.push(...effectRefs(`grants[${i}].addZoneEffects`, grant.addZoneEffects));
    }
  });
  return refs;
}

export const TALENT_KIND: ContentKind<TalentDef> = {
  registry: TALENTS,
  schema: talentSchema,
  refs: talentRefs,
  check: checkTalents,
};
