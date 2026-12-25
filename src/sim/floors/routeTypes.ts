/**
 * Which route type a fork's branch has (ETH-413), and what it changes about the floors built there.
 * Two different types are rolled for each fork from the run seed and the fork floor's id, on a stream
 * of their own, and worked out when needed: nothing is stored.
 */
import { Rng, seedState } from '../../core';
import { lootMagicBonus, ROUTE_TYPES } from '../../content';
import type { DungeonEcology, RouteEffect, RouteTypeDef } from '../../content';
import type { FloorRisk } from '../gen/types';
import type { FloorId, RunState } from '../state';
import { floorIdAt } from './floorIds';
import { stratumAt } from './stratum';

/** The type ids of the usual and the alternate branch below the fork on `forkFloor`. */
export function forkRouteTypes(state: RunState, forkFloor: FloorId): readonly [string, string] {
  if (state.config.forkRouteTypes !== undefined) return state.config.forkRouteTypes;
  const rng = new Rng(seedState(state.seed, `fork/types/${forkFloor}`));
  const [usual, alternate] = rng.shuffle(ROUTE_TYPES.all().map((t) => t.id)) as [string, string];
  return [usual, alternate];
}

/** The route type of the branch floor `floorId`, or `undefined` for a floor on no branch. */
export function routeTypeOn(state: RunState, floorId: FloorId): RouteTypeDef | undefined {
  const node = state.dungeon.nodes[floorId];
  const span = node === undefined ? undefined : stratumAt(state, node.depth);
  if (node === undefined || span?.alternate === undefined) return undefined;
  const types = forkRouteTypes(state, floorIdAt(span.from - 1));
  return ROUTE_TYPES.get(types[node.alternate === true ? 1 : 0]);
}

/** The floor both branches rejoin on below the branch floor `floorId`. */
export function floorBelowFork(state: RunState, floorId: FloorId): FloorId {
  const span = stratumAt(state, state.dungeon.nodes[floorId]?.depth ?? 0);
  if (span === undefined) throw new Error(`Floor "${floorId}" is on no branch`);
  return floorIdAt(span.to + 1);
}

function applyEffect(risk: FloorRisk, effect: RouteEffect, below: DungeonEcology | undefined): FloorRisk {
  switch (effect.kind) {
    case 'monsters':
      return { ...risk, budgetMul: (risk.budgetMul ?? 1) * effect.mul };
    case 'items':
      return { ...risk, lootMul: effect.mul };
    case 'elites':
      return { ...risk, eliteBonus: (risk.eliteBonus ?? 0) + effect.bonus };
    case 'eliteLoot':
      return risk;
    case 'noSleep':
      return { ...risk, noSleep: true };
    case 'patrols':
      return { ...risk, patrolMul: effect.mul };
    case 'magic': {
      const magic = lootMagicBonus(effect.ranks);
      return {
        ...risk,
        enchantBonus: (risk.enchantBonus ?? 0) + magic.enchant,
        affixBonus: (risk.affixBonus ?? 0) + magic.affix,
        specialBonus: (risk.specialBonus ?? 0) + magic.special,
      };
    }
    case 'deeper':
      return { ...risk, oodMul: effect.mul, ...(below === undefined ? {} : { deeperEcology: below }) };
    case 'potions':
      return { ...risk, extraPotions: effect.count };
  }
}

/**
 * The Omens' and town's `risk` with `type` on top: multipliers multiply and added chances add. `below`
 * is the ecology of the stratum under the rejoin, for a monster deeper than the floor's own has.
 */
export function withRouteType(risk: FloorRisk | undefined, type: RouteTypeDef, below?: DungeonEcology): FloorRisk {
  return [...type.risk, ...type.reward].reduce((out, effect) => applyEffect(out, effect, below), risk ?? {});
}
