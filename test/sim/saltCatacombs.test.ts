/**
 * The Salt Catacombs' casters in play (ETH-140): Salting and the Salted status, the thurifer's censer
 * cloud, a support with no cloud, and the Reliquarian's rules, on hand-built rooms with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { MONSTERS, ROLE_RULES } from '../../src/content';
import { applyStatus, checkInvariants, corpsesOnFloor, createRun, ensureFloor, getEntity, getFloor, killActor, moveEntity, perceiveParty, ruleDecide, runEffect, spawnMonster, statValue, step, tickStatuses, waitDecide } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';
import { zoneSummaryText } from '../../src/sim/combat/zones';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];

function setup(): { state: RunState; hero: ActorEntity } {
  const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@' + row.slice(2) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  if (hero.ai !== undefined) {
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete hero.ai.tactics;
  }
  return { state, hero };
}

function run(state: RunState, steps: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    all.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return all;
}

const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);
const used = (events: SimEvent[], who: ActorEntity, ability: string) =>
  events.filter((e) => e.type === 'abilityUsed' && e.actor === who.id && e.ability === ability);

describe('the censer cloud', () => {
  it('the thurifer lays a cloud on the hero, the hero is made queasy, and it pays MP and recovers', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const events = run(state, 3);
    expect(used(events, thurifer, 'ability.m_smothering_censer')).toHaveLength(1);
    expect(thurifer.actor.mp).toBe(3);
    expect(thurifer.actor.cooldowns?.['ability.m_smothering_censer']).toBeGreaterThan(0);
    expect(statusIds(hero)).toContain('status.queasy');
  });

  it('recovers over exactly two of its own turns after casting, and slows itself on the second cast too', () => {
    const { state } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const decisions: { remaining: number; speed: number }[] = [];
    const events: SimEvent[] = [];
    for (let i = 0; i < 12; i++) {
      events.push(...step(state, [], { decide: (ctx) => {
        if (ctx.actor.id === thurifer.id) decisions.push({
          remaining: thurifer.stats?.statuses.find((s) => s.status === 'status.hobbled')?.remaining ?? 0,
          speed: statValue(state, thurifer, 'speed'),
        });
        return ruleDecide(ctx);
      } }));
    }
    expect(decisions.slice(0, 4)).toEqual([
      { remaining: 0, speed: 90 },
      { remaining: 2, speed: 54 },
      { remaining: 1, speed: 54 },
      { remaining: 0, speed: 90 },
    ]);
    expect(events.filter((e) => e.type === 'statusApplied' && e.actor === thurifer.id && e.status === 'status.hobbled')).toMatchObject([
      { turns: 3, selfApplied: true, mode: 'new' },
      { turns: 3, selfApplied: true, mode: 'new' },
    ]);
    expect(events.filter((e) => e.type === 'statusExpired' && e.actor === thurifer.id && e.status === 'status.hobbled')).toHaveLength(2);
  });

  it('keeps a longer existing slow and respects status resistance', () => {
    const { state } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    applyStatus(state, thurifer, 'status.hobbled', 8, () => undefined);
    const refreshed = run(state, 4).find((e) => e.type === 'statusApplied' && e.actor === thurifer.id && e.status === 'status.hobbled');
    expect(refreshed).toMatchObject({ turns: 8, mode: 'refreshed', selfApplied: true });
    const resisted = setup();
    const resistant = spawnMonster(resisted.state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    if (resistant.stats === undefined) throw new Error('Thurifer has no stats');
    resistant.stats.base.statusResist = 50;
    const applied = run(resisted.state, 3).find((e) => e.type === 'statusApplied' && e.actor === resistant.id && e.status === 'status.hobbled');
    expect(applied).toMatchObject({ turns: 1, resisted: 2, selfApplied: true });
    expect(statValue(resisted.state, resistant, 'speed')).toBe(90);
  });

  it('marks application and recovery out of sight as hidden', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 9, y: 3 }) as ActorEntity;
    moveEntity(state, hero.id, 'd1', { x: 1, y: 1 });
    if (hero.stats === undefined) throw new Error('hero has no stats');
    hero.stats.base.sight = 1;
    perceiveParty(state);
    const events: object[] = [];
    const emit = (event: object) => { events.push(event); };
    applyStatus(state, thurifer, 'status.hobbled', 1, emit, 1, true, thurifer);
    tickStatuses(state, thurifer, emit);
    expect(events).toMatchObject([
      { type: 'statusApplied', status: 'status.hobbled', visible: false, selfApplied: true },
      { type: 'statusExpired', status: 'status.hobbled', visible: false },
    ]);
  });

  it('does not lay a second cloud while the first lasts, then lays another once it has gone and the cooldown is over', () => {
    const { state, hero } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    const first = run(state, 6);
    expect(used(first, thurifer, 'ability.m_smothering_censer')).toHaveLength(1);
    const later = run(state, 3);
    expect(used(later, thurifer, 'ability.m_smothering_censer')).toHaveLength(1);
    expect(hero.actor.hp).toBeGreaterThan(0);
  });

  it('a thurifer out of MP lays nothing', () => {
    const { state } = setup();
    const thurifer = spawnMonster(state, 'monster.thurifer', 'd1', { x: 6, y: 3 }) as ActorEntity;
    thurifer.actor.mp = 0;
    const events = run(state, 3);
    expect(used(events, thurifer, 'ability.m_smothering_censer')).toHaveLength(0);
  });

  it('a support with no zone ability behaves as before: its rule list gains one rule that is inert', () => {
    // The lector wards and then waits, exactly as in the Buried Vigil test; the new rule never fires.
    const { state } = setup();
    const warden = spawnMonster(state, 'monster.vigil_warden', 'd1', { x: 2, y: 3 }) as ActorEntity;
    const lector = spawnMonster(state, 'monster.vigil_lector', 'd1', { x: 4, y: 3 }) as ActorEntity;
    const events = run(state, 6);
    expect(used(events, lector, 'ability.m_warding_rite')).toHaveLength(1);
    expect(events.some((e) => e.type === 'abilityUsed' && e.ability === 'ability.m_smothering_censer')).toBe(false);
    expect(statusIds(warden)).toContain('status.warded');
    expect(ROLE_RULES.support.map((r) => r.action.id)).toContain('act.lay_zone');
  });
});

describe('Salting and the Salted status', () => {
  it('the brineveil salts the nearest adventurer once, with no damage', () => {
    const { state, hero } = setup();
    const veil = spawnMonster(state, 'monster.brineveil', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 3);
    expect(used(events, veil, 'ability.m_salting')).toHaveLength(1);
    expect(statusIds(hero)).toContain('status.salted');
    expect(hero.actor.hp).toBe(hp);
    expect(veil.actor.mp).toBe(4);
  });

  it('does not salt a hero who is already salted', () => {
    const { state, hero } = setup();
    applyStatus(state, hero, 'status.salted', 20, () => undefined);
    const veil = spawnMonster(state, 'monster.brineveil', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const events = run(state, 3);
    expect(used(events, veil, 'ability.m_salting')).toHaveLength(0);
  });

  const healOf = (state: RunState, hero: ActorEntity, amount: number): number => {
    hero.actor.hp = 1;
    runEffect({ state, emit: () => undefined, self: hero.id, source: 'test', potency: 1 }, { kind: 'heal', amount });
    return hero.actor.hp - 1;
  };

  it('halves a heal, rounding up and never below 1, and leaves an unsalted heal as it was', () => {
    const { state, hero } = setup();
    expect(healOf(state, hero, 6)).toBe(6);
    applyStatus(state, hero, 'status.salted', 20, () => undefined);
    expect(healOf(state, hero, 6)).toBe(3);
    expect(healOf(state, hero, 5)).toBe(3);
    expect(healOf(state, hero, 1)).toBe(1);
  });
});

describe('the Reliquarian', () => {
  it('has the caster label but salts first and then stands and fights', () => {
    const def = MONSTERS.get('monster.reliquarian');
    expect(def.role).toBe('caster');
    expect(def.rules?.[0]?.action.id).toBe('act.hex_foe');
    expect(def.rules?.map((r) => r.action.id)).not.toContain('act.fall_back');
    expect(def.rules?.map((r) => r.action.id)).not.toContain('act.keep_distance');
  });

  it('salts the hero, then walks up and strikes instead of keeping away', () => {
    const { state, hero } = setup();
    const boss = spawnMonster(state, 'monster.reliquarian', 'd1', { x: 5, y: 3 }) as ActorEntity;
    const events = run(state, 10);
    expect(used(events, boss, 'ability.m_salting').length).toBeGreaterThanOrEqual(1);
    expect(statusIds(hero)).toContain('status.salted');
    expect(events.some((e) => (e.type === 'attacked' || e.type === 'missed') && e.actor === boss.id)).toBe(true);
  });
});

describe('a healer and a salted ally', () => {
  it('does not loop on healing: the heals stop once the ally is whole or the healer is out of MP', () => {
    const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@@' + row.slice(3) : row));
    const state = createRun(
      { party: [{ name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human' }, { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' }], floorText, depth: 1 },
      1,
    );
    const [healer, ally] = state.party.map((id) => getEntity(state, id) as ActorEntity) as [ActorEntity, ActorEntity];
    ally.actor.hp = 1;
    applyStatus(state, ally, 'status.salted', 200, () => undefined);
    const healedAt: number[] = [];
    for (let i = 0; i < 120; i++) {
      for (const e of step(state, [])) if (e.type === 'healed' && e.actor === ally.id) healedAt.push(i);
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(healedAt.length).toBeGreaterThan(0);
    // The ally ends healed or the healer ends dry, and the last heal is well before the end (no endless casting).
    expect(healedAt[healedAt.length - 1]).toBeLessThan(100);
    expect(ally.actor.hp > 1 || healer.actor.mp < 5).toBe(true);
  });
});

describe('the last Catacombs floor (fixed seeds)', () => {
  it('holds the Reliquarian and its 2 / 2 / 1 guard on wide halls, carrying tier 3 gear', () => {
    for (const seed of [1, 2, 3]) {
      // Forks off (ETH-416): this builds a later stratum's floor before anyone has chosen a way to it.
      const state = createRun({ party: [HERO], dungeonId: 'dungeon.underfold', forks: {} }, seed);
      const span = state.dungeon.strata.find((s) => s.stratum === 'stratum.salt_catacombs');
      expect(span).toBeDefined();
      const last = `d${span?.to}`;
      for (let d = 1; d <= (span?.to as number); d++) ensureFloor(state, `d${d}`);
      expect(getFloor(state, last).terrain.width).toBe(96);
      expect(getFloor(state, last).terrain.height).toBe(48);
      const onFloor = Object.values(state.entities).filter((e) => e.floor === last && e.monster !== undefined);
      const boss = onFloor.filter((e) => e.def === 'monster.reliquarian');
      expect(boss, `seed ${seed}`).toHaveLength(1);
      const group = onFloor.filter((e) => e.monster?.groupId === boss[0]?.monster?.groupId && e.id !== boss[0]?.id);
      const count = (def: string) => group.filter((e) => e.def === def).length;
      expect(count('monster.cured_husk')).toBeGreaterThanOrEqual(2);
      expect(count('monster.thurifer')).toBeGreaterThanOrEqual(2);
      expect(count('monster.grave_sexton')).toBeGreaterThanOrEqual(1);
      expect(boss[0]?.monster?.overlay?.lootTier).toBe(3);
      expect(boss[0]?.monster?.overlay?.carries?.length).toBeGreaterThanOrEqual(2);
      expect(checkInvariants(state)).toEqual([]);
    }
  });
});

describe('zone hover text names who the cloud lands on', () => {
  it('reads "adventurers" for a monster zone on its foes and "foes" for a party zone', () => {
    const effects = [{ kind: 'applyStatus' as const, status: 'status.queasy', turns: 3 }];
    expect(zoneSummaryText('foes', effects, 'monster')).toBe('adventurers: gain Queasy');
    expect(zoneSummaryText('foes', effects, 'party')).toBe('foes: gain Queasy');
    expect(zoneSummaryText('allies', effects, 'monster')).toBe('allies: gain Queasy');
  });

  it('halves a corpse meal for a salted eater and leaves an unsalted meal alone', () => {
    const meal = (salted: boolean): number => {
      const state = createRun({ party: [{ name: 'Syl', classId: 'class.vanguard', raceId: 'race.briarfolk' }], floorText: ROOM.map((r, y) => (y === 3 ? r.slice(0, 1) + '@' + r.slice(2) : r)), depth: 1, monsters: false }, 7);
      const eater = getEntity(state, state.party[0] as number) as ActorEntity;
      const foe = spawnMonster(state, 'monster.cavern_brute', 'd1', { x: 2, y: 3 }) as ActorEntity;
      killActor(state, foe, () => undefined, { cause: 'actor.adventurer', killer: eater });
      const corpse = corpsesOnFloor(state, 'd1')[0];
      eater.actor.hp = 1;
      if (salted) applyStatus(state, eater, 'status.salted', 20, () => undefined);
      step(state, [{ type: 'playerAction', actor: eater.id, action: { id: 'consumeCorpse' } as never }], { decide: waitDecide });
      expect(corpse?.heal).toBeGreaterThan(2);
      return eater.actor.hp - 1;
    };
    const plain = meal(false);
    expect(meal(true)).toBe(Math.ceil(plain / 2));
  });
});
