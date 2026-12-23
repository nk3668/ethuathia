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
  talentSchema,
  TALENT_MISTCALLER_CLEANSING_SPRING,
  TALENT_MISTCALLER_LINGERING_EMBERS,
  TALENT_MISTCALLER_SHIELD_OF_ICE,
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
import { checkGame, checkInvariants, createRun, getEntity, statValue } from '../../src/sim';
import type { ActorEntity, EntityId } from '../../src/sim';
import { grantText } from '../../src/ui/codex/renderers/talent';
import { reachabilityProblems } from '../../tools/content-reachability';

describe('Mistcaller talent trees & content (ETH-204)', () => {
  it('passes checkContent, checkGame, checkTalentTrees, checkTalents, and reachabilityProblems', () => {
    const anything = (kind: string) => ({ kind, has: () => true });
    expect(checkContent(['generation step', 'section builder', 'stat', 'trigger', 'rule condition', 'rule action'].map(anything))).toEqual([]);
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

    // The schema refuses scoped turns with no turns to add.
    const noTurns = talentSchema.safeParse({ ...badTurns, id: 'talent.test_no_turns', grants: [{ kind: 'abilityMod', abilities: [ABILITY_MISTCALLER_KINDLE.id], turnsStatuses: ['status.burning'], cooldownAdd: -1 }] });
    expect(noTurns.success).toBe(false);
    expect(JSON.stringify(noTurns.error?.issues)).toContain('turnsStatuses needs effectTurnsAdd or effectTurnsByRank');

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

  it('renders Codex grantText cleanly for turnsStatuses, addZoneEffects, and Shield of Ice', () => {
    expect(grantText(TALENT_MISTCALLER_LINGERING_EMBERS.grants[0] as never)).toContain('Burning duration +1 turn');
    expect(grantText(TALENT_MISTCALLER_TERROR_OF_FLAME.grants[0] as never)).toContain('Feared duration +1 turn');
    expect(grantText(TALENT_MISTCALLER_CLEANSING_SPRING.grants[0] as never)).toContain(
      `${ABILITY_MISTCALLER_WELLSPRING.name}: Zone also washes away one harmful status`,
    );
    expect(grantText(TALENT_MISTCALLER_SHIELD_OF_ICE.grants[0] as never)).toContain('Fortified');
  });

  it('grants all 12 tree abilities and applies all 7 passives directly through createRun', () => {
    const T = (k: string) => `talent.mistcaller_${k}`;
    const wellspring = {
      [T('purify')]: 1,
      [T('clear_water')]: 3,
      [T('still_waters')]: 5,
      [T('tide_of_renewal')]: 1,
      [T('rising_tide')]: 2,
      [T('gentle_current')]: 2,
      [T('wellspring')]: 1,
      [T('serenity')]: 3,
      [T('cleansing_spring')]: 1,
      [T('overflowing')]: 3,
      [T('lasting_rain')]: 2,
      [T('font_of_life')]: 1,
    };
    const pyre = {
      [T('kindle')]: 1,
      [T('ember_focus')]: 3,
      [T('stoked')]: 3,
      [T('fireburst')]: 1,
      [T('wildfire')]: 2,
      [T('kindled_will')]: 3,
      [T('searing_brand')]: 1,
      [T('ashen_skin')]: 5,
      [T('fuel_the_blaze')]: 1,
      [T('lingering_embers')]: 2,
      [T('terror_of_flame')]: 2,
      [T('inferno')]: 1,
    };
    const undertow = {
      [T('grasping_tide')]: 1,
      [T('riverborn')]: 3,
      [T('undertow_pull')]: 2,
      [T('water_shield')]: 1,
      [T('bracing_cold')]: 2,
      [T('tidecaller')]: 3,
      [T('chill_mist')]: 1,
      [T('cold_blood')]: 5,
      [T('drowning_grip')]: 1,
      [T('spreading_mist')]: 2,
      [T('stillwater')]: 3,
      [T('riptide')]: 1,
    };
    const ROOM = ['#########', '#@......#', '#########'];
    const baseState = createRun({ party: [{ name: 'Base', classId: 'class.mistcaller', raceId: 'race.human' }], floorText: ROOM, depth: 1, monsters: false }, 1);
    const baseHero = getEntity(baseState, baseState.party[0] as EntityId) as ActorEntity;
    const baseMp = statValue(baseState, baseHero, 'mp');
    const baseHp = statValue(baseState, baseHero, 'hp');
    const baseEva = statValue(baseState, baseHero, 'evasion');
    const baseRes = statValue(baseState, baseHero, 'statusResist');

    const state = createRun(
      {
        party: [
          { name: 'Well', classId: 'class.mistcaller', raceId: 'race.human', talents: wellspring },
          { name: 'Pyre', classId: 'class.mistcaller', raceId: 'race.human', talents: pyre },
          { name: 'Under', classId: 'class.mistcaller', raceId: 'race.human', talents: undertow },
        ],
        floorText: ROOM,
        depth: 1,
        monsters: false,
      },
      1,
    );
    expect(checkInvariants(state)).toEqual([]);
    const [w, p, u] = state.party.map((id) => getEntity(state, id as EntityId) as ActorEntity) as [ActorEntity, ActorEntity, ActorEntity];
    expect(w.adventurer?.abilities).toEqual(['ability.spring_rain', 'ability.ember_bolt', 'ability.purify', 'ability.tide_of_renewal', 'ability.wellspring', 'ability.font_of_life']);
    expect(p.adventurer?.abilities).toEqual(['ability.spring_rain', 'ability.ember_bolt', 'ability.kindle', 'ability.fireburst', 'ability.searing_brand', 'ability.inferno']);
    expect(u.adventurer?.abilities).toEqual(['ability.spring_rain', 'ability.ember_bolt', 'ability.grasping_tide', 'ability.water_shield', 'ability.chill_mist', 'ability.riptide']);
    // 7 passives across the three builds: Still Waters (+10 MP), Serenity (+15% res), Kindled Will (+15% res), Ashen Skin (+10 HP), Riverborn (+3 eva), Tidecaller (+15% res), Cold Blood (+10 HP).
    expect(statValue(state, w, 'mp')).toBe(baseMp + 10);
    expect(statValue(state, w, 'statusResist')).toBe(baseRes + 15);
    expect(statValue(state, p, 'statusResist')).toBe(baseRes + 15);
    expect(statValue(state, p, 'hp')).toBe(baseHp + 10);
    expect(statValue(state, u, 'evasion')).toBe(baseEva + 3);
    expect(statValue(state, u, 'statusResist')).toBe(baseRes + 15);
    expect(statValue(state, u, 'hp')).toBe(baseHp + 10);
  });
});
