/**
 * The route fork flags (`--forks`, `--fork-route`, ETH-297). No dungeon has an alternate stratum yet
 * (ETH-298), so these are the only way the harness plays one.
 */
import { STRATA } from '../../src/content';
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

export const forksText = (forks: Record<string, string>): string =>
  Object.entries(forks)
    .map(([stratum, alternate]) => `${stratum}:${alternate}`)
    .join(',');
