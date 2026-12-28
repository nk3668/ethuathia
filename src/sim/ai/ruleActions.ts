/**
 * The core rule actions: the "then" half of a rule (docs/ARCHITECTURE.md §4). Each is a
 * `RuleActionDef`; rules name them by id. `domains.ts` registers `CORE_RULE_ACTIONS` and every
 * domain's `ruleActions` in `RULE_ACTIONS`. A rule action turns the situation into one
 * `ActionRequest` for this turn, or `null` when it can't be done right now, in which case the
 * engine moves on to the next rule.
 *
 * The baseline behaviors are ordinary entries here, so the Library can hand any of them to the
 * player's own rules.
 */
import type { Pos } from '../../core';
import { buildGoalMap, buildThreatFleeMap, trapsClosed, UNREACHABLE, turnsTo } from '../goalMap';
import { avoidThreats } from '../combat/threat';
import { zoneHold } from '../combat/zoneHold';
import { pursuitYieldsToFloorNet } from '../floors/rules';
import { aiPathGrid, followMap, frontierSkirting } from './navigate';
import { stanceOf } from './stanceParams';
import { exploreYieldsToStairs } from './stanceRules';
import { optionName } from './tactics';
import { hintedGoals } from './stairsHint';
import { defineRuleAction, noParams } from './types';
import type { AiCtx, RuleActionDef } from './types';

/**
 * If `ctx.actor` is in the party and the floor's lead is currently exploring a frontier tile that
 * is still in `goals`, both the lead and its followers stay committed to that goal so adjacent
 * ally costs can't flip the lead between opposite branches and followers explore one corridor
 * together (ETH-145).
 */
function sharedExploreGoal(ctx: AiCtx, goals: readonly Pos[]): Pos[] | null {
  if (ctx.actor.actor.faction !== 'party') return null;
  const lead = ctx.state.party
    .map((id) => ctx.state.entities[id])
    .find((e) => e?.actor !== undefined && e.actor.hp > 0 && e.floor === ctx.actor.floor);
  if (lead === undefined) return null;
  const intent = lead.ai?.memory.intent;
  const goal = intent?.action === 'act.explore' ? intent.goal : undefined;
  if (goal === undefined) return null;
  return goals.some((g) => g.x === goal.x && g.y === goal.y) ? [goal] : null;
}

/**
 * Walk toward the nearest ground the party hasn't seen, opening doors on the way. Frontier-based
 * (CLAUDE.md §5.3): the goals are the known tiles next to unseen ones, so explored dead ends are
 * never goals and never on the way to one, and it can't be done once nothing reachable is left.
 */
export const ACT_EXPLORE = defineRuleAction({
  id: 'act.explore',
  name: 'Explore',
  description:
    'Head for the nearest place the party hasn’t seen yet, opening doors on the way. Only ground the party ' +
    'knows is walked on (a survey’s map of a floor counts for the walk, never as seen), explored dead ends are never visited again, and nothing happens once every place ' +
    'the adventurer can reach has been seen. It also stands aside when a stance that heads down has seen enough and only a threat ' +
    'in sight holds it back: the adventurer makes for the stairs instead, unless it is wounded with no healing and steering clear of that threat (walking back to the party\u2019s lead stands aside with it). It never steps into a damaging ground zone (a Thornseed patch) that it can see: it waits next to it until the zone fades (after 12 waits on the same zone it walks through it).',
  parse: noParams,
  resolve(ctx) {
    const paths = aiPathGrid(ctx);
    // Wounded with no healing: steer clear of where the last threat was seen (ETH-148).
    const avoiding = avoidThreats(ctx, paths);
    const { tiles: frontierGoals, skirted, byPlayer } = frontierSkirting(ctx, paths);
    if (frontierGoals.length === 0) return skirted === null ? null : { skipped: byPlayer === true ? skirted : `${optionName(stanceOf(ctx.actor))}: ${skirted}` };
    // A stance that has seen enough of the floor doesn't wander off from a threat only to head back (ETH-382).
    const yielding = exploreYieldsToStairs(ctx);
    if (yielding !== null) return { skipped: yielding };
    // Lay of the Land (ETH-201): stairs known but not yet reachable pull exploration toward them.
    const goals = hintedGoals(ctx, paths, frontierGoals);
    const shared = sharedExploreGoal(ctx, goals);
    let map = buildGoalMap(paths, shared ?? goals);
    let cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
    if (cost === UNREACHABLE && shared !== null) {
      map = buildGoalMap(paths, goals);
      cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
    }
    if (cost === UNREACHABLE && goals !== frontierGoals) {
      map = buildGoalMap(paths, frontierGoals);
      cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
    }
    if (cost === UNREACHABLE) return null;
    const away = turnsTo(paths, map, ctx.actor.pos, cost);
    const walk = followMap(ctx, paths, map, `heading for unexplored ground ${away} ${away === 1 ? 'turn' : 'turns'} away`);
    // Never step into a live damaging zone: wait next to it until it fades (ETH-328).
    const step = zoneHold(ctx, walk) ?? walk;
    // A stance steering around a cache takes the credit (ETH-045): its name leads the trace and its hit count goes up.
    const stanceCredit = byPlayer === true ? {} : { option: ctx.actor.ai.tactics?.stance };
    const credited = step === null || skirted === null ? step : { ...step, ...stanceCredit, detail: `${skirted}; ${step.detail}` };
    return credited === null || avoiding === null ? credited : { ...credited, skipped: avoiding };
  },
  describe: () => 'explore the nearest unexplored ground',
});

/**
 * Get away from the spot where the actor last got stuck, using a flee map so it heads for open
 * ground rather than into a corner. Gives other actors in the way room to pass, and gives the
 * dropped goal a fresh start when it is picked up again.
 */
export const ACT_BACK_OFF = defineRuleAction({
  id: 'act.back_off',
  name: 'Back off',
  description:
    'Move away from the spot where the adventurer last got stuck, toward open ground. Clears the way for ' +
    'whoever was blocking and lets the dropped goal start afresh. Skipped while the party is leaving a floor whose turn ' +
    'budget has run out, unless leaving the floor is what got stuck.',
  parse: noParams,
  resolve(ctx) {
    const dropped = ctx.actor.ai.memory.dropped;
    if (dropped === null || dropped.backedOff === true || dropped.floor !== ctx.actor.floor) return null;
    // This outranks the floor net, and backing away from a goal the net has replaced would undo each of its steps (ETH-407).
    if (dropped.action !== 'act.floor_net' && pursuitYieldsToFloorNet(ctx)) return null;
    // Whoever was in the way may still be: route around them, never through.
    const paths = trapsClosed(aiPathGrid(ctx, 'blocked'));
    const flee = buildThreatFleeMap(paths, [dropped.pos]);
    return followMap(ctx, paths, flee, `backing away from where I got stuck at (${dropped.pos.x}, ${dropped.pos.y})`);
  },
  describe: () => 'back away from where I got stuck',
});

/** Stand still. The baseline's last rule, so a decision always has an answer. */
export const ACT_WAIT = defineRuleAction({
  id: 'act.wait',
  name: 'Wait',
  description: 'Stand still for a turn. What an adventurer does when there is nothing else to do.',
  idle: true,
  parse: noParams,
  resolve: () => ({ request: { id: 'wait' }, detail: 'nothing else to do' }),
  describe: () => 'wait',
});

/** The core rule actions, in registration order. */
export const CORE_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_EXPLORE, ACT_BACK_OFF, ACT_WAIT];
