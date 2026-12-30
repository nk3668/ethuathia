/**
 * Guard the front behind an ally (ETH-421) on hand-built maps with a fixed seed: going the short way
 * round, holding when there is no way past (also against a foe that strikes and steps back), taking a
 * fleeing ally's place, and what still comes before the hold.
 */
import { describe, expect, it } from 'vitest';
import { NEUTRAL_REAVER } from '../setup/neutralClass';
import {
  addToInventory,
  applyStatus,
  baselineRuleAt,
  BASELINE_RULES,
  checkInvariants,
  chooseRule,
  createGroundZone,
  createRun,
  DEFS,
  deserialize,
  getEntity,
  getFloor,
  getMemory,
  memoryPathGrid,
  moveEntity,
  OPEN_DOOR_COST,
  perceive,
  RULE_ACTIONS,
  serialize,
  spawnMonster,
  step,
  Terrain,
  VENT_PATH_COST,
} from '../../src/sim';
import { STUCK_TURNS } from '../../src/sim/ai/engine';
import { frontFirst } from '../../src/sim/combat/frontFirst';
import { HELPFUL_ZONE_HP_PERCENT } from '../../src/sim/combat/zoneAi';
import { visibleAllies } from '../../src/sim/combat/roles';
import { visibleThreats } from '../../src/sim/combat/threat';
import { knownSightBlockers } from '../../src/sim/perception';
import { rememberTrap, revealTrap } from '../../src/sim/traps/record';
import type { ActorEntity, AdventurerConfig, AiActor, EntityId, RunState, SimEvent, TacticPicks } from '../../src/sim';

// A one-tile corridor on row 1. The shaft under x = 3 is never seen, so there is ground left to explore behind the rear.
const CORRIDOR = ['##############', '#@...........#', '###.##########', '###.##########', '##############'];
// The same corridor with no shaft and the rear's end of it closed.
const DEAD_END = ['##############', '#@...........#', '##############'];
// A second lane under part of the corridor, joining it before the ally's tile and after it: a short way round.
const SHORT_WAY = ['##############', '#@...........#', '#####.....####', '##############'];
// A lane that leaves the corridor and comes back to it through narrow openings.
const SIDE_LANE = ['##############', '#@...........#', '#####.#.#.####', '#####.....####', '##############'];
// The side lane with ground never seen off the corridor behind its mouth.
const LANE_AND_SHAFT = ['##############', '#@...........#', '###.#.#.#.####', '###.#.....####', '##############'];
// A lane whose openings are too far apart to keep the foe in view on the way.
const BLIND_LANE = ['##############', '#@...........#', '#####.###.####', '#####.....####', '##############'];
// A lane that runs far down first: too long a way round.
const DOWN = '####.#####.###';
const LONG_WAY = ['##############', '#@...........#', DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, '####.......###', '##############'];
// The blind lane with fire vents in its wall. A walk to the lowest neighbor, costs ignored, cuts across them and keeps the
// foe in view; `followMap` goes the long way, where it is lost.
const VENT_LANE = ['##############', '#@...........#', '#####.#^^.####', '#####.....####', '##############'];
// A way round with a shut door on it, under the ally.
const DOOR_LANE = ['##############', '#@...........#', '######.+.#####', '##############'];
// A way round along a lane with water in it, seen across fire vents: neither blind nor cheap.
const WATER_LANE = ['#################', '#@..............#', '#####.^^^^^^^.###', '#####..~~~~~...##', '#################'];
// Open ground with one pillar.
const ROOM = ['##########', '#@.......#', '#........#', '#....#...#', '#........#', '#........#', '#........#', '##########'];
// Stands and fights (the rats dart away between bites, which the tests do by hand).
const GNAWER = 'monster.bone_gnawer';
const tank = { role: 'tactic.tank' };

const member = (name: string, tactics: Partial<TacticPicks> = {}, classId = NEUTRAL_REAVER): AdventurerConfig => ({
  name,
  classId,
  raceId: 'race.human',
  tactics,
});

/** A party on `map`, everything known but the shaft of `CORRIDOR` or `LANE_AND_SHAFT`, with no monsters. */
function party(map: string[], ...members: AdventurerConfig[]): { state: RunState; actors: AiActor[] } {
  const state = createRun({ party: members, floorText: map, depth: 1, monsters: false }, 1);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  if (map === CORRIDOR || map === LANE_AND_SHAFT) for (const y of [2, 3, 4]) for (const x of [2, 3, 4]) memory[y * (CORRIDOR[0] as string).length + x] = 0;
  return { state, actors: state.party.map((id) => getEntity(state, id as EntityId) as AiActor) };
}

const at = (state: RunState, who: ActorEntity, x: number, y = 1) => moveEntity(state, who.id, 'd1', { x, y });

/** A monster too tough to die during a test. */
function foe(state: RunState, x: number, def = GNAWER): ActorEntity {
  const m = spawnMonster(state, def, 'd1', { x, y: 1 }) as AiActor;
  m.actor.hp = 100_000;
  return m;
}

/** Steps the run, calling `before` each time, and returns where `who` stood after each step and every event. */
function watch(state: RunState, who: ActorEntity, steps: number, before: (i: number) => void = () => undefined): { seen: string[]; events: SimEvent[] } {
  const seen: string[] = [];
  const events: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    before(i);
    events.push(...step(state, []));
    seen.push(`${who.pos.x},${who.pos.y}`);
  }
  return { seen, events };
}

/** How many times a walk came back to a tile it had left. */
const returns = (seen: string[]) => {
  const walk = seen.filter((p, i) => p !== seen[i - 1]);
  return walk.length - new Set(walk).size;
};
const fired = (events: SimEvent[], who: ActorEntity) => events.flatMap((e) => (e.type === 'ruleFired' && e.actor === who.id ? [e] : []));
const swaps = (events: SimEvent[]) => events.filter((e) => e.type === 'swapped');
const healthy = (...actors: ActorEntity[]) => {
  const full = actors.map((a) => a.actor.hp);
  return () => actors.forEach((a, i) => (a.actor.hp = full[i] as number));
};

const classOf = (role: string) => (role === 'tactic.skirmisher' ? 'class.outrider' : NEUTRAL_REAVER);

/** A Tank ("Rear") behind an ally ("Ann") who is next to a rat. */
function lineUp(map = CORRIDOR, rearAt = 6, allyAt = 8, ally: Partial<TacticPicks> = tank, rear: Partial<TacticPicks> = tank, allyClass = NEUTRAL_REAVER) {
  const { state, actors } = party(map, member('Rear', rear), member('Ann', ally, allyClass));
  const [hero, ann] = actors as [AiActor, AiActor];
  at(state, hero, rearAt);
  at(state, ann, allyAt);
  const rat = foe(state, allyAt + 1);
  return { state, hero, ann, rat };
}

describe('holding behind an ally with no way past (ETH-421)', () => {
  it('steps up once and stays, saying why', () => {
    const { state, hero, ann } = lineUp(CORRIDOR, 5);
    const { seen, events } = watch(state, hero, 80, healthy(hero, ann));
    expect(returns(seen)).toBe(0);
    expect(seen.slice(-40)).toEqual(Array(40).fill('7,1'));
    expect(fired(events, hero).at(-1)).toMatchObject({ action: 'act.hold_front', detail: 'Tank: no room to pass Ann: holding behind' });
    expect(events.filter((e) => e.type === 'stuck' && e.actor === hero.id)).toEqual([]);
    expect(checkInvariants(state).filter((p) => !p.startsWith('[core.actors]'))).toEqual([]);
  });

  it('keeps holding against a foe that strikes and steps back', () => {
    const { state, hero, ann, rat } = lineUp(CORRIDOR, 7);
    const heal = healthy(hero, ann);
    const { seen } = watch(state, hero, 80, (i) => {
      heal();
      at(state, ann, 8);
      at(state, rat, Math.floor(i / 3) % 2 === 0 ? 9 : 10);
    });
    expect(seen).toEqual(Array(80).fill('7,1'));
  });

  it('holds with the ally two tiles from the foe, not three', () => {
    const near = lineUp(CORRIDOR, 7);
    at(near.state, near.rat, 10);
    expect(chooseRule({ state: near.state, actor: near.hero })?.action).toBe('act.hold_front');
    const far = lineUp(CORRIDOR, 7);
    at(far.state, far.rat, 11);
    expect(chooseRule({ state: far.state, actor: far.hero })?.action).not.toBe('act.hold_front');
  });

  it('is not held against a support that stays back, only against a foe that comes to the front', () => {
    const { state, actors } = party(CORRIDOR, member('Rear', tank), member('Ann', tank));
    const [hero, ann] = actors as [AiActor, AiActor];
    at(state, hero, 7);
    at(state, ann, 8);
    foe(state, 10, 'monster.thurifer');
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.hold_front');
    foe(state, 9);
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.hold_front');
  });

  it('is limited by stuck detection when nobody ahead is fighting', () => {
    const { state, hero, ann, rat } = lineUp(CORRIDOR, 7);
    const heal = healthy(hero);
    const { events } = watch(state, hero, 80, () => {
      // Ann stands two tiles off the rat and never gets a turn's worth of fight.
      at(state, ann, 8);
      at(state, rat, 10);
      heal();
      if (ann.ai.memory.intent !== null) ann.ai.memory.intent = null;
      ann.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    });
    expect(events.filter((e) => e.type === 'stuck' && e.actor === hero.id && e.action === 'act.hold_front').length).toBeGreaterThan(0);
  });

  it('waits on the ally at the front when the one in the way is not fighting', () => {
    const { state, actors } = party(CORRIDOR, member('Rear', tank), member('Mid'), member('Ann', tank));
    const [hero, mid, ann] = actors as [AiActor, AiActor, AiActor];
    at(state, hero, 6);
    at(state, mid, 7);
    at(state, ann, 8);
    foe(state, 9);
    ann.ai.memory.intent = { rule: { set: 'baseline', index: 0 }, action: 'act.attack_adjacent', detail: '' };
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.hold_front', waitingFor: ann.id, detail: 'Tank: no room to pass Mid: holding behind' });
  });
});

describe('going round (ETH-421)', () => {
  it('takes a short way round and does not turn back halfway', () => {
    const { state, hero, ann } = lineUp(SHORT_WAY, 4);
    const { seen, events } = watch(state, hero, 80, healthy(hero, ann));
    expect(returns(seen)).toBe(0);
    expect(seen.at(-1)).toBe('8,2');
    expect(fired(events, hero).some((e) => e.action === 'act.hold_front')).toBe(false);
    expect(swaps(events)).toEqual([]);
  });

  it('plans round an ally it is not yet next to', () => {
    const { state, hero } = lineUp(SIDE_LANE, 6);
    // (7,1) is free, but it only leads up to Ann: the lane is the way.
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.guard_front', request: { id: 'move', dir: { x: 1, y: 1 } } });
  });

  // Halfway along the lane the wall hides Ann, though not the foe: the walk goes on.
  it.each([
    ['', SIDE_LANE],
    [', with ground left to explore behind', LANE_AND_SHAFT],
  ])('finishes the way round and fights%s', (_, map) => {
    const { state, hero, ann } = lineUp(map, 6);
    const { seen, events } = watch(state, hero, 80, healthy(hero, ann));
    expect(returns(seen)).toBe(0);
    expect(seen.slice(-40)).toEqual(Array(40).fill('9,2'));
    expect(fired(events, hero).at(-1)?.action).toBe('act.attack_adjacent');
  });

  /** The Tank sets off round Ann from one tile farther back, and after its first step the foe backs off to `gap` tiles from her for a turn. */
  const backsOff = (gap: number) => {
    const { state, hero, ann, rat } = lineUp(LANE_AND_SHAFT, 5);
    // Ann stands her ground and the rat moves only by hand.
    ann.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    applyStatus(state, rat, 'status.rooted', 100, () => undefined, 1, false);
    rat.actor.hp = 100_000;
    const heal = healthy(hero, ann);
    const walked = watch(state, hero, 10, (i) => {
      heal();
      at(state, rat, i === 1 ? 8 + gap : 9);
    });
    return { hero, ...walked };
  };

  // Halfway round, the foe steps back a tile: nobody is next to it, and the walk goes on (ETH-457).
  it('finishes the way round when the foe steps back a tile', () => {
    const { seen, events, hero } = backsOff(2);
    expect(returns(seen)).toBe(0);
    expect(seen.at(-1)).toBe('9,2');
    expect(fired(events, hero).at(-1)?.action).toBe('act.attack_adjacent');
  });

  it('drops the walk when the foe backs off three tiles from the ally', () => {
    expect(returns(backsOff(3).seen)).toBeGreaterThan(0);
  });

  /** A pillar hides Ann from the Tank, but not the foe `gap` tiles from her. */
  const behindThePillar = (gap: 2 | 3, walking: boolean) => {
    const { state, actors } = party(ROOM, member('Rear', tank), member('Ann', tank));
    const [hero, ann] = actors as [AiActor, AiActor];
    at(state, hero, 2, 3);
    at(state, ann, 7, 3);
    const rat = spawnMonster(state, GNAWER, 'd1', { x: 7, y: gap === 2 ? 1 : 6 });
    if (walking) hero.ai.memory.intent = { rule: { set: 'baseline', index: 0 }, action: 'act.guard_front', detail: '' };
    perceive(state, hero.id);
    expect(visibleAllies(state, hero)).toEqual([]);
    expect(visibleThreats(state, hero).map((e) => e.id)).toEqual([rat.id]);
    return chooseRule({ state, actor: hero })?.action;
  };

  it('carries a walk on for an unseen ally two tiles from the foe, not three', () => {
    expect(behindThePillar(2, true)).toBe('act.guard_front');
    expect(behindThePillar(3, true)).not.toBe('act.guard_front');
  });

  it('starts no walk for an unseen ally two tiles from the foe', () => {
    expect(behindThePillar(2, false)).not.toBe('act.guard_front');
  });

  it('starts no walk for a visible ally with the foe a tile away from them', () => {
    const { state, hero, rat } = lineUp(SIDE_LANE, 6);
    at(state, rat, 10);
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.guard_front');
  });

  it('starts no walk for an ally it cannot see', () => {
    const { state, hero } = lineUp(SIDE_LANE, 6);
    moveEntity(state, hero.id, 'd1', { x: 8, y: 3 });
    expect(chooseRule({ state, actor: hero })?.action).not.toBe('act.guard_front');
  });

  it('holds rather than take a way round that loses sight of the foe', () => {
    const { state, hero, ann } = lineUp(BLIND_LANE, 6);
    const { seen, events } = watch(state, hero, 80, healthy(hero, ann));
    expect(returns(seen)).toBe(0);
    expect(seen.slice(-40)).toEqual(Array(40).fill('7,1'));
    expect(fired(events, hero).at(-1)?.action).toBe('act.hold_front');
  });

  it('holds when the way round is long', () => {
    const { state, hero, ann } = lineUp(LONG_WAY, 6);
    const { seen, events } = watch(state, hero, 80, healthy(hero, ann));
    expect(fired(events, hero).at(-1)?.action).toBe('act.hold_front');
    expect(returns(seen)).toBe(0);
    expect(seen.at(-1)).toBe('7,1');
  });
});

describe('a fleeing ally in the way (ETH-421)', () => {
  const hurt = (who: ActorEntity) => {
    who.actor.hp = 2;
  };

  it('is traded places with once, and the two do not trade back though it cannot get away', () => {
    // The corridor closes right behind the Tank: after the swap Ann has nowhere to run.
    const { state, hero, ann, rat } = lineUp(DEAD_END, 7);
    at(state, hero, 1);
    at(state, ann, 2);
    at(state, rat, 3);
    hurt(ann);
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.hold_front', request: { id: 'swap' }, detail: "Tank: taking Ann's place at the front" });
    const heal = healthy(hero);
    const { events } = watch(state, hero, 80, () => {
      heal();
      hurt(ann);
    });
    expect(swaps(events)).toHaveLength(1);
    expect(hero.pos).toEqual({ x: 2, y: 1 });
    expect(ann.pos).toEqual({ x: 1, y: 1 });
    expect(checkInvariants(state).filter((p) => !p.startsWith('[core.actors]'))).toEqual([]);
  });

  it('can be a healer or a shooter, which does not swap back', () => {
    for (const role of ['tactic.healer', 'tactic.skirmisher']) {
      const { state, hero, ann } = lineUp(CORRIDOR, 7, 8, { role, range: 'tactic.back_line' }, tank, classOf(role));
      const heal = healthy(hero);
      const { events } = watch(state, hero, 80, () => {
        heal();
        hurt(ann);
      });
      expect(swaps(events), role).toHaveLength(1);
      expect(hero.pos.x, role).toBeGreaterThan(ann.pos.x);
    }
  });

  it('a healer or shooter that is not fleeing is waited behind, never swapped with', () => {
    for (const role of ['tactic.healer', 'tactic.skirmisher']) {
      const { state, hero, ann } = lineUp(CORRIDOR, 6, 8, { role, range: 'tactic.back_line' }, tank, classOf(role));
      const { seen, events } = watch(state, hero, 80, healthy(hero, ann));
      expect(swaps(events), role).toEqual([]);
      expect(returns(seen), role).toBe(0);
    }
  });

  it('is held behind when rooted or possessed', () => {
    const rooted = lineUp(CORRIDOR, 7);
    hurt(rooted.ann);
    applyStatus(rooted.state, rooted.ann, 'status.rooted', 5, () => undefined, 1, false);
    expect(chooseRule({ state: rooted.state, actor: rooted.hero })).toMatchObject({ action: 'act.hold_front', request: { id: 'wait' } });
    const possessed = lineUp(CORRIDOR, 7);
    hurt(possessed.ann);
    possessed.ann.ai.possessed = true;
    expect(chooseRule({ state: possessed.state, actor: possessed.hero })).toMatchObject({ action: 'act.hold_front', request: { id: 'wait' } });
  });
});

describe('what the hold leaves alone (ETH-421)', () => {
  const held = () => {
    const built = lineUp(CORRIDOR, 7);
    expect(chooseRule({ state: built.state, actor: built.hero })?.action).toBe('act.hold_front');
    return built;
  };

  it('flees when hurt, and leaves a harmful zone', () => {
    const fleeing = held();
    fleeing.hero.actor.hp = 2;
    expect(chooseRule({ state: fleeing.state, actor: fleeing.hero })?.action).toBe('act.flee');
    const zoned = held();
    createGroundZone(
      zoned.state,
      { floor: 'd1', pos: { x: 7, y: 1 }, radius: 0, turns: 5, name: 'Pyre Fire', source: 'ability.test_fire', faction: 'monster', owner: zoned.rat.id, affects: 'foes', effects: [{ kind: 'damage', amount: 2 }] },
      () => undefined,
    );
    expect(chooseRule({ state: zoned.state, actor: zoned.hero })?.action).toBe('act.leave_zone');
  });

  it('heals and uses control first', () => {
    const { state, actors } = party(CORRIDOR, member('Van', { role: 'tactic.bulwark' }, 'class.vanguard'), member('Ann', tank));
    const [van, ann] = actors as [AiActor, AiActor];
    at(state, van, 7);
    at(state, ann, 8);
    foe(state, 9);
    // Shield bash reaches only the next tile, so from behind the Bulwark holds; a potion still comes first.
    expect(chooseRule({ state, actor: van })?.action).toBe('act.hold_front');
    addToInventory(van, { def: 'item.thunderpod', qty: 1 });
    expect(chooseRule({ state, actor: van })?.action).toBe('act.disable_foe');
    delete van.inventory;
    van.actor.hp = 8;
    expect(['act.cast_ability', 'act.drink_healing', 'act.quaff_healing']).toContain(chooseRule({ state, actor: van })?.action);
  });

  it('is only for one that guards the front, with an ally ahead', () => {
    const other = lineUp(CORRIDOR, 7, 8, tank, { role: 'tactic.damage' });
    expect(chooseRule({ state: other.state, actor: other.hero })?.action).not.toBe('act.hold_front');
    const lone = party(CORRIDOR, member('Rear', tank));
    const hero = lone.actors[0] as AiActor;
    at(lone.state, hero, 7);
    foe(lone.state, 9);
    expect(chooseRule({ state: lone.state, actor: hero })?.action).not.toBe('act.hold_front');
  });

  it('keeps its remembered decision through a save', () => {
    const { state, hero, ann } = lineUp(CORRIDOR, 7);
    watch(state, hero, 6, healthy(hero, ann));
    const intent = hero.ai.memory.intent;
    expect(intent?.action).toBe('act.hold_front');
    expect(intent?.rule.index).toBeGreaterThan(BASELINE_RULES.length);
    expect(baselineRuleAt(intent?.rule.index as number)?.action.id).toBe('act.hold_front');
    const loaded = deserialize(serialize(state));
    expect((getEntity(loaded, hero.id) as AiActor).ai.memory.intent).toEqual(intent);
  });
});

/** A monster's ground zone that hurts whoever of the party stands in it. */
const fire = (state: RunState, x: number, owner: ActorEntity, turns = 100) =>
  createGroundZone(
    state,
    { floor: 'd1', pos: { x, y: 1 }, radius: 0, turns, name: 'Pyre Fire', source: 'ability.test_fire', faction: 'monster', owner: owner.id, affects: 'foes', effects: [{ kind: 'damage', amount: 2 }] },
    () => undefined,
  );

describe('the way round is the one the walk takes, as far as the party knows (ETH-443)', () => {
  it('judges sight on the lane followMap takes, not on a cheaper-looking one across the vents', () => {
    const { state, hero, ann } = lineUp(VENT_LANE, 5);
    const { seen, events } = watch(state, hero, 40, healthy(hero, ann));
    expect(returns(seen)).toBe(0);
    expect(seen.at(-1)).toBe('7,1');
    expect(fired(events, hero).at(-1)?.action).toBe('act.hold_front');
  });

  it('takes a way round with a shut door on it, opens it and fights', () => {
    const { state, hero, ann } = lineUp(DOOR_LANE, 5, 7);
    perceive(state, hero.id);
    perceive(state, ann.id);
    const { events } = watch(state, hero, 6, healthy(hero, ann));
    expect(events.filter((e) => e.type === 'doorOpened' && e.actor === hero.id)).toHaveLength(1);
    expect(hero.pos).toEqual({ x: 7, y: 2 });
    expect(fired(events, hero).at(-1)?.action).toBe('act.attack_adjacent');
  });

  it('sees past a shut door only once the walk has been through it, and never past unseen ground', () => {
    const { state, hero, ann } = lineUp(DOOR_LANE, 5, 7);
    perceive(state, hero.id);
    perceive(state, ann.id);
    const memory = getMemory(state, 'd1');
    const { width } = memory.terrain;
    const door = 2 * width + 7;
    expect(knownSightBlockers(memory)(7, 2)).toBe(true);
    expect(knownSightBlockers(memory, new Set([door]))(7, 2)).toBe(false);
    memory.terrain.cells[door] = 0;
    Reflect.deleteProperty(memory.features, door);
    expect(knownSightBlockers(memory)(7, 2)).toBe(true);
  });

  /** A surveyed floor where the party has seen row 1 only: the lane below is known from the map. */
  function surveyed(real: string[], mapped: string[]) {
    const built = lineUp(real, 6);
    const memory = getMemory(built.state, 'd1');
    const { width } = memory.terrain;
    memory.terrain.cells.fill(0, 2 * width);
    for (const key of Object.keys(memory.features)) if (Number(key) >= 2 * width) Reflect.deleteProperty(memory.features, key);
    const cells = new Uint8Array(memory.terrain.cells.length);
    mapped.forEach((row, y) => [...row].forEach((ch, x) => (cells[y * width + x] = (ch === '#' ? Terrain.Wall : Terrain.Floor) + 1)));
    memory.mapped = { terrain: { ...memory.terrain, cells }, features: {} };
    return built;
  }

  it('reads a surveyed floor, not the walls and doors the party has not seen', () => {
    const decide = (real: string[], mapped: string[]) => {
      const { state, hero } = surveyed(real, mapped);
      const choice = chooseRule({ state, actor: hero });
      return choice?.request;
    };
    // The same map over two different floors: one has a shut door the survey doesn't show.
    const changed = ['##############', '#@...........#', '#####.#.#+####', '#####.....####', '##############'];
    const open = decide(SIDE_LANE, SIDE_LANE);
    // Into the lane, as with everything seen.
    expect(open).toEqual({ id: 'move', dir: { x: 1, y: 1 } });
    expect(decide(changed, SIDE_LANE)).toEqual(open);
    // What the map does show still counts: the blind lane is blind.
    expect(decide(SIDE_LANE, BLIND_LANE)).toEqual({ id: 'move', dir: { x: 1, y: 0 } });
  });
});

describe('hazards and the way round (ETH-443)', () => {
  it('measures a detour by its length, not by the fire under the ally ahead', () => {
    const clear = lineUp(WATER_LANE, 5, 12);
    // More than 8 longer along the water than straight: too long.
    expect(chooseRule({ state: clear.state, actor: clear.hero })?.request).toEqual({ id: 'move', dir: { x: 1, y: 0 } });
    const burning = lineUp(WATER_LANE, 5, 12);
    fire(burning.state, 12, burning.rat);
    expect(chooseRule({ state: burning.state, actor: burning.hero })?.request).toEqual({ id: 'move', dir: { x: 1, y: 0 } });
  });

  /** A Tank two steps behind an ally, with fire on the tile right behind that ally. */
  function behindFire(turns = 100) {
    const built = lineUp(CORRIDOR, 5);
    fire(built.state, 7, built.rat, turns);
    return built;
  }

  it('waits short of a fire that would send it straight back out', () => {
    const { state, hero, ann } = behindFire();
    const { seen, events } = watch(state, hero, 40, healthy(hero, ann));
    expect(seen).toEqual(Array(40).fill('6,1'));
    expect(fired(events, hero).some((e) => e.action === 'act.leave_zone')).toBe(false);
    expect(fired(events, hero).at(-1)).toMatchObject({ action: 'act.hold_front', detail: 'Tank: holding short of Pyre Fire' });
    expect(events.filter((e) => e.type === 'stuck' && e.actor === hero.id)).toEqual([]);
    expect(checkInvariants(state).filter((p) => !p.startsWith('[core.actors]'))).toEqual([]);
  });

  it('steps up once the fire is out', () => {
    const { state, hero, ann } = behindFire(10);
    const { seen } = watch(state, hero, 30, healthy(hero, ann));
    expect(returns(seen)).toBe(0);
    expect(seen.at(-1)).toBe('7,1');
  });

  it('waits short of a fire laid by a support that stays back', () => {
    const { state, actors } = party(CORRIDOR, member('Rear', tank), member('Ann', tank));
    const [hero, ann] = actors as [AiActor, AiActor];
    at(state, hero, 6);
    at(state, ann, 8);
    fire(state, 7, foe(state, 10, 'monster.thurifer'));
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.hold_front', request: { id: 'wait' } });
  });

  it('still steps into a zone that does no damage', () => {
    const { state, hero, rat } = lineUp(CORRIDOR, 6);
    createGroundZone(
      state,
      { floor: 'd1', pos: { x: 7, y: 1 }, radius: 0, turns: 20, name: 'Tar Mist', source: 'ability.test_mist', faction: 'monster', owner: rat.id, affects: 'foes', effects: [{ kind: 'applyStatus', status: 'status.hobbled', turns: 3 }] },
      () => undefined,
    );
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.guard_front', request: { id: 'move', dir: { x: 1, y: 0 } } });
  });

  it('still steps into a fire it has given up waiting on', () => {
    const { state, hero, rat } = behindFire();
    at(state, hero, 6);
    hero.ai.memory.zoneDodge = { floor: 'd1', leaves: 1, since: state.turn, hold: { through: { until: state.turn + 20, zones: [{ owner: rat.id, source: 'ability.test_fire' }] } } } as NonNullable<AiActor['ai']['memory']['zoneDodge']>;
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.guard_front', request: { id: 'move', dir: { x: 1, y: 0 } } });
  });

  it('takes a short way round an ally when the enemy stands on a fire vent', () => {
    const { state, hero } = lineUp(SIDE_LANE, 6, 8);
    const terrain = getFloor(state, 'd1').terrain;
    const memory = getMemory(state, 'd1').terrain;
    const i = 1 * terrain.width + 9;
    terrain.cells[i] = Terrain.FireVent;
    memory.cells[i] = Terrain.FireVent + 1;
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.guard_front', request: { id: 'move', dir: { x: 1, y: 1 } } });
  });

  it('takes a short way round an ally when the enemy stands on a harmful ground zone', () => {
    const burning = lineUp(SIDE_LANE, 6, 8);
    fire(burning.state, 9, burning.rat);
    expect(chooseRule({ state: burning.state, actor: burning.hero })).toMatchObject({ action: 'act.guard_front', request: { id: 'move', dir: { x: 1, y: 1 } } });

    const misty = lineUp(SIDE_LANE, 6, 8);
    createGroundZone(
      misty.state,
      { floor: 'd1', pos: { x: 9, y: 1 }, radius: 0, turns: 20, name: 'Tar Mist', source: 'ability.test_mist', faction: 'monster', owner: misty.rat.id, affects: 'foes', effects: [{ kind: 'applyStatus', status: 'status.hobbled', turns: 3 }] },
      () => undefined,
    );
    expect(chooseRule({ state: misty.state, actor: misty.hero })).toMatchObject({ action: 'act.guard_front', request: { id: 'move', dir: { x: 1, y: 1 } } });
  });

  it('does not wrap a closed-door vent cost in withoutHazards to justify a long detour', () => {
    const { state, hero } = lineUp(WATER_LANE, 5, 12);
    const memory = getMemory(state, 'd1');
    const i = 1 * memory.terrain.width + 13;
    memory.terrain.cells[i] = Terrain.FireVent + 1;
    memory.features[i] = { def: DEFS.door, feature: { kind: 'door', open: false } };
    const paths = memoryPathGrid(state, 'd1', { closedDoorCost: OPEN_DOOR_COST });
    expect(paths.vents?.[i]).toBe(1);
    expect(paths.cost[i]).toBe(OPEN_DOOR_COST);
    expect(paths.cost[i]).toBeLessThan(VENT_PATH_COST);
    expect(chooseRule({ state, actor: hero })?.request).toEqual({ id: 'move', dir: { x: 1, y: 0 } });
  });
});

describe('what gives way to the place at the front, and the swap made safely (ETH-445)', () => {
  const HEAL = { kind: 'heal', amount: 1 } as const;
  const RALLY = { kind: 'applyStatus', status: 'status.emboldened', turns: 3 } as const;

  /** A party zone on row 1 that helps: healing, unless `effect` says otherwise. */
  const boon = (state: RunState, x: number, owner: ActorEntity, turns = 100, effect: typeof HEAL | typeof RALLY = HEAL) =>
    createGroundZone(
      state,
      { floor: 'd1', pos: { x, y: 1 }, radius: 0, turns, name: 'Wellspring', source: 'ability.test_boon', faction: 'party', owner: owner.id, affects: 'allies', effects: [effect] },
      () => undefined,
    );

  /** The Tank right behind Ann, at 40% HP. */
  function hurtBehind() {
    const built = lineUp(CORRIDOR, 7);
    const max = built.hero.actor.hp;
    built.hero.actor.hp = Math.ceil(max * 0.4);
    const hurt = () => void (built.hero.actor.hp = Math.ceil(max * 0.4));
    return { ...built, hurt, share: () => (built.hero.actor.hp * 100) / max };
  }

  const gnawer = (state: RunState) => Object.values(state.entities).find((e) => e.def === GNAWER) as ActorEntity;
  const stuckOf = (events: SimEvent[], who: ActorEntity) => events.filter((e) => e.type === 'stuck' && e.actor === who.id);
  const hold = (state: RunState, actor: ActorEntity) => RULE_ACTIONS.get('act.hold_front').resolve({ state, actor: actor as AiActor }, undefined);

  it('heals in the zone behind first, stays until healed, then steps up and stays', () => {
    const { state, hero, ann, share, hurt } = hurtBehind();
    boon(state, 4, ann);
    const shares: number[] = [];
    const heal = healthy(ann);
    const { seen, events } = watch(state, hero, 80, (i) => {
      heal();
      // Something keeps it hurt for a while: the wait must outlast stuck detection.
      if (i < 20) hurt();
      shares.push(share());
    });
    // The first step in which it is back on the way up.
    const left = seen.findIndex((p, i) => p === '5,1' && seen[i - 1] === '4,1');
    expect(seen.slice(0, 3)).toEqual(['6,1', '5,1', '4,1']);
    // Longer than stuck detection allows a walk: the wait is deliberate.
    expect(left - 2).toBeGreaterThan(STUCK_TURNS);
    expect(seen.slice(2, left)).toEqual(Array(left - 2).fill('4,1'));
    expect(shares[left]).toBeGreaterThanOrEqual(HELPFUL_ZONE_HP_PERCENT);
    expect(seen.slice(left, left + 3)).toEqual(['5,1', '6,1', '7,1']);
    expect(seen.slice(left + 2)).toEqual(Array(seen.length - left - 2).fill('7,1'));
    expect(fired(events, hero).some((e) => e.detail.startsWith('Step into helpful zone: holding in Wellspring ('))).toBe(true);
    expect(stuckOf(events, hero)).toEqual([]);
    expect(checkInvariants(state).filter((p) => !p.startsWith('[core.actors]'))).toEqual([]);
  });

  it('steps up when the zone ends before it is healed', () => {
    const { state, hero, ann, share, hurt } = hurtBehind();
    boon(state, 4, ann, 8);
    const heal = healthy(ann);
    const { seen, events } = watch(state, hero, 40, () => {
      heal();
      hurt();
    });
    expect(seen.slice(0, 5)).toEqual(['6,1', '5,1', '4,1', '4,1', '4,1']);
    expect(seen.slice(-20)).toEqual(Array(20).fill('7,1'));
    expect(share()).toBeLessThan(HELPFUL_ZONE_HP_PERCENT);
    expect(stuckOf(events, hero)).toEqual([]);
  });

  it('holds rather than step back into a zone that does not heal', () => {
    const { state, hero, ann } = hurtBehind();
    boon(state, 5, ann, 100, RALLY);
    const { seen, events } = watch(state, hero, 40, healthy(hero, ann));
    expect(seen).toEqual(Array(40).fill('7,1'));
    expect(stuckOf(events, hero)).toEqual([]);
  });

  it('still takes a zone that does not heal with nobody in the way', () => {
    const { state, hero, ann } = hurtBehind();
    boon(state, 5, ann, 100, RALLY);
    moveEntity(state, ann.id, 'd1', { x: 1, y: 1 });
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.seek_helpful_zone');
  });

  it('holds rather than go back for the foe whose zone it walks through', () => {
    const { state, hero, ann } = lineUp(CORRIDOR, 7);
    const layer = foe(state, 3);
    createGroundZone(
      state,
      { floor: 'd1', pos: { x: 4, y: 1 }, radius: 0, turns: 100, name: 'Tar Mist', source: 'ability.test_mist', faction: 'monster', owner: layer.id, affects: 'foes', effects: [{ kind: 'applyStatus', status: 'status.hobbled', turns: 3 }] },
      () => undefined,
    );
    hero.ai.memory.zoneDodge = { floor: 'd1', leaves: 0, since: state.turn, tolerate: { until: state.turn + 40 } };
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.hold_front');
    // With nobody ahead the chase is on.
    moveEntity(state, ann.id, 'd1', { x: 12, y: 1 });
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.hunt_zone_owner');
  });

  it('goes for no sleeper while it holds: none is a target with a foe in sight', () => {
    const { state, hero, rat } = lineUp(CORRIDOR, 7, 8, tank, { ...tank, habits: ['tactic.ambusher'] });
    const sleeper = spawnMonster(state, GNAWER, 'd1', { x: 2, y: 1 }, undefined, { asleep: true });
    (sleeper.monster as NonNullable<ActorEntity['monster']>).sighted = true;
    perceive(state, hero.id);
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.hold_front');
    // With the foe out of the way the sleeper behind is a target.
    Reflect.deleteProperty(state.entities, rat.id);
    const floor = getFloor(state, 'd1');
    floor.entities = floor.entities.filter((id) => id !== rat.id);
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.ambush');
  });

  it.each([
    ['fleeing', (_: RunState, ann: ActorEntity) => void (ann.actor.hp = 2)],
    ['feared', (state: RunState, ann: ActorEntity) => void applyStatus(state, ann, 'status.feared', 5, () => undefined, 1, false)],
  ])('takes the place of a %s ally before healing', (_, trouble) => {
    const { state, hero, ann } = hurtBehind();
    boon(state, 4, ann);
    trouble(state, ann);
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.hold_front', request: { id: 'swap' }, detail: "Tank: taking Ann's place at the front" });
    // From a step back it walks up to do so, rather than off to the zone.
    moveEntity(state, hero.id, 'd1', { x: 6, y: 1 });
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.guard_front', request: { id: 'move', dir: { x: 1, y: 0 } } });
  });

  it('trades places once with a healthy ally cowering in fear', () => {
    const { state, hero, ann } = lineUp(DEAD_END, 7);
    at(state, hero, 1);
    at(state, ann, 2);
    moveEntity(state, gnawer(state).id, 'd1', { x: 3, y: 1 });
    applyStatus(state, ann, 'status.feared', 20, () => undefined, 1, false);
    const { events } = watch(state, hero, 15, healthy(hero, ann));
    expect(swaps(events)).toHaveLength(1);
    expect(hero.pos).toEqual({ x: 2, y: 1 });
  });

  it('makes no swap that puts the ally on a fire vent', () => {
    const { state, hero, ann } = lineUp(['##############', '#@....^......#', '##############'], 6, 7);
    ann.actor.hp = 2;
    expect(hold(state, hero)).toMatchObject({ request: { id: 'wait' } });
  });

  it('makes no swap that puts itself on a fire vent, and heals instead when hurt', () => {
    const { state, hero, ann } = lineUp(['##############', '#@.....^.....#', '##############'], 6, 7);
    ann.actor.hp = 2;
    expect(hold(state, hero)).toMatchObject({ request: { id: 'wait' } });
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.hold_front', request: { id: 'wait' } });
    // Hurt with a healing zone behind, it heals instead of trying to swap onto the vent.
    const hurt = lineUp(['##############', '#@.....^.....#', '##############'], 6, 7);
    hurt.hero.actor.hp = Math.ceil(hurt.hero.actor.hp * 0.4);
    hurt.ann.actor.hp = 2;
    boon(hurt.state, 4, hurt.ann);
    expect(chooseRule({ state: hurt.state, actor: hurt.hero })).toMatchObject({ action: 'act.seek_helpful_zone', request: { id: 'move', dir: { x: -1, y: 0 } } });
  });

  it('makes no swap that puts the ally on a known trap or a fire', () => {
    const trapped = lineUp(CORRIDOR, 7);
    trapped.ann.actor.hp = 2;
    expect(hold(trapped.state, trapped.hero)).toMatchObject({ request: { id: 'swap' } });
    rememberTrap(trapped.state, 'd1', revealTrap(trapped.state, 'd1', { def: 'trap.dart_slit', pos: { x: 7, y: 1 } }, false));
    expect(hold(trapped.state, trapped.hero)).toMatchObject({ request: { id: 'wait' } });
    const burning = lineUp(CORRIDOR, 7);
    burning.ann.actor.hp = 2;
    fire(burning.state, 7, burning.rat);
    expect(hold(burning.state, burning.hero)).toMatchObject({ request: { id: 'wait' } });
  });

  it('makes no swap that puts itself on a known armed trap', () => {
    const { state, hero, ann } = lineUp(CORRIDOR, 7);
    state.config.traps = true;
    ann.actor.hp = 2;
    rememberTrap(state, 'd1', revealTrap(state, 'd1', { def: 'trap.dart_slit', pos: { x: 8, y: 1 } }, false));
    expect(hold(state, hero)).toMatchObject({ request: { id: 'wait' } });
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.hold_front', request: { id: 'wait' } });
  });

  it('makes no swap that puts itself into a fire, and heals instead', () => {
    const { state, hero, ann, rat } = hurtBehind();
    fire(state, 8, rat);
    ann.actor.hp = 2;
    expect(hold(state, hero)).toMatchObject({ request: { id: 'wait' } });
    boon(state, 4, ann);
    expect(chooseRule({ state, actor: hero })).toMatchObject({ action: 'act.seek_helpful_zone', request: { id: 'move', dir: { x: -1, y: 0 } } });
  });

  it('leaves the fire alone with no ally near the foe, without walking in and out (ETH-443)', () => {
    const { state, hero, ann, rat } = lineUp(CORRIDOR, 6, 9);
    at(state, rat, 12);
    fire(state, 7, rat);
    expect(hold(state, hero)).toBeNull();
    const heal = healthy(hero, ann);
    const { seen, events } = watch(state, hero, 40, () => {
      heal();
      at(state, ann, 9);
      at(state, rat, 12);
    });
    expect(fired(events, hero).some((e) => e.action === 'act.hold_front')).toBe(false);
    expect(returns(seen)).toBe(0);
    expect(seen.slice(-30)).toEqual(Array(30).fill('3,2'));
    expect(fired(events, hero).some((e) => e.action === 'act.leave_zone')).toBe(false);
    expect(stuckOf(events, hero)).toEqual([]);
  });
});

describe('relief with a caster in range (ETH-426)', () => {
  // A ranged foe: its bolt reaches 5 tiles and lays no status.
  const SPITTER = 'monster.tarn_spitter';
  const hurt = (who: ActorEntity) => void (who.actor.hp = 2);
  const takes = { action: 'act.hold_front', request: { id: 'swap' }, detail: "Tank: taking Ann's place at the front" };
  const decide = (state: RunState, actor: ActorEntity) => chooseRule({ state, actor: actor as AiActor });
  // What a member's last decision was. A walk doesn't push past one that is running or striking, so it waits behind (the bug).
  const deciding = (who: ActorEntity, action: string) => void ((who as AiActor).ai.memory.intent = { rule: { set: 'baseline', index: 0 }, action, detail: '' });

  /** A Tank at `rearAt`, a fleeing Ann at `allyAt`, a rat next to her and a spitter at `casterAt`. */
  function underFire(map = CORRIDOR, rearAt = 6, allyAt = 7, casterAt = 10, ally: Partial<TacticPicks> = tank, allyClass = NEUTRAL_REAVER) {
    const built = lineUp(map, rearAt, allyAt, ally, tank, allyClass);
    hurt(built.ann);
    deciding(built.ann, 'act.flee');
    return { ...built, spitter: foe(built.state, casterAt, SPITTER) };
  }

  /** One foe only, `def` at `foeAt`, a fleeing Ann at (6, 1) and the Tank right behind her. */
  function against(def: string, foeAt: number) {
    const built = party(CORRIDOR, member('Rear', tank), member('Ann', tank));
    const [hero, ann] = built.actors as [AiActor, AiActor];
    at(built.state, hero, 5);
    at(built.state, ann, 6);
    hurt(ann);
    deciding(ann, 'act.flee');
    foe(built.state, foeAt, def);
    return { state: built.state, hero, ann };
  }

  it('trades places once rather than rush the caster, and the two do not trade back', () => {
    const { state, hero, ann } = underFire(DEAD_END, 1, 2, 6);
    expect(decide(state, hero)).toMatchObject(takes);
    const heal = healthy(hero);
    const { events } = watch(state, hero, 80, () => {
      heal();
      hurt(ann);
    });
    expect(swaps(events)).toHaveLength(1);
    expect(hero.pos.x).toBeGreaterThan(ann.pos.x);
    expect(checkInvariants(state).filter((p) => !p.startsWith('[core.actors]'))).toEqual([]);
  });

  it.each([
    ['a caster next to the ally', SPITTER, 7],
    ['a caster that reaches the ally from afar', SPITTER, 10],
    ['a support that stays back', 'monster.thurifer', 8],
  ])('makes no swap when the nearest foe is %s', (_, def, foeAt) => {
    const { state, hero } = against(def, foeAt);
    expect(RULE_ACTIONS.get('act.hold_front').resolve({ state, actor: hero }, undefined)).toBeNull();
    expect(decide(state, hero)?.request.id).not.toBe('swap');
  });

  it.each([
    ['rooted', (state: RunState, ann: ActorEntity) => void applyStatus(state, ann, 'status.rooted', 5, () => undefined, 1, false)],
    ['possessed', (_: RunState, ann: ActorEntity) => void ((ann as AiActor).ai.possessed = true)],
  ])('still holds behind a %s ally, and rushes the caster as before', (_, trouble) => {
    const { state, hero, ann } = underFire();
    trouble(state, ann);
    expect(RULE_ACTIONS.get('act.hold_front').resolve({ state, actor: hero }, undefined)).toMatchObject({ request: { id: 'wait' } });
    expect(decide(state, hero)).toMatchObject({ action: 'act.rush_caster' });
    expect(decide(state, hero)?.request.id).not.toBe('swap');
  });

  it('makes no swap onto a fire vent', () => {
    const { state, hero } = underFire(['##############', '#@.....^.....#', '##############']);
    expect(decide(state, hero)).toMatchObject({ action: 'act.rush_caster' });
    expect(decide(state, hero)?.request.id).not.toBe('swap');
  });

  it('leaves Rush the caster as it was when the ally in the way is not fleeing', () => {
    const { state, hero, ann } = lineUp(CORRIDOR, 6, 7);
    deciding(ann, 'act.attack_adjacent');
    foe(state, 10, SPITTER);
    expect(decide(state, hero)).toMatchObject({ action: 'act.rush_caster', request: { id: 'wait' }, detail: expect.stringContaining('holding behind Ann') });
  });

  it('does not give way once stuck detection has dropped the hold', () => {
    const { state, hero } = underFire();
    const ctx = { state, actor: hero };
    const rush = RULE_ACTIONS.get('act.rush_caster').resolve(ctx, undefined);
    expect(rush).not.toBeNull();
    expect(frontFirst(ctx, 'act.rush_caster', rush)).toBeNull();
    const index = decide(state, hero)?.rule.index as number;
    expect(baselineRuleAt(index)?.action.id).toBe('act.hold_front');
    hero.ai.memory.dropped = { rule: { set: 'baseline', index }, action: 'act.hold_front', floor: 'd1', pos: { ...hero.pos }, since: state.turn, until: state.turn + 20 };
    expect(frontFirst(ctx, 'act.rush_caster', rush)).toBe(rush);
  });

  it('can relieve a healer, a shooter or another Tank, without swapping back', () => {
    for (const role of ['tactic.healer', 'tactic.skirmisher', 'tactic.tank']) {
      const picks = role === 'tactic.tank' ? tank : { role, range: 'tactic.back_line' };
      const { state, hero, ann } = underFire(CORRIDOR, 7, 8, 11, picks, classOf(role));
      const heal = healthy(hero);
      const { events } = watch(state, hero, 80, () => {
        heal();
        hurt(ann);
      });
      expect(swaps(events), role).toHaveLength(1);
      expect(hero.pos.x, role).toBeGreaterThan(ann.pos.x);
    }
  });
});
