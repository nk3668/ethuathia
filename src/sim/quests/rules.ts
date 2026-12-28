/**
 * The quests domain's rule condition and rule action (docs/ARCHITECTURE.md §4, ETH-024): the
 * baseline's simple objective. Go down until the relic is found (the floors rules already
 * descend), fetch it once the party has seen it, at any distance, and head up and out once every
 * contract is complete. Bounties get only short detours (ETH-031, `bountyRules.ts`).
 *
 * The baseline uses them through `QUESTS_BASELINE` (spliced into `BASELINE_RULES` in
 * `ai/engine.ts`), and the Library can hand each one to the player's own rules.
 */
import type { Pos } from '../../core';
import { CONTRACTS, ITEMS } from '../../content';
import { aiPathGrid, followMap } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ConditionDef, Resolved, Rule, RuleActionDef } from '../ai/types';
import { getFloor } from '../entities';
import { floorOverstay } from '../floors/rules';
import { buildGoalMap, pathAlong, UNREACHABLE, turnsTo } from '../goalMap';
import { itemsAt, knownItems } from '../items/inventory';
import { ACT_SEEK_BOUNTY, COND_BOUNTY_TARGET } from './bountyRules';
import { contractDef, contractsComplete } from './contracts';
import { ACT_FETCH_GOODS, ACT_TAKE_CONTRACT_ITEM, COND_CONTRACT_ITEM_UNDERFOOT, COND_FREE_TO_FETCH } from './fetchRules';
import { ACT_HOLD_FOR_FOE, ACT_HUNT_FOE, ACT_WAIT_BEFORE_FOE, COND_FOE_HELD, COND_FOE_SIGHTED, COND_FOE_WAITS } from './foeRules';

const turns = (n: number) => `${n} ${n === 1 ? 'turn' : 'turns'}`;

/** True once the run has contracts and every one of them is complete. */
export const COND_CONTRACTS_COMPLETE = defineCondition({
  id: 'cond.contracts_complete',
  name: 'Contracts complete',
  scope: 'run',
  description:
    'True once every contract the party took on is complete (a recovered relic counts while a living adventurer carries it). ' +
    'Never true on a run without contracts.',
  parse: noParams,
  evaluate({ state }) {
    if (!contractsComplete(state)) return { ok: false, detail: '' };
    const n = state.domains.quests.contracts.length;
    return { ok: true, detail: n === 1 ? 'the contract is complete' : `all ${n} contracts are complete` };
  },
  describe: () => 'every contract complete',
});

/**
 * The item ids the run's unfinished contracts still need picked up, for this actor. Once it has passed its floor's
 * turn limit, Gather goods are not among them: the limit ends the search (ETH-027). A `recover` item is until the
 * party turns for home; from then on only `act.fetch_goods` goes for it, with that rule's care, and
 * `act.take_contract_item` picks it up underfoot (ETH-431).
 */
function wantedItems({ state, actor }: AiCtx): Set<string> {
  const searching = floorOverstay(state, actor) === null;
  const out = new Set<string>();
  for (const c of state.domains.quests.contracts) {
    if (c.complete) continue;
    const { objective } = contractDef(c.contract);
    if ((objective.kind === 'recover' && state.domains.run.leaving === null) || (objective.kind === 'gather' && searching)) out.add(objective.item);
  }
  return out;
}

/** The first unfinished contract that needs this item, for the trace (ETH-031). */
function contractFor({ state }: AiCtx, item: string): string {
  for (const c of state.domains.quests.contracts) {
    if (c.complete || !CONTRACTS.has(c.contract)) continue;
    const def = CONTRACTS.get(c.contract);
    if ((def.objective.kind === 'recover' || def.objective.kind === 'gather') && def.objective.item === item) return ` (contract: ${def.name})`;
  }
  return '';
}

/**
 * Fetch an item an unfinished contract needs (the relic, or Gather goods): pick it up if it lies here,
 * else walk to the nearest place on this floor where the party has seen one, however far. An opened
 * bonus section is no exception (ETH-303), unlike for other errands: no section stores a contract
 * item, so one lies there only if the player had a member drop it, or it fell with its bearer
 * (ETH-027, ETH-431), and skipping it could leave a run the party can't win without the player. Gather goods, even
 * underfoot, are left once time on the floor is up (`floorOverstay`); the contract has spares.
 */
export const ACT_RECOVER_CONTRACT_ITEM = defineRuleAction({
  id: 'act.recover_contract_item',
  name: 'Recover the contract item',
  description:
    'Go and pick up an item a contract asks for, such as the relic or gathered goods, once the party has seen it on this floor, however far away it is. ' +
    'Gathered goods are given up once time on the floor is up. Once the party has turned for home, the relic is left to Fetch goods and to Pick up the contract item.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const wanted = wantedItems(ctx);
    if (wanted.size === 0) return null;
    const here = itemsAt(state, actor.floor, actor.pos).find((e) => wanted.has(e.item.def));
    if (here !== undefined) {
      return { request: { id: 'pickup', item: here.id }, detail: `picking up the ${ITEMS.get(here.item.def).name}${contractFor(ctx, here.item.def)}` };
    }
    const width = getFloor(state, actor.floor).terrain.width;
    const known = knownItems(state, actor.floor);
    const goals: Pos[] = Object.entries(known).flatMap(([key, items]) => {
      const i = Number(key);
      return items.some((k) => wanted.has(k.def)) ? [{ x: i % width, y: Math.floor(i / width) }] : [];
    });
    if (goals.length === 0) return null;
    const paths = aiPathGrid(ctx);
    const map = buildGoalMap(paths, goals);
    const cost = map.get(actor.pos.x, actor.pos.y);
    if (cost === UNREACHABLE) return null;
    // Named from where this path ends, and by the item a pickup there would take.
    const end = pathAlong(paths, map, actor.pos).at(-1);
    const found = end === undefined ? undefined : known[end.y * width + end.x]?.find((k) => wanted.has(k.def));
    if (found === undefined) return null;
    const name = ITEMS.has(found.def) ? ITEMS.get(found.def).name : found.def;
    return followMap(ctx, paths, map, `going for the ${name}, ${turns(turnsTo(paths, map, actor.pos, cost))} away${contractFor(ctx, found.def)}`);
  },
  describe: () => 'recover the contract item',
});

/** The quests domain's conditions, in registration order. */
export const QUESTS_CONDITIONS: readonly ConditionDef[] = [COND_CONTRACTS_COMPLETE, COND_FOE_WAITS, COND_FOE_SIGHTED, COND_FOE_HELD, COND_FREE_TO_FETCH, COND_CONTRACT_ITEM_UNDERFOOT, COND_BOUNTY_TARGET];

/** The quests domain's rule actions, in registration order. */
export const QUESTS_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_RECOVER_CONTRACT_ITEM, ACT_WAIT_BEFORE_FOE, ACT_HUNT_FOE, ACT_HOLD_FOR_FOE, ACT_FETCH_GOODS, ACT_TAKE_CONTRACT_ITEM, ACT_SEEK_BOUNTY];

/**
 * The baseline's objective rules, checked after fighting and before exploring: once every
 * contract is complete, turn the party back and walk out; fetch a contract item the party has seen.
 */
export const QUESTS_BASELINE: readonly Rule[] = [
  { condition: { id: 'cond.contracts_complete' }, action: { id: 'act.retreat_run' }, enabled: true },
  { condition: { id: 'cond.always' }, action: { id: 'act.recover_contract_item' }, enabled: true },
];
