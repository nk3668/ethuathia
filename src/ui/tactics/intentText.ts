/**
 * An adventurer's intent as the party card and the Tactics tab show it (ETH-196): what they are
 * doing in plain words, and the option or rule behind it. A row from a tactic option already
 * starts its detail with the option's name ("Healer: mending Bram"), so the name moves out of the
 * sentence to sit beside it: "mending Bram" via "Healer".
 */
import { optionName } from '../../sim';
import type { Intent } from '../../sim';
import { ruleLabel } from '../shell/text';

export interface IntentView {
  /** What they are doing. */
  text: string;
  /** The option behind it ("Healer"), or where the rule is from ("baseline", "player"). */
  via: string;
}

export function intentView(intent: Pick<Intent, 'rule' | 'detail'>): IntentView {
  const option = intent.rule.option;
  if (option === undefined) return { text: intent.detail, via: ruleLabel(intent.rule) };
  const name = optionName(option);
  const prefix = `${name}: `;
  return { text: intent.detail.startsWith(prefix) ? intent.detail.slice(prefix.length) : intent.detail, via: name };
}
