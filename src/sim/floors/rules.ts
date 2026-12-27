/**
 * The floors domain's rule conditions and rule actions (docs/ARCHITECTURE.md §4): leaving a
 * finished floor by the stairs down, gathering the party there first, the per-floor turn cap and
 * the bottom of the dungeon. The baseline rules (`BASELINE_RULES` in `ai/engine.ts`) use them,
 * and the Library can hand each one to the player's own rules.
 */
import type { Pos } from '../../core';
import { aiPathGrid, followMap, nameOf } from '../ai/navigate';
import { SPREAD_OUT_CLOSE, SPREAD_OUT_LEASH } from '../../content';
import { partyCohesionOf, stanceOf, stanceParamOf } from '../ai/stanceParams';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import { CONDITIONS, RULE_ACTIONS } from '../registries';
import { BASELINE_FLEE_PERCENT } from '../combat/fleeConfig';
import { hpPercent } from '../combat/rules';
import { blockFleeZone } from '../combat/zone';
import { zoneHold } from '../combat/zoneHold';
import type { AiActor, AiCtx, ConditionDef, ParamParser, Resolved, RuleActionDef } from '../ai/types';
import { actorsAt, getFloor } from '../entities';
import { buildGoalMap, UNREACHABLE, turnsTo } from '../goalMap';
import { getMemory, knownFeatures } from '../perception';
import type { ActorEntity, FloorId, RunState } from '../state';
import { dungeonDepth, floorNode, isBottomFloor, stairsTarget } from './dungeon';
import type { StairsDir } from './dungeon';
import { leashClock, scaleByFloorArea } from './floorClock';
import { openedSectionTest } from './openedSection';
import { passNote } from './sectionVerdict';
import { isForkFloor, isRouteStairs } from './route';
import { branchName, plannedRoute } from './routeChoice';

/**
 * How close (in tiles, diagonals counting as one) a party member must be to the stairs, or to
 * another member who is gathered, to count as gathered there. Chaining through members lets a
 * queue in a corridor count as gathered.
 */
export const GATHER_RADIUS = 2;

/**
 * The default cohesion (ETH-145): an adventurer more than this many tiles (diagonals count as
 * one) from the party's lead on the same floor stops what it is doing and walks back to it, and
 * keeps going until it is within `PARTY_CLOSE`. A party that spreads out meets monsters one at a
 * time and dies one at a time. Since ETH-151 the numbers in force come from the picked formation
 * and stance (`partyCohesionOf`); these are the default formation's (Spread out).
 */
export const PARTY_LEASH = SPREAD_OUT_LEASH;
export const PARTY_CLOSE = SPREAD_OUT_CLOSE;

/**
 * Game turns the party may spend on one floor, counted from its first arrival, before the
 * baseline heads for the stairs down without exploring further or waiting for stragglers. A
 * safety net: a lone adventurer explores a floor in about 200–300 turns.
 */
export const FLOOR_TURN_CAP = 1000;

/**
 * The net behind the cap (ETH-322): once the party has been on a floor `FLOOR_NET_MARGIN` times its cap and `FLOOR_NET_IDLE_TURNS`
 * turns have passed with no kill and no new ground seen, `cond.floor_budget_spent` holds and `act.floor_net` takes the party to the
 * stairs (down, or up while heading out) whatever flee, chase or errand rule would have held it. A hurt adventurer with a foe next to
 * them gets `FLOOR_NET_HURT_IDLE_TURNS` without progress first, so a real fight is not cut short.
 */
export const FLOOR_NET_MARGIN = 1.5;
export const FLOOR_NET_IDLE_TURNS = 150;
export const FLOOR_NET_HURT_IDLE_TURNS = 300;

/**
 * The per-floor turn cap for floor `floorId` (ETH-230): an explicit `RunConfig.floorTurnCap` as it is, else
 * `FLOOR_TURN_CAP` scaled by the floor type's area against the Old Delve's 64x32 and rounded to 100, never below
 * `FLOOR_TURN_CAP`. A hand-built floor, or no `floorId`, gets `FLOOR_TURN_CAP`. A joined bonus section (ETH-302)
 * adds its area to the floor's; a sealed one adds nothing.
 */
export function floorTurnCap(state: RunState, floorId?: FloorId): number {
  return state.config.floorTurnCap ?? scaleByFloorArea(state, FLOOR_TURN_CAP, floorId);
}

/** Game turns since the party first arrived on `floorId` (0 if it hasn't). */
export function turnsOnFloor(state: RunState, floorId: FloorId): number {
  const arrived = state.domains.floors.arrived[floorId];
  return arrived === undefined ? 0 : state.turn - arrived;
}

/**
 * Where the party knows of stairs going `dir` on `floorId`, seen or on a survey's map (ETH-307), or `null`.
 * The lowest tile index wins if there are several. On a fork floor only the stairs of the party's
 * route count (ETH-297): if just the other staircase is known, the answer is `null`, so nobody takes it by accident.
 */
export function knownStairs(state: RunState, floorId: FloorId, dir: StairsDir): Pos | null {
  const memory = getMemory(state, floorId);
  const { width } = memory.terrain;
  let best: number | null = null;
  const features = knownFeatures(memory);
  for (const key of Object.keys(features)) {
    const i = Number(key);
    const f = features[i]?.feature;
    if (f?.kind === 'stairs' && f.dir === dir && isRouteStairs(state, floorId, f) && (best === null || i < best)) best = i;
  }
  return best === null ? null : { x: best % width, y: Math.floor(best / width) };
}

/** The living party members on `floorId`, in party order. */
export function partyOnFloor(state: RunState, floorId: FloorId): ActorEntity[] {
  return state.party.flatMap((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && e.floor === floorId ? [e as ActorEntity] : [];
  });
}

/**
 * The party's lead on `floorId`: its first living member in party order. Followers regroup on
 * the lead, and the lead regroups on no one, so two members can never chase each other.
 */
export function partyLead(state: RunState, floorId: FloorId): ActorEntity | null {
  return partyOnFloor(state, floorId)[0] ?? null;
}

/** Who is gathered at a place, and who isn't yet. */
export interface Gathering {
  gathered: ActorEntity[];
  missing: ActorEntity[];
}

const near = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= GATHER_RADIUS;

/**
 * Which living party members on `floorId` are gathered at `pos`: those within `GATHER_RADIUS`
 * of it, and then anyone within `GATHER_RADIUS` of someone gathered, so a line of members
 * waiting in a corridor counts. Members on other floors are not considered: whoever is ahead
 * waits below, and whoever is behind follows on their own.
 */
export function gatheringAt(state: RunState, floorId: FloorId, pos: Pos): Gathering {
  const missing = partyOnFloor(state, floorId);
  const gathered: ActorEntity[] = [];
  let grew = true;
  while (grew) {
    grew = false;
    for (let i = 0; i < missing.length; i++) {
      const m = missing[i] as ActorEntity;
      if (near(m.pos, pos) || gathered.some((g) => near(m.pos, g.pos))) {
        gathered.push(m);
        missing.splice(i, 1);
        i--;
        grew = true;
      }
    }
  }
  return { gathered, missing };
}

/**
 * Who is gathered at the stairs at `pos` on `floorId` before taking them `dir`. Like
 * `gatheringAt`, except that at the way out of the dungeon (the first floor's up stairs) the
 * whole party leaves together, so living members on other floors count as missing too.
 */
export function stairsGathering(state: RunState, floorId: FloorId, pos: Pos, dir: StairsDir): Gathering {
  const gathering = gatheringAt(state, floorId, pos);
  if (dir === 'up' && stairsTarget(state, floorId, 'up') === null) {
    for (const id of state.party) {
      const e = state.entities[id];
      if (e?.actor !== undefined && e.actor.hp > 0 && e.floor !== floorId) gathering.missing.push(e as ActorEntity);
    }
  }
  return gathering;
}

/**
 * True if a living party member stands at `pos` on `floorId`. Gathered members wait for the
 * stairs only while a party member holds them: that member takes them once everyone is there.
 * Anyone else on the stairs (a monster that never moves, ETH-113) won't, so the party walks up
 * to it, and fights it if it is hostile, rather than waiting for it forever.
 */
export function partyMemberAt(state: RunState, floorId: FloorId, pos: Pos): boolean {
  return actorsAt(state, floorId, pos).some((e) => state.party.includes(e.id));
}

/** "Mira", "Mira and Oren", "Brannoc, Mira and Oren". */
export function names(actors: readonly ActorEntity[]): string {
  const list = actors.map(nameOf);
  return list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list.at(-1) as string}`;
}

/** True once the party has turned back for the surface (the run domain's `leaving`, ETH-062). */
export function headingOut(state: RunState): boolean {
  return state.domains.run.leaving !== null;
}

/**
 * True while `actor` follows a possessed lead who stands in an opened bonus section (ETH-303). The floor's frontier leaves
 * the section out, so on an explored floor nothing else would bring the party in: `act.regroup` follows anyway, and the
 * rules that would walk a follower to the stairs stand down. Never while heading out, which outranks following.
 */
export function followsIntoSection(state: RunState, actor: AiActor): boolean {
  if (headingOut(state)) return false;
  const lead = partyLead(state, actor.floor);
  if (lead === null || lead.id === actor.id || lead.ai?.possessed !== true) return false;
  return openedSectionTest(getFloor(state, actor.floor))?.(lead.pos.x, lead.pos.y) === true;
}

// ---------------------------------------------------------------------------------------------
// Conditions

/** `actor`'s floor cap before any Short Leash: `floorTurnCap` scaled by its stance's `floorCapPercent`. */
function stanceFloorCap(state: RunState, actor: AiActor): number {
  return Math.round((floorTurnCap(state, actor.floor) * stanceParamOf(actor, 'floorCapPercent', 100)) / 100);
}

/**
 * The limit `actor` has passed on its floor, or `null`: its stance's floor cap, counted from the party's first arrival,
 * or the Short Leash limit (ETH-067), counted from this visit's. No stance stretches the leash.
 */
export function floorOverstay(state: RunState, actor: AiActor): { turns: number; cap: number; leash?: true } | null {
  const turns = turnsOnFloor(state, actor.floor);
  const cap = stanceFloorCap(state, actor);
  if (turns >= cap) return { turns, cap };
  const clock = leashClock(state, actor.floor);
  return clock !== undefined && clock.elapsed >= clock.limit ? { turns: clock.elapsed, cap: clock.limit, leash: true } : null;
}

/** True once the party has spent the per-floor turn cap on this floor. */
export const COND_FLOOR_OVERSTAYED = defineCondition({
  id: 'cond.floor_overstayed',
  name: 'Overstayed the floor',
  description:
    'True once the party has spent too long on this floor, counted from when the first of them arrived, or once the ' +
    'time of this visit is up under the Short Leash Omen. A safety net so a party never lingers on one floor forever.',
  parse: noParams,
  evaluate({ state, actor }) {
    const over = floorOverstay(state, actor);
    if (over === null) return { ok: false, detail: '' };
    const on = over.leash === true ? 'this visit, the Short Leash limit is' : 'this floor, the limit is';
    return { ok: true, detail: `${over.turns} turns on ${on} ${over.cap}` };
  },
  describe: () => 'overstayed the floor',
});

/** The floor's turn budget for `actor`: the cap, scaled by its stance's `floorCapPercent`, and never above the Short Leash limit. */
export function floorNetBudget(state: RunState, actor: AiActor): number {
  return Math.min(stanceFloorCap(state, actor), leashClock(state, actor.floor)?.limit ?? Infinity);
}

/** The stance whose order is to go home: the net never takes the party down against it. */
const FALL_BACK_STANCE = 'tactic.fall_back';

/**
 * Which way the net would take `ctx.actor` now: `'up'` when turning or heading home, else `'down'`, or null when
 * there is nothing to head for: no known stairs, stairs the actor can't reach, the bottom floor, or (going down) the Fall
 * back stance, whose order is to go home and not deeper.
 */
export function floorNetWay(ctx: AiCtx, turnHome = false): 'down' | 'up' | null {
  const { state, actor } = ctx;
  if (followsIntoSection(state, actor)) return null;
  const up = turnHome || headingOut(state);
  const stairs = knownStairs(state, actor.floor, up ? 'up' : 'down');
  if (stairs === null) return null;
  if (!up && (stairsTarget(state, actor.floor, 'down') === null || stanceOf(actor) === FALL_BACK_STANCE)) return null;
  const paths = aiPathGrid(ctx);
  if (!up) blockFleeZone(ctx, paths);
  return buildGoalMap(paths, [stairs]).get(actor.pos.x, actor.pos.y) === UNREACHABLE ? null : up ? 'up' : 'down';
}

/**
 * True while the net must hold back (ETH-322): some living party member on this floor is below `BASELINE_FLEE_PERCENT` HP
 * with a foe next to them, and fewer than `FLOOR_NET_HURT_IDLE_TURNS` turns have passed without progress. The whole party
 * waits, so nobody walks off while a hurt member fights alone.
 */
export function floorNetGrace(ctx: AiCtx, idle: number): boolean {
  if (idle >= FLOOR_NET_HURT_IDLE_TURNS) return false;
  const { state, actor } = ctx;
  for (const member of partyOnFloor(state, actor.floor)) {
    if (member.ai === undefined || hpPercent(state, member) >= BASELINE_FLEE_PERCENT) continue;
    const memberCtx: AiCtx = { ...ctx, actor: member as AiActor };
    if (CONDITIONS.get('cond.enemy_adjacent').evaluate(memberCtx, undefined).ok) return true;
  }
  return false;
}

/**
 * The per-floor net (ETH-322): `AiMemory.floorNet` (kept by `checkFloorNet`, `src/sim/ai/floorNet.ts`) has latched for this
 * floor, the party is not holding back for a hurt member in a fight (`floorNetGrace`), and the order is not Fall back going down.
 */
export const COND_FLOOR_BUDGET_SPENT = defineCondition({
  id: 'cond.floor_budget_spent',
  name: 'Floor turn budget spent',
  description:
    'A safety net behind the floor turn cap. True once the party has spent 1.5 times the floor’s turn budget on this visit and ' +
    `has killed nothing (Short Leash hunters don’t count) and seen no new ground for ${FLOOR_NET_IDLE_TURNS} turns, and it stays true until the next floor. ` +
    `While any party member is below ${BASELINE_FLEE_PERCENT}% HP with a foe next to them it waits ${FLOOR_NET_HURT_IDLE_TURNS} such turns instead, so a fight is not cut short. ` +
    'Never true going down under the Fall back stance.',
  parse: noParams,
  evaluate(ctx) {
    const { state, actor } = ctx;
    const net = actor.ai.memory.floorNet;
    if (net === undefined || net.floor !== actor.floor || net.latched !== true) return { ok: false, detail: '' };
    if (net.dir === 'down' && stanceOf(actor) === FALL_BACK_STANCE) return { ok: false, detail: '' };
    const idle = state.turn - net.mark;
    if (floorNetGrace(ctx, idle)) return { ok: false, detail: '' };
    return { ok: true, detail: `${state.turn - net.arrived} turns on this floor this visit, the budget is ${floorNetBudget(state, actor)}, and nothing killed or found for ${idle} turns` };
  },
  describe: () => 'the floor’s turn budget has run out',
});

/**
 * Charge, Finisher and backing off rank ahead of the floor net. They stand down only while it has a usable route (ETH-349,
 * ETH-407).
 */
export function pursuitYieldsToFloorNet(ctx: AiCtx): boolean {
  return COND_FLOOR_BUDGET_SPENT.evaluate(ctx, undefined).ok && floorNetWay(ctx) !== null;
}

/**
 * True while a living party member stands on the bottom floor of the dungeon, which has no stairs
 * down. The baseline turns back there. A run-scope condition (ETH-121): it reads the party, not
 * the deciding actor, so a run requirement gives the same answer a rule does.
 */
export const COND_BOTTOM_FLOOR = defineCondition({
  id: 'cond.bottom_floor',
  name: 'On the bottom floor',
  scope: 'run',
  description:
    'True while anyone in the party stands on the deepest floor of the dungeon, where there are no stairs further down.',
  parse: noParams,
  evaluate({ state }) {
    for (const id of state.party) {
      const e = state.entities[id];
      if (e?.actor === undefined || e.actor.hp <= 0 || !isBottomFloor(state, e.floor)) continue;
      const depth = floorNode(state, e.floor).depth;
      return { ok: true, detail: `on the bottom floor, floor ${depth} of ${dungeonDepth(state)}` };
    }
    return { ok: false, detail: '' };
  },
  describe: () => 'on the bottom floor',
});

/** `cond.at_depth`'s params: the floor to be on or below (1 is the first floor). */
export interface AtDepthParams {
  depth: number;
}

const parseAtDepth: ParamParser<AtDepthParams> = (raw) => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Params must be an object with "depth"';
  const { depth, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (typeof depth !== 'number' || !Number.isInteger(depth) || depth < 1) return '"depth" must be a whole number of 1 or more';
  return { depth };
};

/**
 * True while a living party member stands on floor `depth` or deeper (ETH-121). Run-scope, so
 * unlocks can ask for it ("reach floor 10 carrying a spellbook").
 */
export const COND_AT_DEPTH = defineCondition({
  id: 'cond.at_depth',
  name: 'At depth',
  scope: 'run',
  description: 'True while anyone in the party stands on the given floor or a deeper one.',
  parse: parseAtDepth,
  evaluate({ state }, { depth }) {
    let deepest = 0;
    for (const id of state.party) {
      const e = state.entities[id];
      if (e?.actor === undefined || e.actor.hp <= 0) continue;
      deepest = Math.max(deepest, floorNode(state, e.floor).depth);
    }
    return deepest >= depth ? { ok: true, detail: `the party is on floor ${deepest}` } : { ok: false, detail: '' };
  },
  describe: ({ depth }) => (depth === 1 ? 'in the dungeon' : `on floor ${depth} or deeper`),
});

// ---------------------------------------------------------------------------------------------
// Rule actions

const ACT_REGROUP_ID = 'act.regroup';

/**
 * True while a follower is farther from the party's lead than its formation's leash (`partyCohesionOf`), or, once it
 * is regrouping, farther than the formation's close distance. The lead itself is never scattered.
 */
export const COND_PARTY_SCATTERED = defineCondition({
  id: 'cond.party_scattered',
  name: 'Far from the party',
  description:
    `True when this adventurer is farther from the party's lead (the first living member on the floor) than the party's ` +
    `formation allows (${PARTY_LEASH} tiles for Spread out), and stays true while walking ` +
    `back until it is within the formation's close distance (${PARTY_CLOSE} tiles for Spread out). The lead is never scattered.`,
  parse: noParams,
  evaluate({ state, actor }) {
    const lead = partyLead(state, actor.floor);
    if (lead === null || lead.id === actor.id) return { ok: false, detail: '' };
    const gap = Math.max(Math.abs(lead.pos.x - actor.pos.x), Math.abs(lead.pos.y - actor.pos.y));
    const regrouping = actor.ai?.memory.intent?.action === ACT_REGROUP_ID;
    const { leash, close, formation } = partyCohesionOf(actor);
    return gap > (regrouping ? close : leash)
      ? { ok: true, detail: `${gap} tiles from ${nameOf(lead)} (formation: ${formation.name})` }
      : { ok: false, detail: '' };
  },
  describe: () => 'I am far from the party',
});

/** `act.descend`'s params: whether to wait for the party to gather before taking the stairs. */
export interface DescendParams {
  regroup: boolean;
}

const parseDescend: ParamParser<DescendParams> = (raw) => {
  if (raw === undefined || raw === null) return { regroup: true };
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object';
  const { regroup, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (regroup !== undefined && typeof regroup !== 'boolean') return '"regroup" must be true or false';
  return { regroup: regroup ?? true };
};

/**
 * Head for the known stairs down and take them. With `regroup` (the default) the party goes
 * down together: a member at the stairs takes them only once every living member on the floor
 * is gathered there (`gatheringAt`), and a gathered member waits rather than crowd the stairs
 * while someone else is on them; `act.gather` does that waiting.
 */
export const ACT_DESCEND = defineRuleAction({
  id: 'act.descend',
  name: 'Descend',
  description:
    'Walk to the stairs down and take them to the next floor. By default the party goes down together: whoever ' +
    'reaches the stairs first waits there until everyone on the floor has gathered. Can’t be done before the ' +
    'stairs down have been seen, or on the bottom floor. Like exploring, it waits next to a damaging ground zone it can see ' +
    '(a Thornseed patch) until the zone fades, and walks through after 12 waits on the same zone.',
  parse: parseDescend,
  resolve(ctx, params): Resolved | null {
    const resolved = descend(ctx, params);
    const note = resolved === null ? null : passNote(ctx.state, ctx.actor, 'Heading down');
    return note === null || resolved === null ? resolved : { ...resolved, skipped: note };
  },
  describe: ({ regroup }) => (regroup ? 'go down the stairs with the party' : 'go down the stairs, not waiting for anyone'),
});

/** " (Plunder prefers the Laden Way)" or " (Your order: …)" on a fork floor whose route isn't settled, else nothing. */
function forkNote(state: RunState, floorId: FloorId): string {
  if (!isForkFloor(state, floorId) || state.dungeon.routes?.[floorId] !== undefined) return '';
  const { route, reason, ordered } = plannedRoute(state, floorId);
  if (ordered === true) return ` (Your order: the stairs to ${branchName(state, floorId, route)})`;
  return reason === undefined ? '' : ` (${reason})`;
}

function descend(ctx: AiCtx, { regroup }: DescendParams): Resolved | null {
  const { state, actor } = ctx;
  // Once the party has turned back for the surface, nobody heads down again.
  if (headingOut(state) || followsIntoSection(state, actor)) return null;
  const to = stairsTarget(state, actor.floor, 'down');
  if (to === null) return null;
  const stairs = knownStairs(state, actor.floor, 'down');
  if (stairs === null) return null;
  const depth = floorNode(state, to).depth;
  const onStairs = actor.pos.x === stairs.x && actor.pos.y === stairs.y;

  if (regroup) {
    const { gathered, missing } = gatheringAt(state, actor.floor, stairs);
    if (onStairs) {
      if (missing.length > 0) return null;
      const others = gathered.length > 1 ? 'the party is gathered; ' : '';
      return { request: { id: 'stairs', dir: 'down' }, detail: `${others}taking the stairs down to floor ${depth}${forkNote(state, actor.floor)}` };
    }
    const occupied = partyMemberAt(state, actor.floor, stairs);
    if (occupied && gathered.some((g) => g.id === actor.id)) return null;
  } else if (onStairs) {
    return { request: { id: 'stairs', dir: 'down' }, detail: `taking the stairs down to floor ${depth}${forkNote(state, actor.floor)}` };
  }

  const paths = aiPathGrid(ctx);
  blockFleeZone(ctx, paths);
  const map = buildGoalMap(paths, [stairs]);
  const cost = map.get(actor.pos.x, actor.pos.y);
  if (cost === UNREACHABLE) return null;
  const away = turnsTo(paths, map, actor.pos, cost);
  const walk = followMap(ctx, paths, map, `heading for the stairs down, ${away} ${away === 1 ? 'turn' : 'turns'} away${forkNote(state, actor.floor)}`);
  return zoneHold(ctx, walk) ?? walk;
}

/**
 * The net's action (ETH-322): head for the stairs down with the party (`act.descend`), or, once the party is already heading
 * out, up toward the exit (the walk of `act.retreat_run`). It never starts a retreat: it fires its own id, not `act.retreat_run`,
 * so the run is not turned back by it. It does nothing where there is no known, reachable way (and never goes down under the Fall
 * back stance); while the party is still gathering at the stairs it waits there, so a gathered member isn't pulled away.
 */
export const ACT_FLOOR_NET = defineRuleAction({
  id: 'act.floor_net',
  name: 'Leave the floor',
  description:
    'When the floor’s turn budget has run out: walk to the stairs down and take them with the party, or, if the party is already ' +
    'heading out, walk up toward the exit. Ranks above the baseline’s running, chasing, zone and errand rules, but not above the ' +
    'player’s own tactic rows. Backing off after getting stuck gives way to it too, unless this walk is what got stuck. It needs known, reachable stairs, and does nothing on the ' +
    'bottom floor, or going down under the Fall back stance. While pushing extra floors, the safety net heads home if the next descent is unapproved.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const way = floorNetWay(ctx);
    if (way === null) return null;
    const up = way === 'up';
    const inner = up ? RULE_ACTIONS.get('act.retreat_run').resolve(ctx, undefined) : RULE_ACTIONS.get('act.descend').resolve(ctx, { regroup: true });
    const label = up ? 'going up' : 'going down';
    if (inner === null) return { request: { id: 'wait' }, detail: `${label}, waiting at the stairs for the rest of the party`, idle: true };
    if (!('request' in inner)) return null;
    return { ...inner, detail: `${label}, ${inner.detail}` };
  },
  describe: () => 'leave the floor, the turn budget is spent',
});

/** Walk back to the party's lead, opening doors and squeezing past allies on the way. */
export const ACT_REGROUP = defineRuleAction({
  id: ACT_REGROUP_ID,
  name: 'Regroup',
  description:
    'Walk back to the party’s lead (the first living member on the floor) and keep going until within a few tiles, ' +
    'so the party fights together instead of one at a time. The baseline does this whenever an adventurer has ' +
    `strayed farther from the lead than the party's formation allows (${PARTY_LEASH} tiles for Spread out). ` +
    'It follows a leader you control into an opened Reach, even with nothing left to explore.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const lead = partyLead(state, actor.floor);
    if (lead === null || lead.id === actor.id) return null;
    // Only while there is ground to explore: once the floor is done everyone converges on the
    // stairs anyway, and chasing a lead who is walking there would only get in its way. A possessed
    // lead in an opened bonus section is followed regardless (`followsIntoSection`).
    if (!followsIntoSection(state, actor)) {
      const exploring = RULE_ACTIONS.get('act.explore').resolve(ctx, undefined);
      if (exploring === null || !('request' in exploring)) return null;
    }
    const paths = aiPathGrid(ctx);
    const map = buildGoalMap(paths, [lead.pos]);
    const cost = map.get(actor.pos.x, actor.pos.y);
    if (cost === UNREACHABLE) return null;
    const gap = Math.max(Math.abs(lead.pos.x - actor.pos.x), Math.abs(lead.pos.y - actor.pos.y));
    return followMap(ctx, paths, map, `regrouping with ${nameOf(lead)}, ${gap} tiles away (formation: ${partyCohesionOf(actor).formation.name})`);
  },
  describe: () => 'walk back to the party',
});

/** `act.gather`'s params: which stairs to gather at. */
export interface GatherParams {
  dir: StairsDir;
}

const parseGather: ParamParser<GatherParams> = (raw) => {
  if (raw === undefined || raw === null) return { dir: 'down' };
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object';
  const { dir, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (dir !== undefined && dir !== 'up' && dir !== 'down') return '"dir" must be "up" or "down"';
  return { dir: dir ?? 'down' };
};

/**
 * Wait near the stairs while the rest of the party gathers, or while another member is on the
 * stairs: the stairs down by default (descending), or the stairs up (`dir: 'up'`, heading out,
 * where at the way out of the dungeon members on other floors are waited for too). Marked
 * `idle`: standing still is the point, so stuck detection leaves it alone.
 */
export const ACT_GATHER = defineRuleAction({
  id: 'act.gather',
  name: 'Gather at the stairs',
  description:
    'Wait at the stairs until the rest of the party on this floor has caught up, so everyone takes them together. ' +
    'At the way out of the dungeon, wait for the whole party. After a long wait with nobody in the party ' +
    'moving, give up for a while (the log says so).',
  idle: true,
  parse: parseGather,
  resolve({ state, actor }: AiCtx, { dir }): Resolved | null {
    // Going down stops once the party heads out; going up needs a way up, or out.
    if (followsIntoSection(state, actor as AiActor)) return null;
    if (dir === 'down' ? headingOut(state) || stairsTarget(state, actor.floor, 'down') === null : !headingOut(state)) return null;
    const stairs = knownStairs(state, actor.floor, dir);
    if (stairs === null) return null;
    const { gathered, missing } = stairsGathering(state, actor.floor, stairs, dir);
    if (!gathered.some((g) => g.id === actor.id)) return null;
    const detail = missing.length > 0 ? `waiting at the stairs ${dir} for ${names(missing)}` : `waiting for a turn at the stairs ${dir}`;
    const note = dir === 'down' ? passNote(state, actor as AiActor, 'Heading down') : null;
    return { request: { id: 'wait' }, detail, ...(note === null ? {} : { skipped: note }) };
  },
  describe: ({ dir }) => `wait at the stairs ${dir} for the party`,
});

/** The floors domain's conditions, in registration order. */
export const FLOORS_CONDITIONS: readonly ConditionDef[] = [COND_FLOOR_OVERSTAYED, COND_FLOOR_BUDGET_SPENT, COND_BOTTOM_FLOOR, COND_AT_DEPTH, COND_PARTY_SCATTERED];

/** The floors domain's rule actions, in registration order. */
export const FLOORS_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_DESCEND, ACT_GATHER, ACT_REGROUP, ACT_FLOOR_NET];
