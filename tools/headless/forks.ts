/**
 * The route fork flags (`--forks`, ETH-297; `--route-preference`, ETH-298; `--route-types`, ETH-413).
 */
import { isRoutePreference, ROUTE_TYPES, STRATA } from '../../src/content';
import type { RoutePreference } from '../../src/content';

/** `--forks stratum.a:stratum.b,...`: each stratum and the alternate that runs beside it. `none` turns a dungeon's own off. */
export function parseForks(raw: string | undefined): Record<string, string> | null {
  if (raw === undefined) return null;
  if (raw === 'none') return {};
  const forks: Record<string, string> = {};
  for (const entry of raw.split(',')) {
    const [stratum = '', alternate = '', ...extra] = entry.trim().split(':');
    if (extra.length > 0 || !STRATA.has(stratum) || !STRATA.has(alternate)) {
      throw new Error(`--forks takes STRATUM:ALTERNATE pairs of stratum ids, not "${entry}". Strata: ${STRATA.all().map((s) => s.id).join(', ')}`);
    }
    forks[stratum] = alternate;
  }
  return forks;
}

export function parseRoutePreference(raw: string | undefined): RoutePreference | null {
  if (raw === undefined) return null;
  if (!isRoutePreference(raw)) {
    throw new Error(`--route-preference is stance, usual, alternate or a route type id (${ROUTE_TYPES.all().map((t) => t.id).join(', ')}), not "${raw}"`);
  }
  return raw;
}

/** `--route-types route.a,route.b`: the types of the usual and the alternate branch at every fork. */
export function parseRouteTypes(raw: string | undefined): [string, string] | null {
  if (raw === undefined) return null;
  const [usual = '', alternate = '', ...extra] = raw.split(',').map((t) => t.trim());
  if (extra.length > 0 || usual === alternate || !ROUTE_TYPES.has(usual) || !ROUTE_TYPES.has(alternate)) {
    throw new Error(`--route-types takes two different route type ids, not "${raw}". Types: ${ROUTE_TYPES.all().map((t) => t.id).join(', ')}`);
  }
  return [usual, alternate];
}

export const forksText = (forks: Record<string, string>): string =>
  Object.entries(forks)
    .map(([stratum, alternate]) => `${stratum}:${alternate}`)
    .join(',') || 'none';
