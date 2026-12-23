/**
 * Upgrade nodes: the Town tab shows them, so the Codex leaves them out, all but the Cartographer's
 * wares (its access charts, ETH-301, and Prospector's Eye, ETH-190), listed while their building may
 * be shown. `Explain` still names them all.
 */
import { BUILDING_CARTOGRAPHER, LOST_CHARTS, maxRank, UPGRADES } from '../../../content';
import type { UpgradeNodeDef } from '../../../content';
import { describeGrant, formatCurrencies, isBuildingShown, lostChartCarrier, nodeCost, owns, rankCost, rankOf } from '../../../meta';
import type { Profile } from '../../../meta';
import { defineCodexRenderer } from '../types';

/** A node with no Lost Chart: what each rank costs and gives. */
function rankedFields(def: UpgradeNodeDef, profile: Profile | undefined) {
  const ranks = Array.from({ length: maxRank(def) }, (_, i) => i + 1);
  return [
    {
      label: 'Price by rank',
      value: ranks.map((rank) => formatCurrencies(rankCost(def, rank))).join(', then '),
      hint: 'Paid at the Cartographer. A respec between runs refunds every rank.',
      key: true,
    },
    {
      label: 'Each rank',
      value: def.grants.map((g) => describeGrant(g)).join('; '),
      hint: 'A bought rank works from the next descent.',
      key: true,
    },
    {
      label: 'Bought',
      value: `Rank ${profile === undefined ? 0 : rankOf(profile, def.id)} of ${maxRank(def)}`,
      hint: 'Each rank adds its effect once more.',
    },
  ];
}

export default defineCodexRenderer({
  registry: UPGRADES,
  label: 'Cartography',
  order: 211,
  alwaysKnown: true,
  visible: (def, profile) => def.building === BUILDING_CARTOGRAPHER.id && isBuildingShown(profile, def.building),
  fields: (def, profile) => {
    const { lostChart } = def;
    if (lostChart === undefined) return def.building === BUILDING_CARTOGRAPHER.id ? rankedFields(def, profile) : [];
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
