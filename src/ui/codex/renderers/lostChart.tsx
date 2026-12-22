/** Codex view of the Lost Charts (ETH-300): only the ones found are listed, so no name or carrier leaks. */
import { LOST_CHARTS } from '../../../content';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: LOST_CHARTS,
  label: 'Lost Charts',
  order: 70,
  discoveredOnly: true,
  fields: (def, profile) => [
    {
      label: 'Guild holds it',
      value: profile?.lostCharts.owned.includes(def.id) === true ? 'Yes' : 'No',
      hint: 'A chart found is banked on a victory or a retreat and lost on a wipe. A banked chart is kept for good.',
      key: true,
    },
  ],
});
