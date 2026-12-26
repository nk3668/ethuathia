/**
 * Fetching contract items on the way home (ETH-027, ETH-431). A party that turned back with its contracts done
 * (`Leaving.done`) and then loses goods, the relic or a building-quest item with a fallen bearer picks up any it has
 * seen on the floor it is crossing, the ones that fell or goods never picked up. It never does so on a retreat for any other
 * reason, and only while nobody has gone on up ahead. The floor's time, remembered threats and a cap on
 * broken-off tries keep the errand short. The baseline row sits just above the walk home.
 *
 * A second row (`UNDERFOOT_BASELINE`) takes a `recover` item the adventurer is standing on, on any retreat and past
 * those limits. It never walks anywhere.
 */
import { ITEMS } from '../../content';
import type { GatherObjective, RecoverObjective } from '../../content';
import type { Pos } from '../../core';
import { aiPathGrid, followMap } from '../ai/navigate';
import { stanceBlock } from '../ai/stanceRules';
import { stanceOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, Resolved, Rule, ThreatMark } from '../ai/types';
import { AVOID_RADIUS } from '../combat/fleeConfig';
import { adjacentEnemies } from '../combat/rules';
import { freshThreats, visibleThreats } from '../combat/threat';
import { floorNode } from '../floors/dungeon';
import { leashClock } from '../floors/floorClock';
import { floorNetBudget } from '../floors/rules';
import { actorsAt, getFloor } from '../entities';
import { buildGoalMap, pathAlong, turnsTo, UNREACHABLE } from '../goalMap';
import { itemsAt, knownItems } from '../items/inventory';
import { cachedPartyVisible } from '../perception';
import { CONDITIONS } from '../registries';
import type { RunState } from '../state';
import { contractDef, contractProgress } from './contracts';
import { itemsObtainable } from './gather';

/** How many times a threat may break an adventurer's fetching off on one visit to a floor before it leaves the goods. */
export const FETCH_BREAK_LIMIT = 2;

const gap = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const turns = (n: number) => `${n} ${n === 1 ? 'turn' : 'turns'}`;

/** The run's contracts whose items the rule can fetch, with their objectives: the `gather` and `recover` ones. */
function fetchContracts(state: RunState): { complete: boolean; objective: GatherObjective | RecoverObjective }[] {
  return state.domains.quests.contracts.flatMap((c) => {
    const { objective } = contractDef(c.contract);
    return objective.kind === 'gather' || objective.kind === 'recover' ? [{ complete: c.complete, objective }] : [];
  });
}

/** Whether the run has anything the rule could ever fetch: without it, `Leaving.done` is not set. */
export function hasFetchContract(state: RunState): boolean {
  return fetchContracts(state).length > 0;
}

/** The items worth going back for: those of unfinished contracts whose goal can still be met. */
function fetchable(state: RunState): Set<string> {
  const wanted = fetchContracts(state).filter((c) => !c.complete && itemsObtainable(state, c.objective));
  return new Set(wanted.map((c) => c.objective.item));
}

/**
 * Whether the actor's own stance would send it home right now: one of its `act.retreat_run` rows holds, asked as
 * if the party had not turned back yet (those rows stand down once it has).
 */
function stanceSendsHome(ctx: AiCtx): boolean {
  const asked: AiCtx = { ...ctx, cache: { ...ctx.cache, asIfStaying: true } };
  const stance = stanceOf(ctx.actor);
  return ctx.actor.ai.rules.some(
    (r) => r.enabled && r.option === stance && r.action.id === 'act.retreat_run' && CONDITIONS.get(r.condition.id).evaluate(asked, r.condition.params).ok,
  );
}

/**
 * Whether a living party member has already left the floor toward home (the party fetches only while nobody has
 * gone on ahead).
 */
function someoneWentAhead({ state, actor }: AiCtx): boolean {
  const depth = floorNode(state, actor.floor).depth;
  return state.party.some((id) => {
    const member = state.entities[id];
    return member?.actor !== undefined && member.actor.hp > 0 && floorNode(state, member.floor).depth < depth;
  });
}

/**
 * The threats the actor still has reason to keep clear of: its fresh sightings, without those on a tile the party
 * can see is empty now.
 */
function threatsAbout(ctx: AiCtx): ThreatMark[] {
  const { state, actor } = ctx;
  const marks = freshThreats(state, actor);
  if (marks.length === 0) return marks;
  const visible = cachedPartyVisible(state, actor.floor, ctx.cache);
  return marks.filter((m) => !visible.get(m.pos.x, m.pos.y) || actorsAt(state, actor.floor, m.pos).some((e) => e.actor?.faction !== 'party'));
}

/** Whether a fight, a flight or a sighting is what stands between the actor and its fetching. */
function threatened(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  if (actor.ai.memory.fleeing !== null || adjacentEnemies(state, actor).length > 0) return true;
  return visibleThreats(state, actor).length > 0 || threatsAbout(ctx).length > 0;
}

/**
 * Keeps `AiMemory.fetch` up to date with the decision taken: a try is under way once the actor fetches, and is
 * counted as broken off when a threat takes it elsewhere.
 */
export function noteFetchChoice(ctx: AiCtx, action: string, request: string): void {
  const { actor } = ctx;
  const memory = actor.ai.memory;
  const same = memory.fetch?.floor === actor.floor ? memory.fetch : undefined;
  if (action === 'act.fetch_goods') {
    memory.fetch = { floor: actor.floor, broken: same?.broken ?? 0, ...(request === 'pickup' ? {} : { on: true as const }) };
  } else if (same?.on === true && threatened(ctx)) {
    same.broken++;
    delete same.on;
  }
}

/** Whether threats have broken the fetching off too often on this visit to try again. */
function givenUp({ actor }: AiCtx): boolean {
  const fetch = actor.ai.memory.fetch;
  return fetch?.floor === actor.floor && fetch.broken >= FETCH_BREAK_LIMIT;
}

/** Whether this visit to the floor has used up its time (the turn budget, or the Short Leash clock). */
function visitSpent({ state, actor }: AiCtx): boolean {
  const net = actor.ai.memory.floorNet;
  if (net !== undefined && net.floor === actor.floor && state.turn - net.arrived >= floorNetBudget(state, actor)) return true;
  const clock = leashClock(state, actor.floor);
  return clock !== undefined && clock.elapsed >= clock.limit;
}

export const COND_FREE_TO_FETCH = defineCondition({
  id: 'cond.free_to_fetch',
  name: 'Free to fetch goods',
  description:
    'True on the way home after the party turned back with its contracts done, while nobody has gone on up ahead, this ' +
    'adventurer is not fleeing, nothing threatening is in sight or next to it, its stance is not sending it home, the floor’s time is ' +
    `not up and threats have not broken its fetching off ${FETCH_BREAK_LIMIT} times on this floor.`,
  parse: noParams,
  evaluate(ctx) {
    const no = { ok: false, detail: '' } as const;
    if (ctx.state.domains.run.leaving?.done !== true || ctx.actor.actor.faction !== 'party') return no;
    if (someoneWentAhead(ctx) || givenUp(ctx) || stanceSendsHome(ctx) || visitSpent(ctx)) return no;
    if (stanceBlock({ ...ctx, cache: { ...ctx.cache, asIfStaying: true } }, { hurt: true }) !== null) return no;
    return { ok: true, detail: 'the contracts were done when the party turned for home' };
  },
  describe: () => 'free to fetch goods',
});

export const ACT_FETCH_GOODS = defineRuleAction({
  id: 'act.fetch_goods',
  name: 'Fetch goods',
  description:
    'Pick up Gather goods, the relic or a building-quest item that the party has seen on this floor while a contract still needs ' +
    'it, then carry on home. It is left where it lies if the way to it passes near a threat seen lately, and anything on a floor ' +
    'already left stays there.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const wanted = fetchable(state);
    if (wanted.size === 0) return null;
    const here = itemsAt(state, actor.floor, actor.pos).find((e) => wanted.has(e.item.def));
    if (here !== undefined) return { request: { id: 'pickup', item: here.id }, detail: `picking up the ${ITEMS.get(here.item.def).name}` };
    const width = getFloor(state, actor.floor).terrain.width;
    let goals: { pos: Pos; name: string }[] = Object.entries(knownItems(state, actor.floor)).flatMap(([key, items]) => {
      const found = items.find((k) => wanted.has(k.def));
      const i = Number(key);
      return found === undefined ? [] : [{ pos: { x: i % width, y: Math.floor(i / width) }, name: ITEMS.get(found.def).name }];
    });
    const paths = aiPathGrid(ctx);
    const marks = threatsAbout(ctx);
    // The nearest first; one whose way passes a remembered threat is given up and the next tried.
    while (goals.length > 0) {
      const map = buildGoalMap(paths, goals.map((g) => g.pos));
      const cost = map.get(actor.pos.x, actor.pos.y);
      if (cost === UNREACHABLE) return null;
      const route = [actor.pos, ...pathAlong(paths, map, actor.pos)];
      const end = route.at(-1) as Pos;
      const goal = goals.find((g) => g.pos.x === end.x && g.pos.y === end.y);
      if (goal === undefined) return null;
      if (!marks.some((m) => route.some((p) => gap(p, m.pos) <= AVOID_RADIUS))) {
        return followMap(ctx, paths, map, `going for the ${goal.name}, ${turns(turnsTo(paths, map, actor.pos, cost))} away`);
      }
      goals = goals.filter((g) => g !== goal);
    }
    return null;
  },
  describe: () => 'fetch goods',
});

/** The item of an unfinished `recover` contract lying where `actor` stands, if any. */
function contractItemUnderfoot(state: RunState, actor: AiCtx['actor']) {
  const wanted = new Set(
    state.domains.quests.contracts.flatMap((c) => {
      const { objective } = contractDef(c.contract);
      // Measured now, not as last synced: a bearer revived on the turn it fell may act before the sync.
      const { current, target } = contractProgress(state, c.contract);
      return objective.kind === 'recover' && current < target ? [objective.item] : [];
    }),
  );
  return wanted.size === 0 ? undefined : itemsAt(state, actor.floor, actor.pos).find((e) => wanted.has(e.item.def));
}

export const COND_CONTRACT_ITEM_UNDERFOOT = defineCondition({
  id: 'cond.contract_item_underfoot',
  name: 'Standing on a contract item',
  description:
    'True while the party is heading out and this adventurer stands on the relic or a building-quest item its contract still ' +
    'needs, is not fleeing and has no enemy next to it. If the party turned back with its contracts done, nothing threatening ' +
    'may be in sight either.',
  parse: noParams,
  evaluate({ state, actor }) {
    const no = { ok: false, detail: '' } as const;
    const leaving = state.domains.run.leaving;
    if (leaving === null || actor.actor.faction !== 'party') return no;
    if (actor.ai.memory.fleeing !== null || adjacentEnemies(state, actor).length > 0) return no;
    if (leaving.done === true && visibleThreats(state, actor).length > 0) return no;
    return contractItemUnderfoot(state, actor) === undefined ? no : { ok: true, detail: 'the party is heading out' };
  },
  describe: () => 'standing on a contract item on the way out',
});

export const ACT_TAKE_CONTRACT_ITEM = defineRuleAction({
  id: 'act.take_contract_item',
  name: 'Pick up the contract item',
  description: 'Pick up the relic or a building-quest item underfoot while its contract still needs it. Never walks to one.',
  parse: noParams,
  resolve({ state, actor }): Resolved | null {
    const here = contractItemUnderfoot(state, actor);
    return here === undefined ? null : { request: { id: 'pickup', item: here.id }, detail: `picking up the ${ITEMS.get(here.item.def).name}` };
  },
  describe: () => 'pick up the contract item',
});

/** Just above the walk home, below fleeing, fighting, recovery and escorting. Indexed after `FOE_BASELINE`. */
export const FETCH_BASELINE: readonly Rule[] = [{ condition: { id: 'cond.free_to_fetch' }, action: { id: 'act.fetch_goods' }, enabled: true }];

/** Right after the fetch row. Indexed after the trap rows, so no earlier row's index moves. */
export const UNDERFOOT_BASELINE: readonly Rule[] = [{ condition: { id: 'cond.contract_item_underfoot' }, action: { id: 'act.take_contract_item' }, enabled: true }];
