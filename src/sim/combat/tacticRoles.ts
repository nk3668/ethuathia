/**
 * The rule conditions and rule actions behind the role and range options (ETH-193, CLAUDE.md §5.2):
 * Tank (`cond.ally_ahead`, `act.guard_front`, and the baseline rule `act.hold_front`, ETH-421), Healer (`act.tend_ally`), Scout (`act.avoid_fight`,
 * `act.scout_ahead`) and the range parameter (`act.hold_range`, a baseline rule). The options that
 * use them are content (`src/content/tacticsRoles.ts`); these only read the state and pick a request.
 *
 * Every one of them is for adventurers and says nothing (`null`) when it doesn't apply, so the
 * baseline carries on: no ally ahead, a melee of one's own, running at low HP, nothing to do.
 */
import { DIRS_8 } from '../../core';
import type { Grid, Pos } from '../../core';
import { ABILITY_TAG_INFO, MONSTERS, STATUSES } from '../../content';
import { candidatesOf, candidateText, chooseBest } from '../abilities/candidates';
import { requestOf, sourcesByTag } from '../ai/abilities';
import { validateAction } from '../actions';
import type { ActionRequest } from '../actions';
import { engageDistance, tacticsOf } from '../ai/tactics';
import { partyCohesionOf } from '../ai/stanceParams';
import { parseTag } from '../ai/tacticActions';
import { fightAhead, followMap, nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { ParamParser } from '../ai/types';
import type { AiCtx, ConditionDef, Resolved, ResolveResult, Rule, RuleActionDef } from '../ai/types';
import { stepBlocker } from '../coreActions';
import { blockerAt, getEntity, isStanding, walksFire } from '../entities';
import { buildGoalMap, buildThreatFleeMap, pathAlong, STEP_COST, stepToward, trapsClosed, UNREACHABLE, VENT_PATH_COST } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { CONDITIONS, RULE_ACTIONS } from '../registries';
import { partyLead } from '../floors/rules';
import { computeFov } from '../fov';
import { canSee, getMemory, knownSightBlockers, sightRadius } from '../perception';
import type { ActorEntity, Entity, RunState } from '../state';
import { enemyKind } from './focus';
import { hasReviveWork } from '../abilities/ai';
import { fallenAlliesOnFloor } from '../abilities/targets';
import { visibleAllies } from './roles';
import { isRallying } from './rally';
import { adjacentEnemies, distance, fleeingNow, hpPercent, pathGridFor, visibleEnemies } from './rules';
import { canCastNow } from './idle';
import { canShootNow } from './shoot';
import { visibleThreats } from './threat';
import { isVent, shunsStep } from '../vents';
import { immobilizingStatus } from '../stats/statuses';
import { shunsTrap } from '../traps/record';
import { damagingZoneAt, unpenalizeHarmfulZones } from './zoneAi';

/** A Scout may range up to this many times the formation's leash from the party's lead (ETH-193). */
export const SCOUT_LEASH_FACTOR = 2;
/** The most a role may stretch the scout leash to (Trailblazer uses 4, ETH-201). */
export const SCOUT_MAX_LEASH_FACTOR = 6;
/** A Scout keeps ranging ahead only at or above this share of its maximum HP. */
export const SCOUT_MIN_HP_PERCENT = 50;
/** A Scout only backs away from threats this close; farther ones are not yet a fight to avoid. */
export const SCOUT_AVOID_RANGE = 4;
/** A hold at range stays within this many tiles of the ally at the front. */
export const HOLD_RANGE_REACH = 6;
/** A Tank goes round an ally to the front if that costs at most this much more than the direct path (ETH-421). */
export const GUARD_DETOUR_MAX = 8;
/** A Tank with no way past holds behind an ally that is within this many tiles of the foe (ETH-421). */
export const GUARD_HOLD_REACH = 2;

/** Whether the actor's last decision was Guard the front: it is on its way to the front, and the walk may carry on. */
function onTheWay(actor: ActorEntity): boolean {
  return actor.ai?.memory.intent?.action === ACT_GUARD_FRONT.id;
}

/**
 * The allies who may hold the front against `enemy`: those in sight, and, while the actor is on the way (`onTheWay`), a
 * party member it has since lost sight of who is within `GUARD_HOLD_REACH` of `enemy` (ETH-421, ETH-457). Without that
 * a wall on the way round hides the ally and the walk is dropped halfway. It only carries a walk on: nothing starts from
 * an ally out of sight.
 */
function frontAllies({ state, actor }: { state: RunState; actor: ActorEntity }, enemy: ActorEntity): ActorEntity[] {
  const seen = visibleAllies(state, actor);
  if (!onTheWay(actor)) return seen;
  const unseen = state.party
    .map((id) => getEntity(state, id) as ActorEntity)
    .filter((a) => a.id !== actor.id && a.floor === actor.floor && isStanding(a) && distance(a.pos, enemy.pos) <= GUARD_HOLD_REACH && !seen.some((s) => s.id === a.id));
  return [...seen, ...unseen];
}

/**
 * Where a Guard the front walk was heading, once no threat it walks at is in sight: the tile the party last saw the foe
 * on (`Intent.goal`), never where it is now (ETH-466). `null` unless the last decision was that walk, on arrival (next to
 * the tile), once the tile itself is in view (the foe is seen to be gone), and as soon as any threat in view is no caster
 * or stands next to the actor, when the front is judged afresh. Casters are left to `act.rush_caster`, so one in view
 * ends nothing. The goal is only carried on, so one remembered tile never leads to another.
 */
function lastSeenSpot({ state, actor }: { state: RunState; actor: ActorEntity }): Pos | null {
  if (!onTheWay(actor) || visibleThreats(state, actor).some((e) => !enemyKind(e).caster || distance(actor.pos, e.pos) <= 1)) return null;
  const goal = actor.ai?.memory.intent?.goal;
  return goal === undefined || distance(actor.pos, goal) <= 1 || canSee(state, actor, goal) ? null : goal;
}

/**
 * The nearest visible threat to `actor`, and the ally nearest it (`frontAllies`) if that ally is closer to it than `actor`
 * and already fighting something. On the way there, an ally within `GUARD_HOLD_REACH` of the threat counts too, so a foe
 * that steps back doesn't drop the walk (ETH-457).
 */
function frontOf(ctx: { state: RunState; actor: ActorEntity }): { enemy: ActorEntity; ally: ActorEntity } | null {
  const { state, actor } = ctx;
  const enemy = visibleThreats(state, actor)[0];
  if (enemy === undefined) return null;
  const mine = distance(actor.pos, enemy.pos);
  const reach = onTheWay(actor) ? GUARD_HOLD_REACH : 0;
  const ally = frontAllies(ctx, enemy)
    .filter((a) => distance(a.pos, enemy.pos) < mine && (distance(a.pos, enemy.pos) <= reach || adjacentEnemies(state, a).length > 0))
    .sort((a, b) => distance(a.pos, enemy.pos) - distance(b.pos, enemy.pos) || a.id - b.id)[0];
  return ally === undefined ? null : { enemy, ally };
}

/** The free tile next to `actor` farthest from every enemy in `enemies` and at least `min` tiles from each, or null. */
function stepAway(ctx: { state: RunState; actor: ActorEntity }, enemies: readonly ActorEntity[], min: number): { dir: Pos; to: Pos; gap: number } | null {
  const { state, actor } = ctx;
  let best: { dir: Pos; to: Pos; gap: number } | null = null;
  for (const dir of DIRS_8) {
    if (stepBlocker(state, actor.floor, actor.pos, dir) !== null) continue;
    const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
    if (shunsStep(state, actor, to)) continue;
    if (blockerAt(state, actor, actor.floor, to) !== undefined) continue;
    const gap = Math.min(...enemies.map((e) => distance(e.pos, to)));
    if (gap >= min && (best === null || gap > best.gap)) best = { dir, to, gap };
  }
  return best;
}

// ---------------------------------------------------------------------------------------------
// Conditions

/** True when an ally in sight is nearer the nearest enemy in sight than the actor is. */
export const COND_ALLY_AHEAD = defineCondition({
  id: 'cond.ally_ahead',
  name: 'Ally ahead',
  description:
    'True when a threat is in sight, none is next to this adventurer yet, and an ally in sight, already in a fight, is nearer it than ' +
    `it is. On the way there, an ally within ${GUARD_HOLD_REACH} tiles of it still counts, fighting or not, even one a wall hides. Also true on the way ` +
    'once no threat but casters is in sight, until this adventurer can see the spot where it last saw the enemy, or is next to it. False while running at low HP.',
  parse: noParams,
  evaluate({ state, actor }) {
    if (actor.actor.faction !== 'party' || fleeingNow(state, actor) || adjacentEnemies(state, actor).length > 0) return { ok: false, detail: '' };
    // First: a caster still in view may make a front of its own, which is not what the walk is after.
    if (lastSeenSpot({ state, actor }) !== null) return { ok: true, detail: 'it has gone out of sight' };
    const front = frontOf({ state, actor });
    return front === null ? { ok: false, detail: '' } : { ok: true, detail: `${nameOf(front.ally)} is nearer ${nameOf(front.enemy)} than I am` };
  },
  describe: () => 'an ally is nearer the enemy than I am',
});

// ---------------------------------------------------------------------------------------------
// Rule actions

/**
 * Whether the foe at `target` stays in view on every tile of the walk down `map` (the tiles `followMap` steps on):
 * out of sight of it, the walk is not taken. Judged by what the party knows, never by unseen ground or doors, with each
 * door the walk has gone through open behind it (ETH-443).
 */
function keepsInSight(state: RunState, actor: ActorEntity, paths: PathGrid, map: Grid, target: Pos): boolean {
  const memory = getMemory(state, actor.floor);
  const { width, height } = memory.terrain;
  const opened = new Set<number>();
  const blocksSight = knownSightBlockers(memory, opened);
  const radius = sightRadius(state, actor);
  const goal = target.y * width + target.x;
  for (const at of pathAlong(paths, map, actor.pos)) {
    opened.add(at.y * width + at.x);
    if (!computeFov({ width, height, origin: at, radius, blocksSight }).includes(goal)) return false;
    if (distance(at, target) <= 1) return true;
  }
  return false;
}

/** `paths` with fire vents, known traps and ground zones charged as plain ground: how long a walk is, not what it costs. */
function withoutHazards(ctx: AiCtx, paths: PathGrid): PathGrid {
  const cost = Uint16Array.from(paths.cost);
  for (let i = 0; i < cost.length; i++) {
    const c = cost[i] as number;
    if (c !== 0 && (paths.vents?.[i] === 1 || paths.traps?.[i] === 1)) cost[i] = Math.max(STEP_COST, c - VENT_PATH_COST + STEP_COST);
  }
  const out = { ...paths, cost };
  unpenalizeHarmfulZones(ctx, out);
  return out;
}

/** The damaging zone `request` would move or swap the actor into (`damagingZoneAt`), if any. */
function zoneEntered({ state, actor }: AiCtx, request: ActionRequest) {
  return request.id === 'move' || request.id === 'swap'
    ? damagingZoneAt(state, actor, { x: actor.pos.x + request.dir.x, y: actor.pos.y + request.dir.y })
    : undefined;
}

/**
 * The step toward `enemy` on a path that crosses no party member, if that costs at most `GUARD_DETOUR_MAX` more than
 * the direct walk is long; else `null` (ETH-421). The direct walk is measured with no hazard surcharge, so one under the
 * ally ahead doesn't buy a longer way round (ETH-443). Every member's tile is shut, not only an adjacent one's, so the
 * route doesn't flip back once the actor has walked away from whoever was in the way.
 */
function wayRound(ctx: AiCtx, enemy: ActorEntity, detail: string): Resolved | null {
  const { state, actor } = ctx;
  const plain = pathGridFor(ctx);
  const unpenalized = withoutHazards(ctx, plain);
  const direct = buildGoalMap(unpenalized, [enemy.pos]).get(actor.pos.x, actor.pos.y);
  if (direct === UNREACHABLE) return null;
  const cost = Uint16Array.from(plain.cost);
  for (const id of state.party) {
    if (id === actor.id) continue;
    const member = getEntity(state, id);
    if (isStanding(member) && member.floor === actor.floor) cost[member.pos.y * plain.width + member.pos.x] = 0;
  }
  // `buildGoalMap` charges the goal tile's cost to every tile, while the Tank stops adjacent and never steps onto `enemy.pos`.
  const enemyIdx = enemy.pos.y * plain.width + enemy.pos.x;
  cost[enemyIdx] = unpenalized.cost[enemyIdx] as number;
  const paths = { ...plain, cost };
  const map = buildGoalMap(paths, [enemy.pos]);
  const round = map.get(actor.pos.x, actor.pos.y);
  if (round === UNREACHABLE || round > direct + GUARD_DETOUR_MAX || !keepsInSight(state, actor, paths, map, enemy.pos)) return null;
  const step = followMap(ctx, paths, map, detail);
  return step === null || step.request.id === 'wait' || zoneEntered(ctx, step.request) !== undefined ? null : step;
}

/** Whether the ally in a Tank's way is one to take the place of: running at low HP, or panicked (ETH-445). */
export function needsRelief(state: RunState, ally: ActorEntity): boolean {
  return fleeingNow(state, ally) || ally.stats?.statuses.some((s) => STATUSES.has(s.status) && STATUSES.get(s.status).behavior === 'fear') === true;
}

/**
 * Whether `actor` may trade its tile `from` for `ally`'s tile `to` (ETH-445): neither the ally nor the actor is put
 * onto a fire vent, a known trap or a ground zone that hurts. A possessed ally is never moved by the AI (ETH-066),
 * and a rooted one can't be moved at all.
 */
export function swapSafe(state: RunState, actor: ActorEntity, ally: ActorEntity, from: Pos, to: Pos): boolean {
  if (ally.ai?.possessed === true || immobilizingStatus(ally) !== null) return false;
  if ((isVent(state, actor.floor, from) && !walksFire(ally)) || shunsTrap(state, ally, from)) return false;
  if ((isVent(state, actor.floor, to) && !walksFire(actor)) || shunsTrap(state, actor, to)) return false;
  return damagingZoneAt(state, ally, from) === undefined && damagingZoneAt(state, actor, to) === undefined;
}

/**
 * The rest of a walk whose foe has gone out of sight (ETH-466): on toward where it was last seen (`lastSeenSpot`), by the
 * party's map alone. As on the way there, no zone that hurts is stepped into: with an ally in sight still fighting it
 * waits short of one (ETH-468), else the walk ends, as it does where the tile can't be reached or an ally is in the way.
 */
function walkOn(ctx: AiCtx): Resolved | null {
  const { state, actor } = ctx;
  const goal = lastSeenSpot(ctx);
  if (goal === null) return null;
  const paths = pathGridFor(ctx);
  const map = buildGoalMap(paths, [goal]);
  if (map.get(actor.pos.x, actor.pos.y) === UNREACHABLE) return null;
  const step = followMap(ctx, paths, map, 'walking on to where I last saw the enemy');
  if (step === null || (step.request.id !== 'move' && step.request.id !== 'openDoor')) return null;
  const zone = zoneEntered(ctx, step.request);
  if (zone === undefined) return { ...step, goal };
  const ally = visibleAllies(state, actor).find((a) => fightAhead(state, a) !== null);
  return ally === undefined ? null : { request: { id: 'wait' }, detail: `holding short of ${zone.name}`, waitingFor: ally.id, goal };
}

/** Tank: close in on the nearest enemy so the blow falls on you, not on the ally ahead. */
export const ACT_GUARD_FRONT = defineRuleAction({
  id: 'act.guard_front',
  name: 'Guard the front',
  description:
    'Walk toward the nearest threat in sight when an ally already fighting is nearer it than you are, to take the front from them, ' +
    `going a short way round them if one keeps the threat in view. Once walking, you carry on while they are within ${GUARD_HOLD_REACH} tiles of it. ` +
    'With no way past you hold behind them, or take the place of one who is fleeing or feared; hurt, you first heal in a healing zone in reach. ' +
    'A support that stays behind its kin is not held against, but right behind an ally who is fighting you wait rather than explore off. ' +
    'If it then goes out of sight, you walk on toward where you last saw it, ahead of rushing a caster, until you see that spot or a foe ' +
    'that is no caster, get there, or have a foe next to you. ' +
    'Never steps into a ground zone that hurts. ' +
    'Stops once you are next to it (the baseline then fights) and can’t be started with no ally ahead of you.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    if (fleeingNow(state, actor) || adjacentEnemies(state, actor).length > 0) return null;
    const front = frontOf(ctx);
    // Casters keep their distance and bolt from afar: rushing them is the baseline's job (`act.rush_caster`), not a chase to guard
    // the front. A walk already under way to a foe out of sight goes on past them (ETH-466).
    if (front === null || enemyKind(front.enemy).caster) return walkOn(ctx);
    const detail = `stepping up to take ${nameOf(front.enemy)} before ${nameOf(front.ally)} does`;
    const round = wayRound(ctx, front.enemy, detail);
    if (round !== null) return round;
    const paths = pathGridFor(ctx);
    const map = buildGoalMap(paths, [front.enemy.pos]);
    if (map.get(actor.pos.x, actor.pos.y) === UNREACHABLE) return null;
    const step = followMap(ctx, paths, map, detail);
    // Never push past an ally or queue behind one here (a swap loop with a Healer holding range), and never step into a
    // zone `act.leave_zone` would walk straight back out of (ETH-443): `act.hold_front` takes it from there.
    return step === null || step.request.id === 'swap' || step.request.id === 'wait' || zoneEntered(ctx, step.request) !== undefined ? null : step;
  },
  describe: () => 'step up to the front, ahead of an ally',
});

/**
 * True for a `support` monster, which stays behind its kin: there is no front to hold against it (ETH-421). `enemyKind`
 * alone misses one like the thurifer, whose censer is neither a bolt, a zone at range, a heal nor a buff.
 */
export function staysBack(enemy: Entity): boolean {
  return MONSTERS.has(enemy.def) && MONSTERS.get(enemy.def).role === 'support';
}

/**
 * The baseline half of Guard the front (ETH-421, `FRONT_BASELINE`), for an adventurer whose own rules guard the front:
 * with an ally in the way to the foe and no short way round, wait behind them rather than let a later rule walk off
 * (and Guard the front walk back). The ally ahead need not be fighting at this moment, so a foe that strikes and steps
 * back doesn't shake the Tank loose. A fleeing or feared ally in the way is traded places with where that is safe (`swapSafe`), so the Tank never shuts it in.
 * With a damaging zone as the next tile instead of an ally, it waits short of it, against a support too: Guard the front
 * won't step in, and a later rule would walk off (ETH-443). That wait also serves an ally already in a fight no farther
 * from the foe than the actor, however far from the foe that is (ETH-468).
 */
export const ACT_HOLD_FRONT = defineRuleAction({
  id: 'act.hold_front',
  name: 'Hold behind the front',
  description:
    'For an adventurer that guards the front: with an ally in the way to the enemy and no short way round that keeps it in view, ' +
    `wait behind them while an ally is within ${GUARD_HOLD_REACH} tiles of it. If the one in the way is fleeing or feared, trade places and take the front, ` +
    'unless that puts either of you on a fire vent, a known trap or a ground zone that hurts. That swap comes before rushing a caster. ' +
    'Not when the nearest enemy is a caster, and no ally is held behind against a support that stays behind its kin. Also waits short of a ground zone ' +
    'on the way that hurts, with an ally that near the enemy, or one already in a fight and no farther from it than you.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    const guard = actor.ai.rules.find((r) => r.enabled && r.action.id === ACT_GUARD_FRONT.id);
    if (guard === undefined || actor.actor.faction !== 'party' || fleeingNow(state, actor) || adjacentEnemies(state, actor).length > 0) return null;
    const enemy = visibleThreats(state, actor)[0];
    if (enemy === undefined || enemyKind(enemy).caster) return null;
    const mine = distance(actor.pos, enemy.pos);
    const ahead = frontAllies(ctx, enemy)
      .filter((a) => distance(a.pos, enemy.pos) < mine && distance(a.pos, enemy.pos) <= GUARD_HOLD_REACH)
      .sort((a, b) => distance(a.pos, enemy.pos) - distance(b.pos, enemy.pos) || a.id - b.id);
    // One fighting farther from the foe than that, but no farther than the actor: enough to wait short of a zone for, not to
    // hold behind. No farther, not only nearer: the tile short of the zone can be level with the ally, and Guard the front,
    // which wants one nearer, then walks up to it from one tile back (ETH-468).
    const front = frontAllies(ctx, enemy).find((a) => distance(a.pos, enemy.pos) <= mine && adjacentEnemies(state, a).length > 0);
    if (ahead.length === 0 && front === undefined) return null;
    const paths = pathGridFor(ctx);
    const dir = stepToward(paths, buildGoalMap(paths, [enemy.pos]), actor.pos);
    if (dir === null) return null;
    const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
    const inWay = blockerAt(state, actor, actor.floor, to) as ActorEntity | undefined;
    const credit = guard.option === undefined ? {} : { option: guard.option };
    if (inWay?.actor.faction !== 'party') {
      const zone = damagingZoneAt(state, actor, to);
      if (zone === undefined || wayRound(ctx, enemy, '') !== null) return null;
      const waiting = front === undefined ? ahead : [...ahead, front];
      const waitOn = waiting.find((a) => fightAhead(state, a) !== null) ?? (waiting[0] as ActorEntity);
      return { request: { id: 'wait' }, detail: `holding short of ${zone.name}`, waitingFor: waitOn.id, ...credit };
    }
    if (ahead.length === 0 || staysBack(enemy) || wayRound(ctx, enemy, '') !== null) return null;
    const swap: ActionRequest = { id: 'swap', dir };
    if (needsRelief(state, inWay) && swapSafe(state, actor, inWay, actor.pos, to) && validateAction(state, actor, swap) === null) {
      return { request: swap, detail: `taking ${nameOf(inWay)}'s place at the front`, goal: to, ...credit };
    }
    // Wait on whoever leads to the fight, so stuck detection sees one is on: the ally in the way, else one at the front.
    // With nobody fighting, the hold counts toward stuck like any other.
    const waitOn = [inWay, ...ahead].find((a) => fightAhead(state, a) !== null) ?? inWay;
    return { request: { id: 'wait' }, detail: `no room to pass ${nameOf(inWay)}: holding behind`, waitingFor: waitOn.id, ...credit };
  },
  describe: () => 'hold behind an ally I can’t get past',
});

/** Its row, evaluated just before `act.hold_position` and indexed past the other extra baseline rules (`ai/engine.ts`). */
export const FRONT_BASELINE: readonly [Rule] = [{ condition: { id: 'cond.always' }, action: { id: ACT_HOLD_FRONT.id }, enabled: true }];

/**
 * Healer: use the best source of a tag on the most hurt ally in sight. Only class abilities reach an
 * ally (ETH-037); with none that fits, it says so and the next rule carries on.
 */
export const ACT_TEND_ALLY = defineRuleAction({
  id: 'act.tend_ally',
  name: 'Tend an ally',
  description:
    'Use the best ability you have with an ability tag, such as healing, on the most hurt ally in sight. Needs an ability that can reach ' +
    'another adventurer; with none, the log says so and the adventurer carries on as normal.',
  parse: parseTag,
  resolve(ctx, { tag }): ResolveResult {
    const { state, actor } = ctx;
    if (tag === 'heal') {
      for (const fallen of fallenAlliesOnFloor(state, actor)) {
        const source = sourcesByTag(ctx, tag, fallen).find((s) => s.kind === 'ability');
        if (source !== undefined) return { request: requestOf(source), detail: `using ${source.reason}, on ${nameOf(fallen)}`, goal: { x: fallen.pos.x, y: fallen.pos.y } };
      }
    }
    const hurtIds = new Set(visibleAllies(state, actor).filter((a) => hpPercent(state, a) < 100).map((a) => a.id));
    if (hurtIds.size === 0) return null;
    const best = chooseBest(
      ctx,
      candidatesOf(ctx, tag).filter((c) => c.affected.some((m) => hurtIds.has(m.id))),
      false,
    );
    if (best === null) return { skipped: `no ${ABILITY_TAG_INFO[tag].label.toLowerCase()} that reaches allies, carrying on as normal` };
    const target = best.primary ?? best.affected.find((m) => hurtIds.has(m.id)) ?? (best.affected[0] as ActorEntity);
    const goal = best.pos ?? { x: target.pos.x, y: target.pos.y };
    const request: ActionRequest = {
      id: 'cast',
      ability: best.def.id,
      ...(best.primary === undefined ? {} : { target: best.primary.id }),
      ...(best.pos === undefined ? {} : { pos: { x: best.pos.x, y: best.pos.y } }),
    };
    return { request, detail: `using ${candidateText(best, tag)}, on ${nameOf(target)}`, goal };
  },
  describe: ({ tag }) => `use the best ${ABILITY_TAG_INFO[tag].label.toLowerCase()} on a hurt ally`,
});

/** Scout: step away from threats that are not yet next to the actor. */
export const ACT_AVOID_FIGHT = defineRuleAction({
  id: 'act.avoid_fight',
  name: 'Avoid the fight',
  description:
    `Walk away from enemies that will hurt the party and are within ${SCOUT_AVOID_RANGE} tiles but not yet next to you, toward open ground. ` +
    'Only while an ally nearer the enemy is already fighting, to take the fight. Does nothing alone, once an enemy is next to you, or when there is no ' +
    'step that leaves them all farther away. An adventurer with an ability that fits right now uses it instead.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party' || adjacentEnemies(state, actor).length > 0 || fleeingNow(state, actor)) return null;
    // An ability that fits right now comes before backing away (ETH-213). A shot does not: a Scout with a sling still slips away.
    if (canCastNow(ctx)) return null;
    // Only when someone else is nearer the enemy to take the fight: a Scout on its own would just
    // be walked back to the foe by exploring, so it plays as normal (and a pack of foes is not avoided).
    const front = frontOf(ctx);
    if (front === null) return null;
    const threats = visibleThreats(state, actor).filter((e) => distance(e.pos, actor.pos) <= SCOUT_AVOID_RANGE);
    const nearest = threats[0];
    if (nearest === undefined) return null;
    const paths = trapsClosed(pathGridFor(ctx));
    const flee = buildThreatFleeMap(paths, threats.map((e) => e.pos));
    const dir = stepToward(paths, flee, actor.pos);
    if (dir === null) return null;
    const to = { x: actor.pos.x + dir.x, y: actor.pos.y + dir.y };
    if (blockerAt(state, actor, actor.floor, to) !== undefined) return null;
    if (Math.min(...threats.map((e) => distance(e.pos, to))) <= distance(nearest.pos, actor.pos)) return null;
    return { request: { id: 'move', dir }, detail: `slipping away from ${nameOf(nearest)}`, goal: to };
  },
  describe: () => 'back away from enemies that are not yet next to me',
});

/** Params of `act.scout_ahead`: how many times the formation's leash it may range (default `SCOUT_LEASH_FACTOR`). */
export interface ScoutAheadParams {
  factor: number;
}

const parseScoutAhead: ParamParser<ScoutAheadParams> = (raw) => {
  if (raw === undefined || raw === null) return { factor: SCOUT_LEASH_FACTOR };
  if (typeof raw !== 'object' || Array.isArray(raw)) return 'Params must be an object with "factor"';
  const { factor, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (factor === undefined) return { factor: SCOUT_LEASH_FACTOR };
  if (typeof factor !== 'number' || !Number.isInteger(factor) || factor < 1 || factor > SCOUT_MAX_LEASH_FACTOR) return `"factor" must be a whole number from 1 to ${SCOUT_MAX_LEASH_FACTOR}`;
  return { factor };
};

/** Scout: keep exploring instead of regrouping, within `factor` (default `SCOUT_LEASH_FACTOR`) times the formation's leash. */
export const ACT_SCOUT_AHEAD = defineRuleAction({
  id: 'act.scout_ahead',
  name: 'Scout ahead',
  description:
    `Keep exploring when the party has fallen behind, up to ${SCOUT_LEASH_FACTOR} times the formation’s leash from its lead (a role may allow more). ` +
    `Not with an enemy in sight, below ${SCOUT_MIN_HP_PERCENT}% HP, or once the party is heading out or the floor has been overstayed.`,
  parse: parseScoutAhead,
  resolve(ctx, { factor }): Resolved | null {
    const { state, actor } = ctx;
    const lead = partyLead(state, actor.floor);
    if (lead === null || lead.id === actor.id) return null;
    if (visibleEnemies(state, actor).length > 0 || hpPercent(state, actor) < SCOUT_MIN_HP_PERCENT) return null;
    // The formation leash as the stance scales it (ETH-151): a Cautious scout ranges less far.
    const leash = partyCohesionOf(actor).leash;
    const gap = distance(lead.pos, actor.pos);
    if (gap > factor * leash) return null;
    // Errands the baseline puts first (heading out, a floor overstayed) still come first.
    for (const id of ['cond.heading_out', 'cond.floor_overstayed']) if (CONDITIONS.get(id).evaluate(ctx, undefined).ok) return null;
    if (hasReviveWork(ctx) || isRallying(actor)) return null;
    const explore = RULE_ACTIONS.get('act.explore').resolve(ctx, undefined);
    if (explore === null || !('request' in explore)) return null;
    return { ...explore, detail: `ranging ahead, ${gap} tiles from ${nameOf(lead)}; ${explore.detail}` };
  },
  describe: ({ factor }) => (factor === SCOUT_LEASH_FACTOR ? 'keep exploring ahead of the party' : `keep exploring up to ${factor} times the leash ahead of the party`),
});

/**
 * The range options' baseline rule (`cond.enemy_visible`, before `act.attack_adjacent`): keep the
 * preferred engagement distance (`engageDistance`) while an ally holds the front. At engage 1
 * (Front line, the default) it is always `null`, so the baseline plays as it always has, and so is
 * it with nobody up front: a lone adventurer fights up close whatever its range.
 */
export const ACT_HOLD_RANGE = defineRuleAction({
  id: 'act.hold_range',
  name: 'Hold range',
  description:
    'Keep your range option’s distance from the enemy while an ally is fighting up front: step back when closer, wait when at ' +
    'the distance. Keep away also steps back from an enemy an ally is already fighting. With no ally at the front, or at Front line, ' +
    'it does nothing and you fight up close. An ability that fits right now (a heal, a spell) comes first, and a shot comes before waiting.',
  idle: true,
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party') return null;
    const engage = engageDistance(ctx);
    if (engage <= 1 || fleeingNow(state, actor)) return null;
    const enemies = visibleThreats(state, actor);
    const nearest = enemies[0];
    if (nearest === undefined) return null;
    // An ability that fits right now (a heal, a spell) comes before stepping back or waiting, as for `act.hang_back` (ETH-213).
    if (canCastNow(ctx)) return null;
    const allies = visibleAllies(state, actor);
    const fighters = (e: ActorEntity) => allies.filter((a) => distance(a.pos, e.pos) <= 1);
    const next = adjacentEnemies(state, actor);
    const range = tacticsOf(ctx).range.name;
    if (next.length > 0) {
      // Only Keep away leaves a melee, and only one somebody else is already in.
      if (engage < 6 || !next.every((e) => fighters(e).length > 0)) return null;
      const step = stepAway(ctx, enemies, 2);
      if (step === null) return null;
      return { request: { id: 'move', dir: step.dir }, detail: `${range}: leaving ${nameOf(next[0] as ActorEntity)} to ${nameOf(fighters(next[0] as ActorEntity)[0] as ActorEntity)}`, goal: step.to };
    }
    const here = distance(nearest.pos, actor.pos);
    const front = allies
      .filter((a) => adjacentEnemies(state, a).length > 0 && distance(a.pos, actor.pos) <= HOLD_RANGE_REACH)
      .sort((a, b) => distance(a.pos, nearest.pos) - distance(b.pos, nearest.pos) || a.id - b.id)[0];
    if (front === undefined) return null;
    if (here < engage) {
      const step = stepAway(ctx, enemies, Math.min(engage, here + 1));
      if (step === null || step.gap <= here) return null;
      return { request: { id: 'move', dir: step.dir }, detail: `${range}: backing off to ${engage} tiles from ${nameOf(nearest)}, behind ${nameOf(front)}`, goal: step.to };
    }
    // With a ranged weapon and a target in the line of fire, `act.shoot` (next in the baseline) takes the turn instead of waiting.
    // (After the step-back branches above: a bowman backs off before it shoots when a tile is free.)
    if (canShootNow(ctx)) return null;
    return { request: { id: 'wait' }, detail: `${range}: holding ${here} tiles from ${nameOf(nearest)}, behind ${nameOf(front)}` };
  },
  describe: () => 'hold my preferred distance behind the ally at the front',
});

/** The tactics roles' conditions, in registration order. */
export const TACTIC_ROLE_CONDITIONS: readonly ConditionDef[] = [COND_ALLY_AHEAD];

/** The tactics roles' rule actions, in registration order. */
export const TACTIC_ROLE_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_GUARD_FRONT, ACT_TEND_ALLY, ACT_AVOID_FIGHT, ACT_SCOUT_AHEAD, ACT_HOLD_RANGE, ACT_HOLD_FRONT];

// The way past an ally, as `frontFirst.ts` reads it (ETH-445).
export { wayRound };
