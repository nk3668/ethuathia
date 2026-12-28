/**
 * Encounters (ETH-116): things in the dungeon that can be used, such as a fountain, a chest or a
 * bell. An encounter def holds the rules (how close to stand, how often it works, what happens);
 * its name, look, hint and Codex entry come from the `FeatureDef` it points at, so it has no
 * glyph or Codex kind of its own.
 *
 * The sim side is `src/sim/floors/encounters.ts` (placement and state) and
 * `encounterOutcomes.ts` (the `interact` action). A section item that needs a new kind of
 * outcome adds it to `EncounterOutcome` and writes its handler there.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { bundleRefs, effectSchema } from './bundles';
import type { Effect } from './bundles';
import { DRAUGHTS } from './draughts';
import { FEATURE_FOUNTAIN } from './features';
import { ITEM_CATEGORIES } from './itemTypes';
import type { ItemCategory } from './itemTypes';
import { MAX_LOOT_TIER } from './monsterTemplates';
import type { ContentKind, ContentRef } from './kind';
import { requirementRefs, requirementSchema } from './requirements';
import type { Requirement } from './requirements';
import { defShape, idSchema, positiveInt } from './schema';

/** Who an outcome's effects reach: the one who used it, or every living party member on the floor. */
export type EncounterTarget = 'user' | 'party';

/** What a tempering raises first. */
export type TemperTarget = 'weapons' | 'armor';

/** One row of a table outcome. `tag` says how it turns out, so a harmful one can be remembered. */
export interface EncounterTableEntry {
  readonly id: string;
  /** Relative chance: the chance is weight / (sum of every weight). */
  readonly weight: number;
  readonly tag?: 'boon' | 'bane' | 'plain';
  readonly outcome: EncounterOutcome;
}

/** What a marked monster's death pays (ETH-308). */
export interface MonsterPrize {
  /** XP for each living party member on the floor, per floor of depth. */
  readonly xpPerDepth: number;
  /** Class Mastery XP added to each class's run-end bonus. */
  readonly mastery: number;
  /** Chart Fragments for the run's at-risk earnings. */
  readonly fragments: number;
}

export type EncounterOutcome =
  | { readonly kind: 'effects'; readonly target: EncounterTarget; readonly effects: readonly Effect[]; readonly source?: string }
  /** An item, into the user's pack (the default), onto the encounter's tile or onto a free tile beside it (ETH-305). */
  | { readonly kind: 'item'; readonly item: string; readonly qty?: number; readonly to?: 'pack' | 'floor' | 'beside' }
  /** `count` finds of one loot category, picked from what loot places at the floor's depth (ETH-305), left beside it. */
  | { readonly kind: 'find'; readonly category: ItemCategory; readonly count: number; readonly to: 'floor' | 'beside' }
  | { readonly kind: 'gold'; readonly amount: number }
  /** Chart Fragments for the run's at-risk earnings (ETH-300): a bonus section's guaranteed award. Needs limited uses. */
  | { readonly kind: 'fragments'; readonly amount: number }
  /**
   * One weapon or armor of loot tier `tier` (ETH-304), rolled when the floor is built and kept in the
   * part's secret `data`, into the user's pack. The builder that places the encounter rolls it. Needs one use.
   */
  | { readonly kind: 'loot'; readonly tier: number }
  /**
   * Monsters appear on the free tiles nearest the encounter. With `scaled` (ETH-387) each is raised from
   * its own Danger to the floor's (`scaledToDanger`); left out, each has its def's numbers.
   *
   * ETH-308 adds, all optional: `above`, Danger added to the floor's (needs `scaled`); `lootTier`, their
   * elite tier, with no gear; `prize`, paid when that monster dies, from any cause (so `count` must be 1);
   * and `retinue`, more monsters called with them, at the floor's Danger (when `scaled`), sharing their
   * group. With a `retinue` none of them is put on a feature's tile.
   */
  | {
      readonly kind: 'spawn';
      readonly monster: string;
      readonly count?: number;
      readonly scaled?: boolean;
      readonly above?: number;
      readonly lootTier?: number;
      readonly prize?: MonsterPrize;
      readonly retinue?: { readonly monster: string; readonly count: number };
    }
  /**
   * The Bell ward (ETH-306) on every living party member on the floor: `percent` of each one's maximum HP,
   * rounded and at least 1, until spent.
   */
  | { readonly kind: 'bellWard'; readonly percent: number }
  /** Every dormant monster on the floor wakes and is alerted to the user (ETH-306). */
  | { readonly kind: 'wake' }
  /**
   * The party is given a map of the floor below (ETH-307): walls, floors, doors, both stairs and any section gate,
   * and nothing else (`src/sim/floors/mapReveal.ts`). Applied on arrival there, or at once if it was already visited.
   */
  | { readonly kind: 'mapNextFloor' }
  /**
   * Tempers the gear of every living party member on the floor (ETH-312, `sim/floors/temper.ts`): one rank of base
   * enchantment on a weapon or armor, identified and uncursed. A member with nothing to raise has worn gear
   * identified and uncursed, and the party gets `salvagePerDepth` gold per floor of depth for them.
   */
  | { readonly kind: 'temper'; readonly what: TemperTarget; readonly salvagePerDepth: number }
  /**
   * One row picked by weight. `rollAt: 'placement'` rolls every use when the floor is built (only as
   * a def's single `outcome`); `'use'` rolls when it is used. `'draughts'` is the fountain table:
   * every `DRAUGHTS` def.
   */
  | { readonly kind: 'table'; readonly rollAt: 'placement' | 'use'; readonly entries: readonly EncounterTableEntry[] | 'draughts' }
  /**
   * The party takes the bounty kept in the part's secret `data.bounty` (ETH-030, `sim/quests/bountyGivers.ts`, which
   * places the encounter and chooses it). Needs one use.
   */
  | { readonly kind: 'bounty' }
  /**
   * Applies a mid-run cursed modifier (ETH-105, `sim/floors/cursedEncounters.ts`). When `curse` is omitted,
   * raises the rolled Omen stored in `data.omen` by `data.delta` ranks. Needs one use.
   */
  | { readonly kind: 'cursedModifier'; readonly curse?: string }
  | { readonly kind: 'all'; readonly outcomes: readonly EncounterOutcome[] };

export type EncounterOutcomeKind = EncounterOutcome['kind'];

export interface EncounterChoiceDef {
  readonly id: string;
  /** What the choice picker shows. */
  readonly label: string;
  readonly description?: string;
  /** Checked for the one using it. */
  readonly requires?: Requirement;
  /** Paid from the party's gold. */
  readonly cost?: { readonly gold?: number };
  readonly outcome: EncounterOutcome;
}

export interface EncounterDef extends Def {
  /** The `FeatureDef` that gives its name, look, hint and Codex entry. */
  readonly feature: string;
  /** Where the user stands: on the tile, or on it or next to it. */
  readonly reach: 'on' | 'adjacent';
  /** How often it can be used: a number, a range rolled when it is placed, or without limit. */
  readonly uses: number | { readonly min: number; readonly max: number } | 'unlimited';
  /** Left out, only `RunConfig.placedEncounters` (or a generation step of its own) puts it on a floor. */
  readonly placement?: {
    readonly depth?: { readonly min?: number; readonly max?: number };
    /** The chance a floor in range has any, from 0 to 1. Default 1. */
    readonly chance?: number;
    /** How many such a floor gets. Default 1. */
    readonly count?: { readonly min?: number; readonly max?: number };
  };
  /** Give exactly one of `choices` and `outcome`. */
  readonly choices?: readonly EncounterChoiceDef[];
  readonly outcome?: EncounterOutcome;
  /** For log and trace text: "drink from", "drinks from", "drinking from". */
  readonly verb: { readonly base: string; readonly present: string; readonly gerund: string };
  /** What one use is called, singular and plural, for "2 draughts left". Default use, uses. */
  readonly unit?: readonly [string, string];
  /** Said after "The <name> " when it has no uses left: in the refusal and in the log. */
  readonly spent?: { readonly reason: string; readonly log: string };
  /** The feature states it is drawn and described in. Default ready, spent. */
  readonly states?: { readonly ready: string; readonly spent: string };
  /** Its own log line for an item it gives, with `{item}` where the item goes: "The keepers leave {item}." */
  readonly grantText?: string;
  /** Its name is plural ("Grove keepers"): text says "the grove keepers", never "a". */
  readonly plural?: boolean;
  /**
   * Set for one that can't be used while a monster keeping it lives (ETH-312, `MonsterPart.guards`): `reason` is
   * said after "The <name> " in the refusal and the trace, `note` in the tooltip.
   */
  readonly lock?: { readonly reason: string; readonly note: string };
  /** How the AI uses it. `desire` 0 means only a rule that names it seeks it out. Default 1. */
  readonly ai?: { readonly defaultChoice?: string; readonly desire?: number };
}

export const ENCOUNTERS = new Registry<EncounterDef>('encounter');

/** The rows of a table outcome, with the fountain table read from `DRAUGHTS`. */
export function tableEntries(table: Extract<EncounterOutcome, { kind: 'table' }>): readonly EncounterTableEntry[] {
  if (table.entries !== 'draughts') return table.entries;
  return DRAUGHTS.all().map((d) => ({
    id: d.id,
    weight: d.weight,
    tag: d.outcome,
    outcome: { kind: 'effects', target: 'user', effects: d.bundle.effects ?? [], source: d.id },
  }));
}

const outcomeSchema: z.ZodType<EncounterOutcome> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('effects'), target: z.enum(['user', 'party']), effects: z.array(effectSchema), source: z.string().min(1).optional() }),
    z.strictObject({ kind: z.literal('item'), item: z.string().min(1), qty: positiveInt.optional(), to: z.enum(['pack', 'floor', 'beside']).optional() }),
    z.strictObject({ kind: z.literal('find'), category: z.enum(ITEM_CATEGORIES), count: positiveInt, to: z.enum(['floor', 'beside']) }),
    z.strictObject({ kind: z.literal('gold'), amount: positiveInt }),
    z.strictObject({ kind: z.literal('fragments'), amount: positiveInt }),
    z.strictObject({ kind: z.literal('loot'), tier: positiveInt.max(MAX_LOOT_TIER, `must be at most ${MAX_LOOT_TIER}`) }),
    z
      .strictObject({
        kind: z.literal('spawn'),
        monster: z.string().min(1),
        count: positiveInt.optional(),
        scaled: z.boolean().optional(),
        above: positiveInt.optional(),
        lootTier: positiveInt.max(MAX_LOOT_TIER, `must be at most ${MAX_LOOT_TIER}`).optional(),
        prize: z.strictObject({ xpPerDepth: positiveInt, mastery: positiveInt, fragments: positiveInt }).optional(),
        retinue: z.strictObject({ monster: z.string().min(1), count: positiveInt }).optional(),
      })
      .refine((o) => o.above === undefined || o.scaled === true, { message: '"above" needs "scaled"' })
      .refine((o) => o.prize === undefined || (o.count ?? 1) === 1, { message: 'a prize needs a count of 1' }),
    z.strictObject({ kind: z.literal('bellWard'), percent: positiveInt }),
    z.strictObject({ kind: z.literal('wake') }),
    z.strictObject({ kind: z.literal('bounty') }),
    z.strictObject({ kind: z.literal('cursedModifier'), curse: z.string().min(1).optional() }),
    z.strictObject({
      kind: z.literal('table'),
      rollAt: z.enum(['placement', 'use']),
      entries: z.union([
        z.literal('draughts'),
        z
          .array(z.strictObject({ id: z.string().min(1), weight: positiveInt, tag: z.enum(['boon', 'bane', 'plain']).optional(), outcome: outcomeSchema }))
          .min(1),
      ]),
    }),
    z.strictObject({ kind: z.literal('all'), outcomes: z.array(outcomeSchema).min(1) }),
    z.strictObject({ kind: z.literal('mapNextFloor') }),
    z.strictObject({ kind: z.literal('temper'), what: z.enum(['weapons', 'armor']), salvagePerDepth: positiveInt }),
  ]),
);

const choiceSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/, 'choice ids must be lowercase'),
  label: z.string().trim().min(1),
  description: z.string().trim().min(1).optional(),
  requires: requirementSchema.optional(),
  cost: z.strictObject({ gold: positiveInt.optional() }).optional(),
  outcome: outcomeSchema,
});

const range = z.strictObject({ min: z.int().min(0).optional(), max: z.int().min(0).optional() });

/** True if `outcome` holds a table rolled at placement anywhere inside it. */
function rollsAtPlacement(outcome: EncounterOutcome): boolean {
  if (outcome.kind === 'all') return outcome.outcomes.some(rollsAtPlacement);
  if (outcome.kind !== 'table') return false;
  return outcome.rollAt === 'placement' || (outcome.entries !== 'draughts' && outcome.entries.some((e) => rollsAtPlacement(e.outcome)));
}

/** True if `outcome` can award Chart Fragments. */
function awardsFragments(outcome: EncounterOutcome): boolean {
  if (outcome.kind === 'all') return outcome.outcomes.some(awardsFragments);
  if (outcome.kind === 'table') return outcome.entries !== 'draughts' && outcome.entries.some((e) => awardsFragments(e.outcome));
  return outcome.kind === 'fragments' || (outcome.kind === 'spawn' && outcome.prize !== undefined);
}

/** The article a first mention of `def` takes: "a fountain", "an altar", "the grove keepers". */
export function encounterArticle({ name, plural }: Pick<EncounterDef, 'name' | 'plural'>): string {
  if (plural === true) return 'the';
  return /^[aeiou]/i.test(name) ? 'an' : 'a';
}

/** True if `outcome` can leave items on the ground, on the encounter's tile or beside it (ETH-305). */
export function leavesItems(outcome: EncounterOutcome): boolean {
  if (outcome.kind === 'all') return outcome.outcomes.some(leavesItems);
  if (outcome.kind === 'table') return outcome.entries !== 'draughts' && outcome.entries.some((e) => leavesItems(e.outcome));
  return outcome.kind === 'find' || (outcome.kind === 'item' && outcome.to !== 'pack' && outcome.to !== undefined);
}

/** What taking `outcome` tempers, anywhere inside it, or `null`. */
export function choiceTempers(outcome: EncounterOutcome): TemperTarget | null {
  if (outcome.kind === 'temper') return outcome.what;
  if (outcome.kind !== 'all') return null;
  return outcome.outcomes.map(choiceTempers).find((what) => what !== null) ?? null;
}

/** The `loot` outcomes anywhere inside `outcome`. */
export function lootOutcomes(outcome: EncounterOutcome): Extract<EncounterOutcome, { kind: 'loot' }>[] {
  if (outcome.kind === 'all') return outcome.outcomes.flatMap(lootOutcomes);
  if (outcome.kind === 'table') return outcome.entries === 'draughts' ? [] : outcome.entries.flatMap((e) => lootOutcomes(e.outcome));
  return outcome.kind === 'loot' ? [outcome] : [];
}

/** Every id an outcome names, at any depth. */
function outcomeRefs(path: string, outcome: EncounterOutcome): ContentRef[] {
  switch (outcome.kind) {
    case 'effects':
      return bundleRefs(path, { effects: outcome.effects });
    case 'item':
      return [{ path: `${path}.item`, kind: 'item', id: outcome.item }];
    case 'gold':
    case 'fragments':
    case 'find':
    case 'loot':
    case 'bellWard':
    case 'wake':
    case 'bounty':
    case 'cursedModifier':
    case 'mapNextFloor':
    case 'temper':
      return [];
    case 'spawn':
      return [
        { path: `${path}.monster`, kind: 'monster', id: outcome.monster },
        ...(outcome.retinue === undefined ? [] : [{ path: `${path}.retinue.monster`, kind: 'monster', id: outcome.retinue.monster }]),
      ];
    case 'table':
      return outcome.entries === 'draughts' ? [] : outcome.entries.flatMap((e, i) => outcomeRefs(`${path}.entries[${i}].outcome`, e.outcome));
    case 'all':
      return outcome.outcomes.flatMap((o, i) => outcomeRefs(`${path}.outcomes[${i}]`, o));
  }
}

export const ENCOUNTER_KIND: ContentKind<EncounterDef> = {
  registry: ENCOUNTERS,
  schema: z
    .strictObject({
      ...defShape('encounter'),
      feature: idSchema('feature'),
      reach: z.enum(['on', 'adjacent']),
      uses: z.union([positiveInt, z.strictObject({ min: positiveInt, max: positiveInt }), z.literal('unlimited')]),
      placement: z.strictObject({ depth: range.optional(), chance: z.number().min(0).max(1).optional(), count: range.optional() }).optional(),
      choices: z.array(choiceSchema).min(1).optional(),
      outcome: outcomeSchema.optional(),
      verb: z.strictObject({ base: z.string().min(1), present: z.string().min(1), gerund: z.string().min(1) }),
      unit: z.tuple([z.string().min(1), z.string().min(1)]).optional(),
      spent: z.strictObject({ reason: z.string().min(1), log: z.string().min(1) }).optional(),
      states: z.strictObject({ ready: z.string().min(1), spent: z.string().min(1) }).optional(),
      plural: z.boolean().optional(),
      lock: z.strictObject({ reason: z.string().min(1), note: z.string().min(1) }).optional(),
      grantText: z.string().regex(/^[^{}]*\{item\}[^{}]*$/, 'must name {item} once').optional(),
      ai: z.strictObject({ defaultChoice: z.string().min(1).optional(), desire: z.number().min(0).optional() }).optional(),
    })
    .superRefine((def, ctx) => {
      const problem = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if ((def.choices === undefined) === (def.outcome === undefined)) problem('outcome', 'give exactly one of "outcome" and "choices"');
      if (typeof def.uses === 'object' && def.uses.min > def.uses.max) problem('uses', 'min is above max');
      const ids = def.choices?.map((c) => c.id) ?? [];
      if (new Set(ids).size !== ids.length) problem('choices', 'choice ids must be unique');
      if (def.ai?.defaultChoice !== undefined && !ids.includes(def.ai.defaultChoice)) problem('ai', 'defaultChoice is not one of the choices');
      if (def.choices?.some((c) => rollsAtPlacement(c.outcome)) === true) problem('choices', 'a table rolled at placement must be the single outcome');
      const single = def.outcome;
      const outcomes = [...(single === undefined ? [] : [single]), ...(def.choices ?? []).map((c) => c.outcome)];
      if (def.uses === 'unlimited' && outcomes.some(awardsFragments)) problem('uses', 'Chart Fragments need a limited number of uses');
      const loot = outcomes.map((o) => lootOutcomes(o).length);
      if (loot.some((n) => n > 0) && def.uses !== 1) problem('uses', 'a loot outcome holds one item, so it needs exactly one use');
      if (loot.some((n) => n > 1)) problem('outcome', 'only one loot outcome can be taken');
      if (outcomes.some((o) => o.kind === 'bounty') && def.uses !== 1) problem('uses', 'a bounty outcome holds one bounty, so it needs exactly one use');
      if (outcomes.some((o) => o.kind === 'cursedModifier') && def.uses !== 1) problem('uses', 'a cursedModifier outcome needs exactly one use');
      if (single !== undefined && rollsAtPlacement(single)) {
        const inner = single.kind === 'table' && single.entries !== 'draughts' && single.entries.some((e) => rollsAtPlacement(e.outcome));
        if (single.kind !== 'table' || inner) problem('outcome', 'a table rolled at placement must be the single outcome');
        if (def.uses === 'unlimited') problem('uses', 'a table rolled at placement needs a limited number of uses');
      }
    }),
  refs: (def) => [
    { path: 'feature', kind: 'feature', id: def.feature },
    ...(def.outcome === undefined ? [] : outcomeRefs('outcome', def.outcome)),
    ...(def.choices ?? []).flatMap((c, i) => [
      ...outcomeRefs(`choices[${i}].outcome`, c.outcome),
      ...(c.requires === undefined ? [] : requirementRefs(`choices[${i}].requires`, c.requires, 'actor')),
    ]),
  ],
};

/** Registers an encounter def and returns it. Its shape is checked by `validateContent`. */
export function defineEncounter(def: EncounterDef): EncounterDef {
  return ENCOUNTERS.register(def);
}

/** A fountain (ETH-072): 2 to 4 draughts from the fountain table, set when the floor is made. */
export const ENCOUNTER_FOUNTAIN = defineEncounter({
  id: 'encounter.fountain',
  name: FEATURE_FOUNTAIN.name,
  description: 'Drink from the fountain you are standing on. Each drink is the next draught it holds, until it runs dry.',
  tags: ['fountain'],
  feature: FEATURE_FOUNTAIN.id,
  reach: 'on',
  uses: { min: 2, max: 4 },
  outcome: { kind: 'table', rollAt: 'placement', entries: 'draughts' },
  verb: { base: 'drink from', present: 'drinks from', gerund: 'drinking from' },
  unit: ['draught', 'draughts'],
  spent: { reason: 'is dry', log: 'runs dry' },
  states: { ready: 'flowing', spent: 'dry' },
});
