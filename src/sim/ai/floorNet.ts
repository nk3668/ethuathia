/**
 * The per-floor safety net (ETH-322). The turn cap (`cond.floor_overstayed`) sits below the flee, chase and errand rules, so a
 * rule that fires every turn without getting anywhere (a kiter that can't be caught, a zone, a fight that never ends) defeats it.
 * `checkFloorNet` keeps `AiMemory.floorNet`: the turn this visit to the floor began and the last turn the party made progress on it
 * (a kill, or new ground seen). Once the party has spent `FLOOR_NET_MARGIN` times the floor's budget on this visit and
 * `FLOOR_NET_IDLE_TURNS` turns have passed without progress (and nobody is hurt in a fight, `floorNetGrace`) it latches, if there is
 * a reachable way to the stairs, and says so once with a `floorBudgetSpent` event. `cond.floor_budget_spent -> act.floor_net` (a
 * baseline rule above flee) then takes the party to the stairs. It goes up while heading out, or when it calls off an extra-floor
 * push with no approved descent. The kill count is the run's total, so a kill anywhere counts as progress (accepted: the party is on one floor),
 * except a Short Leash hunter's (ETH-067, `progressKills`): packs never stop coming, so beating them gets the party nowhere.
 */
import type { Emit } from '../events';
import { explored } from '../perception';
import { floorNetBudget, floorNetGrace, floorNetWay, headingOut, FLOOR_NET_IDLE_TURNS, FLOOR_NET_MARGIN } from '../floors/rules';
import { extraFloorHeadHome, extraFloorNeedsSafetyReturn } from '../run/extraFloors';
import { progressKills } from '../run/trackers';
import type { AiCtx, AiMemory, RuleRef } from './types';

/** Updates the progress mark and latches the net; emits one `floorBudgetSpent` event each time it latches. */
export function checkFloorNet(ctx: AiCtx, emit: Emit, ruleIndex: () => number): void {
  const { state, actor } = ctx;
  const memory = actor.ai.memory;
  // `checkProgress` has just counted the floor's seen tiles for this decision (a scan of the floor): reuse it.
  const seen = memory.last !== null && memory.last.floor === actor.floor ? memory.last.seen : explored(state, actor.floor).seen;
  const kills = progressKills(state);
  let net = memory.floorNet;
  if (net === undefined || net.floor !== actor.floor) {
    net = { floor: actor.floor, arrived: state.turn, mark: state.turn, seen, kills };
    memory.floorNet = net;
    return;
  }
  if (seen !== net.seen || kills !== net.kills) {
    net.mark = state.turn;
    net.seen = seen;
    net.kills = kills;
  }
  // Latched going down and then the run turned home on this floor (or the other way round): look again for the new direction.
  if (net.latched === true && net.dir !== undefined && (net.dir === 'up') !== headingOut(state)) {
    delete net.latched;
    delete net.dir;
  }
  if (net.latched === true) return;
  const budget = floorNetBudget(state, actor);
  const turns = state.turn - net.arrived;
  const idle = state.turn - net.mark;
  if (turns < budget * FLOOR_NET_MARGIN || idle < FLOOR_NET_IDLE_TURNS || floorNetGrace(ctx, idle)) return;
  // Nothing reachable to head for (no known stairs, the bottom floor, Fall back going down): stay unlatched and say nothing.
  const turnHome = extraFloorNeedsSafetyReturn(state, actor);
  const way = floorNetWay(ctx, turnHome);
  if (way === null) return;
  if (turnHome) extraFloorHeadHome(state, actor.id);
  net.latched = true;
  net.dir = way;
  const rule: RuleRef = { set: 'baseline', index: ruleIndex() };
  const detail =
    `Floor turn budget spent: ${turns} turns on this visit (budget ${budget}) and no kill or new ground for ${idle} turns. ` +
    `Heading for the stairs ${way === 'up' ? 'up toward the exit' : 'down with the party'}; the baseline's running, chasing and errands are off until the next floor.`;
  emit({ type: 'floorBudgetSpent', actor: actor.id, rule, dir: way, turns, budget, idle, detail, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
}

/** What is wrong with `memory.floorNet` at `turn`, or null (the engine invariant). */
export function floorNetProblem(memory: AiMemory, turn: number, arrived: Readonly<Record<string, number>>): string | null {
  const net = memory.floorNet;
  if (net === undefined) return null;
  if (typeof net.floor !== 'string' || arrived[net.floor] === undefined) return 'has floorNet for a floor never reached';
  if (!Number.isSafeInteger(net.arrived) || net.arrived < 0 || net.arrived > turn || !Number.isSafeInteger(net.mark) || net.mark < net.arrived || net.mark > turn) return 'has invalid floorNet turns';
  if (!Number.isSafeInteger(net.seen) || net.seen < 0 || !Number.isSafeInteger(net.kills) || net.kills < 0) return 'has invalid floorNet counts';
  if (net.latched !== undefined && net.latched !== true) return 'has invalid floorNet.latched';
  if ((net.dir === undefined) !== (net.latched === undefined) || (net.dir !== undefined && net.dir !== 'down' && net.dir !== 'up')) return 'has invalid floorNet.dir';
  return null;
}
