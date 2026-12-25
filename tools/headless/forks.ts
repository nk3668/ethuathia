/**
 * The route fork flags (`--forks`, `--fork-route`, ETH-297; `--route-types`, ETH-413). No dungeon has
 * an alternate stratum yet (ETH-298), so these are the only way the harness plays one.
 */
import { ROUTE_TYPES, STRATA } from '../../src/content';
import type { ForkRoute } from '../../src/sim';

/** `--forks stratum.a:stratum.b,...`: each stratum and the alternate that runs beside it. */
export function parseForks(raw: string | undefined): Record<string, string> | null {
  if (raw === undefined) return null;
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

export function parseForkRoute(raw: string | undefined): ForkRoute | null {
  if (raw === undefined) return null;
  if (raw !== 'usual' && raw !== 'alternate') throw new Error(`--fork-route is usual or alternate, not "${raw}"`);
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
    .join(',');
