/**
 * The Petrified Grove in play (ETH-251): the Thornsower's thornseed patch (its damage, stepping out of it, its
 * cooldown), the pollen-mites' bleeding bite, and Old Ironbole's regrowth that burning stops, on hand-built
 * rooms with fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { applyStatus, checkInvariants, createRun, ensureFloor, fireTrigger, getEntity, getFloor, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, RunState, SimEvent } from '../../src/sim';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['###########', '#.........#', '#.........#', '#.........#', '#.........#', '#.........#', '###########'];
const WAIT = { condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true };

function setup(rules = [WAIT]): { state: RunState; hero: ActorEntity } {
  const floorText = ROOM.map((row, y) => (y === 3 ? row.slice(0, 1) + '@' + row.slice(2) : row));
  const state = createRun({ party: [HERO], floorText, depth: 1 }, 1);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  if (hero.ai !== undefined) {
    hero.ai.rules = rules;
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

const used = (events: SimEvent[], who: ActorEntity, ability: string) =>
  events.filter((e) => e.type === 'abilityUsed' && e.actor === who.id && e.ability === ability);
const statusIds = (e: ActorEntity): string[] => (e.stats?.statuses ?? []).map((s) => s.status);

describe('Sow thornseed', () => {
  it('the thornsower lays a patch on the hero, which wounds the hero each turn, and it pays MP and recovers', () => {
    const { state, hero } = setup();
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    const hp = hero.actor.hp;
    const events = run(state, 4);
    expect(used(events, sower, 'ability.m_sow_thornseed')).toHaveLength(1);
    expect(sower.actor.mp).toBe(3);
    expect(sower.actor.cooldowns?.['ability.m_sow_thornseed']).toBeGreaterThan(0);
    expect(hero.actor.hp).toBeLessThan(hp);
  });

  it('does not lay a second patch while the first lasts, and a thornsower out of MP lays none', () => {
    const { state } = setup();
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    expect(used(run(state, 6), sower, 'ability.m_sow_thornseed')).toHaveLength(1);
    const dry = setup();
    const empty = spawnMonster(dry.state, 'monster.thornsower', 'd1', { x: 7, y: 3 }) as ActorEntity;
    empty.actor.mp = 0;
    expect(used(run(dry.state, 3), empty, 'ability.m_sow_thornseed')).toHaveLength(0);
  });

  it('an adventurer who steps out of the patch stops taking its damage', () => {
    const leave = { condition: { id: 'cond.in_harmful_zone' }, action: { id: 'act.leave_zone' }, enabled: true };
    const { state, hero } = setup([leave, WAIT]);
    spawnMonster(state, 'monster.thornsower', 'd1', { x: 7, y: 3 });
    run(state, 3);
    const hp = hero.actor.hp;
    expect(hero.pos.x).toBeGreaterThanOrEqual(1);
    // A radius-1 patch is left in a step or two; after that the hero's HP no longer moves.
    run(state, 3);
    const settled = hero.actor.hp;
    expect(settled).toBeLessThanOrEqual(hp);
    run(state, 2);
    expect(hero.actor.hp).toBe(settled);
  });

  it('keeps the caster rules after the patch: with no MP the thornsower falls back from a hero beside it', () => {
    const { state } = setup();
    const sower = spawnMonster(state, 'monster.thornsower', 'd1', { x: 3, y: 3 }) as ActorEntity;
    sower.actor.mp = 0;
    const events = run(state, 4);
    expect(events.some((e) => e.type === 'abilityUsed' && e.actor === sower.id)).toBe(false);
    expect(sower.pos.x).toBeGreaterThanOrEqual(3);
  });
});

describe('Pollen-mites', () => {
  it('make a bitten adventurer bleed', () => {
    const { state, hero } = setup();
    for (const pos of [{ x: 2, y: 3 }, { x: 2, y: 2 }, { x: 2, y: 4 }]) spawnMonster(state, 'monster.pollen_mites', 'd1', pos);
    let bled = false;
    for (let i = 0; i < 12 && !bled; i++) {
      run(state, 1);
      bled = statusIds(hero).includes('status.bleeding');
    }
    expect(bled).toBe(true);
  });
});

describe('Old Ironbole', () => {
  const turnStart = (state: RunState, boss: ActorEntity) => fireTrigger(state, boss, 'trigger.turn_start', () => undefined);

  it('mends 4 HP at the start of each turn, stops while it burns and resumes when the burn is gone', () => {
    const { state } = setup();
    const boss = spawnMonster(state, 'monster.old_ironbole', 'd1', { x: 8, y: 3 }) as ActorEntity;
    boss.actor.hp = 50;
    expect(turnStart(state, boss)).toBe(1);
    expect(boss.actor.hp).toBe(54);
    applyStatus(state, boss, 'status.burning', 3, () => undefined);
    // While it burns the flames take 2 and the sap mends nothing: 54 - 2, not 54 + 4 - 2.
    turnStart(state, boss);
    expect(boss.actor.hp).toBe(52);
    if (boss.stats !== undefined) boss.stats.statuses = boss.stats.statuses.filter((s) => s.status !== 'status.burning');
    expect(turnStart(state, boss)).toBe(1);
    expect(boss.actor.hp).toBe(56);
  });

  it('does not regrow past its maximum HP', () => {
    const { state } = setup();
    const boss = spawnMonster(state, 'monster.old_ironbole', 'd1', { x: 8, y: 3 }) as ActorEntity;
    const max = boss.actor.hp;
    boss.actor.hp = max - 1;
    turnStart(state, boss);
    expect(boss.actor.hp).toBe(max);
  });

  it('regrows over real turns while unburnt, and loses ground while burning (fixed seed)', () => {
    const net = (burning: boolean): number => {
      const { state } = setup();
      const boss = spawnMonster(state, 'monster.old_ironbole', 'd1', { x: 9, y: 5 }) as ActorEntity;
      boss.actor.hp = 40;
      if (burning) applyStatus(state, boss, 'status.burning', 30, () => undefined);
      run(state, 10);
      return boss.actor.hp - 40;
    };
    expect(net(false)).toBeGreaterThan(0);
    expect(net(true)).toBeLessThan(0);
  });
});

describe('the last Grove floor (fixed seeds)', () => {
  it('holds Old Ironbole, 2 barkreavers and 2 thornsowers on vast caves, carrying tier 3 gear', () => {
    for (const seed of [1, 2, 3]) {
      const state = createRun({ party: [HERO], dungeonId: 'dungeon.underfold' }, seed);
      const span = state.dungeon.strata.find((s) => s.stratum === 'stratum.petrified_grove');
      expect(span).toBeDefined();
      const last = `d${span?.to}`;
      for (let d = 1; d <= (span?.to as number); d++) ensureFloor(state, `d${d}`);
      expect(getFloor(state, last).terrain.width).toBe(100);
      expect(getFloor(state, last).terrain.height).toBe(50);
      const onFloor = Object.values(state.entities).filter((e) => e.floor === last && e.monster !== undefined);
      const boss = onFloor.filter((e) => e.def === 'monster.old_ironbole');
      expect(boss, `seed ${seed}`).toHaveLength(1);
      const group = onFloor.filter((e) => e.monster?.groupId === boss[0]?.monster?.groupId && e.id !== boss[0]?.id);
      const count = (def: string) => group.filter((e) => e.def === def).length;
      expect(count('monster.barkreaver')).toBeGreaterThanOrEqual(2);
      expect(count('monster.thornsower')).toBeGreaterThanOrEqual(2);
      expect(boss[0]?.monster?.overlay?.lootTier).toBe(3);
      expect(checkInvariants(state)).toEqual([]);
    }
  });
});
