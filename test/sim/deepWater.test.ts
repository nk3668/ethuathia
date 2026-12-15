/**
 * Deep water (ETH-249): the terrain, its double step cost, the swimmer tag, goal-map and flee
 * costs, sight, placement and the log line. Hand-built floors drawn with `~`, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { defineMonster, MONSTERS, TERRAIN } from '../../src/content';
import {
  buildFleeMap,
  buildGoalMap,
  buildThreatFleeMap,
  checkInvariants,
  chooseRule,
  CORE_ACTIONS,
  createRun,
  explored,
  floorPathGrid,
  planToText,
  getEntity,
  getFloor,
  getMemory,
  isSwimmer,
  isWalkable,
  memoryPathGrid,
  parseFloorText,
  pathAlong,
  placeItem,
  performAction,
  spawnMonster,
  step,
  stepBlocker,
  stepCost,
  STEP_COST,
  Terrain,
  TERRAIN_IDS,
  UNREACHABLE,
  WADE_COST,
  WATER_PATH_COST,
  validateAction,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { pathGridFor } from '../../src/sim/combat/rules';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { logLines } from '../../src/ui/shell/text';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const E = { x: 1, y: 0 };

/** A test-only swimmer: the gloam rat with the tag (ETH-314 adds the real ones). */
const EEL = defineMonster({ ...MONSTERS.get('monster.gloam_rat'), id: 'monster.test_eel', name: 'Test eel', tags: ['beast', 'swimmer'] });

function setup(floorText: string[], seed = 1): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], floorText, monsters: false }, seed);
  return { state, hero: getEntity(state, state.party[0] as EntityId) as ActorEntity };
}

/** The party knows the whole floor, so its memory grid matches the real one. */
function knowAll(state: RunState): void {
  const memory = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
}

function cost(state: RunState, actor: ActorEntity, request: Parameters<typeof performAction>[2]): number {
  return performAction(state, actor, request, () => undefined);
}

describe('the terrain', () => {
  it('has code 2, a glyph, a description and walkability', () => {
    expect(Terrain.DeepWater).toBe(2);
    expect(TERRAIN_IDS[2]).toBe('terrain.deep_water');
    const def = TERRAIN.get('terrain.deep_water');
    expect(def.glyph).toEqual({ ch: '≈', color: '#2f6fb0' });
    expect(def.description).toContain('twice as long');
    expect(isWalkable(Terrain.Floor)).toBe(true);
    expect(isWalkable(Terrain.DeepWater)).toBe(true);
    expect(isWalkable(Terrain.Wall)).toBe(false);
  });

  it('round-trips through floor text as ~', () => {
    const rows = ['#####', '#@~~#', '#.~.#', '#####'];
    const plan = parseFloorText(rows);
    expect(plan.terrain.get(2, 1)).toBe(Terrain.DeepWater);
    expect(planRows(rows)).toEqual(rows);
  });

  it('can be stepped into, and sight and shots cross it', () => {
    const { state, hero } = setup(['#####', '#@~.#', '#####']);
    expect(stepBlocker(state, 'd1', hero.pos, E)).toBeNull();
    expect(validateAction(state, hero, { id: 'move', dir: E })).toBeNull();
    // The far side of the water is seen from the near side: water doesn't block sight.
    step(state, []);
    const memory = getMemory(state, 'd1').terrain.cells;
    expect(memory[1 * 5 + 2]).toBe(Terrain.DeepWater + 1);
    expect(memory[1 * 5 + 3]).toBe(Terrain.Floor + 1);
  });

  it('counts toward the explored total', () => {
    const { state } = setup(['#####', '#@~~#', '#####']);
    expect(explored(state, 'd1').total).toBe(3);
  });
});

function planRows(rows: string[]): string[] {
  const plan = parseFloorText(rows);
  return planToText(plan);
}

/** Turns the hero needs to walk east to x = 7, optionally under a status that never runs out. */
function turnsFor(rows: string[], status?: string): number {
  const { state, hero } = setup(rows);
  if (status !== undefined) hero.stats?.statuses.push({ status, remaining: 9999, potency: 1 } as never);
  for (let guard = 0; hero.pos.x < 7 && guard < 400; guard++) {
    hero.actor.queued = { id: 'move', dir: E };
    step(state, []);
  }
  return state.turn;
}

describe('the step cost', () => {
  const MAP = ['########', '#@.~~..#', '########'];

  it('is unchanged on dry floor: a move onto floor still costs 100', () => {
    const { state, hero } = setup(MAP);
    expect(CORE_ACTIONS.move.cost).toBe(100);
    expect(stepCost(state, hero, E)).toBe(100);
    expect(cost(state, hero, { id: 'move', dir: E })).toBe(100);
  });

  it('doubles into water, stays doubled between water tiles and drops back leaving it', () => {
    const { state, hero } = setup(MAP);
    cost(state, hero, { id: 'move', dir: E });
    expect(cost(state, hero, { id: 'move', dir: E })).toBe(WADE_COST);
    expect(hero.pos).toEqual({ x: 3, y: 1 });
    expect(cost(state, hero, { id: 'move', dir: E })).toBe(WADE_COST);
    expect(cost(state, hero, { id: 'move', dir: E })).toBe(100);
  });

  it('costs a possessed bump the same as the move it comes to', () => {
    const { state, hero } = setup(MAP);
    hero.pos = { x: 2, y: 1 };
    expect(cost(state, hero, { id: 'bump', dir: E })).toBe(WADE_COST);
    expect(cost(state, hero, { id: 'bump', dir: E })).toBe(WADE_COST);
    expect(cost(state, hero, { id: 'bump', dir: { x: -1, y: 0 } })).toBe(WADE_COST);
    expect(cost(state, hero, { id: 'bump', dir: { x: -1, y: 0 } })).toBe(100);
    expect(hero.pos).toEqual({ x: 2, y: 1 });
  });

  it('is free for a swimmer', () => {
    const { state } = setup(MAP);
    const eel = spawnMonster(state, EEL.id, 'd1', { x: 2, y: 1 }) as ActorEntity;
    expect(isSwimmer(eel)).toBe(true);
    expect(cost(state, eel, { id: 'move', dir: E })).toBe(100);
  });

  it('makes wading take twice as many turns in the real scheduler', () => {
    const dry = turnsFor(['#########', '#@......#', '#########']);
    const wet = turnsFor(['#########', '#@~~~~~~#', '#########']);
    // All six steps (x = 2 to 7) enter water. The walk starts with 100 energy banked, so the first step
    // waits for nothing and the wet walk is a little under twice the dry one (about 11 against 6).
    expect(dry).toBeGreaterThan(0);
    expect(wet).toBeGreaterThanOrEqual(dry * 1.7);
    expect(wet).toBeLessThanOrEqual(dry * 2);
  });

  it('keeps a wade at twice a dry step for a hasted and a slowed actor too', () => {
    const dryRows = ['#########', '#@......#', '#########'];
    const wetRows = ['#########', '#@~~~~~~#', '#########'];
    for (const status of ['status.hasted', 'status.chilled']) {
      const dry = turnsFor(dryRows, status);
      const wet = turnsFor(wetRows, status);
      expect(dry, status).toBeGreaterThan(0);
      expect(wet, status).toBeGreaterThanOrEqual(dry * 1.7);
      expect(wet, status).toBeLessThanOrEqual(dry * 2);
    }
    const plain = turnsFor(dryRows);
    expect(turnsFor(dryRows, 'status.hasted')).toBeLessThan(plain);
    expect(turnsFor(dryRows, 'status.chilled')).toBeGreaterThan(plain);
  });

  it('turns the first wade into one waded event, and none for a swimmer or a dry step', () => {
    const { state, hero } = setup(MAP);
    const events: SimEvent[] = [];
    const emit = (e: Omit<SimEvent, 'turn'>) => events.push({ ...e, turn: 0 } as SimEvent);
    performAction(state, hero, { id: 'move', dir: E }, emit);
    expect(events.filter((e) => e.type === 'waded')).toHaveLength(0);
    performAction(state, hero, { id: 'move', dir: E }, emit);
    performAction(state, hero, { id: 'move', dir: E }, emit);
    const waded = events.filter((e) => e.type === 'waded');
    expect(waded).toHaveLength(1);
    const eel = spawnMonster(state, EEL.id, 'd1', { x: 5, y: 1 }) as ActorEntity;
    const before = events.length;
    performAction(state, eel, { id: 'move', dir: { x: -1, y: 0 } }, emit);
    expect(events.slice(before).filter((e) => e.type === 'waded')).toHaveLength(0);
  });

  it('reads as one discovery line in the log', () => {
    const event = { type: 'waded', actor: 1, floor: 'd1', pos: { x: 3, y: 1 }, turn: 0 } as SimEvent;
    const [line] = logLines([{ seq: 0, event }], () => 'Mira');
    expect(line?.text).toBe('Mira wades into deep water. Each step takes twice as long.');
    expect(line?.category).toBe('discovery');
  });
});

describe('goal maps', () => {
  // A hall split in two: a dry corridor along the top, water through the middle row.
  const HALL = ['#########', '#@......#', '#~~~~~~~#', '#.......#', '#########'];

  it('charge 3 for water on the real floor and on the remembered one, and 1 for a swimmer', () => {
    const { state } = setup(HALL);
    knowAll(state);
    const i = 2 * 9 + 3;
    expect(floorPathGrid(state, 'd1').cost[i]).toBe(WATER_PATH_COST);
    expect(memoryPathGrid(state, 'd1').cost[i]).toBe(WATER_PATH_COST);
    expect(floorPathGrid(state, 'd1', { swimmer: true }).cost[i]).toBe(STEP_COST);
    expect(memoryPathGrid(state, 'd1', { swimmer: true }).cost[i]).toBe(STEP_COST);
    expect(WATER_PATH_COST).toBe(3);
  });

  it('prefer a dry detour up to 2 steps longer and wade beyond that', () => {
    // Water in a 1-wide corridor row with a dry bypass of length L: wade cost 3 vs bypass.
    const near = setup(['#######', '#@~..>#', '#.....#', '#######']);
    // Direct: 1 water tile (3) + 3 dry; bypass along row 2 is the same length as the direct path, so dry wins.
    const direct = buildGoalMap(floorPathGrid(near.state, 'd1'), [{ x: 5, y: 1 }]);
    expect(direct.get(1, 1)).toBe(4);
    const far = setup(['#########', '#@~.....#', '#.......#', '#########']);
    const map = buildGoalMap(floorPathGrid(far.state, 'd1'), [{ x: 7, y: 1 }]);
    // Going around costs 6 (diagonal down, along, diagonal up); wading costs 3 + 5.
    expect(map.get(1, 1)).toBe(6);
  });

  it('wade when the dry way is much longer', () => {
    const { state } = setup(['#####', '#@~.#', '#.#.#', '#.#.#', '#.#.#', '#...#', '#####']);
    const map = buildGoalMap(floorPathGrid(state, 'd1'), [{ x: 3, y: 1 }]);
    // Wading is 3 + 1 = 4 (the far tile); the dry loop is 7 steps.
    expect(map.get(1, 1)).toBe(4);
  });

  it('give a swimmer the plain distance', () => {
    const { state } = setup(['#####', '#@~.#', '#.#.#', '#.#.#', '#.#.#', '#...#', '#####']);
    const map = buildGoalMap(floorPathGrid(state, 'd1', { swimmer: true }), [{ x: 3, y: 1 }]);
    expect(map.get(1, 1)).toBe(2);
  });

  it('never treat water as a wall for fleeing: the flee map is finite on both sides', () => {
    const { state } = setup(HALL);
    const paths = floorPathGrid(state, 'd1');
    const flee = buildThreatFleeMap(paths, [{ x: 1, y: 1 }]);
    for (const [x, y] of [[1, 1], [4, 2], [7, 3]] as const) expect(flee.get(x, y)).not.toBe(UNREACHABLE);
    expect(flee.get(7, 1)).not.toBe(UNREACHABLE);
    expect(flee.get(7, 3)).toBeLessThan(flee.get(1, 3) as number);
  });

  it('keeps a flee path on dry ground when a dry escape is as good (no pull into the water)', () => {
    const { state } = setup(HALL);
    const paths = floorPathGrid(state, 'd1');
    const flee = buildThreatFleeMap(paths, [{ x: 1, y: 1 }]);
    const path = pathAlong(paths, flee, { x: 2, y: 1 });
    expect(path.length).toBeGreaterThan(0);
    for (const p of path) expect(getFloor(state, 'd1').terrain.cells[p.y * 9 + p.x], `(${p.x}, ${p.y})`).toBe(Terrain.Floor);
    expect(path.at(-1)).toEqual({ x: 7, y: 1 });
  });

  it('measures the threat distance as plain steps: a dry grid is unchanged, a wet one ignores the wade price', () => {
    const dry = setup(['#####', '#@..#', '#####']);
    const dp = floorPathGrid(dry.state, 'd1');
    expect(buildThreatFleeMap(dp, [{ x: 1, y: 1 }]).cells).toEqual(buildFleeMap(dp, buildGoalMap(dp, [{ x: 1, y: 1 }])).cells);
    const wet = setup(['#####', '#@~.#', '#####']);
    const wp = floorPathGrid(wet.state, 'd1');
    expect(buildGoalMap(wp, [{ x: 1, y: 1 }]).get(3, 1)).toBe(4);
    // Plain steps: (3, 1) is 2 away, so the seed is round(2 * -1.2), relaxed over the real cost.
    expect(buildThreatFleeMap(wp, [{ x: 1, y: 1 }]).get(3, 1)).toBe(-2);
  });
});

describe('fleeing', () => {
  const still = (state: RunState, def: string, x: number, y: number): ActorEntity => {
    const m = spawnMonster(state, def, 'd1', { x, y }) as AiActor;
    m.ai.rules = [];
    delete m.ai.tactics;
    return m;
  };
  const wounded = (rows: string[], threat: { x: number; y: number }) => {
    const { state, hero } = setup(rows);
    knowAll(state);
    still(state, 'monster.pit_badger', threat.x, threat.y);
    hero.actor.hp = Math.max(1, Math.round(hero.actor.hp * 0.2));
    return chooseRule({ state, actor: hero as AiActor });
  };

  it('picks the dry corridor over an equally long run through deep water', () => {
    const choice = wounded(['##########', '#.....#..#', '######@..#', '#.~~~.#..#', '##########'], { x: 7, y: 2 });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.request).toMatchObject({ id: 'flee', dir: { x: -1, y: -1 } });
  });

  it('still wades when there is no dry way out', () => {
    const choice = wounded(['##########', '#.~~~~@..#', '##########'], { x: 8, y: 1 });
    expect(choice?.action).toBe('act.flee');
    expect(choice?.request).toMatchObject({ id: 'flee', dir: { x: -1, y: 0 } });
  });
});

describe('monsters', () => {
  const POOL =['############', '#@~~~~~~~..#', '############'];

  it('without the tag can still chase into water', () => {
    const { state, hero } = setup(POOL);
    delete (hero as { ai?: unknown }).ai;
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 9, y: 1 }) as ActorEntity;
    rat.monster = { ...(rat.monster as NonNullable<ActorEntity['monster']>), sighted: true };
    let entered = false;
    for (let i = 0; i < 60 && !entered; i++) {
      step(state, []);
      if (rat.pos.x <= 7 && getFloor(state, 'd1').terrain.cells[rat.pos.y * 12 + rat.pos.x] === Terrain.DeepWater) entered = true;
    }
    expect(entered).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('use the swimmer grid in their own pathing: a swimmer wades the shortcut, a walker takes the dry detour', () => {
    const rows = ['###########', '#@~~~~~~~.#', '#.#######.#', '#.........#', '###########'];
    const firstStep = (def: string): { x: number; y: number } => {
      const { state, hero } = setup(rows);
      delete (hero as { ai?: unknown }).ai;
      const m = spawnMonster(state, def, 'd1', { x: 9, y: 1 }) as ActorEntity;
      m.monster = { ...(m.monster as NonNullable<ActorEntity['monster']>), sighted: true };
      for (let i = 0; i < 60 && m.pos.x === 9 && m.pos.y === 1; i++) step(state, []);
      return { ...m.pos };
    };
    const { state } = setup(rows);
    const eel = spawnMonster(state, EEL.id, 'd1', { x: 9, y: 1 }) as ActorEntity;
    const rat = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 9, y: 3 }) as ActorEntity;
    const water = 1 * 11 + 5;
    expect(pathGridFor({ state, actor: eel as AiActor }).cost[water]).toBe(STEP_COST);
    expect(pathGridFor({ state, actor: rat as AiActor }).cost[water]).toBe(WATER_PATH_COST);
    expect(firstStep(EEL.id)).toEqual({ x: 8, y: 1 });
    expect(firstStep('monster.gloam_rat').y).toBeGreaterThan(1);
  });
});

describe('placement', () => {
  it('never puts a spawn on water, and the invariant flags a feature in it', () => {
    const rows = ['#########', '#@~~~~~.#', '#~~~~~~.#', '#########'];
    for (let seed = 1; seed <= 20; seed++) {
      const state = createRun({ party: [HERO], floorText: rows, depth: 1 }, seed);
      const terrain = getFloor(state, 'd1').terrain;
      for (const e of Object.values(state.entities)) {
        if (state.party.includes(e.id) || e.feature !== undefined) continue;
        expect(terrain.cells[e.pos.y * terrain.width + e.pos.x]).toBe(Terrain.Floor);
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    const { state } = setup(['#####', '#@.>#', '#####']);
    getFloor(state, 'd1').terrain.cells[1 * 5 + 3] = Terrain.DeepWater;
    expect(checkInvariants(state).join('\n')).toContain('lies in deep water');
  });

  it('lets items lie in water (a wader dies or drops there) and be picked up, and the AI fetches one', () => {
    const { state, hero } = setup(['########', '#@..~~.#', '########']);
    placeItem(state, 'd1', { x: 4, y: 1 }, { def: 'item.mending_draught', qty: 1 });
    expect(checkInvariants(state)).toEqual([]);
    // A player picks it up standing in the water.
    hero.pos = { x: 4, y: 1 };
    const events = step(state, [{ type: 'playerAction', actor: hero.id, action: { id: 'pickup' } }], { decide: waitDecide });
    expect(events.some((e) => e.type === 'pickedUp')).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('has the baseline AI wade to an item lying in water', () => {
    const { state } = setup(['#########', '#@..~~~.#', '#########']);
    knowAll(state);
    placeItem(state, 'd1', { x: 5, y: 1 }, { def: 'item.mending_draught', qty: 1 });
    const seen: string[] = [];
    for (let i = 0; i < 80 && !seen.includes('pickedUp'); i++) for (const e of step(state, [])) seen.push(e.type);
    expect(seen).toContain('pickedUp');
  });
});
