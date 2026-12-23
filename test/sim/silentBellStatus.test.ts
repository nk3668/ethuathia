/** A status or a zone on a dormant Bell sentinel (ETH-306): nothing but damage or the bell moves it. */
import { describe, expect, it } from 'vitest';
import { ABILITIES, MONSTER_BELL_SENTINEL } from '../../src/content';
import { checkInvariants, createRun, getEntity, moveEntity, spawnMonster, step } from '../../src/sim';
import type { ActorEntity, EntityId, RunState, SimEvent } from '../../src/sim';
import { runCast } from '../../src/sim/abilities/cast';
import { createGroundZone } from '../../src/sim/combat/zones';
import { runEffects } from '../../src/sim/stats/effects';

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const HALL = ['########################', '#@@@...................#', '#......................#', '#......................#', '#......................#', '########################'];

function beside(seed = 3): { state: RunState; hero: ActorEntity; pair: ActorEntity[] } {
  const state = createRun({ party: [HERO, { ...HERO, name: 'Bram' }, { ...HERO, name: 'Cole' }], floorText: HALL, depth: 1, monsters: false }, seed);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  moveEntity(state, hero.id, 'd1', { x: 8, y: 2 });
  const pair = [0, 1].map((i) => spawnMonster(state, MONSTER_BELL_SENTINEL.id, 'd1', { x: 8 + i, y: 4 }, undefined, { groupId: 40, asleep: true, dormant: true }) as ActorEntity);
  return { state, hero, pair };
}

function cast(state: RunState, hero: ActorEntity, ability: string): void {
  if (hero.adventurer !== undefined) hero.adventurer.abilities = [ability];
  runCast(state, hero, ABILITIES.get(ability), undefined, () => undefined);
}

const has = (actor: ActorEntity, status: string) => actor.stats?.statuses.some((s) => s.status === status) === true;

describe.each([
  ['Taunt', 'ability.vanguard_taunt', 'status.taunted', 'act.attack_taunter'],
  ['Bellow', 'ability.reaver_bellow', 'status.feared', 'act.flee_fear'],
])('%s cast beside a dormant pair', (_name, ability, status, action) => {
  it('leaves them where they stand, striking nobody', () => {
    const { state, hero, pair } = beside();
    cast(state, hero, ability);
    expect(pair.every((s) => has(s, status))).toBe(true);
    const at = pair.map((s) => ({ ...s.pos }));
    const ids = new Set(pair.map((s) => s.id));
    const acted: SimEvent['type'][] = [];
    for (let i = 0; i < 30; i++) {
      for (const e of step(state, [])) {
        if ((e.type === 'moved' || e.type === 'attacked' || e.type === 'missed') && ids.has(e.actor)) acted.push(e.type);
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(acted).toEqual([]);
    expect(pair.map((s) => s.pos)).toEqual(at);
    expect(pair.map((s) => s.monster?.dormant)).toEqual([true, true]);
  });

  it('takes hold once they are woken with it still on', () => {
    const { state, hero, pair } = beside();
    cast(state, hero, ability);
    const first = pair[0] as ActorEntity;
    runEffects({ state, emit: () => undefined, self: first.id, source: 'test', potency: 1, origin: { kind: 'direct', actor: null } }, [{ kind: 'damage', amount: 1 }]);
    expect(pair.map((s) => s.monster?.dormant)).toEqual([undefined, undefined]);
    for (let i = 0; i < 30 && first.ai?.memory.intent?.action !== action; i++) step(state, []);
    expect(first.ai?.memory.intent?.action).toBe(action);
  });
});

describe('a damaging zone over a dormant pair', () => {
  it('wakes them, and the log is told which zone', () => {
    const { state, hero, pair } = beside();
    const events: SimEvent[] = [];
    const emit = (e: unknown) => events.push(e as SimEvent);
    for (const s of pair) (s.monster as { sighted: boolean }).sighted = true;
    createGroundZone(state, { floor: 'd1', pos: { x: 8, y: 4 }, radius: 1, turns: 5, name: 'Test embers', source: 'test', faction: 'party', owner: hero.id, affects: 'both', effects: [{ kind: 'damage', amount: 1 }] }, emit);
    expect(pair.map((s) => s.monster?.dormant)).toEqual([undefined, undefined]);
    expect(events.filter((e) => e.type === 'monsterWoke')).toEqual([expect.objectContaining({ cause: 'zone', zoneName: 'Test embers', kin: 1 })]);
    expect(checkInvariants(state)).toEqual([]);
  });
});
