/**
 * The ember-touched template and the two trigger kinds it brought (ETH-311): the first blow given or taken, and the
 * first drop below half HP, each once a monster's life. Hand-built floors, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  createRun,
  deserialize,
  forEachBundle,
  getEntity,
  serialize,
  spawnMonster,
  step,
} from '../../src/sim';
import type { ActorEntity, EntityId, MonsterOverlay, RunState, SimEvent } from '../../src/sim';
import { fireTrigger } from '../../src/sim/stats/effects';
import { statValue } from '../../src/sim/stats/getStat';
import { applyStatus } from '../../src/sim/stats/statuses';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const EMBER: MonsterOverlay = { templates: ['template.ember_touched'] };
const ROOM = ['########', '#@.....#', '#......#', '########'];

function setup(overlay: MonsterOverlay | undefined = EMBER, seed = 1): { state: RunState; hero: ActorEntity; badger: ActorEntity } {
  const state = createRun({ party: [HERO], floorText: ROOM, monsters: false }, seed);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  delete (hero as { ai?: unknown }).ai;
  const badger = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 2, y: 1 }, overlay) as ActorEntity;
  return { state, hero, badger };
}

const flares = (events: readonly SimEvent[]) => events.filter((e) => e.type === 'zoneCreated' && e.name === 'Cinder Flare');
const full = (state: RunState, actor: ActorEntity) => (actor.actor.hp = statValue(state, actor, 'hp'));

/** Both sides kept whole and trading blows for `turns` turns. */
function brawl(state: RunState, hero: ActorEntity, badger: ActorEntity, turns: number, swing = false): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns; i++) {
    full(state, hero);
    full(state, badger);
    if (swing) hero.actor.queued = { id: 'bump', dir: { x: 1, y: 0 } };
    events.push(...step(state, []));
  }
  return events;
}

describe('the first blow', () => {
  it('vents one flare, however long the fight goes on, and not again after a save', () => {
    const { state, hero, badger } = setup();
    const events = brawl(state, hero, badger, 12);
    expect(events.some((e) => e.type === 'attacked' && e.actor === badger.id)).toBe(true);
    expect(flares(events)).toHaveLength(1);
    expect(flares(events)[0]).toMatchObject({ radius: 1, turns: 3, pos: { x: 2, y: 1 } });
    expect(badger.monster?.fired).toEqual(['trigger.first_blow']);

    const loaded = deserialize(serialize(state));
    const again = brawl(loaded, getEntity(loaded, hero.id) as ActorEntity, getEntity(loaded, badger.id) as ActorEntity, 8);
    expect(flares(again)).toEqual([]);
    expect(checkInvariants(loaded)).toEqual([]);
  });

  it('counts a blow taken as much as one given', () => {
    const { state, hero, badger } = setup();
    hero.actor.queued = { id: 'bump', dir: { x: 1, y: 0 } };
    badger.actor.energy = -1000;
    const events: SimEvent[] = [];
    for (let i = 0; i < 3 && flares(events).length === 0; i++) events.push(...step(state, []));
    expect(events.some((e) => e.type === 'attacked' && e.actor === badger.id)).toBe(false);
    // A heavy enough blow also takes it below half, which is the other cause.
    expect(badger.monster?.fired?.[0]).toBe('trigger.first_blow');
    expect(flares(events)).toHaveLength(badger.monster?.fired?.length ?? 0);
  });

  it('burns the adventurer in it and not the monster', () => {
    const { state, hero, badger } = setup();
    brawl(state, hero, badger, 3);
    expect(hero.stats?.statuses.some((s) => s.status === 'status.burning')).toBe(true);
    expect(badger.stats?.statuses.some((s) => s.status === 'status.burning') ?? false).toBe(false);
  });

  it('gives every hit of an ember-touched monster Burning', () => {
    const { state, hero, badger } = setup();
    fireTrigger(state, badger, 'trigger.hit', () => undefined, hero.id);
    expect(hero.stats?.statuses.find((s) => s.status === 'status.burning')?.remaining).toBeGreaterThan(0);
  });

  it('costs a monster without the triggers nothing', () => {
    const { state, hero, badger } = setup({});
    const events = brawl(state, hero, badger, 12);
    expect(flares(events)).toEqual([]);
    expect(badger.monster?.fired).toBeUndefined();
    const held: string[] = [];
    forEachBundle(state, badger, (bundle) => held.push(...(bundle.triggers ?? []).map((t) => t.on)));
    expect(held).not.toContain('trigger.first_blow');
  });
});

describe('falling below half', () => {
  /** A badger one point above half, burning, with nobody near it. */
  function smouldering() {
    const made = setup();
    const { state, badger } = made;
    badger.pos = { x: 6, y: 2 };
    badger.actor.hp = Math.ceil(statValue(state, badger, 'hp') / 2);
    applyStatus(state, badger, 'status.burning', 3, () => undefined, 1, false);
    return made;
  }

  it('counts damage that is no blow, fires once, and stays fired through a save', () => {
    const { state, badger } = smouldering();
    const events = [...step(state, []), ...step(state, []), ...step(state, [])];
    expect(flares(events)).toHaveLength(1);
    expect(badger.monster?.fired).toEqual(['trigger.below_half']);

    const loaded = deserialize(serialize(state));
    const again = getEntity(loaded, badger.id) as ActorEntity;
    full(loaded, again);
    again.actor.hp = Math.ceil(statValue(loaded, again, 'hp') / 2);
    applyStatus(loaded, again, 'status.burning', 3, () => undefined, 1, false);
    expect(flares([...step(loaded, []), ...step(loaded, [])])).toEqual([]);
  });

  it('vents a second flare in a fight, and never a third', () => {
    const { state, hero, badger } = setup();
    const events = brawl(state, hero, badger, 6, true);
    for (let i = 0; i < 40 && badger.actor.hp > 0; i++) {
      full(state, hero);
      badger.actor.hp = Math.max(1, Math.floor(statValue(state, badger, 'hp') / 3));
      hero.actor.queued = { id: 'bump', dir: { x: 1, y: 0 } };
      events.push(...step(state, []));
    }
    expect(flares(events)).toHaveLength(2);
  });
});
