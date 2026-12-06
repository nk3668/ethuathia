/**
 * ETH-200: Vanguard talent trees (Bulwark, Warlord and Breaker) — structure checks,
 * fullTreeBuild / rollRecruitBuild validity, useWhen & execution for all 13 abilities, new
 * node mechanics (Campaigner, Shared Wind, Iron Discipline, Shatter, Bully, Ringing Blows,
 * Warlord's Presence, Shieldbreaker, Breaker's Rhythm), and default Bulwark tactics fit.
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  ABILITY_VANGUARD_BANNER_OF_THE_GUILD,
  ABILITY_VANGUARD_BATTLE_ORDERS,
  ABILITY_VANGUARD_CRUSHING_BLOW,
  ABILITY_VANGUARD_EARTHSHAKER,
  ABILITY_VANGUARD_GUARDIAN,
  ABILITY_VANGUARD_HOLD_FAST,
  ABILITY_VANGUARD_LAST_BASTION,
  ABILITY_VANGUARD_OVERPOWER,
  ABILITY_VANGUARD_RALLYING_CRY,
  ABILITY_VANGUARD_SHIELD_WALL,
  ABILITY_VANGUARD_SUNDER,
  ABILITY_VANGUARD_TAUNT,
  ABILITY_VANGUARD_UNYIELDING,
  abilityProblems,
  checkTalentNodes,
  checkTalentTrees,
  classTalentTrees,
  fullTreeBuild,
  rollRecruitBuild,
  TALENT_TREES,
  TALENT_VANGUARD_BASTION,
  TALENT_VANGUARD_BATTLE_ORDERS,
  TALENT_VANGUARD_BREAKERS_RHYTHM,
  TALENT_VANGUARD_BRUTAL_PRECISION,
  TALENT_VANGUARD_BULLY,
  TALENT_VANGUARD_CAMPAIGNER,
  TALENT_VANGUARD_COMMANDING_VOICE,
  TALENT_VANGUARD_CONCUSSIVE_BASH,
  TALENT_VANGUARD_CRUSHING_BLOW,
  TALENT_VANGUARD_DRILLED_REFLEXES,
  TALENT_VANGUARD_DRILLMASTER,
  TALENT_VANGUARD_GUARDIAN,
  TALENT_VANGUARD_HEAVY_HANDS,
  TALENT_VANGUARD_HOLD_FAST,
  TALENT_VANGUARD_IRON_DISCIPLINE,
  TALENT_VANGUARD_LAST_BASTION,
  TALENT_VANGUARD_LONG_CAMPAIGN,
  TALENT_VANGUARD_ORDERS_RING_OUT,
  TALENT_VANGUARD_QUARTERMASTER,
  TALENT_VANGUARD_RALLYING_CRY,
  TALENT_VANGUARD_RINGING_BLOWS,
  TALENT_VANGUARD_SECOND_BREATH,
  TALENT_VANGUARD_SHARED_WIND,
  TALENT_VANGUARD_SHATTER,
  TALENT_VANGUARD_SHIELD_WALL,
  TALENT_VANGUARD_SHIELDBREAKER,
  TALENT_VANGUARD_STEADFAST,
  TALENT_VANGUARD_SUNDER,
  TALENT_VANGUARD_TAUNT,
  TALENT_VANGUARD_THICK_HIDE,
  TALENT_VANGUARD_UNYIELDING,
  TALENT_VANGUARD_WARLORDS_PRESENCE,
  TALENT_VANGUARD_WIDE_TAUNT,
  TALENTS,
  talentBuildProblems,
  talentMaxRank,
  TREE_VANGUARD_BREAKER,
  TREE_VANGUARD_BULWARK,
  TREE_VANGUARD_WARLORD,
  treeTalents,
} from '../../src/content';
import { Rng } from '../../src/core';
import {
  applyStatus,
  applyTactics,
  checkInvariants,
  chooseRule,
  createRun,
  defaultPicks,
  deserialize,
  getEntity,
  getStat,
  groupStatParts,
  perceiveParty,
  serialize,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { candidatesOf, chooseBest } from '../../src/sim/abilities/candidates';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { strike } from '../../src/sim/combat/strike';
import { fireTrigger, runEffect } from '../../src/sim/stats/effects';
import { tickStatuses } from '../../src/sim/stats/statuses';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const ROOM = [
  '#############',
  '#@..........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#############',
];

const VANGUARD = (name = 'Brannoc', talents?: Record<string, number>, abilities?: string[]) => ({
  name,
  classId: 'class.vanguard',
  raceId: 'race.human',
  ...(talents === undefined ? {} : { talents }),
  ...(abilities === undefined ? {} : { abilities }),
});

const ALLY = (name = 'Mira') => ({
  name,
  classId: 'class.lorekeeper',
  raceId: 'race.human',
});

function setup(party: RunConfig['party'] = [VANGUARD()], seed = 13): { state: RunState; hero: AiActor } {
  const state = createRun({ party, depth: 1, floorText: ROOM, monsters: false }, seed);
  perceiveParty(state);
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  return { state, hero };
}

const ALL_VANGUARD_ABILITIES = [
  ABILITY_VANGUARD_TAUNT,
  ABILITY_VANGUARD_SHIELD_WALL,
  ABILITY_VANGUARD_GUARDIAN,
  ABILITY_VANGUARD_UNYIELDING,
  ABILITY_VANGUARD_LAST_BASTION,
  ABILITY_VANGUARD_RALLYING_CRY,
  ABILITY_VANGUARD_HOLD_FAST,
  ABILITY_VANGUARD_BATTLE_ORDERS,
  ABILITY_VANGUARD_BANNER_OF_THE_GUILD,
  ABILITY_VANGUARD_SUNDER,
  ABILITY_VANGUARD_OVERPOWER,
  ABILITY_VANGUARD_CRUSHING_BLOW,
  ABILITY_VANGUARD_EARTHSHAKER,
];

describe('ETH-200 Vanguard trees and abilities structure', () => {
  it('validates all 3 trees, 38 nodes, 79 spendable points, 13 abilities, and random/full builds', () => {
    const trees = classTalentTrees('class.vanguard');
    expect(trees.map((t) => t.id)).toEqual([TREE_VANGUARD_BULWARK.id, TREE_VANGUARD_WARLORD.id, TREE_VANGUARD_BREAKER.id]);
    expect(checkTalentTrees(TALENT_TREES.all())).toEqual([]);
    expect(checkTalentNodes(TALENTS.all())).toEqual([]);
    for (const ab of ALL_VANGUARD_ABILITIES) expect(abilityProblems(ab), ab.id).toEqual([]);
    expect(ABILITY_VANGUARD_TAUNT.abilityTags).toEqual(['control']);

    const spendable = (treeId: string) => {
      const seen = new Set<string>();
      return treeTalents(treeId).reduce((sum, n) => {
        if (n.exclusiveGroup !== undefined) {
          if (seen.has(n.exclusiveGroup)) return sum;
          seen.add(n.exclusiveGroup);
        }
        return sum + talentMaxRank(n);
      }, 0);
    };
    expect(spendable(TREE_VANGUARD_BULWARK.id)).toBe(26);
    expect(spendable(TREE_VANGUARD_WARLORD.id)).toBe(27);
    expect(spendable(TREE_VANGUARD_BREAKER.id)).toBe(26);

    for (const tree of trees) {
      const full = fullTreeBuild('class.vanguard', Rng.seeded(5, tree.id), tree.id);
      expect(talentBuildProblems('class.vanguard', full)).toEqual([]);
    }
    for (let seed = 1; seed <= 20; seed++) {
      const build = rollRecruitBuild('class.vanguard', 40, Rng.seeded(seed, 'vg-smoke'));
      expect(talentBuildProblems('class.vanguard', build)).toEqual([]);
      expect(Object.values(build).reduce((a, b) => a + b, 0)).toBe(40);
    }
  });
});

describe('ETH-200 Vanguard abilities useWhen & execution', () => {
  it('fires Bulwark active abilities (Taunt, Shield Wall, Guardian) when their useWhen holds', () => {
    // 1) Taunt: fires when a foe is hitting a hurt ally (<60% HP).
    const { state: s1, hero: h1 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_TAUNT.id]), ALLY('Mira')]);
    const ally1 = getEntity(s1, s1.party[1] as EntityId) as AiActor;
    ally1.pos = { x: 2, y: 1 };
    ally1.actor.hp = Math.floor(statValue(s1, ally1, 'hp') * 0.4);
    const rat1 = spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 2, y: 2 }) as ActorEntity;
    perceiveParty(s1);
    expect(chooseBest( { state: s1, actor: h1 }, candidatesOf({ state: s1, actor: h1 }), true)?.def.id).toBe(ABILITY_VANGUARD_TAUNT.id);
    runCast(s1, h1, ABILITY_VANGUARD_TAUNT, undefined, () => undefined);
    expect(rat1.stats?.statuses.some((s) => s.status === 'status.taunted')).toBe(true);

    // 2) Shield Wall: fires when 2+ foes are adjacent, granting Fortified (+2 armor).
    const { state: s2, hero: h2 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_SHIELD_WALL.id])]);
    const baseArmor = statValue(s2, h2, 'armor');
    spawnMonster(s2, 'monster.gloam_rat', h2.floor, { x: 2, y: 1 });
    spawnMonster(s2, 'monster.gloam_rat', h2.floor, { x: 1, y: 2 });
    perceiveParty(s2);
    expect(chooseBest({ state: s2, actor: h2 }, candidatesOf({ state: s2, actor: h2 }), true)?.def.id).toBe(ABILITY_VANGUARD_SHIELD_WALL.id);
    runCast(s2, h2, ABILITY_VANGUARD_SHIELD_WALL, undefined, () => undefined);
    expect(statValue(s2, h2, 'armor')).toBe(baseArmor + 2);

    // 3) Guardian: guards an adjacent ally below 40% HP while a foe is adjacent to that ally; not if foe is near VG only.
    const { state: s3, hero: h3 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_GUARDIAN.id]), ALLY('Mira')]);
    const ally3 = getEntity(s3, s3.party[1] as EntityId) as AiActor;
    ally3.pos = { x: 2, y: 1 };
    ally3.actor.hp = Math.max(1, Math.floor(statValue(s3, ally3, 'hp') * 0.3));
    const farFoe3 = spawnMonster(s3, 'monster.gloam_rat', h3.floor, { x: 1, y: 3 }) as ActorEntity;
    perceiveParty(s3);
    expect(candidatesOf({ state: s3, actor: h3 })).toEqual([]);
    farFoe3.pos = { x: 3, y: 1 };
    perceiveParty(s3);
    const guardCand = chooseBest({ state: s3, actor: h3 }, candidatesOf({ state: s3, actor: h3 }), true);
    expect(guardCand?.def.id).toBe(ABILITY_VANGUARD_GUARDIAN.id);
    expect(guardCand?.primary?.id).toBe(ally3.id);
    runCast(s3, h3, ABILITY_VANGUARD_GUARDIAN, ally3, () => undefined);
    expect(ally3.stats?.statuses.some((s) => s.status === 'status.guarded')).toBe(true);
  });

  it('triggers Bulwark survival abilities (Unyielding once-per-floor + DoT, Last Bastion)', () => {
    // 1) Unyielding: saves at 1 HP once per floor, including Burning tick; does not fire twice on same floor.
    const { state: s1, hero: h1 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_UNYIELDING.id])]);
    applyStatus(s1, h1, 'status.burning', 4, () => undefined);
    h1.actor.hp = 1;
    fireTrigger(s1, h1, 'trigger.turn_start', () => undefined);
    expect(h1.actor.hp).toBe(1);
    expect(h1.actor.floorUses?.[ABILITY_VANGUARD_UNYIELDING.id]).toEqual(['d1']);
    runEffect({ state: s1, emit: () => undefined, self: h1.id, source: 'test', potency: 1 }, { kind: 'damage', amount: 50 });
    expect(h1.actor.hp).toBe(0);

    // 2) Last Bastion: keeps ally within 3 at 1 HP, Guards ally (3t), and Fortifies Vanguard scaling with Bastion.
    const bastionBuild = {
      [TALENT_VANGUARD_TAUNT.id]: 1,
      [TALENT_VANGUARD_THICK_HIDE.id]: 5,
      [TALENT_VANGUARD_SHIELD_WALL.id]: 1,
      [TALENT_VANGUARD_STEADFAST.id]: 5,
      [TALENT_VANGUARD_GUARDIAN.id]: 1,
      [TALENT_VANGUARD_SECOND_BREATH.id]: 1,
      [TALENT_VANGUARD_BASTION.id]: 3,
      [TALENT_VANGUARD_DRILLED_REFLEXES.id]: 3,
      [TALENT_VANGUARD_LAST_BASTION.id]: 1,
    };
    const { state: s2, hero: h2 } = setup([
      VANGUARD('Brannoc', bastionBuild, [ABILITY_VANGUARD_SHIELD_WALL.id, ABILITY_VANGUARD_LAST_BASTION.id]),
      ALLY('Mira'),
    ]);
    const ally2 = getEntity(s2, s2.party[1] as EntityId) as AiActor;
    ally2.pos = { x: 3, y: 1 };
    const armorBefore = statValue(s2, h2, 'armor');
    ally2.actor.hp = 3;
    const events: SimEvent[] = [];
    runEffect(
      { state: s2, emit: (e) => events.push({ ...e, turn: s2.turn } as SimEvent), self: ally2.id, source: 'test', potency: 1 },
      { kind: 'damage', amount: 50 },
    );
    expect(ally2.actor.hp).toBe(1);
    expect(ally2.stats?.statuses.find((s) => s.status === 'status.guarded')?.remaining).toBe(3);
    expect(h2.stats?.statuses.find((s) => s.status === 'status.fortified')).toMatchObject({ potency: 5, remaining: 8 });
    expect(statValue(s2, h2, 'armor')).toBe(armorBefore + 5);
    expect(events.some((e) => e.type === 'abilityTriggered' && e.ability === ABILITY_VANGUARD_LAST_BASTION.id)).toBe(true);
    expect(checkInvariants(s2)).toEqual([]);
  });

  it('fires Warlord active abilities (Rallying Cry, Hold Fast, Battle Orders, Banner of the Guild)', () => {
    // 1) Rallying Cry: 2+ allies & 2+ foes in sight -> Inspired on party.
    const { state: s1, hero: h1 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_RALLYING_CRY.id]), ALLY('Mira')]);
    const ally1 = getEntity(s1, s1.party[1] as EntityId) as AiActor;
    ally1.pos = { x: 2, y: 1 };
    spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 5, y: 1 });
    spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 5, y: 2 });
    perceiveParty(s1);
    expect(chooseBest({ state: s1, actor: h1 }, candidatesOf({ state: s1, actor: h1 }), true)?.def.id).toBe(ABILITY_VANGUARD_RALLYING_CRY.id);
    runCast(s1, h1, ABILITY_VANGUARD_RALLYING_CRY, undefined, () => undefined);
    expect(h1.stats?.statuses.some((s) => s.status === 'status.inspired')).toBe(true);
    expect(ally1.stats?.statuses.some((s) => s.status === 'status.inspired')).toBe(true);

    // 2) Hold Fast: 3+ foes in sight -> Warded (4 + level).
    const { state: s2, hero: h2 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_HOLD_FAST.id]), ALLY('Mira')]);
    const ally2 = getEntity(s2, s2.party[1] as EntityId) as AiActor;
    ally2.pos = { x: 2, y: 1 };
    spawnMonster(s2, 'monster.gloam_rat', h2.floor, { x: 5, y: 1 });
    spawnMonster(s2, 'monster.gloam_rat', h2.floor, { x: 5, y: 2 });
    spawnMonster(s2, 'monster.gloam_rat', h2.floor, { x: 5, y: 3 });
    perceiveParty(s2);
    expect(chooseBest({ state: s2, actor: h2 }, candidatesOf({ state: s2, actor: h2 }), true)?.def.id).toBe(ABILITY_VANGUARD_HOLD_FAST.id);
    runCast(s2, h2, ABILITY_VANGUARD_HOLD_FAST, undefined, () => undefined);
    expect(ally2.stats?.statuses.find((s) => s.status === 'status.warded')?.shield).toBe(5);

    // 3) Battle Orders: does NOT fire on idle/full-HP non-healer with healthy foes; fires when ally fights a <50% foe OR is a healer with <40% party member.
    const { state: s3, hero: h3 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_BATTLE_ORDERS.id]), ALLY('Mira')]);
    const ally3 = getEntity(s3, s3.party[1] as EntityId) as AiActor;
    ally3.pos = { x: 3, y: 1 };
    const boRat1 = spawnMonster(s3, 'monster.gloam_rat', h3.floor, { x: 7, y: 1 }) as ActorEntity;
    const boRat2 = spawnMonster(s3, 'monster.gloam_rat', h3.floor, { x: 7, y: 2 }) as ActorEntity;
    if (boRat1.stats !== undefined) boRat1.stats.base.hp = 50;
    if (boRat2.stats !== undefined) boRat2.stats.base.hp = 50;
    boRat1.actor.hp = 50;
    boRat2.actor.hp = 50;
    perceiveParty(s3);
    expect(candidatesOf({ state: s3, actor: h3 })).toEqual([]);
    // Move one low-HP foe adjacent to ally3 -> fightingFoeBelow fires.
    boRat1.pos = { x: 4, y: 1 };
    boRat1.actor.hp = 10;
    perceiveParty(s3);
    const bo = chooseBest({ state: s3, actor: h3 }, candidatesOf({ state: s3, actor: h3 }), true);
    expect(bo?.def.id).toBe(ABILITY_VANGUARD_BATTLE_ORDERS.id);
    runCast(s3, h3, ABILITY_VANGUARD_BATTLE_ORDERS, ally3, () => undefined);
    expect(ally3.stats?.statuses.some((s) => s.status === 'status.hasted')).toBe(true);

    // 3b) Battle Orders also fires on a healer ally when someone in party is below 40% HP.
    const { state: s3b, hero: h3b } = setup([
      VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_BATTLE_ORDERS.id]),
      { name: 'Vera', classId: 'class.lorekeeper', raceId: 'race.human', abilities: ['ability.mend'] },
    ]);
    const healer3b = getEntity(s3b, s3b.party[1] as EntityId) as AiActor;
    healer3b.pos = { x: 3, y: 1 };
    h3b.actor.hp = Math.max(1, Math.floor(statValue(s3b, h3b, 'hp') * 0.3));
    perceiveParty(s3b);
    expect(chooseBest({ state: s3b, actor: h3b }, candidatesOf({ state: s3b, actor: h3b }), true)?.primary?.id).toBe(healer3b.id);

    // 4) Banner of the Guild: tile zone with 3+ foes in sight and 2+ allies near tile -> Inspired + Fortified zone.
    const { state: s4, hero: h4 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_BANNER_OF_THE_GUILD.id]), ALLY('Mira')]);
    const ally4 = getEntity(s4, s4.party[1] as EntityId) as AiActor;
    ally4.pos = { x: 3, y: 1 };
    spawnMonster(s4, 'monster.gloam_rat', h4.floor, { x: 8, y: 1 });
    spawnMonster(s4, 'monster.gloam_rat', h4.floor, { x: 8, y: 2 });
    spawnMonster(s4, 'monster.gloam_rat', h4.floor, { x: 8, y: 3 });
    perceiveParty(s4);
    const bannerCand = chooseBest({ state: s4, actor: h4 }, candidatesOf({ state: s4, actor: h4 }), true);
    expect(bannerCand?.def.id).toBe(ABILITY_VANGUARD_BANNER_OF_THE_GUILD.id);
    expect(bannerCand?.pos).toBeDefined();
    runCast(s4, h4, ABILITY_VANGUARD_BANNER_OF_THE_GUILD, undefined, () => undefined, bannerCand?.pos);
    expect(s4.domains.combat.zones?.[0]?.name).toBe('Banner of the Guild');
    expect(h4.stats?.statuses.some((s) => s.status === 'status.inspired')).toBe(true);
    expect(ally4.stats?.statuses.some((s) => s.status === 'status.fortified')).toBe(true);
    expect(checkInvariants(s4)).toEqual([]);
  });

  it('fires Breaker active abilities (Sunder, Overpower, Crushing Blow, Earthshaker)', () => {
    // 1) Sunder: fires on strongest adjacent (or armored) foe, not weaker unarmored foe; applies Exposed (-2 armor).
    const { state: s1, hero: h1 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_SUNDER.id])]);
    const weakRat1 = spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 2, y: 1 }) as ActorEntity;
    const rat1 = spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 1, y: 2 }) as ActorEntity;
    if (rat1.stats !== undefined) rat1.stats.base.hp = 50;
    rat1.actor.hp = 50;
    perceiveParty(s1);
    const sunderCands = candidatesOf({ state: s1, actor: h1 });
    expect(sunderCands.map((c) => c.primary?.id)).toEqual([rat1.id]);
    expect(sunderCands.some((c) => c.primary?.id === weakRat1.id)).toBe(false);
    expect(chooseBest({ state: s1, actor: h1 }, sunderCands, true)?.def.id).toBe(ABILITY_VANGUARD_SUNDER.id);
    for (let i = 0; i < 10 && !rat1.stats?.statuses.some((s) => s.status === 'status.exposed'); i++) {
      runCast(s1, h1, ABILITY_VANGUARD_SUNDER, rat1, () => undefined);
    }
    expect(rat1.stats?.statuses.some((s) => s.status === 'status.exposed')).toBe(true);

    // 2) Overpower: pushes foe hitting hurt ally 1 tile back and Hobbles it.
    const { state: s2, hero: h2 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_OVERPOWER.id]), ALLY('Mira')]);
    const ally2 = getEntity(s2, s2.party[1] as EntityId) as AiActor;
    ally2.pos = { x: 2, y: 2 };
    ally2.actor.hp = Math.max(1, Math.floor(statValue(s2, ally2, 'hp') * 0.4));
    const rat2 = spawnMonster(s2, 'monster.gloam_rat', h2.floor, { x: 2, y: 1 }) as ActorEntity;
    perceiveParty(s2);
    expect(chooseBest({ state: s2, actor: h2 }, candidatesOf({ state: s2, actor: h2 }), true)?.def.id).toBe(ABILITY_VANGUARD_OVERPOWER.id);
    runCast(s2, h2, ABILITY_VANGUARD_OVERPOWER, rat2, () => undefined);
    expect(rat2.pos).toEqual({ x: 3, y: 1 });
    expect(rat2.stats?.statuses.some((s) => s.status === 'status.hobbled')).toBe(true);

    // 3) Crushing Blow: skipped on a 1-HP foe killed by a normal blow, fires on a tougher adjacent foe.
    const { state: s3, hero: h3 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_CRUSHING_BLOW.id])]);
    const rat3 = spawnMonster(s3, 'monster.gloam_rat', h3.floor, { x: 2, y: 1 }) as ActorEntity;
    rat3.actor.hp = 1;
    perceiveParty(s3);
    expect(candidatesOf({ state: s3, actor: h3 })).toEqual([]);
    if (rat3.stats !== undefined) rat3.stats.base.hp = 50;
    rat3.actor.hp = 50;
    perceiveParty(s3);
    expect(chooseBest({ state: s3, actor: h3 }, candidatesOf({ state: s3, actor: h3 }), true)?.def.id).toBe(ABILITY_VANGUARD_CRUSHING_BLOW.id);

    // 4) Earthshaker: 3+ foes within 2 -> Stunned + Exposed on all of them.
    const { state: s4, hero: h4 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_EARTHSHAKER.id])]);
    const foes = [
      spawnMonster(s4, 'monster.gloam_rat', h4.floor, { x: 2, y: 1 }) as ActorEntity,
      spawnMonster(s4, 'monster.gloam_rat', h4.floor, { x: 2, y: 2 }) as ActorEntity,
      spawnMonster(s4, 'monster.gloam_rat', h4.floor, { x: 3, y: 1 }) as ActorEntity,
    ];
    perceiveParty(s4);
    expect(chooseBest({ state: s4, actor: h4 }, candidatesOf({ state: s4, actor: h4 }), true)?.def.id).toBe(ABILITY_VANGUARD_EARTHSHAKER.id);
    runCast(s4, h4, ABILITY_VANGUARD_EARTHSHAKER, undefined, () => undefined);
    for (const f of foes) {
      expect(f.stats?.statuses.some((s) => s.status === 'status.exposed')).toBe(true);
    }
  });
});

describe('ETH-200 new Vanguard node mechanics and upgrades', () => {
  it('Campaigner increases healing received for other allies only, not the Vanguard itself', () => {
    const campBuild = {
      [TALENT_VANGUARD_RALLYING_CRY.id]: 1,
      [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 3,
      [TALENT_VANGUARD_CAMPAIGNER.id]: 3,
    };
    const base = setup([VANGUARD('Brannoc'), ALLY('Mira')]);
    const withCamp = setup([VANGUARD('Brannoc', campBuild), ALLY('Mira')]);
    const bHero = withCamp.hero;
    const bAlly = getEntity(withCamp.state, withCamp.state.party[1] as EntityId) as AiActor;
    const pAlly = getEntity(base.state, base.state.party[1] as EntityId) as AiActor;

    expect(statValue(withCamp.state, bHero, 'healingReceived')).toBe(0);
    expect(statValue(withCamp.state, bAlly, 'healingReceived')).toBe(3);
    expect(statValue(base.state, pAlly, 'healingReceived')).toBe(0);

    if (bHero.stats !== undefined) bHero.stats.base.hp = 40;
    if (bAlly.stats !== undefined) bAlly.stats.base.hp = 40;
    bHero.actor.hp = 5;
    bAlly.actor.hp = 5;
    runEffect({ state: withCamp.state, emit: () => undefined, self: bAlly.id, source: 'test', potency: 1 }, { kind: 'heal', amount: 4 });
    runEffect({ state: withCamp.state, emit: () => undefined, self: bHero.id, source: 'test', potency: 1 }, { kind: 'heal', amount: 4 });
    expect(bAlly.actor.hp).toBe(5 + 4 + 3);
    expect(bHero.actor.hp).toBe(5 + 4);
  });

  it('Shared Wind splashes half of Second Wind healing to adjacent allies only', () => {
    const sharedBuild = {
      [TALENT_VANGUARD_RALLYING_CRY.id]: 1,
      [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 5,
      [TALENT_VANGUARD_HOLD_FAST.id]: 1,
      [TALENT_VANGUARD_COMMANDING_VOICE.id]: 1,
      [TALENT_VANGUARD_SHARED_WIND.id]: 1,
    };
    const { state, hero } = setup([
      VANGUARD('Brannoc', sharedBuild, ['ability.second_wind']),
      ALLY('Near'),
      ALLY('Far'),
    ]);
    const near = getEntity(state, state.party[1] as EntityId) as AiActor;
    const far = getEntity(state, state.party[2] as EntityId) as AiActor;
    near.pos = { x: 2, y: 1 };
    far.pos = { x: 5, y: 1 };
    perceiveParty(state);

    hero.actor.hp = 5;
    near.actor.hp = 5;
    far.actor.hp = 5;
    const events: SimEvent[] = [];
    runCast(state, hero, ABILITIES.get('ability.second_wind'), undefined, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    expect(hero.actor.hp).toBeGreaterThan(5);
    expect(near.actor.hp).toBeGreaterThan(5);
    expect(far.actor.hp).toBe(5);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Iron Discipline adds +10% statusResist while Inspired, and Warlord’s Presence adds damage while Inspired (plain blows and ability strikes)', () => {
    const build = {
      [TALENT_VANGUARD_RALLYING_CRY.id]: 1,
      [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 5,
      [TALENT_VANGUARD_HOLD_FAST.id]: 1,
      [TALENT_VANGUARD_COMMANDING_VOICE.id]: 3,
      [TALENT_VANGUARD_BATTLE_ORDERS.id]: 1,
      [TALENT_VANGUARD_DRILLMASTER.id]: 2,
      [TALENT_VANGUARD_IRON_DISCIPLINE.id]: 1,
      [TALENT_VANGUARD_WARLORDS_PRESENCE.id]: 2,
    };
    const { state, hero } = setup([VANGUARD('Brannoc', build, [ABILITY_VANGUARD_RALLYING_CRY.id, 'ability.shield_bash']), ALLY('Mira')]);
    const ally = getEntity(state, state.party[1] as EntityId) as AiActor;
    ally.pos = { x: 1, y: 2 };
    const foe = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 1 }) as ActorEntity;
    if (foe.stats !== undefined) {
      foe.stats.base.hp = 500;
      foe.stats.base.evasion = 5;
    }
    foe.actor.hp = 500;

    const heroResistBefore = statValue(state, hero, 'statusResist');
    const resistBefore = statValue(state, ally, 'statusResist');
    const heroDmgBefore = statValue(state, hero, 'damage');
    const allyDmgBefore = statValue(state, ally, 'damage');
    applyStatus(state, ally, 'status.inspired', 5, () => undefined);
    applyStatus(state, hero, 'status.inspired', 5, () => undefined);

    expect(statValue(state, ally, 'statusResist')).toBe(resistBefore + 10);
    expect(statValue(state, hero, 'statusResist')).toBe(heroResistBefore + 10);
    expect(getStat(state, ally, 'statusResist').parts).toContainEqual(
      expect.objectContaining({ source: expect.objectContaining({ id: TALENT_VANGUARD_IRON_DISCIPLINE.id }), value: 10 }),
    );
    // Inspired (+1) + Warlord's Presence (+2) = +3 damage on both plain swings and ability strikes.
    expect(statValue(state, hero, 'damage')).toBe(heroDmgBefore + 3);
    expect(statValue(state, ally, 'damage')).toBe(allyDmgBefore + 3);
    expect(groupStatParts(getStat(state, hero, 'damage').parts)).toContainEqual(
      expect.objectContaining({ source: expect.objectContaining({ id: TALENT_VANGUARD_WARLORDS_PRESENCE.id }), value: 2, count: 2 }),
    );

    const hits: SimEvent[] = [];
    for (let i = 0; i < 15 && !hits.some((e) => e.type === 'attacked'); i++) {
      strike(state, hero, foe, (e) => hits.push({ ...e, turn: state.turn } as SimEvent));
    }
    expect(hits.some((e) => e.type === 'attacked')).toBe(true);
    const bashHits: SimEvent[] = [];
    runCast(state, hero, ABILITIES.get('ability.shield_bash'), foe, (e) => bashHits.push({ ...e, turn: state.turn } as SimEvent));
    expect(bashHits.some((e) => e.type === 'abilityUsed')).toBe(true);
  });

  it('Bully, Ringing Blows, Shieldbreaker, Shatter, and Breaker’s Rhythm apply cleanly across blows and abilities', () => {
    const build = {
      [TALENT_VANGUARD_SUNDER.id]: 1,
      [TALENT_VANGUARD_HEAVY_HANDS.id]: 3,
      [TALENT_VANGUARD_BRUTAL_PRECISION.id]: 3,
      [TALENT_VANGUARD_CONCUSSIVE_BASH.id]: 2,
      [TALENT_VANGUARD_BULLY.id]: 3,
      [TALENT_VANGUARD_SHATTER.id]: 1,
      [TALENT_VANGUARD_BREAKERS_RHYTHM.id]: 2,
      [TALENT_VANGUARD_SHIELDBREAKER.id]: 2,
    };
    const { state, hero } = setup([
      VANGUARD('Brannoc', build, ['ability.shield_bash', ABILITY_VANGUARD_SUNDER.id, ABILITY_VANGUARD_CRUSHING_BLOW.id]),
    ]);
    const foe = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 1 }) as ActorEntity;
    if (foe.stats !== undefined) {
      foe.stats.base.hp = 500;
      foe.stats.base.evasion = 5;
    }
    foe.actor.hp = 500;
    const baseArmor = statValue(state, foe, 'armor');
    const baseEvasion = statValue(state, foe, 'evasion');
    if (hero.actor.cooldowns !== undefined) hero.actor.cooldowns = {};

    // Shatter 1st stack: permanent Exposed (-2 armor), survives 20 ticks, and Sunder still passes lacksStatus (< 2 stacks).
    for (let i = 0; i < 15 && (foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length ?? 0) < 1; i++) {
      hero.actor.cooldowns = {};
      runCast(state, hero, ABILITY_VANGUARD_SUNDER, foe, () => undefined);
    }
    expect(foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length).toBe(1);
    expect(foe.stats?.statuses.find((s) => s.status === 'status.exposed')?.permanent).toBe(true);
    for (let t = 0; t < 20; t++) tickStatuses(state, foe, () => undefined);
    expect(foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length).toBe(1);
    expect(statValue(state, foe, 'armor')).toBe(Math.max(0, baseArmor - 2));
    // Shieldbreaker (-1 evasion/rank on Exposed foes) applies directly to foe evasion so shots, blows & strikes all benefit.
    expect(statValue(state, foe, 'evasion')).toBe(baseEvasion - 2);
    expect(groupStatParts(getStat(state, foe, 'evasion').parts)).toContainEqual(
      expect.objectContaining({ source: expect.objectContaining({ id: TALENT_VANGUARD_SHIELDBREAKER.id }), value: -2, count: 2 }),
    );
    perceiveParty(state);
    hero.actor.cooldowns = {};
    expect(candidatesOf({ state, actor: hero }).some((c) => c.def.id === ABILITY_VANGUARD_SUNDER.id && c.primary?.id === foe.id)).toBe(true);

    // Shatter 2nd stack: -4 armor total, caps at 2 stacks on a 3rd Sunder, and Sunder stops triggering at 2 stacks.
    for (let i = 0; i < 15 && (foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length ?? 0) < 2; i++) {
      hero.actor.cooldowns = {};
      runCast(state, hero, ABILITY_VANGUARD_SUNDER, foe, () => undefined);
    }
    expect(foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length).toBe(2);
    expect(statValue(state, foe, 'armor')).toBe(Math.max(0, baseArmor - 4));
    hero.actor.cooldowns = {};
    runCast(state, hero, ABILITY_VANGUARD_SUNDER, foe, () => undefined);
    expect(foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length).toBe(2);
    hero.actor.cooldowns = {};
    expect(candidatesOf({ state, actor: hero }).some((c) => c.def.id === ABILITY_VANGUARD_SUNDER.id && c.primary?.id === foe.id)).toBe(false);

    // serialize / deserialize preserves permanent status flag.
    const reloaded = deserialize(serialize(state));
    const reloadedFoe = getEntity(reloaded, foe.id) as ActorEntity;
    expect(reloadedFoe.stats?.statuses.every((s) => (s.status === 'status.exposed' ? s.permanent === true : true))).toBe(true);

    // Bully applies on BOTH plain blows and Vanguard strike abilities (Crushing Blow / Sunder / Shield Bash).
    applyStatus(state, foe, 'status.stunned', 4, () => undefined);
    const events: SimEvent[] = [];
    for (let i = 0; i < 15 && !events.some((e) => e.type === 'attacked'); i++) {
      strike(state, hero, foe, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    }
    const atk = events.find((e) => e.type === 'attacked');
    expect(atk?.type === 'attacked' ? atk.bonuses : undefined).toEqual(
      expect.arrayContaining([{ source: TALENT_VANGUARD_BULLY.id, stat: 'damage', amount: 3 }]),
    );
    const crushEvents: SimEvent[] = [];
    for (let i = 0; i < 15 && !crushEvents.some((e) => e.type === 'attacked'); i++) {
      hero.actor.cooldowns = {};
      runCast(state, hero, ABILITY_VANGUARD_CRUSHING_BLOW, foe, (e) => crushEvents.push({ ...e, turn: state.turn } as SimEvent));
    }
    const crushAtk = crushEvents.find((e) => e.type === 'attacked');
    expect(crushAtk?.type === 'attacked' ? crushAtk.bonuses : undefined).toEqual(
      expect.arrayContaining([{ source: TALENT_VANGUARD_BULLY.id, stat: 'damage', amount: 3 }]),
    );

    // Breaker's Rhythm cuts Shield Bash and Sunder cooldowns by 6 on a kill.
    foe.actor.hp = 1;
    hero.actor.cooldowns = { 'ability.shield_bash': 10, [ABILITY_VANGUARD_SUNDER.id]: 10 };
    for (let i = 0; i < 15 && foe.actor.hp > 0; i++) {
      strike(state, hero, foe, () => undefined);
    }
    expect(foe.actor.hp).toBeLessThanOrEqual(0);
    expect(hero.actor.cooldowns?.['ability.shield_bash']).toBe(4);
    expect(hero.actor.cooldowns?.[ABILITY_VANGUARD_SUNDER.id]).toBe(4);

    // Ringing Blows (+2 damage vs Stunned) on both plain blows and Crushing Blow + upgrade resolvers.
    const r = setup([
      VANGUARD(
        'Brannoc',
        {
          [TALENT_VANGUARD_TAUNT.id]: 1,
          [TALENT_VANGUARD_THICK_HIDE.id]: 5,
          [TALENT_VANGUARD_WIDE_TAUNT.id]: 3,
          [TALENT_VANGUARD_SHIELD_WALL.id]: 1,
          [TALENT_VANGUARD_STEADFAST.id]: 2,
          [TALENT_VANGUARD_GUARDIAN.id]: 1,
          [TALENT_VANGUARD_BASTION.id]: 2,
          [TALENT_VANGUARD_DRILLED_REFLEXES.id]: 2,
          [TALENT_VANGUARD_SUNDER.id]: 1,
          [TALENT_VANGUARD_HEAVY_HANDS.id]: 3,
          [TALENT_VANGUARD_BULLY.id]: 3,
          [TALENT_VANGUARD_CONCUSSIVE_BASH.id]: 1,
          [TALENT_VANGUARD_CRUSHING_BLOW.id]: 1,
          [TALENT_VANGUARD_RINGING_BLOWS.id]: 1,
        },
        [ABILITY_VANGUARD_CRUSHING_BLOW.id],
      ),
    ]);
    const w = setup([
      VANGUARD('Brannoc', {
        [TALENT_VANGUARD_RALLYING_CRY.id]: 1,
        [TALENT_VANGUARD_LONG_CAMPAIGN.id]: 5,
        [TALENT_VANGUARD_HOLD_FAST.id]: 1,
        [TALENT_VANGUARD_COMMANDING_VOICE.id]: 2,
        [TALENT_VANGUARD_BATTLE_ORDERS.id]: 1,
        [TALENT_VANGUARD_DRILLMASTER.id]: 3,
        [TALENT_VANGUARD_QUARTERMASTER.id]: 2,
        [TALENT_VANGUARD_ORDERS_RING_OUT.id]: 3,
      }),
    ]);
    expect(resolveAbility(r.state, r.hero, ABILITY_VANGUARD_TAUNT).radius).toBe(4);
    expect(resolveAbility(r.state, r.hero, ABILITY_VANGUARD_SHIELD_WALL).statusPotencyAdd).toBe(2);
    expect(resolveAbility(r.state, r.hero, ABILITY_VANGUARD_SHIELD_WALL).cooldown).toBe(14);
    expect(resolveAbility(w.state, w.hero, ABILITY_VANGUARD_BATTLE_ORDERS).effectTurnsAdd).toBe(1);
    expect(resolveAbility(w.state, w.hero, ABILITY_VANGUARD_HOLD_FAST).effectAmountAdd).toBe(4);
    expect(TALENT_VANGUARD_LAST_BASTION.id).toBeTruthy();
    expect(TALENT_VANGUARD_UNYIELDING.id).toBeTruthy();
    expect(TALENT_VANGUARD_SECOND_BREATH.id).toBeTruthy();
    const rFoe = spawnMonster(r.state, 'monster.gloam_rat', r.hero.floor, { x: 2, y: 1 }) as ActorEntity;
    if (rFoe.stats !== undefined) rFoe.stats.base.hp = 500;
    rFoe.actor.hp = 500;
    applyStatus(r.state, rFoe, 'status.stunned', 4, () => undefined);
    const rEvents: SimEvent[] = [];
    for (let i = 0; i < 15 && !rEvents.some((e) => e.type === 'attacked'); i++) {
      strike(r.state, r.hero, rFoe, (e) => rEvents.push({ ...e, turn: r.state.turn } as SimEvent));
    }
    const rAtk = rEvents.find((e) => e.type === 'attacked');
    expect(rAtk?.type === 'attacked' ? rAtk.bonuses : undefined).toContainEqual({
      source: TALENT_VANGUARD_RINGING_BLOWS.id,
      stat: 'damage',
      amount: 2,
    });
    const rCrushEvents: SimEvent[] = [];
    for (let i = 0; i < 15 && !rCrushEvents.some((e) => e.type === 'attacked'); i++) {
      r.hero.actor.cooldowns = {};
      runCast(r.state, r.hero, ABILITY_VANGUARD_CRUSHING_BLOW, rFoe, (e) => rCrushEvents.push({ ...e, turn: r.state.turn } as SimEvent));
    }
    const rCrushAtk = rCrushEvents.find((e) => e.type === 'attacked');
    expect(rCrushAtk?.type === 'attacked' ? rCrushAtk.bonuses : undefined).toContainEqual({
      source: TALENT_VANGUARD_RINGING_BLOWS.id,
      stat: 'damage',
      amount: 2,
    });
  });

  it('plays cleanly with Vanguard default Bulwark tactics (control abilities fire via Bulwark)', () => {
    const { state, hero } = setup([VANGUARD('Brannoc', { [TALENT_VANGUARD_TAUNT.id]: 1 }, [ABILITY_VANGUARD_TAUNT.id]), ALLY('Mira')]);
    applyTactics(hero.ai, defaultPicks('class.vanguard'));
    const ally = getEntity(state, state.party[1] as EntityId) as AiActor;
    ally.pos = { x: 2, y: 1 };
    ally.actor.hp = Math.max(1, Math.floor(statValue(state, ally, 'hp') * 0.4));
    spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 2 });
    perceiveParty(state);

    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.disable_foe');
    expect(choice?.request).toEqual({ id: 'cast', ability: ABILITY_VANGUARD_TAUNT.id });
    step(state, []);
    expect(checkInvariants(state)).toEqual([]);
  });
});
