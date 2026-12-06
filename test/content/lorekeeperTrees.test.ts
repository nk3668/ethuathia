/**
 * The Lorekeeper's three talent trees (ETH-203) as content: shape, point totals, gates, pick-ones,
 * the locked Call Back placeholder, and that every build the recruit roll or a full tree makes is legal.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  canSpendPoint,
  classTalentTrees,
  fullTreeBuild,
  pointsInTree,
  pointsSpent,
  rollRecruitBuild,
  talentBuildProblems,
  talentMaxRank,
  talentStatus,
  TALENTS,
  tacticFitProblem,
  TACTICS,
  treeTalents,
} from '../../src/content';
import { Rng } from '../../src/core';
import { checkGame } from '../../src/sim';

const CLASS = 'class.lorekeeper';
const trees = classTalentTrees(CLASS);
const rng = (seed: number) => Rng.seeded(seed, 'lorekeeper-trees');

describe('Lorekeeper trees', () => {
  it('has Mending, Hexcraft and Insight in order, and the content checks pass', () => {
    expect(trees.map((t) => t.id)).toEqual(['talent_tree.lorekeeper_mending', 'talent_tree.lorekeeper_hexcraft', 'talent_tree.lorekeeper_insight']);
    expect(checkGame()).toEqual([]);
  });

  it('holds 24, 25 and 25 spendable points (one side of each pick-one, Call Back not counted)', () => {
    const totals = trees.map((t) => pointsSpent(fullTreeBuild(CLASS, rng(1), t.id)));
    expect(totals).toEqual([24, 25, 25]);
  });

  it('has exactly one pick-one pair in row 3 of each tree', () => {
    for (const tree of trees) {
      const groups = new Map<string, number>();
      for (const n of treeTalents(tree.id)) if (n.exclusiveGroup !== undefined) groups.set(n.exclusiveGroup, (groups.get(n.exclusiveGroup) ?? 0) + 1);
      expect([...groups.values()]).toEqual([2]);
      expect(treeTalents(tree.id).filter((n) => n.exclusiveGroup !== undefined).every((n) => n.row === 3)).toBe(true);
    }
  });

  it('gives every talent a description and a hint, and every granted ability exists', () => {
    for (const tree of trees) {
      for (const n of treeTalents(tree.id)) {
        expect(n.description.length, n.id).toBeGreaterThan(10);
        expect(n.hint?.length, n.id).toBeGreaterThan(0);
        for (const g of n.grants) if (g.kind === 'ability') expect(ABILITIES.has(g.ability), n.id).toBe(true);
      }
    }
  });

  it('has 3 or 4 talent abilities per tree counting Call Back, and Hexcraft and Insight end in a capstone ability', () => {
    const abilityNodes = (id: string) => treeTalents(id).filter((n) => n.grants.some((g) => g.kind === 'ability'));
    expect(abilityNodes('talent_tree.lorekeeper_mending')).toHaveLength(2);
    expect(abilityNodes('talent_tree.lorekeeper_hexcraft')).toHaveLength(4);
    expect(abilityNodes('talent_tree.lorekeeper_insight')).toHaveLength(4);
    for (const id of ['talent_tree.lorekeeper_hexcraft', 'talent_tree.lorekeeper_insight']) {
      expect(treeTalents(id).filter((n) => n.kind === 'capstone')).toHaveLength(1);
    }
  });

  it('every rank-1 ability node is reachable: the full tree build is legal', () => {
    for (const tree of trees) for (let seed = 1; seed <= 20; seed++) expect(talentBuildProblems(CLASS, fullTreeBuild(CLASS, rng(seed), tree.id))).toEqual([]);
  });
});

describe('the locked Call Back capstone (placeholder until ETH-173)', () => {
  const callBack = TALENTS.get('talent.lorekeeper_call_back');

  it('sits in row 5 of Mending, grants nothing, and says why it is locked', () => {
    expect(callBack).toMatchObject({ tree: 'talent_tree.lorekeeper_mending', row: 5, column: 0, kind: 'capstone' });
    expect(callBack.grants).toEqual([]);
    expect(callBack.locked).toContain('ETH-173');
    expect(callBack.description).toContain('ETH-173');
  });

  it('can never be bought, even with the gate points', () => {
    const full = fullTreeBuild(CLASS, rng(3), 'talent_tree.lorekeeper_mending');
    expect(pointsInTree(full, 'talent_tree.lorekeeper_mending')).toBeGreaterThanOrEqual(20);
    const check = canSpendPoint(CLASS, full, callBack.id, 40);
    expect(check.ok).toBe(false);
    expect(check.ok ? '' : check.reason).toContain('locked');
    expect(talentStatus(CLASS, full, callBack.id, 40)).toBe('locked');
    expect(talentBuildProblems(CLASS, { ...full, [callBack.id]: 1 })).toContainEqual(expect.stringContaining('locked'));
  });

  it('is never in a full tree or a recruit roll, and rolls spend their points anyway', () => {
    for (let seed = 1; seed <= 60; seed++) {
      expect(fullTreeBuild(CLASS, rng(seed), 'talent_tree.lorekeeper_mending')[callBack.id]).toBeUndefined();
      for (const budget of [10, 23, 40]) {
        const build = rollRecruitBuild(CLASS, budget, rng(seed));
        expect(build[callBack.id]).toBeUndefined();
        expect(talentBuildProblems(CLASS, build, budget)).toEqual([]);
        expect(pointsSpent(build)).toBeLessThanOrEqual(budget);
      }
    }
    // With enough points a roll fills a whole tree, so it does spend them all.
    expect(pointsSpent(rollRecruitBuild(CLASS, 40, rng(5)))).toBe(40);
  });
});

describe('the Hexer role', () => {
  const hexer = TACTICS.get('tactic.hexer');

  it('is a Lorekeeper-only role gated by the Frailty talent', () => {
    expect(tacticFitProblem(hexer, { classId: CLASS })?.reason).toBe('needsTalent');
    expect(tacticFitProblem(hexer, { classId: CLASS, talents: { 'talent.lorekeeper_frailty': 1 } })).toBeNull();
    expect(tacticFitProblem(hexer, { classId: 'class.vanguard', talents: { 'talent.lorekeeper_frailty': 1 } })?.reason).toBe('wrongClass');
    expect(talentMaxRank(TALENTS.get('talent.lorekeeper_frailty'))).toBe(1);
  });
});
