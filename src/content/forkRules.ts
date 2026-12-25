/**
 * Route forks (ETH-297): a dungeon stratum may name an `alternate`, and a run then has both as
 * branches that leave the floor above and rejoin on the floor below. These are the rules for where
 * one may go, for the content (`DungeonDef.strata`) and for the test override (`RunConfig.forks`).
 */
import { DUNGEON_KIND } from './dungeons';
import type { DungeonDef, DungeonStratumRef } from './dungeons';
import type { ContentKind } from './kind';
import { isRoutePreference } from './routeRules';
import { ROUTE_TYPES } from './routeTypes';
import { STRATA } from './strata';

/** Where a fork may go: not at either end, never two in a row, and a fresh stratum with a mini-boss. */
export function forkPlacementProblems(refs: readonly DungeonStratumRef[]): string[] {
  const problems: string[] = [];
  const used = new Set(refs.map((r) => r.stratum));
  refs.forEach((ref, i) => {
    const { alternate } = ref;
    if (alternate === undefined) return;
    const at = `strata[${i}].alternate`;
    if (i === 0) problems.push(`${at}: the first stratum can't fork, the entrance is there`);
    if (i === refs.length - 1) problems.push(`${at}: the last stratum can't fork, both routes must reach the relic`);
    if (refs[i - 1]?.alternate !== undefined) problems.push(`${at}: two strata in a row can't both fork, the routes need a floor to rejoin on`);
    if (used.has(alternate)) problems.push(`${at}: "${alternate}" is already in the dungeon`);
    used.add(alternate);
    if (STRATA.has(alternate) && STRATA.get(alternate).miniBoss === undefined) problems.push(`${at}: "${alternate}" has no mini-boss`);
  });
  return problems;
}

/** An alternate pays what the stratum it replaces pays, so no route locks a player out of a chart. */
function forkPayProblems(refs: readonly DungeonStratumRef[]): string[] {
  return refs.flatMap((ref, i) => {
    if (ref.alternate === undefined || !STRATA.has(ref.stratum) || !STRATA.has(ref.alternate)) return [];
    const usual = STRATA.get(ref.stratum);
    const other = STRATA.get(ref.alternate);
    const at = `strata[${i}].alternate`;
    return [
      ...(usual.arrivalFragments === other.arrivalFragments ? [] : [`${at}: "${other.id}" must pay the same arrival Fragments as "${usual.id}"`]),
      ...(usual.lostChart === other.lostChart ? [] : [`${at}: "${other.id}" must carry the same Lost Chart as "${usual.id}"`]),
    ];
  });
}

/** Every problem with the alternates a dungeon names. */
export function dungeonForkProblems(dungeon: DungeonDef): string[] {
  const refs = dungeon.strata ?? [];
  return [...forkPlacementProblems(refs), ...forkPayProblems(refs)].map((p) => `dungeon "${dungeon.id}": ${p}`);
}

/** `dungeon` with the alternates of `forks` (stratum id to alternate id) in place of its own. */
export function withForks(dungeon: DungeonDef, forks: Readonly<Record<string, string>>): DungeonDef {
  return {
    ...dungeon,
    strata: (dungeon.strata ?? []).map(({ stratum, length }) => {
      const alternate = forks[stratum];
      return alternate === undefined ? { stratum, length } : { stratum, length, alternate };
    }),
  };
}

/** `forkRouteTypes` is two different route type ids: the usual branch's and the alternate's. */
function routeTypesProblems(types: unknown): string[] {
  if (types === undefined) return [];
  const two = Array.isArray(types) && types.length === 2 && types[0] !== types[1] && types.every((t) => typeof t === 'string' && ROUTE_TYPES.has(t));
  return two ? [] : [`forkRouteTypes must be two different route type ids (${ROUTE_TYPES.all().map((t) => t.id).join(', ')}), got ${JSON.stringify(types)}`];
}

/**
 * Every problem with a run config's `forks`, `routePreference`, `forkRouteTypes` and `forkScouting` for `dungeon`. The
 * override is held to the placement rules only, so existing strata can stand in as alternates.
 */
export function forkConfigProblems(dungeon: DungeonDef, forks: unknown, routePreference: unknown, forkRouteTypes?: unknown, forkScouting?: unknown): string[] {
  const problems: string[] = routeTypesProblems(forkRouteTypes);
  if (forkScouting !== undefined && forkScouting !== 1 && forkScouting !== 2) problems.push(`forkScouting must be 1 or 2, got ${JSON.stringify(forkScouting)}`);
  if (routePreference !== undefined && !isRoutePreference(routePreference)) {
    problems.push(`routePreference must be "stance", "usual", "alternate" or a route type id, got ${JSON.stringify(routePreference)}`);
  }
  if (forks === undefined) return problems;
  if (typeof forks !== 'object' || forks === null || Array.isArray(forks)) return [...problems, 'forks must map a stratum id to its alternate’s id'];
  const map = forks as Record<string, unknown>;
  const own = new Set((dungeon.strata ?? []).map((r) => r.stratum));
  for (const [stratum, alternate] of Object.entries(map)) {
    if (!own.has(stratum)) problems.push(`forks: "${stratum}" is not a stratum of ${dungeon.id}`);
    if (typeof alternate !== 'string' || !STRATA.has(alternate)) problems.push(`forks: unknown stratum "${String(alternate)}"`);
  }
  if (problems.length > 0) return problems;
  return forkPlacementProblems(withForks(dungeon, map as Record<string, string>).strata ?? []).map((p) => `forks: ${p}`);
}

/** The dungeon content kind with the fork rules as its check: they read strata, which `dungeons.ts` can't import. */
export const FORKED_DUNGEON_KIND: ContentKind<DungeonDef> = { ...DUNGEON_KIND, check: (defs) => defs.flatMap(dungeonForkProblems) };

/** Every fork `dungeons` name: the usual stratum's id and the alternate's, each pair once. */
export function forkPairs(dungeons: readonly DungeonDef[]): [string, string][] {
  const pairs = new Map<string, [string, string]>();
  for (const { stratum, alternate } of dungeons.flatMap((d) => d.strata ?? [])) {
    if (alternate !== undefined) pairs.set(`${stratum}/${alternate}`, [stratum, alternate]);
  }
  return [...pairs.values()];
}

/** True once any of `dungeons` names an alternate stratum, so a live run can meet a fork. */
export function anyForks(dungeons: readonly DungeonDef[]): boolean {
  return dungeons.some((d) => (d.strata ?? []).some((r) => r.alternate !== undefined));
}
