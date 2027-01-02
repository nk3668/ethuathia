/**
 * Who carries a Lost Chart, in words (ETH-301, ETH-292's settled rule): a stratum is named only once the
 * party has entered it (the Codex has seen it). The Cartographer's locked reason, its tooltip and the
 * Codex all say it through here, so no other wording can name a stratum early.
 */
import { STRATA } from '../content';
import type { StratumDef } from '../content';
import type { Profile } from './profile';

/** "the Salt Catacombs". */
const placeName = (stratum: StratumDef) => stratum.name.replace(/^The /, 'the ');

/** "the Ash Kilns or the Rime Larders" (a chart is carried in whichever branch is entered). */
function joinPlaces(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} or ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, or ${names[names.length - 1]}`;
}

/**
 * "carried by a warden of the Salt Catacombs" (or "the Ash Kilns or the Rime Larders" when both branches of a
 * fork have been entered), or "carried by something deeper in the Underfold" before any carrier stratum is entered.
 */
export function lostChartCarrier(profile: { readonly codex: Pick<Profile['codex'], 'entries'> }, chartId: string): string {
  const entered = (s: StratumDef) => (profile.codex.entries[s.id]?.length ?? 0) > 0;
  const known = STRATA.all().filter((s) => s.lostChart === chartId && entered(s)).map(placeName);
  const carrier = known.length > 0 ? `a warden of ${joinPlaces(known)}` : 'something deeper in the Underfold';
  return `carried by ${carrier}`;
}
