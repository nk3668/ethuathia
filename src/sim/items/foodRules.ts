/**
 * Food rules (ETH-054, CLAUDE.md §5.3): eat the best buff meal before a known fight. The baseline uses
 * `ITEMS_BASELINE_PREFIGHT` (spliced into `BASELINE_RULES` in `ai/engine.ts`), and the Library can hand
 * the action to the player's own rules. Rations eaten when hurt are `act.eat_ration` in `rules.ts`.
 */
import { MONSTERS } from '../../content';
import { sourcesByTag } from '../ai/abilities';
import { nameOf } from '../ai/navigate';
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { ConditionDef, Resolved, Rule, RuleActionDef } from '../ai/types';
import { distance } from '../combat/rules';
import { getFloor } from '../entities';
import { floorDanger } from '../floors/dungeon';
import { isBoss } from '../combat/boss';
import { templatesOf } from '../combat/overlay';
import { visibleThreats } from '../combat/threat';
import { statValue } from '../stats/getStat';
import type { ActorEntity, Entity, RunState } from '../state';
import { foodWorth } from './foodState';
import { itemName } from './name';

/** A foe whose peak danger is at least this far above the current floor's Danger counts as tough (tunable, ETH-166). */
export const TOUGH_FOE_DANGER_MARGIN = 2;

/** Why `foe` is a known tough fight, or `null`: a boss (the flag, ETH-238), well above the floor's Danger (by TOUGH_FOE_DANGER_MARGIN), templated (an elite or a nemesis), hand-placed (a unique; a section's own monster only if it is one), or far beefier than the eater. */
export function toughReason(state: RunState, actor: ActorEntity, foe: Entity): string | null {
  if (foe.actor === undefined) return null;
  const def = MONSTERS.has(foe.def) ? MONSTERS.get(foe.def) : undefined;
  const here = floorDanger(state, getFloor(state, actor.floor).depth);
  const peak = def === undefined ? 0 : (def.danger.peak ?? def.danger.max);
  if (isBoss(foe)) return 'a named foe';
  if (def !== undefined && peak >= here + TOUGH_FOE_DANGER_MARGIN) return `danger ${peak} on a floor of Danger ${here}`;
  if (templatesOf(foe).length > 0) return 'a marked foe';
  if (def?.handPlaced === true && (def.section === undefined || def.unique === true)) return 'a named foe';
  const theirs = statValue(state, foe as ActorEntity, 'hp');
  const mine = statValue(state, actor, 'hp');
  return theirs >= mine * 2 ? `${theirs} HP against its ${mine}` : null;
}

/** True while a tough threat is in sight but not yet next to the adventurer: a moment to eat before the fight. */
export const COND_TOUGH_FOE_SIGHTED = defineCondition({
  id: 'cond.tough_foe_sighted',
  name: 'Tough foe in sight',
  description:
    'True while a threatening foe that is well above this floor’s Danger, marked as an elite or a named foe, or far tougher than the adventurer is in sight, and none is next to them yet: time to eat before the fight.',
  parse: noParams,
  evaluate({ state, actor }) {
    const threats = visibleThreats(state, actor);
    if (threats.some((t) => distance(t.pos, actor.pos) <= 1)) return { ok: false, detail: '' };
    for (const foe of threats) {
      const why = toughReason(state, actor, foe);
      if (why !== null) return { ok: true, detail: `${nameOf(foe)} in sight (${why})` };
    }
    return { ok: false, detail: '' };
  },
  describe: () => 'a tough foe is in sight, not yet adjacent',
});

/** Eat the best buff meal in the pack: the one that adds the most, skipping any whose buffs are all running with time to spare. */
export const ACT_EAT_BEST_FOOD = defineRuleAction({
  id: 'act.eat_best_food',
  name: 'Eat the best food',
  description:
    'Eat the best food in the pack that grants a buff: the one adding the most strength and time. A meal whose buff the adventurer ' +
    'already has, with more than 5 turns left at the same strength or better, is skipped, and the rule can’t be done without a meal that helps. ' +
    'Under the Ravenous Omen that margin shrinks with the meal, and a buff with half as long to run as the meal would give, or longer, is not renewed. ' +
    'Meals of different kinds stack; the same kind only renews.',
  parse: noParams,
  resolve(ctx): Resolved | null {
    const { state, actor } = ctx;
    let best: { index: number; worth: number; name: string } | null = null;
    for (const s of sourcesByTag(ctx, 'buff', undefined, (_item, def) => def.category === 'food')) {
      if (s.kind !== 'item') continue;
      const worth = foodWorth(state, actor, s.def);
      if (worth > 0 && (best === null || worth > best.worth)) best = { index: s.index, worth, name: itemName(state, s.item, actor) };
    }
    if (best === null) return null;
    return { request: { id: 'use', index: best.index }, detail: `eating a ${best.name}` };
  },
  describe: () => 'eat the best buff food',
});

/** The baseline's pre-fight meal (ETH-054), checked once fleeing and fighting have had their say. */
export const ITEMS_BASELINE_PREFIGHT: readonly Rule[] = [
  { condition: { id: 'cond.tough_foe_sighted' }, action: { id: 'act.eat_best_food' }, enabled: true },
];

export const FOOD_CONDITIONS: readonly ConditionDef[] = [COND_TOUGH_FOE_SIGHTED];
export const FOOD_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_EAT_BEST_FOOD];
