/**
 * ETH-129: Unquiet Halls at every rank, on fixed seeds and hand-built halls.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { BOUNTIES, BUILDING_LIBRARY, CONTRACT_RECOVER_RELIC, defineBounty, MONSTERS, OMENS, OMEN_ARMED_WARBANDS, OMEN_STALKERS_LEDGER, OMEN_UNQUIET_HALLS, UPGRADE_UNQUIET_HALLS } from '../../src/content';
import type { OmenSelection } from '../../src/content';
import {
  applyStatus,
  checkInvariants,
  contractsComplete,
  createRun,
  deserialize,
  floorDanger,
  getEntity,
  getFloor,
  KILLS_TRACKER,
  killActor,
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
import { reapDead } from '../../src/sim/combat/death';
import { eliteLootStream, withEliteLoot } from '../../src/sim/combat/eliteLoot';
import { WARBAND_MIN_THREAT } from '../../src/sim/stats/omenEffects';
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

/** Kills `who` where they stand. */
function die(state: RunState, who: ActorEntity): void {
  who.actor.hp = 0;
  killActor(state, who, () => undefined, { cause: 'test', killer: null });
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

  /** A goes down and dies there; B follows `later` turns after the death. */
  function followTheDead(later: number) {
    const state = setup({ omens: unquiet(3), party: [HERO, SECOND] });
    const [first, second] = [member(state, 0), member(state, 1)];
    take(state, first, 'down');
    const below = member(state, 0).floor;
    until(state, state.turn + 20);
    // Burning kills the first actor before its turn-end hooks can run.
    first.actor.hp = 1;
    applyStatus(state, first, 'status.burning', 10, () => undefined, 5, false);
    const died = must(step(state, [], { decide: waitDecide }).find((e) => e.type === 'fell')).turn;
    until(state, died + later - 1);
    expect(state.domains.floors.lastVacated[below]).toBe(died);
    return { state, below, died, back: take(state, second, 'down') };
  }

  it('keeps the visit 49 turns after the only occupant dies at turn start', () => {
    const { state, below, died, back } = followTheDead(49);
    expect(state.turn - died).toBe(49);
    expect(refills(back)).toEqual([]);
    expect(state.domains.floors.unquiet?.[below]).toMatchObject({ visit: 1 });
    clean(state);
  });

  it('refills once that death is 50 turns old', () => {
    const { below, back, state, died } = followTheDead(50);
    expect(state.turn - died).toBe(50);
    expect(refills(back)).toMatchObject([{ floor: below }]);
    expect(state.domains.floors.unquiet?.[below]).toMatchObject({ visit: 2 });
  });

  it('forgets an older departure when the floor was occupied since', () => {
    const state = setup({ omens: unquiet(3), party: [HERO, SECOND] });
    const [first, second] = [member(state, 0), member(state, 1)];
    take(state, first, 'down');
    const below = member(state, 0).floor;
    until(state, 100);
    take(state, member(state, 0), 'up');
    const left = state.domains.floors.lastVacated[below];
    expect(left).toBeGreaterThanOrEqual(100);
    until(state, 300);
    take(state, member(state, 0), 'down');
    until(state, 310);
    die(state, member(state, 0));
    until(state, 320);
    // Saved and loaded between the death and the return: the same answer.
    const copy = deserialize(serialize(state));
    expect(stateHash(copy)).toBe(stateHash(state));
    const visit = state.domains.floors.unquiet?.[below]?.visit;
    for (const run of [state, copy]) {
      expect(refills(take(run, getEntity(run, second.id) as ActorEntity, 'down'))).toEqual([]);
      expect(run.domains.floors.unquiet?.[below]?.visit).toBe(visit);
      clean(run);
    }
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

describe('Unquiet Halls: the surge and a dropped relic (ETH-431)', () => {
  const lying = (state: RunState) => Object.values(state.entities).filter((e) => e.item?.def === 'item.ember_reliquary');

  /** Both below; the first takes the relic, and the second climbs out of sight of it to surge the floor or not. */
  function bearerAndScout(omens: OmenSelection[]) {
    const state = setup({ omens, party: [HERO, SECOND], extra: { contracts: [CONTRACT_RECOVER_RELIC.id] } });
    const [first, second] = [member(state, 0), member(state, 1)];
    const top = first.floor;
    take(state, first, 'down');
    take(state, getEntity(state, second.id) as ActorEntity, 'down');
    takeRelic(state, member(state, 0));
    expect(contractsComplete(state)).toBe(true);
    const scout = () => getEntity(state, second.id) as ActorEntity;
    const drop = () => {
      const bearer = member(state, 0);
      bearer.actor.hp = 0;
      reapDead(state, bearer.floor, () => undefined);
      expect(lying(state)).toHaveLength(1);
      expect(contractsComplete(state)).toBe(false);
    };
    return { state, top, scout, drop };
  }

  it.each([
    ['a refill after a long absence', unquiet(1), 60, 1],
    ['nothing after a short one', unquiet(1), 0, 0],
    ['nothing with the Omen off', [], 60, 0],
  ])('with the relic on the ground, a floor gets %s, and still surges once later', (_name, omens, away, waves) => {
    const { state, top, scout, drop } = bearerAndScout(omens);
    drop();
    until(state, state.turn + away);
    const early = refills(take(state, scout(), 'up'));
    expect(early).toHaveLength(waves);
    for (const e of early) expect(e).not.toHaveProperty('surged');
    expect(state.domains.floors.surged).toBeUndefined();
    take(state, scout(), 'down');
    takeRelic(state, scout());
    expect(contractsComplete(state)).toBe(true);
    expect(refills(take(state, scout(), 'up'))).toMatchObject([{ floor: top, surged: true }]);
    clean(state);
  });

  it('does not surge a floor again when the relic is dropped and picked up after it', () => {
    const { state, scout, drop } = bearerAndScout(unquiet(1));
    expect(refills(take(state, scout(), 'up'))).toMatchObject([{ surged: true }]);
    take(state, scout(), 'down');
    drop();
    takeRelic(state, scout());
    expect(contractsComplete(state)).toBe(true);
    expect(refills(take(state, scout(), 'up'))).toEqual([]);
    clean(state);
  });
});

describe('Unquiet Halls and kill bounties (ETH-029)', () => {
  /** A one-kill bounty for `def`. */
  function bountyFor(def: string): string {
    const id = `bounty.test_unquiet_${def.split('.')[1]}`;
    if (!BOUNTIES.has(id)) {
      const objective = { kind: 'count', event: 'killed', match: { victimDef: def, byParty: true }, count: 1 } as const;
      defineBounty({ id, name: id, description: 'A test bounty.', hint: 'Test.', tags: ['bounty'], dungeon: 'dungeon.old_delve', objective, reward: { trophies: 5 } });
    }
    return id;
  }

  /** Kills `victim` by the hero's hand and returns what was said. */
  function slay(state: RunState, victim: ActorEntity): SimEvent[] {
    const hero = member(state);
    moveEntity(state, victim.id, hero.floor, { x: hero.pos.x + 1, y: hero.pos.y });
    victim.actor.hp = 1;
    must(victim.stats).base.evasion = -1000;
    const fight: Decide = (ctx) => (ctx.actor.monster === undefined ? ruleDecide(ctx) : { id: 'wait' });
    const events: SimEvent[] = [];
    for (let i = 0; i < 20 && !events.some((e) => e.type === 'killed'); i++) events.push(...step(state, [], { decide: fight }));
    return events;
  }

  /** A newcomer, or a monster of a refill, in a run holding `bounties`. */
  const sources: [string, (bounties: string[]) => { state: RunState; victim: ActorEntity }][] = [
    [
      'a newcomer',
      (bounties) => {
        const state = setup({ omens: unquiet(1), extra: { bounties } });
        until(state, 201);
        return { state, victim: must(monsters(state, member(state).floor)[0]) as ActorEntity };
      },
    ],
    [
      'a refilled monster',
      (bounties) => {
        const state = setup({ omens: unquiet(1), extra: { bounties } });
        take(state, member(state), 'down');
        until(state, state.turn + 60);
        expect(refills(take(state, member(state), 'up'))).toHaveLength(1);
        return { state, victim: must(monsters(state, member(state).floor)[0]) as ActorEntity };
      },
    ],
  ];

  it.each(sources)('counts the kill of %s', (_name, source) => {
    const def = source([]).victim.def;
    const bounty = bountyFor(def);
    const { state, victim } = source([bounty]);
    expect(victim.def).toBe(def);
    expect(slay(state, victim).filter((e) => e.type === 'bountyCompleted')).toMatchObject([{ bounty }]);
    clean(state);
  });
});

describe('Unquiet Halls beside the monster Omens', () => {
  const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
  const warbands = { id: OMEN_ARMED_WARBANDS.id, rank: 3 };
  const ledger = { id: OMEN_STALKERS_LEDGER.id, rank: 3 };
  const armed = (m: Entity) => m.monster?.overlay?.templates?.includes('template.armed') === true;
  const tough = (m: Entity) => MONSTERS.get(m.def).threat >= WARBAND_MIN_THREAT;

  /** Every group of one visit, deep enough for tough monsters and variants. */
  function newcomers(omens: OmenSelection[], seed: number): Entity[] {
    const state = createRun({ party: [HERO], depth: 3, floorTexts: [HALL, HALL, BELOW], forks: {}, omens, dungeonId: 'dungeon.underfold' }, seed);
    sturdy(member(state));
    take(state, member(state), 'down');
    const floor = member(state).floor;
    for (const m of monsters(state, floor)) removeEntity(state, m.id);
    until(state, state.turn + 310);
    clean(state);
    return monsters(state, floor);
  }

  /** The wave a floor gets when the party comes back to it. */
  function refilled(omens: OmenSelection[], seed: number, respawn: Record<string, unknown> = {}): Entity[] {
    const config = { party: [HERO], depth: 3, floorTexts: [HALL, HALL, BELOW], forks: {}, omens, dungeonId: 'dungeon.underfold' };
    const state = createRun({ ...config, respawn: { min: 6, max: 6, ...respawn } }, seed);
    sturdy(member(state));
    take(state, member(state), 'down');
    const floor = member(state).floor;
    take(state, member(state), 'up');
    for (const m of monsters(state, floor)) removeEntity(state, m.id);
    until(state, state.turn + 60);
    expect(refills(take(state, member(state), 'down'))).toMatchObject([{ floor }]);
    return monsters(state, floor);
  }

  it.each([
    ['newcomers', newcomers],
    ['refills', refilled],
  ])('Armed Warbands arms some of the tougher %s, and no others', (_name, wave) => {
    const all = SEEDS.flatMap((seed) => wave([...unquiet(3), warbands], seed));
    const strong = all.filter(tough);
    expect(strong.filter(armed).length).toBeGreaterThan(0);
    expect(strong.filter((m) => !armed(m)).length).toBeGreaterThan(0);
    expect(all.filter((m) => !tough(m) && armed(m))).toEqual([]);
    for (const m of strong.filter(armed)) expect(m.monster?.overlay?.carries?.length).toBeGreaterThan(0);
    expect(SEEDS.flatMap((seed) => wave(unquiet(3), seed)).filter(armed)).toEqual([]);
  });

  /** What a variant carries beyond the loot its templates earn it anyway. */
  function finds(wave: Entity[], lootKey: (m: Entity, i: number) => string, state: number): number[] {
    return wave.flatMap((m, i) => {
      const templates = m.monster?.overlay?.templates;
      if (templates === undefined || templates.length === 0) return [];
      const site = { seed: state, depth: 2, artifacts: false };
      const usual = withEliteLoot({ templates }, eliteLootStream(state, lootKey(m, i)), site)?.carries ?? [];
      return [(m.monster?.overlay?.carries?.length ?? 0) - usual.length];
    });
  }

  it("Stalker's Ledger gives a few variant newcomers a find", () => {
    const extra = Array.from({ length: 40 }, (_, i) => i + 1).flatMap((seed) => {
      const wave = newcomers([...unquiet(3), ledger], seed);
      // Three groups, each its own `groupId`, numbered in the order they came; members keep their order within one.
      const groups = [...new Set(wave.map((m) => m.monster?.groupId))];
      const key = (m: Entity) => {
        const group = wave.filter((o) => o.monster?.groupId === m.monster?.groupId);
        return `unquiet/d2/1/${groups.indexOf(m.monster?.groupId) + 1}/${group.indexOf(m)}`;
      };
      return finds(wave, key, seed);
    });
    expect(extra.length).toBeGreaterThan(20);
    expect(extra.filter((n) => n === 1).length).toBeGreaterThan(0);
    expect(extra.every((n) => n === 0 || n === 1)).toBe(true);
  });

  it("Stalker's Ledger gives a few variant refills a find", () => {
    const extra = Array.from({ length: 20 }, (_, i) => i + 1).flatMap((seed) =>
      // A test setting: refills roll no variants of their own.
      finds(refilled([...unquiet(3), ledger], seed, { templateChance: 1 }), (_m, i) => `d2/respawn1/${i}`, seed),
    );
    expect(extra.filter((n) => n === 1).length).toBeGreaterThan(0);
    expect(extra.every((n) => n === 0 || n === 1)).toBe(true);
  });

  it('leaves a test run’s constant respawn and Short Leash hunters as they were', () => {
    const constant = SEEDS.flatMap((seed) => refilled([warbands], seed, { continuous: true }));
    expect(constant.filter(tough).length).toBeGreaterThan(0);
    expect(constant.filter(armed)).toEqual([]);
    const hunters = SEEDS.flatMap((seed) => newcomers([{ id: 'omen.short_leash', rank: 3 }, warbands], seed));
    expect(hunters.filter(armed)).toEqual([]);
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

  it('leaves a hurt party of ordinary strength time to rest and move on at rank 3', () => {
    for (const seed of [1, 2, 3]) {
      const state = createRun({ party: [HERO, SECOND], depth: 2, floorTexts: [HALL, BELOW], forks: {}, omens: unquiet(3) }, seed);
      perceiveParty(state);
      const party = () => [member(state, 0), member(state, 1)];
      const full = party().map((m) => m.actor.hp);
      for (const m of party()) m.actor.hp = Math.ceil(m.actor.hp / 4);
      const top = member(state).floor;
      // They stand still while nothing is in sight, and deal with what comes as they would anyway.
      const rest: Decide = (ctx) =>
        ctx.actor.monster === undefined && !monsters(state).some((m) => (m.actor?.hp ?? 0) > 0 && partyVisible(state, top).cells[m.pos.y * W + m.pos.x] === 1)
          ? { id: 'wait' }
          : ruleDecide(ctx);
      const events: SimEvent[] = [];
      while (party().some((m, i) => m.actor.hp < (full[i] as number)) && state.turn < 1500) events.push(...step(state, [], { decide: rest }));
      expect(party().map((m) => m.actor.hp), `seed ${seed}`).toEqual(full);
      expect(arrived(events).length, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < 3000 && party().some((m) => m.floor === top) && state.domains.run.end === null; i++) step(state, []);
      expect(party().map((m) => m.floor === top || m.actor.hp <= 0), `seed ${seed}`).toEqual([false, false]);
      clean(state);
    }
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
