/**
 * The named foes of slay contracts (ETH-026): which are still wanted, where one is, and what a route
 * fork means for a contract. Changes nothing. Where a foe is placed: `foePlan.ts`; how the party
 * goes after it: `foeRules.ts`.
 *
 * "Can't be completed" is derived from the route taken (`state.dungeon.routes`), never stored.
 */
import { MONSTERS } from '../../content';
import { isCompanion } from '../combat/companionParts';
import type { ContractFoe } from '../../content';
import { floorStratumDef } from '../floors/stratum';
import type { Entity, FloorId, RunState } from '../state';
import { contractDef } from './contracts';

/** A selected slay contract whose foe still lives. */
export interface WantedFoe {
  contract: string;
  foe: ContractFoe;
}

/** The run's unfinished slay contracts, in contract order. */
export function wantedFoes(state: RunState): WantedFoe[] {
  return state.domains.quests.contracts.flatMap((c) => {
    if (c.complete) return [];
    const { foe } = contractDef(c.contract);
    return foe === undefined ? [] : [{ contract: c.contract, foe }];
  });
}

/** The living foe, if the floor it stands on has been built. A rule may read more than that it lives only once it is `sighted`. */
export function findFoe(state: RunState, foe: ContractFoe): Entity | undefined {
  if (!MONSTERS.has(foe.monster)) return undefined;
  return Object.values(state.entities).find((e) => e.def === foe.monster && (e.actor?.hp ?? 0) > 0 && !isCompanion(e));
}

/** The stratum down each staircase of the fork on `forkFloor`: the usual one, then the alternate. */
function branchStrata(state: RunState, forkFloor: FloorId): (string | undefined)[] {
  return (state.dungeon.nodes[forkFloor]?.down ?? []).map((to) => floorStratumDef(state, to)?.id);
}

/** The branch of the fork on `forkFloor` that a wanted foe stands down, and which contract wants it. */
export function contractBranch(state: RunState, forkFloor: FloorId): { route: 'usual' | 'alternate'; contract: string } | undefined {
  const branches = branchStrata(state, forkFloor);
  for (const { contract, foe } of wantedFoes(state)) {
    const i = branches.indexOf(foe.stratum);
    if (i >= 0) return { route: i === 1 ? 'alternate' : 'usual', contract };
  }
  return undefined;
}

/** The wanted contracts that taking the `route` staircase at `forkFloor` would leave impossible: their foe is down the other one. */
export function contractsFailedBy(state: RunState, forkFloor: FloorId, route: 'usual' | 'alternate'): string[] {
  const branches = branchStrata(state, forkFloor);
  const other = branches[route === 'alternate' ? 0 : 1];
  return other === undefined ? [] : wantedFoes(state).flatMap(({ contract, foe }) => (foe.stratum === other ? [contract] : []));
}

/** The wanted contracts whose foe is down a staircase that has collapsed: they can't be completed this run. */
export function impossibleContracts(state: RunState): string[] {
  return Object.entries(state.dungeon.routes ?? {}).flatMap(([forkFloor, route]) => contractsFailedBy(state, forkFloor, route));
}
