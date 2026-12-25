/**
 * Holding still (ETH-415): the Hanging side hangs where it is while it is unhurt and sees no enemy close by.
 * Nothing is stored: healed back to full with nobody close, it hangs again where it stands. "Sees" is the same
 * test `cond.enemy_visible` uses (`visibleEnemies`), so the two can't disagree.
 */
import { defineCondition, defineRuleAction, noParams } from '../ai/types';
import type { ConditionDef, ParamParser, RuleActionDef } from '../ai/types';
import { statValue } from '../stats/getStat';
import { distance, visibleEnemies } from './rules';

export interface UndisturbedParams {
  within: number;
}

const parseUndisturbed: ParamParser<UndisturbedParams> = (raw) => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return 'Params must be an object with "within"';
  const { within, ...rest } = raw as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return `Unknown parameter "${Object.keys(rest)[0] as string}"`;
  if (typeof within !== 'number' || !Number.isInteger(within) || within < 1 || within > 10) return '"within" must be a whole number from 1 to 10';
  return { within };
};

export const COND_UNDISTURBED = defineCondition({
  id: 'cond.undisturbed',
  name: 'Undisturbed',
  description: 'True while this creature is at full HP and sees no enemy within the given distance.',
  parse: parseUndisturbed,
  evaluate({ state, actor }, { within }) {
    if (actor.actor.hp < statValue(state, actor, 'hp')) return { ok: false, detail: '' };
    if (visibleEnemies(state, actor).some((e) => distance(e.pos, actor.pos) <= within)) return { ok: false, detail: '' };
    return { ok: true, detail: 'unhurt, with nobody close' };
  },
  describe: ({ within }) => `unhurt and no enemy in sight within ${within} tiles`,
});

export const ACT_HOLD_STILL = defineRuleAction({
  id: 'act.hold_still',
  name: 'Hold still',
  description: 'Stay exactly where it is and do nothing.',
  parse: noParams,
  resolve: () => ({ request: { id: 'wait' }, detail: 'holding still' }),
  describe: () => 'hold still',
});

export const STILL_CONDITIONS: ConditionDef[] = [COND_UNDISTURBED as ConditionDef];
export const STILL_RULE_ACTIONS: RuleActionDef[] = [ACT_HOLD_STILL as RuleActionDef];
