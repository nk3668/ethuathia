/** Codex view of the currencies that have an entry (ETH-300): Chart Fragments, met when first earned. */
import { BUILDING_CARTOGRAPHER, BUILDINGS, CURRENCY_ENTRIES } from '../../../content';
import { formatNumber } from '../../../core';
import { isBuildingShown } from '../../../meta';
import { FRAGMENTS_ICON } from '../../shell/fragments';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: CURRENCY_ENTRIES,
  label: 'Currencies',
  order: 71,
  discoveredOnly: true,
  glyph: () => ({ ch: FRAGMENTS_ICON, color: '#7cc8c0' }),
  fields: (_def, profile) => [
    { label: 'Banked', value: formatNumber(profile?.currencies.fragments ?? 0), hint: 'Kept safe in town, never at risk.', key: true },
    { label: 'At risk', value: 'Until the run ends', hint: 'A victory or a retreat banks what a run found; a wipe loses a quarter of it, and what you keep is rounded down.' },
    {
      label: 'Spent',
      value: 'At the Cartographer',
      hint: profile !== undefined && BUILDINGS.has(BUILDING_CARTOGRAPHER.id) && isBuildingShown(profile, BUILDING_CARTOGRAPHER.id)
        ? 'On access charts, which open sealed Reaches, and on better floor finds.'
        : 'The Cartographer is not in town yet. What you bank is kept for it.',
    },
  ],
});
