import { describe, expect, it } from 'vitest';
import { ITEM_MENDING_DRAUGHT } from '../../src/content';
import { carryLimit, checkInvariants, clampVitals, createRun, deserialize, inventoryOf, moveEntity, serialize, stashItems, step, waitDecide } from '../../src/sim';
import type { OrderStashCommand } from '../../src/sim/ai/stashOrder';
import { addToInventory, instanceFingerprint } from '../../src/sim/items/inventory';
import { hiddenCounts } from '../../src/sim/items/mix';
import type { AiActor, Command, ItemInstance, RunState } from '../../src/sim';

const DRAUGHT = ITEM_MENDING_DRAUGHT.id;
const POTIONS: ItemInstance = { def: DRAUGHT, qty: 3, identified: false, mix: { plain: 1, blessed: 1, cursed: 1 } };
const PARTY = ['Brannoc', 'Mira'].map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' }));
const FLOORS = [['#########', '#@.....>#', '#########'], ['#########', '#<.....>#', '#########']];
const go = (state: RunState, command: Command | OrderStashCommand) => step(state, [command as Command], { decide: waitDecide });

function setup(cap = 2, party = PARTY) {
  const state = createRun({ party, depth: 2, floorTexts: FLOORS, monsters: false, handover: cap, stash: 1 }, 3);
  for (const id of state.party) {
    const actor = state.entities[id] as AiActor;
    actor.inventory = { items: [] };
    clampVitals(state, actor);
  }
  return state;
}

function cross(state: RunState, dir: 'up' | 'down') {
  return state.party.flatMap((actor) => {
    moveEntity(state, actor, dir === 'up' ? 'd2' : 'd1', { x: dir === 'up' ? 1 : 7, y: 1 });
    return go(state, { type: 'playerAction', actor, action: { id: 'stairs', dir } });
  });
}

function transfers(state: RunState, path: 'give' | 'withdraw') {
  const [giver, receiver] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor];
  const giving = path === 'give';
  return {
    receiver,
    setSource: (item: ItemInstance) => {
      const copy = structuredClone(item);
      if (giving) giver.inventory = { items: [copy] };
      else state.domains.items.stash = [copy];
    },
    source: () => giving ? inventoryOf(giver) : stashItems(state),
    queue: (qty?: number) => go(state, giving
      ? { type: 'queueGive', actor: giver.id, index: 0, to: receiver.id, qty }
      : { type: 'orderStash', actor: receiver.id, order: 'queueWithdraw', index: 0, qty }),
    cancel: () => go(state, giving
      ? { type: 'unqueueGive', actor: giver.id, index: 0 }
      : { type: 'orderStash', actor: receiver.id, order: 'unqueue', index: 0 }),
    queued: () => giving ? giver.ai.gives : receiver.ai.stashOrders,
    setLegacyOrder: () => {
      const order = { fingerprint: instanceFingerprint(POTIONS), index: 0, qty: 3 };
      if (giving) giver.ai.gives = [{ ...order, to: receiver.id }];
      else receiver.ai.stashOrders = [{ ...order, kind: 'withdraw' }];
    },
    dropped: giving ? 'giveDropped' : 'stashOrderDropped',
    moved: giving ? 'itemGiven' : 'itemTaken',
  };
}

describe.each(['give', 'withdraw'] as const)('stairs %s order', (path) => {
  function sharedStack(item: ItemInstance, qty = 1) {
    const state = setup(2, [...PARTY, { name: 'Finn', classId: 'class.vanguard', raceId: 'race.human' }]);
    const first = transfers(state, path);
    const [giver, , second] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor, AiActor];
    first.setSource(item);
    first.queue(qty);
    const events = go(state, path === 'give'
      ? { type: 'queueGive', actor: giver.id, index: 0, to: second.id, qty }
      : { type: 'orderStash', actor: second.id, order: 'queueWithdraw', index: 0, qty });
    expect(events.some((e) => e.type === 'commandRejected')).toBe(false);
    return { state, first, second };
  }

  it.each([{ def: DRAUGHT, qty: 3 }, POTIONS])('serves two recipients from one stack %#', (item) => {
    const { state, first, second } = sharedStack(item);
    const events = cross(state, 'down');
    expect(events.filter((e) => e.type === first.dropped)).toEqual([]);
    expect(events.filter((e) => e.type === first.moved)).toHaveLength(2);
    const copies = [...first.source(), ...inventoryOf(first.receiver), ...inventoryOf(second)];
    expect(copies.map((copy) => copy.qty)).toEqual([1, 1, 1]);
    for (const variant of ['plain', 'blessed', 'cursed'] as const) {
      expect(copies.reduce((sum, copy) => sum + hiddenCounts(copy)[variant], 0)).toBe(hiddenCounts(item)[variant]);
    }
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps a deferred order attached to the remainder across save and load', () => {
    const { state, first, second } = sharedStack(POTIONS);
    addToInventory(first.receiver, { def: DRAUGHT, qty: carryLimit(state, first.receiver) + 5 });
    cross(state, 'down');
    expect(inventoryOf(second)[0]?.qty).toBe(1);
    expect(first.queued()).toMatchObject([{ qty: 1 }]);
    first.receiver.inventory = { items: [] };
    const restored = deserialize(serialize(state));
    expect(cross(restored, 'up')).toContainEqual(expect.objectContaining({ type: first.moved, qty: 1 }));
    expect(transfers(restored, path).source()[0]?.qty).toBe(1);
  });

  it('never fills an order from too few remaining copies', () => {
    const { state, first, second } = sharedStack(POTIONS, 2);
    const events = cross(state, 'down');
    expect(events.filter((e) => e.type === first.dropped)).toHaveLength(1);
    expect(inventoryOf(first.receiver)[0]?.qty).toBe(2);
    expect(inventoryOf(second)).toEqual([]);
    expect(first.source()[0]?.qty).toBe(1);
  });

  it('rejects unrelated stack changes before arrival', () => {
    const { state, first } = sharedStack(POTIONS);
    first.setSource({ def: DRAUGHT, qty: 2 });
    const events = cross(state, 'down');
    expect(events.filter((e) => e.type === first.dropped)).toHaveLength(2);
    expect(first.source()[0]?.qty).toBe(2);
  });

  it('rejects an implicit or explicit oversized quantity and accepts a raised allowance', () => {
    const order = transfers(setup(), path);
    order.setSource(POTIONS);
    for (const qty of [undefined, 3]) {
      expect(order.queue(qty)).toContainEqual(expect.objectContaining({
        type: 'commandRejected',
        reason: expect.stringMatching(/asks for 3 items.*at most 2.*Queue a smaller quantity/),
      }));
    }
    expect(order.queued()).toBeUndefined();
    const state = setup(3);
    const raised = transfers(state, path);
    raised.setSource(POTIONS);
    raised.queue(3);
    expect(cross(state, 'down')).toContainEqual(expect.objectContaining({ type: raised.moved, qty: 3 }));
    expect(raised.source()).toEqual([]);
  });

  it.each([1, 2])('moves %i selected copies with deterministic mixed-stack conservation', (qty) => {
    const run = () => {
      const state = setup();
      const order = transfers(state, path);
      order.setSource(POTIONS);
      order.queue(qty);
      const events = cross(state, 'down');
      const moved = events.find((e) => e.type === order.moved);
      expect(moved).toMatchObject({ qty, identified: false, by: 'order', how: 'swap' });
      expect(moved).not.toHaveProperty('name', ITEM_MENDING_DRAUGHT.name);
      expect(moved).not.toHaveProperty('mix');
      expect(order.queued()).toBeUndefined();
      expect(cross(state, 'up').some((e) => e.type === order.moved)).toBe(false);
      expect(inventoryOf(order.receiver)[0]?.qty).toBe(qty);
      expect(order.source()[0]?.qty).toBe(3 - qty);
      const counts = [...order.source(), ...inventoryOf(order.receiver)].map(hiddenCounts);
      for (const variant of ['plain', 'blessed', 'cursed'] as const) {
        expect(counts.reduce((sum, count) => sum + count[variant], 0)).toBe(1);
      }
      expect(checkInvariants(state)).toEqual([]);
      return counts;
    };
    expect(run()).toEqual(run());
  });

  it('waits when the pack is full and completes once space opens on the next arrival', () => {
    const state = setup();
    const order = transfers(state, path);
    // Visit both floors before filling the pack so depth XP cannot raise the carry limit during the test.
    cross(state, 'down');
    cross(state, 'up');
    order.setSource(POTIONS);
    addToInventory(order.receiver, { def: DRAUGHT, qty: carryLimit(state, order.receiver) });
    order.queue(2);
    expect(cross(state, 'down')).toContainEqual(expect.objectContaining({ type: order.dropped, note: expect.stringContaining('waits for the next stairs') }));
    expect(order.queued()).toMatchObject([{ qty: 2 }]);
    expect(order.source()).toEqual([POTIONS]);
    order.receiver.inventory = { items: [] };
    expect(cross(state, 'up')).toContainEqual(expect.objectContaining({ type: order.moved, qty: 2 }));
    expect(order.queued()).toBeUndefined();
  });

  it.each([false, true])('handles an old oversized saved order (cancelled first: %s)', (cancelled) => {
    const before = setup();
    const old = transfers(before, path);
    old.setSource(POTIONS);
    old.setLegacyOrder();
    const state = deserialize(serialize(before));
    const order = transfers(state, path);
    expect(order.queued()).toMatchObject([{ qty: 3 }]);
    if (cancelled) order.cancel();
    const dropped = cross(state, 'down').filter((e) => e.type === order.dropped);
    expect(dropped).toEqual(cancelled ? [] : [expect.objectContaining({
      note: expect.stringMatching(/asks for 3 items.*at most 2.*Queue a smaller quantity/),
    })]);
    expect(order.queued()).toBeUndefined();
    expect(cross(state, 'up').some((e) => e.type === order.dropped || e.type === order.moved)).toBe(false);
    expect(order.source()).toEqual([POTIONS]);
    expect(inventoryOf(order.receiver)).toEqual([]);
  });
});

it('gives and withdrawals share one receiver allowance on each floor', () => {
  const state = setup();
  const give = transfers(state, 'give');
  const withdraw = transfers(state, 'withdraw');
  give.setSource(POTIONS);
  withdraw.setSource(POTIONS);
  give.queue(1);
  withdraw.queue(2);
  const first = cross(state, 'down');
  expect(first).toContainEqual(expect.objectContaining({ type: 'itemGiven', qty: 1 }));
  expect(first.some((event) => event.type === 'itemTaken')).toBe(false);
  expect(withdraw.queued()).toMatchObject([{ qty: 2 }]);
  expect(stashItems(state)).toEqual([POTIONS]);
  expect(cross(state, 'up')).toContainEqual(expect.objectContaining({ type: 'itemTaken', qty: 2 }));
  expect(withdraw.queued()).toBeUndefined();
  expect(inventoryOf(withdraw.receiver).reduce((sum, item) => sum + item.qty, 0)).toBe(3);
  expect(checkInvariants(state)).toEqual([]);
});

describe('cross-queue and destination-merge stairs tracking', () => {
  it.each([{ def: DRAUGHT, qty: 3 }, POTIONS])('serves a queued give and queued deposit from the same pack stack %#', (item) => {
    const run = () => {
      const state = setup();
      const [giver, receiver] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor];
      giver.inventory = { items: [structuredClone(item)] };
      expect(go(state, { type: 'queueGive', actor: giver.id, index: 0, to: receiver.id, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);
      expect(go(state, { type: 'orderStash', actor: giver.id, order: 'queueDeposit', index: 0, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);

      const events = cross(state, 'down');
      expect(events.filter((e) => e.type === 'giveDropped' || e.type === 'stashOrderDropped')).toEqual([]);
      expect(events).toContainEqual(expect.objectContaining({ type: 'itemGiven', qty: 1 }));
      expect(events).toContainEqual(expect.objectContaining({ type: 'itemStashed', qty: 1 }));

      const copies = [...inventoryOf(giver), ...inventoryOf(receiver), ...stashItems(state)];
      expect(copies.map((copy) => copy.qty)).toEqual([1, 1, 1]);
      for (const variant of ['plain', 'blessed', 'cursed'] as const) {
        expect(copies.reduce((sum, copy) => sum + hiddenCounts(copy)[variant], 0)).toBe(hiddenCounts(item)[variant]);
      }
      expect(checkInvariants(state)).toEqual([]);
      return copies.map(hiddenCounts);
    };
    expect(run()).toEqual(run());
  });

  it('keeps a deferred give attached after a partial deposit from the same stack across save and load', () => {
    const state = setup();
    const [giver, receiver] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor];
    // Visit both floors before filling the pack so depth XP cannot raise the carry limit during the test.
    cross(state, 'down');
    cross(state, 'up');
    giver.inventory = { items: [structuredClone(POTIONS)] };
    addToInventory(receiver, { def: DRAUGHT, qty: carryLimit(state, receiver) });
    expect(go(state, { type: 'queueGive', actor: giver.id, index: 0, to: receiver.id, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);
    expect(go(state, { type: 'orderStash', actor: giver.id, order: 'queueDeposit', index: 0, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);

    const first = cross(state, 'down');
    expect(first).toContainEqual(expect.objectContaining({ type: 'itemStashed', qty: 1 }));
    expect(giver.ai.gives).toMatchObject([{ qty: 1 }]);
    expect(stashItems(state)[0]?.qty).toBe(1);
    expect(inventoryOf(giver)[0]?.qty).toBe(2);

    receiver.inventory = { items: [] };
    const restored = deserialize(serialize(state));
    const second = cross(restored, 'up');
    expect(second.filter((e) => e.type === 'giveDropped')).toEqual([]);
    expect(second).toContainEqual(expect.objectContaining({ type: 'itemGiven', qty: 1 }));
    const restoredGiver = restored.entities[giver.id] as AiActor;
    const restoredReceiver = restored.entities[receiver.id] as AiActor;
    const copies = [...inventoryOf(restoredGiver), ...inventoryOf(restoredReceiver), ...stashItems(restored)];
    expect(copies.map((copy) => copy.qty)).toEqual([1, 1, 1]);
    for (const variant of ['plain', 'blessed', 'cursed'] as const) {
      expect(copies.reduce((sum, copy) => sum + hiddenCounts(copy)[variant], 0)).toBe(1);
    }
    expect(checkInvariants(restored)).toEqual([]);
  });

  it.each([
    { stashItem: { def: DRAUGHT, qty: 2 } as ItemInstance, depositItem: { def: DRAUGHT, qty: 1 } as ItemInstance },
    { stashItem: { def: DRAUGHT, qty: 2, identified: false, mix: { plain: 1, cursed: 1 } } as ItemInstance, depositItem: { def: DRAUGHT, qty: 1, identified: false, blessing: 'blessed' } as ItemInstance },
  ])('keeps a queued withdrawal attached when an earlier deposit merges into its stash stack %#', ({ stashItem, depositItem }) => {
    const state = setup();
    const [depositor, withdrawer] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor];
    state.domains.items.stash = [structuredClone(stashItem)];
    depositor.inventory = { items: [structuredClone(depositItem)] };

    expect(go(state, { type: 'orderStash', actor: withdrawer.id, order: 'queueWithdraw', index: 0, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);
    expect(go(state, { type: 'orderStash', actor: depositor.id, order: 'queueDeposit', index: 0, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);

    const events = cross(state, 'down');
    expect(events.filter((e) => e.type === 'stashOrderDropped')).toEqual([]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'itemStashed', qty: 1 }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'itemTaken', qty: 1 }));

    const copies = [...stashItems(state), ...inventoryOf(withdrawer)];
    expect(copies.map((copy) => copy.qty)).toEqual([2, 1]);
    for (const variant of ['plain', 'blessed', 'cursed'] as const) {
      expect(copies.reduce((sum, copy) => sum + hiddenCounts(copy)[variant], 0)).toBe(hiddenCounts(stashItem)[variant] + hiddenCounts(depositItem)[variant]);
    }
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does not revive a stale withdrawal when a deposit merges into an unrelated stash stack', () => {
    const state = setup();
    const [depositor, withdrawer] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor];
    state.domains.items.stash = [structuredClone(POTIONS)];
    depositor.inventory = { items: [{ def: DRAUGHT, qty: 1 }] };

    expect(go(state, { type: 'orderStash', actor: withdrawer.id, order: 'queueWithdraw', index: 0, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);
    expect(go(state, { type: 'orderStash', actor: depositor.id, order: 'queueDeposit', index: 0, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);

    state.domains.items.stash = [{ def: DRAUGHT, qty: 1 }];
    const events = cross(state, 'down');
    expect(events).toContainEqual(expect.objectContaining({ type: 'itemStashed', qty: 1 }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'stashOrderDropped', actor: withdrawer.id, note: 'the item is no longer in the stash' }));
    expect(events.some((e) => e.type === 'itemTaken')).toBe(false);
    expect(inventoryOf(withdrawer)).toEqual([]);
    expect(stashItems(state)).toEqual([{ def: DRAUGHT, qty: 2 }]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps a later member give attached when an earlier give merges into their pack stack', () => {
    const state = setup(2, [...PARTY, { name: 'Finn', classId: 'class.vanguard', raceId: 'race.human' }]);
    const [first, second, third] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor, AiActor];
    first.inventory = { items: [{ def: DRAUGHT, qty: 1 }] };
    second.inventory = { items: [{ def: DRAUGHT, qty: 1 }] };

    expect(go(state, { type: 'queueGive', actor: first.id, index: 0, to: second.id, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);
    expect(go(state, { type: 'queueGive', actor: second.id, index: 0, to: third.id, qty: 1 }).some((e) => e.type === 'commandRejected')).toBe(false);

    const events = cross(state, 'down');
    expect(events.filter((e) => e.type === 'giveDropped')).toEqual([]);
    expect(events.filter((e) => e.type === 'itemGiven')).toHaveLength(2);
    expect(inventoryOf(first)).toEqual([]);
    expect(inventoryOf(second)).toEqual([{ def: DRAUGHT, qty: 1 }]);
    expect(inventoryOf(third)).toEqual([{ def: DRAUGHT, qty: 1 }]);
    expect(checkInvariants(state)).toEqual([]);
  });
});

it('cancels a fallen recipient order sharing a stack while a valid give and stash withdrawal share allowance', () => {
  const state = setup(2, [...PARTY, { name: 'Finn', classId: 'class.vanguard', raceId: 'race.human' }]);
  const [giver, fallen, receiver] = state.party.map((id) => state.entities[id]) as [AiActor, AiActor, AiActor];
  giver.inventory = { items: [structuredClone(POTIONS)] };
  state.domains.items.stash = [{ def: DRAUGHT, qty: 2 }];
  go(state, { type: 'queueGive', actor: giver.id, index: 0, to: fallen.id, qty: 1 });
  go(state, { type: 'queueGive', actor: giver.id, index: 0, to: receiver.id, qty: 1 });
  go(state, { type: 'orderStash', actor: receiver.id, order: 'queueWithdraw', index: 0, qty: 2 });
  fallen.actor.hp = 0;
  const events = [giver, receiver].flatMap((member) => {
    moveEntity(state, member.id, 'd1', { x: 7, y: 1 });
    return go(state, { type: 'playerAction', actor: member.id, action: { id: 'stairs', dir: 'down' } });
  });
  expect(events.filter((event) => event.type === 'giveDropped')).toHaveLength(1);
  expect(events.filter((event) => event.type === 'itemGiven')).toMatchObject([{ to: receiver.id, qty: 1 }]);
  expect(events.filter((event) => event.type === 'itemTaken')).toHaveLength(0);
  expect(receiver.ai.stashOrders).toHaveLength(1);
  expect(inventoryOf(giver)[0]?.qty).toBe(2);
  expect(inventoryOf(receiver)[0]?.qty).toBe(1);
  expect(stashItems(state)[0]?.qty).toBe(2);
  for (const variant of ['plain', 'blessed', 'cursed'] as const) {
    expect([...inventoryOf(giver), ...inventoryOf(receiver)].reduce((sum, item) => sum + hiddenCounts(item)[variant], 0)).toBe(1);
  }
});
