/**
 * The goal line (ETH-227, CLAUDE.md §1): the one Town upgrade the player is working toward, the one
 * they pinned or else the closest one. Pure: profile in, goal or new profile out. Only banked
 * currency counts here; what a run has at risk is the UI's to show beside it, so the pick holds
 * still during a run.
 */
import { UPGRADES } from '../content';
import type { UpgradeNodeDef } from '../content';
import type { Currencies, CurrencyId } from './currencies';
import { isMilestoneOpen } from './milestones';
import type { Profile } from './profile';
import { canPurchase, nextRankCost, rankOf } from './upgrades';
import type { PurchaseCheck } from './upgrades';

/** One currency of a goal's price. */
export interface GoalPart {
  readonly currency: CurrencyId;
  /** The deity, for Favor. */
  readonly deity?: string;
  readonly price: number;
  /** Banked. */
  readonly have: number;
}

export interface Goal {
  readonly node: UpgradeNodeDef;
  /** The rank being worked toward: 1 for a node not owned yet. */
  readonly rank: number;
  readonly pinned: boolean;
  /** Every currency of the price; empty for a free node. */
  readonly parts: readonly GoalPart[];
  /** The currency furthest from its price, the one the line shows; `null` for a free node. */
  readonly main: GoalPart | null;
  /** `canPurchase`'s answer with the profile's currencies: ok, short of currency, or blocked and why. */
  readonly check: PurchaseCheck;
}

/** How much of `part`'s price is banked, 0 to 1. */
export function bankedShare(part: GoalPart): number {
  return part.price <= 0 ? 1 : Math.min(1, part.have / part.price);
}

function partsOf(cost: Currencies, have: Currencies): GoalPart[] {
  const parts: GoalPart[] = [];
  for (const currency of ['renown', 'trophies', 'fragments'] as const) {
    if (cost[currency] > 0) parts.push({ currency, price: cost[currency], have: have[currency] });
  }
  for (const [deity, price] of Object.entries(cost.favor)) {
    if (price > 0) parts.push({ currency: 'favor', deity, price, have: have.favor[deity] ?? 0 });
  }
  return parts;
}

function furthest(parts: readonly GoalPart[]): GoalPart | null {
  return parts.reduce<GoalPart | null>((worst, part) => (worst === null || bankedShare(part) < bankedShare(worst) ? part : worst), null);
}

/**
 * Whether `nodeId` can be a goal: the Town shows its tree (a locked building's panel has none) and
 * there is a rank of it left to buy. A locked tier, a sealed node or an unmet prerequisite is still
 * shown, so it can be pinned.
 */
export function canBeGoal(profile: Profile, nodeId: string): boolean {
  return nextRankCost(profile, nodeId) !== null && isMilestoneOpen(profile, UPGRADES.get(nodeId).building);
}

function goalFor(profile: Profile, node: UpgradeNodeDef, pinned: boolean): Goal {
  const parts = partsOf(nextRankCost(profile, node.id) as Currencies, profile.currencies);
  return { node, rank: rankOf(profile, node.id) + 1, pinned, parts, main: furthest(parts), check: canPurchase(profile, node.id) };
}

const total = (goal: Goal): number => goal.parts.reduce((sum, p) => sum + p.price, 0);
const share = (goal: Goal): number => (goal.main === null ? 1 : bankedShare(goal.main));

/**
 * The automatic pick: among the upgrades that lack nothing but currency, the highest banked share
 * of its next price, then the cheaper, then content order. Affordable ones are passed over while
 * another is left; if none is, the cheapest of them.
 */
function pickGoal(profile: Profile): Goal | null {
  const candidates = UPGRADES.all()
    .filter((node) => canBeGoal(profile, node.id))
    .map((node) => goalFor(profile, node, false));
  const short = candidates.filter((g) => !g.check.ok && g.check.status === 'expensive');
  // `sort` is stable, so equal goals keep content order.
  if (short.length > 0) return short.sort((a, b) => share(b) - share(a) || total(a) - total(b))[0] ?? null;
  return candidates.filter((g) => g.check.ok).sort((a, b) => total(a) - total(b))[0] ?? null;
}

/**
 * The goal to show: the pinned upgrade, else the automatic pick, else `null` with nothing left to
 * buy. A pin that can't be a goal (gone from content, fully bought, not shown) is ignored.
 *
 * `pickWith` picks the goal as of another balance (the run summary: what was banked before the
 * run); the goal returned is always measured against the profile's own currencies.
 */
export function currentGoal(profile: Profile, pickWith: Currencies = profile.currencies): Goal | null {
  const { pinned } = profile.goal;
  if (pinned !== null && canBeGoal(profile, pinned)) return goalFor(profile, UPGRADES.get(pinned), true);
  const picked = pickGoal({ ...profile, currencies: pickWith });
  return picked === null ? null : goalFor(profile, picked.node, false);
}

/** Pins `nodeId` as the goal, or unpins with `null`. Throws a `RangeError` if it can't be a goal. */
export function pinGoal(profile: Profile, nodeId: string | null): Profile {
  if (nodeId !== null && !canBeGoal(profile, nodeId)) throw new RangeError(`"${nodeId}" can't be pinned as a goal.`);
  return { ...profile, goal: { pinned: nodeId } };
}
