/**
 * What the party does about traps (ETH-046): noticing, searching, walking round, disarming and never waiting for
 * ever. Hand-built floors, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { TRAP_DISARM_PATIENCE } from '../../src/content';
import { addEntity, chooseRule, getFloor, getMemory, snapshot, spawnMonster, step } from '../../src/sim';
import type { AiActor, RunState, SimEvent } from '../../src/sim';
import { springTrapAt } from '../../src/sim/traps/spring';
import { trapRoll } from '../../src/sim/traps/spot';
import { statValue } from '../../src/sim/stats/getStat';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { armed, DART, hide, know, of, run, seeFloor, setup, SNARE } from './trapsSetup';

withoutClassAbilities();

/** The first seed from 1 where `member`'s look at the dart slit on (x, y) succeeds, or fails, with `bonus`. */
function seedWhere(floor: string[], x: number, y: number, notices: boolean, bonus = 0, size = 1): number {
  for (let seed = 1; seed < 2000; seed++) {
    const { state, party } = setup(floor, size, seed);
    const skill = statValue(state, party[0], 'trapSpot') - 5 + bonus;
    if (skill > trapRoll(state, `traps/spot/d1/${x},${y}/${party[0].id}`) === notices) return seed;
  }
  throw new Error('no such seed');
}

const HALL = ['##########', '#@.......#', '#........#', '##########'];

describe('noticing and searching', () => {
  it('notices a trap in view within 4 tiles when the roll allows, and remembers it', () => {
    const seed = seedWhere(HALL, 4, 1, true);
    const { state, party } = setup(HALL, 1, seed);
    hide(state, 4, 1);
    party[0].ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const events = run(state, 1);
    expect(of(events, 'trapFound')).toMatchObject([{ actor: party[0].id, trap: DART, how: 'noticed' }]);
    expect(armed(state, 4, 1)).toBe(true);
    expect(getFloor(state, 'd1').traps).toBeUndefined();
    expect(snapshot(state).floor.features.some((f) => f.def === DART)).toBe(true);
  });

  it('keeps an unfound trap out of events, memory and the snapshot, and does not reroll', () => {
    const seed = seedWhere(HALL, 4, 1, false);
    const { state, party } = setup(HALL, 1, seed);
    hide(state, 4, 1);
    party[0].ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    const events = run(state, 30);
    expect(of(events, 'trapFound')).toHaveLength(0);
    expect(JSON.stringify(events)).not.toContain('trap.');
    expect(JSON.stringify(getMemory(state, 'd1'))).not.toContain('trap.');
    expect(JSON.stringify(snapshot(state))).not.toContain('trap.');
  });

  it('decides the same with and without a trap nobody has found', () => {
    const corridor = ['########', '#@.....#', '########'];
    const seed = seedWhere(corridor, 4, 1, false);
    const bare = setup(corridor, 1, seed);
    const trapped = setup(corridor, 1, seed);
    hide(trapped.state, 4, 1);
    seeFloor(bare.state);
    seeFloor(trapped.state);
    const a = chooseRule({ state: bare.state, actor: bare.party[0] });
    const b = chooseRule({ state: trapped.state, actor: trapped.party[0] });
    expect(b).toEqual(a);
  });

  it('searches once after a trap is sprung, and never again for the same spot', () => {
    const { state, party } = setup(HALL);
    const hero = party[0];
    hide(state, 2, 1);
    springTrapAt(state, 'd1', { x: 2, y: 1 }, hero, () => undefined);
    const searches = of(run(state, 40), 'ruleFired').filter((e) => e.action === 'act.search_traps');
    expect(searches).toHaveLength(1);
    expect(getFloor(state, 'd1').trapWork?.spots).toEqual([{ x: 2, y: 1, done: true }]);
  });

  it('searches once before walking up to a guarded cache', () => {
    const { state, party } = setup(['############', '#@.....#...#', '#......#...#', '#..........#', '############']);
    seeFloor(state);
    const feature = { kind: 'cache' as const, open: false, room: { x: 8, y: 1, w: 3, h: 3 } };
    addEntity(state, { def: 'feature.cache', floor: 'd1', pos: { x: 9, y: 2 }, feature });
    const memory = getMemory(state, 'd1');
    memory.features[2 * memory.terrain.width + 9] = { def: 'feature.cache', feature };
    party[0].pos = { x: 5, y: 3 };
    const first = chooseRule({ state, actor: party[0] });
    expect(first?.action).toBe('act.search_traps');
    step(state, []);
    expect(getFloor(state, 'd1').trapWork?.spots).toEqual([{ x: 9, y: 2, done: true }]);
    expect(chooseRule({ state, actor: party[0] })?.action).not.toBe('act.search_traps');
  });

  it('searches with a bonus, and resting counts as searching', () => {
    // Fails at a glance, succeeds with the search's +30.
    let seed = 1;
    for (; seed < 2000; seed++) {
      const { state, party } = setup(HALL, 1, seed);
      const skill = statValue(state, party[0], 'trapSpot') - 5;
      const roll = trapRoll(state, `traps/spot/d1/4,1/${party[0].id}`);
      if (roll >= skill && roll < skill + 30) break;
    }
    const { state, party } = setup(HALL, 1, seed);
    hide(state, 4, 1);
    party[0].actor.hp = 1;
    party[0].ai.memory.fleeCycle = { episodes: 1, last: 0, pos: { x: 1, y: 1 }, restUntil: 100 };
    party[0].ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.rest' }, enabled: true }];
    const events = run(state, 1);
    expect(of(events, 'trapFound')).toMatchObject([{ how: 'searched' }]);
  });

  it('does not search while an enemy is in sight', () => {
    const { state, party } = setup(HALL);
    know(state, 4, 2);
    getFloor(state, 'd1').trapWork = { spots: [{ x: 4, y: 2 }], jobs: [] };
    spawnMonster(state, 'monster.pit_badger', 'd1', { x: 6, y: 1 });
    expect(chooseRule({ state, actor: party[0] })?.action).not.toBe('act.search_traps');
  });
});

describe('known traps on the way', () => {
  /** Two ways along; the upper one is trapped. */
  const RING = ['#########', '#@.....>#', '#.#####.#', '#.......#', '#########'];

  it('walks round a known trap when there is another way', () => {
    const { state, party } = setup(RING);
    seeFloor(state);
    know(state, 4, 1);
    const hero = party[0];
    const events = run(state, 40, () => hero.pos.x >= 7);
    expect(hero.pos.x).toBeGreaterThanOrEqual(7);
    expect(of(events, 'trapSprung')).toHaveLength(0);
    expect(of(events, 'trapDisarmed')).toHaveLength(0);
    expect(armed(state, 4, 1)).toBe(true);
  });

  const CORRIDOR = ['##########', '#@@....>.#', '##########'];
  const bestDisarmer = (state: RunState, party: AiActor[]): AiActor => [...party].sort((a, b) => statValue(state, b, 'disarm') - statValue(state, a, 'disarm'))[0] as AiActor;
  /** Who dealt with the trap: disarmed it, or failed and set it off. */
  const dealt = (events: SimEvent[]) => [...of(events, 'trapDisarmed'), ...of(events, 'trapSprung')].map((e) => e.actor);
  /** Traps someone simply walked onto, rather than tried to disarm: none should. */
  const walkedInto = (events: SimEvent[]) => of(events, 'trapSprung').filter((e) => e.disarming !== true);

  it('sends the best disarmer to the only way, past the one it blocks', () => {
    const { state, party } = setup(CORRIDOR, 2);
    seeFloor(state);
    know(state, 4, 1);
    const [front, back] = party[0].pos.x > party[1].pos.x ? [party[0], party[1]] : [party[1], party[0]];
    const chosen = bestDisarmer(state, [back, front]);
    const events = run(state, TRAP_DISARM_PATIENCE, () => !armed(state, 4, 1));
    expect(dealt(events)).toEqual([chosen.id]);
    expect(walkedInto(events)).toEqual([]);
  });

  it('has a lone adventurer try at once, and a failure springs the trap on them', () => {
    for (const succeeds of [true, false]) {
      let seed = 1;
      for (; ; seed++) {
        const { state, party } = setup(CORRIDOR.map((r) => r.replace('@@', '@.')), 1, seed);
        if (trapRoll(state, 'traps/disarm/d1/3,1') < statValue(state, party[0], 'disarm') === succeeds) break;
      }
      const { state, party } = setup(CORRIDOR.map((r) => r.replace('@@', '@.')), 1, seed);
      seeFloor(state);
      know(state, 3, 1);
      const events = run(state, 6, () => !armed(state, 3, 1));
      expect(armed(state, 3, 1)).toBe(false);
      expect(of(events, 'trapDisarmed')).toHaveLength(succeeds ? 1 : 0);
      expect(of(events, 'trapSprung')).toMatchObject(succeeds ? [] : [{ actor: party[0].id, disarming: true }]);
    }
  });

  it('walks the best disarmer to a trap that holds someone up, off its own way', () => {
    const { state, party } = setup(['##########', '#@@....>.#', '###.######', '###.######', '##########'], 2);
    seeFloor(state);
    know(state, 3, 3);
    getFloor(state, 'd1').trapWork = { spots: [], jobs: [{ x: 3, y: 3, since: state.turn, last: state.turn }] };
    const best = bestDisarmer(state, party);
    expect(chooseRule({ state, actor: best })?.action).toBe('act.go_disarm');
    const events = run(state, 6, () => !armed(state, 3, 3));
    expect(dealt(events)).toEqual([best.id]);
    expect(walkedInto(events)).toEqual([]);
  });

  /** The blocked member waits out the patience, then tries itself. */
  function fallback(arrange: (state: RunState, idle: AiActor) => void, floor = CORRIDOR): void {
    const { state, party } = setup(floor, 2);
    seeFloor(state);
    know(state, 4, 1);
    const front = party[0].pos.x > party[1].pos.x ? party[0] : party[1];
    const idle = party.find((m) => m !== front) as AiActor;
    // The one behind is the better disarmer, and will not come.
    const stronger = bestDisarmer(state, party);
    if (stronger === front) [front.pos, idle.pos] = [idle.pos, front.pos];
    arrange(state, bestDisarmer(state, party));
    const blocked = party.find((m) => m !== bestDisarmer(state, party)) as AiActor;
    const start = state.turn;
    const events = run(state, TRAP_DISARM_PATIENCE * 3, () => !armed(state, 4, 1));
    expect(dealt(events)).toEqual([blocked.id]);
    expect(walkedInto(events)).toEqual([]);
    expect(state.turn - start).toBeLessThanOrEqual(TRAP_DISARM_PATIENCE + 6);
    expect(of(events, 'turnedBack')).toHaveLength(0);
  }

  it('lets the blocked member try when the best disarmer will not come', () => {
    fallback((_, best) => {
      best.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    });
  });

  it('gets past once a resting disarmer is done: nobody goes to the trap in the middle of a rest', () => {
    const { state, party } = setup(CORRIDOR, 2);
    seeFloor(state);
    know(state, 4, 1);
    const best = bestDisarmer(state, party);
    best.actor.hp = 1;
    best.ai.memory.fleeCycle = { episodes: 1, last: state.turn, pos: { ...best.pos }, restUntil: state.turn + 15 };
    const events = run(state, 100, () => !armed(state, 4, 1));
    expect(armed(state, 4, 1)).toBe(false);
    expect(of(events, 'turnedBack')).toHaveLength(0);
  });

  it('lets the blocked member try when the best disarmer cannot get there', () => {
    const floor = ['############', '#@@....>.#.#', '############'];
    fallback((_, best) => {
      best.pos = { x: 10, y: 1 };
    }, floor);
  });

  it.each([
    ['the floor turn cap', { floorTurnCap: 1 }],
    ['a Short Leash', { floorTurnCap: 30, omens: [{ id: 'omen.short_leash', rank: 3 }] }],
  ])('keeps to the same wait under %s', (_, config) => {
    for (const seed of [1, 2, 3]) {
      const { state } = setup(CORRIDOR, 2, seed, config);
      seeFloor(state);
      know(state, 4, 1);
      const events = run(state, TRAP_DISARM_PATIENCE + 8, () => !armed(state, 4, 1));
      expect([seed, armed(state, 4, 1), of(events, 'turnedBack').length]).toEqual([seed, false, 0]);
      expect(walkedInto(events)).toEqual([]);
    }
  });

  it('keeps to the same wait when the floor net is taking the party to the stairs', () => {
    const { state, party } = setup(CORRIDOR, 2);
    seeFloor(state);
    know(state, 4, 1);
    for (const member of party) member.ai.memory.floorNet = { floor: 'd1', arrived: 0, mark: 0, seen: 0, kills: 0, latched: true, dir: 'down' };
    run(state, TRAP_DISARM_PATIENCE, () => !armed(state, 4, 1));
    expect(armed(state, 4, 1)).toBe(false);
  });

  it('turns to the next best at once when the best disarmer is dead', () => {
    const { state, party } = setup(CORRIDOR, 2);
    seeFloor(state);
    know(state, 4, 1);
    const front = party[0].pos.x > party[1].pos.x ? party[0] : party[1];
    const other = party.find((m) => m !== front) as AiActor;
    other.actor.hp = 0;
    const events = run(state, 8, () => !armed(state, 4, 1));
    expect(dealt(events)).toEqual([front.id]);
  });

  it('deals with two traps in one corridor, going and coming back', () => {
    const floor = ['############', '#@@.......>#', '############'];
    for (const seed of [1, 2, 3, 4]) {
      const { state } = setup(floor, 2, seed);
      seeFloor(state);
      know(state, 5, 1);
      know(state, 8, 1);
      const events = run(state, 80, () => !armed(state, 5, 1) && !armed(state, 8, 1));
      expect([armed(state, 5, 1), armed(state, 8, 1)]).toEqual([false, false]);
      expect(walkedInto(events)).toEqual([]);
      expect(of(events, 'turnedBack')).toHaveLength(0);
    }
  });

  it('gets the party home past a trap found on the way back', () => {
    const { state } = setup(['##########', '#<.....@@#', '##########'], 2);
    seeFloor(state);
    know(state, 4, 1);
    const events = run(state, 1);
    events.push(...step(state, [{ type: 'retreat' }]), ...run(state, 80, () => state.domains.run.end !== null));
    expect(armed(state, 4, 1)).toBe(false);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('finishes the fight that starts at a trap, then deals with it', () => {
    const { state, party } = setup(CORRIDOR, 2);
    seeFloor(state);
    know(state, 4, 1);
    run(state, 1);
    const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 6, y: 1 }) as AiActor;
    badger.actor.hp = 1;
    run(state, 80, () => !armed(state, 4, 1));
    expect(armed(state, 4, 1)).toBe(false);
    expect(party.every((m) => m.actor.hp > 0)).toBe(true);
  });

  it.each(['tactic.stick_together', 'tactic.loose', 'tactic.spread_out', 'tactic.rally'])('never stalls three abreast under %s', (formation) => {
    const floor = ['#############', '#@@@......>.#', '#############'];
    for (const seed of [1, 2, 3, 4, 5]) {
      const { state } = setup(floor, 3, seed, { tactics: { formation } });
      seeFloor(state);
      know(state, 6, 1);
      know(state, 8, 1, SNARE);
      const events = run(state, TRAP_DISARM_PATIENCE * 6, () => !armed(state, 6, 1) && !armed(state, 8, 1));
      expect([seed, armed(state, 6, 1), armed(state, 8, 1)]).toEqual([seed, false, false]);
      expect(walkedInto(events)).toEqual([]);
    }
  });

  it('never turns the run back because a snare holds someone on the bottom floor', () => {
    // The way out runs past an ally who is busy: a held adventurer would otherwise "wait" its way into a retreat.
    const { state, party } = setup(['##############', '#<@@.........#', '##############'], 2, 1, { depth: 1 });
    const [ally, hero] = party;
    hide(state, hero.pos.x + 1, 1, SNARE);
    springTrapAt(state, 'd1', { x: hero.pos.x + 1, y: 1 }, hero, () => undefined);
    getFloor(state, 'd1').trapWork = { spots: [], jobs: [] };
    ally.ai.memory.intent = { rule: { set: 'own', index: 0 }, action: 'act.explore', detail: 'busy' };
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.wait_at_trap');
    expect(choice?.request).toEqual({ id: 'wait' });
  });

  it('nor because the held one blocks the way of an ally behind', () => {
    // A one-wide passage: the ally's way on is through the adventurer the snare holds.
    const { state, party } = setup(['##############', '#<@@.........#', '##############'], 2, 1, { depth: 1 });
    const [ally, hero] = party;
    hide(state, hero.pos.x + 1, 1, SNARE);
    springTrapAt(state, 'd1', { x: hero.pos.x + 1, y: 1 }, hero, () => undefined);
    getFloor(state, 'd1').trapWork = { spots: [], jobs: [] };
    const choice = chooseRule({ state, actor: ally });
    expect(choice?.action).toBe('act.wait_at_trap');
    expect(choice?.detail).toContain('while a trap holds');
    expect(of(run(state, 2), 'turnedBack')).toHaveLength(0);
  });

  it('lets someone fleeing cross', () => {
    const { state, party } = setup(['#######', '#>.@..#', '#######']);
    seeFloor(state);
    know(state, 2, 1);
    const hero = party[0];
    hero.actor.hp = 1;
    hero.ai.memory.fleeing = { since: state.turn, threats: [] } as never;
    spawnMonster(state, 'monster.pit_badger', 'd1', { x: 5, y: 1 });
    const choice = chooseRule({ state, actor: hero });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.request).toMatchObject({ id: 'flee', dir: { x: -1, y: 0 } });
  });
});
