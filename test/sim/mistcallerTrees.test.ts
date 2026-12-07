/**
 * ETH-204: Mistcaller talent trees (Wellspring, Pyre, Undertow) — structural & content checks,
 * spendable budgets (25+25+25 = 75 across 39 nodes, 12 tree abilities), rollRecruitBuild legality,
 * turnsStatuses / addZoneEffects validation, and Codex grantText rendering.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITY_MISTCALLER_KINDLE,
  ABILITY_MISTCALLER_WELLSPRING,
  ABILITY_SPRING_RAIN,
  TALENTS,
  TALENT_MISTCALLER_CLEANSING_SPRING,
  TALENT_MISTCALLER_LINGERING_EMBERS,
  TALENT_MISTCALLER_TERROR_OF_FLAME,
  TALENT_TREES,
  TREE_MISTCALLER_PYRE,
  TREE_MISTCALLER_UNDERTOW,
  TREE_MISTCALLER_WELLSPRING,
  checkContent,
  checkTalentNodes,
  checkTalentTrees,
  checkTalents,
  classTalentTrees,
  pointsSpent,
  rollRecruitBuild,
  talentBuildProblems,
  talentMaxRank,
  treeTalents,
} from '../../src/content';
import type { TalentDef } from '../../src/content';
import { Rng } from '../../src/core';
import { checkGame } from '../../src/sim';
import { grantText } from '../../src/ui/codex/renderers/talent';
import { reachabilityProblems } from '../../tools/content-reachability';

describe('Mistcaller talent trees & content (ETH-204)', () => {
  it('passes checkContent, checkGame, checkTalentTrees, checkTalents, and reachabilityProblems', () => {
    const anything = (kind: string) => ({ kind, has: () => true });
    expect(checkContent(['generation step', 'stat', 'trigger', 'rule condition', 'rule action'].map(anything))).toEqual([]);
    expect(checkGame()).toEqual([]);
    expect(checkTalentTrees(TALENT_TREES.all())).toEqual([]);
    expect(checkTalents(TALENTS.all())).toEqual([]);
    expect(reachabilityProblems()).toEqual([]);
  });

  it('has 3 trees (Wellspring, Pyre, Undertow), 39 nodes (13+13+13), 75 spendable points (25+25+25), and 12 abilities', () => {
    const trees = classTalentTrees('class.mistcaller');
    expect(trees.map((t) => t.name)).toEqual(['Wellspring', 'Pyre', 'Undertow']);
    expect(trees.map((t) => t.id)).toEqual([
      TREE_MISTCALLER_WELLSPRING.id,
      TREE_MISTCALLER_PYRE.id,
      TREE_MISTCALLER_UNDERTOW.id,
    ]);

    const counts = trees.map((t) => treeTalents(t.id).length);
    expect(counts).toEqual([13, 13, 13]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(39);

    const spendablePerTree = trees.map((t) => {
      const seenGroups = new Set<string>();
      let pts = 0;
      for (const node of treeTalents(t.id)) {
        if (node.exclusiveGroup !== undefined) {
          if (seenGroups.has(node.exclusiveGroup)) continue;
          seenGroups.add(node.exclusiveGroup);
        }
        pts += talentMaxRank(node);
      }
      return pts;
    });
    expect(spendablePerTree).toEqual([25, 25, 25]);
    expect(spendablePerTree.reduce((a, b) => a + b, 0)).toBe(75);

    const abilityIds = new Set<string>();
    for (const t of trees) {
      for (const node of treeTalents(t.id)) {
        for (const grant of node.grants) {
          if (grant.kind === 'ability') abilityIds.add(grant.ability);
        }
      }
    }
    expect(abilityIds.size).toBe(12);
  });

  it('rolls legal Mistcaller recruit builds for budgets 0..45 across seeds', () => {
    for (const budget of [0, 1, 5, 10, 20, 30, 40, 45]) {
      for (let seed = 1; seed <= 10; seed++) {
        const build = rollRecruitBuild('class.mistcaller', budget, Rng.seeded(seed, 'mistcaller-roll/0'));
        const limit = Math.min(budget, 40);
        expect(pointsSpent(build)).toBe(limit);
        expect(talentBuildProblems('class.mistcaller', build, limit)).toEqual([]);
      }
    }
  });

  it('validates turnsStatuses and addZoneEffects against ability effects', () => {
    const badTurns: TalentDef = {
      id: 'talent.test_bad_turns_status',
      name: 'Bad Turns Status',
      kind: 'upgrade',
      description: 'Tests turnsStatuses validation.',
      hint: 'Test.',
      tags: [],
      tree: TREE_MISTCALLER_PYRE.id,
      row: 1,
      column: 9,
      grants: [{ kind: 'abilityMod', abilities: [ABILITY_MISTCALLER_KINDLE.id], effectTurnsAdd: 1, turnsStatuses: ['status.feared'] }],
    };
    expect(checkTalentNodes([badTurns])).toEqual([
      'talent "talent.test_bad_turns_status": grants[0].turnsStatuses names "status.feared", which "ability.kindle" does not apply',
    ]);

    const badZone: TalentDef = {
      id: 'talent.test_bad_zone_effect',
      name: 'Bad Zone Effect',
      kind: 'upgrade',
      description: 'Tests addZoneEffects validation.',
      hint: 'Test.',
      tags: [],
      tree: TREE_MISTCALLER_WELLSPRING.id,
      row: 1,
      column: 9,
      grants: [{ kind: 'abilityMod', abilities: [ABILITY_SPRING_RAIN.id], addZoneEffects: [{ kind: 'removeStatus', which: 'harmful', max: 1 }] }],
    };
    expect(checkTalentNodes([badZone])).toEqual([
      'talent "talent.test_bad_zone_effect": grants[0].addZoneEffects targets "ability.spring_rain", which creates no ground zone',
    ]);
  });

  it('renders Codex grantText cleanly for turnsStatuses and addZoneEffects', () => {
    expect(grantText(TALENT_MISTCALLER_LINGERING_EMBERS.grants[0] as never)).toContain('Burning duration +1 turns');
    expect(grantText(TALENT_MISTCALLER_TERROR_OF_FLAME.grants[0] as never)).toContain('Feared duration +1 turns');
    expect(grantText(TALENT_MISTCALLER_CLEANSING_SPRING.grants[0] as never)).toContain(
      `${ABILITY_MISTCALLER_WELLSPRING.name}: Zone also washes away one harmful status`,
    );
  });
});
