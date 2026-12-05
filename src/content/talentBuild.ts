/**
 * Pure talent build engine (ETH-088): point budgets, row gates, pick-one rules, prerequisites,
 * spend/remove/reset operations, default class builds, and validation. Lives in `src/content`
 * so `meta`, `sim`, `ui`, and `tools` all share one rule set without cross-layer imports.
 */
import {
  classTalentOrder,
  classTalentTrees,
  MASTERY_TALENT_CAP,
  TALENT_TREES,
  TALENTS,
  talentMaxRank,
  talentRowGate,
} from './talents';
import type { TalentDef } from './talents';
import { pointsBelowRowWith, spendStepProblem } from './talentChecks';

/** Canonical sparse map of spent talent ranks (`talent.*` id -> positive integer rank). */
export type TalentBuild = Readonly<Record<string, number>>;

export type TalentStatus = 'maxed' | 'ranked' | 'available' | 'excluded' | 'locked';

export type SpendCheck = { readonly ok: true } | { readonly ok: false; readonly reason: string };

function talentMap(): ReadonlyMap<string, TalentDef> {
  return new Map(TALENTS.all().map((t) => [t.id, t]));
}

/** Current rank of `talentId` in `build` (0 when absent). */
export function talentRank(build: TalentBuild, talentId: string): number {
  return build[talentId] ?? 0;
}

/** Total points spent across all trees in `build`. */
export function pointsSpent(build: TalentBuild): number {
  let total = 0;
  for (const rank of Object.values(build)) if (rank > 0) total += rank;
  return total;
}

/** Total points spent inside `treeId`. */
export function pointsInTree(build: TalentBuild, treeId: string): number {
  let total = 0;
  for (const [id, rank] of Object.entries(build)) {
    if (rank > 0 && TALENTS.has(id) && TALENTS.get(id).tree === treeId) total += rank;
  }
  return total;
}

/** Total points spent strictly in rows `< row` of `treeId`. */
export function pointsBelowRow(build: TalentBuild, treeId: string, row: number): number {
  return pointsBelowRowWith(build, treeId, row, talentMap());
}

function classOwnsTalent(classId: string, def: TalentDef): boolean {
  return TALENT_TREES.has(def.tree) && TALENT_TREES.get(def.tree).classId === classId;
}

/** Whether 1 point can be spent in `talentId` for `classId` within `budget`, else why not. */
export function canSpendPoint(
  classId: string,
  build: TalentBuild,
  talentId: string,
  budget = MASTERY_TALENT_CAP,
): SpendCheck {
  if (!TALENTS.has(talentId)) return { ok: false, reason: `Unknown talent "${talentId}".` };
  const def = TALENTS.get(talentId);
  if (!classOwnsTalent(classId, def)) return { ok: false, reason: `${def.name} does not belong to this class.` };
  const rank = talentRank(build, talentId);
  const max = talentMaxRank(def);
  if (rank >= max) return { ok: false, reason: `${def.name} is already at max rank (${max}).` };
  if (pointsSpent(build) >= budget) {
    return {
      ok: false,
      reason: budget === 0 ? 'No Mastery talent points yet.' : `All ${budget} available talent points are spent.`,
    };
  }
  const stepIssue = spendStepProblem(build, def, talentMap());
  return stepIssue === null ? { ok: true } : { ok: false, reason: stepIssue };
}

/** Returns a new canonical build with 1 rank added to `talentId`. Throws `RangeError` if illegal. */
export function spendPoint(
  classId: string,
  build: TalentBuild,
  talentId: string,
  budget = MASTERY_TALENT_CAP,
): TalentBuild {
  const check = canSpendPoint(classId, build, talentId, budget);
  if (!check.ok) throw new RangeError(check.reason);
  return { ...build, [talentId]: talentRank(build, talentId) + 1 };
}

/** Whether 1 point can be refunded from `talentId` without breaking prerequisites or deeper row gates. */
export function canRemovePoint(classId: string, build: TalentBuild, talentId: string): SpendCheck {
  if (!TALENTS.has(talentId)) return { ok: false, reason: `Unknown talent "${talentId}".` };
  const def = TALENTS.get(talentId);
  if (!classOwnsTalent(classId, def)) return { ok: false, reason: `${def.name} does not belong to this class.` };
  const rank = talentRank(build, talentId);
  if (rank <= 0) return { ok: false, reason: `${def.name} has no spent points.` };

  const treeNodes = TALENTS.all().filter((t) => t.tree === def.tree);
  if (rank === 1) {
    const dependent = treeNodes.find((t) => talentRank(build, t.id) > 0 && (t.requires ?? []).includes(def.id));
    if (dependent !== undefined) {
      return { ok: false, reason: `Needed as a prerequisite for ${dependent.name}.` };
    }
  }

  // Simulate decrement and ensure no deeper row with spent points loses its gate.
  const byId = talentMap();
  const next = { ...build, [talentId]: rank - 1 };
  for (const node of treeNodes) {
    if ((next[node.id] ?? 0) <= 0 || node.row <= def.row) continue;
    const gate = talentRowGate(node.row);
    if (pointsBelowRowWith(next, def.tree, node.row, byId) < gate) {
      return { ok: false, reason: `Needed to keep row ${node.row} open (${node.name} needs ${gate} earlier points).` };
    }
  }
  return { ok: true };
}

/** Returns a new canonical build with 1 rank removed from `talentId`. Throws `RangeError` if illegal. */
export function removePoint(classId: string, build: TalentBuild, talentId: string): TalentBuild {
  const check = canRemovePoint(classId, build, talentId);
  if (!check.ok) throw new RangeError(check.reason);
  const nextRank = talentRank(build, talentId) - 1;
  const out: Record<string, number> = {};
  for (const [id, r] of Object.entries(build)) {
    const kept = id === talentId ? nextRank : r;
    if (kept > 0) out[id] = kept;
  }
  return out;
}

/** Returns `build` with every point in `treeId` cleared (does not leave dangling same-tree requirements or gates). */
export function resetTalentTree(build: TalentBuild, treeId: string): TalentBuild {
  const out: Record<string, number> = {};
  for (const [id, rank] of Object.entries(build)) {
    if (rank <= 0) continue;
    if (TALENTS.has(id) && TALENTS.get(id).tree === treeId) continue;
    out[id] = rank;
  }
  return out;
}

/** Returns an empty talent build. */
export function resetTalents(): TalentBuild {
  return {};
}

/** Display status of `talentId` under `build` and `budget`. */
export function talentStatus(classId: string, build: TalentBuild, talentId: string, budget = MASTERY_TALENT_CAP): TalentStatus {
  if (!TALENTS.has(talentId)) return 'locked';
  const def = TALENTS.get(talentId);
  const rank = talentRank(build, talentId);
  const max = talentMaxRank(def);
  if (rank >= max) return 'maxed';
  if (rank > 0) return 'ranked';
  if (def.exclusiveGroup !== undefined) {
    const excluded = TALENTS.all().some(
      (other) => other.id !== def.id && other.exclusiveGroup === def.exclusiveGroup && talentRank(build, other.id) > 0,
    );
    if (excluded) return 'excluded';
  }
  return canSpendPoint(classId, build, talentId, budget).ok ? 'available' : 'locked';
}

/** Default build for `classId` spending up to `Math.min(budget, order.length)` points from `TALENT_DEFAULTS`. */
export function defaultTalentBuild(classId: string, budget = MASTERY_TALENT_CAP): Record<string, number> {
  const limit = Math.min(MASTERY_TALENT_CAP, Math.max(0, Math.floor(budget)));
  const order = classTalentOrder(classId);
  const out: Record<string, number> = {};
  for (let i = 0; i < Math.min(limit, order.length); i++) {
    const id = order[i] as string;
    if (!TALENTS.has(id)) continue;
    out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

/** Problems with `build` for `classId` within `budget` (empty means legal). */
export function talentBuildProblems(
  classId: string,
  build: TalentBuild | undefined,
  budget = MASTERY_TALENT_CAP,
): string[] {
  if (build === undefined) return [];
  const problems: string[] = [];
  const classTrees = new Set(classTalentTrees(classId).map((t) => t.id));
  const byId = talentMap();
  let spent = 0;

  for (const [id, rank] of Object.entries(build)) {
    if (!Number.isSafeInteger(rank) || rank <= 0) {
      problems.push(`talent "${id}" has invalid rank ${String(rank)}`);
      continue;
    }
    spent += rank;
    const def = byId.get(id);
    if (def === undefined) {
      problems.push(`unknown talent "${id}"`);
      continue;
    }
    if (!classTrees.has(def.tree)) {
      problems.push(`talent "${id}" belongs to tree "${def.tree}", not class "${classId}"`);
      continue;
    }
    const max = talentMaxRank(def);
    if (rank > max) problems.push(`talent "${id}" has rank ${rank}, max ${max}`);
    const gate = talentRowGate(def.row);
    const earlier = pointsBelowRowWith(build, def.tree, def.row, byId);
    if (earlier < gate) {
      problems.push(`talent "${id}" row ${def.row} requires ${gate} earlier points in "${def.tree}" (has ${earlier})`);
    }
    for (const reqId of def.requires ?? []) {
      if ((build[reqId] ?? 0) < 1) problems.push(`talent "${id}" requires "${reqId}"`);
    }
    if (def.exclusiveGroup !== undefined) {
      for (const peer of byId.values()) {
        if (peer.id !== def.id && peer.exclusiveGroup === def.exclusiveGroup && (build[peer.id] ?? 0) > 0 && peer.id > def.id) {
          problems.push(`talent "${id}" conflicts with exclusive peer "${peer.id}"`);
        }
      }
    }
  }

  if (spent > budget) problems.push(`build spends ${spent} talent points, max ${budget}`);
  return problems;
}
