/** Codex view of the currencies that have an entry (ETH-300): Chart Fragments, met when first earned. */
import { CURRENCY_ENTRIES } from '../../../content';
import { formatNumber } from '../../../core';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: CURRENCY_ENTRIES,
  label: 'Currencies',
  order: 69,
  discoveredOnly: true,
  fields: (_def, profile) => [
    { label: 'Banked', value: formatNumber(profile?.currencies.fragments ?? 0), hint: 'Kept safe in town, never at risk.', key: true },
    { label: 'At risk', value: 'Until the run ends', hint: 'A victory or a retreat banks what a run found; a wipe loses a quarter of it, rounded in your disfavor.' },
    { label: 'Spent', value: 'At the Cartographer', hint: 'The Cartographer is not in town yet. What you bank is kept for it.' },
  ],
});
