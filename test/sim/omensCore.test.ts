/**
 * ETH-067: Gloom, Thriving Dark, Dry Wells and Short Leash at every rank, on fixed seeds and hand-built halls.
 */
import { describe, expect, it } from 'vitest';
import { FEATURE_WILLOW_CURTAIN, FLOOR_TYPES, MONSTERS, OMENS, STANCE_PLUNDER } from '../../src/content';
import type { OmenSelection } from '../../src/content';
import {
  addEntity,
  applyStatus,
  checkInvariants,
  chooseRule,
  createGroundZone,
  createRun,
  deserialize,
  floorNetBudget,
  floorOverstay,
  floorTurnCap,
  floorTypeOf,
  getEntity,
  huntersOn,
  KILLS_TRACKER,
  killActor,
  LEASH_WARNING_TURNS,
  leashClock,
  MAX_FLOOR_HUNTERS,
  moveEntity,
  perceiveParty,
  planFloor,
  progressKills,
  runKills,
  rewardMultiplier,
  ruleDecide,
  serialize,
  snapshot,
  spawnMonster,
  stairsOn,
  STATE_VERSION,
  statValue,
  step,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, AiActor, Decide, Entity, EntityId, RunState, SimEvent } from '../../src/sim';
import { EFFECT_HATCH } from '../../src/sim/abilities/hatch';
import { partyVisible } from '../../src/sim/perception';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const SECOND = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };

const W = 60;
const wall = '#'.repeat(W);
const open = `#${'.'.repeat(W - 2)}#`;
/** A long lit hall with the way out at the west end and the stairs down at the east, so most of it is out of sight. */
const HALL = [wall, open, `#<...@${'.'.repeat(W - 8)}>#`, open, wall];
/** The same hall with a sealed pocket below it, for a monster nobody can reach. */
const POCKET = [...HALL, `#.${'#'.repeat(W - 2)}`, wall];
const BELOW = [wall, `#<${'.'.repeat(W - 3)}#`, wall];
const POCKET_TILE = { x: 1, y: 5 };

const omen = (id: string, rank: number): OmenSelection[] => [{ id, rank }];
const leash = (rank: number) => omen('omen.short_leash', rank);

interface Setup {
  omens?: OmenSelection[];
  floor?: string[];
  depth?: number;
  party?: (typeof HERO)[];
  seed?: number;
  extra?: Record<string, unknown>;
}

function setup({ omens, floor = HALL, depth = 2, party = [HERO], seed = 7, extra = {} }: Setup = {}): RunState {
  const floorTexts = depth === 1 ? [floor] : [floor, BELOW];
  const state = createRun({ party, depth, floorTexts, forks: {}, ...(omens === undefined ? {} : { omens }), ...extra }, seed);
  perceiveParty(state);
  return state;
}

const member = (state: RunState, i = 0): ActorEntity => getEntity(state, state.party[i] as EntityId) as ActorEntity;
const monsters = (state: RunState): Entity[] => Object.values(state.entities).filter((e) => e.monster !== undefined);
const hunters = (state: RunState): Entity[] => monsters(state).filter((e) => e.monster?.hunter === true);

/** Steps with everyone waiting until `state.turn` reaches `turn`. */
function until(state: RunState, turn: number, decide: Decide = waitDecide): SimEvent[] {
  const events: SimEvent[] = [];
  // A finished or held run no longer moves: fail rather than spin.
  for (let steps = 0; state.turn < turn; steps++) {
    if (steps > 20_000) throw new Error(`stuck on turn ${state.turn}`);
    events.push(...step(state, [], { decide }));
  }
  return events;
}

/** Everyone waits but the party member `who`, who takes the stairs `dir`. */
const takeStairs = (who: EntityId, dir: 'up' | 'down'): Decide => ({ actor }) => (actor.id === who ? { id: 'stairs', dir } : { id: 'wait' });

/** `v`, which the test needs to be there. */
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}

const tilesSeen = (state: RunState): number => Array.from(partyVisible(state, member(state).floor).cells).filter((c) => c !== 0).length;

const clean = (state: RunState) => expect(checkInvariants(state)).toEqual([]);

describe('the four Omens', () => {
  it('pay what the spec says at every rank', () => {
    const rewards = (id: string) => OMENS.get(id).ranks.map((r) => r.reward);
    expect(rewards('omen.gloom')).toEqual([0.1, 0.2, 0.3]);
    expect(rewards('omen.thriving_dark')).toEqual([0.1, 0.2, 0.3]);
    expect(rewards('omen.dry_wells')).toEqual([0.05, 0.1]);
    expect(rewards('omen.short_leash')).toEqual([0.1, 0.2, 0.3]);
    for (const rank of [1, 2, 3]) expect(rewardMultiplier(setup({ omens: leash(rank) }))).toBeCloseTo(1 + rank / 10);
  });
});

describe('Gloom', () => {
  it.each([1, 2, 3])('at rank %i takes that many tiles of sight from the party and none from monsters', (rank) => {
    const plain = setup();
    const state = setup({ omens: omen('omen.gloom', rank) });
    expect(statValue(state, member(state), 'sight')).toBe(statValue(plain, member(plain), 'sight') - rank);
    const rat = (s: RunState) => spawnMonster(s, 'monster.pollen_mites', member(s).floor, { x: 40, y: 2 });
    expect(statValue(state, rat(state), 'sight')).toBe(statValue(plain, rat(plain), 'sight'));
    expect(tilesSeen(state)).toBeLessThan(
      tilesSeen(plain),
    );
  });

  it('stacks with Dazzled and Snuffed down to no sight at all, and a blind party still fights what is next to it and moves on', () => {
    const state = setup({ omens: omen('omen.gloom', 3) });
    const hero = member(state);
    applyStatus(state, hero, 'status.dazzled', 50, () => undefined, 1, false);
    applyStatus(state, hero, 'status.snuffed', 50, () => undefined, 1, false);
    expect(statValue(state, hero, 'sight')).toBe(0);
    const foe = spawnMonster(state, 'monster.pollen_mites', hero.floor, { x: hero.pos.x + 1, y: hero.pos.y });
    const events: SimEvent[] = [];
    for (let i = 0; i < 6; i++) events.push(...step(state, []));
    expect(events.some((e) => (e.type === 'attacked' || e.type === 'missed') && e.actor === hero.id && e.target === foe.id)).toBe(true);
    for (let i = 0; i < 200; i++) step(state, []);
    clean(state);
  });
});

describe('Thriving Dark', () => {
  /** A hurt monster in a sealed pocket, where nobody can fight it. */
  function hurt(omens: OmenSelection[] | undefined, speed?: number) {
    const state = setup({ omens, floor: POCKET });
    const foe = spawnMonster(state, 'monster.pollen_mites', member(state).floor, POCKET_TILE);
    must(foe.stats).base.hp = 10_000;
    if (speed !== undefined) must(foe.stats).base.speed = speed;
    must(foe.actor).hp = 10;
    return { state, foe };
  }

  it.each([
    [1, 6],
    [2, 4],
    [3, 3],
  ])('at rank %i heals every %i turns', (rank, every) => {
    const { state, foe } = hurt(omen('omen.thriving_dark', rank));
    const max = statValue(state, foe, 'hp');
    until(state, 12);
    const before = must(foe.actor).hp;
    until(state, 12 + every * 10);
    expect(must(foe.actor).hp - before).toBe(10 * Math.floor((max * 4) / 100));
    clean(state);
  });

  it('heals at least 1, and never past the maximum', () => {
    const { state, foe } = hurt(omen('omen.thriving_dark', 3));
    must(foe.stats).base.hp = 5;
    must(foe.actor).hp = 1;
    until(state, 9);
    expect(must(foe.actor).hp).toBeGreaterThan(1);
    until(state, 90);
    expect(must(foe.actor).hp).toBe(statValue(state, foe, 'hp'));
  });

  it('heals a fast monster no more often than a slow one', () => {
    const healed = [50, 100, 250].map((speed) => {
      const { state, foe } = hurt(omen('omen.thriving_dark', 1), speed);
      until(state, 60);
      const before = must(foe.actor).hp;
      until(state, 180);
      return must(foe.actor).hp - before;
    });
    expect(healed[0]).toBeGreaterThan(0);
    expect(healed[1]).toBe(healed[0]);
    expect(healed[2]).toBe(healed[0]);
  });

  it('does not heal a burning monster', () => {
    const { state, foe } = hurt(omen('omen.thriving_dark', 3));
    until(state, 6);
    must(foe.actor).hp = 5_000;
    applyStatus(state, foe, 'status.burning', 8, () => undefined, 1, false);
    const burning = () => must(foe.stats).statuses.some((s) => s.status === 'status.burning');
    let last = must(foe.actor).hp;
    for (let i = 0; i < 40 && burning(); i++) {
      step(state, [], { decide: waitDecide });
      expect(must(foe.actor).hp).toBeLessThanOrEqual(last);
      last = must(foe.actor).hp;
    }
    expect(burning()).toBe(false);
    expect(state.entities[foe.id]).toBeDefined();
    until(state, state.turn + 9);
    expect(must(foe.actor).hp).toBeGreaterThan(last);
  });

  it('does nothing, and writes nothing, with the Omen off', () => {
    const { state, foe } = hurt(undefined);
    until(state, 60);
    expect(must(foe.actor).hp).toBe(10);
    expect(must(foe.monster).regenBeat).toBeUndefined();
  });
});

describe('Dry Wells', () => {
  const counts = (omens: OmenSelection[] | undefined, extra: Record<string, unknown> = {}) => {
    const out: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const state = createRun({ party: [HERO], forks: {}, depth: 6, ...(omens === undefined ? {} : { omens }), ...extra }, seed);
      for (const id of Object.keys(state.dungeon.nodes)) {
        out.push(planFloor(state, id).features.filter((f) => f.feature.kind === 'encounter' && f.feature.encounter === 'encounter.fountain').length);
      }
      clean(state);
    }
    return out;
  };

  it('leaves at most 1 fountain a floor at rank 1 and none at rank 2, and the config cap still counts when lower', () => {
    expect(Math.max(...counts(undefined))).toBe(2);
    expect(Math.max(...counts(omen('omen.dry_wells', 1)))).toBe(1);
    expect(Math.max(...counts(omen('omen.dry_wells', 2)))).toBe(0);
    expect(Math.max(...counts(omen('omen.dry_wells', 1), { maxFountains: 0 }))).toBe(0);
    expect(Math.max(...counts(omen('omen.dry_wells', 2), { maxFountains: 2 }))).toBe(0);
  });

  it('is reported by the invariant when a floor holds more', () => {
    const state = setup({ floor: [wall, `#<.@..{${'.'.repeat(W - 9)}>#`, wall] });
    expect(checkInvariants(state)).toEqual([]);
    state.config.omens = omen('omen.dry_wells', 2);
    state.domains.stats.runModifiers = setup({ omens: omen('omen.dry_wells', 2) }).domains.stats.runModifiers;
    expect(checkInvariants(state)).toEqual(['[floors.fountains] floor "d1" has 1 fountains, the config allows 0']);
  });
});

describe('Short Leash: the clock', () => {
  it.each([
    [1, 500, 100],
    [2, 400, 80],
    [3, 300, 60],
  ])('at rank %i warns at %i - 50, sends a pack then, and another every %i turns', (rank, limit, every) => {
    const state = setup({ omens: leash(rank) });
    const floor = member(state).floor;
    expect(leashClock(state, floor)).toEqual({ limit, every, elapsed: 0 });
    expect(until(state, limit - LEASH_WARNING_TURNS - 1).filter((e) => e.type === 'floorTimeLow')).toEqual([]);
    const warned = until(state, limit - 1);
    expect(warned.filter((e) => e.type === 'floorTimeLow')).toMatchObject([{ depth: 1, left: LEASH_WARNING_TURNS, turn: limit - LEASH_WARNING_TURNS }]);
    expect(hunters(state)).toEqual([]);
    const first = until(state, limit + 1);
    expect(first.filter((e) => e.type === 'huntersArrived')).toMatchObject([{ depth: 1, turn: limit }]);
    const one = hunters(state).length;
    expect(one).toBeGreaterThan(0);
    expect(until(state, limit + every - 1).filter((e) => e.type === 'huntersArrived')).toEqual([]);
    expect(until(state, limit + every + 1).filter((e) => e.type === 'huntersArrived')).toMatchObject([{ turn: limit + every }]);
    expect(hunters(state).length).toBeGreaterThan(one);
    clean(state);
  });

  it('shows the time left in the snapshot, and nothing with the Omen off', () => {
    const state = setup({ omens: leash(1) });
    until(state, 120);
    expect(snapshot(state).domains.floors.leash).toEqual({ left: 500 - state.turn, limit: 500, every: 100 });
    until(state, 620);
    expect(snapshot(state).domains.floors.leash?.left).toBe(0);
    const plain = setup();
    const events = until(plain, 700);
    expect(snapshot(plain).domains.floors.leash).toBeUndefined();
    expect(plain.domains.floors.leash).toBeUndefined();
    expect(events.some((e) => e.type === 'floorTimeLow' || e.type === 'huntersArrived')).toBe(false);
  });

  it('scales the limit with the floor as the turn cap does', () => {
    const state = createRun({ party: [HERO], forks: {}, depth: 30, dungeonId: 'dungeon.underfold', omens: leash(1) }, 3);
    const floor = member(state).floor;
    const { w, h } = FLOOR_TYPES.get(must(floorTypeOf(state, floor))).size;
    expect(w * h).toBeGreaterThan(64 * 32);
    expect(leashClock(state, floor)?.limit).toBe(Math.round((500 * w * h) / (64 * 32 * 100)) * 100);
    expect(floorTurnCap(state, floor)).toBe(Math.round((1000 * w * h) / (64 * 32 * 100)) * 100);
  });

  it('starts again each time the party returns to a floor, the climb back included', () => {
    const state = setup({ omens: leash(3) });
    const hero = member(state);
    const top = hero.floor;
    moveEntity(state, hero.id, top, must(stairsOn(state, top, 'down')).pos);
    until(state, 250);
    step(state, [], { decide: takeStairs(hero.id, 'down') });
    const below = member(state).floor;
    expect(below).not.toBe(top);
    expect(must(leashClock(state, below)).elapsed).toBeLessThanOrEqual(1);
    until(state, 400);
    step(state, [], { decide: takeStairs(hero.id, 'up') });
    expect(member(state).floor).toBe(top);
    expect(must(leashClock(state, top)).elapsed).toBeLessThanOrEqual(1);
    expect(state.domains.floors.leash?.[top]).toMatchObject({ visit: 2, packs: 0 });
    expect(until(state, 500).some((e) => e.type === 'huntersArrived')).toBe(false);
    clean(state);
  });

  it('keeps a clock on each floor of a split party, and does not restart one a member is still on', () => {
    const state = setup({ omens: leash(3), party: [HERO, SECOND] });
    const [first, second] = [member(state, 0), member(state, 1)];
    const top = first.floor;
    moveEntity(state, first.id, top, must(stairsOn(state, top, 'down')).pos);
    until(state, 100);
    step(state, [], { decide: takeStairs(first.id, 'down') });
    const below = member(state, 0).floor;
    const events = until(state, 301);
    expect(events.filter((e) => e.type === 'huntersArrived')).toMatchObject([{ floor: top }]);
    expect(must(leashClock(state, below)).elapsed).toBeLessThan(250);
    moveEntity(state, second.id, top, must(stairsOn(state, top, 'down')).pos);
    step(state, [], { decide: takeStairs(second.id, 'down') });
    expect(must(leashClock(state, below)).elapsed).toBeGreaterThan(190);
    clean(state);
  });
});

describe('Short Leash: hunters', () => {
  const packs = (seed: number) => {
    const state = setup({ omens: leash(3), seed });
    until(state, 301);
    return state;
  };

  it('arrive out of sight and away from the stairs, the same for the same seed', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const state = setup({ omens: leash(3), seed });
      until(state, 299);
      const hero = member(state);
      const seen = partyVisible(state, hero.floor);
      const width = must(state.floors[hero.floor]).terrain.width;
      const stairs = [must(stairsOn(state, hero.floor, 'up')).pos, must(stairsOn(state, hero.floor, 'down')).pos];
      expect(hunters(state)).toEqual([]);
      step(state, [], { decide: waitDecide });
      const arrived = hunters(state);
      expect(arrived.length).toBeGreaterThan(0);
      for (const h of arrived) {
        expect(seen.cells[h.pos.y * width + h.pos.x]).toBe(0);
        for (const s of stairs) expect(Math.max(Math.abs(h.pos.x - s.x), Math.abs(h.pos.y - s.y))).toBeGreaterThanOrEqual(4);
        expect(MONSTERS.get(h.def).unique).not.toBe(true);
      }
    }
    const spots = (s: RunState) => hunters(s).map((h) => [h.def, h.pos.x, h.pos.y]);
    expect(spots(packs(5))).toEqual(spots(packs(5)));
  });

  it('track the party: they close in without having seen it', () => {
    const state = packs(7);
    const hero = member(state);
    const gap = () => Math.min(...hunters(state).map((h) => Math.max(Math.abs(h.pos.x - hero.pos.x), Math.abs(h.pos.y - hero.pos.y))));
    const start = gap();
    must(hero.stats).base.hp = 100_000;
    hero.actor.hp = 100_000;
    // The party stands still; the monsters play as they always do.
    until(state, state.turn + 60, (ctx) => (ctx.actor.actor.faction === 'party' ? { id: 'wait' } : ruleDecide(ctx)));
    expect(gap()).toBeLessThan(start);
    expect(gap()).toBeLessThanOrEqual(1);
  });

  it('carry nothing and pay no XP or Trophies', () => {
    const state = packs(7);
    const hero = member(state);
    const all = hunters(state);
    for (const h of all) expect(must(h.monster).overlay?.carries).toBeUndefined();
    const hunter = must(all[0]) as ActorEntity;
    moveEntity(state, hunter.id, hero.floor, { x: hero.pos.x + 1, y: hero.pos.y });
    hunter.actor.hp = 1;
    must(hunter.stats).base.evasion = -1000;
    const tracker = () => state.domains.run.trackers[KILLS_TRACKER.id] as { kills: number; trophies: number };
    const before = { ...tracker() };
    const events: SimEvent[] = [];
    for (let i = 0; i < 20 && state.entities[hunter.id] !== undefined; i++) events.push(...step(state, []));
    expect(events.find((e) => e.type === 'killed')).toMatchObject({ hunter: true });
    expect(events.find((e) => e.type === 'died')).not.toHaveProperty('drops');
    expect(events.some((e) => e.type === 'xpGained')).toBe(false);
    expect(tracker().trophies).toBe(before.trophies);
    expect(tracker().kills).toBe(before.kills + 1);
  });

  it('never stand more than the bound on a floor', () => {
    const state = setup({ omens: leash(3) });
    const hero = member(state);
    must(hero.stats).base.hp = 1_000_000;
    hero.actor.hp = 1_000_000;
    until(state, 3000);
    expect(huntersOn(state, hero.floor)).toBe(MAX_FLOOR_HUNTERS);
    clean(state);
  });

  it('send nobody, without trouble, when there is no tile to arrive on or the run has no monsters', () => {
    const tiny = [wall.slice(0, 7), '#<.@>.#', wall.slice(0, 7)];
    for (const state of [setup({ omens: leash(3), floor: tiny }), setup({ omens: leash(3), extra: { monsters: false } })]) {
      const events = until(state, 500);
      expect(events.some((e) => e.type === 'huntersArrived')).toBe(false);
      expect(hunters(state)).toEqual([]);
      expect(state.domains.floors.leash?.[member(state).floor]?.packs).toBe(4);
      clean(state);
    }
  });
});

describe('Short Leash: the floor cap', () => {
  const descends = (state: RunState) => {
    const hero = member(state) as AiActor;
    return chooseRule({ state, actor: hero })?.action;
  };

  it('is the lower of the floor cap and the limit, and no stance stretches it past the limit', () => {
    const state = setup({ omens: leash(3), extra: { floorTurnCap: 10_000 } });
    const hero = member(state) as AiActor;
    expect(floorNetBudget(state, hero)).toBe(300);
    until(state, 299);
    expect(floorOverstay(state, hero)).toBeNull();
    until(state, 300);
    expect(floorOverstay(state, hero)).toEqual({ turns: 300, cap: 300, leash: true });
    const low = setup({ omens: leash(1), extra: { floorTurnCap: 100 } });
    expect(floorNetBudget(low, member(low) as AiActor)).toBe(100);
    const plunder = (omens?: OmenSelection[]) => {
      const s = setup({ omens, extra: { floorTurnCap: 480 } });
      const ai = must(member(s).ai);
      ai.tactics = { ...must(ai.tactics), stance: STANCE_PLUNDER.id };
      return floorNetBudget(s, member(s) as AiActor);
    };
    expect(plunder()).toBeGreaterThan(500);
    expect(plunder(leash(1))).toBe(500);
  });

  it('turns the baseline to the stairs down once time is up, and never turns the run back', () => {
    // The stairs are in sight from the start, and most of the hall is still to be explored when the time runs out.
    const near = [wall, open, `#<...@..>${'.'.repeat(W - 10)}#`, open, wall];
    const state = setup({ omens: leash(3), floor: near, extra: { floorTurnCap: 10_000, monsters: false } });
    until(state, 299);
    expect(descends(state)).toBe('act.explore');
    until(state, 300);
    expect(descends(state)).toBe('act.descend');
    for (let i = 0; i < 120 && member(state).floor === 'd1'; i++) step(state, []);
    expect(member(state).floor).not.toBe('d1');
    expect(state.domains.run.leaving).toBeNull();
  });
});

describe('Short Leash: hunters leave nothing to eat', () => {
  it('leaves no corpse, even for a race that eats them, while an ordinary monster does', () => {
    const state = setup({ omens: leash(3), party: [{ ...HERO, raceId: 'race.briarfolk' }] });
    const hero = member(state);
    const corpses = () => state.domains.combat.corpses?.length ?? 0;
    const kill = (hunter: boolean) => {
      const foe = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: hero.pos.x + 1, y: hero.pos.y }, undefined, hunter ? { hunter: true } : {}) as ActorEntity;
      foe.actor.hp = 0;
      killActor(state, foe, () => undefined, { cause: hero.def, killer: hero });
    };
    kill(true);
    expect(corpses()).toBe(0);
    kill(false);
    expect(corpses()).toBe(1);
  });
});

describe('Short Leash: a hunter’s brood', () => {
  it('hunts as its parent does, and so pays nothing and is no progress for the floor net', () => {
    const state = setup({ omens: leash(3) });
    const hero = member(state);
    const parent = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 30, y: 2 }, undefined, { hunter: true }) as ActorEntity;
    const plain = spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 40, y: 2 }) as ActorEntity;
    const hatch = (user: ActorEntity) => {
      const before = new Set(monsters(state).map((e) => e.id));
      EFFECT_HATCH.run({ state, emit: () => undefined } as never, user as never, { kind: 'hatch', monster: 'monster.ashwing_cloud', limit: 2 });
      return must(monsters(state).find((e) => !before.has(e.id)));
    };
    expect(hatch(parent).monster?.hunter).toBe(true);
    expect(hatch(plain).monster?.hunter).toBeUndefined();
  });
});

describe('Short Leash: the floor net', () => {
  /** `floorNet.test.ts`'s hold: a damaging zone re-laid under the hero each turn, so `act.leave_zone` wins every decision. */
  function held(omens: OmenSelection[] | undefined, hurt: boolean) {
    const state = setup({ omens, floor: POCKET, extra: { floorTurnCap: 10_000 } });
    const hero = member(state);
    const owner = spawnMonster(state, 'monster.pollen_mites', hero.floor, POCKET_TILE).id;
    let kills = 0;
    let latched = -1;
    for (let i = 0; i < 4000 && member(state).floor === 'd1'; i++) {
      hero.actor.hp = hurt ? Math.max(1, Math.floor(statValue(state, hero, 'hp') * 0.2)) : statValue(state, hero, 'hp');
      createGroundZone(
        state,
        { floor: hero.floor, pos: { ...hero.pos }, radius: 1, turns: 3, name: 'Test fire', source: 'ability.test_fire', faction: 'monster', owner, affects: 'foes', effects: [{ kind: 'damage', amount: 1 }] as never },
        () => undefined,
      );
      // The hero beats every hunter that gets close.
      for (const h of hunters(state)) {
        if (Math.max(Math.abs(h.pos.x - hero.pos.x), Math.abs(h.pos.y - hero.pos.y)) > 1) continue;
        killActor(state, h as ActorEntity, (e) => {
          const event = { ...e, turn: state.turn } as SimEvent;
          state.domains.run.trackers[KILLS_TRACKER.id] = KILLS_TRACKER.reduce(state.domains.run.trackers[KILLS_TRACKER.id] as never, event);
        }, { cause: hero.def, killer: hero });
        kills++;
      }
      for (const e of step(state, [])) {
        if (e.type === 'floorBudgetSpent' && latched < 0) latched = e.turn;
      }
    }
    return { state, kills, latched };
  }

  it.each([1, 2, 3])('at rank %i beating the packs is no progress, so the net still takes a held hero down', (rank) => {
    const { state, kills, latched } = held(leash(rank), false);
    expect(kills).toBeGreaterThan(1);
    expect(latched).toBeGreaterThan(0);
    expect(member(state).floor).not.toBe('d1');
    expect(runKills(state)).toBe(kills);
    expect(progressKills(state)).toBe(0);
  });

  it('is not held off for good by packs around a badly hurt hero', () => {
    const { state, kills, latched } = held(leash(3), true);
    expect(kills).toBeGreaterThan(0);
    expect(latched).toBeGreaterThan(0);
    expect(member(state).floor).not.toBe('d1');
  });

  it('keeps no hunter count with the Omen off', () => {
    const state = setup();
    until(state, 20);
    expect(state.domains.run.trackers[KILLS_TRACKER.id]).not.toHaveProperty('hunterKills');
  });
});

describe('Short Leash: where a pack can arrive', () => {
  /** The hero sees as far as x = 10; all the ground past that is close to x = 13. */
  const short = (stairs: boolean) => ['#################', '#...............#', `#<@..........${stairs ? '>' : '.'}..#`, '#...............#', '#################'];
  const arrivals = (state: RunState) => until(state, 320).filter((e) => e.type === 'huntersArrived').length;

  it('keeps away from the stairs', () => {
    expect(arrivals(setup({ omens: leash(3), floor: short(false), depth: 1 }))).toBe(1);
    expect(arrivals(setup({ omens: leash(3), floor: short(true) }))).toBe(0);
  });

  it('never lands on a curtain or behind it', () => {
    // A corridor whose first tile out of sight holds the curtain, so it is the nearest place a pack could arrive.
    const corridor = ['#################', '#<@.............#', '#################'];
    const curtain = { x: 11, y: 1 };
    expect(arrivals(setup({ omens: leash(3), floor: corridor, depth: 1 }))).toBe(1);
    const state = setup({ omens: leash(3), floor: corridor, depth: 1 });
    addEntity(state, { def: FEATURE_WILLOW_CURTAIN.id, floor: 'd1', pos: curtain, feature: { kind: 'curtain', inside: { x: 12, y: 1, w: 4, h: 1 } } });
    perceiveParty(state);
    expect(partyVisible(state, 'd1').cells[curtain.y * must(corridor[0]).length + curtain.x]).toBe(0);
    expect(arrivals(state)).toBe(0);
    expect(hunters(state)).toEqual([]);
  });

  it('sends nobody to a floor where only the fallen are left', () => {
    const state = setup({ omens: leash(3), party: [HERO, SECOND] });
    const [first, second] = [member(state, 0), member(state, 1)];
    const top = first.floor;
    moveEntity(state, first.id, top, must(stairsOn(state, top, 'down')).pos);
    step(state, [], { decide: takeStairs(first.id, 'down') });
    const below = member(state, 0).floor;
    expect(below).not.toBe(top);
    member(state, 0).actor.hp = 0;
    must(second.stats).base.hp = 1_000_000;
    second.actor.hp = 1_000_000;
    const events = until(state, 500);
    expect(events.filter((e) => (e.type === 'huntersArrived' || e.type === 'floorTimeLow') && e.floor === below)).toEqual([]);
    expect(events.filter((e) => e.type === 'huntersArrived' && e.floor === top).length).toBeGreaterThan(0);
  });
});

describe('Dry Wells and placed fountains', () => {
  it('drops a fountain the config places too', () => {
    const placed = (omens?: OmenSelection[]) => {
      const placedEncounters = [1, 2, 3].map(() => ({ encounter: 'encounter.fountain', depth: 1 }));
      const state = createRun({ party: [HERO], forks: {}, depth: 3, placedEncounters, ...(omens === undefined ? {} : { omens }) }, 4);
      return planFloor(state, member(state).floor).features.filter((f) => f.feature.kind === 'encounter' && f.feature.encounter === 'encounter.fountain').length;
    };
    expect(placed()).toBeGreaterThanOrEqual(3);
    expect(placed(omen('omen.dry_wells', 1))).toBe(1);
    expect(placed(omen('omen.dry_wells', 2))).toBe(0);
  });
});

describe('Short Leash: saves', () => {
  it('saved and loaded mid-countdown, the run goes on exactly as it would have', () => {
    const a = setup({ omens: leash(3) });
    until(a, 280);
    const b = deserialize(serialize(a));
    expect(b.domains.floors.leash).toEqual(a.domains.floors.leash);
    expect(until(b, 500)).toEqual(until(a, 500));
    expect(serialize(b)).toBe(serialize(a));
  });

  it('loads a version 67 save, which has no clock', () => {
    expect(STATE_VERSION).toBe(69);
    const state = setup();
    until(state, 20);
    const old = serialize(state).replace('"version":69', '"version":67');
    expect(old).toContain('"version":67');
    const loaded = deserialize(old);
    expect(loaded.version).toBe(69);
    clean(loaded);
    expect(until(loaded, 40)).toEqual(until(state, 40));
  });
});
