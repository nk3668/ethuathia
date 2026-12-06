import { describe, expect, it } from 'vitest';
import {
  MASTERY_TALENT_CAP,
  TALENTS,
  classTalentTrees,
  fullTreeBuild,
  pointsInTree,
  pointsSpent,
  rollRecruitBuild,
  talentBuildProblems,
  talentMaxRank,
  talentRank,
  treeTalents,
} from '../../src/content';
import { Rng } from '../../src/core';

const CLASS = 'class.vanguard';
const rng = (seed: number) => Rng.seeded(seed, 'recruit-talents/0');
const trees = classTalentTrees(CLASS);

/** The tree ids a build has points in. */
const treesOf = (build: Record<string, number>) => trees.filter((t) => pointsInTree(build, t.id) > 0).map((t) => t.id);
const hasCapstone = (build: Record<string, number>, treeId: string) =>
  treeTalents(treeId).some((n) => n.kind === 'capstone' && talentRank(build, n.id) > 0);

describe('rollRecruitBuild (ETH-217)', () => {
  it('never exceeds the budget, spends it all, and is always a legal build', () => {
    for (let budget = 0; budget <= MASTERY_TALENT_CAP + 5; budget++) {
      for (let seed = 1; seed <= 25; seed++) {
        const build = rollRecruitBuild(CLASS, budget, rng(seed));
        const limit = Math.min(budget, MASTERY_TALENT_CAP);
        expect(pointsSpent(build)).toBe(limit);
        expect(talentBuildProblems(CLASS, build, limit)).toEqual([]);
      }
    }
  });

  it('returns the same build for the same seed and different builds across seeds', () => {
    expect(rollRecruitBuild(CLASS, 30, rng(7))).toEqual(rollRecruitBuild(CLASS, 30, rng(7)));
    const builds = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(rollRecruitBuild(CLASS, 30, rng(i + 1)))));
    expect(builds.size).toBeGreaterThan(5);
  });

  it('picks all three trees about equally often for the first tree', () => {
    const counts = new Map<string, number>();
    for (let seed = 1; seed <= 300; seed++) {
      const [first] = treesOf(rollRecruitBuild(CLASS, 4, rng(seed)));
      counts.set(first as string, (counts.get(first as string) ?? 0) + 1);
    }
    expect(counts.size).toBe(trees.length);
    for (const n of counts.values()) expect(n).toBeGreaterThan(60);
  });

  it('fills a picked node to max rank before another node gets a point, unless the budget runs out', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const build = rollRecruitBuild(CLASS, 5 + (seed % 30), rng(seed));
      const partial = Object.keys(build).filter((id) => (build[id] ?? 0) < talentMaxRank(TALENTS.get(id)));
      // At most the one node the budget ran out on may sit below its max rank.
      expect(partial.length).toBeLessThanOrEqual(1);
    }
  });

  it('takes one side of each pick-one row', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const build = rollRecruitBuild(CLASS, 40, rng(seed));
      const groups = new Set<string>();
      for (const id of Object.keys(build)) {
        const g = TALENTS.get(id).exclusiveGroup;
        if (g === undefined) continue;
        expect(groups.has(g)).toBe(false);
        groups.add(g);
      }
    }
  });

  it('goes for the deepest open row: points past a gate land in the row it opens', () => {
    const deepestRow = (build: Record<string, number>) => Math.max(...Object.keys(build).map((id) => TALENTS.get(id).row));
    for (let seed = 1; seed <= 40; seed++) {
      // Rows open at 4, 8, 13 and 20 points below them; a rank-5 node in progress may overshoot a gate by up to 4 before the next pick.
      expect(deepestRow(rollRecruitBuild(CLASS, 9, rng(seed)))).toBeGreaterThanOrEqual(2);
      expect(deepestRow(rollRecruitBuild(CLASS, 13, rng(seed)))).toBeGreaterThanOrEqual(3);
      expect(deepestRow(rollRecruitBuild(CLASS, 18, rng(seed)))).toBeGreaterThanOrEqual(4);
    }
  });

  it('reaches a capstone once the budget allows it, and starts a second tree only after one', () => {
    let reached21 = 0;
    for (let seed = 1; seed <= 80; seed++) {
      // A node filled to rank 5 (e.g. Drilled Reflexes) can overshoot the 20-point gate by 4, so 25 points always reach it.
      const b25 = rollRecruitBuild(CLASS, 25, rng(seed));
      expect(treesOf(b25).some((t) => hasCapstone(b25, t))).toBe(true);
      // 21 points reach it when the gate points land exactly on 20, and never overspend.
      const b21 = rollRecruitBuild(CLASS, 21, rng(seed));
      expect(pointsSpent(b21)).toBe(21);
      if (treesOf(b21).some((t) => hasCapstone(b21, t))) reached21++;
      const b20 = rollRecruitBuild(CLASS, 20, rng(seed));
      expect(treesOf(b20).some((t) => hasCapstone(b20, t))).toBe(false);

      const b40 = rollRecruitBuild(CLASS, 40, rng(seed));
      expect(treesOf(b40).some((t) => hasCapstone(b40, t))).toBe(true);
      // A second tree gets points only once the first has its capstone: at most one tree lacks one.
      expect(treesOf(b40).filter((t) => !hasCapstone(b40, t)).length).toBeLessThanOrEqual(1);
    }
    expect(reached21).toBeGreaterThan(0);
  });
});

describe('fullTreeBuild (ETH-217, for ETH-089)', () => {
  it('is a legal build with the capstone and one side of each pick-one, in any tree', () => {
    for (const tree of trees) {
      for (let seed = 1; seed <= 20; seed++) {
        const build = fullTreeBuild(CLASS, rng(seed), tree.id);
        expect(talentBuildProblems(CLASS, build)).toEqual([]);
        expect(treesOf(build)).toEqual([tree.id]);
        expect(hasCapstone(build, tree.id)).toBe(true);
        const groups = new Map<string, number>();
        for (const id of Object.keys(build)) {
          const g = TALENTS.get(id).exclusiveGroup;
          if (g !== undefined) groups.set(g, (groups.get(g) ?? 0) + 1);
        }
        for (const n of groups.values()) expect(n).toBe(1);
        for (const [id, rank] of Object.entries(build)) expect(rank).toBe(talentMaxRank(TALENTS.get(id)));
      }
    }
  });

  it('picks a random tree when none is named and varies the pick-one side', () => {
    const seen = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(fullTreeBuild(CLASS, rng(i + 1)))));
    expect(seen.size).toBeGreaterThan(3);
    expect(() => fullTreeBuild('class.nobody', rng(1))).toThrow(/No talent tree/);
  });
});
