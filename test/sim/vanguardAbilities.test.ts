/**
 * ETH-200: Vanguard ability definitions, `useWhen` conditions and casts for all 13 Vanguard
 * abilities across Bulwark, Warlord and Breaker, plus default Bulwark tactics integration.
 */
import { describe, expect, it } from 'vitest';
import {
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
  TALENT_VANGUARD_BASTION,
  TALENT_VANGUARD_DRILLED_REFLEXES,
  TALENT_VANGUARD_GUARDIAN,
  TALENT_VANGUARD_LAST_BASTION,
  TALENT_VANGUARD_SECOND_BREATH,
  TALENT_VANGUARD_SHIELD_WALL,
  TALENT_VANGUARD_STEADFAST,
  TALENT_VANGUARD_TAUNT,
  TALENT_VANGUARD_THICK_HIDE,
} from '../../src/content';
import {
  applyStatus,
  applyTactics,
  checkInvariants,
  chooseRule,
  createRun,
  defaultPicks,
  getEntity,
  perceiveParty,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunConfig, RunState, SimEvent } from '../../src/sim';
import { candidatesOf, chooseBest } from '../../src/sim/abilities/candidates';
import { runCast } from '../../src/sim/abilities/cast';
import { fireTrigger, runEffect } from '../../src/sim/stats/effects';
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

describe('ETH-200 Vanguard abilities useWhen & execution', () => {
  it('validates all 13 Vanguard abilities and Taunt tags', () => {
    for (const ab of ALL_VANGUARD_ABILITIES) expect(abilityProblems(ab), ab.id).toEqual([]);
    expect(ABILITY_VANGUARD_TAUNT.abilityTags).toEqual(['control']);
  });

  it('fires Bulwark active abilities (Taunt, Shield Wall, Guardian) when their useWhen holds', () => {
    // 1) Taunt: fires when a foe is hitting a hurt ally (<60% HP).
    const { state: s1, hero: h1 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_TAUNT.id]), ALLY('Mira')]);
    const ally1 = getEntity(s1, s1.party[1] as EntityId) as AiActor;
    ally1.pos = { x: 2, y: 1 };
    ally1.actor.hp = Math.floor(statValue(s1, ally1, 'hp') * 0.4);
    const rat1 = spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 2, y: 2 }) as ActorEntity;
    perceiveParty(s1);
    expect(chooseBest({ state: s1, actor: h1 }, candidatesOf({ state: s1, actor: h1 }), true)?.def.id).toBe(ABILITY_VANGUARD_TAUNT.id);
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

    // 3) Battle Orders: does NOT fire on full-HP ally with 1 foe in sight; fires on wounded ally (<50%) with 1 foe, or any ally with 2+ foes.
    const { state: s3, hero: h3 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_BATTLE_ORDERS.id]), ALLY('Mira')]);
    const ally3 = getEntity(s3, s3.party[1] as EntityId) as AiActor;
    ally3.pos = { x: 3, y: 1 };
    spawnMonster(s3, 'monster.gloam_rat', h3.floor, { x: 7, y: 1 });
    perceiveParty(s3);
    expect(candidatesOf({ state: s3, actor: h3 })).toEqual([]);
    ally3.actor.hp = Math.max(1, Math.floor(statValue(s3, ally3, 'hp') * 0.4));
    perceiveParty(s3);
    expect(chooseBest({ state: s3, actor: h3 }, candidatesOf({ state: s3, actor: h3 }), true)?.def.id).toBe(ABILITY_VANGUARD_BATTLE_ORDERS.id);
    // Also fires on a healthy ally when 2+ foes are in sight.
    ally3.actor.hp = statValue(s3, ally3, 'hp');
    spawnMonster(s3, 'monster.gloam_rat', h3.floor, { x: 7, y: 2 });
    perceiveParty(s3);
    const bo = chooseBest({ state: s3, actor: h3 }, candidatesOf({ state: s3, actor: h3 }), true);
    expect(bo?.def.id).toBe(ABILITY_VANGUARD_BATTLE_ORDERS.id);
    runCast(s3, h3, ABILITY_VANGUARD_BATTLE_ORDERS, ally3, () => undefined);
    expect(ally3.stats?.statuses.some((s) => s.status === 'status.hasted')).toBe(true);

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
    // 1) Sunder: fires via single lacksStatus group on adjacent non-Exposed foes (preferring strongest); skipped once Exposed.
    const { state: s1, hero: h1 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_SUNDER.id])]);
    const weakRat1 = spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 2, y: 1 }) as ActorEntity;
    const rat1 = spawnMonster(s1, 'monster.gloam_rat', h1.floor, { x: 1, y: 2 }) as ActorEntity;
    if (rat1.stats !== undefined) rat1.stats.base.hp = 50;
    rat1.actor.hp = 50;
    perceiveParty(s1);
    const sunderCands = candidatesOf({ state: s1, actor: h1 });
    expect(sunderCands.map((c) => c.primary?.id)).toEqual(expect.arrayContaining([weakRat1.id, rat1.id]));
    expect(chooseBest({ state: s1, actor: h1 }, sunderCands, true)?.primary?.id).toBe(rat1.id);
    for (let i = 0; i < 10 && !rat1.stats?.statuses.some((s) => s.status === 'status.exposed'); i++) {
      runCast(s1, h1, ABILITY_VANGUARD_SUNDER, rat1, () => undefined);
    }
    expect(rat1.stats?.statuses.some((s) => s.status === 'status.exposed')).toBe(true);
    expect(candidatesOf({ state: s1, actor: h1 }).some((c) => c.primary?.id === rat1.id)).toBe(false);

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

    // 3) Crushing Blow: fires on any adjacent foe (`affectedAtLeast: 1`), preferring strongest.
    const { state: s3, hero: h3 } = setup([VANGUARD('Brannoc', undefined, [ABILITY_VANGUARD_CRUSHING_BLOW.id])]);
    const rat3 = spawnMonster(s3, 'monster.gloam_rat', h3.floor, { x: 2, y: 1 }) as ActorEntity;
    rat3.actor.hp = 1;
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
