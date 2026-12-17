/**
 * The per-floor safety net (ETH-322). The turn cap (`cond.floor_overstayed`) sits below the flee, chase and errand rules, so a
 * rule that fires every turn without getting anywhere (a kiter that can't be caught, a zone, a fight that never ends) defeats it.
 * `checkFloorNet` keeps `AiMemory.floorNet`: the last turn the party made progress on the floor (a kill, or new ground seen), and
 * once the party has spent `FLOOR_NET_MARGIN` times the floor's budget and `FLOOR_NET_IDLE_TURNS` turns have passed without progress
 * it latches and says so once with a `floorBudgetSpent` event. `cond.floor_budget_spent -> act.floor_net` (a baseline rule above
 * flee) then takes the party to the stairs. It never retreats the run: going up only happens when the party is already heading out.
 */
import type { Emit } from '../events';
import { explored } from '../perception';
import { knownStairs, turnsOnFloor, floorNetBudget, FLOOR_NET_IDLE_TURNS, FLOOR_NET_MARGIN, headingOut } from '../floors/rules';
import { stairsTarget } from '../floors/dungeon';
import { runKills } from '../run/trackers';
import type { AiCtx, AiMemory, RuleRef } from './types';

/** Updates the progress mark and latches the net; emits the one `floorBudgetSpent` event when it latches. */
export function checkFloorNet(ctx: AiCtx, emit: Emit, ruleIndex: () => number): void {
  const { state, actor } = ctx;
  const memory = actor.ai.memory;
  // `checkProgress` has just counted the floor's seen tiles for this decision (a scan of the floor): reuse it.
  const seen = memory.last !== null && memory.last.floor === actor.floor ? memory.last.seen : explored(state, actor.floor).seen;
  const kills = runKills(state);
  let net = memory.floorNet;
  if (net === undefined || net.floor !== actor.floor) {
    net = { floor: actor.floor, mark: state.turn, seen, kills };
    memory.floorNet = net;
    return;
  }
  if (seen !== net.seen || kills !== net.kills) {
    net.mark = state.turn;
    net.seen = seen;
    net.kills = kills;
  }
  if (net.latched === true) return;
  const budget = floorNetBudget(state, actor);
  const turns = turnsOnFloor(state, actor.floor);
  const idle = state.turn - net.mark;
  if (turns < budget * FLOOR_NET_MARGIN || idle < FLOOR_NET_IDLE_TURNS) return;
  // Nothing to head for (no known stairs, the bottom floor): leave it unlatched, so it says nothing until there is a way.
  const up = headingOut(state);
  const way = up ? knownStairs(state, actor.floor, 'up') !== null : stairsTarget(state, actor.floor, 'down') !== null && knownStairs(state, actor.floor, 'down') !== null;
  if (!way) return;
  net.latched = true;
  const rule: RuleRef = { set: 'baseline', index: ruleIndex() };
  const detail =
    `Floor turn budget spent: ${turns} turns here (budget ${budget}) and no kill or new ground for ${idle} turns. ` +
    `Heading for the stairs ${up ? 'up toward the exit' : 'down with the party'}; running, chasing and errands are off until the next floor.`;
  emit({ type: 'floorBudgetSpent', actor: actor.id, rule, dir: up ? 'up' : 'down', turns, budget, idle, detail, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/** What is wrong with `memory.floorNet` at `turn`, or null (the engine invariant). */
export function floorNetProblem(memory: AiMemory, turn: number): string | null {
  const net = memory.floorNet;
  if (net === undefined) return null;
  if (typeof net.floor !== 'string' || !Number.isSafeInteger(net.mark) || net.mark < 0 || net.mark > turn) return 'has invalid floorNet';
  if (!Number.isSafeInteger(net.seen) || net.seen < 0 || !Number.isSafeInteger(net.kills) || net.kills < 0) return 'has invalid floorNet counts';
  return null;
}
