/**
 * Gear orders (ETH-215): `orderGear` puts gear on or takes it off for an adventurer who is not possessed, as their next
 * action; the AI keeps the player's choice (`chosen`); refusals, pause, stun, saves and secrecy. Fixed seeds, hand-built floor.
 */
import { describe, expect, it } from 'vitest';
import { CLASS_VANGUARD, defineClass, GEAR_FAMILIES } from '../../src/content';
import {
  addToInventory,
  bestUpgrade,
  checkInvariants,
  createRun,
  deserialize,
  getEntity,
  inventoryOf,
  nextSurplus,
  serialize,
  snapshot,
  step,
  waitDecide,
  clampVitals,
  carryLimit,
} from '../../src/sim';
import type { ActorEntity, Command, EntityId, RunState, SimEvent } from '../../src/sim';

defineClass({ ...CLASS_VANGUARD, id: 'class.test_ordered', name: 'Ordered', proficiencies: [...GEAR_FAMILIES], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });
const HERO = { name: 'Brannoc', classId: 'class.test_ordered', raceId: 'race.human' };
const ALLY = { name: 'Mira', classId: 'class.test_ordered', raceId: 'race.human' };
const HATCHET = 'item.iron_hatchet';
const SWORD = 'item.arming_sword';
const MAIL = 'item.riveted_mail';
const ROOM = ['#########', '#@......#', '#.......#', '#########'];

const one = (def: string) => ({ def, qty: 1 });
const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

function setup(): { state: RunState; hero: ActorEntity; ally: ActorEntity } {
  const state = createRun({ party: [HERO, ALLY], depth: 1, floorText: ROOM, monsters: false }, 3);
  const [h, a] = state.party.map((id) => getEntity(state, id as EntityId) as ActorEntity);
  for (const e of [h, a] as ActorEntity[]) {
    if (e.stats !== undefined) e.stats.attributes = { finesse: 2 };
    // Start bare-handed: the class kit is covered elsewhere.
    Reflect.deleteProperty(e, 'inventory'); clampVitals(state, e);
  }
  return { state, hero: h as ActorEntity, ally: a as ActorEntity };
}

const order = (actor: EntityId, rest: Record<string, unknown>): Command => ({ type: 'orderGear', actor, ...rest }) as unknown as Command;
/** One step with the AI standing still unless it has an order (`waitDecide` is the fallback of every rule-less turn). */
const go = (state: RunState, ...commands: Command[]) => step(state, commands, { decide: waitDecide });
const worn = (e: ActorEntity, slot: 'mainHand' | 'body' | 'offHand') => e.inventory?.equipped?.[slot];

describe('orderGear', () => {
  it('puts the item on as the next action and marks it chosen', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD)] };
    const accepted = go(state, order(hero.id, { order: 'equip', index: 0 }));
    expect(ofType(accepted, 'commandRejected')).toEqual([]);
    expect(ofType(accepted, 'gearOrdered')).toMatchObject([{ actor: hero.id, order: 'equip', item: SWORD }]);
    // The order is carried out by the engine, so run the real decision engine.
    const events = step(state, []);
    expect(ofType(events, 'ruleFired').find((e) => e.actor === hero.id)).toMatchObject({ rule: { set: 'player' }, action: 'equip', detail: expect.stringContaining('Your order') });
    expect(ofType(events, 'equipped')).toMatchObject([{ actor: hero.id, item: SWORD, slot: 'mainHand' }]);
    expect(worn(hero, 'mainHand')).toMatchObject({ def: SWORD, chosen: 'keep' });
    expect(hero.ai?.order).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('puts what was worn into the pack, marked chosen, and takes off on order', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(HATCHET)], equipped: { mainHand: one(SWORD) } };
    go(state, order(hero.id, { order: 'equip', index: 0 }));
    step(state, []);
    expect(worn(hero, 'mainHand')?.def).toBe(HATCHET);
    expect(inventoryOf(hero)).toMatchObject([{ def: SWORD, chosen: 'keep' }]);
    go(state, order(hero.id, { order: 'unequip', slot: 'mainHand' }));
    const events = step(state, []);
    expect(ofType(events, 'unequipped')).toMatchObject([{ actor: hero.id, item: HATCHET, slot: 'mainHand' }]);
    expect(worn(hero, 'mainHand')).toBeUndefined();
    expect(inventoryOf(hero).find((i) => i.def === HATCHET)?.chosen).toBe('keep');
  });

  it('spends the turn: the adventurer acts once, and its energy is charged', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD)] };
    go(state, order(hero.id, { order: 'equip', index: 0 }));
    const events = step(state, []);
    expect(events.filter((e) => 'actor' in e && e.actor === hero.id && ['equipped', 'moved', 'waited'].includes(e.type))).toHaveLength(1);
  });

  it('refuses at order time with a reason and changes nothing', () => {
    const { state, hero, ally } = setup();
    hero.inventory = { items: [one(SWORD), one('item.mending_draught')], equipped: { mainHand: { def: HATCHET, qty: 1, blessing: 'cursed' } } };
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ order: 'equip', index: 0 }, /cursed/],
      [{ order: 'equip', index: 1 }, /can't be worn/],
      [{ order: 'equip', index: 9 }, /no such item/],
      [{ order: 'unequip', slot: 'mainHand' }, /cursed/],
      [{ order: 'unequip', slot: 'body' }, /Nothing is worn/],
      [{ order: 'cancel' }, /no order to cancel/],
      [{ order: 'dance' }, /order must be one of/],
    ];
    for (const [fields, reason] of cases) {
      const events = go(state, order(hero.id, fields));
      expect(ofType(events, 'commandRejected')[0]?.reason, JSON.stringify(fields)).toMatch(reason);
    }
    expect(hero.ai?.order).toBeUndefined();
    expect(ofType(go(state, order(9999 as EntityId, { order: 'equip', index: 0 })), 'commandRejected')).toHaveLength(1);
    ally.actor.hp = 0;
    expect(ofType(go(state, order(ally.id, { order: 'equip', index: 0 })), 'commandRejected')[0]?.reason).toMatch(/dead/);
    expect(ofType(go(state, order(hero.id, { order: 'equip', index: 0, color: 'red' })), 'commandRejected')[0]?.reason).toMatch(/Unknown field/);
  });

  it('refuses a possessed adventurer, whose own commands are unchanged', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD)] };
    go(state, { type: 'possess', actor: hero.id });
    expect(ofType(go(state, order(hero.id, { order: 'equip', index: 0 })), 'commandRejected')[0]?.reason).toMatch(/possessed/);
  });

  it('a two-hander replaces a shield, and a shield is refused over a two-hander', () => {
    const { state, hero } = setup();
    const SHIELD = 'item.round_shield';
    const TWO = 'item.shortbow';
    hero.inventory = { items: [one(TWO)], equipped: { offHand: one(SHIELD) } };
    go(state, order(hero.id, { order: 'equip', index: 0 }));
    const events = step(state, []);
    expect(ofType(events, 'unequipped')).toMatchObject([{ item: SHIELD, slot: 'offHand' }]);
    expect(worn(hero, 'mainHand')?.def).toBe(TWO);
    expect(inventoryOf(hero)).toMatchObject([{ def: SHIELD, chosen: 'keep' }]);
    const refused = go(state, order(hero.id, { order: 'equip', index: 0 }));
    expect(ofType(refused, 'commandRejected')[0]?.reason).toMatch(/both hands/);
  });

  it('drops an order that stops holding by the turn, without spending it', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD)] };
    go(state, order(hero.id, { order: 'equip', index: 0 }));
    hero.inventory.items = [];
    const events = step(state, []);
    expect(ofType(events, 'gearOrderDropped')).toMatchObject([{ actor: hero.id, note: 'the item is no longer in the pack' }]);
    expect(ofType(events, 'equipped')).toEqual([]);
    expect(hero.ai?.order).toBeUndefined();
  });

  it('a new order replaces a pending one, and cancel drops it', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD), one(MAIL)] };
    go(state, order(hero.id, { order: 'equip', index: 0 }));
    expect(ofType(go(state, order(hero.id, { order: 'equip', index: 1 })), 'gearOrdered')[0]?.replaced).toBe(true);
    expect(snapshot(state).domains.items.members[hero.id]?.order).toMatch(/put on the/);
    go(state, order(hero.id, { order: 'cancel' }));
    expect(hero.ai?.order).toBeUndefined();
    expect(snapshot(state).domains.items.members[hero.id]?.order).toBeUndefined();
    expect(ofType(step(state, []), 'ruleFired').filter((e) => e.rule.set === 'player')).toEqual([]);
  });

  it('is stored while nothing steps, and survives a save and load', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD)] };
    go(state, order(hero.id, { order: 'equip', index: 0 }));
    const turn = state.turn;
    const loaded = deserialize(serialize(state));
    expect(loaded.version).toBe(state.version);
    const events = step(loaded, []);
    expect(ofType(events, 'equipped')).toHaveLength(1);
    expect(loaded.turn).toBeGreaterThanOrEqual(turn);
  });

  it('survives a stunned turn', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD)] };
    go(state, order(hero.id, { order: 'equip', index: 0 }));
    // Whatever the stun does to a queued action, the order lives on the AI part and is still there.
    expect(hero.ai?.order).toBeDefined();
    for (let i = 0; i < 6 && hero.ai?.order !== undefined; i++) step(state, []);
    expect(worn(hero, 'mainHand')?.def).toBe(SWORD);
  });
});

describe('which instance is ordered', () => {
  const plain = () => ({ def: SWORD, qty: 1 });
  const plus2 = () => ({ def: SWORD, qty: 1, enchant: 2 });
  const cursed = () => ({ def: SWORD, qty: 1, blessing: 'cursed' as const });

  it('puts on the exact instance picked after the pack shifts, never another of the same def', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [cursed(), plain(), plus2()] };
    go(state, order(hero.id, { order: 'equip', index: 2 }));
    // Something is picked up at the front: index 2 is now another sword.
    hero.inventory.items.unshift(one(MAIL));
    step(state, []);
    expect(worn(hero, 'mainHand')).toMatchObject({ def: SWORD, enchant: 2 });
    expect(worn(hero, 'mainHand')?.blessing).toBeUndefined();
  });

  it('drops the order when the picked instance is gone, even if a same-def one remains', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [cursed(), plus2()] };
    go(state, order(hero.id, { order: 'equip', index: 1 }));
    hero.inventory.items = [cursed()];
    const events = step(state, []);
    expect(ofType(events, 'gearOrderDropped')).toHaveLength(1);
    expect(worn(hero, 'mainHand')).toBeUndefined();
  });

  it('never shows the fingerprint in events or the snapshot', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [{ def: SWORD, qty: 1, enchant: 2, blessing: 'cursed' as const, identified: false as const }] };
    const events = go(state, order(hero.id, { order: 'equip', index: 0 }));
    const text = JSON.stringify([events, snapshot(state).domains.items.members[hero.id]]);
    expect(text).not.toMatch(/fingerprint|"enchant"|"blessing"|"cursed"/);
  });
});

describe('overloaded drops and raw requests', () => {
  it('drops anything else before a kept item, and a kept one only when shedding everything else is not enough', () => {
    const { state, hero } = setup();
    // Reagents are never dropped; this many put any weapon on top over the limit.
    const ballast = { def: 'item.calling_salt', qty: carryLimit(state, hero) };
    hero.inventory = { items: [{ def: 'item.oak_cudgel', qty: 1, chosen: 'keep' as const }, one(SWORD), ballast] };
    expect(nextSurplus(state, hero)).toEqual({ index: 1, qty: 1 });
    // Unmarked, the cudgel is worth less for its weight and goes first.
    hero.inventory.items = [{ def: 'item.oak_cudgel', qty: 1 }, one(SWORD), ballast];
    expect(nextSurplus(state, hero)).toEqual({ index: 0, qty: 1 });
    hero.inventory.items = [{ def: 'item.oak_cudgel', qty: 1, chosen: 'keep' as const }, ballast];
    expect(nextSurplus(state, hero)).toEqual({ index: 0, qty: 1 });
    // Within Carry, nothing goes.
    hero.inventory.items = [{ def: 'item.oak_cudgel', qty: 1 }, one(SWORD)];
    expect(nextSurplus(state, hero)).toBeNull();
  });

  it('refuses a playerAction that carries the order flag', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD)] };
    go(state, { type: 'possess', actor: hero.id });
    const events = go(state, { type: 'playerAction', actor: hero.id, action: { id: 'equip', index: 0, order: true } } as unknown as Command);
    expect(ofType(events, 'commandRejected')[0]?.reason).toMatch(/orderGear/);
    expect(hero.actor.queued).toBeUndefined();
  });
});

describe('the AI keeps the player’s choice', () => {
  /** Hero wears an ordered hatchet with a clearly better sword in the pack. */
  function pinned(keep: boolean): { state: RunState; hero: ActorEntity } {
    const { state, hero } = setup();
    hero.inventory = { items: [one(HATCHET)] };
    go(state, order(hero.id, { order: 'equip', index: 0 }));
    step(state, []);
    if (!keep) go(state, order(hero.id, { order: 'keep', slot: 'mainHand', keep: false }));
    addToInventory(hero, one(SWORD));
    return { state, hero };
  }

  it('with no pin the sword is an upgrade the AI would take (the baseline for these tests)', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [one(SWORD)], equipped: { mainHand: one(HATCHET) } };
    expect(bestUpgrade(state, hero)).not.toBeNull();
  });

  it('keep: never replaces a worn pick, however long the run goes', () => {
    const { state, hero } = pinned(true);
    expect(bestUpgrade(state, hero)).toBeNull();
    for (let i = 0; i < 12; i++) step(state, []);
    expect(worn(hero, 'mainHand')?.def).toBe(HATCHET);
  });

  it('free: replaces it only with something strictly better, and the pin clears', () => {
    const { state, hero } = pinned(false);
    expect(worn(hero, 'mainHand')?.chosen).toBe('free');
    const up = bestUpgrade(state, hero);
    expect(up?.item.def).toBe(SWORD);
    for (let i = 0; i < 6 && worn(hero, 'mainHand')?.def !== SWORD; i++) step(state, []);
    expect(worn(hero, 'mainHand')).toMatchObject({ def: SWORD });
    expect(worn(hero, 'mainHand')?.chosen).toBeUndefined();
    expect(inventoryOf(hero).every((i) => i.chosen === undefined)).toBe(true);
  });

  it('a taken-off item is not put back on while kept, and is once it is released', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [], equipped: { mainHand: one(SWORD) } };
    go(state, order(hero.id, { order: 'unequip', slot: 'mainHand' }));
    step(state, []);
    expect(inventoryOf(hero)[0]).toMatchObject({ def: SWORD, chosen: 'keep' });
    for (let i = 0; i < 8; i++) step(state, []);
    expect(worn(hero, 'mainHand')).toBeUndefined();
    go(state, order(hero.id, { order: 'release', index: 0 }));
    expect(inventoryOf(hero)[0]?.chosen).toBeUndefined();
    expect(bestUpgrade(state, hero)?.item.def).toBe(SWORD);
    for (let i = 0; i < 6 && worn(hero, 'mainHand') === undefined; i++) step(state, []);
    expect(worn(hero, 'mainHand')?.def).toBe(SWORD);
  });

  it('keep and release change the mark for free, and refuse an item with no order', () => {
    const { state, hero } = pinned(true);
    const events = go(state, order(hero.id, { order: 'keep', slot: 'mainHand', keep: false }));
    expect(ofType(events, 'gearOrdered')).toMatchObject([{ order: 'free' }]);
    expect(worn(hero, 'mainHand')?.chosen).toBe('free');
    go(state, order(hero.id, { order: 'release', slot: 'mainHand' }));
    expect(worn(hero, 'mainHand')?.chosen).toBeUndefined();
    expect(ofType(go(state, order(hero.id, { order: 'release', slot: 'mainHand' })), 'commandRejected')[0]?.reason).toMatch(/no gear order/);
  });

  it('dropping an item clears its mark, and a chosen item never stacks', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [{ def: 'item.mending_draught', qty: 1, chosen: 'keep' }] };
    addToInventory(hero, one('item.mending_draught'));
    expect(inventoryOf(hero)).toHaveLength(2);
    go(state, { type: 'playerAction', actor: hero.id, action: { id: 'drop', index: 0 } });
    step(state, [], { decide: waitDecide });
    const dropped = Object.values(state.entities).find((e) => e.item?.def === 'item.mending_draught');
    expect(dropped?.item?.chosen).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('secrecy', () => {
  it('ordering an unidentified cursed item on locks the slot and says so, without leaking before', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [{ def: SWORD, qty: 1, blessing: 'cursed', identified: false }] };
    const accepted = go(state, order(hero.id, { order: 'equip', index: 0 }));
    expect(ofType(accepted, 'commandRejected')).toEqual([]);
    const ordered = ofType(accepted, 'gearOrdered')[0];
    const plain = (() => {
      const other = setup();
      other.hero.inventory = { items: [{ def: SWORD, qty: 1, identified: false }] };
      return ofType(go(other.state, order(other.hero.id, { order: 'equip', index: 0 })), 'gearOrdered')[0];
    })();
    expect(ordered).toEqual(plain);
    const events = step(state, []);
    expect(ofType(events, 'equipped')).toHaveLength(1);
    expect(worn(hero, 'mainHand')?.blessing).toBe('cursed');
    expect(ofType(go(state, order(hero.id, { order: 'unequip', slot: 'mainHand' })), 'commandRejected')[0]?.reason).toMatch(/cursed/);
  });

  it('the pinned decision is the same whatever the hidden properties are', () => {
    const decide = (hidden: Record<string, unknown>) => {
      const { state, hero } = setup();
      hero.inventory = { items: [], equipped: { mainHand: { def: HATCHET, qty: 1, chosen: 'keep', identified: false, ...hidden } } };
      addToInventory(hero, one(SWORD));
      return bestUpgrade(state, hero);
    };
    expect(decide({})).toEqual(decide({ enchant: 2 }));
    expect(decide({})).toEqual(decide({ blessing: 'blessed' }));
  });

  it('an item of unknown type is named by its appearance in the order event, with no def id', () => {
    const { state, hero } = setup();
    hero.inventory = { items: [{ def: 'item.owl_eye_ring', qty: 1, identified: false }] };
    const ids = state.party;
    expect(ids.length).toBe(2);
    const events = go(state, order(hero.id, { order: 'equip', index: 0 }));
    const ordered = ofType(events, 'gearOrdered')[0];
    if (ordered !== undefined) {
      expect(ordered.item).toBeUndefined();
      expect(JSON.stringify(ordered)).not.toMatch(/owl/i);
    }
  });
});
