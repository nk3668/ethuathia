/**
 * Upgrade nodes: the Town tab shows them, so the Codex leaves them out, all but the Cartographer's
 * access charts (ETH-301), listed while their building may be shown. `Explain` still names them all.
 */
import { LOST_CHARTS, UPGRADES } from '../../../content';
import { formatCurrencies, isBuildingShown, lostChartCarrier, nodeCost, owns } from '../../../meta';
import { defineCodexRenderer } from '../types';

export default defineCodexRenderer({
  registry: UPGRADES,
  label: 'Access charts',
  order: 211,
  alwaysKnown: true,
  visible: (def, profile) => def.lostChart !== undefined && isBuildingShown(profile, def.building),
  fields: (def, profile) => {
    const { lostChart } = def;
    if (lostChart === undefined) return [];
    const held = profile?.lostCharts.owned.includes(lostChart) === true;
    const carrier = lostChartCarrier(profile ?? { codex: { entries: {}, kills: {} } }, lostChart);
    return [
      {
        label: 'Price',
        value: formatCurrencies(nodeCost(def)),
        hint: 'Paid at the Cartographer. A respec between runs refunds it.',
        key: true,
      },
      {
        label: 'Lost Chart',
        value: `${LOST_CHARTS.get(lostChart).name}, ${held ? 'held' : carrier}`,
        hint: 'The chart can’t be bought without it. A Lost Chart the guild has banked is kept for good.',
        key: true,
      },
      {
        label: 'Bought',
        value: profile !== undefined && owns(profile, def.id) ? 'Yes' : 'No',
        hint: 'A bought chart works from the next descent.',
      },
    ];
  },
});
