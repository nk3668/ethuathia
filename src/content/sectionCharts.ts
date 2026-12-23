/**
 * The chart that opens a bonus section (ETH-303): the upgrade node granting `unlock` of the
 * section's id (ETH-301). Only `RunConfig.openSections` decides whether a gate opens; this is for
 * naming the chart to the player.
 */
import { BUILDINGS, UPGRADES } from './upgrades';
import type { UpgradeNodeDef } from './upgrades';

/** The node that sells the chart to `sectionId`, or `undefined` while there is none. */
export function sectionChart(sectionId: string): UpgradeNodeDef | undefined {
  return UPGRADES.all().find((node) => node.grants.some((g) => g.kind === 'unlock' && g.id === sectionId));
}

/** "It needs Vault Plans, sold by the Cartographer. A chart bought during a run works from the next descent." */
export function chartNeeded(sectionId: string): string {
  const node = sectionChart(sectionId);
  if (node === undefined) return 'It needs a chart the guild doesn’t have.';
  const seller = BUILDINGS.has(node.building) ? `, sold by the ${BUILDINGS.get(node.building).name}` : '';
  return `It needs ${node.name}${seller}. A chart bought during a run works from the next descent.`;
}

/** "The guild has its chart, the Vault Plans, so it can be opened." */
export function chartHeld(sectionId: string): string {
  const node = sectionChart(sectionId);
  return `The guild has its chart${node === undefined ? '' : `, the ${node.name}`}, so it can be opened.`;
}
