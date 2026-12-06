/**
 * Random talent builds (ETH-217). There are no class default builds: a random recruit rolls one
 * from the guild's Mastery points, and a lost adventurer found in the dungeon (ETH-089) gets one
 * tree in full. Both are pure and take an `Rng`, so the sim, meta and harness share one rule set.
 */
import type { Rng } from '../core';
import { canSpendPoint, pointsSpent, spendPoint, talentBuildProblems, talentRank } from './talentBuild';
import type { TalentBuild } from './talentBuild';
import { classTalentTrees, MASTERY_TALENT_CAP, talentMaxRank, treeTalents } from './talents';
import type { TalentDef } from './talents';

/** Ids on any capstone's `requires` chain in `nodes`: picking them keeps a capstone in reach. */
function capstoneChain(nodes: readonly TalentDef[]): ReadonlySet<string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain = new Set<string>();
  const stack = nodes.filter((n) => n.kind === 'capstone').flatMap((n) => [...(n.requires ?? [])]);
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (chain.has(id)) continue;
    chain.add(id);
    stack.push(...(byId.get(id)?.requires ?? []));
  }
  return chain;
}

/**
 * Races one tree: the RNG only picks a node (among those that can take a point now, in the deepest
 * row open, preferring the capstone's `requires` chain), and that node then gets points until it is at
 * max rank or the budget runs out. Only then is the next node picked. Stops at the first capstone, when
 * nothing can take a point, or when `limit` is spent. Returns the new build.
 */
function raceTree(classId: string, treeId: string, start: TalentBuild, limit: number, rng: Rng): TalentBuild {
  const nodes = treeTalents(treeId);
  const chain = capstoneChain(nodes);
  let build = start;
  while (pointsSpent(build) < limit) {
    if (nodes.some((n) => n.kind === 'capstone' && talentRank(build, n.id) > 0)) break;
    const open = nodes.filter((n) => canSpendPoint(classId, build, n.id, limit).ok);
    if (open.length === 0) break;
    const deepest = Math.max(...open.map((n) => n.row));
    const row = open.filter((n) => n.row === deepest);
    const preferred = row.filter((n) => chain.has(n.id));
    const node = rng.pick(preferred.length > 0 ? preferred : row);
    while (talentRank(build, node.id) < talentMaxRank(node) && pointsSpent(build) < limit) {
      build = spendPoint(classId, build, node.id, limit);
    }
  }
  return build;
}

/**
 * A random recruit's build: spends exactly `budget` Mastery points (at most 40) when the trees can
 * take them, never more. Picks one of the class's trees (all equally likely) and races it to its
 * capstone, then starts another tree the same way until the points run out. A tree that gets stuck
 * before its capstone hands over to the next one.
 */
export function rollRecruitBuild(classId: string, budget: number, rng: Rng): Record<string, number> {
  const limit = Math.min(MASTERY_TALENT_CAP, Math.max(0, Math.floor(budget)));
  const open = classTalentTrees(classId).map((t) => t.id);
  let build: TalentBuild = {};
  while (pointsSpent(build) < limit && open.length > 0) {
    const treeId = rng.pick(open);
    open.splice(open.indexOf(treeId), 1);
    build = raceTree(classId, treeId, build, limit, rng);
  }
  return { ...build };
}

/**
 * One tree in full, capstone included, whatever the guild's Mastery (ETH-089's found adventurer):
 * every node at max rank, with one random side of each pick-one group. `treeId` names the tree,
 * or a random tree of the class is picked. Throws if the class has no tree or the result is not a
 * legal build (a content bug).
 */
export function fullTreeBuild(classId: string, rng: Rng, treeId?: string): Record<string, number> {
  const trees = classTalentTrees(classId);
  const tree = treeId === undefined ? (trees.length === 0 ? undefined : rng.pick(trees)) : trees.find((t) => t.id === treeId);
  if (tree === undefined) throw new RangeError(`No talent tree for class "${classId}"${treeId === undefined ? '' : ` named "${treeId}"`}`);
  // A locked placeholder (ETH-203) is not part of a full tree.
  const nodes = treeTalents(tree.id).filter((n) => n.locked === undefined);
  const groups = new Map<string, TalentDef[]>();
  for (const n of nodes) if (n.exclusiveGroup !== undefined) groups.set(n.exclusiveGroup, [...(groups.get(n.exclusiveGroup) ?? []), n]);
  const dropped = new Set<string>();
  for (const members of groups.values()) {
    const kept = rng.pick(members);
    for (const m of members) if (m !== kept) dropped.add(m.id);
  }
  const build: Record<string, number> = {};
  for (const n of nodes) if (!dropped.has(n.id)) build[n.id] = talentMaxRank(n);
  const problems = talentBuildProblems(classId, build);
  if (problems.length > 0) throw new RangeError(`Tree "${tree.id}" in full is not a legal build: ${problems.join('; ')}`);
  return build;
}
