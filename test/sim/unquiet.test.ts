/**
 * ETH-129: Unquiet Halls at every rank, on fixed seeds and hand-built halls.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { BUILDING_LIBRARY, CONTRACT_RECOVER_RELIC, OMENS, OMEN_UNQUIET_HALLS, UPGRADE_UNQUIET_HALLS } from '../../src/content';
import type { OmenSelection } from '../../src/content';
import {
  checkInvariants,
  createRun,
  deserialize,
  floorDanger,
  getEntity,
  getFloor,
  KILLS_TRACKER,
  moveEntity,
  perceiveParty,
  removeEntity,
  rewardMultiplier,
  ruleDecide,
  serialize,
  stairsOn,
  stateHash,
  step,
  unquietEffect,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, Decide, Entity, EntityId, FloorId, RunState, SimEvent } from '../../src/sim';
import { partyVisible } from '../../src/sim/perception';
import { FLOORS_LOG_TEXT } from '../../src/ui/shell/logText/floors';
import { hideShippedSections } from '../onlyTestSections';
import { registerTestSection } from '../../tools/testSection';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { inSection, member as sectionMember, setup as sectionSetup } from './sectionVisitSetup';

withoutClassAbilities();

beforeAll(() => {
  hideShippedSections();
  registerTestSection();
});

const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const SECOND = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };

const W = 60;
const wall = '#'.repeat(W);
const open = `#${'.'.repeat(W - 2)}#`;
/** A long lit hall with the way out at the west end and the stairs down at the east, so most of it is out of sight. */
const HALL = [wall, open, `#<...@${'.'.repeat(W - 8)}>#`, open, wall];
const BELOW = [wall, `#<${'.'.repeat(W - 3)}#`, wall];

const unquiet = (rank: number): OmenSelection[] => [{ id: OMEN_UNQUIET_HALLS.id, rank }];

interface Setup {
  omens?: OmenSelection[];
  floor?: string[];
  party?: (typeof HERO)[];
  seed?: number;
  extra?: Record<string, unknown>;
}

function setup({ omens, floor = HALL, party = [HERO], seed = 7, extra = {} }: Setup = {}): RunState {
  const state = createRun({ party, depth: 2, floorTexts: [floor, BELOW], forks: {}, ...(omens === undefined ? {} : { omens }), ...extra }, seed);
  perceiveParty(state);
  for (let i = 0; i < state.party.length; i++) sturdy(member(state, i));
  return state;
}

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

/** Nothing on these maps can kill them. */
function sturdy(who: ActorEntity): void {
  must(who.stats).base.hp = 1_000_000;
  who.actor.hp = 1_000_000;
}

const member = (state: RunState, i = 0): ActorEntity => getEntity(state, state.party[i] as EntityId) as ActorEntity;
const monsters = (state: RunState, floor?: FloorId): Entity[] =>
  Object.values(state.entities).filter((e) => e.monster !== undefined && (floor === undefined || e.floor === floor));

function until(state: RunState, turn: number, decide: Decide = waitDecide): SimEvent[] {
  const events: SimEvent[] = [];
  for (let steps = 0; state.turn < turn; steps++) {
    if (steps > 20_000) throw new Error(`stuck on turn ${state.turn}`);
    events.push(...step(state, [], { decide }));
  }
  return events;
}

/** Moves `who` to the stairs `dir` of their floor and takes them; everyone else waits. */
function take(state: RunState, who: ActorEntity, dir: 'up' | 'down'): SimEvent[] {
  const from = getEntity(state, who.id).floor;
  moveEntity(state, who.id, from, must(stairsOn(state, from, dir)).pos);
  const events: SimEvent[] = [];
  for (let i = 0; i < 20 && getEntity(state, who.id).floor === from; i++) {
    events.push(...step(state, [], { decide: ({ actor }) => (actor.id === who.id ? { id: 'stairs', dir } : { id: 'wait' }) }));
  }
  expect(getEntity(state, who.id).floor).not.toBe(from);
  return events;
}

/** Puts the relic in `who`'s hands, so the contracts are done and the climb home begins. */
function takeRelic(state: RunState, who: ActorEntity): void {
  const floor = getEntity(state, who.id).floor;
  const relic = must(Object.values(state.entities).find((e) => e.floor === floor && e.item?.def === 'item.ember_reliquary'));
  moveEntity(state, who.id, floor, relic.pos);
  step(state, [{ type: 'playerAction', actor: who.id, action: { id: 'pickup', item: relic.id } }], { decide: waitDecide });
}

const arrived = (events: SimEvent[]) => events.filter((e) => e.type === 'unquietArrived');
const refills = (events: SimEvent[]) => events.filter((e) => e.type === 'floorRespawned');
const clean = (state: RunState) => expect(checkInvariants(state)).toEqual([]);
const cheb = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

describe('Unquiet Halls: the Omen', () => {
  it('has 3 ranks paid through the reward multiplier and is sold by a Library node', () => {
    expect(OMENS.get(OMEN_UNQUIET_HALLS.id).ranks.map((r) => r.reward)).toEqual([0.1, 0.2, 0.3]);
    for (const rank of [1, 2, 3]) expect(rewardMultiplier(setup({ omens: unquiet(rank) }))).toBeCloseTo(1 + rank / 10);
    expect(UPGRADE_UNQUIET_HALLS).toMatchObject({ building: BUILDING_LIBRARY.id, tier: 5, column: 3, cost: { renown: 1500 } });
    expect(UPGRADE_UNQUIET_HALLS.grants).toEqual([{ kind: 'unlock', id: OMEN_UNQUIET_HALLS.id }]);
    expect(unquietEffect(setup())).toBeUndefined();
  });

  it('says something has arrived without saying where', () => {
    expect(FLOORS_LOG_TEXT.unquietArrived.text({ type: 'unquietArrived', floor: 'd2', depth: 2, turn: 5 }, () => '')).toBe('Something new is moving about on floor 2.');
  });
});

describe('Unquiet Halls: groups while the party is on a floor', () => {
  it.each([
    [1, 1, 200],
    [2, 2, 150],
    [3, 3, 100],
  ])('at rank %i sends %i, one every %i turns, and no more', (rank, groups, every) => {
    const state = setup({ omens: unquiet(rank) });
    expect(arrived(until(state, every - 1))).toEqual([]);
    const events = until(state, 1200);
    expect(arrived(events).map((e) => e.turn)).toEqual(Array.from({ length: groups }, (_, i) => every * (i + 1)));
    // Shallow floors send one monster a group.
    expect(monsters(state)).toHaveLength(groups);
    clean(state);
  });

  it('arrive out of sight, away from the party and the stairs, not hunting, each a group of its own', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const state = setup({ omens: unquiet(3), seed });
      const hero = member(state);
      const floor = hero.floor;
      let checked = 0;
      const known = new Set(monsters(state).map((m) => m.id));
      while (state.turn < 310) {
        const events = step(state, [], { decide: waitDecide });
        if (arrived(events).length === 0) continue;
        const seen = partyVisible(state, floor);
        for (const m of monsters(state).filter((e) => !known.has(e.id))) {
          known.add(m.id);
          checked++;
          expect(seen.cells[m.pos.y * getFloor(state, floor).terrain.width + m.pos.x]).not.toBe(1);
          expect(cheb(m.pos, hero.pos)).toBeGreaterThanOrEqual(7);
          for (const dir of ['up', 'down'] as const) expect(cheb(m.pos, must(stairsOn(state, floor, dir)).pos)).toBeGreaterThanOrEqual(7);
          expect(m.monster?.hunter).toBeUndefined();
          expect(m.monster?.alert).toBeUndefined();
          expect(m.monster?.groupId).toBeDefined();
        }
      }
      expect(checked).toBe(3);
      clean(state);
    }
  });

  it('wander off from where they arrived', () => {
    const state = setup({ omens: unquiet(1) });
    until(state, 201);
    const newcomer = must(monsters(state)[0]);
    const from = { ...newcomer.pos };
    until(state, 230, (ctx) => (ctx.actor.monster === undefined ? { id: 'wait' } : ruleDecide(ctx)));
    expect(getEntity(state, newcomer.id).pos).not.toEqual(from);
  });

  it('pay XP and Trophies, and leave a kill for the floor net', () => {
    const state = setup({ omens: unquiet(1) });
    const hero = member(state);
    until(state, 201);
    const newcomer = must(monsters(state)[0]) as ActorEntity;
    moveEntity(state, newcomer.id, hero.floor, { x: hero.pos.x + 1, y: hero.pos.y });
    newcomer.actor.hp = 1;
    must(newcomer.stats).base.evasion = -1000;
    const tracker = () => state.domains.run.trackers[KILLS_TRACKER.id] as { kills: number; trophies: number; hunters?: number };
    const before = { ...tracker() };
    const events: SimEvent[] = [];
    // It waits to be hit: a wounded rat would run.
    const fight: Decide = (ctx) => (ctx.actor.monster === undefined ? ruleDecide(ctx) : { id: 'wait' });
    for (let i = 0; i < 20 && !events.some((e) => e.type === 'killed'); i++) events.push(...step(state, [], { decide: fight }));
    expect(events.find((e) => e.type === 'killed')).not.toHaveProperty('hunter');
    expect(events.some((e) => e.type === 'xpGained')).toBe(true);
    expect(tracker().trophies).toBeGreaterThan(before.trophies);
    expect(tracker().kills).toBe(before.kills + 1);
  });

  it('are two or three strong deeper down', () => {
    const sizes = new Set<number>();
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const state = createRun({ party: [HERO], depth: 3, floorTexts: [HALL, HALL, BELOW], forks: {}, omens: unquiet(1), dungeonId: 'dungeon.underfold' }, seed);
      sturdy(member(state));
      take(state, member(state), 'down');
      const floor = member(state).floor;
      expect(floorDanger(state, 2)).toBeGreaterThanOrEqual(5);
      for (const m of monsters(state, floor)) removeEntity(state, m.id);
      until(state, state.turn + 210);
      sizes.add(monsters(state, floor).length);
    }
    expect([...sizes].sort()).toEqual([2, 3]);
  });

  it('come to each floor of a split party, and not to a floor nobody is on', () => {
    const state = setup({ omens: unquiet(3), party: [HERO, SECOND] });
    const top = member(state).floor;
    take(state, member(state, 0), 'down');
    const below = member(state, 0).floor;
    const events = until(state, 150);
    expect(arrived(events).map((e) => (e.type === 'unquietArrived' ? e.floor : ''))).toContain(top);
    take(state, member(state, 1), 'down');
    const later = until(state, 600);
    expect(arrived(later).every((e) => e.type === 'unquietArrived' && e.floor === below)).toBe(true);
    clean(state);
  });

  it('never arrive inside a closed section', () => {
    for (const rank of [1, 2, 3]) {
      const state = sectionSetup({ extra: { omens: unquiet(rank), monsters: true, floorTurnCap: 10_000 } });
      for (const m of monsters(state)) removeEntity(state, m.id);
      sturdy(sectionMember(state, 0));
      for (let i = 1; i < state.party.length; i++) sturdy(sectionMember(state, i));
      // Sealed: its ground is not yet part of the floor.
      expect(getFloor(state, sectionMember(state, 0).floor).section?.stored).toBeDefined();
      const events = until(state, state.turn + 320);
      expect(arrived(events).length).toBeGreaterThan(0);
      expect(monsters(state).filter((m) => inSection(state, m))).toEqual([]);
      clean(state);
    }
  });

  it('send nobody, without trouble, when there is no tile to arrive on or the run has no monsters', () => {
    const tiny = [wall.slice(0, 7), '#<.@>.#', wall.slice(0, 7)];
    for (const state of [setup({ omens: unquiet(3), floor: tiny }), setup({ omens: unquiet(3), extra: { monsters: false } })]) {
      expect(arrived(until(state, 500))).toEqual([]);
      expect(monsters(state)).toEqual([]);
      clean(state);
    }
  });
});

describe('Unquiet Halls: coming back to a floor', () => {
  /** Down, `away` turns below, and back up: an early retreat, with no contract done. */
  function hop(away: number) {
    const state = setup({ omens: unquiet(3) });
    const hero = member(state);
    const top = hero.floor;
    until(state, 120);
    take(state, hero, 'down');
    const left = state.turn;
    until(state, left + away);
    const back = take(state, member(state), 'up');
    return { state, top, back };
  }

  it('continues the same visit within 50 turns', () => {
    const { state, top, back } = hop(30);
    expect(refills(back)).toEqual([]);
    expect(state.domains.floors.unquiet?.[top]).toEqual({ visit: 1, since: 0, groups: 1 });
    // The count goes on: the second group is still due at 200.
    expect(arrived(until(state, 320)).map((e) => e.turn)).toEqual([200, 300]);
    expect(arrived(until(state, 900))).toEqual([]);
    clean(state);
  });

  it('refills the floor and starts a new visit after 50', () => {
    const { state, top, back } = hop(60);
    expect(refills(back)).toMatchObject([{ floor: top, wave: 1 }]);
    expect(refills(back)[0]).not.toHaveProperty('surged');
    const visit = must(state.domains.floors.unquiet?.[top]);
    expect(visit).toMatchObject({ visit: 2, groups: 0 });
    expect(arrived(until(state, visit.since + 320))).toHaveLength(3);
    clean(state);
  });

  it('saves and loads mid-visit, continuing the same way', () => {
    const { state } = hop(60);
    until(state, state.turn + 150);
    const copy = deserialize(serialize(state));
    expect(stateHash(copy)).toBe(stateHash(state));
    const end = state.turn + 300;
    expect(until(copy, end)).toEqual(until(state, end));
    expect(stateHash(copy)).toBe(stateHash(state));
  });
});

describe('Unquiet Halls: the return surge', () => {
  const withRelic = (omens: OmenSelection[]) => setup({ omens, extra: { contracts: [CONTRACT_RECOVER_RELIC.id] } });

  it('fills a floor on the first climb, however soon, and only refills it afterwards', () => {
    const state = withRelic(unquiet(1));
    const top = member(state).floor;
    take(state, member(state), 'down');
    takeRelic(state, member(state));
    // Well inside the 50 turns: the cooldown does not hold the surge back.
    const first = take(state, member(state), 'up');
    expect(refills(first)).toMatchObject([{ floor: top, surged: true, wave: 1 }]);
    expect(state.domains.floors.surged).toEqual({ [top]: true });
    take(state, member(state), 'down');
    expect(refills(take(state, member(state), 'up'))).toEqual([]);
    take(state, member(state), 'down');
    until(state, state.turn + 60);
    const later = take(state, member(state), 'up');
    expect(refills(later)).toMatchObject([{ floor: top, wave: 2 }]);
    expect(refills(later)[0]).not.toHaveProperty('surged');
    clean(state);
  });

  it('still comes after the floor was refilled and visited by groups', () => {
    const state = withRelic(unquiet(3));
    const top = member(state).floor;
    until(state, 120);
    take(state, member(state), 'down');
    until(state, state.turn + 60);
    expect(refills(take(state, member(state), 'up'))).toHaveLength(1);
    take(state, member(state), 'down');
    until(state, state.turn + 60);
    takeRelic(state, member(state));
    const home = take(state, member(state), 'up');
    // One wave on this entry: the surge, not a refill as well.
    expect(refills(home)).toMatchObject([{ floor: top, surged: true, wave: 2 }]);
    clean(state);
  });

  it('is unchanged with the Omen off', () => {
    const state = withRelic([]);
    const top = member(state).floor;
    take(state, member(state), 'down');
    takeRelic(state, member(state));
    expect(refills(take(state, member(state), 'up'))).toMatchObject([{ floor: top, surged: true, wave: 1 }]);
    take(state, member(state), 'down');
    until(state, state.turn + 60);
    expect(refills(take(state, member(state), 'up'))).toEqual([]);
    expect(arrived(until(state, state.turn + 500))).toEqual([]);
    expect(state.domains.floors.surged).toBeUndefined();
    expect(state.domains.floors.unquiet).toBeUndefined();
    clean(state);
  });
});

describe('Unquiet Halls with the rest of the run', () => {
  it('runs beside Short Leash, each on its own count', () => {
    const state = setup({ omens: [...unquiet(3), { id: 'omen.short_leash', rank: 3 }] });
    const events = until(state, 420);
    expect(arrived(events).map((e) => e.turn)).toEqual([100, 200, 300]);
    expect(events.filter((e) => e.type === 'huntersArrived').map((e) => e.turn)).toEqual([300, 360, 420]);
    clean(state);
  });

  it('lets the party finish and leave every floor at rank 3', () => {
    for (const seed of [1, 2, 3]) {
      const state = createRun({ party: [HERO, SECOND], depth: 3, contracts: [CONTRACT_RECOVER_RELIC.id], forks: {}, omens: unquiet(3) }, seed);
      sturdy(member(state, 0));
      sturdy(member(state, 1));
      const events: SimEvent[] = [];
      for (let i = 0; i < 20_000 && state.domains.run.end === null; i++) events.push(...step(state, []));
      expect(state.domains.run.end?.outcome, `seed ${seed}`).toBe('victory');
      expect(arrived(events).length, `seed ${seed}`).toBeGreaterThan(0);
      clean(state);
    }
  });
});
