/** The Silent Bellfoundry's bell, its ward and the dormant sentinels (ETH-306), on hand-built maps. */
import { beforeAll, describe, expect, it } from 'vitest';
import { defineMonster, ENCOUNTERS, MONSTER_BELL_SENTINEL, MONSTER_GLOAM_RAT, STATUSES } from '../../src/content';
import {
  checkInvariants,
  createRun,
  deserialize,
  getEntity,
  getStat,
  moveEntity,
  performAction,
  serialize,
  spawnMonster,
  step,
  validateGame,
} from '../../src/sim';
import type { ActorEntity, EntityId, RunState, SimEvent } from '../../src/sim';
import { alertMonsterOnDamage } from '../../src/sim/combat/groupAi';
import { makeNoise, sleepTurn } from '../../src/sim/combat/sleep';
import { strike } from '../../src/sim/combat/strike';
import { runEffects } from '../../src/sim/stats/effects';
import { applyStatus, clearFloorChangeStatuses, removeStatus, removeStatusesWhere, tickStatuses } from '../../src/sim/stats/statuses';
import monsterCodex from '../../src/ui/codex/renderers/monster';

const BELL = 'encounter.silent_bell';
const WARD = 'status.bell_ward';
const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const PARTY = [HERO, { ...HERO, name: 'Bram' }, { ...HERO, name: 'Cole' }];
const HALL = [
  '########################',
  '#@@@...................#',
  '#......................#',
  '#......................#',
  '#......................#',
  '########################',
];
const BELL_AT = { x: 4, y: 2 };

/** A test foe whose blows poison, and which burns whoever strikes it. */
const THORN = {
  ...MONSTER_GLOAM_RAT,
  id: 'monster.test_thorn',
  name: 'Test thorn',
  handPlaced: true,
  stats: { ...MONSTER_GLOAM_RAT.stats, hp: 200, damage: 4, accuracy: 50 },
  bundle: {
    triggers: [
      { on: 'trigger.hit', effects: [{ kind: 'applyStatus' as const, status: 'status.poisoned', turns: 9, to: 'other' as const }] },
      { on: 'trigger.struck', effects: [{ kind: 'applyStatus' as const, status: 'status.burning', turns: 9, to: 'other' as const }] },
    ],
  },
};

/** `value`, which the test expects to be there. */
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a value');
  return value;
}

beforeAll(() => {
  defineMonster(THORN);
});

function hall(seed = 3): { state: RunState; members: ActorEntity[] } {
  const state = createRun({ party: PARTY, floorText: HALL, depth: 1, monsters: false, placedEncounters: [{ encounter: BELL, depth: 1, pos: BELL_AT }] }, seed);
  const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
  moveEntity(state, must(members[0]).id, 'd1', { x: 3, y: 2 });
  return { state, members };
}

function ring(state: RunState, ringer: ActorEntity): SimEvent[] {
  const events: SimEvent[] = [];
  performAction(state, ringer, { id: 'interact' }, (e) => events.push(e as SimEvent));
  return events;
}

const wardOf = (actor: ActorEntity, id = WARD) => actor.stats?.statuses.find((s) => s.status === id);
const maxHp = (state: RunState, actor: ActorEntity) => getStat(state, actor, 'hp').value;
const quarter = (state: RunState, actor: ActorEntity) => Math.max(1, Math.round(maxHp(state, actor) / 4));
const hurt = (state: RunState, actor: ActorEntity, amount: number, events: SimEvent[] = []) =>
  runEffects({ state, emit: (e) => events.push(e as SimEvent), self: actor.id, source: 'test', potency: 1, origin: { kind: 'direct', actor: null } }, [{ kind: 'damage', amount }]);

/** Sentinels in pairs, one pair per x, along the hall's bottom row. */
function sentinels(state: RunState, pairs = 2): ActorEntity[] {
  const out: ActorEntity[] = [];
  for (let g = 0; g < pairs; g++) {
    for (let i = 0; i < 2; i++) {
      out.push(spawnMonster(state, MONSTER_BELL_SENTINEL.id, 'd1', { x: 8 + g * 6 + i, y: 4 }, undefined, { groupId: 40 + g, asleep: true, dormant: true }) as ActorEntity);
    }
  }
  return out;
}

/** Strikes until a blow lands, and returns that blow's events. */
function landBlow(state: RunState, attacker: ActorEntity, target: ActorEntity): SimEvent[] {
  for (let i = 0; i < 50; i++) {
    const events: SimEvent[] = [];
    strike(state, attacker, target, (e) => events.push(e as SimEvent));
    if (events.some((e) => e.type === 'attacked')) return events;
  }
  throw new Error('no blow landed');
}

describe('ringing the bell', () => {
  it('pays, then wards, then wakes, and leaves content valid', () => {
    validateGame();
    const { state, members } = hall();
    sentinels(state);
    const events = ring(state, must(members[0]));
    const types = events.map((e) => e.type);
    expect(events.filter((e) => e.type === 'fragmentsAwarded')).toEqual([expect.objectContaining({ amount: 8 })]);
    expect(types.indexOf('fragmentsAwarded')).toBeLessThan(types.indexOf('statusApplied'));
    expect(types.lastIndexOf('statusApplied')).toBeLessThan(types.indexOf('encounterWoke'));
    expect(events.filter((e) => e.type === 'encounterWoke')).toHaveLength(1);
    for (const m of members) expect(wardOf(m)).toEqual({ status: WARD, remaining: 0, potency: 1, shield: quarter(state, m) });
    expect(checkInvariants(state)).toEqual([]);
  });

  it('gives a member who is down or on another floor no ward', () => {
    const { state, members } = hall();
    must(members[1]).actor.hp = 0;
    must(members[2]).floor = 'd2';
    ring(state, must(members[0]));
    expect(wardOf(must(members[0]))).toBeDefined();
    expect(wardOf(must(members[1]))).toBeUndefined();
    expect(wardOf(must(members[2]))).toBeUndefined();
  });

  it('rings once: a second visit is refused and refreshes nothing', () => {
    const { state, members } = hall();
    ring(state, must(members[0]));
    hurt(state, must(members[0]), 2);
    const left = must(wardOf(must(members[0]))).shield;
    expect(ring(state, must(members[0])).map((e) => e.type)).not.toContain('fragmentsAwarded');
    expect(must(wardOf(must(members[0]))).shield).toBe(left);
  });

  it.each([
    ['none', 0],
    ['some', 2],
    ['all', 4],
  ])('wakes what still stands, with %s of the sentinels killed', (_name, killed) => {
    const { state, members } = hall();
    const all = sentinels(state);
    for (const s of all.slice(0, killed)) hurt(state, s, 999);
    // A kill through `runEffects` alone leaves the body: take it off the floor as a death does.
    for (const s of all.slice(0, killed)) {
      Reflect.deleteProperty(state.entities, s.id);
      const floor = must(state.floors.d1);
      floor.entities.splice(floor.entities.indexOf(s.id), 1);
    }
    const events = ring(state, must(members[0]));
    const standing = all.filter((s) => state.entities[s.id] !== undefined);
    for (const s of standing) {
      expect(s.monster?.asleep).toBeUndefined();
      expect(s.monster?.dormant).toBeUndefined();
      expect(s.monster?.alert?.pos).toEqual(must(members[0]).pos);
    }
    expect(events.some((e) => e.type === 'encounterWoke')).toBe(killed < 4);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('the Bell ward', () => {
  it.each([
    ['partial', -2],
    ['exact', 0],
    ['overflowing', 3],
  ])('takes a %s hit, and only the excess reaches HP', (_name, over) => {
    const { state, members } = hall();
    const hero = must(members[0]);
    ring(state, hero);
    const pool = must(must(wardOf(hero)).shield);
    const hp = hero.actor.hp;
    hurt(state, hero, pool + over);
    expect(hero.actor.hp).toBe(hp - Math.max(0, over));
    expect(wardOf(hero)?.shield).toBe(over < 0 ? -over : undefined);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('absorbs after Warded, whichever went on first, and both pools count', () => {
    for (const wardedFirst of [true, false]) {
      const { state, members } = hall();
      const hero = must(members[0]);
      const warded = () => applyStatus(state, hero, 'status.warded', 5, () => undefined, 1, false, undefined, 3);
      if (wardedFirst) warded();
      ring(state, hero);
      if (!wardedFirst) warded();
      const pool = must(must(wardOf(hero)).shield);
      hurt(state, hero, 4);
      expect(wardOf(hero, 'status.warded')).toBeUndefined();
      expect(must(wardOf(hero)).shield).toBe(pool - 1);
      expect(hero.actor.hp).toBe(maxHp(state, hero));
    }
  });

  it('is not healed or refilled by healing', () => {
    const { state, members } = hall();
    const hero = must(members[0]);
    ring(state, hero);
    hurt(state, hero, must(must(wardOf(hero)).shield) + 3);
    hero.actor.hp = 1;
    runEffects({ state, emit: () => undefined, self: hero.id, source: 'test', potency: 1, origin: { kind: 'direct', actor: null } }, [{ kind: 'heal', amount: 999 }]);
    expect(hero.actor.hp).toBe(maxHp(state, hero));
    expect(wardOf(hero)).toBeUndefined();
  });

  it('outlasts time, floor changes and cures, and nothing renews it', () => {
    const { state, members } = hall();
    const hero = must(members[0]);
    ring(state, hero);
    const before = structuredClone(wardOf(hero));
    for (let i = 0; i < 1000; i++) tickStatuses(state, hero, () => undefined);
    clearFloorChangeStatuses(state, hero, () => undefined);
    removeStatus(state, hero, WARD, () => undefined);
    removeStatusesWhere(state, hero, () => true, undefined, () => undefined, 'test');
    expect(wardOf(hero)).toEqual(before);
    expect(() => applyStatus(state, hero, WARD, 5, () => undefined)).toThrow();
    expect(STATUSES.get(WARD).untilSpent).toBe(true);
    expect(JSON.parse(JSON.stringify(wardOf(hero)))).toEqual(before);
  });

  it('survives a reload before and after ringing', () => {
    const { state } = hall();
    const early = deserialize(serialize(state));
    ring(early, getEntity(early, early.party[0] as EntityId) as ActorEntity);
    const late = deserialize(serialize(early));
    const hero = getEntity(late, late.party[0] as EntityId) as ActorEntity;
    expect(must(wardOf(hero)).shield).toBe(quarter(late, hero));
    expect(ring(late, hero).map((e) => e.type)).not.toContain('statusApplied');
    expect(checkInvariants(late)).toEqual([]);
  });

  it.each([
    ['the Bell ward takes the whole blow', 'bell', 100, true],
    ['Warded takes the whole blow', 'warded', 100, false],
    ['both share it', 'both', 1, true],
    ['Warded takes all of it in front of the Bell ward', 'both', 100, false],
  ])('keeps on-hit effects honest when %s', (_name, wards, wardedPool, lands) => {
    const { state, members } = hall();
    const hero = must(members[0]);
    if (wards !== 'warded') {
      ring(state, hero);
      must(wardOf(hero)).shield = 100;
    }
    if (wards !== 'bell') applyStatus(state, hero, 'status.warded', 5, () => undefined, 1, false, undefined, wardedPool);
    const thorn = spawnMonster(state, THORN.id, 'd1', { x: 2, y: 2 }) as ActorEntity;
    landBlow(state, thorn, hero);
    expect(wardOf(hero, 'status.poisoned') !== undefined).toBe(lands);
  });

  it('still counts a swallowed blow as being struck', () => {
    const { state, members } = hall();
    const hero = must(members[0]);
    const thorn = spawnMonster(state, THORN.id, 'd1', { x: 2, y: 2 }) as ActorEntity;
    applyStatus(state, thorn, 'status.warded', 5, () => undefined, 1, false, undefined, 1);
    ring(state, hero);
    // Give the foe a Bell ward of its own, so its own struck trigger is what is asked about.
    must(thorn.stats).statuses = [{ status: WARD, remaining: 0, potency: 1, shield: 100 }];
    must(hero.stats).base.accuracy = 50;
    landBlow(state, hero, thorn);
    expect(thorn.actor.hp).toBe(200);
    expect(wardOf(hero, 'status.burning')).toBeDefined();
  });
});

describe('dormant sentinels', () => {
  it('draw nothing and stay dormant through footsteps and fights beside them', () => {
    const { state, members } = hall();
    const [first] = sentinels(state);
    moveEntity(state, must(members[0]).id, 'd1', { x: 8, y: 3 });
    const rng = JSON.stringify(state.rng);
    for (let i = 0; i < 200; i++) {
      sleepTurn(state, must(first), () => undefined);
      makeNoise(state, 'd1', must(first).pos, () => undefined, must(members[0]));
    }
    expect(JSON.stringify(state.rng)).toBe(rng);
    for (let i = 0; i < 40; i++) step(state, []);
    for (const m of Object.values(state.entities)) if (m.def === MONSTER_BELL_SENTINEL.id) expect(m.monster?.dormant).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('take no alert and do not wake from a harmless touch', () => {
    const { state, members } = hall();
    const [first] = sentinels(state);
    alertMonsterOnDamage(state, must(first), must(members[0]));
    expect(must(first).monster?.dormant).toBe(true);
    expect(must(first).monster?.alert).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('wake with their partner, and no other pair, when struck', () => {
    const { state, members } = hall();
    const [a, b, c, d] = sentinels(state);
    moveEntity(state, must(members[0]).id, 'd1', { x: 7, y: 4 });
    const events = landBlow(state, must(members[0]), must(a));
    expect(events.map((e) => e.type)).toContain('ambushStrike');
    expect([a, b, c, d].map((s) => must(s).monster?.dormant === true)).toEqual([false, false, true, true]);
    expect(must(b).monster?.alert).toBeDefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('wake with their partner from damage that is no blow, a lethal one included', () => {
    const { state } = hall();
    const [a, b, c, d] = sentinels(state);
    hurt(state, must(a), 1);
    expect(must(b).monster?.asleep).toBeUndefined();
    hurt(state, must(c), 999);
    expect(must(d).monster?.dormant).toBeUndefined();
    expect(must(a).monster?.dormant).toBeUndefined();
  });

  it('are told of in the Codex as dormant', () => {
    const row = must(monsterCodex.fields)(MONSTER_BELL_SENTINEL).find((f) => f.label === 'Sleeps');
    expect(row?.value).toBe('Dormant until roused');
    expect(ENCOUNTERS.get(BELL).uses).toBe(1);
  });
});
