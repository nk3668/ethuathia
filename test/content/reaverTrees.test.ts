/**
 * The Reaver's three talent trees (ETH-202) as content: shape, point totals, gates, pick-ones, the Dreadbringer
 * role, the two new engine fields' schema checks, and that every build a full tree or a recruit roll makes is legal.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  abilityProblems,
  checkTalentNodes,
  classTalentTrees,
  fullTreeBuild,
  pointsSpent,
  rollRecruitBuild,
  STATUSES,
  talentBuildProblems,
  talentMaxRank,
  talentSchema,
  TALENTS,
  tacticFitProblem,
  TACTICS,
  treeTalents,
} from '../../src/content';
import type { AbilityDef, TalentDef } from '../../src/content';
import { Rng } from '../../src/core';
import { checkGame } from '../../src/sim';

const CLASS = 'class.reaver';
const trees = classTalentTrees(CLASS);
const rng = (seed: number) => Rng.seeded(seed, 'reaver-trees');

describe('Reaver trees', () => {
  it('has Carnage, Bloodrage and Dread in order, and the content checks pass', () => {
    expect(trees.map((t) => t.id)).toEqual(['talent_tree.reaver_carnage', 'talent_tree.reaver_bloodrage', 'talent_tree.reaver_dread']);
    expect(checkGame()).toEqual([]);
  });

  it('holds 25, 26 and 25 spendable points (one side of each pick-one)', () => {
    expect(trees.map((t) => pointsSpent(fullTreeBuild(CLASS, rng(1), t.id)))).toEqual([25, 26, 25]);
  });

  it('has one capstone and exactly one pick-one pair (row 3, one rank each) per tree', () => {
    for (const tree of trees) {
      const nodes = treeTalents(tree.id);
      expect(nodes.filter((n) => n.kind === 'capstone')).toHaveLength(1);
      const picks = nodes.filter((n) => n.exclusiveGroup !== undefined);
      expect(picks).toHaveLength(2);
      expect(picks.every((n) => n.row === 3 && talentMaxRank(n) === 1)).toBe(true);
    }
  });

  it('has 4, 3 and 4 abilities, capstones included', () => {
    const count = (id: string) => treeTalents(id).filter((n) => n.grants.some((g) => g.kind === 'ability')).length;
    expect(trees.map((t) => count(t.id))).toEqual([4, 3, 4]);
  });

  it('gives every node a description and a hint, and every granted ability exists', () => {
    for (const tree of trees) {
      for (const n of treeTalents(tree.id)) {
        expect(n.description.length, n.id).toBeGreaterThan(10);
        expect(n.hint?.length, n.id).toBeGreaterThan(0);
        for (const g of n.grants) if (g.kind === 'ability') expect(ABILITIES.has(g.ability), n.id).toBe(true);
      }
    }
  });

  it('every talent abilityMod names a Reaver-granted ability or Blood Tithe', () => {
    const granted = new Set(trees.flatMap((t) => treeTalents(t.id).flatMap((n) => n.grants.flatMap((g) => (g.kind === 'ability' ? [g.ability] : [])))));
    granted.add('ability.blood_tithe');
    for (const tree of trees) {
      for (const n of treeTalents(tree.id)) for (const g of n.grants) if (g.kind === 'abilityMod') for (const id of g.abilities) expect(granted.has(id), n.id).toBe(true);
    }
  });

  it('full tree builds and recruit rolls are legal', () => {
    for (const tree of trees) for (let seed = 1; seed <= 20; seed++) expect(talentBuildProblems(CLASS, fullTreeBuild(CLASS, rng(seed), tree.id))).toEqual([]);
    for (let seed = 1; seed <= 60; seed++) expect(talentBuildProblems(CLASS, rollRecruitBuild(CLASS, 40, rng(seed)), 40)).toEqual([]);
  });

  it('Undying Rage works once a floor with cooldown 1, and Shaken is a harmful accuracy debuff', () => {
    const rage = ABILITIES.get('ability.reaver_undying_rage');
    expect(rage).toMatchObject({ trigger: 'selfWouldFall', oncePerFloor: true, cooldown: 1, intercept: { leaveAt: 1 } });
    expect(STATUSES.get('status.shaken')).toMatchObject({ harmful: true, bundle: { modifiers: [{ stat: 'accuracy', op: 'add', value: -1 }] } });
  });
});

describe('the Dreadbringer role', () => {
  const role = TACTICS.get('tactic.dreadbringer');

  it('is a Reaver-only role gated by the Menace talent (a one-rank node)', () => {
    expect(tacticFitProblem(role, { classId: CLASS })?.reason).toBe('needsTalent');
    expect(tacticFitProblem(role, { classId: CLASS, talents: { 'talent.reaver_menace': 1 } })).toBeNull();
    expect(tacticFitProblem(role, { classId: 'class.vanguard', talents: { 'talent.reaver_menace': 1 } })?.reason).toBe('wrongClass');
    expect(talentMaxRank(TALENTS.get('talent.reaver_menace'))).toBe(1);
  });

  it('frightens (debuff, then control) before it charges', () => {
    expect((role.rows ?? []).map((r) => r.action.id)).toEqual(['act.disable_foe', 'act.disable_foe', 'act.charge']);
  });
});

describe('splashOnly and hpBelowAdd guards', () => {
  const base: AbilityDef = ABILITIES.get('ability.reaver_cleave');
  const withEffect = (def: AbilityDef, splashOnly: boolean): AbilityDef => ({
    ...def,
    effects: def.effects.map((e) => ({ ...e, ...(splashOnly ? { splashOnly: true as const } : {}) })),
  });

  it('accepts splashOnly on an enemy ability with a strike and a radius, and rejects it elsewhere', () => {
    expect(abilityProblems(base)).toEqual([]);
    expect(abilityProblems({ ...base, target: 'enemiesAround' }).join()).toContain('splashOnly');
    const noStrike: AbilityDef = { ...base };
    delete (noStrike as { strike?: unknown }).strike;
    expect(abilityProblems(noStrike).join()).toContain('splashOnly');
    expect(abilityProblems({ ...base, radius: undefined }).join()).toContain('splashOnly');
    expect(abilityProblems(withEffect(ABILITIES.get('ability.reaver_rend'), true)).join()).toContain('splashOnly');
  });

  const node = (grant: Record<string, unknown>): TalentDef =>
    ({ ...TALENTS.get('talent.reaver_headsman'), id: 'talent.reaver_probe', row: 4, column: 9, grants: [{ kind: 'abilityMod', abilities: ['ability.reaver_execute'], ...grant }] }) as TalentDef;

  it('hpBelowAdd must be a whole number from 1 to 100 and its ability needs an hpBelow clause', () => {
    expect(talentSchema.safeParse(node({ hpBelowAdd: 5 })).success).toBe(true);
    expect(talentSchema.safeParse(node({ hpBelowAdd: 0 })).success).toBe(false);
    expect(talentSchema.safeParse(node({ hpBelowAdd: 101 })).success).toBe(false);
    expect(talentSchema.safeParse(node({ hpBelowAdd: 2.5 })).success).toBe(false);
    const bad = { ...node({ hpBelowAdd: 5 }), grants: [{ kind: 'abilityMod' as const, abilities: ['ability.reaver_rend'], hpBelowAdd: 5 }] };
    expect(checkTalentNodes([...TALENTS.all(), bad as TalentDef]).join()).toContain('hpBelowAdd');
  });

  it('addEffects splashOnly needs an enemy ability with a strike and a radius', () => {
    const grant = { kind: 'abilityMod' as const, abilities: ['ability.reaver_rend'], addEffects: [{ effect: { kind: 'applyStatus' as const, status: 'status.bleeding', turns: 3, to: 'other' as const }, splashOnly: true as const }] };
    const bad = { ...node({}), grants: [grant] } as TalentDef;
    expect(checkTalentNodes([...TALENTS.all(), bad]).join()).toContain('splashOnly');
  });

  it('addEffects splashOnly rejects an effect not aimed at the other party', () => {
    const effect = { kind: 'applyStatus' as const, status: 'status.bleeding', turns: 3, to: 'self' as const };
    const grant = { kind: 'abilityMod' as const, abilities: ['ability.reaver_cleave'], addEffects: [{ effect, splashOnly: true as const }] };
    const bad = { ...node({}), grants: [grant] } as TalentDef;
    expect(checkTalentNodes([...TALENTS.all(), bad]).join()).toContain("to: 'other'");
  });
});
