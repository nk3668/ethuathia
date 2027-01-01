/**
 * Party members getting past each other in narrow passages (ETH-017): a member that wants an
 * ally's tile swaps places with them when the ally is waiting on it or has nowhere to be, and
 * monsters are never swapped with.
 */
import { describe, expect, it } from 'vitest';
import type { Pos } from '../../src/core';
import {
  addEntity,
  aiPathGrid,
  buildGoalMap,
  chooseRule,
  createGroundZone,
  createRun,
  defineRuleAction,
  deserialize,
  followMap,
  getEntity,
  getFloor,
  getMemory,
  isStep,
  moveEntity,
  newStatsPart,
  perceiveParty,
  RULE_ACTIONS,
  serialize,
  spawnMonster,
  step,
  validateAction,
  willingToSwap,
} from '../../src/sim';
import { rememberTrap, revealTrap } from '../../src/sim/traps/record';
import { NEUTRAL_REAVER } from '../setup/neutralClass';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ALLY = { name: 'Isolde', classId: 'class.vanguard', raceId: 'race.human' };

// A goal-walking rule action, standing in for any goal other than exploring (retreating,
// regrouping, a contract target): it follows a goal map to the tile given as params, the same
// way exploring does.
RULE_ACTIONS.register(
  defineRuleAction<Pos>({
    id: 'act.test_walk_to',
    name: 'Walk to',
    description: 'Walk to the tile given as params.',
    parse: (raw) => {
      const p = raw as Partial<Pos> | undefined;
      return typeof p?.x === 'number' && typeof p.y === 'number' ? { x: p.x, y: p.y } : 'Not a tile';
    },
    resolve: (ctx, goal) => {
      const paths = aiPathGrid(ctx);
      return followMap(ctx, paths, buildGoalMap(paths, [goal]), `walking to (${goal.x}, ${goal.y})`);
    },
    describe: (goal) => `walk to (${goal.x}, ${goal.y})`,
  }),
);

/**
 * A one-tile corridor that bends out of sight at its east end, so the explorer at its west end
 * heads east for unexplored ground. The ally starts further along it.
 */
const BENT_CORRIDOR = [
  '###################',
  '#@..........@....##',
  '################.##',
  '################..#',
  '#################.#',
  '#################.#',
  '###################',
];

function setup(floorText: string[]): { state: RunState; hero: AiActor; ally: AiActor } {
  const state = createRun({ party: [HERO, ALLY], floorText }, 1);
  const [heroId, allyId] = state.party as [EntityId, EntityId];
  return { state, hero: getEntity(state, heroId) as AiActor, ally: getEntity(state, allyId) as AiActor };
}

function run(state: RunState, steps: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < steps; i++) events.push(...step(state, []));
  return events;
}

const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

describe('party members in narrow passages', () => {
  it('lets two members heading toward each other in a one-tile corridor get past each other without getting stuck', () => {
    const { state, hero, ally } = setup(BENT_CORRIDOR);
    // The explorer heads east along the corridor; the ally walks west to its far end.
    ally.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.test_walk_to', params: { x: 1, y: 1 } }, enabled: true }];
    delete ally.ai.tactics;

    let passed = false;
    const events: SimEvent[] = [];
    for (let i = 0; i < 40; i++) {
      events.push(...step(state, []));
      if (hero.pos.y === 1 && ally.pos.y === 1 && hero.pos.x > ally.pos.x) passed = true;
    }

    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'actionFailed')).toEqual([]);
    expect(passed).toBe(true);
    const swaps = ofType(events, 'swapped');
    expect(swaps).toHaveLength(1);
    expect([swaps[0]?.actor, swaps[0]?.other].sort()).toEqual([hero.id, ally.id].sort());
    // Each got where it was going: the ally to the west end, the explorer round the bend.
    expect(ally.pos).toEqual({ x: 1, y: 1 });
    expect(hero.pos.y).toBeGreaterThan(1);
    // The one who swapped says so in its trace.
    const swapper = swaps[0]?.actor;
    expect(ofType(events, 'ruleFired').some((e) => e.actor === swapper && e.detail.includes('squeezing past'))).toBe(true);
  });

  it('squeezes past a member standing idle in the way', () => {
    const { state, hero, ally } = setup(BENT_CORRIDOR);
    ally.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    delete ally.ai.tactics;
    const events = run(state, 40);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'swapped')).toMatchObject([{ actor: hero.id, other: ally.id }]);
    expect(hero.pos.y).toBeGreaterThan(1);
    expect(ally.pos).toEqual({ x: 11, y: 1 });
  });

  it('never swaps with a creature outside the party: it waits, then gives up on the goal', () => {
    const state = createRun({ party: [HERO], floorText: BENT_CORRIDOR }, 1);
    const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const monster = addEntity(state, {
      def: 'monster.test',
      floor: 'd1',
      pos: { x: 5, y: 1 },
      // Neutral, so the hero doesn't fight it (a hostile one would be attacked instead).
      actor: { energy: 0, hp: 5, mp: 0, faction: 'neutral' },
      stats: newStatsPart({ hp: 5 }),
    });
    const events = run(state, 30);
    expect(ofType(events, 'swapped')).toEqual([]);
    expect(ofType(events, 'stuck')).toHaveLength(1);
    expect(monster.pos).toEqual({ x: 5, y: 1 });
    expect(hero.pos.x).toBeLessThan(5);
    expect(validateAction(state, hero, { id: 'swap', dir: { x: 1, y: 0 } })).not.toBeNull();
  });

  it('validates the swap action: party members only, and only where both could step', () => {
    const { state, hero, ally } = setup(['#####', '#@@.#', '#####']);
    const east = { x: 1, y: 0 };
    expect(isStep(east)).toBe(true);
    expect(validateAction(state, hero, { id: 'swap', dir: east })).toBeNull();
    expect(validateAction(state, ally, { id: 'swap', dir: east })).toBe('There is nobody there to swap places with');
    expect(validateAction(state, hero, { id: 'swap', dir: { x: 0, y: 1 } })).toBe('A wall is in the way');

    ally.actor.faction = 'neutral';
    expect(validateAction(state, hero, { id: 'swap', dir: east })).toMatch(/not in the party/);
  });

  it('leaves alone a member busy heading somewhere else', () => {
    const { state, hero, ally } = setup(['#####', '#@@.#', '#####']);
    const ctx = { state, actor: hero };
    expect(willingToSwap(ctx, ally)).toBe(true); // no decision yet
    ally.ai.memory.intent = { rule: { set: 'baseline', index: 1 }, action: 'act.explore', detail: 'Explore' };
    expect(willingToSwap(ctx, ally)).toBe(false);
    ally.ai.memory.waitingFor = hero.id;
    expect(willingToSwap(ctx, ally)).toBe(true);
    ally.ai.memory.waitingFor = null;
    ally.ai.memory.intent = { rule: { set: 'baseline', index: 2 }, action: 'act.wait', detail: 'Wait' };
    expect(willingToSwap(ctx, ally)).toBe(true);
  });

  it('carries on identically after a save and load mid-passage', () => {
    const { state, ally } = setup(BENT_CORRIDOR);
    ally.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.test_walk_to', params: { x: 1, y: 1 } }, enabled: true }];
    delete ally.ai.tactics;
    run(state, 4);
    const copy = deserialize(serialize(state));
    expect(run(copy, 30)).toEqual(run(state, 30));
  });
});

describe('no walk squeezes past an ally onto a hazard (ETH-470)', () => {
  const VENT_CORRIDOR = ['##############', '#@....^......#', '##############'];

  function revealAll(state: RunState): void {
    const terrain = getFloor(state, 'd1').terrain.cells;
    const memory = getMemory(state, 'd1').terrain.cells;
    for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  }

  it('does not trade an undecided ally onto a fire vent when rushing a caster', () => {
    const state = createRun(
      {
        party: [
          { name: 'Tank', classId: NEUTRAL_REAVER, raceId: 'race.human', tactics: { role: 'tactic.tank' } },
          { name: 'Ann', classId: NEUTRAL_REAVER, raceId: 'race.human', tactics: { role: 'tactic.tank' } },
        ],
        floorText: VENT_CORRIDOR,
        depth: 1,
        monsters: false,
      },
      1,
    );
    revealAll(state);
    const [tank, ann] = state.party.map((id) => getEntity(state, id as EntityId) as AiActor) as [AiActor, AiActor];
    moveEntity(state, tank.id, 'd1', { x: 6, y: 1 });
    moveEntity(state, ann.id, 'd1', { x: 7, y: 1 });
    spawnMonster(state, 'monster.bone_gnawer', 'd1', { x: 8, y: 1 });
    spawnMonster(state, 'monster.tarn_spitter', 'd1', { x: 10, y: 1 });
    expect(ann.ai.memory.intent).toBeNull();

    const choice = chooseRule({ state, actor: tank });
    expect(choice?.request.id).not.toBe('swap');
    // The Tank steps off the vent to dry ground instead of trading Ann onto it.
    expect(choice).toMatchObject({ action: 'act.leave_vent', request: { id: 'move', dir: { x: -1, y: 0 } } });
  });

  it('does not squeeze past an idle ally onto a fire vent or known trap', () => {
    const straight = ['########', '#@....@#', '########'];
    const walkEast = (state: RunState, hero: AiActor) => {
      const paths = aiPathGrid({ state, actor: hero });
      return followMap({ state, actor: hero }, paths, buildGoalMap(paths, [{ x: 6, y: 1 }]), 'heading east');
    };

    // Fire vent under actor.
    const vented = setup(['########', '#@.^..@#', '########']);
    revealAll(vented.state);
    moveEntity(vented.state, vented.hero.id, 'd1', { x: 3, y: 1 });
    moveEntity(vented.state, vented.ally.id, 'd1', { x: 4, y: 1 });
    expect(walkEast(vented.state, vented.hero)?.request.id).toBe('wait');

    // Known armed trap under actor, and under ally.
    const trappedFrom = setup(straight);
    revealAll(trappedFrom.state);
    moveEntity(trappedFrom.state, trappedFrom.hero.id, 'd1', { x: 3, y: 1 });
    moveEntity(trappedFrom.state, trappedFrom.ally.id, 'd1', { x: 4, y: 1 });
    rememberTrap(trappedFrom.state, 'd1', revealTrap(trappedFrom.state, 'd1', { def: 'trap.dart_slit', pos: { x: 3, y: 1 } }, false));
    expect(walkEast(trappedFrom.state, trappedFrom.hero)?.request.id).toBe('wait');

    const trappedTo = setup(straight);
    revealAll(trappedTo.state);
    moveEntity(trappedTo.state, trappedTo.hero.id, 'd1', { x: 3, y: 1 });
    moveEntity(trappedTo.state, trappedTo.ally.id, 'd1', { x: 4, y: 1 });
    rememberTrap(trappedTo.state, 'd1', revealTrap(trappedTo.state, 'd1', { def: 'trap.dart_slit', pos: { x: 4, y: 1 } }, false));
    expect(walkEast(trappedTo.state, trappedTo.hero)?.request.id).toBe('wait');

    // A damaging ground zone does not stop the trade: a member standing in one still gets out past an ally.
    for (const zoneX of [3, 4]) {
      const zoned = setup(straight);
      revealAll(zoned.state);
      moveEntity(zoned.state, zoned.hero.id, 'd1', { x: 3, y: 1 });
      moveEntity(zoned.state, zoned.ally.id, 'd1', { x: 4, y: 1 });
      const foe = spawnMonster(zoned.state, 'monster.bone_gnawer', 'd1', { x: 6, y: 1 });
      createGroundZone(
        zoned.state,
        { floor: 'd1', pos: { x: zoneX, y: 1 }, radius: 0, turns: 20, name: 'Pyre Fire', source: 'ability.test_fire', faction: 'monster', owner: foe.id, affects: 'foes', effects: [{ kind: 'damage', amount: 2 }] },
        () => undefined,
      );
      expect(walkEast(zoned.state, zoned.hero)?.request.id, `zone at x=${zoneX}`).toBe('swap');
    }
  });

  it.each([
    ['at the meeting point (x=6)', '#@....^.....@....##'],
    ['at the meeting point (x=7)', '#@.....^....@....##'],
    ['before the meeting point (x=5)', '#@...^......@....##'],
    ['across two vents (x=6..7)', '#@....^^....@....##'],
  ])('two members meeting in a corridor with a vent %s still pass without getting stuck', (_, row) => {
    const map = [BENT_CORRIDOR[0] as string, row, ...BENT_CORRIDOR.slice(2)];
    const { state, hero, ally } = setup(map);
    ally.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.test_walk_to', params: { x: 1, y: 1 } }, enabled: true }];
    delete ally.ai.tactics;

    let passed = false;
    const events: SimEvent[] = [];
    for (let i = 0; i < 60; i++) {
      events.push(...step(state, []));
      if (hero.pos.y === 1 && ally.pos.y === 1 && hero.pos.x > ally.pos.x) passed = true;
    }

    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'actionFailed')).toEqual([]);
    expect(passed).toBe(true);
    expect(ally.pos).toEqual({ x: 1, y: 1 });
    expect(hero.pos.y).toBeGreaterThan(1);
  });

  it('never swaps a low-HP ally onto a fire vent that would kill it', () => {
    const map = [BENT_CORRIDOR[0] as string, '#@....^.....@....##', ...BENT_CORRIDOR.slice(2)];
    const { state, hero, ally } = setup(map);
    revealAll(state);
    moveEntity(state, hero.id, 'd1', { x: 5, y: 1 });
    moveEntity(state, ally.id, 'd1', { x: 6, y: 1 });
    // Hero is waiting on Ally to head east, but 4 HP would die to the fire vent's burn.
    hero.actor.hp = 4;
    hero.ai.memory.waitingFor = ally.id;
    hero.ai.memory.intent = { rule: { set: 'baseline', index: 0 }, action: 'act.explore', detail: '', goal: { x: 16, y: 5 } };
    const paths = aiPathGrid({ state, actor: ally });
    const choice = followMap({ state, actor: ally }, paths, buildGoalMap(paths, [{ x: 1, y: 1 }]), 'walking west');
    expect(choice?.request.id).toBe('wait');
  });
});

describe('walks over whole runs with an ally beyond a fire vent (ETH-470)', () => {
  /** A straight corridor, 28 tiles long inside, with a vent at each given column. */
  const corridor = (vents: readonly number[]) => {
    const row = Array.from({ length: 30 }, (_, x) => (x === 0 || x === 29 ? '#' : x === 1 ? '@' : x === 2 ? '@' : vents.includes(x) ? '^' : '.'));
    return ['#'.repeat(30), row.join(''), '#'.repeat(30)];
  };
  const idle = { condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true };
  const walkTo = (x: number) => ({ condition: { id: 'cond.always' }, action: { id: 'act.test_walk_to', params: { x, y: 1 } }, enabled: true });

  function place(vents: readonly number[], heroX: number, allyX: number, reveal = false): { state: RunState; hero: AiActor; ally: AiActor } {
    const { state, hero, ally } = setup(corridor(vents));
    for (const m of [hero, ally]) {
      delete m.ai.tactics;
      m.ai.rules = [];
    }
    // Out of the way first, so neither placement lands on the other.
    moveEntity(state, hero.id, 'd1', { x: 27, y: 1 });
    moveEntity(state, ally.id, 'd1', { x: 28, y: 1 });
    moveEntity(state, hero.id, 'd1', { x: heroX, y: 1 });
    moveEntity(state, ally.id, 'd1', { x: allyX, y: 1 });
    if (reveal) {
      // A walk to a far goal needs the ground known; an explorer needs it unknown.
      const terrain = getFloor(state, 'd1').terrain.cells;
      const memory = getMemory(state, 'd1').terrain.cells;
      for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
    }
    perceiveParty(state);
    return { state, hero, ally };
  }

  const burnsOf = (events: SimEvent[], actor: AiActor) => ofType(events, 'ventScorched').filter((e) => e.actor === actor.id).length;

  it.each([
    ['just past the vent', [5], 6, 4],
    ['past two vents in a row', [5, 6], 7, 4],
    // Held up between two vents it would give up and burn on the way back, so it stops short of the first.
    ['on the dry tile between two vents', [7, 9], 8, 6],
    ['between the second and third of three vents', [7, 9, 11], 10, 6],
  ])('waits on dry ground behind an idle ally %s, without losing HP', (_, vents, allyX, stopsAt) => {
    const { state, hero, ally } = place(vents, 2, allyX);
    ally.ai.rules = [idle];
    const hp = hero.actor.hp;

    const events: SimEvent[] = [];
    let waiting: string | undefined;
    for (let i = 0; i < 90; i++) {
      events.push(...step(state, []));
      expect(hero.actor.hp).toBe(hp);
      if (hero.ai.memory.waitingFor === ally.id) {
        waiting = hero.ai.memory.intent?.detail;
        expect(hero.pos).toEqual({ x: stopsAt, y: 1 });
      }
    }

    expect(waiting).toContain('waiting short of the fire vent for Isolde to move on');
    expect(burnsOf(events, hero)).toBe(0);
    // The wait runs into the ordinary stuck limit: the goal is dropped for a while and then tried again.
    expect(ofType(events, 'stuck')).toHaveLength(3);
    expect(ofType(events, 'swapped')).toEqual([]);
    expect(ally.pos).toEqual({ x: allyX, y: 1 });
    expect(hero.pos.x).toBeLessThanOrEqual(stopsAt);
  });

  it('waits on dry ground behind an ally that starts on the vent, which steps off it', () => {
    const { state, hero, ally } = place([5], 2, 5);
    ally.ai.rules = [idle];
    const hp = hero.actor.hp;
    const events = run(state, 90);

    expect(burnsOf(events, hero)).toBe(0);
    expect(burnsOf(events, ally)).toBe(1);
    expect(hero.actor.hp).toBe(hp);
    expect(ofType(events, 'stuck')).toHaveLength(3);
    expect(ofType(events, 'swapped')).toEqual([]);
    expect(ally.pos).toEqual({ x: 6, y: 1 });
    expect(hero.pos.x).toBeLessThan(5);
  });

  it.each([
    ['one vent', [5], 4, 6],
    ['two vents in a row', [5, 6], 4, 7],
    ['two vents a dry tile apart', [5, 7], 4, 8],
  ])('two members meeting head-on across %s pass, though neither has decided yet', (_, vents, heroX, allyX) => {
    const { state, hero, ally } = place(vents, heroX, allyX, true);
    hero.ai.rules = [walkTo(28)];
    ally.ai.rules = [walkTo(1)];

    const events: SimEvent[] = [];
    let passed = false;
    for (let i = 0; i < 40; i++) {
      events.push(...step(state, []));
      if (hero.pos.x > ally.pos.x) passed = true;
    }

    expect(passed).toBe(true);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(hero.actor.hp).toBeGreaterThan(20);
    expect(ally.actor.hp).toBeGreaterThan(20);
    expect([hero.pos, ally.pos]).toEqual([{ x: 28, y: 1 }, { x: 1, y: 1 }]);
  });

  it('does not wait for an ally that is walking on ahead', () => {
    const { state, hero, ally } = place([8, 10], 6, 9, true);
    hero.ai.rules = [walkTo(27)];
    ally.ai.rules = [walkTo(28)];

    const events: SimEvent[] = [];
    for (let i = 0; i < 30; i++) events.push(...step(state, []));

    expect(ofType(events, 'stuck')).toEqual([]);
    // At most the first decision, before the ally ahead has made one.
    expect(ofType(events, 'ruleFired').filter((e) => e.detail.includes('waiting short of the fire vent')).length).toBeLessThanOrEqual(1);
    expect([hero.pos, ally.pos]).toEqual([{ x: 27, y: 1 }, { x: 28, y: 1 }]);
  });

  it('lets a member trapped in a burning zone out of a dead end past an idle ally', () => {
    const { state, hero, ally } = setup(['##########', '#.@@.....#', '##########']);
    for (const m of [hero, ally]) delete m.ai.tactics;
    hero.ai.rules = [];
    ally.ai.rules = [idle];
    moveEntity(state, hero.id, 'd1', { x: 7, y: 1 });
    moveEntity(state, ally.id, 'd1', { x: 2, y: 1 });
    moveEntity(state, hero.id, 'd1', { x: 1, y: 1 });
    const foe = spawnMonster(state, 'monster.bone_gnawer', 'd1', { x: 8, y: 1 }) as AiActor;
    foe.ai.rules = [];
    foe.actor.faction = 'neutral';
    createGroundZone(
      state,
      { floor: 'd1', pos: { x: 1, y: 1 }, radius: 0, turns: 20, name: 'Pyre Fire', source: 'ability.test_fire', faction: 'monster', owner: foe.id, affects: 'foes', effects: [{ kind: 'damage', amount: 2 }] },
      () => undefined,
    );
    perceiveParty(state);
    const hp = hero.actor.hp;

    const events = run(state, 16);

    expect(ofType(events, 'swapped')).toMatchObject([{ actor: hero.id, other: ally.id }]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(hero.actor.hp).toBeGreaterThanOrEqual(hp);
    expect([hero.pos, ally.pos]).toEqual([{ x: 2, y: 1 }, { x: 1, y: 1 }]);
  });
});
