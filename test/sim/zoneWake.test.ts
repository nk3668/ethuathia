import { describe, expect, it } from 'vitest';
import { ABILITIES } from '../../src/content';
import {
  applyStatus,
  checkInvariants,
  createGroundZone,
  createRun,
  ensureFloor,
  getEntity,
  isAsleep,
  moveEntity,
  performAction,
  removeEntity,
  spawnMonster,
  tickGroundZones,
} from '../../src/sim';
import type { ActorEntity, EntityId, RunState, SimEvent } from '../../src/sim';
import { logLines } from '../../src/ui/shell/text';

const ROOM = [
  '###########',
  '#@........#',
  '#.........#',
  '#.........#',
  '#.......>.#',
  '###########',
];

const PARTY = [
  { name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human' },
  { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' },
];

function setup(floorTexts = [ROOM]) {
  const state = createRun({ party: PARTY, depth: floorTexts.length, floorTexts, monsters: false }, 11);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  return { state, hero };
}

describe('ETH-261 zone pursuit and wakes', () => {
  const stun = { kind: 'applyStatus', status: 'status.stunned', turns: 4 } as const;
  const chill = { kind: 'applyStatus', status: 'status.chilled', turns: 4 } as const;
  const damage = { kind: 'damage', amount: 2 } as const;

  function sleeper(state: RunState, x: number, sighted: boolean, groupId?: number, floor = 'd1') {
    const rat = spawnMonster(state, 'monster.gloam_rat', floor, { x, y: 2 }, undefined, {
      asleep: true,
      ...(groupId === undefined ? {} : { groupId }),
    }) as ActorEntity;
    if (rat.monster === undefined) throw new Error('Expected monster part');
    rat.monster.sighted = sighted;
    return rat;
  }

  function pulseEvents(state: RunState) {
    const events: SimEvent[] = [];
    const emit: Parameters<typeof createGroundZone>[2] = (e) => events.push({ ...e, turn: state.turn } as SimEvent);
    return {
      events, emit,
      wakeEvents: () => events.filter((e) => e.type === 'monsterWoke'),
      advance: () => {
        state.turn++;
        tickGroundZones(state, emit);
      },
    };
  }

  function fixture(sighted = true) {
    const { state, hero } = setup();
    const rat = sleeper(state, 4, sighted);
    const trace = pulseEvents(state);
    const place = (effects: Parameters<typeof createGroundZone>[1]['effects']) => createGroundZone(state, {
      floor: hero.floor, pos: rat.pos, radius: 0, turns: 3, name: 'Test Mire',
      source: 'ability.mire_rune', faction: 'party', owner: hero.id, affects: 'foes', effects,
    }, trace.emit);
    return { rat, hero, state, place, ...trace };
  }

  it('uses the living caster position and falls back to the rune center across floors and after death', () => {
    const wideFloor = ['#################', '#@..............#', '#...<...........#', '#################'];
    const { state, hero } = setup([ROOM, wideFloor]);
    ensureFloor(state, 'd2');
    const rat = sleeper(state, 4, true, 1);
    const mate = sleeper(state, 8, true, 1);
    const otherFloor = sleeper(state, 9, false, 1, 'd2');
    const origin = { ...rat.pos };
    const trace = pulseEvents(state);
    const zone = ABILITIES.get('ability.mire_rune').effects.find((entry) => entry.effect.kind === 'createZone')?.effect;
    if (zone?.kind !== 'createZone') throw new Error('Mire Rune does not create a zone');
    createGroundZone(state, {
      floor: hero.floor, pos: origin, radius: zone.radius, turns: zone.turns, name: zone.name,
      source: 'ability.mire_rune', faction: 'party', owner: hero.id, affects: zone.affects, effects: zone.effects,
    }, trace.emit);
    expect(rat.monster?.alert?.pos).toEqual(hero.pos);
    expect(mate.monster?.alert?.pos).toEqual(hero.pos);

    moveEntity(state, hero.id, 'd1', { x: 8, y: 4 });
    performAction(state, hero, { id: 'stairs', dir: 'down' }, trace.emit);
    expect(hero.floor).toBe('d2');
    moveEntity(state, hero.id, 'd2', { x: 14, y: 1 });
    trace.advance();
    expect(rat.monster?.alert?.pos).toEqual(origin);
    expect(mate.monster?.alert?.pos).toEqual(origin);
    expect(otherFloor.monster?.alert).toBeUndefined();
    expect(isAsleep(otherFloor)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);

    moveEntity(state, hero.id, 'd1', { x: 2, y: 3 });
    hero.actor.hp = 0;
    delete rat.monster?.alert;
    trace.advance();
    expect(rat.monster?.alert).toMatchObject({ pos: origin });
    expect(trace.events).toContainEqual(expect.objectContaining({ type: 'statusApplied', actor: rat.id, turn: state.turn }));
    expect(checkInvariants(state)).toEqual([]);

    for (let i = 2; i < zone.turns; i++) {
      trace.advance();
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(state.domains.combat.zones).toBeUndefined();
    const wakes = trace.wakeEvents();
    expect(wakes).toEqual([expect.objectContaining({ cause: 'zone', zoneName: 'Mire Rune', monster: rat.id, kin: 1, floor: 'd1' })]);
    expect(logLines(wakes.map((event, seq) => ({ event, seq })), () => 'Mira')[0]?.text)
      .toBe('Mire Rune wakes the gloam rat and its packmates!');
  });

  it('uses the zone origin when its owner entity is absent', () => {
    const f = fixture();
    f.place([chill]);
    removeEntity(f.state, f.hero.id);
    delete f.rat.monster?.alert;
    f.advance();
    expect(f.rat.monster?.alert).toMatchObject({ pos: f.rat.pos });
    expect(f.wakeEvents()).toHaveLength(1);
    f.advance();
    f.advance();
    expect(f.events.some((event) => event.type === 'zoneExpired')).toBe(true);
  });

  it.each([false, true])('only wakes on a successful application when the first debuff is resisted (mixed %s)', (mixed) => {
    const f = fixture();
    if (f.rat.stats === undefined) throw new Error('Expected monster stats');
    f.rat.stats.base.statusResist = 50;
    applyStatus(f.state, f.rat, 'status.steadied', 6, f.emit);
    f.place(mixed ? [stun, chill] : [stun]);
    expect(f.events).toContainEqual(expect.objectContaining({ type: 'statusResisted', status: 'status.stunned' }));
    expect(isAsleep(f.rat)).toBe(!mixed);
    expect(f.wakeEvents()).toHaveLength(mixed ? 1 : 0);
    if (mixed) {
      expect(f.events).toContainEqual(expect.objectContaining({ type: 'statusApplied', status: 'status.chilled', resisted: 2 }));
      expect(f.rat.monster?.alert?.pos).toEqual(f.hero.pos);
    } else {
      expect(f.rat.monster?.alert).toBeUndefined();
    }
  });

  it('wakes on warded damage while keeping an unsighted monster out of the wake log', () => {
    const f = fixture(false);
    applyStatus(f.state, f.rat, 'status.warded', 5, f.emit, 1, false, undefined, 10);
    const hp = f.rat.actor.hp;
    f.place([damage]);
    expect(f.rat.actor.hp).toBe(hp);
    expect(isAsleep(f.rat)).toBe(false);
    expect(f.rat.monster?.alert?.pos).toEqual(f.hero.pos);
    expect(f.wakeEvents()).toEqual([]);
    expect(logLines(f.events.map((event, seq) => ({ event, seq })), () => 'Actor').some((line) => line.text.includes('wakes'))).toBe(false);
  });

  it.each([false, true])('preserves lethal zone attribution and wakes any surviving packmate (packmate %s)', (hasPackmate) => {
    const f = fixture();
    const mate = hasPackmate ? sleeper(f.state, 8, true, 1) : undefined;
    if (f.rat.monster === undefined) throw new Error('Expected monster part');
    f.rat.monster.groupId = 1;
    f.rat.actor.hp = 1;
    f.place([damage]);
    expect(f.events).toContainEqual(expect.objectContaining({ type: 'died', actor: f.rat.id, cause: 'ability.mire_rune', killer: f.hero.id }));
    if (mate === undefined) {
      expect(f.wakeEvents()).toEqual([]);
    } else {
      expect(isAsleep(mate)).toBe(false);
      expect(mate.monster?.alert?.pos).toEqual(f.hero.pos);
      expect(f.wakeEvents()).toEqual([
        expect.objectContaining({ cause: 'zone', zoneName: 'Test Mire', monster: mate.id, kin: 0 }),
      ]);
    }
    expect(checkInvariants(f.state)).toEqual([]);
  });
});
