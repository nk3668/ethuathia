/**
 * What gives way to a Tank's place at the front (ETH-445). `act.hold_front` sits low in the baseline, so a rule above
 * it could walk a blocked Tank off, only for Guard the front to walk it back. For an adventurer that guards the front:
 *
 * - blocked behind an ally and hurt, it goes to a healing zone in reach and stays (`healFirst`);
 * - else, where it would hold behind an ally, the hold wins over a zone that doesn't heal and over a zone's owner;
 * - where the hold would trade places with an ally to relieve them, it wins over rushing a caster too (ETH-426).
 *
 * Taking the place of a fleeing or feared ally under threat (`relieves`) comes before healing. A dropped goal gives
 * way to nothing. `act.ambush` needs no row here: its condition is false with an enemy in sight, and the hold needs one.
 */
import type { Pos } from '../../core';
import { validateAction } from '../actions';
import type { AiCtx, Resolved, ResolveResult } from '../ai/types';
import { getEntity, isStanding } from '../entities';
import { buildGoalMap, pathAlong } from '../goalMap';
import type { ActorEntity } from '../state';
import { enemyKind } from './focus';
import { ACT_RUSH_CASTER } from './roles';
import { adjacentEnemies, distance, fleeingNow, hpPercent, pathGridFor } from './rules';
import { ACT_GUARD_FRONT, ACT_HOLD_FRONT, relieves, wayRound } from './tacticRoles';
import { visibleThreats } from './threat';
import { HELPFUL_ZONE_HP_PERCENT, seekHelpfulZone } from './zoneAi';

/** Whether stuck detection is skipping the baseline rule with this action. */
function isOff({ state, actor }: AiCtx, action: string): boolean {
  const dropped = actor.ai.memory.dropped;
  return dropped !== null && state.turn < dropped.until && dropped.rule.set === 'baseline' && dropped.action === action;
}

/** The party member on the way to the nearest threat with no short way round, its tile, and the one it would be passed from. */
function inTheWay(ctx: AiCtx): { ally: ActorEntity; from: Pos; to: Pos } | null {
  const { state, actor } = ctx;
  const enemy = visibleThreats(state, actor)[0];
  if (enemy === undefined || enemyKind(enemy).caster || adjacentEnemies(state, actor).length > 0) return null;
  const paths = pathGridFor(ctx);
  const members = state.party.map((id) => getEntity(state, id) as ActorEntity).filter((a) => a.id !== actor.id && a.floor === actor.floor && isStanding(a));
  let from = actor.pos;
  for (const to of pathAlong(paths, buildGoalMap(paths, [enemy.pos]), actor.pos)) {
    const ally = members.find((a) => a.pos.x === to.x && a.pos.y === to.y);
    if (ally !== undefined) return wayRound(ctx, enemy, '') === null ? { ally, from, to } : null;
    if (distance(to, enemy.pos) <= 1) return null;
    from = to;
  }
  return null;
}

/** The step into a healing zone, or the wait in one, that a hurt and blocked Tank takes before holding. */
function healFirst(ctx: AiCtx): Resolved | null {
  const { state, actor } = ctx;
  if (hpPercent(state, actor) >= HELPFUL_ZONE_HP_PERCENT || isOff(ctx, 'act.seek_helpful_zone')) return null;
  const blocked = inTheWay(ctx);
  if (blocked === null) return null;
  if (relieves(state, actor, blocked.ally, blocked.from, blocked.to)) return null;
  const step = seekHelpfulZone(ctx, true);
  // A walk held up is no way to the zone: only the wait inside it is.
  if (step === null || (step.request.id === 'wait' && step.idle !== true) || validateAction(state, actor, step.request) !== null) return null;
  return step;
}

/** What the rule action `action` resolves to once a Tank's place at the front is counted: `resolved` for everyone else. */
export function frontFirst(ctx: AiCtx, action: string, resolved: ResolveResult | null): ResolveResult | null {
  const seeking = action === 'act.seek_helpful_zone';
  const rushing = action === ACT_RUSH_CASTER.id;
  if (!seeking && (resolved === null || (!rushing && action !== ACT_GUARD_FRONT.id && action !== 'act.hunt_zone_owner'))) return resolved;
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || !actor.ai.rules.some((r) => r.enabled && r.action.id === ACT_GUARD_FRONT.id) || fleeingNow(state, actor)) return resolved;
  if (action === ACT_GUARD_FRONT.id) return healFirst(ctx) === null ? resolved : null;
  const hold = isOff(ctx, ACT_HOLD_FRONT.id) ? null : ACT_HOLD_FRONT.resolve(ctx, undefined);
  const relieving = hold !== null && 'request' in hold && hold.request.id === 'swap';
  // A hold that only waits leaves Rush the caster be.
  if (rushing) return relieving ? null : resolved;
  if (seeking) {
    // Relief comes first: the hold's swap takes the turn, healing zone or not.
    if (relieving) return null;
    return healFirst(ctx) ?? (hold === null ? resolved : null);
  }
  return hold === null && healFirst(ctx) === null ? resolved : null;
}
