/**
 * The one check every idle tactic rule shares (ETH-213): does this adventurer have something better
 * to do than wait, back away or hold still? A rule that parks the actor (`act.hang_back`,
 * `act.hold_range`, `act.avoid_fight`) must yield (return `null`) when this holds, so the baseline's
 * `act.cast_ability` / `act.shoot` take the turn. A new role or range option that idles uses it too.
 */
import { candidatesOf } from '../abilities/candidates';
import type { AiCtx } from '../ai/types';
import { canShootNow } from './shoot';

/** True if `ctx.actor` is a party member with an ability that fits right now: the set `act.cast_ability` chooses from. */
export function canCastNow(ctx: AiCtx): boolean {
  return ctx.actor.actor.faction === 'party' && candidatesOf(ctx).length > 0;
}

/** True if the actor could shoot (a ranged weapon and a foe in the line of fire) or cast something right now. */
export function hasBetterToDo(ctx: AiCtx): boolean {
  return canShootNow(ctx) || canCastNow(ctx);
}
