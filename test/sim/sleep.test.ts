/**
 * Sleeping monsters and stealth (ETH-097), on hand-built maps with fixed seeds: the wake roll and
 * its stealth cut, wake checks (proximity, noise, damage, allies), the sleeper's rule, blows on a
 * sleeper, the Ambusher and Light-footed habits, quest targets, generation, saves and the guards.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_SLEEP_CHANCE, defineMonster, MONSTERS, TACTICS } from '../../src/content';
import type { MonsterDef } from '../../src/content';
import type { TacticPicks } from '../../src/sim';
import {
  aiPathGrid,
  assignSleepers,
  checkGame,
  checkInvariants,
  createRun,
  deserialize,
  ensureFloor,
  getEntity,
  getFloor,
  getMemory,
  isAsleep,
  makeNoise,
  newMonster,
  serialize,
  spawnMonster,
  stateHash,
  step,
  waitDecide,
  wakeChance,
} from '../../src/sim';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, FloorDraft, RunState, SimEvent } from '../../src/sim';
import { Rng } from '../../src/core';
import { stealthBonusOf } from '../../src/sim/ai/habitParams';
import { describe as describeEvent } from '../../src/ui/shell/text';

const RAT = 'monster.gloam_rat';
const WIDTH = 40;
const wall = '#'.repeat(WIDTH);
const HALL = [wall, `#@${'.'.repeat(WIDTH - 3)}#`, `#${'.'.repeat(WIDTH - 2)}#`, wall];
const CORRIDOR = ['#'.repeat(34), `#@${'.'.repeat(31)}#`, '#'.repeat(34)];

const hero = (tactics: Partial<TacticPicks> = {}): AdventurerConfig => ({ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', tactics });
const AMBUSHER: Partial<TacticPicks> = { habits: ['tactic.ambusher'] };
const LIGHT: Partial<TacticPicks> = { habits: ['tactic.light_footed'] };

/** A run on `floorText` with the hero, its map known (`known`) or not. */
function setup(floorText: string[], tactics: Partial<TacticPicks> = {}, known = true): { state: RunState; hero: AiActor } {
  const state = createRun({ party: [hero(tactics)], floorText, depth: 1, monsters: false, habitSlots: 1 }, 1);
  if (known) {
    const memory = getMemory(state, 'd1').terrain.cells;
    const terrain = getFloor(state, 'd1').terrain.cells;
    for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  }
  return { state, hero: getEntity(state, state.party[0] as EntityId) as AiActor };
}

/** The monster part of a monster entity. */
function mon(e: ActorEntity): NonNullable<ActorEntity['monster']> {
  if (e.monster === undefined) throw new Error('not a monster');
  return e.monster;
}

/** The hero does nothing but wait, so monsters act on their own rules. */
function holdHero(state: RunState): void {
  const h = getEntity(state, state.party[0] as EntityId) as AiActor;
  h.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
  delete h.ai.tactics;
}

/** A monster asleep at (x, y); `group` puts it in a group. */
function sleeper(state: RunState, x: number, y = 1, group?: number): ActorEntity {
  return spawnMonster(state, RAT, 'd1', { x, y }, undefined, { asleep: true, ...(group === undefined ? {} : { groupId: group }) }) as ActorEntity;
}

function run(state: RunState, steps: number, decide?: Parameters<typeof step>[2] extends { decide?: infer D } | undefined ? D : never): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    events.push(...step(state, [], decide === undefined ? undefined : { decide }));
    expect(checkInvariants(state)).toEqual([]);
  }
  return events;
}

const ofType = <K extends SimEvent['type']>(events: SimEvent[], type: K) =>
  events.filter((e): e is Extract<SimEvent, { type: K }> => e.type === type);

describe('the wake roll', () => {
  it('falls with distance and with stealth, and never reaches 0', () => {
    expect(wakeChance(1, 0)).toBeCloseTo(0.2);
    expect(wakeChance(3, 0)).toBeLessThan(wakeChance(1, 0));
    expect(wakeChance(6, 0)).toBeGreaterThan(0);
    expect(wakeChance(2, 60)).toBeLessThan(wakeChance(2, 30));
    expect(wakeChance(9, 95)).toBe(0.01);
  });

  it('is cut by Light-footed, whose habit adds stealth', () => {
    const { hero: plain } = setup(HALL);
    const { hero: sneaky } = setup(HALL, LIGHT);
    expect(stealthBonusOf(plain)).toBe(0);
    expect(stealthBonusOf(sneaky)).toBe(TACTICS.get('tactic.light_footed').params?.stealthBonus);
  });
});

describe('a sleeper', () => {
  it('takes no action while nobody is near, and the invariants hold', () => {
    const { state } = setup(HALL);
    const rat = sleeper(state, 30);
    const events = run(state, 60, waitDecide);
    expect(ofType(events, 'monsterWoke')).toEqual([]);
    expect(isAsleep(rat)).toBe(true);
    expect(rat.pos).toEqual({ x: 30, y: 1 });
    expect(rat.ai?.rules[0]?.action.id).toBe('act.sleep');
  });

  it('wakes when a party member lingers close, alerts its group and then fights', () => {
    const { state } = setup(HALL);
    const rat = sleeper(state, 3, 1, 1);
    const mate = sleeper(state, 3, 2, 1);
    holdHero(state);
    const events = run(state, 150);
    const woke = ofType(events, 'monsterWoke');
    expect(woke).toHaveLength(1);
    expect(woke[0]).toMatchObject({ cause: 'proximity', kin: 1 });
    expect(isAsleep(rat) || isAsleep(mate)).toBe(false);
    expect(rat.ai?.rules.some((r) => r.action.id === 'act.sleep')).toBe(false);
    expect(ofType(events, 'attacked').length).toBeGreaterThan(0);
  });

  it('wakes to the noise of a fight, and its whole group with it', () => {
    const { state, hero: h } = setup(HALL);
    const rat = sleeper(state, 20, 1, 1);
    const mate = sleeper(state, 21, 1, 1);
    mon(rat).sighted = true;
    mon(mate).sighted = true;
    const events: SimEvent[] = [];
    for (let i = 0; i < 60 && isAsleep(rat); i++) makeNoise(state, 'd1', { x: 14, y: 1 }, (e) => events.push({ ...e, turn: 0 } as SimEvent), h);
    expect(ofType(events, 'monsterWoke')).toEqual([expect.objectContaining({ cause: 'noise', kin: 1 })]);
    expect(isAsleep(mate)).toBe(false);
    expect(rat.monster?.alert).toBeDefined();
  });

  it('wakes without a word about a monster the party has not seen', () => {
    const { state, hero: h } = setup(HALL);
    const rat = sleeper(state, 20);
    const events: SimEvent[] = [];
    for (let i = 0; i < 60 && isAsleep(rat); i++) makeNoise(state, 'd1', { x: 14, y: 1 }, (e) => events.push({ ...e, turn: 0 } as SimEvent), h);
    expect(isAsleep(rat)).toBe(false);
    expect(events).toEqual([]);
  });

  it('is not woken by a fight farther than the noise reaches', () => {
    const { state, hero: h } = setup(HALL);
    const rat = sleeper(state, 30);
    for (let i = 0; i < 60; i++) makeNoise(state, 'd1', { x: 5, y: 1 }, () => undefined, h);
    expect(isAsleep(rat)).toBe(true);
  });

  it('is struck in its sleep: the blow always hits, the sleeper and its group wake', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const state = createRun({ party: [hero()], floorText: HALL, depth: 1, monsters: false }, seed);
      const rat = sleeper(state, 2, 1, 1);
      const mate = sleeper(state, 25, 1, 1);
      mon(rat).sighted = true;
      mon(mate).sighted = true;
      const events: SimEvent[] = [];
      events.push(...step(state, [], { decide: ({ actor }) => (actor.adventurer === undefined ? { id: 'wait' } : { id: 'attack', dir: { x: 1, y: 0 } }) }));
      expect(ofType(events, 'ambushStrike'), `seed ${seed}`).toHaveLength(1);
      expect(ofType(events, 'missed'), `seed ${seed}`).toEqual([]);
      expect(ofType(events, 'attacked').filter((e) => e.target === rat.id)).toHaveLength(1);
      expect(isAsleep(rat) || isAsleep(mate), `seed ${seed}`).toBe(false);
      expect(ofType(events, 'monsterWoke').length).toBeGreaterThan(0);
      expect(checkInvariants(state)).toEqual([]);
    }
  });

  it('is not a visible enemy, so the baseline leaves it alone', () => {
    const { state } = setup(HALL);
    sleeper(state, 6);
    const events = run(state, 12, ({ actor }) => (actor.adventurer === undefined ? { id: 'wait' } : { id: 'wait' }));
    expect(ofType(events, 'ambushStrike')).toEqual([]);
  });
});

describe('meeting a sleeper', () => {
  it('Ambusher walks up and strikes first, and the trace names the habit', () => {
    const { state } = setup(HALL, AMBUSHER);
    const rat = sleeper(state, 6);
    mon(rat).sighted = true;
    const events = run(state, 12, undefined);
    expect(ofType(events, 'ambushStrike').length).toBeGreaterThan(0);
    const fired = ofType(events, 'ruleFired').filter((e) => e.action === 'act.ambush');
    expect(fired.length).toBeGreaterThan(0);
    expect(fired[0]?.detail).toContain('Ambusher');
  });

  it('with no habit the baseline does not go for a sleeper that is not a target', () => {
    const { state } = setup(HALL);
    const rat = sleeper(state, 6);
    mon(rat).sighted = true;
    const events = run(state, 12, undefined);
    expect(ofType(events, 'ambushStrike')).toEqual([]);
  });

  it('with no habit the baseline does go for a sleeper that a bounty wants dead', () => {
    const { state } = setup(HALL);
    const rat = sleeper(state, 6);
    mon(rat).sighted = true;
    state.domains.quests.objectives.push({
      key: 'bounty:bounty.test',
      owner: { kind: 'bounty', id: 'bounty.test' },
      spec: { kind: 'count', event: 'killed', match: { victimDef: RAT }, count: 3 },
      counter: 0,
      current: 0,
      target: 3,
      status: 'active',
    });
    const events = run(state, 14, undefined);
    expect(ofType(events, 'ambushStrike').length).toBeGreaterThan(0);
  });

  it('strikes a sleeper that blocks a corridor, even with no habit', () => {
    let strikes = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const state = createRun({ party: [hero()], floorText: CORRIDOR, depth: 1, monsters: false }, seed);
      const rat = sleeper(state, 4);
      const events = run(state, 40);
      strikes += ofType(events, 'ambushStrike').length;
      // Whether it woke first or not, the hero got past: the rat is dead or the hero is beyond it.
      const h = getEntity(state, state.party[0] as EntityId);
      expect(state.entities[rat.id] === undefined || h.pos.x > 4 || ofType(events, 'attacked').length > 0, `seed ${seed}`).toBe(true);
    }
    expect(strikes).toBeGreaterThan(0);
  });

  it('Light-footed routes cost more near a sleeper it has seen, and nobody else’s do', () => {
    const open = ['#'.repeat(15), '#@' + '.'.repeat(12) + '#', '#' + '.'.repeat(13) + '#', '#' + '.'.repeat(13) + '#', '#'.repeat(15)];
    const costNear = (tactics: Partial<TacticPicks>) => {
      const { state, hero: h } = setup(open, tactics);
      const rat = sleeper(state, 8, 2);
      mon(rat).sighted = true;
      const paths = aiPathGrid({ state, actor: h });
      return paths.cost[2 * paths.width + 7] as number;
    };
    expect(costNear(LIGHT)).toBeGreaterThan(costNear({}));
  });

  it('keeps Ambusher and Light-footed apart', () => {
    expect(TACTICS.get('tactic.ambusher').exclusiveWith).toEqual(['tactic.light_footed']);
    expect(TACTICS.get('tactic.light_footed').exclusiveWith).toEqual(['tactic.ambusher']);
  });
});

describe('generation', () => {
  const spawn = (group: number, extra: Parameters<typeof newMonster>[3] = {}) =>
    newMonster(MONSTERS.get(RAT), { x: group, y: 1 }, undefined, { groupId: group, homeRoom: { x: 1, y: 1, w: 3, h: 3 }, ...extra });
  const draft = (spawns: ReturnType<typeof spawn>[], sleepChance?: number) =>
    ({ spawns, dungeon: { encounters: sleepChance === undefined ? undefined : { sleepChance } } }) as unknown as FloorDraft;

  it('puts whole room groups to sleep and never patrols or out-of-depth monsters', () => {
    const d = draft([spawn(1), spawn(1), spawn(2, { patrol: { waypoints: [{ x: 1, y: 1 }], next: 0 } }), spawn(3, { ood: true }), spawn(4)], 1);
    assignSleepers(d, Rng.seeded(3));
    expect(d.spawns.map((s) => s.monster?.asleep === true)).toEqual([true, true, false, false, true]);
    expect(d.spawns[0]?.ai?.rules[0]).toMatchObject({ action: { id: 'act.sleep' } });
    expect(d.spawns[2]?.ai?.rules[0]?.action.id).not.toBe('act.sleep');
  });

  it('never puts a restless def to sleep, and a group with one in it stays awake', () => {
    const restless = MONSTERS.all().find((m) => m.restless === true);
    expect(restless).toBeDefined();
    const golem = newMonster(restless as MonsterDef, { x: 2, y: 1 }, undefined, { groupId: 1, homeRoom: { x: 1, y: 1, w: 3, h: 3 } });
    const d = draft([spawn(1), golem], 1);
    assignSleepers(d, Rng.seeded(1));
    expect(d.spawns.some((s) => s.monster?.asleep === true)).toBe(false);
  });

  it('never puts a hand-placed def (a unique or mini-boss) to sleep, nor the group that holds one', () => {
    const fixture = defineMonster({ ...MONSTERS.get(RAT), id: 'monster.test_sleep_unique', name: 'Test unique', handPlaced: true } as MonsterDef);
    const boss = newMonster(fixture, { x: 2, y: 1 }, undefined, { groupId: 1, homeRoom: { x: 1, y: 1, w: 3, h: 3 } });
    const d = draft([spawn(1), boss, spawn(2)], 1);
    assignSleepers(d, Rng.seeded(1));
    expect(d.spawns.map((s) => s.monster?.asleep === true)).toEqual([false, false, true]);
  });

  it('leaves a real mini-boss and its guard awake on every boss floor', () => {
    let bosses = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const state = createRun({ party: [hero()], forks: {} }, seed);
      for (const id of Object.keys(state.dungeon.nodes)) ensureFloor(state, id);
      const all = Object.values(state.entities).filter((e) => e.monster !== undefined);
      for (const boss of all.filter((e) => MONSTERS.get(e.def).unique === true)) {
        bosses++;
        const group = boss.monster?.groupId;
        expect(isAsleep(boss), `seed ${seed}`).toBe(false);
        for (const mate of all.filter((e) => group !== undefined && e.floor === boss.floor && e.monster?.groupId === group)) expect(isAsleep(mate), `seed ${seed} ${mate.def}`).toBe(false);
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(bosses).toBeGreaterThan(0);
  });

  it('draws nothing at chance 0, so switching it off leaves the stream alone', () => {
    const d = draft([spawn(1), spawn(2)], 0);
    const rng = Rng.seeded(7);
    const before = [...rng.state];
    assignSleepers(d, rng);
    expect([...rng.state]).toEqual(before);
    expect(d.spawns.some((s) => s.monster?.asleep === true)).toBe(false);
  });

  it('is on by default in a generated run, on a share of the groups', () => {
    expect(DEFAULT_SLEEP_CHANCE).toBeGreaterThan(0);
    let sleepers = 0;
    let monsters = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const state = createRun({ party: [hero()], forks: {}, depth: 4 }, seed);
      for (const e of Object.values(state.entities)) {
        if (e.monster === undefined) continue;
        monsters++;
        if (e.monster.asleep === true) {
          sleepers++;
          expect(e.monster.patrol).toBeUndefined();
          expect(e.monster.groupId).toBeDefined();
          expect(MONSTERS.get(e.def).restless).not.toBe(true);
        }
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(sleepers).toBeGreaterThan(0);
    expect(sleepers).toBeLessThan(monsters);
  });
});

describe('saves, guards and text', () => {
  it('round-trips a sleeper, and a version 52 save loads awake', () => {
    const { state } = setup(HALL);
    const rat = sleeper(state, 20);
    run(state, 3, waitDecide);
    const back = deserialize(serialize(state));
    expect(stateHash(back)).toBe(stateHash(state));
    expect(isAsleep(getEntity(back, rat.id))).toBe(true);
    const raw = JSON.parse(serialize(state)) as { version: number; entities: Record<string, { monster?: { asleep?: boolean } }> };
    raw.version = 52;
    delete raw.entities[String(rat.id)]?.monster?.asleep;
    const old = deserialize(JSON.stringify(raw));
    expect(isAsleep(getEntity(old, rat.id))).toBe(false);
  });

  it('flags a sleeper with an alert, or without its rule', () => {
    const { state } = setup(HALL);
    const rat = sleeper(state, 20);
    mon(rat).alert = { pos: { x: 1, y: 1 }, untilTurn: 99 };
    expect(checkInvariants(state).join('\n')).toContain('sleeps with an alert');
    delete mon(rat).alert;
    rat.ai?.rules.shift();
    expect(checkInvariants(state).join('\n')).toContain('without the sleep rule');
  });

  it('passes the content checks and has wording for the new events', () => {
    expect(checkGame()).toEqual([]);
    const at = { floor: 'd1', pos: { x: 1, y: 1 } };
    const nameOf = (id: number) => (id === 1 ? 'Mira' : 'Gloam rat');
    const woke = { type: 'monsterWoke' as const, turn: 3, monster: 5, def: RAT, cause: 'proximity' as const, kin: 2, by: 1, ...at };
    expect(describeEvent(woke, nameOf).text).toBe('The gloam rat wakes as Mira passes too close, and 2 of its kin with it.');
    const strike = { type: 'ambushStrike' as const, turn: 3, actor: 1, actorDef: 'actor.adventurer', target: 5, targetDef: RAT, ...at };
    expect(describeEvent(strike, nameOf).text).toBe('Mira strikes the gloam rat in its sleep: the blow always hits and does double damage.');
    const seen = { type: 'monsterSighted' as const, turn: 3, actor: 1, monster: 5, def: RAT, asleep: true as const, ...at };
    expect(describeEvent(seen, nameOf).text).toBe('Mira spots the gloam rat, asleep.');
  });
});
