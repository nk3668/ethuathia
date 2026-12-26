/**
 * What comes before going after a bounty (ETH-031), shared by the walk (`bountyRules.ts`) and the
 * strike on a sleeper that only a bounty wants dead (`combat/sleepRules.ts`), so neither can go where
 * the other wouldn't.
 */
import { HABIT_AVOIDS_COMBAT } from '../../content';
import type { Pos } from '../../core';
import { hasHabit } from '../ai/habitParams';
import { CHARGE_MEMORY_TURNS } from '../ai/stanceRules';
import type { AiActor, AiCtx } from '../ai/types';
import { errandFirst, habitYields } from '../combat/habitRules';
import { hasBetterToDo } from '../combat/idle';
import { adjacentEnemies, fleeingNow, hpPercent } from '../combat/rules';
import { freshThreats, visibleThreats } from '../combat/threat';
import { pursuitYieldsToFloorNet } from '../floors/rules';
import { visitBar } from '../floors/sectionBar';
import { CONDITIONS, RULE_ACTIONS } from '../registries';
import type { RunState } from '../state';

/** Below this share of its HP an adventurer makes no detour for a bounty. */
export const BOUNTY_MIN_HP_PERCENT = 50;

/**
 * Whether an awake enemy that can hurt the party is in sight, or was a moment ago. The moment keeps a
 * detour from switching on and off as a step carries the enemy out of view and back. A sleeper is no
 * enemy (ETH-097): it is in neither the sight list nor the marks.
 */
export function enemyAbout(state: RunState, actor: AiActor): boolean {
  return visibleThreats(state, actor).length > 0 || freshThreats(state, actor).some((m) => state.turn - m.seen <= CHARGE_MEMORY_TURNS);
}

/** Contract work the party can get on with here: it comes before any bounty. */
function contractWork(ctx: AiCtx): boolean {
  // Once every contract is done the party turns for home, and no bounty delays that.
  if (['cond.contracts_complete', 'cond.contract_foe_waits', 'cond.contract_foe_sighted'].some((id) => CONDITIONS.get(id).evaluate(ctx, undefined).ok)) return true;
  const fetch = RULE_ACTIONS.get('act.recover_contract_item').resolve(ctx, undefined);
  return fetch !== null && 'request' in fetch;
}

/** Whether something comes before any bounty detour. */
export function bountyYields(ctx: AiCtx): boolean {
  const { state, actor } = ctx;
  if (fleeingNow(state, actor) || hpPercent(state, actor) < BOUNTY_MIN_HP_PERCENT || adjacentEnemies(state, actor).length > 0) return true;
  if (habitYields(ctx) || errandFirst(ctx) || pursuitYieldsToFloorNet(ctx)) return true;
  // Resting, or staying with whoever is.
  if (['cond.recovering', 'cond.boxed_in', 'cond.cycle_blocked', 'cond.ally_resting'].some((id) => CONDITIONS.get(id).evaluate(ctx, undefined).ok)) return true;
  // A heal or a spell that would fire, or a shot, is worth more than a step toward a bounty.
  if (hasBetterToDo(ctx)) return true;
  return contractWork(ctx);
}

/**
 * Where the actor may go to kill for a bounty: nowhere with *Avoids combat*, and never into an opened
 * bonus section outside a visit, as for any errand.
 */
export function bountyKillAllowed(state: RunState, actor: AiActor): (pos: Pos) => boolean {
  if (hasHabit(actor, HABIT_AVOIDS_COMBAT.id)) return () => false;
  const barred = visitBar(state, actor, 'errand');
  return (pos) => barred?.(pos.x, pos.y) !== true;
}

/** The sleepers a bounty alone may send the actor to strike right now: every limit of the walk to a sleeping target. */
export function bountySleeperAllowed(ctx: AiCtx): (pos: Pos) => boolean {
  if (enemyAbout(ctx.state, ctx.actor) || bountyYields(ctx)) return () => false;
  return bountyKillAllowed(ctx.state, ctx.actor);
}
