/**
 * Profile-aware talent helpers (ETH-088): ownership gate (`upgrade.training_grounds`), Mastery
 * point budget, and deterministic validation/filtering (`playableTalents`) over pure `content` rules.
 */
import {
  canRemovePoint,
  canSpendPoint,
  classTalentTrees,
  defaultTalentBuild,
  pointsBelowRow,
  pointsInTree,
  pointsSpent,
  removePoint,
  resetTalents,
  resetTalentTree,
  spendPoint,
  talentBuildProblems,
  talentMaxRank,
  talentRank,
  talentStatus,
  treeTalents,
} from '../content';
import type { SpendCheck, TalentBuild, TalentStatus } from '../content';
import { masteryOf } from './mastery';
import type { Profile } from './profile';
import { capacity } from './upgrades';

export type { SpendCheck, TalentBuild, TalentStatus };
export {
  canRemovePoint,
  canSpendPoint,
  defaultTalentBuild,
  pointsBelowRow,
  pointsInTree,
  pointsSpent,
  removePoint,
  resetTalents,
  resetTalentTree,
  spendPoint,
  talentBuildProblems,
  talentRank,
  talentStatus,
};

/** True once the guild owns Training Grounds (`upgrade.training_grounds`). */
export function ownsTalentTrees(profile: Pick<Profile, 'upgrades'>): boolean {
  return capacity(profile, 'talentTrees', 0) > 0;
}

/** Spendable talent points (0..40) for `classId` from the profile's Class Mastery. */
export function talentBudget(profile: Pick<Profile, 'mastery'>, classId: string): number {
  return masteryOf(profile, classId).points;
}

/**
 * Normalizes a stored or imported `build` for `classId` against `profile`, keeping only valid
 * points within the budget (dropping unknown, wrong-class, locked-row, unmet-prerequisite,
 * exclusive-group conflicts, or excess points deterministically).
 */
export function playableTalents(
  profile: Pick<Profile, 'upgrades' | 'mastery'>,
  classId: string,
  build: TalentBuild | undefined,
  options?: { readonly budget?: number; readonly requireOwned?: boolean },
): Record<string, number> {
  if (build === undefined) return {};
  if (options?.requireOwned !== false && !ownsTalentTrees(profile)) return {};
  const budget = Math.max(0, Math.floor(options?.budget ?? talentBudget(profile, classId)));
  if (budget === 0) return {};

  const orderedNodes = classTalentTrees(classId).flatMap((t) => treeTalents(t.id));
  const wanted = new Map<string, number>();
  for (const node of orderedNodes) {
    const raw = build[node.id];
    if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0) {
      wanted.set(node.id, Math.min(raw, talentMaxRank(node)));
    }
  }
  if (wanted.size === 0) return {};

  let out: Record<string, number> = {};
  let progressed = true;
  while (progressed && pointsSpent(out) < budget) {
    progressed = false;
    for (const node of orderedNodes) {
      const target = wanted.get(node.id) ?? 0;
      while ((out[node.id] ?? 0) < target && pointsSpent(out) < budget) {
        if (!canSpendPoint(classId, out, node.id, budget).ok) break;
        out = { ...out, [node.id]: (out[node.id] ?? 0) + 1 };
        progressed = true;
      }
    }
  }
  return out;
}

/**
 * Effective talent build for a chosen Prepare slot of `classId`: if `own` is explicit, normalizes
 * it via `playableTalents`; otherwise returns `defaultTalentBuild(classId, budget)` when budget > 0.
 * Always `{}` when Training Grounds is not yet owned.
 */
export function effectiveSlotTalents(
  profile: Pick<Profile, 'upgrades' | 'mastery'>,
  classId: string,
  own: TalentBuild | undefined,
): Record<string, number> {
  if (!ownsTalentTrees(profile)) return {};
  const budget = talentBudget(profile, classId);
  if (own !== undefined) return playableTalents(profile, classId, own, { budget });
  return budget > 0 ? defaultTalentBuild(classId, budget) : {};
}
