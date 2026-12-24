/**
 * ETH-407: a lone survivor stepped between an item and the stairs forever. Dead allies' bodies raised path costs, so the item was
 * in pickup range from one tile and out of it from the next; backing off then undid the floor net's walk. And (from ETH-327) an
 * item declined while standing on it is not walked to again. Hand-built floors and fixed seeds.
 */
import { describe, expect, it } from 'vitest';

import { ITEMS } from '../../src/content';
import {
  ACT_BACK_OFF,
  carryLimit,
  carryWeight,
  checkInvariants,
  clampVitals,
  createRun,
  deserialize,
  getEntity,
  getFloor,
  getMemory,
  itemsAt,
  moveEntity,
  perceiveParty,
  placeItem,
  serialize,
  step,
} from '../../src/sim';
import type { ActorEntity, AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import type { ItemEntity, KnownItem } from '../../src/sim/items/inventory';
import { declinedProblem } from '../../src/sim/ai/declined';
import { aiPathGrid, ALLY_OCCUPIED_COST } from '../../src/sim/ai/navigate';
import { explored } from '../../src/sim/perception';
import { pickUpTarget } from '../../src/sim/items/rules';
import { runKills } from '../../src/sim/run/trackers';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const ALLY = { name: 'Sela', classId: 'class.vanguard', raceId: 'race.human' };
const MAIL = 'item.riveted_mail';
const JERKIN = 'item.quilted_jerkin';
const THORNED = [{ id: 'enchant.thorned', level: 1 }];

const row = (cells: string) => ['#'.repeat(cells.length), cells, '#'.repeat(cells.length)];
const BELOW = row('#<.......#');

/** `mapped`: the whole floor's terrain is known, so nothing is left to explore on it. */
function setup(floor: string, party = [HERO], mapped = true, seed = 1): { state: RunState; hero: AiActor } {
  const state = createRun({ party, depth: 2, floorTexts: [row(floor), BELOW], monsters: false }, seed);
  const seen = getMemory(state, 'd1').terrain.cells;
  const terrain = getFloor(state, 'd1').terrain.cells;
  for (let i = 0; mapped && i < terrain.length; i++) seen[i] = (terrain[i] as number) + 1;
  const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
  Reflect.deleteProperty(hero, 'inventory');
  clampVitals(state, hero);
  perceiveParty(state);
  return { state, hero };
}

/** Kills the second party member and lays the body at `x`. */
function fallAt(state: RunState, x: number): ActorEntity {
  const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
  moveEntity(state, ally.id, 'd1', { x, y: 1 });
  ally.actor.hp = 0;
  return ally;
}

function run(state: RunState, steps: number, until: () => boolean = () => false): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < steps && !until(); i++) {
    events.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return events;
}

const acted = (events: SimEvent[], hero: ActorEntity) =>
  events.flatMap((e) => (e.type === 'ruleFired' && e.actor === hero.id ? [e.action] : []));

describe('bodies and path costs (ETH-407)', () => {
  it('picks up an item at the edge of the detour past a body, without stepping back and forth', () => {
    // Stairs west at x=1, hero at x=6, the item 8 steps east. The body at x=8 comes next to the hero after one step.
    const { state, hero } = setup('#>....@........#', [HERO, ALLY]);
    fallAt(state, 8);
    const item = placeItem(state, 'd1', { x: 14, y: 1 }, { def: MAIL, qty: 1 })[0] as ItemEntity;
    perceiveParty(state);

    const events = run(state, 40, () => state.entities[item.id]?.floor === undefined || itemsAt(state, 'd1', item.pos).length === 0);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    expect(itemsAt(state, 'd1', { x: 14, y: 1 })).toEqual([]);
    expect(acted(events, hero)).not.toContain('act.descend');
  });

  it('costs nothing extra and blocks nothing, while a living ally still does both', () => {
    const { state, hero } = setup('#..@......>...#', [HERO, ALLY]);
    const ally = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    moveEntity(state, ally.id, 'd1', { x: hero.pos.x + 1, y: 1 });
    const at = (occupied: 'costly' | 'blocked') => {
      const paths = aiPathGrid({ state, actor: hero }, occupied);
      return paths.cost[paths.width + ally.pos.x] as number;
    };
    const free = (() => {
      const paths = aiPathGrid({ state, actor: hero });
      return paths.cost[paths.width + hero.pos.x + 3] as number;
    })();
    expect(at('costly')).toBe(free + ALLY_OCCUPIED_COST);
    expect(at('blocked')).toBe(0);
    ally.actor.hp = 0;
    expect(at('costly')).toBe(free);
    expect(at('blocked')).toBe(free);
  });
});

describe('backing off and the floor net (ETH-407)', () => {
  /** Stuck at a spot between the hero and the stairs, so backing off walks away from them; the net has latched. */
  function latched(dropped = 'act.pick_up'): { state: RunState; hero: AiActor } {
    const { state, hero } = setup('#.....@.....>.#');
    state.turn = 500;
    hero.ai.memory.floorNet = { floor: 'd1', arrived: 0, mark: 0, seen: explored(state, 'd1').seen, kills: runKills(state), latched: true, dir: 'down' };
    hero.ai.memory.dropped = { rule: { set: 'own', index: 0 }, action: dropped, floor: 'd1', pos: { x: 8, y: 1 }, since: 500, until: 520 };
    return { state, hero };
  }

  it('walks straight to the stairs after a dropped goal', () => {
    const { state, hero } = latched();
    const xs = [hero.pos.x];
    const events: SimEvent[] = [];
    for (let i = 0; i < 12 && hero.floor === 'd1'; i++) {
      events.push(...run(state, 1));
      if (hero.floor === 'd1') xs.push(hero.pos.x);
    }
    expect(hero.floor).toBe('d2');
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(acted(events, hero)).not.toContain('act.back_off');
  });

  it('still backs off when leaving the floor is what got stuck', () => {
    const { state, hero } = latched('act.floor_net');
    expect(ACT_BACK_OFF.resolve({ state, actor: hero }, undefined)).not.toBeNull();
  });

  it('still backs off when the net has latched but knows no way to the stairs', () => {
    const { state, hero } = latched();
    const { cells, width } = getMemory(state, 'd1').terrain;
    cells[width + 12] = 0;
    expect(ACT_BACK_OFF.resolve({ state, actor: hero }, undefined)).not.toBeNull();
  });
});

describe('a declined tile (ETH-407)', () => {
  /** Wears a jerkin and fills the pack with reagents, which are never dropped, so only an upgrade to wear can be taken. */
  function fillPack(state: RunState, hero: ActorEntity): void {
    const filler = ITEMS.get('item.calling_salt');
    hero.inventory = { items: [], equipped: { body: { def: JERKIN, qty: 1 } } };
    const limit = carryLimit(state, hero);
    while (carryWeight(state, hero) + filler.weight <= limit) hero.inventory.items.push({ def: filler.id, qty: 1 });
  }

  /**
   * Puts the ETH-319 bug back on d1: whatever sight writes into the party's memory loses its enchantments, so the AI weighs
   * an enchanted item as a plain one.
   */
  function forgetEnchantments(state: RunState): void {
    state.domains.items.known.d1 = new Proxy<Record<number, KnownItem[]>>({}, {
      set(target, key, list: KnownItem[]) {
        for (const k of list) delete k.enchantments;
        return Reflect.set(target, key, list);
      },
    });
  }

  /** A long corridor with an enchanted mail the hero declines, remembered as plain mail it would take. */
  function declining(stale = true): { state: RunState; hero: AiActor } {
    const { state, hero } = setup(`#@${'.'.repeat(38)}>#`, [HERO], false);
    fillPack(state, hero);
    if (stale) forgetEnchantments(state);
    placeItem(state, 'd1', { x: 8, y: 1 }, { def: MAIL, qty: 1, enchantments: THORNED });
    perceiveParty(state);
    return { state, hero };
  }

  it('is not walked to again, with no stuck event', () => {
    const { state, hero } = declining();
    const xs: number[] = [];
    const events: SimEvent[] = [];
    for (let i = 0; i < 30; i++) {
      events.push(...run(state, 1));
      xs.push(hero.pos.x);
    }
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(hero.pos.x).toBeGreaterThan(20);
    expect(hero.ai.memory.declined).toEqual({ floor: 'd1', tiles: [{ x: 8, y: 1 }] });
  });

  it('records nothing when memory and the real items agree', () => {
    const { state, hero } = declining(false);
    run(state, 30);
    expect(hero.ai.memory.declined).toBeUndefined();
  });

  it('still takes what it wants underfoot there', () => {
    const { state, hero } = declining();
    run(state, 15);
    moveEntity(state, hero.id, 'd1', { x: 8, y: 1 });
    expect(pickUpTarget({ state, actor: hero }, 8)).toBeNull();
    const plain = placeItem(state, 'd1', { x: 8, y: 1 }, { def: 'item.gold', qty: 3 })[0] as ItemEntity;
    expect(pickUpTarget({ state, actor: hero }, 8)).toMatchObject({ item: plain.id });
  });

  it('survives a save, and an old save without the field loads', () => {
    const { state, hero } = declining();
    run(state, 15);
    const back = deserialize(serialize(state));
    expect((getEntity(back, hero.id) as AiActor).ai.memory.declined).toEqual({ floor: 'd1', tiles: [{ x: 8, y: 1 }] });
    expect(checkInvariants(back)).toEqual([]);

    Reflect.deleteProperty(hero.ai.memory, 'declined');
    const old = deserialize(serialize(state));
    expect(checkInvariants(old)).toEqual([]);
    run(old, 5);
  });

  it('is forgotten on a new floor', () => {
    const { state, hero } = declining();
    run(state, 80, () => hero.floor === 'd2');
    expect(hero.floor).toBe('d2');
    expect(hero.ai.memory.declined?.floor).toBe('d1');
    run(state, 1);
    expect(hero.ai.memory.declined).toBeUndefined();
  });

  it('is checked by the engine invariant', () => {
    const base = declining().hero.ai.memory;
    const arrived = { d1: 0 };
    expect(declinedProblem({ ...base, declined: { floor: 'd1', tiles: [{ x: 8, y: 1 }] } }, arrived)).toBeNull();
    expect(declinedProblem({ ...base, declined: { floor: 'd9', tiles: [{ x: 8, y: 1 }] } }, arrived)).toContain('never reached');
    expect(declinedProblem({ ...base, declined: { floor: 'd1', tiles: [] } }, arrived)).toContain('tiles');
    expect(declinedProblem({ ...base, declined: { floor: 'd1', tiles: [{ x: -1, y: 1 }] } }, arrived)).toContain('declined tile');
  });
});
