/**
 * Bundles (docs/ARCHITECTURE.md §2.2): the shared data shape for anything that changes an actor.
 * A bundle has stat `modifiers`, one-shot `effects` and `triggers` (an event kind that runs
 * effects). Statuses, traits, gear, food, blessings and Omen ranks all carry one in a `bundle`
 * field, so the sim reads them all the same way.
 *
 * Content names stats, statuses and trigger kinds by id string; `bundleRefs` lists them so
 * validation checks them against the sim's tables (`stat`, `status`, `trigger`).
 *
 * The `bundle` kind below is for bundles that are not part of another def (a trait, a blessing,
 * a test fixture). Its ids are `bundle.*`.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind, ContentRef } from './kind';
import { defShape, positiveInt } from './schema';

/** A stat change. `add` adds `value`; `mul` multiplies the stat by `value` (1.5 is +50%). */
export interface Modifier {
  /** A stat id (`hp`, `speed`, `sight`, …), checked against the sim's `STAT_IDS`. */
  readonly stat: string;
  readonly op: 'add' | 'mul';
  readonly value: number;
}

/** Who an effect lands on: the bundle's holder (default), or the other party to the event. */
export type EffectTarget = 'self' | 'other';

/** Who a ground zone acts on relative to its creator's faction (`ETH-209`). */
export const ZONE_AFFECTS = ['allies', 'foes', 'both'] as const;
export type ZoneAffects = (typeof ZONE_AFFECTS)[number];

/** Maximum radius (in tiles) and duration (in turns) for a ground zone. */
export const MAX_ZONE_RADIUS = 5;
export const MAX_ZONE_TURNS = 50;

/** Effects that can run each turn on actors standing inside a ground zone. */
export type ZoneTickEffect =
  /** Restores `amount` HP, never above maximum HP. */
  | { readonly kind: 'heal'; readonly amount: number; readonly to?: EffectTarget }
  /** Removes `amount` HP, never below 0. Death is the combat domain's (ETH-060). */
  | { readonly kind: 'damage'; readonly amount: number; readonly to?: EffectTarget }
  /** Applies the status `status` for `turns` of the target's turns, at `potency` (default 1). */
  | { readonly kind: 'applyStatus'; readonly status: string; readonly turns: number; readonly potency?: number; readonly to?: EffectTarget }
  /**
   * Identifies unidentified carried or worn items (ETH-044): `one` (default) identifies one item,
   * `all` (or `potency >= 1.5`, e.g. a blessed scroll) identifies everything carried and worn.
   */
  | { readonly kind: 'identify'; readonly scope?: 'one' | 'all'; readonly to?: EffectTarget }
  /**
   * Lifts curses from items (ETH-044): `worn` (default) uncurses worn gear, `all` (or
   * `potency >= 1.5`, e.g. a blessed scroll) also reaches carried items. Both skip kept bargains.
   */
  | { readonly kind: 'uncurse'; readonly scope?: 'worn' | 'all'; readonly to?: EffectTarget }
  /**
   * Moves the target `tiles` tiles straight away from the other party of the event (ETH-037),
   * stopping at walls, closed doors and other actors. `potency` scales the distance.
   */
  | { readonly kind: 'pushBack'; readonly tiles: number; readonly to?: EffectTarget }
  /** Grants a damage-absorbing Ward (`status.warded`) for `turns` turns, absorbing `amount` damage. */
  /** `alliesWithin` also wards every living actor of the target’s faction within that many tiles (ETH-351). */
  | { readonly kind: 'ward'; readonly amount: number; readonly turns: number; readonly alliesWithin?: number; readonly to?: EffectTarget }
  /**
   * Removes statuses from the target (ETH-218): the listed `statuses`, or every `helpful` or every
   * `harmful` one (`StatusDef.harmful`). Exactly one of the two selectors. `max` limits how many go
   * (oldest first); left out, all that match. Potency does not change what is removed.
   */
  | {
      readonly kind: 'removeStatus';
      readonly statuses?: readonly string[];
      readonly which?: 'helpful' | 'harmful';
      readonly max?: number;
      readonly to?: EffectTarget;
    };

/**
 * One effect. The sim's interpreter (`runEffect` in `src/sim/stats/effects.ts`) has one case per
 * `kind`; a new kind is one member here, one schema option below and one case there.
 */
export type Effect =
  | ZoneTickEffect
  /**
   * The mirror of `pushBack` (ETH-415): moves the target up to `tiles` tiles toward the other party of the
   * event, stopping beside them and at whatever a push stops at. `potency` scales the distance.
   */
  | { readonly kind: 'pull'; readonly tiles: number; readonly to?: EffectTarget }
  /**
   * The target, a monster, brings out one `monster` on a free tile beside it (ETH-416), in its group and already
   * alert. What it brings out pays nothing when it dies. `limit` is how many one user ever brings out. It draws
   * no random number, and potency does not change it.
   */
  | { readonly kind: 'hatch'; readonly monster: string; readonly limit: number; readonly to?: EffectTarget }
  /** Restores `amount` MP, never above maximum MP (ETH-203). */
  | { readonly kind: 'restoreMp'; readonly amount: number; readonly to?: EffectTarget }
  /**
   * Takes `turns` off every running ability cooldown of the target, except the ability that is the
   * effect's source (ETH-203). A cooldown that reaches 0 ends.
   */
  | { readonly kind: 'cutCooldowns'; readonly turns: number; readonly to?: EffectTarget }
  /**
   * Places a lasting ground zone (`ETH-209`) centered at the target tile (or `pos` in `EffectCtx`)
   * that pulses its `effects` each turn on matching actors within `radius`.
   */
  | {
      readonly kind: 'createZone';
      readonly name: string;
      readonly radius: number;
      readonly turns: number;
      readonly affects: ZoneAffects;
      readonly effects: readonly ZoneTickEffect[];
      readonly to?: EffectTarget;
    }
  /**
   * Shows the party where the stairs down are on the target's floor (ETH-201, Lay of the Land): only that
   * tile and its feature are written into the party's memory, nothing else. Does nothing on the bottom
   * floor or when they are already known. Potency does not change it.
   */
  | { readonly kind: 'revealStairs'; readonly to?: EffectTarget }
  /**
   * `amount` damage to one other living foe within 1 tile of the other party of the event (ETH-351): the nearest
   * to it, then the lowest id, among those its holder can see. It draws no random number, fires no `trigger.hit`
   * and never strikes the other party itself. The holder gets a kill.
   */
  | { readonly kind: 'arc'; readonly amount: number; readonly to?: never }
  /**
   * Revives a fallen party member at `hpShare` of max HP, optionally applying `status` for `turns` (ETH-173).
   */
  | { readonly kind: 'revive'; readonly hpShare: number; readonly status?: string; readonly turns?: number; readonly to?: EffectTarget };

export type EffectKind = Effect['kind'];

/** "When `on` happens to the holder, run `effects`." `on` is a trigger kind id (`trigger.*`). */
export interface Trigger {
  readonly on: string;
  /**
   * Runs only when the other party to the event is adjacent (within 1 tile, same floor): a melee-only answer such as
   * barbs or a shield shove (ETH-130). A ranged blow, or an event with no other party, skips it. Default: no filter.
   */
  readonly adjacentOnly?: boolean;
  /** Skipped while the holder has any of these statuses (ETH-251: a regrowth that burning stops). Default: no filter. */
  readonly unlessStatus?: readonly string[];
  /**
   * Runs only while a living monster of one of these defs shares the holder's group and floor (ETH-139: Orsolt is
   * fed while one of his own flues lives). A holder with no group never runs it. Default: no filter.
   */
  readonly whileGroupAlive?: readonly string[];
  /** Runs only while the holder's HP is strictly below this percent of its maximum (ETH-414). Default: no filter. */
  readonly belowHpPct?: number;
  /** Runs only when the other party to the event has one of these statuses (ETH-415). Default: no filter. */
  readonly otherStatus?: readonly string[];
  readonly effects: readonly Effect[];
}

/**
 * A fact about the foe or the holder at the moment of a blow (ETH-218). `who` is `target` (the one
 * struck or healed, the default) or `self` (the holder).
 */
export type Condition =
  /** Any one of `statuses` is active. */
  | { readonly kind: 'status'; readonly statuses: readonly string[]; readonly who?: 'target' | 'self' }
  /** HP is strictly below `pct` percent of its maximum. */
  | { readonly kind: 'hpBelow'; readonly pct: number; readonly who?: 'target' | 'self' }
  /** The holder's main-hand weapon is of one of these families (ETH-035). */
  | { readonly kind: 'weapon'; readonly families: readonly string[] };

export type ConditionKind = Condition['kind'];

/** Weapon families a `weapon` condition may name (kept equal to `GEAR_FAMILY_INFO`'s weapons by a test). */
export const WEAPON_FAMILIES = ['blade', 'axe', 'blunt', 'staff', 'sling', 'bow'] as const;

/** What a conditional modifier changes: a blow's damage or accuracy, or the amount a heal restores. */
export const CONDITIONAL_STATS = ['damage', 'accuracy', 'healing'] as const;
export type ConditionalStat = (typeof CONDITIONAL_STATS)[number];

/**
 * A bonus that holds only while every condition in `when` does. It is read at the point of a blow
 * or an ability effect, never by `statValue`, because it needs a target. Without `abilities` it
 * touches the holder's plain weapon blows; with `'all'` it touches plain blows and every ability's
 * blows/effects; with a list, only those abilities' strike and effects.
 * Each spent talent rank adds the modifier once.
 */
export interface ConditionalModifier {
  readonly stat: ConditionalStat;
  readonly op: 'add' | 'mul';
  readonly value: number;
  readonly when: readonly Condition[];
  readonly abilities?: 'all' | readonly string[];
}

export interface Bundle {
  readonly modifiers?: readonly Modifier[];
  /** Bonuses that need a foe or a state to hold (ETH-218). */
  readonly conditional?: readonly ConditionalModifier[];
  /** Run once, by whatever uses the bundle (a potion, a scroll). Attaching a bundle doesn't run them. */
  readonly effects?: readonly Effect[];
  readonly triggers?: readonly Trigger[];
}

const targetSchema = z.enum(['self', 'other']).optional();

export const modifierSchema: z.ZodType<Modifier> = z
  .strictObject({
    stat: z.string().min(1),
    op: z.enum(['add', 'mul']),
    value: z.number().refine(Number.isFinite, 'must be a finite number'),
  })
  .refine((m) => m.op !== 'mul' || m.value >= 0, { message: 'a mul modifier must not be negative', path: ['value'] });

const removeStatusSchema = z
  .strictObject({
    kind: z.literal('removeStatus'),
    statuses: z.array(z.string().min(1)).min(1, 'must name at least one status').optional(),
    which: z.enum(['helpful', 'harmful']).optional(),
    max: positiveInt.optional(),
    to: targetSchema,
  })
  .refine((e) => (e.statuses === undefined) !== (e.which === undefined), { message: 'needs exactly one of statuses or which' });

const whoSchema = z.enum(['target', 'self']).optional();

export const conditionSchema: z.ZodType<Condition> = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('status'), statuses: z.array(z.string().min(1)).min(1, 'must name at least one status'), who: whoSchema }),
  z.strictObject({
    kind: z.literal('hpBelow'),
    pct: z.number().int('must be a whole number').min(1, 'must be at least 1').max(99, 'must be at most 99'),
    who: whoSchema,
  }),
  z.strictObject({ kind: z.literal('weapon'), families: z.array(z.enum(WEAPON_FAMILIES)).min(1, 'must name at least one family') }),
]);

export const conditionalModifierSchema: z.ZodType<ConditionalModifier> = z
  .strictObject({
    stat: z.enum(CONDITIONAL_STATS),
    op: z.enum(['add', 'mul']),
    value: z.number().refine(Number.isFinite, 'must be a finite number'),
    when: z.array(conditionSchema).min(1, 'needs at least one condition'),
    abilities: z
      .union([z.literal('all'), z.array(z.string().min(1)).min(1, 'must name at least one ability')])
      .optional(),
  })
  .refine((m) => m.op !== 'mul' || m.value >= 0, { message: 'a mul modifier must not be negative', path: ['value'] })
  .refine((m) => m.stat !== 'healing' || m.abilities !== undefined, { message: 'a healing bonus needs abilities', path: ['abilities'] });

const zoneTickEffectOptions = [
  removeStatusSchema,
  z.strictObject({ kind: z.literal('heal'), amount: positiveInt, to: targetSchema }),
  z.strictObject({ kind: z.literal('damage'), amount: positiveInt, to: targetSchema }),
  z.strictObject({
    kind: z.literal('applyStatus'),
    status: z.string().min(1),
    turns: positiveInt,
    potency: z.number().positive('must be above 0').optional(),
    to: targetSchema,
  }),
  z.strictObject({
    kind: z.literal('identify'),
    scope: z.enum(['one', 'all']).optional(),
    to: targetSchema,
  }),
  z.strictObject({
    kind: z.literal('uncurse'),
    scope: z.enum(['worn', 'all']).optional(),
    to: targetSchema,
  }),
  z.strictObject({ kind: z.literal('pushBack'), tiles: z.number().int('must be a whole number').min(1, 'must be at least 1').max(4, 'must be at most 4'), to: targetSchema }),
  z.strictObject({
    kind: z.literal('ward'),
    amount: positiveInt,
    turns: positiveInt,
    alliesWithin: positiveInt.optional(),
    to: targetSchema,
  }),
] as const;

export const zoneTickEffectSchema: z.ZodType<ZoneTickEffect> = z
  .discriminatedUnion('kind', [...zoneTickEffectOptions])
  .refine((e) => e.kind !== 'ward' || e.alliesWithin === undefined, 'a zone already picks who it wards: no alliesWithin');

const sharedEffectOptions = [
  ...zoneTickEffectOptions,
  z.strictObject({ kind: z.literal('restoreMp'), amount: positiveInt, to: targetSchema }),
  z.strictObject({ kind: z.literal('cutCooldowns'), turns: positiveInt, to: targetSchema }),
  z.strictObject({
    kind: z.literal('createZone'),
    name: z.string().min(1),
    radius: z.number().int('must be a whole number').min(0, 'must be at least 0').max(MAX_ZONE_RADIUS, `must be at most ${MAX_ZONE_RADIUS}`),
    turns: positiveInt.max(MAX_ZONE_TURNS, `must be at most ${MAX_ZONE_TURNS}`),
    affects: z.enum(ZONE_AFFECTS),
    effects: z.array(zoneTickEffectSchema).min(1, 'must have at least one effect'),
    to: targetSchema,
  }),
  z.strictObject({ kind: z.literal('pull'), tiles: z.number().int('must be a whole number').min(1, 'must be at least 1').max(4, 'must be at most 4'), to: targetSchema }),
  z.strictObject({ kind: z.literal('hatch'), monster: z.string().min(1), limit: z.number().int('must be a whole number').min(1, 'must be at least 1').max(4, 'must be at most 4'), to: targetSchema }),
  z.strictObject({ kind: z.literal('revealStairs'), to: targetSchema }),
  z.strictObject({ kind: z.literal('arc'), amount: positiveInt }),
] as const;

/** The ground a dying monster leaves (`MonsterDef.onDeath`, ETH-414): a zone's fields without `affects`. */
export const deathZoneSchema = z.strictObject({
  name: z.string().min(1),
  radius: z.number().int('must be a whole number').min(0, 'must be at least 0').max(MAX_ZONE_RADIUS, `must be at most ${MAX_ZONE_RADIUS}`),
  turns: positiveInt.max(MAX_ZONE_TURNS, `must be at most ${MAX_ZONE_TURNS}`),
  effects: z.array(zoneTickEffectSchema).min(1, 'must have at least one effect'),
});

export const bundleEffectSchema: z.ZodType<Effect> = z.discriminatedUnion('kind', [...sharedEffectOptions]);

export const effectSchema: z.ZodType<Effect> = z.discriminatedUnion('kind', [
  ...sharedEffectOptions,
  z
    .strictObject({
      kind: z.literal('revive'),
      hpShare: z.number().refine((n) => Number.isFinite(n) && n > 0 && n <= 1, 'hpShare must be in (0, 1]'),
      status: z.string().min(1).optional(),
      turns: positiveInt.optional(),
      to: targetSchema,
    })
    .refine((e) => (e.status === undefined) === (e.turns === undefined), { message: 'status and turns must both be set or both omitted' }),
]);

export const triggerSchema: z.ZodType<Trigger> = z.strictObject({
  on: z.string().min(1),
  adjacentOnly: z.boolean().optional(),
  unlessStatus: z.array(z.string().min(1)).min(1, 'must name at least one status').optional(),
  whileGroupAlive: z.array(z.string().min(1)).min(1, 'must name at least one monster').optional(),
  belowHpPct: z.number().int('must be a whole number').min(1, 'must be at least 1').max(99, 'must be at most 99').optional(),
  otherStatus: z.array(z.string().min(1)).min(1, 'must name at least one status').optional(),
  effects: z.array(bundleEffectSchema).min(1, 'must have at least one effect'),
});

export const bundleSchema: z.ZodType<Bundle> = z.strictObject({
  modifiers: z.array(modifierSchema).optional(),
  conditional: z.array(conditionalModifierSchema).optional(),
  effects: z.array(bundleEffectSchema).optional(),
  triggers: z.array(triggerSchema).optional(),
});

/** The ids an effect list mentions, for `ContentKind.refs`. */
export function effectRefs(path: string, effects: readonly Effect[] | undefined): ContentRef[] {
  const refs: ContentRef[] = [];
  effects?.forEach((e, i) => {
    if (e.kind === 'applyStatus') refs.push({ path: `${path}[${i}].status`, kind: 'status', id: e.status });
    else if (e.kind === 'revive' && e.status !== undefined) refs.push({ path: `${path}[${i}].status`, kind: 'status', id: e.status });
    else if (e.kind === 'removeStatus') e.statuses?.forEach((id, j) => refs.push({ path: `${path}[${i}].statuses[${j}]`, kind: 'status', id }));
    else if (e.kind === 'createZone') refs.push(...effectRefs(`${path}[${i}].effects`, e.effects));
    else if (e.kind === 'hatch') refs.push({ path: `${path}[${i}].monster`, kind: 'monster', id: e.monster });
  });
  return refs;
}

/**
 * The ids a bundle mentions (stats, statuses, trigger kinds), for `ContentKind.refs`. `path` is
 * where the bundle sits in its def, e.g. `bundle`.
 */
export function bundleRefs(path: string, bundle: Bundle): ContentRef[] {
  const refs: ContentRef[] = [];
  bundle.modifiers?.forEach((m, i) => refs.push({ path: `${path}.modifiers[${i}].stat`, kind: 'stat', id: m.stat }));
  bundle.conditional?.forEach((m, i) => {
    m.when.forEach((c, j) => {
      if (c.kind === 'status') c.statuses.forEach((id, k) => refs.push({ path: `${path}.conditional[${i}].when[${j}].statuses[${k}]`, kind: 'status', id }));
    });
    if (Array.isArray(m.abilities)) m.abilities.forEach((id, j) => refs.push({ path: `${path}.conditional[${i}].abilities[${j}]`, kind: 'ability', id }));
  });
  refs.push(...effectRefs(`${path}.effects`, bundle.effects));
  bundle.triggers?.forEach((t, i) => {
    refs.push({ path: `${path}.triggers[${i}].on`, kind: 'trigger', id: t.on });
    t.unlessStatus?.forEach((id, j) => refs.push({ path: `${path}.triggers[${i}].unlessStatus[${j}]`, kind: 'status', id }));
    t.otherStatus?.forEach((id, j) => refs.push({ path: `${path}.triggers[${i}].otherStatus[${j}]`, kind: 'status', id }));
    t.whileGroupAlive?.forEach((id, j) => refs.push({ path: `${path}.triggers[${i}].whileGroupAlive[${j}]`, kind: 'monster', id }));
    refs.push(...effectRefs(`${path}.triggers[${i}].effects`, t.effects));
  });
  return refs;
}

/** A bundle that is a def of its own. */
export interface BundleDef extends Def {
  readonly bundle: Bundle;
}

export const BUNDLES = new Registry<BundleDef>('bundle');

export const BUNDLE_KIND: ContentKind<BundleDef> = {
  registry: BUNDLES,
  schema: z.strictObject({ ...defShape('bundle'), bundle: bundleSchema }),
  refs: (def) => bundleRefs('bundle', def.bundle),
};

/** Registers a bundle def and returns it. Its shape is checked by `validateContent`. */
export function defineBundle(def: BundleDef): BundleDef {
  return BUNDLES.register(def);
}
