/**
 * The rule conditions and rule actions behind the Controller role and the Softens targets habit
 * (ETH-195, CLAUDE.md §5.2). The options are content (`src/content/tacticsRoles.ts`,
 * `tacticsHabits.ts`); they name an ability tag, never an item: the Controller uses the best
 * `control` source it has (such as Thunderpod or Hobbling tar), Softens targets the best `debuff` source.
 *
 * - **Controller** (`cond.control_target` -> `act.disable_foe`): throws at the most dangerous threat
 *   in range that the source can still affect. A foe that is already stunned or already
 *   carries or blocks what the source would apply is passed over, so the role moves on to the next threat by
 *   itself. With no `control` source in the pack it says so in the trace and fights as normal.
 * - **Softens targets** (`cond.soften_ready` -> `act.soften_target`): before attacking, throws a
 *   `debuff` source at the foe it is about to fight, once per foe while the debuff lasts (a foe that
 *   already carries what the source applies is attacked instead).
 *
 * Both say nothing (`null`) when there is nothing to do, so the baseline plays on, and neither fires
 * while the adventurer is running away.
 */
import { ABILITY_TAG_INFO, STATUSES, THROW_RANGE } from '../../content';
import type { ItemDef } from '../../content';
import { bestByTag, requestOf, sourcesByTag } from '../ai/abilities';
import { nameOf } from '../ai/navigate';
import { parseTag } from '../ai/tacticActions';
import type { TagParams } from '../ai/tacticActions';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, ConditionDef, ResolveResult, RuleActionDef } from '../ai/types';
import type { ActorEntity, Entity } from '../state';
import { disablingStatus } from '../stats/statuses';
import { habitYields } from './habitRules';
import { chooseTarget } from './focus';
import { monsterThreat } from './overlay';
import { adjacentEnemies, distance, fleeingNow } from './rules';
import { isRallying } from './rally';
import { visibleThreats } from './threat';

/** The status ids a thrown item puts on its target. */
function appliedStatuses(def: ItemDef): string[] {
  return (def.bundle?.effects ?? []).flatMap((e) => (e.kind === 'applyStatus' ? [e.status] : []));
}

/**
 * True if `def` would do something to `target` right now: at least one of its statuses is not
 * already on it and is not blocked by one that is (a Steadied foe can't be stunned).
 */
export function canLandOn(target: Entity, def: ItemDef): boolean {
  const have = new Set((target.stats?.statuses ?? []).map((s) => s.status));
  return appliedStatuses(def).some((id) => !have.has(id) && !(STATUSES.get(id).blockedBy ?? []).some((b) => have.has(b)));
}

/** Threats `actor` can see within throwing range, nearest first. */
function inRange(ctx: AiCtx): ActorEntity[] {
  return visibleThreats(ctx.state, ctx.actor).filter((e) => distance(e.pos, ctx.actor.pos) <= THROW_RANGE);
}

/** Most dangerous first: monster threat, then HP left, then the nearer, then id. */
function byDanger(ctx: AiCtx) {
  return (a: ActorEntity, b: ActorEntity) =>
    monsterThreat(b) - monsterThreat(a) || b.actor.hp - a.actor.hp || distance(a.pos, ctx.actor.pos) - distance(b.pos, ctx.actor.pos) || a.id - b.id;
}

// ---------------------------------------------------------------------------------------------
// Conditions

/** True while a threat is in throwing range and the adventurer isn't running away. Controller's gate. */
export const COND_CONTROL_TARGET = defineCondition({
  id: 'cond.control_target',
  name: 'Threat in throwing range',
  description: `True when an enemy that will come and hurt the party is in sight within ${THROW_RANGE} tiles and the adventurer is not running away.`,
  parse: noParams,
  evaluate(ctx) {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party' || fleeingNow(state, actor) || isRallying(actor)) return { ok: false, detail: '' };
    const near = inRange(ctx)[0];
    return near === undefined ? { ok: false, detail: '' } : { ok: true, detail: `${nameOf(near)} in range` };
  },
  describe: () => 'a threat is within throwing range',
});

/** True when there is a foe to fight in reach of a throw, nothing urgent is going on and the adventurer isn't running. Softens targets' gate. */
export const COND_SOFTEN_READY = defineCondition({
  id: 'cond.soften_ready',
  name: 'Foe to soften',
  description: `Like “threat in throwing range” (an enemy within ${THROW_RANGE} tiles), but false while the adventurer needs the healing it carries or is overloaded, like every habit condition.`,
  parse: noParams,
  evaluate(ctx) {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party' || fleeingNow(state, actor) || habitYields(ctx)) return { ok: false, detail: '' };
    const near = inRange(ctx)[0];
    return near === undefined ? { ok: false, detail: '' } : { ok: true, detail: `${nameOf(near)} in range` };
  },
  describe: () => 'a foe is in range and nothing is more urgent',
});

/**
 * The gate for a class role's control row (ETH-038: Bulwark, Warden): like `cond.control_target`, but false while the
 * adventurer needs the healing it carries, is overloaded or stands in a harmful zone (every habit's gate), so a
 * role never throws or bashes ahead of something more urgent.
 */
export const COND_CONTROL_READY = defineCondition({
  id: 'cond.control_ready',
  name: 'Free to disable a threat',
  description: `True when an enemy that will come and hurt the party is in sight within ${THROW_RANGE} tiles, the adventurer is not running away and nothing more urgent is going on (healing it needs, being overloaded, standing in a harmful zone).`,
  parse: noParams,
  evaluate(ctx) {
    const { state, actor } = ctx;
    if (actor.actor.faction !== 'party' || fleeingNow(state, actor) || habitYields(ctx)) return { ok: false, detail: '' };
    const near = inRange(ctx)[0];
    return near === undefined ? { ok: false, detail: '' } : { ok: true, detail: `${nameOf(near)} in range` };
  },
  describe: () => 'a threat is within throwing range and nothing is more urgent',
});

// ---------------------------------------------------------------------------------------------
// Rule actions

/** Controller: throw the best source of the tag at the most dangerous foe it can still affect. */
export const ACT_DISABLE_FOE = defineRuleAction({
  id: 'act.disable_foe',
  name: 'Disable a foe',
  description:
    `Use the best thing you carry with an ability tag, such as control, on the most dangerous threat in sight within ${THROW_RANGE} tiles that it can still affect. ` +
    'A stunned foe or one already holding the effect is passed over. Steadied prevents another stun, but it can still be slowed. With nothing of the tag the log says so and the adventurer carries on as normal.',
  parse: parseTag,
  resolve(ctx, { tag }: TagParams): ResolveResult {
    const targets = [...inRange(ctx)].sort(byDanger(ctx));
    if (targets.length === 0) return null;
    // Sources are found only through `sourcesByTag`, which never reads an unidentified item (§11.6): none for any target means none carried.
    if (targets.every((t) => sourcesByTag(ctx, tag, t).length === 0)) {
      return { skipped: `no ${ABILITY_TAG_INFO[tag].label.toLowerCase()} abilities, fighting normally` };
    }
    for (const target of targets) {
      // Stunned (or otherwise disabled) already: on to the next.
      if (disablingStatus(target) !== null) continue;
      const source = bestByTag(ctx, tag, target, (_item, def) => canLandOn(target, def));
      if (source === null) continue;
      return {
        request: requestOf(source, target),
        detail: `disabling ${nameOf(target)}, the most dangerous, with ${source.reason}`,
        goal: { x: target.pos.x, y: target.pos.y },
      };
    }
    return null;
  },
  describe: ({ tag }) => `use the best ${ABILITY_TAG_INFO[tag].label.toLowerCase()} on the most dangerous foe it can still affect`,
});

/** Softens targets: throw the best source of the tag at the foe about to be fought, once while it lasts. */
export const ACT_SOFTEN_TARGET = defineRuleAction({
  id: 'act.soften_target',
  name: 'Soften a target',
  description:
    `Before attacking, use the best thing you carry with an ability tag, such as debuff, on the foe you would fight next (next to you, else in sight within ${THROW_RANGE} tiles). ` +
    'Not on a foe that already carries what it would apply: it is attacked instead. With nothing of the tag the log says so and the adventurer carries on as normal.',
  parse: parseTag,
  resolve(ctx, { tag }: TagParams): ResolveResult {
    const adjacent = adjacentEnemies(ctx.state, ctx.actor);
    const chosen = adjacent.length > 0 ? chooseTarget(ctx, adjacent, 'strike') : chooseTarget(ctx, inRange(ctx), 'approach');
    if (chosen === null) return null;
    const { target } = chosen;
    // Anything thrown in the pack with the tag reaches a foe in range, so none means none carried.
    if (sourcesByTag(ctx, tag, target).length === 0) return { skipped: `no ${ABILITY_TAG_INFO[tag].label.toLowerCase()} to use, attacking as normal` };
    const source = bestByTag(ctx, tag, target, (_item, def) => canLandOn(target, def));
    if (source === null) return null;
    return {
      request: requestOf(source, target),
      detail: `softening ${nameOf(target)} with ${source.reason} before the attack`,
      goal: { x: target.pos.x, y: target.pos.y },
    };
  },
  describe: ({ tag }) => `use the best ${ABILITY_TAG_INFO[tag].label.toLowerCase()} on the foe about to be fought`,
});

/** The Controller and Softens targets conditions, in registration order. */
export const CONTROL_CONDITIONS: readonly ConditionDef[] = [COND_CONTROL_TARGET, COND_SOFTEN_READY, COND_CONTROL_READY];

/** The Controller and Softens targets rule actions, in registration order. */
export const CONTROL_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_DISABLE_FOE, ACT_SOFTEN_TARGET];
