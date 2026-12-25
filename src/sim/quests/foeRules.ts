/**
 * How the party goes after a slay contract's foe (ETH-026): once it has seen it, to where it can be
 * seen, else to its post. Until then the rule reads nothing about it: no hidden position, no floor.
 *
 * The baseline's row (`FOE_BASELINE`) is checked just above exploring, so survival, fighting, resting,
 * recovering, the floor's turn cap and net, errands and keeping together all come first. It gives up
 * once the floor's turn budget is spent, and nothing here ever turns the run back.
 */
import type { Pos } from '../../core';
import { MONSTERS } from '../../content';
import { hasReviveWork } from '../abilities/ai';
import { healBelowOf } from '../ai/habitParams';
import { aiPathGrid, followMap } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, Resolved, Rule } from '../ai/types';
import { isRallying } from '../combat/rally';
import { adjacentEnemies, hpPercent, visibleEnemies } from '../combat/rules';
import { carriesHealingPotion } from '../floors/fountains';
import { floorNetBudget, headingOut, partyLead, turnsOnFloor } from '../floors/rules';
import { floorSpan } from '../floors/stratum';
import { buildGoalMap, UNREACHABLE, turnsTo } from '../goalMap';
import { isOverloaded } from '../items/inventory';
import { HEAL_BELOW_PERCENT } from '../items/rules';
import { fieldOfView } from '../perception';
import { findFoe, wantedFoes } from './foe';

/** Below this share of its HP an adventurer doesn't go back for the foe. */
export const FOE_HUNT_MIN_HP_PERCENT = 50;

/** How near its post, in tiles, the party stops and waits for the foe to show. */
const POST_REACH = 2;

interface HuntGoal {
  name: string;
  goal: Pos;
  /** True when the party stands at the post with no foe in sight. */
  waiting: boolean;
}

/** Where `actor` would head for a foe it has seen on its own floor, or `null`: not seen, elsewhere, or out of reach. */
function huntGoal(ctx: AiCtx): HuntGoal | null {
  const { state, actor } = ctx;
  for (const { foe } of wantedFoes(state)) {
    const target = findFoe(state, foe);
    if (target?.monster?.sighted !== true || target.floor !== actor.floor) continue;
    const name = MONSTERS.get(foe.monster).name;
    const inSight = visibleEnemies(state, actor).some((e) => e.id === target.id);
    const goal = inSight ? target.pos : target.monster.post;
    if (goal === undefined) continue;
    const near = !inSight && Math.max(Math.abs(goal.x - actor.pos.x), Math.abs(goal.y - actor.pos.y)) <= POST_REACH;
    if (near && fieldOfView(state, actor).some((p) => p.x === goal.x && p.y === goal.y)) return { name, goal, waiting: true };
    if (buildGoalMap(aiPathGrid(ctx), [goal]).get(actor.pos.x, actor.pos.y) === UNREACHABLE) continue;
    return { name, goal, waiting: false };
  }
  return null;
}

/** True once the floor's turn budget is spent: the party gives the foe up and moves on. */
const gaveUp = ({ state, actor }: AiCtx): boolean => turnsOnFloor(state, actor.floor) >= floorNetBudget(state, actor);

/** True when something comes first that a higher baseline row doesn't already cover for every adventurer. */
function yields(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  if (headingOut(state) || actor.ai.memory.fleeing !== null || adjacentEnemies(state, actor).length > 0) return true;
  const hp = hpPercent(state, actor);
  if (hp < FOE_HUNT_MIN_HP_PERCENT || (hp < healBelowOf(actor, HEAL_BELOW_PERCENT) && carriesHealingPotion(state, actor))) return true;
  if (isOverloaded(state, actor) || hasReviveWork(ctx) || isRallying(actor)) return true;
  // The player leads: followers stay with the adventurer under control.
  const lead = partyLead(state, actor.floor);
  return lead !== null && lead.id !== actor.id && lead.ai?.possessed === true;
}

/**
 * True while a slay contract keeps the party from heading down early (ETH-026, `cond.delve_ready`): until its foe
 * is seen, on the floors of its stratum above the last; once seen, on the foe's own floor. That holds too while the
 * party's map doesn't yet lead to the post, so it explores its way there.
 */
export function foeHoldsFloor(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  const wanted = wantedFoes(state);
  if (wanted.length === 0 || gaveUp(ctx)) return false;
  const span = floorSpan(state, actor.floor);
  const depth = state.dungeon.nodes[actor.floor]?.depth ?? 0;
  return wanted.some(({ foe }) => {
    const target = findFoe(state, foe);
    if (target?.monster?.sighted === true) return target.floor === actor.floor;
    return span?.stratum === foe.stratum && depth < span.to;
  });
}

/** True when a slay contract's foe has been seen on this floor and nothing more urgent stands in the way. */
export const COND_FOE_SIGHTED = defineCondition({
  id: 'cond.contract_foe_sighted',
  name: 'Contract foe seen',
  description:
    'True when a slay contract’s foe has been seen on this floor and can be reached, and the adventurer is not running away, ' +
    `below ${FOE_HUNT_MIN_HP_PERCENT}% HP or in need of healing, overloaded, reviving or rallying, nor is the party heading out. ` +
    'False once the floor’s turn budget is spent.',
  parse: noParams,
  evaluate(ctx) {
    if (wantedFoes(ctx.state).length === 0 || gaveUp(ctx) || yields(ctx)) return { ok: false, detail: '' };
    const hunt = huntGoal(ctx);
    return hunt === null ? { ok: false, detail: '' } : { ok: true, detail: `${hunt.name} has been seen on this floor` };
  },
  describe: () => 'a contract foe has been seen',
});

const turns = (n: number) => `${n} ${n === 1 ? 'turn' : 'turns'}`;

/** Walk to the foe where it can be seen, else to its post, and wait there. */
export const ACT_HUNT_FOE = defineRuleAction({
  id: 'act.hunt_contract_foe',
  name: 'Hunt the contract foe',
  description:
    'Go after a slay contract’s foe once it has been seen: walk to it while it is in sight, else to the post it keeps, and wait there for it to show.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const hunt = huntGoal(ctx);
    if (hunt === null) return null;
    if (hunt.waiting) return { request: { id: 'wait' }, detail: `waiting at ${hunt.name}’s post for it to show`, goal: hunt.goal };
    const paths = aiPathGrid(ctx);
    const map = buildGoalMap(paths, [hunt.goal]);
    const cost = map.get(ctx.actor.pos.x, ctx.actor.pos.y);
    return followMap(ctx, paths, map, `going for ${hunt.name}, ${turns(turnsTo(paths, map, ctx.actor.pos, cost))} away`);
  },
  describe: () => 'hunt the contract foe',
});

/** The baseline's row. `ai/engine.ts` checks it just above exploring and indexes it past the rest. */
export const FOE_BASELINE: readonly [Rule] = [{ condition: { id: COND_FOE_SIGHTED.id }, action: { id: ACT_HUNT_FOE.id }, enabled: true }];
