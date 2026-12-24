/**
 * Getting off fire vents (ETH-311): nothing is waited out on one, a blow moves to dry ground when it can, a crossing
 * under way carries on, and a flight that the burn would end takes another way. Hand-built floors, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { chooseRule, createRun, getEntity, getFloor, getMemory, spawnMonster, step, Terrain } from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };

function setup(floorText: string[], seed = 1): { state: RunState; hero: AiActor } {
  const state = createRun({ party: [HERO], floorText, monsters: false }, seed);
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  return { state, hero: getEntity(state, state.party[0] as EntityId) as AiActor };
}

const onVent = (state: RunState, actor: ActorEntity): boolean => {
  const terrain = getFloor(state, 'd1').terrain;
  return terrain.cells[actor.pos.y * terrain.width + actor.pos.x] === Terrain.FireVent;
};

/** Puts `actor` on a tile of the floor, as if it had walked there. */
const put = (actor: ActorEntity, x: number, y = 1): void => {
  actor.pos = { x, y };
};

/** A badger that stands where it is put and does nothing. */
function post(state: RunState, x: number, y = 1): AiActor {
  const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x, y }) as AiActor;
  badger.ai.rules = [];
  delete badger.ai.tactics;
  return badger;
}

const HALL = ['######', '#@^..#', '#....#', '######'];

describe('standing still on a vent', () => {
  const idle = [
    { action: 'act.wait', fleeing: false },
    { action: 'act.rest', fleeing: false },
    { action: 'act.hold_position', fleeing: true },
  ];

  it.each(idle)('gives way to stepping off: $action', ({ action, fleeing }) => {
    const { state, hero } = setup(HALL);
    put(hero, 2);
    if (fleeing) hero.ai.memory.fleeing = { since: state.turn, threats: [] } as never;
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: action }, enabled: true }];
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.leave_vent');
    expect(choice?.request.id).toBe('move');
    expect(choice?.detail).toBe('Leave the vent: stepping off the fire vent');
  });

  it('never burns an idle adventurer down', () => {
    const { state, hero } = setup(HALL);
    put(hero, 2);
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.rest' }, enabled: true }];
    const hp = hero.actor.hp;
    for (let i = 0; i < 20; i++) step(state, []);
    expect(onVent(state, hero)).toBe(false);
    expect(hero.actor.hp).toBeGreaterThan(hp - 10);
  });

  it('moves an ordinary monster off too', () => {
    const { state, hero } = setup(['#########', '#@#.^...#', '###.....#', '#########']);
    delete (hero as { ai?: unknown }).ai;
    const rat = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 5, y: 1 }) as AiActor;
    put(rat, 4);
    expect(chooseRule({ state, actor: rat })?.action).toBe('act.leave_vent');
  });

  it('never takes a leashed monster out of its room, though dry ground outside is nearer', () => {
    const { state } = setup(['##########', '#@#.^^...#', '##########']);
    const room = { x: 3, y: 1, w: 3, h: 1 };
    const rat = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 3, y: 1 }, undefined, { homeRoom: room, leash: { post: { x: 3, y: 1 } } }) as AiActor;
    put(rat, 5);
    rat.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const choice = chooseRule({ state, actor: rat });
    expect(choice?.action).toBe('act.leave_vent');
    expect(choice?.request).toEqual({ id: 'move', dir: { x: -1, y: 0 } });
  });

  it('leaves a firewalker where it is', () => {
    const { state } = setup(['#########', '#@#.^...#', '###.....#', '#########']);
    const rat = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 5, y: 1 }, { templates: ['template.ember_touched'] }) as AiActor;
    put(rat, 4);
    expect(chooseRule({ state, actor: rat })?.action).not.toBe('act.leave_vent');
  });
});

describe('fighting on a vent', () => {
  it('strikes from dry ground beside the same foe when there is some', () => {
    const { state, hero } = setup(['######', '#@^..#', '#....#', '######']);
    put(hero, 2);
    post(state, 3);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.leave_vent');
    expect(choice?.request).toMatchObject({ id: 'move', dir: { y: 1 } });
  });

  it('strikes from the vent when no dry tile reaches, unless the burn is about to kill', () => {
    const { state, hero } = setup(['#######', '#.@^..#', '#######']);
    put(hero, 3);
    post(state, 4);
    expect(chooseRule({ state, actor: hero })?.request.id).toBe('attack');
    hero.actor.hp = 4;
    hero.ai.rules = [{ condition: { id: 'cond.enemy_adjacent' }, action: { id: 'act.attack_adjacent' }, enabled: true }];
    expect(chooseRule({ state, actor: hero })?.request).toMatchObject({ id: 'move', dir: { x: -1, y: 0 } });
  });
});

describe('a crossing under way', () => {
  it('carries straight on, never turning back', () => {
    const { state, hero } = setup(['#########', '#@.^^^.>#', '#########']);
    const xs = [hero.pos.x];
    let left = false;
    for (let i = 0; i < 60 && !left; i++) {
      left = step(state, []).some((e) => e.type === 'tookStairs');
      if (!left) xs.push(hero.pos.x);
    }
    expect(left).toBe(true);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('is not started when the burns would not let it be finished', () => {
    const { state, hero } = setup(['#########', '#@.^^^.>#', '#########']);
    put(hero, 2);
    expect(chooseRule({ state, actor: hero })?.request).toMatchObject({ id: 'move', dir: { x: 1 } });
    hero.actor.hp = 6;
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.request.id).not.toBe('move');
  });

  it('is left by the shortest way when it turns fatal midway', () => {
    const { state, hero } = setup(['##########', '#@.^^^^.>#', '##########']);
    put(hero, 3);
    hero.actor.hp = 6;
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.leave_vent');
    expect(choice?.request).toMatchObject({ dir: { x: -1, y: 0 } });
  });

  it('counts its turns in steps, not in what pathing charges', () => {
    const { state, hero } = setup(['########', '#@^^..>#', '########']);
    expect(chooseRule({ state, actor: hero })?.detail).toContain('5 turns away');
  });
});

describe('fleeing over vents', () => {
  /** A hurt hero with one vent between it and the way out, and a badger at its back. */
  function cornered(hp: number): { state: RunState; hero: AiActor } {
    const made = setup(['##########', '#...^@...#', '##########']);
    post(made.state, 7);
    made.hero.actor.hp = hp;
    return made;
  }

  it('crosses with the health for it', () => {
    const { state, hero } = cornered(7);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.request).toMatchObject({ id: 'flee', dir: { x: -1, y: 0 } });
  });

  it('will not enter them when the burn would kill', () => {
    const { state, hero } = cornered(4);
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).not.toBe('act.flee');
    expect(choice?.request.id).not.toBe('move');
    const events: SimEvent[] = [];
    events.push(...step(state, []));
    expect(events.some((e) => e.type === 'ventScorched')).toBe(false);
  });

  it('takes the shortest way off when it is on one and the rest would kill', () => {
    const { state, hero } = setup(['###########', '#..^^^^@..#', '###########']);
    put(hero, 6);
    post(state, 8);
    hero.actor.hp = 4;
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.request).toMatchObject({ dir: { x: 1, y: 0 } });
  });
});
