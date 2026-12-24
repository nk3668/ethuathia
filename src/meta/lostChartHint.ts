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

/**
 * "carried by a warden of the Salt Catacombs", or "carried by something deeper in the Underfold" before the
 * party has entered it.
 */
export function lostChartCarrier(profile: Pick<Profile, 'codex'>, chartId: string): string {
  const entered = (s: StratumDef) => (profile.codex.entries[s.id]?.length ?? 0) > 0;
  const own = STRATA.all().find((s) => s.lostChart === chartId);
  const carrier = own !== undefined && entered(own) ? `a warden of ${placeName(own)}` : 'something deeper in the Underfold';
  return `carried by ${carrier}`;
}
