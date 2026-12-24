/** The words and numbers of the goal line (ETH-227); its components are in `GoalParts.tsx`. */
import { DEITIES, maxRank, rankNumeral } from '../../content';
import { bankedShare, CURRENCY_INFO } from '../../meta';
import type { Currencies, Goal, GoalPart } from '../../meta';

/** "Hardy Recruits II": a ranked node is named with the numeral of the rank being worked toward. */
export function goalName(goal: Goal): string {
  return maxRank(goal.node) > 1 ? `${goal.node.name} ${rankNumeral(goal.rank)}` : goal.node.name;
}

export function partName(part: GoalPart): string {
  const name = CURRENCY_INFO[part.currency].name;
  if (part.deity === undefined) return name;
  return `${name} of ${DEITIES.has(part.deity) ? DEITIES.get(part.deity).name : part.deity}`;
}

/** How much of `part`'s currency is in `amounts` (a balance, or what a run has at risk). */
export function amountOf(amounts: Currencies, part: GoalPart): number {
  if (part.currency !== 'favor') return amounts[part.currency];
  return amounts.favor[part.deity ?? ''] ?? 0;
}

/** Why the goal can't be bought, other than for currency; `null` when nothing blocks it. */
export function blockReason(goal: Goal): string | null {
  return goal.check.ok || goal.check.status === 'expensive' ? null : goal.check.reason;
}

/** Whole percent of the price banked, rounded down so 100% always means all of it. */
export function percentBanked(part: GoalPart): number {
  return Math.floor(bankedShare(part) * 100);
}
