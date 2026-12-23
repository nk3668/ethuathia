import { describe, expect, it } from 'vitest';
import {
  CAPACITY_INFO,
  CONTENT_KINDS,
  HINT_REQUIRED_KINDS,
  TALENT_KIND,
  TALENT_ROW_GATES,
  TALENT_TREE_KIND,
  TALENT_TREES,
  TALENTS,
  UPGRADE_FIELD_INSTRUCTORS,
  UPGRADE_TRAINING_GROUNDS,
  canRemovePoint,
  canSpendPoint,
  checkTalentTrees,
  checkTalents,
  classTalentTrees,
  removePoint,
  spendPoint,
  talentMaxRank,
  treeTalents,
} from '../../src/content';
import type { AbilityDef, TalentDef, TalentTreeDef } from '../../src/content';
import { reachabilityProblems } from '../../tools/content-reachability';

const TEST_TREE = 'talent_tree.test_tree';

function sampleTalent(overrides: Partial<TalentDef> = {}): TalentDef {
  return {
    id: 'talent.test_node',
    name: 'Test Node',
    description: 'A long enough test description for talent validation.',
    hint: 'A test hint long enough for validation.',
    tags: [],
    tree: TEST_TREE,
    kind: 'passive',
    row: 1,
    column: 0,
    grants: [{ kind: 'bundle', bundle: { modifiers: [{ stat: 'hp', op: 'add', value: 2 }] } }],
    ...overrides,
  };
}

describe('talent content kinds and Vanguard trees (ETH-088, ETH-200)', () => {
  it('registers TALENT_TREE_KIND and TALENT_KIND in CONTENT_KINDS and HINT_REQUIRED_KINDS', () => {
    expect(CONTENT_KINDS).toContain(TALENT_TREE_KIND);
    expect(CONTENT_KINDS).toContain(TALENT_KIND);
    expect(HINT_REQUIRED_KINDS.has('talent')).toBe(true);
  });

  it('adds Training Grounds at Guild Hall row 3 column 3 and talentTrees capacity', () => {
    expect(CAPACITY_INFO.talentTrees).toEqual({
      name: 'Talent trees',
      about: 'Whether the class talent trees are open.',
    });
    expect(UPGRADE_TRAINING_GROUNDS.building).toBe('building.guild_hall');
    expect(UPGRADE_TRAINING_GROUNDS.tier).toBe(3);
    expect(UPGRADE_TRAINING_GROUNDS.column).toBe(3);
    expect(UPGRADE_TRAINING_GROUNDS.cost).toEqual({ renown: 1500 });
    expect(UPGRADE_TRAINING_GROUNDS.ranks).toBeUndefined();
    expect(UPGRADE_TRAINING_GROUNDS.requires).toEqual([UPGRADE_FIELD_INSTRUCTORS.id]);
    expect(UPGRADE_TRAINING_GROUNDS.exclusiveGroup).toBeUndefined();
    expect(UPGRADE_TRAINING_GROUNDS.grants).toEqual([{ kind: 'capacity', key: 'talentTrees', amount: 1 }]);
  });

  it('ships three Vanguard trees with 79 spendable points, 13 abilities, and valid structure', () => {
    const trees = classTalentTrees('class.vanguard');
    expect(trees.map((t) => t.name)).toEqual(['Bulwark', 'Warlord', 'Breaker']);
    expect(trees.map((t) => t.order)).toEqual([0, 1, 2]);

    const nodes = trees.flatMap((t) => treeTalents(t.id));
    expect(nodes.length).toBe(38);

    const groups = new Set<string>();
    let spendable = 0;
    const abilityIds = new Set<string>();
    for (const node of nodes) {
      if (node.exclusiveGroup !== undefined) {
        if (!groups.has(node.exclusiveGroup)) {
          groups.add(node.exclusiveGroup);
          spendable += talentMaxRank(node);
        }
      } else {
        spendable += talentMaxRank(node);
      }
      for (const grant of node.grants) {
        if (grant.kind === 'ability') abilityIds.add(grant.ability);
      }
    }
    expect(spendable).toBe(79);
    expect(abilityIds.size).toBe(13);
    expect(checkTalents(TALENTS.all())).toEqual([]);
    expect(checkTalentTrees(TALENT_TREES.all())).toEqual([]);
    expect(reachabilityProblems()).toEqual([]);
  });

  it('rejects malformed talent trees and structural rule violations', () => {
    const t1: TalentTreeDef = { id: 'talent_tree.a', name: 'A', description: 'Tree A description long enough.', tags: [], classId: 'class.vanguard', order: 0 };
    const t2: TalentTreeDef = { id: 'talent_tree.b', name: 'B', description: 'Tree B description long enough.', tags: [], classId: 'class.vanguard', order: 0 };
    expect(checkTalentTrees([t1, t2])).toContainEqual(expect.stringMatching(/already has a tree with order 0/));

    const dupCellA = sampleTalent({ id: 'talent.a', row: 1, column: 0 });
    const dupCellB = sampleTalent({ id: 'talent.b', row: 1, column: 0 });
    expect(checkTalents([dupCellA, dupCellB])).toContainEqual(expect.stringMatching(/already taken/));

    const sameRowA = sampleTalent({ id: 'talent.sr_a', row: 1, column: 0, requires: ['talent.sr_b'] });
    const sameRowB = sampleTalent({ id: 'talent.sr_b', row: 1, column: 1, requires: ['talent.sr_a'] });
    expect(checkTalents([sameRowA, sameRowB])).toContainEqual(expect.stringMatching(/forms a cycle/));

    const rankedAbility = sampleTalent({
      id: 'talent.r_ab',
      kind: 'ability',
      maxRank: 2,
      grants: [{ kind: 'ability', ability: 'ability.vanguard_taunt' }],
    });
    expect(checkTalents([rankedAbility])).toContainEqual(expect.stringMatching(/must have maxRank 1/));

    const badLen = sampleTalent({
      id: 'talent.bad_len',
      kind: 'upgrade',
      maxRank: 2,
      grants: [{ kind: 'abilityMod', abilities: ['ability.vanguard_taunt'], radiusByRank: [1] }],
    });
    expect(checkTalents([badLen])).toContainEqual(expect.stringMatching(/radiusByRank length 1 must match maxRank 2/));

    const badCooldown = sampleTalent({
      id: 'talent.bad_cooldown_len',
      kind: 'upgrade',
      maxRank: 3,
      grants: [{ kind: 'abilityMod', abilities: ['ability.vanguard_shield_slam'], cooldownByRank: [0, -2] }],
    });
    expect(checkTalents([badCooldown])).toContainEqual(expect.stringMatching(/cooldownByRank length 2 must match maxRank 3/));
  });

  it('enforces spend/remove row gates and pick-one rules', () => {
    expect(TALENT_ROW_GATES).toEqual([0, 4, 8, 13, 20]);
    expect(canSpendPoint('class.vanguard', {}, 'talent.vanguard_shield_wall')).toEqual({
      ok: false,
      reason: expect.stringMatching(/needs 4/),
    });

    let b = spendPoint('class.vanguard', {}, 'talent.vanguard_thick_hide', 10);
    b = spendPoint('class.vanguard', b, 'talent.vanguard_thick_hide', 10);
    b = spendPoint('class.vanguard', b, 'talent.vanguard_thick_hide', 10);
    expect(canSpendPoint('class.vanguard', b, 'talent.vanguard_shield_wall', 10).ok).toBe(false);
    b = spendPoint('class.vanguard', b, 'talent.vanguard_taunt', 10);
    b = spendPoint('class.vanguard', b, 'talent.vanguard_shield_wall', 10);
    expect(canRemovePoint('class.vanguard', b, 'talent.vanguard_taunt').ok).toBe(false);
    b = removePoint('class.vanguard', b, 'talent.vanguard_shield_wall');
    expect(canRemovePoint('class.vanguard', b, 'talent.vanguard_taunt').ok).toBe(true);
  });

  it('treats talent-granted abilities as reachable in reachabilityProblems', () => {
    const ab: AbilityDef = {
      id: 'ability.talent_only',
      name: 'Talent Only',
      description: 'An ability reachable purely through a talent node.',
      hint: 'Unlocked by a talent.',
      tags: [],
      abilityTags: ['buff'],
      target: 'self',
      cooldown: 3,
      effects: [{ effect: { kind: 'heal', amount: 2 } }],
      useWhen: [[{ kind: 'selfHpBelow', percent: 50 }]],
    };
    const grantTalent = sampleTalent({
      id: 'talent.grants_ab',
      kind: 'ability',
      grants: [{ kind: 'ability', ability: ab.id }],
    });
    expect(reachabilityProblems({ abilities: [ab], classes: [], talents: [] })).toContainEqual(
      expect.stringMatching(/no class lists it/),
    );
    expect(reachabilityProblems({ abilities: [ab], classes: [], talents: [grantTalent] })).toEqual([]);
  });
});
