/**
 * Bounties (ETH-029, CLAUDE.md §6, Quests): side quests picked from the bounty board on the Prepare
 * screen. A bounty never ends a run, never turns the party for home and doesn't count for victory.
 *
 * A def says what is asked (`objective`, the shared objective engine's, `objectives.ts`), what
 * finishing it pays (`reward`, currency id → amount, into the run's at-risk total) and the dungeon
 * whose board offers it. The first set is in `bountyDefs.ts`; the sim's half is
 * `src/sim/quests/bounties.ts` and the board is `src/meta/prepare/bounties.ts`.
 *
 * A **route bounty** counts `branchCrossed`: the party reaching the floor where a fork's two sides
 * meet again, matched by the side's stratum (`match.stratum`) or its way (`match.routeType`).
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import { DUNGEONS } from './dungeons';
import type { ContentKind, ContentRef } from './kind';
import { objectiveRefs, objectiveSchema } from './objectives';
import type { CountObjective, ReachObjective } from './objectives';
import { ROUTE_TYPES } from './routeTypes';
import { defShape, idSchema, positiveInt } from './schema';
import { BUILDINGS, CURRENCY_KEY, UPGRADES } from './upgrades';

export interface BountyDef extends Def {
  /** The dungeon (a `dungeon.*` id) whose board offers it. */
  readonly dungeon: string;
  /** What it asks: events counted (`count`) or a floor reached (`reach`). Neither can be undone. */
  readonly objective: CountObjective | ReachObjective;
  /** Currency id → amount, paid once into the run's at-risk total. The Omen multiplier applies to it. */
  readonly reward: Readonly<Record<string, number>>;
  /** The Omen rank (and higher) under which it can't be done: the board says so and refuses it. */
  readonly ruledOutBy?: { readonly omen: string; readonly rank: number };
  /**
   * Found in the dungeon (ETH-030), never on the board: the givers that hand it out and, for a kill,
   * the strata it is offered in.
   */
  readonly found?: { readonly encounters: readonly string[]; readonly strata?: readonly string[] };
}

/** The event a route bounty counts (`src/sim/quests/bounties.ts` emits it). */
export const BRANCH_CROSSED_EVENT = 'branchCrossed';

/**
 * The kind of a bounty, which the board limits: a `kill` of one monster, a `route` (a side of a fork
 * or a named way), or any `other`.
 */
export type BountyType = 'kill' | 'route' | 'other';

export function bountyType(def: BountyDef): BountyType {
  const { objective } = def;
  if (objective.kind !== 'count') return 'other';
  if (objective.event === 'killed') return 'kill';
  return objective.event === BRANCH_CROSSED_EVENT ? 'route' : 'other';
}

/** The monster, stratum or route type a bounty's objective names, if it matches on `field`. */
export function bountySubject(def: BountyDef, field: 'victimDef' | 'stratum' | 'routeType'): string | undefined {
  const value = def.objective.kind === 'count' ? def.objective.match?.[field] : undefined;
  return typeof value === 'string' ? value : undefined;
}

const plain = (text: string): string => text.toLowerCase().replaceAll('’', "'");

/** The town buildings and nodes a bounty's text names. A new player reads the board before knowing any of them. */
function townNamed(def: BountyDef): string[] {
  const text = plain([def.name, def.description, def.hint ?? ''].join('\n'));
  return [...BUILDINGS.all(), ...UPGRADES.all()]
    .map((node) => node.name)
    .filter((name) => new RegExp(`\\b${plain(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text));
}

/** A floor a bounty asks for must exist in the shallowest roll of its dungeon; a side it names must be a side there; its text names no town building or node. */
export function checkBounties(defs: readonly BountyDef[]): string[] {
  const problems: string[] = [];
  for (const def of defs) {
    if (!DUNGEONS.has(def.dungeon)) continue; // the ref check reports it
    const dungeon = DUNGEONS.get(def.dungeon);
    const forks = (dungeon.strata ?? []).filter((s) => s.alternate !== undefined);
    const label = `bounty "${def.id}"`;
    for (const name of townNamed(def)) problems.push(`${label}: its text names the town's "${name}", which the player may not know of`);
    if (def.objective.kind === 'reach' && def.objective.depth > dungeon.depth.min) {
      problems.push(`${label}: asks for floor ${def.objective.depth}, but "${dungeon.id}" can be as shallow as ${dungeon.depth.min} floors`);
    }
    const stratum = bountySubject(def, 'stratum');
    if (stratum !== undefined && !forks.some((s) => s.stratum === stratum || s.alternate === stratum)) {
      problems.push(`${label}: "${stratum}" is not a side of a fork in "${dungeon.id}"`);
    }
    if (bountyType(def) === 'route' && forks.length === 0) problems.push(`${label}: "${dungeon.id}" has no fork`);
    for (const id of def.found?.strata ?? []) {
      if (!(dungeon.strata ?? []).some((s) => s.stratum === id || s.alternate === id)) problems.push(`${label}: "${id}" is not a stratum of "${dungeon.id}"`);
    }
  }
  return problems;
}

export const BOUNTIES = new Registry<BountyDef>('bounty');

export const BOUNTY_KIND: ContentKind<BountyDef> = {
  registry: BOUNTIES,
  schema: z.strictObject({
    ...defShape('bounty'),
    dungeon: idSchema('dungeon'),
    objective: objectiveSchema.refine((o) => o.kind === 'count' || o.kind === 'reach', 'must be a count or reach objective') as z.ZodType<
      CountObjective | ReachObjective
    >,
    reward: z
      .record(z.string().regex(CURRENCY_KEY, 'must be renown, trophies, fragments or favor:deity.<id>'), positiveInt)
      .refine((reward) => Object.keys(reward).length > 0, 'must pay something'),
    ruledOutBy: z.strictObject({ omen: idSchema('omen'), rank: positiveInt }).optional(),
    found: z.strictObject({ encounters: z.array(idSchema('encounter')).min(1), strata: z.array(idSchema('stratum')).min(1).optional() }).optional(),
  }),
  check: checkBounties,
  refs: (def) => {
    // A route type's registry kind is "route type", not the "route" its ids start with.
    const { routeType, ...match } = def.objective.kind === 'count' ? (def.objective.match ?? {}) : {};
    const refs: ContentRef[] = [
      { path: 'dungeon', kind: 'dungeon', id: def.dungeon },
      ...objectiveRefs('objective', def.objective.kind === 'count' ? { ...def.objective, match } : def.objective),
    ];
    if (typeof routeType === 'string') refs.push({ path: 'objective.match.routeType', kind: ROUTE_TYPES.kind, id: routeType });
    if (def.ruledOutBy !== undefined) refs.push({ path: 'ruledOutBy.omen', kind: 'omen', id: def.ruledOutBy.omen });
    for (const [i, id] of (def.found?.encounters ?? []).entries()) refs.push({ path: `found.encounters[${i}]`, kind: 'encounter', id });
    for (const [i, id] of (def.found?.strata ?? []).entries()) refs.push({ path: `found.strata[${i}]`, kind: 'stratum', id });
    for (const key of Object.keys(def.reward)) {
      if (key.startsWith('favor:')) refs.push({ path: `reward.${key}`, kind: 'deity', id: key.slice('favor:'.length) });
    }
    return refs;
  },
};

/** Registers a def of this kind and returns it. Its shape is checked by `validateContent`. */
export function defineBounty(def: BountyDef): BountyDef {
  return BOUNTIES.register(def);
}
