/**
 * ETH-200: Vanguard talent tree structure (3 trees, 38 nodes, 79 points), full/random build
 * validity, `abilities: 'all'` conditional modifiers, and Vanguard node mechanics (Campaigner,
 * Shared Wind, Iron Discipline, Warlord's Presence, Shatter, Bully, Ringing Blows, Shieldbreaker,
 * Breaker's Rhythm).
 */
import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  ABILITY_VANGUARD_BATTLE_ORDERS,
  ABILITY_VANGUARD_CRUSHING_BLOW,
  ABILITY_VANGUARD_HOLD_FAST,
  ABILITY_VANGUARD_RALLYING_CRY,
  ABILITY_VANGUARD_SHIELD_WALL,
  ABILITY_VANGUARD_SUNDER,
  ABILITY_VANGUARD_TAUNT,
  bundleSchema,
  checkTalentNodes,
  checkTalentTrees,
  classTalentTrees,
  describeConditional,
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
  UNTIL_DEATH_TURNS,
} from '../../src/content';
import { Rng } from '../../src/core';
import {
  applyStatus,
  checkInvariants,
  createRun,
  getEntity,
  getStat,
  groupStatParts,
  perceiveParty,
  spawnMonster,
  statValue,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { resolveAbility } from '../../src/sim/abilities/state';
import { strike } from '../../src/sim/combat/strike';
import { runEffect } from '../../src/sim/stats/effects';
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

describe('ETH-200 Vanguard talent trees structure & builds', () => {
  it('validates all 3 trees, 38 nodes, 79 spendable points, and random/full builds', () => {
    const trees = classTalentTrees('class.vanguard');
    expect(trees.map((t) => t.id)).toEqual([TREE_VANGUARD_BULWARK.id, TREE_VANGUARD_WARLORD.id, TREE_VANGUARD_BREAKER.id]);
    expect(checkTalentTrees(TALENT_TREES.all())).toEqual([]);
    expect(checkTalentNodes(TALENTS.all())).toEqual([]);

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

  it('validates and formats abilities: "all" conditional modifiers', () => {
    const mod = {
      stat: 'accuracy' as const,
      op: 'add' as const,
      value: 1,
      abilities: 'all' as const,
      when: [{ kind: 'status' as const, statuses: ['status.exposed'] }],
    };
    expect(bundleSchema.safeParse({ conditional: [mod] }).success).toBe(true);
    expect(bundleSchema.safeParse({ conditional: [{ ...mod, abilities: 'other' }] }).success).toBe(false);
    expect(describeConditional(mod)).toBe('+1 accuracy against Exposed foes (on every blow)');
  });
});

describe('ETH-200 Vanguard talent node mechanics and upgrades', () => {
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
    runCast(state, hero, ABILITIES.get('ability.second_wind'), undefined, () => undefined);
    expect(hero.actor.hp).toBeGreaterThan(5);
    expect(near.actor.hp).toBeGreaterThan(5);
    expect(far.actor.hp).toBe(5);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Iron Discipline adds +10% statusResist and Warlord’s Presence adds damage on an ally’s ability strike while Inspired', () => {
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
    const party: RunConfig['party'] = [
      VANGUARD('Brannoc', build, [ABILITY_VANGUARD_RALLYING_CRY.id]),
      { name: 'Vera', classId: 'class.vanguard', raceId: 'race.human', abilities: ['ability.shield_bash'] },
    ];
    const baseRun = setup(party, 77);
    const inspiredRun = setup(party, 77);
    const baseAlly = getEntity(baseRun.state, baseRun.state.party[1] as EntityId) as AiActor;
    const inspAlly = getEntity(inspiredRun.state, inspiredRun.state.party[1] as EntityId) as AiActor;
    baseAlly.pos = { x: 1, y: 2 };
    inspAlly.pos = { x: 1, y: 2 };

    const baseFoe = spawnMonster(baseRun.state, 'monster.gloam_rat', baseRun.hero.floor, { x: 2, y: 2 }) as ActorEntity;
    const inspFoe = spawnMonster(inspiredRun.state, 'monster.gloam_rat', inspiredRun.hero.floor, { x: 2, y: 2 }) as ActorEntity;
    if (baseFoe.stats !== undefined) {
      baseFoe.stats.base.hp = 500;
      baseFoe.stats.base.evasion = 0;
    }
    if (inspFoe.stats !== undefined) {
      inspFoe.stats.base.hp = 500;
      inspFoe.stats.base.evasion = 0;
    }
    baseFoe.actor.hp = 500;
    inspFoe.actor.hp = 500;

    const resistBefore = statValue(inspiredRun.state, inspAlly, 'statusResist');
    const dmgBefore = statValue(inspiredRun.state, inspAlly, 'damage');
    applyStatus(inspiredRun.state, inspAlly, 'status.inspired', 5, () => undefined);
    applyStatus(inspiredRun.state, inspiredRun.hero, 'status.inspired', 5, () => undefined);

    expect(statValue(inspiredRun.state, inspAlly, 'statusResist')).toBe(resistBefore + 10);
    expect(getStat(inspiredRun.state, inspAlly, 'statusResist').parts).toContainEqual(
      expect.objectContaining({ source: expect.objectContaining({ id: TALENT_VANGUARD_IRON_DISCIPLINE.id }), value: 10 }),
    );
    // Inspired (+1) + Warlord's Presence (+2) = +3 damage on both plain swings and an ally's ability strike.
    expect(statValue(inspiredRun.state, inspAlly, 'damage')).toBe(dmgBefore + 3);
    expect(groupStatParts(getStat(inspiredRun.state, inspAlly, 'damage').parts)).toContainEqual(
      expect.objectContaining({ source: expect.objectContaining({ id: TALENT_VANGUARD_WARLORDS_PRESENCE.id }), value: 2, count: 2 }),
    );

    const baseBash: SimEvent[] = [];
    const inspBash: SimEvent[] = [];
    runCast(baseRun.state, baseAlly, ABILITIES.get('ability.shield_bash'), baseFoe, (e) => baseBash.push({ ...e, turn: baseRun.state.turn } as SimEvent));
    runCast(inspiredRun.state, inspAlly, ABILITIES.get('ability.shield_bash'), inspFoe, (e) => inspBash.push({ ...e, turn: inspiredRun.state.turn } as SimEvent));
    const baseAtk = baseBash.find((e) => e.type === 'attacked');
    const inspAtk = inspBash.find((e) => e.type === 'attacked');
    expect(baseAtk?.type === 'attacked' && inspAtk?.type === 'attacked').toBe(true);
    if (baseAtk?.type === 'attacked' && inspAtk?.type === 'attacked') {
      expect(inspAtk.damage - baseAtk.damage).toBe(3);
    }
  });

  it('Shatter (-4/stack, 1000 turns, 2-stack cap), Shieldbreaker (+rank party accuracy), Bully, Ringing Blows, and Breaker’s Rhythm', () => {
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
      { name: 'Kael', classId: 'class.outrider', raceId: 'race.human', abilities: ['ability.aimed_shot'] },
    ]);
    const ally = getEntity(state, state.party[1] as EntityId) as AiActor;
    ally.pos = { x: 1, y: 3 };
    const foe = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 2, y: 1 }) as ActorEntity;
    if (foe.stats !== undefined) {
      foe.stats.base.hp = 500;
      foe.stats.base.armor = 10;
      foe.stats.base.evasion = 2;
    }
    foe.actor.hp = 500;
    const baseArmor = statValue(state, foe, 'armor');
    expect(baseArmor).toBe(10);

    // Shieldbreaker gives +0 against a non-Exposed foe.
    const unexposedEvents: SimEvent[] = [];
    for (let i = 0; i < 15 && !unexposedEvents.some((e) => e.type === 'attacked'); i++) {
      strike(state, hero, foe, (e) => unexposedEvents.push({ ...e, turn: state.turn } as SimEvent));
    }
    const unexposedAtk = unexposedEvents.find((e) => e.type === 'attacked');
    expect(unexposedAtk?.type === 'attacked' ? (unexposedAtk.bonuses ?? []) : []).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ source: TALENT_VANGUARD_SHIELDBREAKER.id })]),
    );

    // Shatter 1st stack: 6 + UNTIL_DEATH_TURNS (1000) duration and -4 armor; caps at 2 stacks (-8 armor).
    for (let i = 0; i < 15 && (foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length ?? 0) < 1; i++) {
      hero.actor.cooldowns = {};
      runCast(state, hero, ABILITY_VANGUARD_SUNDER, foe, () => undefined);
    }
    const firstExposed = foe.stats?.statuses.find((s) => s.status === 'status.exposed');
    expect(firstExposed?.remaining).toBe(6 + UNTIL_DEATH_TURNS);
    expect(firstExposed?.potency).toBe(4);
    expect(statValue(state, foe, 'armor')).toBe(baseArmor - 4);

    for (let i = 0; i < 15 && (foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length ?? 0) < 2; i++) {
      hero.actor.cooldowns = {};
      runCast(state, hero, ABILITY_VANGUARD_SUNDER, foe, () => undefined);
    }
    expect(foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length).toBe(2);
    expect(statValue(state, foe, 'armor')).toBe(baseArmor - 8);
    // 3rd Sunder still caps at 2 stacks.
    hero.actor.cooldowns = {};
    runCast(state, hero, ABILITY_VANGUARD_SUNDER, foe, () => undefined);
    expect(foe.stats?.statuses.filter((s) => s.status === 'status.exposed').length).toBe(2);

    // Shieldbreaker (+2 accuracy for every party member) applies on BOTH plain blows and ability strikes (Crushing Blow & Aimed Shot).
    const plainAllyEvents: SimEvent[] = [];
    for (let i = 0; i < 15 && !plainAllyEvents.some((e) => e.type === 'attacked'); i++) {
      strike(state, ally, foe, (e) => plainAllyEvents.push({ ...e, turn: state.turn } as SimEvent));
    }
    expect(plainAllyEvents.find((e) => e.type === 'attacked')).toMatchObject({
      bonuses: expect.arrayContaining([{ source: TALENT_VANGUARD_SHIELDBREAKER.id, stat: 'accuracy', amount: 2 }]),
    });

    const aimedEvents: SimEvent[] = [];
    for (let i = 0; i < 15 && !aimedEvents.some((e) => e.type === 'attacked'); i++) {
      ally.actor.cooldowns = {};
      runCast(state, ally, ABILITIES.get('ability.aimed_shot'), foe, (e) => aimedEvents.push({ ...e, turn: state.turn } as SimEvent));
    }
    expect(aimedEvents.find((e) => e.type === 'attacked')).toMatchObject({
      bonuses: expect.arrayContaining([{ source: TALENT_VANGUARD_SHIELDBREAKER.id, stat: 'accuracy', amount: 2 }]),
    });

    // Bully applies on BOTH plain blows and Vanguard strike abilities (Crushing Blow).
    applyStatus(state, foe, 'status.stunned', 4, () => undefined);
    const events: SimEvent[] = [];
    for (let i = 0; i < 15 && !events.some((e) => e.type === 'attacked'); i++) {
      strike(state, hero, foe, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    }
    expect(events.find((e) => e.type === 'attacked')).toMatchObject({
      bonuses: expect.arrayContaining([
        { source: TALENT_VANGUARD_BULLY.id, stat: 'damage', amount: 3 },
        { source: TALENT_VANGUARD_SHIELDBREAKER.id, stat: 'accuracy', amount: 2 },
      ]),
    });

    const crushEvents: SimEvent[] = [];
    for (let i = 0; i < 15 && !crushEvents.some((e) => e.type === 'attacked'); i++) {
      hero.actor.cooldowns = {};
      runCast(state, hero, ABILITY_VANGUARD_CRUSHING_BLOW, foe, (e) => crushEvents.push({ ...e, turn: state.turn } as SimEvent));
    }
    expect(crushEvents.find((e) => e.type === 'attacked')).toMatchObject({
      bonuses: expect.arrayContaining([
        { source: TALENT_VANGUARD_BULLY.id, stat: 'damage', amount: 3 },
        { source: TALENT_VANGUARD_SHIELDBREAKER.id, stat: 'accuracy', amount: 2 },
      ]),
    });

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
    expect(rEvents.find((e) => e.type === 'attacked')).toMatchObject({
      bonuses: expect.arrayContaining([{ source: TALENT_VANGUARD_RINGING_BLOWS.id, stat: 'damage', amount: 2 }]),
    });
    const rCrushEvents: SimEvent[] = [];
    for (let i = 0; i < 15 && !rCrushEvents.some((e) => e.type === 'attacked'); i++) {
      r.hero.actor.cooldowns = {};
      runCast(r.state, r.hero, ABILITY_VANGUARD_CRUSHING_BLOW, rFoe, (e) => rCrushEvents.push({ ...e, turn: r.state.turn } as SimEvent));
    }
    expect(rCrushEvents.find((e) => e.type === 'attacked')).toMatchObject({
      bonuses: expect.arrayContaining([{ source: TALENT_VANGUARD_RINGING_BLOWS.id, stat: 'damage', amount: 2 }]),
    });
  });
});
