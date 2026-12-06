/**
 * Words for conditional modifiers and status removal (ETH-218): the one string the talent tooltip,
 * the Codex and the log read, so a node can't describe a condition one way and apply it another.
 */
import { ABILITIES } from './abilities';
import type { Condition, ConditionalModifier, Effect } from './bundles';
import { STATUSES } from './statuses';

const statusName = (id: string): string => (STATUSES.has(id) ? STATUSES.get(id).name : id);

/** "A", "A or B", "A, B or C". */
function joinWords(words: readonly string[], last: 'and' | 'or'): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}`;
}

const FAMILY_PLURALS: Readonly<Record<string, string>> = {
  blade: 'blades',
  axe: 'axes',
  blunt: 'blunt weapons',
  staff: 'staves',
  sling: 'slings',
  bow: 'bows',
};

/** One condition as a phrase that follows the bonus: "against Stunned or Hobbled foes". `ally` words a healing bonus. */
export function conditionText(c: Condition, ally = false): string {
  switch (c.kind) {
    case 'status': {
      const names = joinWords(c.statuses.map(statusName), 'or');
      if (c.who === 'self') return `while ${names}`;
      return ally ? `on an ally who is ${names}` : `against ${names} foes`;
    }
    case 'hpBelow':
      if (c.who === 'self') return `while below ${c.pct}% HP`;
      return ally ? `on an ally below ${c.pct}% HP` : `against foes below ${c.pct}% HP`;
    case 'weapon':
      return `with ${joinWords(c.families.map((f) => FAMILY_PLURALS[f] ?? f), 'or')}`;
  }
}

function amountText(m: ConditionalModifier): string {
  const share = (): string => `${Math.round(Math.abs(m.value - 1) * 100)}% ${m.value >= 1 ? 'more' : 'less'}`;
  if (m.stat === 'healing') return m.op === 'add' ? `heals ${m.value} more` : `heals ${share()}`;
  if (m.stat === 'statusResist') {
    return m.op === 'add' ? `${m.value >= 0 ? '+' : '−'}${Math.abs(m.value)}% status resistance` : `${share()} status resistance`;
  }
  return m.op === 'add' ? `${m.value >= 0 ? '+' : '−'}${Math.abs(m.value)} ${m.stat}` : `${share()} ${m.stat}`;
}

/** A conditional modifier in words: "+1 damage against Stunned or Hobbled foes", "Mend: heals 50% more on an ally below 25% HP". */
export function describeConditional(m: ConditionalModifier): string {
  const body = `${amountText(m)} ${m.when.map((c) => conditionText(c, m.stat === 'healing')).join(' and ')}`;
  if (m.abilities === undefined) return body;
  const names = m.abilities.map((id) => (ABILITIES.has(id) ? ABILITIES.get(id).name : id)).join(', ');
  return `${names}: ${body}`;
}

/** What a `removeStatus` effect does, in words: "removes Rooted, Hobbled and Chilled", "strips every helpful status". */
export function removalText(e: Extract<Effect, { kind: 'removeStatus' }>): string {
  if (e.statuses !== undefined) return `removes ${joinWords(e.statuses.map(statusName), 'and')}`;
  const verb = e.which === 'helpful' ? 'strips' : 'washes away';
  const kind = e.which === 'helpful' ? 'helpful' : 'harmful';
  if (e.max === undefined) return `${verb} every ${kind} status`;
  return `${verb} ${e.max === 1 ? 'one' : e.max} ${kind} ${e.max === 1 ? 'status' : 'statuses'}`;
}
