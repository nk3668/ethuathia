/**
 * Bucket Brigade (ETH-216): gear and potions move between packs in a swap once the whole party has reached a new floor
 * and, mid-floor, as an adjacent hand-over that takes a turn. Orders, the receivers' caps, the AI rules, secrecy and saves.
 * Fixed seeds, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import { ABILITY_CALL_BACK, CLASS_VANGUARD, ITEM_CALLING_SALT, defineClass, GEAR_FAMILIES, ITEM_IRON_CAP, ITEM_MENDING_DRAUGHT, ITEM_RIVETED_MAIL, ITEM_SCROLL_OF_IDENTIFY } from '../../src/content';
import {
  checkInvariants,
  chooseRule,
  createRun,
  deserialize,
  getEntity,
  HANDOVER_SWAP_CAP,
  inventoryOf,
  moveEntity,
  serialize,
  snapshot,
  step,
  waitDecide,
  clampVitals,
} from '../../src/sim';
import type { ActionRequest, ActorEntity, AiActor, Command, EntityId, ItemInstance, RunConfig, RunState, SimEvent } from '../../src/sim';
import { dropPartyMember, loreConfig } from './resurrectionScene';
import { ITEMS_LOG_TEXT } from '../../src/ui/shell/logText/items';

defineClass({ ...CLASS_VANGUARD, id: 'class.test_brigade', name: 'Brigade', proficiencies: [...GEAR_FAMILIES], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });
const A = { name: 'Brannoc', classId: 'class.test_brigade', raceId: 'race.human' };
const B = { name: 'Mira', classId: 'class.test_brigade', raceId: 'race.human' };
const C = { name: 'Tove', classId: 'class.test_brigade', raceId: 'race.human' };
const MAIL = ITEM_RIVETED_MAIL.id;
const CAP = ITEM_IRON_CAP.id;
const DRAUGHT = ITEM_MENDING_DRAUGHT.id;
const SCROLL = ITEM_SCROLL_OF_IDENTIFY.id;

const ROOM = ['###########', '#@........#', '#.........#', '###########'];
const D1 = ['#########', '#@.....>#', '#########'];
const D2 = ['#########', '#<.....>#', '#########'];

const one = (def: string, more: Partial<ItemInstance> = {}): ItemInstance => ({ def, qty: 1, ...more });
const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const go = (state: RunState, ...commands: Command[]) => step(state, commands, { decide: waitDecide });
const act = (actor: EntityId, action: ActionRequest): Command => ({ type: 'playerAction', actor, action });
const cmd = (type: string, actor: EntityId, rest: Record<string, unknown>): Command => ({ type, actor, ...rest }) as unknown as Command;
const defs = (e: ActorEntity) => inventoryOf(e).map((i) => i.def);

function room(party = [A, B], config: Partial<RunConfig> = { handover: HANDOVER_SWAP_CAP }): { state: RunState; members: ActorEntity[] } {
  const state = createRun({ party, depth: 1, floorText: ROOM, monsters: false, ...config }, 3);
  const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
  for (const m of members) {
    if (m.stats !== undefined) m.stats.attributes = { finesse: 2 };
    Reflect.deleteProperty(m, 'inventory');
    m.inventory = { items: [] }; clampVitals(state, m);
  }
  return { state, members };
}

/** A two-floor dungeon with the whole party standing on the down stairs of the first. */
function stairs(party = [A, B], config: Partial<RunConfig> = { handover: HANDOVER_SWAP_CAP }): { state: RunState; members: ActorEntity[] } {
  const state = createRun({ party, depth: 2, floorTexts: [D1, D2], monsters: false, ...config }, 3);
  const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
  for (const m of members) {
    Reflect.deleteProperty(m, 'inventory');
    m.inventory = { items: [] }; clampVitals(state, m);
  }
  return { state, members };
}

/** Walks each member onto the stairs and down, one after the other; returns the events. */
function descend(state: RunState, members: readonly ActorEntity[]): SimEvent[] {
  const events: SimEvent[] = [];
  for (const m of members) {
    moveEntity(state, m.id, 'd1', { x: 7, y: 1 });
    events.push(...go(state, act(m.id, { id: 'stairs', dir: 'down' })));
  }
  return events;
}

const chosen = (state: RunState, who: ActorEntity) => {
  const c = chooseRule({ state, actor: who as AiActor });
  return { action: c?.action ?? null, request: c?.request ?? null };
};

describe('the give request', () => {
  it('hands an item to an adjacent ally as an order, taking a turn, and clears the player’s mark', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [one(DRAUGHT, { chosen: 'keep' }), one(MAIL, { kit: true })] };
    const accepted = go(state, cmd('giveItem', a.id, { index: 1, to: b.id }));
    expect(ofType(accepted, 'commandRejected')).toEqual([]);
    expect(ofType(accepted, 'giveOrdered')).toMatchObject([{ actor: a.id, to: b.id, order: 'now', item: MAIL }]);
    const events = step(state, []);
    expect(ofType(events, 'ruleFired').find((e) => e.actor === a.id)).toMatchObject({ rule: { set: 'player' }, action: 'give', detail: expect.stringContaining('Your order') });
    expect(ofType(events, 'itemGiven')).toMatchObject([{ actor: a.id, to: b.id, item: MAIL, how: 'hand', by: 'order', qty: 1 }]);
    expect(defs(a)).toEqual([DRAUGHT]);
    // Mira puts it on at once on her own turn; the kit mark travelled with it.
    expect(b.inventory?.equipped?.body).toMatchObject({ def: MAIL, kit: true });
    expect(checkInvariants(state)).toEqual([]);
    // A given item loses a chosen mark.
    go(state, cmd('giveItem', a.id, { index: 0, to: b.id }));
    step(state, []);
    expect(inventoryOf(b).find((i) => i.def === DRAUGHT)?.chosen).toBeUndefined();
  });

  it('is refused with a reason: unowned, far away, full pack, wrong kind, dead or bad index', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(MAIL), one(SCROLL)] };
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 4, y: a.pos.y });
    const reason = (c: Command) => ofType(go(state, c), 'commandRejected')[0]?.reason;
    expect(reason(cmd('giveItem', a.id, { index: 0, to: b.id }))).toMatch(/not next to/);
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    expect(reason(cmd('giveItem', a.id, { index: 1, to: b.id }))).toMatch(/only gear and potions/);
    expect(reason(cmd('giveItem', a.id, { index: 5, to: b.id }))).toMatch(/no such item/);
    b.inventory = { items: [one(MAIL), one(MAIL), one(MAIL), one(MAIL)] };
    expect(reason(cmd('giveItem', a.id, { index: 0, to: b.id }))).toMatch(/can’t carry/);
    b.inventory = { items: [] };
    b.actor.hp = 0;
    expect(reason(cmd('giveItem', a.id, { index: 0, to: b.id }))).toMatch(/dead/);
    // Without the node nothing is accepted.
    const bare = room([A, B], {});
    const [x, y] = bare.members as [ActorEntity, ActorEntity];
    x.inventory = { items: [one(MAIL)] };
    moveEntity(bare.state, y.id, x.floor, { x: x.pos.x + 1, y: x.pos.y });
    expect(ofType(go(bare.state, cmd('giveItem', x.id, { index: 0, to: y.id })), 'commandRejected')[0]?.reason).toMatch(/no way to hand/);
    expect(ofType(go(bare.state, act(x.id, { id: 'give', index: 0, to: y.id })), 'itemGiven')).toEqual([]);
    expect(defs(x)).toEqual([MAIL]);
  });

  it('drops an order when the ally has moved off, without spending the turn', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [one(DRAUGHT)] };
    go(state, cmd('giveItem', a.id, { index: 0, to: b.id }));
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 5, y: a.pos.y });
    const events = step(state, []);
    expect(ofType(events, 'giveDropped')).toMatchObject([{ actor: a.id, note: expect.stringMatching(/not next to/) }]);
    expect(defs(a)).toEqual([DRAUGHT]);
    expect(a.ai?.give).toBeUndefined();
  });

  it('a possessed adventurer hands over with a plain action, labelled as the player’s', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [one(DRAUGHT)] };
    go(state, { type: 'possess', actor: a.id } as unknown as Command);
    expect(ofType(go(state, act(a.id, { id: 'give', index: 0, to: b.id })), 'itemGiven')).toMatchObject([{ by: 'order', how: 'hand' }]);
  });
});

describe('fallen participants in queued gives', () => {
  it.each(['giver', 'recipient'] as const)('cancels a fallen %s once at the single survivor stairs, including after reload', (fallen) => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT)] };
    go(state, cmd('queueGive', a.id, { index: 0, to: b.id }));
    const dead = fallen === 'giver' ? a : b;
    const survivor = fallen === 'giver' ? b : a;
    dead.actor.hp = 0;
    expect(snapshot(state).domains.items.members[a.id]?.share?.gives[0]).toContain(`${dead.adventurer?.name} has fallen`);
    const copy = deserialize(serialize(state));
    const livingCopy = getEntity(copy, survivor.id) as ActorEntity;
    const events = descend(copy, [livingCopy]);
    expect(ofType(events, 'giveDropped')).toMatchObject([{ actor: a.id, note: expect.stringContaining(`${dead.adventurer?.name} has fallen`) }]);
    expect(ofType(events, 'itemGiven')).toEqual([]);
    expect(inventoryOf(getEntity(copy, a.id))).toHaveLength(1);
    expect(getEntity(copy, a.id).ai?.gives).toBeUndefined();
    const again = deserialize(serialize(copy));
    moveEntity(again, survivor.id, 'd2', { x: 1, y: 1 });
    expect(ofType(go(again, act(survivor.id, { id: 'stairs', dir: 'up' })), 'giveDropped')).toEqual([]);
  });

  it('keeps an unidentified item secret in the fallen warning and unqueue event', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT, { identified: false })] };
    go(state, cmd('queueGive', a.id, { index: 0, to: b.id }));
    b.actor.hp = 0;
    const warning = snapshot(state).domains.items.members[a.id]?.share?.gives[0] ?? '';
    expect(warning).toContain('Mira has fallen');
    expect(warning).not.toContain(ITEM_MENDING_DRAUGHT.name);
    const event = ofType(go(state, cmd('unqueueGive', a.id, { index: 0 })), 'giveOrdered')[0];
    expect(event).toMatchObject({ order: 'unqueue' });
    expect(event).not.toHaveProperty('item');
    expect(event?.name).not.toBe(ITEM_MENDING_DRAUGHT.name);
  });

  it('honors capacity and transfer allowance after Call Back revives a recipient', () => {
    const { state, members } = stairs([loreConfig(), B], { handover: 1, townSupplies: [{ item: ITEM_CALLING_SALT.id, qty: 1 }] });
    const [lore, recipient] = members as [ActorEntity, ActorEntity];
    lore.inventory = { items: [one(DRAUGHT), one(ITEM_CALLING_SALT.id), one(CAP)] };
    recipient.inventory = { items: [] };
    moveEntity(state, lore.id, 'd1', { x: 3, y: 1 });
    moveEntity(state, recipient.id, 'd1', { x: 4, y: 1 });
    go(state, cmd('queueGive', lore.id, { index: 0, to: recipient.id }));
    dropPartyMember(state, recipient as AiActor);
    expect(snapshot(state).domains.items.members[lore.id]?.share?.gives[0]).toContain('fallen');
    const revived = step(state, [], { decide: ({ actor }) => actor.id === lore.id ? { id: 'cast', ability: ABILITY_CALL_BACK.id, target: recipient.id } : { id: 'wait' } });
    expect(ofType(revived, 'revived')).toHaveLength(1);
    expect(snapshot(state).domains.items.members[lore.id]?.share?.gives[0]).not.toContain('fallen');
    go(state, cmd('queueGive', lore.id, { index: 1, to: recipient.id }));
    recipient.inventory = { items: [{ def: DRAUGHT, qty: 100 }] };
    const events = descend(state, members);
    expect(ofType(events, 'giveDropped')).toHaveLength(2);
    expect(ofType(events, 'giveDropped').every((event) => event.note.includes('waits for the next stairs'))).toBe(true);
    expect(lore.ai?.gives).toHaveLength(2);
    recipient.inventory = { items: [] };
    for (const m of members) moveEntity(state, m.id, 'd2', { x: 1, y: 1 });
    const up = members.flatMap((m) => go(state, act(m.id, { id: 'stairs', dir: 'up' })));
    expect(ofType(up, 'itemGiven')).toMatchObject([{ actor: lore.id, to: recipient.id, item: DRAUGHT, by: 'order' }]);
    expect(ofType(up, 'giveDropped')).toMatchObject([{ note: expect.stringContaining('no more this time') }]);
    expect(lore.ai?.gives).toHaveLength(1);
  });

  it('waits for all survivors, names both fallen participants, and keeps other orders', () => {
    const { state, members } = stairs([A, B, C, { ...A, name: 'Dara' }]);
    const [a, b, c, d] = members as [ActorEntity, ActorEntity, ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT)] };
    c.inventory = { items: [one(CAP)] };
    go(state, cmd('queueGive', a.id, { index: 0, to: b.id }));
    go(state, cmd('queueGive', c.id, { index: 0, to: d.id }));
    a.actor.hp = 0;
    b.actor.hp = 0;
    expect(snapshot(state).domains.items.members[a.id]?.share?.gives[0]).toContain('Brannoc and Mira have fallen');
    expect(ofType(descend(state, [c]), 'giveDropped')).toEqual([]);
    expect(a.ai?.gives).toHaveLength(1);
    const events = descend(state, [d]);
    expect(ofType(events, 'giveDropped')).toMatchObject([{ note: expect.stringContaining('Brannoc and Mira have fallen') }]);
    expect(ofType(events, 'itemGiven')).toMatchObject([{ actor: c.id, to: d.id, by: 'order' }]);
  });

  it('drops each affected order once on ascent and leaves the pack intact', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    descend(state, members);
    a.inventory = { items: [one(DRAUGHT), one(CAP)] };
    for (const index of [0, 1]) go(state, cmd('queueGive', a.id, { index, to: b.id }));
    b.actor.hp = 0;
    moveEntity(state, a.id, 'd2', { x: 1, y: 1 });
    const events = go(state, act(a.id, { id: 'stairs', dir: 'up' }));
    expect(ofType(events, 'giveDropped')).toHaveLength(2);
    expect(a.ai?.gives).toBeUndefined();
    expect(defs(a)).toEqual([DRAUGHT, CAP]);
  });

  it('keeps the original queue order when a recipient revives', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT), one(CAP)] };
    for (const index of [1, 0]) go(state, cmd('queueGive', a.id, { index, to: b.id }));
    b.actor.hp = 0;
    expect(snapshot(state).domains.items.members[a.id]?.share?.gives[0]).toContain('Mira has fallen');
    b.actor.hp = 1;
    expect(snapshot(state).domains.items.members[a.id]?.share?.gives[0]).not.toContain('fallen');
    expect(ofType(descend(state, members), 'itemGiven').map((e) => e.item)).toEqual([CAP, DRAUGHT]);
  });

  it('allows manual cancellation while the giver is fallen and clears the warning on revival', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT), one(CAP)] };
    go(state, cmd('queueGive', a.id, { index: 0, to: b.id }));
    go(state, cmd('queueGive', a.id, { index: 1, to: b.id }));
    a.actor.hp = 0;
    expect(ofType(go(state, cmd('unqueueGive', a.id, { index: 1 })), 'giveOrdered')).toMatchObject([{ order: 'unqueue' }]);
    a.actor.hp = 1;
    expect(snapshot(state).domains.items.members[a.id]?.share?.gives[0]).not.toContain('fallen');
    expect(ofType(descend(state, members), 'itemGiven')).toMatchObject([{ item: DRAUGHT, by: 'order' }]);
  });
});

describe('the floor-change swap', () => {
  it('runs once, when the whole living party has arrived, with no turn spent', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(MAIL)] };
    b.inventory = { items: [] };
    a.inventory.equipped = { body: one(MAIL) };
    moveEntity(state, a.id, 'd1', { x: 7, y: 1 });
    const first = go(state, act(a.id, { id: 'stairs', dir: 'down' }));
    expect(ofType(first, 'itemGiven')).toEqual([]);
    moveEntity(state, b.id, 'd1', { x: 7, y: 1 });
    const second = go(state, act(b.id, { id: 'stairs', dir: 'down' }));
    expect(ofType(second, 'itemGiven')).toMatchObject([{ actor: a.id, to: b.id, item: MAIL, how: 'swap', by: 'ai', why: expect.stringContaining('clear upgrade for Mira') }]);
    expect(defs(b)).toEqual([MAIL]);
    expect(defs(a)).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('runs queued gives first, counts them against the receiver’s cap, and leaves the rest queued', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT), one(CAP), one(MAIL, { enchant: 1 }), one(DRAUGHT, { blessing: 'blessed' })] };
    b.inventory = { items: [] };
    for (const index of [0, 1, 2]) go(state, cmd('queueGive', a.id, { index, to: b.id }));
    expect(a.ai?.gives).toHaveLength(3);
    const events = descend(state, members);
    const given = ofType(events, 'itemGiven');
    expect(given.map((e) => [e.item, e.by, e.how])).toEqual([
      [DRAUGHT, 'order', 'swap'],
      [CAP, 'order', 'swap'],
    ]);
    expect(given.length).toBe(HANDOVER_SWAP_CAP);
    expect(ofType(events, 'giveDropped')).toMatchObject([{ note: expect.stringMatching(/no more this time/) }]);
    // The third waits for the next stairs.
    expect(a.ai?.gives).toHaveLength(1);
    expect(b.inventory?.items).toHaveLength(HANDOVER_SWAP_CAP);
  });

  it('does not count mid-floor hand-overs against the cap', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [one(DRAUGHT), one(DRAUGHT, { blessing: 'blessed' }), one('item.quickstep_tonic')] };
    for (let i = 0; i < 3; i++) {
      go(state, cmd('giveItem', a.id, { index: 0, to: b.id }));
      step(state, []);
    }
    expect(b.inventory?.items).toHaveLength(3);
  });

  it('lets a player unqueue a give, and drops one whose item is gone', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT), one(CAP)] };
    go(state, cmd('queueGive', a.id, { index: 0, to: b.id }));
    go(state, cmd('queueGive', a.id, { index: 1, to: b.id }));
    expect(ofType(go(state, cmd('unqueueGive', a.id, { index: 0 })), 'giveOrdered')).toMatchObject([{ order: 'unqueue', item: DRAUGHT }]);
    expect(a.ai?.gives).toHaveLength(1);
    a.inventory = { items: [] };
    const events = descend(state, members);
    expect(ofType(events, 'giveDropped')).toMatchObject([{ note: expect.stringMatching(/no longer in the pack/) }]);
    expect(a.ai?.gives).toBeUndefined();
  });

  it('never hands anything over without the node', () => {
    const { state, members } = stairs([A, B], {});
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(MAIL)], equipped: { body: one(MAIL) } };
    b.inventory = { items: [] };
    const events = descend(state, members);
    expect(ofType(events, 'itemGiven')).toEqual([]);
    expect(defs(a)).toEqual([MAIL]);
  });
});

describe('the AI', () => {
  it('hands Borrowed Hour from a Scout to a willing Tank only when safe', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    if (a.ai?.tactics === undefined) throw Error('missing tactics');
    a.ai.tactics = { ...a.ai.tactics, role: 'tactic.scout' };
    a.inventory = { items: [one('item.garnet_signet', { artifact: 'artifact.borrowed_hour', blessing: 'cursed' })] };
    const hp = b.actor.hp;
    b.actor.hp = 1;
    expect(chosen(state, a).action).not.toBe('act.hand_over_gear');
    b.actor.hp = hp;
    expect(chosen(state, a).action).toBe('act.hand_over_gear');
    step(state, []);
    expect(b.inventory?.equipped?.ring1).toMatchObject({ artifact: 'artifact.borrowed_hour', blessing: 'cursed' });
  });

  it('hands a spare gear piece to an ally who gets a clear upgrade, mid-floor, only when calm', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [one(MAIL)], equipped: { body: one(MAIL) } };
    expect(chosen(state, a)).toMatchObject({ action: 'act.hand_over_gear', request: { id: 'give', index: 0, to: b.id, qty: 1 } });
    // Not next to the ally: it keeps the spare.
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 5, y: a.pos.y });
    expect(chosen(state, a).action).not.toBe('act.hand_over_gear');
  });

  it('keeps a kit piece, a kept item, a known-cursed one and anything the carrier would wear itself', () => {
    for (const spare of [one(MAIL, { kit: true }), one(MAIL, { chosen: 'keep' }), one(MAIL, { blessing: 'cursed' })]) {
      const { state, members } = room();
      const [a, b] = members as [ActorEntity, ActorEntity];
      moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
      a.inventory = { items: [spare], equipped: { body: one(MAIL) } };
      expect(chosen(state, a).action, JSON.stringify(spare)).not.toBe('act.hand_over_gear');
    }
    // The carrier has nothing on: it wears the mail itself instead of giving it away.
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [one(MAIL)] };
    expect(chosen(state, a).action).toBe('act.equip_upgrade');
  });

  it('hands the surplus to an adjacent ally with room before dropping, else drops', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [one(MAIL), one(MAIL, { blessing: 'blessed' }), one(MAIL, { enchant: 1 }), one(DRAUGHT)], equipped: { body: one(MAIL, { enchant: 3 }) } };
    expect(chosen(state, a)).toMatchObject({ action: 'act.hand_over_surplus', request: { id: 'give', to: b.id } });
    // Nobody adjacent: the usual drop follows.
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 6, y: a.pos.y });
    expect(chosen(state, a).action).toBe('act.drop_lowest');
    // The ally has no room: the usual drop follows too.
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    b.inventory = { items: [one(MAIL), one(MAIL), one(MAIL), one(MAIL)] };
    expect(chosen(state, a).action).toBe('act.drop_lowest');
  });

  it('hands surplus on the stairs to any ally with room, within the cap', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(MAIL), one(MAIL, { blessing: 'blessed' }), one(MAIL, { enchant: 1 }), one(DRAUGHT)], equipped: { body: one(MAIL, { enchant: 3 }) } };
    b.inventory = { items: [] };
    const events = descend(state, members);
    expect(ofType(events, 'itemGiven').length).toBeGreaterThan(0);
    expect(ofType(events, 'itemGiven').length).toBeLessThanOrEqual(HANDOVER_SWAP_CAP);
    for (const e of ofType(events, 'itemGiven')) expect(e.why).toBeDefined();
  });

  it('does not ping-pong: stairs up and down again move nothing back', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(MAIL)], equipped: { body: one(MAIL) } };
    b.inventory = { items: [] };
    descend(state, members);
    expect(defs(b)).toEqual([MAIL]);
    let moved = 0;
    for (let i = 0; i < 6; i++) {
      for (const m of members) {
        const up = i % 2 === 0;
        const at = up ? { x: 1, y: 1 } : { x: 7, y: 1 };
        moveEntity(state, m.id, m.floor, at);
        moved += ofType(go(state, act(m.id, { id: 'stairs', dir: up ? 'up' : 'down' })), 'itemGiven').length;
      }
      step(state, []);
    }
    // Mira wears the mail she was given on her own turn, so nothing is left to pass back.
    expect(moved).toBe(0);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('secrecy and saves', () => {
  it('chooses the same whatever an unidentified piece hides', () => {
    const picks = [one(MAIL, { identified: false }), one(MAIL, { identified: false, enchant: 3 }), one(MAIL, { identified: false, blessing: 'cursed' }), one(CAP, { identified: false, enchant: -2 })];
    const results = picks.map((spare) => {
      const { state, members } = room();
      const [a, b] = members as [ActorEntity, ActorEntity];
      moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
      a.inventory = { items: [spare], equipped: { body: one(MAIL) } };
      const c = chosen(state, a);
      return { def: spare.def, ...c };
    });
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toEqual(results[2]);
    // And the swap does the same.
    const swaps = [one(MAIL, { identified: false }), one(MAIL, { identified: false, enchant: 3 })].map((spare) => {
      const { state, members } = stairs();
      const [a, b] = members as [ActorEntity, ActorEntity];
      a.inventory = { items: [spare], equipped: { body: one(MAIL) } };
      b.inventory = { items: [] };
      return ofType(descend(state, members), 'itemGiven').map((e) => [e.item, e.name, e.identified, e.how, e.why]);
    });
    expect(swaps[0]).toEqual(swaps[1]);
  });

  it('words an unidentified give with no Codex link', () => {
    const text = ITEMS_LOG_TEXT.itemGiven.text(
      { type: 'itemGiven', turn: 1, actor: 1, to: 2, item: DRAUGHT, name: 'Cloudy red vial', identified: false, qty: 1, how: 'swap', by: 'ai', floor: 'd1', pos: { x: 0, y: 0 } },
      (id) => (id === 1 ? 'Mira' : 'Bram'),
    );
    expect(text).toEqual(['On the stairs, Mira passes ', 'Cloudy red vial', ' to Bram.']);
  });

  it('survives a save with a pending hand-over and queued gives, and shows them in the snapshot', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [one(DRAUGHT), one(CAP)] };
    go(state, cmd('giveItem', a.id, { index: 0, to: b.id }), cmd('queueGive', a.id, { index: 1, to: b.id }));
    const copy = deserialize(serialize(state));
    expect((getEntity(copy, a.id) as ActorEntity).ai?.give).toBeDefined();
    expect((getEntity(copy, a.id) as ActorEntity).ai?.gives).toHaveLength(1);
    const view = snapshot(copy).domains.items.members[a.id];
    expect(view?.share).toMatchObject({ cap: HANDOVER_SWAP_CAP, give: expect.stringContaining('Mira'), gives: [expect.stringContaining('Mira')] });
    expect(view?.items.every((i) => i.handable === true)).toBe(true);
    expect(view?.share?.allies[0]).toMatchObject({ id: b.id, adjacent: true });
    // Without the node the view has nothing about it.
    const bare = room([A, B], {});
    expect(snapshot(bare.state).domains.items.members[(bare.members[0] as ActorEntity).id]?.share).toBeUndefined();
  });

  it('three adventurers: the receiver cap is per receiver', () => {
    const { state, members } = stairs([A, B, C]);
    const [a, b, c] = members as [ActorEntity, ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT), one(CAP), one(DRAUGHT, { blessing: 'blessed' })] };
    for (const index of [0, 1, 2]) go(state, cmd('queueGive', a.id, { index, to: b.id }));
    go(state, cmd('queueGive', a.id, { index: 0, to: c.id }));
    expect(ofType(descend(state, members), 'itemGiven')).toHaveLength(HANDOVER_SWAP_CAP + 0);
    expect(a.ai?.gives?.length ?? 0).toBeGreaterThan(0);
  });
});

describe('whole runs with the node owned', () => {
  it('stay valid and save cleanly in generated dungeons (no one needs a hand-over in most of them)', () => {
    for (const seed of [1, 2, 3]) {
      const state = createRun({ party: [A, B, C], depth: 3, handover: HANDOVER_SWAP_CAP }, seed);
      let ended = false;
      for (let turns = 1; !ended && turns <= 2500; turns++) {
        const events = step(state, []);
        ended = ofType(events, 'runEnded').length > 0;
        if (turns % 200 === 0) expect(checkInvariants(state), `seed ${seed}`).toEqual([]);
      }
      expect(checkInvariants(state), `seed ${seed}`).toEqual([]);
      expect(deserialize(serialize(state)).turn).toBe(state.turn);
    }
  }, 60_000);
});
