/**
 * Town pacing (ETH-161, `npm run sim -- --pacing`): turns a report's mean banked Renown,
 * Trophies and Chart Fragments per run into how many runs of that income each town node takes. A rough model: income
 * is held flat at the measured rate (sweep a fresh and a progressed profile to bracket it), every
 * rank of every node is bought in the cheapest-first order, a pick-one group buys only its cheapest
 * member, and tier quests and reveal milestones are assumed met when their band is reached.
 */
import { BUILDINGS, rankPrice, tierBand, UPGRADES } from '../../src/content';
import type { UpgradeNodeDef } from '../../src/content';

export interface PacingIncome {
  renown: number;
  trophies: number;
  /** Left out, it counts as none: a Fragments price is then never reached. */
  fragments?: number;
}

type PacedCurrency = 'renown' | 'trophies' | 'fragments';

interface Step {
  node: UpgradeNodeDef;
  rank: number;
  currency: PacedCurrency;
  price: number;
  band: number;
}

/** The currency a price is paced in, and how much of it. */
export function pacedPrice(price: Record<string, number>): { currency: PacedCurrency; price: number } {
  const currency = price.fragments !== undefined ? 'fragments' : price.trophies !== undefined ? 'trophies' : 'renown';
  return { currency, price: price[currency] ?? 0 };
}

function stepsOf(buildingId: string): Step[] {
  const building = BUILDINGS.get(buildingId);
  const nodes = UPGRADES.all().filter((n) => n.building === buildingId);
  const cheapestInGroup = new Map<string, UpgradeNodeDef>();
  for (const n of nodes) {
    if (n.exclusiveGroup === undefined) continue;
    const held = cheapestInGroup.get(n.exclusiveGroup);
    if (held === undefined || total(n, 1) < total(held, 1)) cheapestInGroup.set(n.exclusiveGroup, n);
  }
  const steps: Step[] = [];
  for (const node of nodes) {
    if (node.exclusiveGroup !== undefined && cheapestInGroup.get(node.exclusiveGroup) !== node) continue;
    for (let rank = 1; rank <= (node.ranks?.max ?? 1); rank++) {
      steps.push({ node, rank, ...pacedPrice(rankPrice(node, rank)), band: tierBand(building, node.tier) });
    }
  }
  return steps.sort((a, b) => a.band - b.band || a.price - b.price);
}

function total(node: UpgradeNodeDef, rank: number): number {
  return Object.values(rankPrice(node, rank)).reduce((a, b) => a + b, 0);
}

/** Runs (at `income` per run) to afford each node rank of every building, bought cheapest-first per band. */
export function formatPacing(income: PacingIncome): string {
  const lines = [
    `Town pacing at ${income.renown.toFixed(0)} Renown, ${income.trophies.toFixed(0)} Trophies and ` +
      `${(income.fragments ?? 0).toFixed(0)} Chart Fragments a run ` +
      '(cumulative, cheapest first within each tier band; a pick-one group counts its cheapest node):',
  ];
  for (const building of BUILDINGS.all()) {
    const steps = stepsOf(building.id);
    if (steps.length === 0) continue;
    lines.push('', `${building.name}:`);
    const spent = { renown: 0, trophies: 0, fragments: 0 };
    let band = 0;
    for (const s of steps) {
      if (s.band !== band) {
        if (band !== 0) lines.push(`  -- band ${band} done after ${runsToEarn(spent, income)} runs`);
        band = s.band;
      }
      spent[s.currency] += s.price;
      const rate = income[s.currency] ?? 0;
      const own = rate > 0 ? s.price / rate : Infinity;
      const name = `${s.node.name}${(s.node.ranks?.max ?? 1) > 1 ? ` ${s.rank}` : ''}`;
      lines.push(
        `  ${name.padEnd(28)} ${String(s.price).padStart(5)} ${s.currency.padEnd(8)} ` +
          `alone ${own.toFixed(1).padStart(5)} runs, cumulative ${runsToEarn(spent, income).padStart(5)} runs` +
          (s.node.reveal === undefined ? '' : ' (revealed by a milestone)') +
          (s.node.lostChart === undefined ? '' : ' (also needs a Lost Chart)'),
      );
    }
    lines.push(`  -- band ${band} done after ${runsToEarn(spent, income)} runs`);
  }
  return lines.join('\n');
}

/** Runs to earn `spent` of every currency at once (they accrue together, so the slowest one sets the pace). */
export function runsToEarn(spent: PacingIncome, income: PacingIncome): string {
  const need = Math.max(
    ...(['renown', 'trophies', 'fragments'] as const).map((c) => {
      const owed = spent[c] ?? 0;
      const rate = income[c] ?? 0;
      return rate > 0 ? owed / rate : owed > 0 ? Infinity : 0;
    }),
  );
  return need.toFixed(1);
}
