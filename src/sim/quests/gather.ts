/**
 * Gather contracts (ETH-027): their goods on the floors (`quests.gather`), what the party holds,
 * whether the goal can still be met, and the floors the party doesn't skip. One item per floor of
 * the range is public knowledge, so the AI may read whether this floor's item still lies here; it
 * never reads where an unseen one is. Whether a `recover` contract's item can still be had is asked
 * here too (ETH-431), of items the party has seen, or whose floor the contract names.
 */
import { CONTRACTS, ITEMS } from '../../content';
import type { GatherObjective, RecoverObjective } from '../../content';
import { Rng } from '../../core';
import type { AiCtx } from '../ai/types';
import type { FloorPlanHook } from '../domain';
import { floorNode } from '../floors/dungeon';
import { floorOverstay } from '../floors/rules';
import { inventoryOf, knownItems } from '../items/inventory';
import type { ActorEntity, FloorId, RunState } from '../state';
import { configContracts, contractDef, relicTile } from './contracts';

/** How far from the stairs up goods lie: in the far half of the floor. */
const GOODS_DISTANCE_SHARE = 1 / 2;

/** The RNG a floor's goods are placed with: its own stream, from the run seed and the floor id alone. */
export function gatherRng(seed: number, floorId: FloorId): Rng {
  return Rng.seeded(seed, `gather/${floorId}`);
}

/** `quests.gather`: one of each selected `gather` contract's goods on every floor in its range. */
export const GATHER_PLAN_HOOK: FloorPlanHook = {
  id: 'quests.gather',
  apply(state, floorId, plan) {
    const rng = gatherRng(state.seed, floorId);
    // By depth, not by floor: both branches of a route fork plan one, and only one is ever built.
    const { depth } = floorNode(state, floorId);
    for (const id of configContracts(state.config)) {
      const { objective } = contractDef(id);
      if (objective.kind !== 'gather' || !ITEMS.has(objective.item) || depth < objective.from || depth > objective.to) continue;
      const pos = relicTile(plan, rng, GOODS_DISTANCE_SHARE);
      if (pos === null) throw new Error(`Floor "${floorId}" has no free tile for the ${ITEMS.get(objective.item).name}`);
      plan.items = [...(plan.items ?? []), { pos, item: { def: objective.item, qty: 1 } }];
    }
  },
};

/** The living party members, in party order. */
function living(state: RunState): ActorEntity[] {
  return state.party.map((id) => state.entities[id]).filter((e): e is ActorEntity => e?.actor !== undefined && e.actor.hp > 0);
}

/** How many of `item` the living party carries, and the first member (in party order) who carries any. */
export function goodsCarried(state: RunState, item: string): { count: number; by: ActorEntity | undefined } {
  let count = 0;
  let by: ActorEntity | undefined;
  for (const member of living(state)) {
    const n = inventoryOf(member).reduce((sum, i) => (i.def === item ? sum + i.qty : sum), 0);
    if (n > 0) by ??= member;
    count += n;
  }
  return { count, by };
}

/** How many of `item` lie on the floors `on` accepts. */
function lyingOn(state: RunState, item: string, on: (floor: FloorId) => boolean): number {
  return Object.values(state.entities).reduce((n, e) => (e.item?.def === item && on(e.floor) ? n + e.item.qty : n), 0);
}

/**
 * The floors whose goods the party can still walk to: where a living member stands; while `goingOn`, any deeper; and
 * on the way home with its contracts done (`Leaving.done`), any that everyone still has to climb through (nobody who
 * has gone on ahead comes back, and nobody fetches behind them). `climbing` is what says they are on the way up.
 */
function inReach(state: RunState, goingOn: boolean, climbing = state.domains.run.leaving?.done === true): (floor: FloorId) => boolean {
  const floors = new Set(living(state).map((e) => e.floor));
  const shallowest = Math.min(...[...floors].map((id) => floorNode(state, id).depth));
  return (floor) => {
    if (floors.has(floor)) return true;
    const { depth } = floorNode(state, floor);
    return goingOn ? depth >= shallowest : climbing && depth <= shallowest;
  };
}

/**
 * The most the party can still come to hold: what it carries, what lies on a floor it can still walk to
 * (`inReach`), and one for each floor of the range deeper than it has been until it heads out. Goods left behind don't
 * count, though a player who walks a member back can still fetch them.
 */
export function goodsObtainable(state: RunState, objective: GatherObjective, goingOn = state.domains.run.leaving === null): number {
  const ahead = goingOn ? Math.max(0, objective.to - Math.max(state.domains.floors.deepest, objective.from - 1)) : 0;
  return goodsCarried(state, objective.item).count + lyingOn(state, objective.item, inReach(state, goingOn)) + ahead;
}

/**
 * Whether a `recover` item can still be had (ETH-431): a living member carries it, or it isn't lying, known to the party,
 * on a floor nobody can walk to. It is known where the party has seen it, and on the floor the contract names (`depth`);
 * anywhere else it is never out of reach, so nothing tells where it lies (nor, in a dungeon shallower than `depth`, that
 * its floor is the bottom). On any retreat, a floor everyone has still to climb through is not behind them yet.
 */
function recoverObtainable(state: RunState, { item, depth }: RecoverObjective, goingOn: boolean): boolean {
  if (goodsCarried(state, item).count > 0) return true;
  const reach = inReach(state, goingOn);
  const ahead = inReach(state, false, state.domains.run.leaving !== null);
  const known = (floor: FloorId) =>
    floorNode(state, floor).depth === depth || Object.values(knownItems(state, floor)).some((here) => here.some((k) => k.def === item));
  return !Object.values(state.entities).some((e) => e.item?.def === item && !reach(e.floor) && !ahead(e.floor) && known(e.floor));
}

/** Whether the items a `gather` or `recover` contract asks for can still be had in the numbers it needs. */
export function itemsObtainable(state: RunState, objective: GatherObjective | RecoverObjective, goingOn = state.domains.run.leaving === null): boolean {
  return objective.kind === 'gather' ? goodsObtainable(state, objective, goingOn) >= objective.count : recoverObtainable(state, objective, goingOn);
}

/**
 * The selected `gather` and `recover` contracts that can't be completed as things stand, or, with `goingOn`, had the
 * party not turned back.
 */
export function shortItemContracts(state: RunState, goingOn?: boolean): string[] {
  return state.domains.quests.contracts.flatMap((c) => {
    if (!CONTRACTS.has(c.contract)) return [];
    const { objective } = contractDef(c.contract);
    return (objective.kind === 'gather' || objective.kind === 'recover') && !itemsObtainable(state, objective, goingOn) ? [c.contract] : [];
  });
}

/**
 * True while an unfinished `gather` contract keeps the party from heading down early
 * (`cond.delve_ready`): this floor is in its range, its item still lies here and the goal can still
 * be met, until time on the floor is up.
 */
export function gatherHoldsFloor(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  if (floorOverstay(state, actor) !== null) return false;
  const depth = state.dungeon.nodes[actor.floor]?.depth ?? 0;
  return state.domains.quests.contracts.some((c) => {
    if (c.complete) return false;
    const { objective } = contractDef(c.contract);
    if (objective.kind !== 'gather' || depth < objective.from || depth > objective.to) return false;
    return lyingOn(state, objective.item, (floor) => floor === actor.floor) > 0 && goodsObtainable(state, objective) >= objective.count;
  });
}
