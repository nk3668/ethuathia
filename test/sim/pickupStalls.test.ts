/**
 * ETH-337: sorting a loot pile, and queueing behind someone who is, count toward the longer `LOOT_STUCK_TURNS` instead
 * of `STUCK_TURNS`. Hand-built floors, fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content';
import {
  applyTactics,
  carryLimit,
  checkInvariants,
  clampVitals,
  createRun,
  deserialize,
  floorItems,
  getEntity,
  itemsAt,
  LOOT_STUCK_TURNS,
  placeItem,
  serialize,
  stateHash,
  step,
  STUCK_TURNS,
} from '../../src/sim';
import type { ActorEntity, EntityId, RunState, SimEvent } from '../../src/sim';
import { rememberTile } from '../../src/sim/items/inventory';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const MATE = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const CORRIDOR = ['#'.repeat(42), `#@${'.'.repeat(39)}#`, '#'.repeat(42)];
/** Light, distinct things, so each takes a pickup of its own. */
const LIGHT = ITEMS.all()
  .filter((d) => d.weight === 1 && d.value > 0 && (d.category === 'food' || d.category === 'potion' || d.category === 'scroll'))
  .map((d) => d.id)
  .slice(0, 14);

function setup(size: 1 | 2, seed = 1): { state: RunState; party: ActorEntity[] } {
  const state = createRun({ party: size === 1 ? [HERO] : [HERO, MATE], depth: 1, floorText: CORRIDOR, monsters: false }, seed);
  const party = state.party.map((id) => getEntity(state, id as EntityId) as ActorEntity);
  for (const p of party) {
    Reflect.deleteProperty(p, 'inventory');
    clampVitals(state, p);
  }
  return { state, party };
}

/** Two in a line: the waiter at x=4, the sorter standing on the pile at x=5. */
function queue(): { state: RunState; waiter: ActorEntity; sorter: ActorEntity } {
  const { state, party } = setup(2);
  // The first member acts first: it stands on the pile, or it would squeeze past an ally who has not decided yet.
  const [sorter, waiter] = party as [ActorEntity, ActorEntity];
  waiter.pos = { x: 4, y: 1 };
  sorter.pos = { x: 5, y: 1 };
  pile(state, 5);
  return { state, waiter, sorter };
}

function pile(state: RunState, x: number, defs: readonly string[] = LIGHT): void {
  for (const def of defs) placeItem(state, 'd1', { x, y: 1 }, { def, qty: 1 });
  rememberTile(state, 'd1', { x, y: 1 });
}

/** Empties every pack and tops the tile at `x` back up to `size` items, so there is always something to take and room for it. */
function refill(state: RunState, party: readonly ActorEntity[], x: number, size = 1): void {
  for (const p of party) Reflect.deleteProperty(p, 'inventory');
  const there = floorItems(state, 'd1');
  if (there.length < size) pile(state, x, LIGHT.slice(0, size).filter((def) => !there.some((e) => e.item.def === def)));
}

function tick(state: RunState): SimEvent[] {
  const events = step(state, []);
  expect(checkInvariants(state)).toEqual([]);
  return events;
}

function run(state: RunState, steps: number): SimEvent[] {
  return Array.from({ length: steps }, () => tick(state)).flat();
}

const stuckIn = (events: SimEvent[]) => events.flatMap((e) => (e.type === 'stuck' ? [e] : []));

describe('loot work and stuck detection (ETH-337)', () => {
  it('does not call an adventurer stuck while it is still emptying a pile', () => {
    const { state, party } = setup(1);
    const hero = party[0] as ActorEntity;
    expect(LIGHT.length).toBeGreaterThan(STUCK_TURNS + 1);
    pile(state, hero.pos.x);
    expect(carryLimit(state, hero)).toBeGreaterThan(LIGHT.length);

    const events = run(state, 20);
    expect(stuckIn(events)).toEqual([]);
    expect(itemsAt(state, 'd1', hero.pos)).toEqual([]);
  });

  it('lets an adventurer wait for an ally to finish looting, then move on', () => {
    const { state, waiter } = queue();
    const events = run(state, LIGHT.length);
    expect(stuckIn(events)).toEqual([]);
    expect(events.filter((e) => e.type === 'ruleFired' && e.actor === waiter.id && e.detail.includes('waiting for Brannoc')).length).toBeGreaterThan(STUCK_TURNS);
    expect(itemsAt(state, 'd1', { x: 5, y: 1 })).toEqual([]);

    expect(stuckIn(run(state, 20))).toEqual([]);
    expect(waiter.pos.x).toBeGreaterThan(5);
    expect(waiter.ai?.memory.loot).toBeUndefined();
  });

  /** Runs the endless pile until `id` is reported stuck, or a little past the loot limit. `before` runs ahead of each step. */
  function endless(state: RunState, party: readonly ActorEntity[], id: EntityId, before: () => void = () => {}) {
    for (let i = 1; i <= LOOT_STUCK_TURNS + 10; i++) {
      // Two, so one is still there for the waiter to want after the sorter has taken its turn.
      refill(state, party, 5, 2);
      before();
      const got = stuckIn(tick(state)).find((e) => e.actor === id);
      if (got !== undefined) return { step: i, turns: got.turns, detail: got.detail };
    }
    return null;
  }

  const atTheLootLimit = (got: ReturnType<typeof endless>) => {
    expect(got?.turns).toBe(LOOT_STUCK_TURNS);
    expect(got?.detail).toContain(`No progress in ${LOOT_STUCK_TURNS} turns of sorting loot or waiting on it`);
    expect(got?.step).toBeGreaterThan(LOOT_STUCK_TURNS);
    expect(got?.step).toBeLessThanOrEqual(LOOT_STUCK_TURNS + 3);
  };

  it('gives up on a pile that never empties at the loot limit, which frees whoever queues behind', () => {
    const { state, waiter, sorter } = queue();
    atTheLootLimit(endless(state, [waiter, sorter], sorter.id));
    run(state, 1);
    expect(waiter.pos).toEqual({ x: 5, y: 1 });
  });

  it('bounds the one queueing too, if the sorter ahead never gives up', () => {
    const { state, waiter, sorter } = queue();
    // Contrived: the sorter's count is wiped before every step, so only the waiter's own count can end the wait.
    atTheLootLimit(endless(state, [waiter, sorter], waiter.id, () => delete sorter.ai?.memory.loot));
  });

  it('still trips at the normal limit on a walk and pickup bounce within a tile', () => {
    const { state, party } = setup(1);
    const hero = party[0] as ActorEntity;
    let found: { step: number; turns: number } | null = null;
    let pickups = 0;
    for (let i = 1; i <= 4 * STUCK_TURNS && found === null; i++) {
      refill(state, party, hero.pos.x === 1 ? 2 : 1);
      const events = tick(state);
      pickups += events.filter((e) => e.type === 'pickedUp').length;
      const stuck = stuckIn(events)[0];
      if (stuck !== undefined) found = { step: i, turns: stuck.turns };
    }
    expect(found?.turns).toBe(STUCK_TURNS);
    // Every other decision is a walk, so the normal count fills in about twice its length.
    expect(found?.step).toBeLessThanOrEqual(2 * STUCK_TURNS + 3);
    expect(pickups).toBeGreaterThan(STUCK_TURNS / 2);
  });

  it('carries the loot count through a save, and loads a save without one', () => {
    const { state, waiter, sorter } = queue();
    run(state, 6);
    expect(sorter.ai?.memory.loot).toBeGreaterThan(0);
    expect(waiter.ai?.memory.loot).toBeGreaterThan(0);
    const loaded = deserialize(serialize(state));
    for (let i = 0; i < 15; i++) expect(tick(loaded)).toEqual(tick(state));
    expect(stateHash(loaded)).toBe(stateHash(state));

    // As saved before ETH-337: no `loot` field on any memory.
    const old = queue();
    run(old.state, 6);
    for (const p of [old.waiter, old.sorter]) delete p.ai?.memory.loot;
    const back = deserialize(serialize(old.state));
    expect(checkInvariants(back)).toEqual([]);
    expect(stuckIn(run(back, 30))).toEqual([]);
    expect(itemsAt(back, 'd1', { x: 5, y: 1 })).toEqual([]);
  });

  it('forgets the loot count when the tactics change', () => {
    const { state, party } = setup(1);
    const hero = party[0] as ActorEntity;
    pile(state, hero.pos.x);
    run(state, 4);
    const ai = hero.ai;
    expect(ai?.memory.loot).toBeGreaterThan(0);
    if (ai?.tactics !== undefined) applyTactics(ai, ai.tactics);
    expect(ai?.memory.loot).toBeUndefined();
  });
});
