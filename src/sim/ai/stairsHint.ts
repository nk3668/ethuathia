/**
 * Exploring toward stairs that are known but cannot be walked to yet (ETH-201, Lay of the Land): the
 * talent shows the party a lone stairs tile, which is not joined to the ground the party has seen, so
 * neither `act.descend` nor the Delve stance can path to it. Until it is joined, exploration heads for
 * the frontier tile nearest the stairs (in a straight line) instead of the nearest one.
 *
 * Only a party with a living holder of the talent does any work, and only while the stairs down are
 * known and unreachable, so no run without the talent changes.
 */
import type { Pos } from '../../core';
import { TALENT_OUTRIDER_LAY_OF_THE_LAND } from '../../content';
import { headingOut, knownStairs } from '../floors/rules';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import type { PathGrid } from '../goalMap';
import { distance } from '../combat/rules';
import type { AiCtx } from './types';

/** True if a living party member holds Lay of the Land. */
function partyHasHunch(ctx: AiCtx): boolean {
  const { state } = ctx;
  return state.party.some((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && (e.adventurer?.talents?.[TALENT_OUTRIDER_LAY_OF_THE_LAND.id] ?? 0) > 0;
  });
}

/**
 * `goals` narrowed to the frontier tiles nearest the known stairs down when the party has the hunch
 * and the stairs cannot be reached yet, else `goals` unchanged.
 */
export function hintedGoals(ctx: AiCtx, paths: PathGrid, goals: readonly Pos[]): readonly Pos[] {
  if (goals.length < 2 || !partyHasHunch(ctx) || headingOut(ctx.state)) return goals;
  const stairs = knownStairs(ctx.state, ctx.actor.floor, 'down');
  if (stairs === null) return goals;
  if (buildGoalMap(paths, [stairs]).get(ctx.actor.pos.x, ctx.actor.pos.y) !== UNREACHABLE) return goals;
  const best = Math.min(...goals.map((g) => distance(g, stairs)));
  return goals.filter((g) => distance(g, stairs) === best);
}
