/** What every surface that shows Chart Fragments shares (ETH-300). */
import { CURRENCY_FRAGMENTS } from '../../content';
import type { Profile } from '../../meta';

/** The mark beside an amount of Chart Fragments, so it never rests on color alone. */
export const FRAGMENTS_ICON = '◈';

/** Whether the guild has ever earned Chart Fragments: until then, nothing shows them unless a run has some at risk. */
export function hasEarnedFragments(profile: Pick<Profile, 'currencies' | 'codex'>): boolean {
  return profile.currencies.fragments > 0 || profile.codex.entries[CURRENCY_FRAGMENTS.id] !== undefined;
}
