/**
 * What gives way to a Tank's place at the front (ETH-445). `act.hold_front` sits low in the baseline, so a rule above
 * it could walk a blocked Tank off, only for Guard the front to walk it back. For an adventurer that guards the front:
 *
 * - blocked behind an ally and hurt, it goes to a healing zone in reach and stays (`healFirst`);
 * - else, where it would hold behind an ally, the hold wins over a zone that doesn't heal and over a zone's owner;
 * - with an ally in the way to a support that stays back, which nothing holds against, such a zone is left alone too,
 *   or Guard the front would walk the Tank back from it (ETH-467);
 * - right behind an ally who is fighting, facing such a support, it waits rather than explore off (`behindFighter`,
 *   ETH-467): a narrow exception to not holding against one, over as soon as the ally stops fighting;
 * - where the hold would trade places with the ally, it wins over rushing a caster too (ETH-426).
 *
 * Taking the place of a fleeing or feared ally comes before healing. A dropped goal gives way to nothing. `act.ambush`
 * needs no row here: its condition is false with an enemy in sight, and the hold needs one.
 */
import type { Pos } from '../../core';
import { validateAction } from '../actions';
import type { AiCtx, Resolved, ResolveResult } from '../ai/types';
import { getEntity, isStanding } from '../entities';
import { fightAhead, nameOf } from '../ai/navigate';
import { buildGoalMap, pathAlong } from '../goalMap';
import type { ActorEntity } from '../state';
import { enemyKind } from './focus';
import { adjacentEnemies, distance, fleeingNow, hpPercent, pathGridFor } from './rules';
import { ACT_GUARD_FRONT, ACT_HOLD_FRONT, needsRelief, staysBack, swapSafe, wayRound } from './tacticRoles';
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

/** Whether an ally is in the way to a nearest threat that stays behind its kin (`staysBack`). */
function behindSupport(ctx: AiCtx): boolean {
  const enemy = visibleThreats(ctx.state, ctx.actor)[0];
  return enemy !== undefined && staysBack(enemy) && inTheWay(ctx) !== null;
}

/** The wait of a Tank right behind an ally who is fighting, against a support that stays back (ETH-467). */
function behindFighter(ctx: AiCtx): Resolved | null {
  const { state, actor } = ctx;
  if (!behindSupport(ctx)) return null;
  const blocked = inTheWay(ctx);
  if (blocked === null || blocked.from !== actor.pos || fightAhead(state, blocked.ally) === null) return null;
  const option = actor.ai.rules.find((r) => r.enabled && r.action.id === ACT_GUARD_FRONT.id)?.option;
  return {
    request: { id: 'wait' },
    detail: `no room to pass ${nameOf(blocked.ally)}: waiting while they fight`,
    waitingFor: blocked.ally.id,
    ...(option === undefined ? {} : { option }),
  };
}

/** The step into a healing zone, or the wait in one, that a hurt and blocked Tank takes before holding. */
function healFirst(ctx: AiCtx): Resolved | null {
  const { state, actor } = ctx;
  if (hpPercent(state, actor) >= HELPFUL_ZONE_HP_PERCENT || isOff(ctx, 'act.seek_helpful_zone')) return null;
  const blocked = inTheWay(ctx);
  if (blocked === null) return null;
  if (needsRelief(state, blocked.ally) && swapSafe(state, actor, blocked.ally, blocked.from, blocked.to)) return null;
  const step = seekHelpfulZone(ctx, true);
  // A walk held up is no way to the zone: only the wait inside it is.
  if (step === null || (step.request.id === 'wait' && step.idle !== true) || validateAction(state, actor, step.request) !== null) return null;
  return step;
}

/** What the rule action `action` resolves to once a Tank's place at the front is counted: `resolved` for everyone else. */
export function frontFirst(ctx: AiCtx, action: string, resolved: ResolveResult | null): ResolveResult | null {
  const seeking = action === 'act.seek_helpful_zone';
  const rushing = action === 'act.rush_caster';
  const exploring = action === 'act.explore';
  if (!seeking && (resolved === null || (!rushing && !exploring && action !== ACT_GUARD_FRONT.id && action !== 'act.hunt_zone_owner'))) return resolved;
  const { state, actor } = ctx;
  if (actor.actor.faction !== 'party' || !actor.ai.rules.some((r) => r.enabled && r.action.id === ACT_GUARD_FRONT.id) || fleeingNow(state, actor)) return resolved;
  if (action === ACT_GUARD_FRONT.id) return healFirst(ctx) === null ? resolved : null;
  if (exploring) return behindFighter(ctx) ?? resolved;
  const hold = isOff(ctx, ACT_HOLD_FRONT.id) ? null : ACT_HOLD_FRONT.resolve(ctx, undefined);
  // A hold that only waits leaves Rush the caster be.
  if (rushing) return hold !== null && 'request' in hold && hold.request.id === 'swap' ? null : resolved;
  if (seeking) {
    // Relief comes first: the hold's swap takes the turn, healing zone or not.
    if (hold !== null && 'request' in hold && hold.request.id === 'swap') return null;
    const heal = healFirst(ctx);
    if (heal !== null || hold !== null) return heal;
    // Against a support, only the walk to a zone that doesn't heal is left alone: a wait in one already goes nowhere (ETH-467).
    const walking = resolved !== null && 'request' in resolved && resolved.request.id !== 'wait';
    return walking && behindSupport(ctx) && seekHelpfulZone(ctx, true) === null ? null : resolved;
  }
  return hold === null && healFirst(ctx) === null ? resolved : null;
}
