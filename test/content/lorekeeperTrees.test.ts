/**
 * The Lorekeeper's three talent trees (ETH-203, ETH-173) as content: shape, point totals, gates,
 * pick-ones, the unlocked Call Back capstone, and that every build the recruit roll or a full tree
 * makes is legal.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  abilityProblems,
  bundleSchema,
  canSpendPoint,
  classTalentTrees,
  fullTreeBuild,
  ITEM_CALLING_SALT,
  pointsInTree,
  pointsSpent,
  rollRecruitBuild,
  talentBuildProblems,
  talentMaxRank,
  talentStatus,
  TALENTS,
  tacticFitProblem,
  TACTICS,
  townSupplyProblems,
  treeTalents,
  triggerSchema,
} from '../../src/content';
import type { AbilityDef } from '../../src/content';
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

  it('holds 25, 25 and 25 spendable points (one side of each pick-one)', () => {
    const totals = trees.map((t) => pointsSpent(fullTreeBuild(CLASS, rng(1), t.id)));
    expect(totals).toEqual([25, 25, 25]);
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

  it('has 3 or 4 talent abilities per tree, and all three trees end in a capstone ability', () => {
    const abilityNodes = (id: string) => treeTalents(id).filter((n) => n.grants.some((g) => g.kind === 'ability'));
    expect(abilityNodes('talent_tree.lorekeeper_mending')).toHaveLength(3);
    expect(abilityNodes('talent_tree.lorekeeper_hexcraft')).toHaveLength(4);
    expect(abilityNodes('talent_tree.lorekeeper_insight')).toHaveLength(4);
    for (const id of ['talent_tree.lorekeeper_mending', 'talent_tree.lorekeeper_hexcraft', 'talent_tree.lorekeeper_insight']) {
      expect(treeTalents(id).filter((n) => n.kind === 'capstone')).toHaveLength(1);
    }
  });

  it('every rank-1 ability node is reachable: the full tree build is legal', () => {
    for (const tree of trees) for (let seed = 1; seed <= 20; seed++) expect(talentBuildProblems(CLASS, fullTreeBuild(CLASS, rng(seed), tree.id))).toEqual([]);
  });
});

describe('the Call Back capstone (ETH-173)', () => {
  const callBack = TALENTS.get('talent.lorekeeper_call_back');

  it('sits in row 5 of Mending and grants ability.call_back', () => {
    expect(callBack).toMatchObject({ tree: 'talent_tree.lorekeeper_mending', row: 5, column: 0, kind: 'capstone' });
    expect(callBack.locked).toBeUndefined();
    expect(callBack.grants).toEqual([{ kind: 'ability', ability: 'ability.call_back' }]);
  });

  it('can be bought once 20 points are spent in Mending', () => {
    const full = fullTreeBuild(CLASS, rng(3), 'talent_tree.lorekeeper_mending');
    expect(pointsInTree(full, 'talent_tree.lorekeeper_mending')).toBe(25);
    expect(full[callBack.id]).toBe(1);
    expect(talentBuildProblems(CLASS, full)).toEqual([]);
    const { [callBack.id]: _drop, ...withoutCapstone } = full;
    void _drop;
    expect(pointsInTree(withoutCapstone, 'talent_tree.lorekeeper_mending')).toBe(24);
    expect(canSpendPoint(CLASS, withoutCapstone, callBack.id, 40)).toEqual({ ok: true });
    expect(talentStatus(CLASS, withoutCapstone, callBack.id, 40)).toBe('available');
  });

  it('is reachable in full tree builds and recruit rolls', () => {
    let seenInRoll = false;
    for (let seed = 1; seed <= 60; seed++) {
      expect(fullTreeBuild(CLASS, rng(seed), 'talent_tree.lorekeeper_mending')[callBack.id]).toBe(1);
      for (const budget of [10, 23, 40]) {
        const build = rollRecruitBuild(CLASS, budget, rng(seed));
        if (build[callBack.id] === 1) seenInRoll = true;
        expect(talentBuildProblems(CLASS, build, budget)).toEqual([]);
        expect(pointsSpent(build)).toBeLessThanOrEqual(budget);
      }
    }
    expect(seenInRoll).toBe(true);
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

describe('revive & townSupply content validation (PR #187 review)', () => {
  const baseCallBack = ABILITIES.get('ability.call_back');

  it('abilityProblems rejects revive without to: "other" and revive on triggered abilities', () => {
    const missingTo: AbilityDef = {
      ...baseCallBack,
      id: 'ability.test_revive_no_to',
      effects: [{ effect: { kind: 'revive', hpShare: 0.5 } }],
    };
    expect(abilityProblems(missingTo)).toContain("effects[0]: revive requires to: 'other'");

    const triggeredRevive: AbilityDef = {
      id: 'ability.test_triggered_revive',
      name: 'Triggered Revive',
      description: 'Invalid triggered revive',
      tags: [],
      abilityTags: ['heal'],
      cooldown: 1,
      trigger: 'kill',
      effects: [{ effect: { kind: 'revive', hpShare: 0.5, to: 'other' } }],
    };
    expect(abilityProblems(triggeredRevive)).toContain('a triggered ability cannot use revive');
  });

  it('bundleSchema and triggerSchema reject revive effects', () => {
    const reviveEffect = { kind: 'revive', hpShare: 0.5, to: 'other' };
    expect(bundleSchema.safeParse({ effects: [reviveEffect] }).success).toBe(false);
    expect(triggerSchema.safeParse({ on: 'trigger.turn_start', effects: [reviveEffect] }).success).toBe(false);
    expect(bundleSchema.safeParse({ triggers: [{ on: 'trigger.turn_start', effects: [reviveEffect] }] }).success).toBe(false);
  });

  it('townSupplyProblems catches invalid items, non-reagents, duplicates, bad costs, invalid maxStock/maxPack, and empty descriptions', () => {
    expect(townSupplyProblems()).toEqual([]);

    const valid = {
      item: ITEM_CALLING_SALT.id,
      cost: { trophies: 100 },
      maxStock: 5,
      maxPack: 2,
      description: 'Valid description.',
    };

    expect(townSupplyProblems([{ ...valid, item: 'item.does_not_exist' }]).some((p) => p.includes('unknown item'))).toBe(true);
    expect(townSupplyProblems([{ ...valid, item: 'item.mending_draught' }]).some((p) => p.includes('reagent'))).toBe(true);
    expect(townSupplyProblems([valid, valid]).some((p) => p.includes('duplicate item'))).toBe(true);
    expect(townSupplyProblems([{ ...valid, cost: {} }]).some((p) => p.includes('cost must not be empty'))).toBe(true);
    expect(townSupplyProblems([{ ...valid, cost: { gold: 10 } }]).some((p) => p.includes('invalid cost currency'))).toBe(true);
    expect(townSupplyProblems([{ ...valid, cost: { renown: 0 } }]).some((p) => p.includes('positive integer'))).toBe(true);
    expect(townSupplyProblems([{ ...valid, maxStock: 0 }]).some((p) => p.includes('maxStock'))).toBe(true);
    expect(townSupplyProblems([{ ...valid, maxPack: 6, maxStock: 5 }]).some((p) => p.includes('maxPack (6) must not exceed maxStock (5)'))).toBe(true);
    expect(townSupplyProblems([{ ...valid, description: '   ' }]).some((p) => p.includes('description'))).toBe(true);
    // Valid favor currency should pass
    expect(townSupplyProblems([{ ...valid, cost: { 'favor:deity.hearthmother': 5 } }])).toEqual([]);
  });
});
