/**
 * The traps themselves (ETH-046): where they are placed, what springing one does, who can spring one, a death by
 * one, and older saves.
 */
import { describe, expect, it } from 'vitest';
import { TRAPS } from '../../src/content';
import { createRun, deserialize, getFloor, serialize, spawnMonster, STATE_VERSION } from '../../src/sim';
import type { AiActor, RunState, SimEvent } from '../../src/sim';
import { planFloor } from '../../src/sim/floors/dungeon';
import { CORE_ACTIONS } from '../../src/sim/coreActions';
import { TRAP_CLEARANCE, TRAP_MIN_DEPTH } from '../../src/sim/traps/place';
import { trapEntityAt } from '../../src/sim/traps/record';
import { springTrapAt } from '../../src/sim/traps/spring';
import { killerOf } from '../../src/sim/combat/death';
import { statValue } from '../../src/sim/stats/getStat';
import { runEffect } from '../../src/sim/stats/effects';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { DART, hide, of, run, setup, SNARE } from './trapsSetup';

withoutClassAbilities();

const HALL = ['############', '#@.........#', '############'];
const ctxFor = (state: RunState, events: SimEvent[], self: number, other: number) => ({
  state,
  emit: (e: Parameters<Parameters<typeof springTrapAt>[4]>[0]) => void events.push({ ...e, turn: state.turn }),
  self,
  other,
  source: 'test',
  potency: 1,
});

describe('placement', () => {
  const PARTY = [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }];

  it('puts 1 to 3 traps on each generated floor from the second, on open ground clear of stairs and everything else', () => {
    let floors = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const state = createRun({ party: PARTY, depth: 6, traps: true }, seed);
      for (const floorId of Object.keys(state.dungeon.nodes)) {
        const plan = planFloor(state, floorId);
        const depth = (state.dungeon.nodes[floorId] as { depth: number }).depth;
        if (depth < TRAP_MIN_DEPTH) {
          expect(plan.traps).toBeUndefined();
          continue;
        }
        floors++;
        const traps = plan.traps ?? [];
        expect(traps.length).toBeGreaterThanOrEqual(1);
        expect(traps.length).toBeLessThanOrEqual(3);
        const ways = plan.features.filter((f) => f.feature.kind === 'stairs' || f.feature.kind === 'gate');
        const taken = [...plan.features, ...(plan.items ?? []), ...(plan.spawns ?? [])].map((e) => `${e.pos.x},${e.pos.y}`);
        expect(new Set(traps.map((t) => `${t.pos.x},${t.pos.y}`)).size).toBe(traps.length);
        for (const trap of traps) {
          expect(TRAPS.has(trap.def)).toBe(true);
          expect(plan.terrain.get(trap.pos.x, trap.pos.y)).toBe(1);
          expect(taken).not.toContain(`${trap.pos.x},${trap.pos.y}`);
          for (const way of ways) expect(Math.max(Math.abs(way.pos.x - trap.pos.x), Math.abs(way.pos.y - trap.pos.y))).toBeGreaterThan(TRAP_CLEARANCE);
        }
      }
    }
    expect(floors).toBeGreaterThan(20);
  });

  it('changes nothing else about a floor, and places none with the switch off', () => {
    const on = createRun({ party: PARTY, depth: 4, traps: true }, 5);
    const off = createRun({ party: PARTY, depth: 4 }, 5);
    for (const floorId of Object.keys(on.dungeon.nodes)) {
      const rest = planFloor(on, floorId);
      delete rest.traps;
      expect(rest).toEqual(planFloor(off, floorId));
    }
  });

  it('gives hand-built floors none', () => {
    const { state } = setup(HALL);
    expect(getFloor(state, 'd1').traps).toBeUndefined();
  });
});

describe('springing', () => {
  it.each([
    ['trap.snare', 'status.rooted'],
    ['trap.firepot', 'status.burning'],
    ['trap.numbing_needle', 'status.hobbled'],
  ])('%s puts %s on whoever steps on it, once', (def, status) => {
    const { state, party } = setup(HALL);
    const hero = party[0];
    hide(state, 2, 1, def);
    const events: SimEvent[] = [];
    CORE_ACTIONS.move.execute({ state, actor: hero, emit: (e) => void events.push({ ...e, turn: 0 }) }, { id: 'move', dir: { x: 1, y: 0 } });
    expect(of(events, 'trapSprung')).toMatchObject([{ actor: hero.id, trap: def }]);
    expect((hero.stats?.statuses ?? []).map((s) => s.status)).toContain(status);
    expect(trapEntityAt(state, 'd1', { x: 2, y: 1 })?.feature).toMatchObject({ spent: true });
    springTrapAt(state, 'd1', { x: 2, y: 1 }, hero, () => {
      throw new Error('a spent trap went off again');
    });
  });

  it('takes a dart slit\'s share of maximum HP', () => {
    const { state, party } = setup(HALL);
    const hero = party[0];
    hide(state, 2, 1);
    springTrapAt(state, 'd1', { x: 2, y: 1 }, hero, () => undefined);
    expect(statValue(state, hero, 'hp') - hero.actor.hp).toBe(Math.max(1, Math.round(statValue(state, hero, 'hp') / 10)));
  });

  it('wakes and draws the monsters within 12 tiles of a clatter line, and no further', () => {
    const { state, party } = setup(['####################', '#@.................#', '####################']);
    const near = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 10, y: 1 }) as AiActor;
    const far = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 17, y: 1 }) as AiActor;
    for (const m of [near, far]) (m.monster as { asleep?: boolean }).asleep = true;
    hide(state, 2, 1, 'trap.clatter_line');
    springTrapAt(state, 'd1', { x: 2, y: 1 }, party[0], () => undefined);
    expect(near.monster?.alert).toBeDefined();
    expect(near.monster?.asleep).not.toBe(true);
    expect(far.monster?.alert).toBeUndefined();
    expect(far.monster?.asleep).toBe(true);
  });

  it('names the trap as the cause of a death by its blow or by its fire', () => {
    for (const def of [DART, 'trap.firepot']) {
      const { state, party } = setup(HALL);
      const hero = party[0];
      hero.actor.hp = 1;
      hide(state, 2, 1, def);
      const events: SimEvent[] = [];
      springTrapAt(state, 'd1', { x: 2, y: 1 }, hero, (e) => void events.push({ ...e, turn: 0 }));
      if (def === DART) {
        expect(killerOf(state, hero, events, 0)).toMatchObject({ kind: 'trap', name: 'Dart slit' });
      } else {
        const fire = (hero.stats?.statuses ?? []).find((s) => s.status === 'status.burning');
        expect(fire?.by).toMatchObject({ def, trap: 'Firepot' });
      }
    }
  });

  it('records a death by a firepot\'s burning as the trap\'s', () => {
    const { state, party } = setup(HALL);
    const hero = party[0];
    hero.actor.hp = 2;
    hide(state, 2, 1, 'trap.firepot');
    springTrapAt(state, 'd1', { x: 2, y: 1 }, hero, () => undefined);
    hero.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    expect(of(run(state, 6), 'fell')).toMatchObject([{ killer: { kind: 'trap', name: 'Firepot' } }]);
  });

  it('never goes off under a monster walking, but does under one shoved or pulled', () => {
    for (const kind of ['pushBack', 'pull'] as const) {
      const { state, party } = setup(HALL);
      const hero = party[0];
      const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 6, y: 1 }) as AiActor;
      const trapAt = kind === 'pushBack' ? 8 : 4;
      hide(state, 5, 1, SNARE);
      const events: SimEvent[] = [];
      CORE_ACTIONS.move.execute({ state, actor: badger, emit: (e) => void events.push({ ...e, turn: 0 }) }, { id: 'move', dir: { x: -1, y: 0 } });
      expect(of(events, 'trapSprung')).toHaveLength(0);
      CORE_ACTIONS.move.execute({ state, actor: badger, emit: () => undefined }, { id: 'move', dir: { x: 1, y: 0 } });
      hide(state, trapAt, 1, SNARE);
      runEffect(ctxFor(state, events, badger.id, hero.id), kind === 'pushBack' ? { kind, tiles: 4 } : { kind, tiles: 4 });
      expect(of(events, 'trapSprung').map((e) => e.actor)).toEqual([badger.id]);
      // The snare holds it where it went off.
      expect(badger.pos.x).toBe(kind === 'pushBack' ? 8 : 5);
    }
  });
});

describe('saves', () => {
  it('loads a run saved before traps, which has none', () => {
    const { state } = setup(HALL);
    delete state.config.traps;
    const saved = JSON.parse(serialize(state)) as { version: number };
    expect(STATE_VERSION).toBeGreaterThanOrEqual(75);
    saved.version = 69;
    const loaded = deserialize(JSON.stringify(saved));
    expect(loaded.version).toBe(STATE_VERSION);
    expect(loaded.config.traps).toBeUndefined();
    expect(getFloor(loaded, 'd1').traps).toBeUndefined();
  });

  it('keeps hidden traps, search memory and waits through a save', () => {
    const { state } = setup(HALL);
    hide(state, 5, 1);
    getFloor(state, 'd1').trapWork = { spots: [{ x: 3, y: 1, done: true }], jobs: [{ x: 5, y: 1, since: 0, last: 0 }] };
    const loaded = deserialize(serialize(state));
    expect(getFloor(loaded, 'd1').traps).toEqual(getFloor(state, 'd1').traps);
    expect(getFloor(loaded, 'd1').trapWork).toEqual(getFloor(state, 'd1').trapWork);
  });
});
