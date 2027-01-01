/**
 * The conditions behind the party stances (ETH-071, `src/content/stances.ts`).
 *
 * A stance's rows are checked **ahead of the whole baseline** (`buildTacticRules`), so a bare
 * "stairs known, descend" row would pre-empt fighting, fleeing and quaffing. Every stance condition
 * therefore starts with `stanceMayAct`, the one place that says when the baseline has something
 * more urgent to do. A stance's rows only ever fire in the gaps the baseline leaves, and the
 * priority order is pinned by `test/sim/stances.test.ts`.
 */
import type { Pos } from '../../core';
import { DELVE_FOUNTAIN_DETOUR } from '../../content';
import { aiPathGrid, followMap, nameOf } from './navigate';
import { fleeBelowOf, stanceOf } from './stanceParams';
import { optionName } from './tactics';
import { validateAction } from '../actions';
import { healBelowOf } from './habitParams';
import { getFloor } from '../entities';
import { openedSectionTest } from '../floors/openedSection';
import { sectionPending } from '../floors/sectionVisit';
import { defineCondition, defineRuleAction, noParams } from './types';
import type { AiCtx, ConditionDef, ParamParser, ResolveResult, Resolved, Rule, RuleActionDef } from './types';
import { adjacentEnemies, hpPercent, partyHpShare } from '../combat/rules';
import { avoidedThreats, freshThreats, visibleThreats } from '../combat/threat';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { carriesHealingPotion } from '../floors/fountains';
import { knownStairs, headingOut, pursuitYieldsToFloorNet } from '../floors/rules';
import { isBottomFloor } from '../floors/dungeon';
import { explored } from '../perception';
import { foeHoldsFloor } from '../quests/foeRules';
import { gatherHoldsFloor } from '../quests/gather';
import { CONDITIONS, RULE_ACTIONS } from '../registries';
import { HEAL_BELOW_PERCENT } from '../items/rules';
import { isOverloaded } from '../items/inventory';
import { hasReviveWork } from '../abilities/ai';
import { isRallying } from '../combat/rally';

/** What a stance row must leave alone. `hurt`: HP and gear errands don't hold it back (turning for home). */
interface MayActOptions {
  /** Whether a hurt or overloaded adventurer may still act (the retreat rows). */
  readonly hurt?: boolean;
  /** Whether a threat in sight (not next to the actor) holds it back. */
  readonly threats?: boolean;
}

/**
 * Why a stance row must not fire right now, or `null` when it may: the party is already heading
 * out, the actor is fleeing, an enemy is next to it or (with `threats`) a threat is in sight, it
 * needs healing it carries (below its healing line, `HEAL_BELOW_PERCENT` or a habit's `healBelow`, with a healing potion) or is overloaded.
 * The one place the stance rows learn what the baseline puts first.
 */
export function stanceBlock(ctx: AiCtx, { hurt = false, threats = true }: MayActOptions = {}): string | null {
  const { state, actor } = ctx;
  if (headingOut(state) && ctx.cache?.asIfStaying !== true) return 'already heading out';
  if (actor.ai.memory.fleeing !== null) return 'fleeing';
  if (adjacentEnemies(state, actor).length > 0) return 'an enemy is next to me';
  if (threats && visibleThreats(state, actor).length > 0) return 'a threat is in sight';
  if (!hurt) {
    if (hpPercent(state, actor) < healBelowOf(actor, HEAL_BELOW_PERCENT) && carriesHealingPotion(state, actor)) return 'needs healing';
    if (isOverloaded(state, actor)) return 'overloaded';
    if (hasReviveWork(ctx)) return 'a fallen ally can be revived';
    if (isRallying(actor)) return 'rallying';
  }
  return null;
}

/** `cond.delve_ready` and `cond.party_worn`'s params: a percentage. */
interface PercentParams {
  percent: number;
}

const parsePercent: ParamParser<PercentParams> = (raw) => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Params must be an object with "percent"';
  const { percent, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (typeof percent !== 'number' || !Number.isInteger(percent) || percent < 1 || percent > 100) {
    return '"percent" must be a whole number from 1 to 100';
  }
  return { percent };
};

/**
 * Everything `cond.delve_ready` asks beyond `stanceBlock`: stairs down known on a floor that has them, no section to visit,
 * at least `percent`% of the floor seen, a contract still open, no contract item to fetch, no Gather goods still lying
 * on a floor of their range for a contract that can still be met, and no slay contract's foe to look for or go after here. The share seen, or `null`.
 */
function shareMet(ctx: AiCtx, percent: number): number | null {
  const { state, actor } = ctx;
  if (isBottomFloor(state, actor.floor) || knownStairs(state, actor.floor, 'down') === null) return null;
  // A section the party means to visit comes before the descent (ETH-376).
  if (sectionPending(ctx)) return null;
  // Nor past a floor a slay contract's foe could be on (ETH-026).
  if (foeHoldsFloor(ctx)) return null;
  // Nor past a floor whose Gather goods are still to be found (ETH-027).
  if (gatherHoldsFloor(ctx)) return null;
  // The share is the main floor's: an opened section is extra (ETH-303), so it doesn't lower it.
  const barred = openedSectionTest(getFloor(state, actor.floor)) ?? undefined;
  const seen = Math.round(explored(state, actor.floor, barred).fraction * 100);
  if (seen < percent) return null;
  if (CONDITIONS.get('cond.contracts_complete').evaluate(ctx, undefined).ok) return null;
  if (RULE_ACTIONS.get('act.recover_contract_item').resolve(ctx, undefined) !== null) return null;
  return seen;
}

/** The baseline's ways down, in the order it tries them. */
const WAYS_DOWN = ['act.descend', 'act.gather'] as const;

/** Whether one of the baseline's ways down (`WAYS_DOWN`) can be taken this turn. */
function canHeadDown(ctx: AiCtx): boolean {
  return WAYS_DOWN.some((id) => {
    const way = RULE_ACTIONS.get(id).resolve(ctx, undefined);
    return way !== null && 'request' in way && validateAction(ctx.state, ctx.actor, way.request) === null;
  });
}

/**
 * Whether a stance with a `cond.delve_ready` row is held back only by a threat in sight, with its
 * share of the floor seen and a reachable way down (`WAYS_DOWN`). Returns the stance id, or `null`.
 */
function threatBlockedDelve(ctx: AiCtx): string | null {
  const { state, actor } = ctx;
  const stance = stanceOf(actor);
  const row = actor.ai.rules.find((r) => r.enabled && r.option === stance && r.condition.id === 'cond.delve_ready');
  if (row === undefined) return null;
  const params = parsePercent(row.condition.params);
  if (typeof params === 'string') return null;
  if (visibleThreats(state, actor).length === 0 || stanceBlock(ctx, { threats: false }) !== null) return null;
  const dropped = actor.ai.memory.dropped;
  if (dropped !== null && state.turn < dropped.until && WAYS_DOWN.some((id) => id === dropped.action)) return null;
  if (shareMet(ctx, params.percent) === null) return null;
  return canHeadDown(ctx) ? stance : null;
}

/**
 * Why `act.explore` stands down (ETH-382), or `null` when it may explore. A stance with a `cond.delve_ready` row
 * heads down once its share of the floor is seen, but not with a threat in sight. Exploring then would take the threat out
 * of view, the stance would head for the stairs, the threat would come back into view, and so on. So while the threat is
 * the only thing holding the row back, exploring gives way and the baseline's own `act.descend` (or the wait at the stairs)
 * runs. Exploring still happens when neither can act (the stairs can't be reached, or stuck detection dropped the rule), and
 * while it is steering a wounded adventurer around a threat (`avoidedThreats`, ETH-148), which the way down does not do.
 * `act.regroup` and the scout's ranging ahead ask `act.explore` whether there is ground to explore, so they stand down with it.
 */
export function exploreYieldsToStairs(ctx: AiCtx): string | null {
  if (avoidedThreats(ctx.state, ctx.actor).length > 0) return null;
  const stance = threatBlockedDelve(ctx);
  return stance === null ? null : `${optionName(stance)}: the stairs are known and enough is seen, so not exploring past a threat in sight`;
}

/**
 * Lets a hurt fountain walk yield to Delve's stairs (ETH-473). Takes the two rows that use `act.use_encounter`: the
 * baseline's `cond.hurt_no_healing` one and Delve's own `cond.delve_fountain` one (Reckless, Steady and Plunder have no
 * such row and are untouched). A fountain already in reach (`interact`) is always drunk.
 *
 * While stuck detection has a fountain walk dropped, on either row, neither walks: dropping one and leaving the other
 * to walk would flip between fountain and stairs as a threat comes in and out of sight. Otherwise Delve's own row walks,
 * and the baseline's walks too unless only a threat in sight holds Delve back and the fountain is farther than
 * `DELVE_FOUNTAIN_DETOUR` steps.
 */
export function fountainYieldsToStairs(ctx: AiCtx, rule: Rule, resolved: ResolveResult): ResolveResult {
  if (resolved === null || !('request' in resolved) || resolved.request.id === 'interact') return resolved;
  const { state, actor } = ctx;
  // Delve's own row: `cond.delve_fountain` has already held, so all that is left to check is a way down.
  const own = rule.option !== undefined;
  const dropped = actor.ai.memory.dropped;
  const gaveUp = dropped !== null && state.turn < dropped.until && dropped.action === 'act.use_encounter';
  if (own) {
    // The engine names the option in front of an own row's note.
    return gaveUp && canHeadDown(ctx) ? { skipped: GAVE_UP_FOUNTAIN } : resolved;
  }
  const stance = threatBlockedDelve(ctx);
  if (stance === null) return resolved;
  const row = actor.ai.rules.find((r) => r.enabled && r.option === stance && r.condition.id === 'cond.delve_fountain');
  if (row === undefined) return resolved;
  if (CONDITIONS.get('cond.ally_resting').evaluate(ctx, undefined).ok) return resolved;
  if (gaveUp) return { skipped: `${optionName(stance)}: ${GAVE_UP_FOUNTAIN}` };
  const near = RULE_ACTIONS.get('act.use_encounter').resolve(ctx, { kinds: ['encounter.fountain'], maxDetour: DELVE_FOUNTAIN_DETOUR });
  if (near !== null && 'request' in near && validateAction(state, actor, near.request) === null) return resolved;
  return { skipped: `${optionName(stance)}: the stairs are known and enough is seen, so not walking to a distant fountain past a threat in sight` };
}

/** The trace note for a fountain walk stuck detection has dropped (ETH-473). */
const GAVE_UP_FOUNTAIN = 'gave up on the fountain, heading for the stairs';

/**
 * True when `cond.delve_ready` holds and the adventurer is below half HP with no healing potion,
 * so Delve drinks from a nearby known fountain before heading down (ETH-473).
 */
export const COND_DELVE_FOUNTAIN = defineCondition({
  id: 'cond.delve_fountain',
  name: 'Ready to head down, hurt with no healing potion',
  description:
    'True when ready to head down (stairs down known, enough of the floor seen, nothing urgent and no ally resting) ' +
    'and the adventurer is below half HP with no healing potion to drink instead.',
  parse: parsePercent,
  evaluate(ctx, { percent }) {
    const hurt = CONDITIONS.get('cond.hurt_no_healing').evaluate(ctx, { below: 50 });
    if (!hurt.ok) return { ok: false, detail: '' };
    const ready = COND_DELVE_READY.evaluate(ctx, { percent });
    if (!ready.ok) return { ok: false, detail: '' };
    return { ok: true, detail: `${hurt.detail}; ${ready.detail}` };
  },
  describe: ({ percent }) => `below half HP with no healing potion, stairs down known and ${percent}% of the floor seen`,
});

/**
 * True when the party may head down: nothing more urgent, stairs down known on a floor that has
 * them, at least `percent`% of the floor seen, every contract still open (once all are done the
 * baseline turns back instead) and no contract item to fetch on this floor first.
 */
export const COND_DELVE_READY = defineCondition({
  id: 'cond.delve_ready',
  name: 'Ready to head down',
  description:
    'True when nothing urgent is going on, the stairs down are known and at least the given share of the floor has been seen, ' +
    'and there is no contract item left to fetch on this floor, nor Gather goods still to be found here for a contract that can still be met, nor an open Reach the party ' +
    'means to visit, nor a slay contract’s foe still to be found or gone after here. It is not true while another party member on this floor is resting to recover.',
  parse: parsePercent,
  evaluate(ctx, { percent }) {
    if (stanceBlock(ctx) !== null) return { ok: false, detail: '' };
    // Waiting at the stairs for a member resting far off counts as stuck (ETH-388): stand down, so the baseline's
    // `act.wait_for_ally` takes the party to them. Not in `stanceBlock`: other stance rows use it.
    if (CONDITIONS.get('cond.ally_resting').evaluate(ctx, undefined).ok) return { ok: false, detail: '' };
    const seen = shareMet(ctx, percent);
    if (seen === null) return { ok: false, detail: '' };
    return { ok: true, detail: `stairs known, ${seen}% explored` };
  },
  describe: ({ percent }) => `the stairs down are known and ${percent}% of the floor is seen`,
});

/** True when the living party's combined HP is below `percent`% of its combined maximum, with nothing in sight. */
export const COND_PARTY_WORN = defineCondition({
  id: 'cond.party_worn',
  name: 'Party worn down',
  description:
    'True when the living members’ combined HP is below the given share of their combined maximum HP and nothing threatening is in sight or next to this adventurer.',
  parse: parsePercent,
  evaluate(ctx, { percent }) {
    if (stanceBlock(ctx, { hurt: true }) !== null) return { ok: false, detail: '' };
    const share = partyHpShare(ctx.state);
    if (share === null) return { ok: false, detail: '' };
    return share < percent ? { ok: true, detail: `the party is down to ${share}% of its HP` } : { ok: false, detail: '' };
  },
  describe: ({ percent }) => `the party is below ${percent}% of its HP`,
});

/** How many turns ago a threat may have been seen and still be charged (so a corner can't hide it for a step). */
export const CHARGE_MEMORY_TURNS = 5;

/** What a charge heads for: the nearest threat in sight, else the spot one was seen at a few turns ago. */
function chargeTarget(ctx: AiCtx): { pos: Pos; name: string } | null {
  const { state, actor } = ctx;
  const seen = visibleThreats(state, actor)[0];
  if (seen !== undefined) return { pos: seen.pos, name: nameOf(seen) };
  const marks = freshThreats(state, actor).filter((m) => state.turn - m.seen <= CHARGE_MEMORY_TURNS);
  const mark = marks.sort((a, b) => b.seen - a.seen || a.id - b.id)[0];
  return mark === undefined || (mark.pos.x === actor.pos.x && mark.pos.y === actor.pos.y) ? null : { pos: mark.pos, name: mark.name };
}

/** True when a threat is in sight (or was a moment ago) but not next to this adventurer, and it has no need to flee or heal first. */
export const COND_RECKLESS_CHARGE = defineCondition({
  id: 'cond.reckless_charge',
  name: 'Enemy to charge',
  description:
    'True when an enemy that can hurt the party is in sight (or was a few turns ago) but not yet next to this adventurer, ' +
    'and it is not fleeing or in need of healing.',
  parse: noParams,
  evaluate(ctx) {
    const { state, actor } = ctx;
    if (stanceBlock(ctx, { threats: false }) !== null) return { ok: false, detail: '' };
    if (hpPercent(state, actor) < fleeBelowOf(actor)) return { ok: false, detail: '' };
    const target = chargeTarget(ctx);
    if (target === null || pursuitYieldsToFloorNet(ctx)) return { ok: false, detail: '' };
    return { ok: true, detail: `${target.name} in sight` };
  },
  describe: () => 'an enemy that can hurt the party is in sight',
});

/** Walk at the nearest threat the party can see, or saw a moment ago, until it is next to it. */
export const ACT_CHARGE = defineRuleAction({
  id: 'act.charge',
  name: 'Charge',
  description:
    'Walk straight at the nearest enemy that can hurt the party, opening doors on the way, and keep going for a few turns ' +
    'when a corner hides it. Stops once it is next to the enemy and the fight begins.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const target = chargeTarget(ctx);
    if (target === null) return null;
    const paths = aiPathGrid(ctx);
    const map = buildGoalMap(paths, [target.pos]);
    if (map.get(ctx.actor.pos.x, ctx.actor.pos.y) === UNREACHABLE) return null;
    return followMap(ctx, paths, map, `charging the ${target.name.replace(/^the /, '')}`);
  },
  describe: () => 'charge the nearest enemy',
});

/** True when the party may turn for home: not already heading out, not fleeing, no enemy next to this adventurer. */
export const COND_FALL_BACK_READY = defineCondition({
  id: 'cond.fall_back_ready',
  name: 'Free to fall back',
  description: 'True when the party has not turned for home yet, this adventurer is not fleeing and no enemy is next to it.',
  parse: noParams,
  evaluate(ctx) {
    return stanceBlock(ctx, { hurt: true, threats: false }) === null ? { ok: true, detail: 'the order is to fall back' } : { ok: false, detail: '' };
  },
  describe: () => 'free to head home',
});

/** The stance conditions, registered in `domains.ts`. */
export const STANCE_CONDITIONS: readonly ConditionDef[] = [COND_DELVE_READY, COND_DELVE_FOUNTAIN, COND_PARTY_WORN, COND_RECKLESS_CHARGE, COND_FALL_BACK_READY];


/** The stance rule actions, registered in `domains.ts`. */
export const STANCE_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_CHARGE];
