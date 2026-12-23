/**
 * ETH-221: The Runeward (`class.runeward`) — content validation, talent tree structure
 * (3 trees, 44 nodes, 80 points, 13 abilities, 0 Aegis damage mods), and recruit build rolling.
 */
import { describe, expect, it } from 'vitest';
import {
  CLASSES,
  TALENTS,
  TALENT_TREES,
  TREE_RUNEWARD_AEGIS,
  TREE_RUNEWARD_SIGILCRAFT,
  TREE_RUNEWARD_SPELLBLADE,
  checkContent,
  checkTalentTrees,
  checkTalents,
  classTalentTrees,
  pointsSpent,
  rollRecruitBuild,
  talentBuildProblems,
  talentMaxRank,
  treeTalents,
} from '../../src/content';
import { Rng } from '../../src/core';
import { checkGame } from '../../src/sim';
import { reachabilityProblems } from '../../tools/content-reachability';
import {
  AEGIS_BREATH_BUILD,
  AEGIS_VOW_BUILD,
  SIGILCRAFT_BUILD,
  SPELLBLADE_SIPHON_BUILD,
  SPELLBLADE_THORNS_BUILD,
} from '../setup/runewardHelpers';

describe('Runeward content & talent tree structure (ETH-221)', () => {
  it('passes checkContent, checkGame, checkTalentTrees, checkTalents, and reachabilityProblems', () => {
    const anything = (kind: string) => ({ kind, has: () => true });
    expect(checkContent(['generation step', 'section builder', 'stat', 'trigger', 'rule condition', 'rule action'].map(anything))).toEqual([]);
    expect(checkGame()).toEqual([]);
    expect(checkTalentTrees(TALENT_TREES.all())).toEqual([]);
    expect(checkTalents(TALENTS.all())).toEqual([]);
    expect(reachabilityProblems()).toEqual([]);
  });

  it('has 3 trees (Aegis, Sigilcraft, Spellblade), 44 nodes (15+15+14), 80 points (27+27+26), 13 abilities, and 0 Aegis damage mods', () => {
    const trees = classTalentTrees('class.runeward');
    expect(trees.map((t) => t.name)).toEqual(['Aegis', 'Sigilcraft', 'Spellblade']);
    expect(trees.map((t) => t.id)).toEqual([TREE_RUNEWARD_AEGIS.id, TREE_RUNEWARD_SIGILCRAFT.id, TREE_RUNEWARD_SPELLBLADE.id]);

    const counts = trees.map((t) => treeTalents(t.id).length);
    expect(counts).toEqual([15, 15, 14]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(44);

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
    expect(spendablePerTree).toEqual([27, 27, 26]);
    expect(spendablePerTree.reduce((a, b) => a + b, 0)).toBe(80);

    const abilityIds = new Set<string>();
    for (const t of trees) {
      for (const node of treeTalents(t.id)) {
        for (const grant of node.grants) {
          if (grant.kind === 'ability') abilityIds.add(grant.ability);
        }
      }
    }
    expect(abilityIds.size).toBe(13);

    // Aegis has zero +damage modifiers or conditional damage entries (and no strike/damage boosts).
    for (const node of treeTalents(TREE_RUNEWARD_AEGIS.id)) {
      for (const grant of node.grants) {
        if (grant.kind === 'bundle') {
          for (const mod of grant.bundle.modifiers ?? []) expect(mod.stat).not.toBe('damage');
          for (const cond of grant.bundle.conditional ?? []) expect(cond.stat).not.toBe('damage');
        }
        if (grant.kind === 'abilityMod') {
          expect(grant.strikeDamageAdd).toBeUndefined();
          expect(grant.effectAmountPct).toBeUndefined();
        }
      }
    }

    expect(CLASSES.get('class.runeward').abilities).toEqual(['ability.runic_ward', 'ability.siphon_mend']);
    for (const build of [AEGIS_VOW_BUILD, AEGIS_BREATH_BUILD, SIGILCRAFT_BUILD, SPELLBLADE_THORNS_BUILD, SPELLBLADE_SIPHON_BUILD]) {
      expect(talentBuildProblems('class.runeward', build)).toEqual([]);
    }
  });

  it('rollRecruitBuild produces valid 40-point builds across multiple seeds', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const build = rollRecruitBuild('class.runeward', 40, Rng.seeded(seed, 'recruit-talents/0'));
      expect(pointsSpent(build)).toBe(40);
      expect(talentBuildProblems('class.runeward', build, 40)).toEqual([]);
    }
  });
});
