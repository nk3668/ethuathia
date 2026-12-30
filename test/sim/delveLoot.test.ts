/**
 * Delve and wanted loot near the way down (ETH-389): a threat coming in and out of view used to turn the adventurer back
 * and forth between an item and the stairs. Delve now picks up loot within its detour before heading down; Reckless,
 * which shares the stairs condition, still walks past it.
 */
import { describe, expect, it } from 'vitest';
import { STANCE_DELVE, STANCE_RECKLESS } from '../../src/content';
import {
  BASELINE_RULES,
  checkInvariants,
  clampVitals,
  createRun,
  deserialize,
  DROP_TURNS,
  getEntity,
  getFloor,
  getMemory,
  itemsAt,
  moveEntity,
  perceiveParty,
  placeItem,
  serialize,
  spawnMonster,
  step,
} from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const POTION = 'item.mending_draught';
const W = 30;
const wall = '#'.repeat(W);
const water = `#${'~'.repeat(W - 2)}#`;
const open = (cells: string): string => `#${cells}${'.'.repeat(W - 2 - cells.length)}#`;
const STAIRS_X = 3;
const START_X = 10;
// The way up and down at the west end. South of the hall, across deep water, a dry spot (for a threat that can be seen
// but not reached, or an item that can't be walked to), and a sealed cell that hides what is in it.
const ISLAND = { x: 6, y: 4 };
const CELL = { x: 1, y: 7 };
const FLOOR = [
  wall,
  open(`<.>${'.'.repeat(START_X - 4)}@`),
  open(''),
  water,
  `#${'~'.repeat(ISLAND.x - 1)}.${'~'.repeat(W - ISLAND.x - 2)}#`,
  water,
  wall,
  `#.${'#'.repeat(W - 2)}`,
  wall,
];
const BELOW = ['#####', '#<..#', '#####'];

function setup(stance: string): { state: RunState; hero: AiActor } {
  const state = createRun({ party: [HERO], tactics: { stance }, depth: 2, floorTexts: [FLOOR, BELOW], monsters: false }, 7);
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  Reflect.deleteProperty(hero, 'inventory');
  clampVitals(state, hero);
  return { state, hero };
}

/** Lays a draught at `x`, `y` and lets the party see it. */
function lay(state: RunState, x: number, y = 1): void {
  placeItem(state, 'd1', { x, y }, { def: POTION, qty: 1 });
  perceiveParty(state);
}

const there = (state: RunState, x: number, y = 1): boolean => itemsAt(state, 'd1', { x, y }).length > 0;

interface Trip {
  events: SimEvent[];
  /** The column the adventurer stood in after each step, on the first floor. */
  xs: number[];
}

/** Steps until the adventurer has gone down (or 80 steps); `each` runs before every step. */
function descend(state: RunState, hero: AiActor, each?: () => void): Trip {
  const events: SimEvent[] = [];
  const xs = [hero.pos.x];
  for (let i = 0; i < 80 && hero.floor === 'd1'; i++) {
    each?.();
    events.push(...step(state, []));
    if (hero.floor === 'd1') xs.push(hero.pos.x);
    expect(checkInvariants(state)).toEqual([]);
  }
  return { events, xs };
}

const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const actions = (events: SimEvent[]): string[] => ofType(events, 'ruleFired').map((e) => e.action);

/** How many times the walk changed direction. */
function turnsBack(xs: number[]): number {
  const moves = xs.slice(1).map((x, i) => Math.sign(x - (xs[i] as number))).filter((d) => d !== 0);
  return moves.filter((d, i) => i > 0 && d !== moves[i - 1]).length;
}

describe('Delve and loot near the way down (ETH-389)', () => {
  it('takes the item and then goes down, with a threat coming in and out of view beside it', () => {
    const { state, hero } = setup(STANCE_DELVE.id);
    const item = START_X + 3;
    lay(state, item);
    const threat = spawnMonster(state, 'monster.pit_badger', 'd1', CELL) as AiActor;
    threat.ai.rules = [];
    // In sight whenever the adventurer is west of where it started, out of sight from there on.
    const flicker = (): void => {
      const to = hero.pos.x < START_X && there(state, item) ? ISLAND : CELL;
      if (threat.pos.x !== to.x || threat.pos.y !== to.y) moveEntity(state, threat.id, 'd1', to);
    };

    const { events, xs } = descend(state, hero, flicker);

    expect(hero.floor).toBe('d2');
    expect(there(state, item)).toBe(false);
    // East to the item, then west to the stairs: one turn, no going back and forth.
    expect(turnsBack(xs)).toBeLessThanOrEqual(1);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(actions(events)[0]).toBe('act.pick_up');
  });

  it('picks up a wanted item within its 4 steps before heading down, and leaves one farther off', () => {
    const { state, hero } = setup(STANCE_DELVE.id);
    const near = START_X + 4;
    const far = START_X + 10;
    lay(state, near);
    lay(state, far);

    const { events } = descend(state, hero);

    expect(hero.floor).toBe('d2');
    expect(there(state, near)).toBe(false);
    expect(there(state, far)).toBe(true);
    expect(ofType(events, 'pickedUp')).toHaveLength(1);
  });

  it('takes an item underfoot before heading down', () => {
    const { state, hero } = setup(STANCE_DELVE.id);
    lay(state, START_X);

    const { events } = descend(state, hero);

    expect(actions(events)[0]).toBe('act.pick_up');
    expect(there(state, START_X)).toBe(false);
    expect(hero.floor).toBe('d2');
  });

  it('is not held by an item it can’t reach', () => {
    const { state, hero } = setup(STANCE_DELVE.id);
    lay(state, ISLAND.x, ISLAND.y);

    const { events, xs } = descend(state, hero);

    expect(hero.floor).toBe('d2');
    expect(there(state, ISLAND.x, ISLAND.y)).toBe(true);
    expect(actions(events)[0]).toBe('act.descend');
    expect(turnsBack(xs)).toBe(0);
  });

  it('heads down once stuck detection has dropped the walk to the item', () => {
    const { state, hero } = setup(STANCE_DELVE.id);
    const item = START_X + 3;
    lay(state, item);
    const index = BASELINE_RULES.findIndex((r) => r.action.id === 'act.pick_up');
    hero.ai.memory.dropped = {
      rule: { set: 'baseline', index },
      action: 'act.pick_up',
      floor: 'd1',
      pos: { ...hero.pos },
      since: state.turn,
      until: state.turn + DROP_TURNS,
    };

    const { events, xs } = descend(state, hero);

    expect(hero.floor).toBe('d2');
    expect(there(state, item)).toBe(true);
    expect(actions(events)[0]).toBe('act.descend');
    expect(xs.at(-1)).toBeLessThanOrEqual(STAIRS_X + 1);
    expect(turnsBack(xs)).toBe(0);
  });

  it('leaves Reckless walking past the same item', () => {
    const { state, hero } = setup(STANCE_RECKLESS.id);
    const near = START_X + 4;
    lay(state, near);

    const { events, xs } = descend(state, hero);

    expect(hero.floor).toBe('d2');
    expect(there(state, near)).toBe(true);
    expect(actions(events)[0]).toBe('act.descend');
    expect(turnsBack(xs)).toBe(0);
  });

  it('plays a saved run whose Delve rows were stored before this change', () => {
    const { state, hero } = setup(STANCE_DELVE.id);
    const item = START_X + 3;
    lay(state, item);
    // The rows exactly as saves hold them from before ETH-389: the stance reads its new setting from the content.
    const row = (action: string) => ({
      condition: { id: 'cond.delve_ready', params: { percent: 25 } },
      action: { id: action },
      enabled: true,
      option: 'tactic.delve',
    });
    expect(hero.ai.rules.filter((r) => r.option === 'tactic.delve')).toEqual([row('act.descend'), row('act.gather')]);
    const loaded = deserialize(serialize(state));
    expect(checkInvariants(loaded)).toEqual([]);

    const again = getEntity(loaded, hero.id) as AiActor;
    descend(loaded, again);

    expect(again.floor).toBe('d2');
    expect(there(loaded, item)).toBe(false);
  });
});
