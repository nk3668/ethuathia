/** How Gather goods and their contracts read (ETH-027): the status pill, party cards, the map tooltip, Prepare and the log. */
import { CONTRACTS, ITEMS } from '../../content';
import type { ContractDef } from '../../content';
import type { ContractView } from '../../sim';

/** "wardlamps": a goods item's name as a common noun, more than one. */
export function goodsNoun(item: string, qty = 2): string {
  const name = (ITEMS.has(item) ? ITEMS.get(item).name : item).toLowerCase();
  return qty === 1 ? name : `${name}s`;
}

/** The run's `gather` contract that asks for `item`, with its progress, or `undefined`. */
export function gatherFor(contracts: readonly ContractView[], item: string): { def: ContractDef; view: ContractView } | undefined {
  for (const view of contracts) {
    if (!CONTRACTS.has(view.contract)) continue;
    const def = CONTRACTS.get(view.contract);
    if (def.objective.kind === 'gather' && def.objective.item === item) return { def, view };
  }
  return undefined;
}

/** The goal of a Gather or Delve contract for Prepare: "Bring out 4 of 6 wardlamps, floors 2 to 7". Building quests keep their own badge. */
export function contractGoalText(def: ContractDef): string | null {
  const { objective } = def;
  if (objective.kind === 'gather') {
    return `Bring out ${objective.count} of ${objective.to - objective.from + 1} ${goodsNoun(objective.item)}, floors ${objective.from} to ${objective.to}`;
  }
  return objective.kind === 'reach' && def.opens === undefined ? `Reach floor ${objective.depth} and walk out` : null;
}
