/**
 * The party stash (ETH-245, the Smithy's Quartermaster's Cache): a shared container beside the packs, with its room, its four
 * actions, the baseline rules, the stairs pass, the player's orders, the half-price sale on a wipe, secrecy and saves.
 * Fixed seeds, hand-built floors.
 */
import { describe, expect, it } from 'vitest';
import {
  CLASS_VANGUARD,
  defineClass,
  ENCHANT_KEEN,
  GEAR_FAMILIES,
  ITEM_ARMING_SWORD,
  ITEM_IRON_CAP,
  ITEM_MENDING_DRAUGHT,
  ITEM_RIVETED_MAIL,
  ITEM_ROUND_SHIELD,
  ITEM_SCROLL_OF_IDENTIFY,
  ITEM_SHORTBOW,
} from '../../src/content';
import { applyRunResult, checkProfile, newProfile } from '../../src/meta';
import {
  bestUpgrade,
  carryLimit,
  carryWeight,
  checkInvariants,
  chooseRule,
  createRun,
  deserialize,
  getEntity,
  HANDOVER_SWAP_CAP,
  inventoryOf,
  itemDef,
  moveEntity,
  runResult,
  serialize,
  snapshot,
  spawnMonster,
  STASH_SHARE,
  stashItems,
  stashLimit,
  stashWeight,
  step,
  TROPHIES,
  validateAction,
  VICTORY_CHECKS,
  waitDecide,
  clampVitals,
} from '../../src/sim';
import { ACT_STASH_EQUIP_UPGRADE } from '../../src/sim/items/stashRules';
import type { ActionRequest, ActorEntity, AiActor, Command, EntityId, ItemInstance, RunConfig, RunState, SimEvent, VictoryCheck } from '../../src/sim';

defineClass({ ...CLASS_VANGUARD, id: 'class.test_stash', name: 'Stasher', proficiencies: [...GEAR_FAMILIES], abilities: [], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });
const A = { name: 'Brannoc', classId: 'class.test_stash', raceId: 'race.human' };
const B = { name: 'Mira', classId: 'class.test_stash', raceId: 'race.human' };
const MAIL = ITEM_RIVETED_MAIL.id;
const CAP = ITEM_IRON_CAP.id;
const SWORD = ITEM_ARMING_SWORD.id;
const SHIELD = ITEM_ROUND_SHIELD.id;
const SHORTBOW = ITEM_SHORTBOW.id;
const DRAUGHT = ITEM_MENDING_DRAUGHT.id;
const SCROLL = ITEM_SCROLL_OF_IDENTIFY.id;
const NODE: Partial<RunConfig> = { handover: HANDOVER_SWAP_CAP, stash: STASH_SHARE };

const ROOM = ['###########', '#@........#', '#.........#', '###########'];
const D1 = ['#########', '#@.....>#', '#########'];
const D2 = ['#########', '#<.....>#', '#########'];

const one = (def: string, more: Partial<ItemInstance> = {}): ItemInstance => ({ def, qty: 1, ...more });
const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const go = (state: RunState, ...commands: Command[]) => step(state, commands, { decide: waitDecide });
const act = (actor: EntityId, action: ActionRequest): Command => ({ type: 'playerAction', actor, action });
const cmd = (type: string, actor: EntityId, rest: Record<string, unknown>): Command => ({ type, actor, ...rest }) as unknown as Command;
const stashDefs = (state: RunState) => stashItems(state).map((i) => i.def);

function room(party = [A, B], config: Partial<RunConfig> = NODE): { state: RunState; members: ActorEntity[] } {
  const state = createRun({ party, depth: 1, floorText: ROOM, monsters: false, ...config }, 3);
  const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
  for (const m of members) {
    if (m.stats !== undefined) m.stats.attributes = { finesse: 2 };
    Reflect.deleteProperty(m, 'inventory');
    m.inventory = { items: [] }; clampVitals(state, m);
  }
  return { state, members };
}

function stairs(party = [A, B], config: Partial<RunConfig> = NODE): { state: RunState; members: ActorEntity[] } {
  const state = createRun({ party, depth: 2, floorTexts: [D1, D2], monsters: false, ...config }, 3);
  const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
  for (const m of members) {
    Reflect.deleteProperty(m, 'inventory');
    m.inventory = { items: [] }; clampVitals(state, m);
  }
  return { state, members };
}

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
const reason = (state: RunState, who: ActorEntity, action: ActionRequest) => validateAction(state, who, action);

/** Pads `who`'s pack with plain mail until it is over its limit. */
function overload(state: RunState, who: ActorEntity, ...first: ItemInstance[]): void {
  const items = [...first];
  const weight = (): number => items.reduce((n, i) => n + itemDef(i).weight * i.qty, 0);
  while (weight() <= carryLimit(state, who)) items.push(one(MAIL));
  who.inventory = { items, ...(who.inventory?.equipped === undefined ? {} : { equipped: who.inventory.equipped }) };
}

describe('the stash model', () => {
  it('exists only with the node and holds the living party’s pooled carry limit', () => {
    const { state, members } = room();
    expect(stashItems(state)).toEqual([]);
    expect(stashLimit(state)).toBe(Math.floor(STASH_SHARE * members.reduce((n, m) => n + carryLimit(state, m), 0)));
    const bare = room([A, B], {});
    expect(bare.state.domains.items.stash).toBeUndefined();
    expect(stashLimit(bare.state)).toBe(0);
  });

  it('shrinks when someone falls: nothing is lost, and nothing more goes in until there is room', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    const full = stashLimit(state);
    // Fill the stash close to the brim with plain mail (it is the same weight each).
    const mail = itemDef(one(MAIL)).weight;
    state.domains.items.stash = Array.from({ length: Math.floor(full / mail) }, (_, i) => one(MAIL, { enchant: i }));
    const held = stashItems(state).length;
    b.actor.hp = 0;
    expect(stashLimit(state)).toBeLessThan(full);
    expect(stashItems(state)).toHaveLength(held);
    a.inventory = { items: [one(MAIL)] };
    expect(reason(state, a, { id: 'stash', index: 0 })).toMatch(/stash is full/);
    // Take some out and there is room again.
    state.domains.items.stash = [];
    expect(reason(state, a, { id: 'stash', index: 0 })).toBeNull();
  });
});

describe('the actions', () => {
  it('refuse with a reason: unowned, dead, wrong kind, full stash, full pack, bad index or count', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(MAIL), one(SCROLL), one(DRAUGHT, { qty: 2 } as Partial<ItemInstance>)] };
    expect(reason(state, a, { id: 'stash', index: 1 })).toMatch(/only gear and potions/);
    expect(reason(state, a, { id: 'stash', index: 9 })).toMatch(/no such item/);
    expect(reason(state, a, { id: 'stash', index: 2, qty: 5 })).toMatch(/only 2 to stash/);
    expect(reason(state, a, { id: 'unstash', stashIndex: 0 })).toMatch(/no such item in the stash/);
    // A full pack can't take a withdrawal.
    state.domains.items.stash = [one(MAIL)];
    overload(state, a);
    expect(reason(state, a, { id: 'unstash', stashIndex: 0 })).toMatch(/pack is full/);
    // The dead can't use it.
    a.actor.hp = 0;
    expect(reason(state, a, { id: 'stash', index: 0 })).toMatch(/dead/);
    // Without the node nothing is accepted.
    const bare = room([A, B], {});
    const [b0] = bare.members as [ActorEntity];
    b0.inventory = { items: [one(MAIL)] };
    expect(reason(bare.state, b0, { id: 'stash', index: 0 })).toMatch(/no stash/);
  });

  it('moves an item intact, clears the player’s mark and spends a turn', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    const piece = one(DRAUGHT, { kit: true, chosen: 'keep', blessing: 'cursed', identified: false });
    a.inventory = { items: [piece] };
    if (a.ai !== undefined) a.ai.possessed = true;
    const events = go(state, act(a.id, { id: 'stash', index: 0 }));
    expect(ofType(events, 'itemStashed')).toMatchObject([{ actor: a.id, item: DRAUGHT, qty: 1, how: 'turn', by: 'order', identified: false }]);
    expect(inventoryOf(a)).toEqual([]);
    expect(stashItems(state)).toEqual([{ def: DRAUGHT, qty: 1, kit: true, blessing: 'cursed', identified: false }]);
    // Mira takes it out: still intact, in her pack.
    if (a.ai !== undefined) Reflect.deleteProperty(a.ai, 'possessed');
    if (b.ai !== undefined) b.ai.possessed = true;
    const taken = go(state, act(b.id, { id: 'unstash', stashIndex: 0 }));
    expect(ofType(taken, 'itemTaken')).toMatchObject([{ actor: b.id, item: DRAUGHT, how: 'turn', by: 'order' }]);
    expect(inventoryOf(b)).toEqual([{ def: DRAUGHT, qty: 1, kit: true, blessing: 'cursed', identified: false }]);
    expect(stashItems(state)).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('wears a piece straight from the stash, parking what it replaced in the pack', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [], equipped: { body: one(MAIL) } };
    state.domains.items.stash = [one(MAIL, { enchant: 2 })];
    const events = go(state, act(a.id, { id: 'equipStash', stashIndex: 0 }));
    expect(ofType(events, 'itemTaken')).toMatchObject([{ actor: a.id, use: 'equip' }]);
    expect(ofType(events, 'equipped')).toHaveLength(1);
    expect(a.inventory?.equipped?.body?.enchant).toBe(2);
    expect(stashItems(state)).toEqual([]);
    expect(inventoryOf(a)).toEqual([one(MAIL)]);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('puts the replaced piece in the stash when the pack has no room for it', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [], equipped: { body: one(MAIL) } };
    overload(state, a);
    // The pack is over its limit: whatever the equip returns doesn't fit.
    state.domains.items.stash = [one(MAIL, { enchant: 2 })];
    go(state, act(a.id, { id: 'equipStash', stashIndex: 0 }));
    expect(a.inventory?.equipped?.body?.enchant).toBe(2);
    expect(stashDefs(state)).toEqual([MAIL]);
    expect(stashItems(state)[0]?.enchant).toBeUndefined();
  });

  it('deposits replaced gear directly in equipStash without displacing identical chosen: keep pack copies (ETH-275)', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [], equipped: { body: one(MAIL) } };
    overload(state, a, one(MAIL, { chosen: 'keep' }));
    state.domains.items.stash = [one(MAIL, { enchant: 2 })];
    const events = go(state, act(a.id, { id: 'equipStash', stashIndex: 0 }));
    expect(ofType(events, 'itemStashed')).toHaveLength(1);
    expect(a.inventory?.equipped?.body?.enchant).toBe(2);
    expect(inventoryOf(a)[0]).toEqual(one(MAIL, { chosen: 'keep' }));
    expect(stashItems(state)).toEqual([one(MAIL)]);
    expect(checkInvariants(state)).toEqual([]);

    // Two-handed swap with order: true replaces both mainHand and offHand while keeping identical chosen: 'keep' copies in pack.
    const twoHand = room([A]);
    const [b] = twoHand.members as [ActorEntity];
    b.inventory = { items: [], equipped: { mainHand: one(SWORD), offHand: one(SHIELD) } };
    overload(twoHand.state, b, one(SWORD, { chosen: 'keep' }), one(SHIELD, { chosen: 'keep' }));
    twoHand.state.domains.items.stash = [one(SHORTBOW, { enchant: 1 })];
    const ordered = go(twoHand.state, cmd('orderStash', b.id, { order: 'equip', index: 0 }));
    expect(ofType(ordered, 'commandRejected')).toEqual([]);
    const bowEvents = step(twoHand.state, []);
    expect(ofType(bowEvents, 'itemStashed')).toHaveLength(2);
    expect(b.inventory?.equipped?.mainHand).toEqual(one(SHORTBOW, { enchant: 1, chosen: 'keep' }));
    expect(b.inventory?.equipped?.offHand).toBeUndefined();
    expect(inventoryOf(b)[0]).toEqual(one(SWORD, { chosen: 'keep' }));
    expect(inventoryOf(b)[1]).toEqual(one(SHIELD, { chosen: 'keep' }));
    expect(stashItems(twoHand.state)).toEqual([one(SHIELD), one(SWORD)]);
    expect(checkInvariants(twoHand.state)).toEqual([]);
  });

  it('quaffs a potion from the stash in a fight, and wearing waits for calm', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.actor.hp = Math.max(1, a.actor.hp - 6);
    const hp = a.actor.hp;
    state.domains.items.stash = [one(DRAUGHT, { qty: 2 }), one(MAIL)];
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: a.pos.x + 3, y: a.pos.y });
    expect(reason(state, a, { id: 'equipStash', stashIndex: 1 })).toMatch(/enemy is in sight/);
    expect(reason(state, a, { id: 'stash', index: 0 })).not.toBeNull();
    const events = go(state, act(a.id, { id: 'quaffStash', stashIndex: 0 }));
    expect(ofType(events, 'itemTaken')).toMatchObject([{ actor: a.id, use: 'quaff' }]);
    expect(ofType(events, 'used')).toHaveLength(1);
    expect(a.actor.hp).toBeGreaterThan(hp);
    expect(stashItems(state)[0]?.qty).toBe(1);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('the AI', () => {
  it('puts the surplus in the stash before handing it over, salvaging or dropping it, only when calm', () => {
    const { state, members } = room();
    const [a, b] = members as [ActorEntity, ActorEntity];
    moveEntity(state, b.id, a.floor, { x: a.pos.x + 1, y: a.pos.y });
    a.inventory = { items: [], equipped: { body: one(MAIL, { enchant: 9 }) } };
    overload(state, a, one(DRAUGHT));
    expect(chosen(state, a)).toMatchObject({ action: 'act.stash_deposit_surplus', request: { id: 'stash' } });
    // A fight: the stash waits, the hand-over (also calm-free) or drop follows.
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: a.pos.x + 4, y: a.pos.y });
    expect(chosen(state, a).action).not.toBe('act.stash_deposit_surplus');
    // Without the node it never fires.
    const bare = room([A, B], { handover: HANDOVER_SWAP_CAP });
    (bare.members[0] as ActorEntity).inventory = { items: [], equipped: { body: one(MAIL, { enchant: 9 }) } };
    overload(bare.state, bare.members[0] as ActorEntity, one(DRAUGHT));
    expect(chosen(bare.state, bare.members[0] as ActorEntity).action).not.toBe('act.stash_deposit_surplus');
  });

  it('wears a clear upgrade from the stash, calm only, and it does not come back', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [], equipped: { body: one(MAIL) } };
    state.domains.items.stash = [one(MAIL, { enchant: 3 })];
    // Known enchant (identified) beats the worn plain mail.
    expect(chosen(state, a)).toMatchObject({ action: 'act.stash_equip_upgrade', request: { id: 'equipStash', stashIndex: 0 } });
    const events = step(state, []);
    expect(ofType(events, 'itemTaken').filter((e) => e.actor === a.id)).toMatchObject([{ use: 'equip', by: 'ai' }]);
    expect(a.inventory?.equipped?.body?.enchant).toBe(3);
    for (let i = 0; i < 40; i++) step(state, []);
    expect(stashItems(state).filter((i) => i.enchant === 3)).toEqual([]);
    expect(a.inventory?.equipped?.body?.enchant).toBe(3);
  });

  it('keeps a stash upgrade for the enemy-free moment', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [], equipped: { body: one(MAIL) } };
    state.domains.items.stash = [one(MAIL, { enchant: 3 })];
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: a.pos.x + 3, y: a.pos.y });
    expect(chosen(state, a).action).not.toBe('act.stash_equip_upgrade');
  });

  it('drinks healing from its own pack first, then the stash, in a fight too', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.actor.hp = 2;
    a.actor.mp = 0;
    Reflect.deleteProperty(a, 'abilities');
    state.domains.items.stash = [one(DRAUGHT)];
    a.inventory = { items: [] };
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: a.pos.x + 3, y: a.pos.y });
    expect(chosen(state, a)).toMatchObject({ action: 'act.quaff_stashed', request: { id: 'quaffStash', stashIndex: 0 } });
    a.inventory = { items: [one(DRAUGHT)] };
    expect(chosen(state, a)).toMatchObject({ action: 'act.quaff_healing' });
  });

  it('skips a possessed adventurer and never ping-pongs over many floors and turns', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(MAIL, { enchant: 1 })], equipped: { body: one(MAIL) } };
    b.inventory = { items: [] };
    let moved = 0;
    for (let i = 0; i < 6; i++) {
      for (const m of members) {
        const up = i % 2 === 0;
        moveEntity(state, m.id, m.floor, up ? { x: 1, y: 1 } : { x: 7, y: 1 });
        const events = go(state, act(m.id, { id: 'stairs', dir: up ? 'up' : 'down' }));
        moved += ofType(events, 'itemStashed').length + ofType(events, 'itemTaken').length;
      }
      for (let t = 0; t < 40; t++) step(state, []);
    }
    expect(moved).toBeLessThanOrEqual(2);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('respects a known Scroll of Identify in the real pack (and never an unknown-type one) when testing stash upgrades (ETH-275)', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    state.domains.items.identifiedTypes.push(SCROLL);
    a.inventory = { items: [one(SCROLL)] };
    state.domains.items.stash = [one(SWORD, { identified: false })];
    // Known Scroll of Identify holds back ACT_STASH_EQUIP_UPGRADE and instead identifies the stash sword first.
    expect(ACT_STASH_EQUIP_UPGRADE.resolve({ state, actor: a as AiActor }, null)).toBeNull();
    expect(chosen(state, a)).toMatchObject({ action: 'act.use_identify' });

    // Unknown-type scroll does not leak or block stash upgrades.
    const unknown = room();
    const [u] = unknown.members as [ActorEntity, ActorEntity];
    u.inventory = { items: [one(SCROLL, { identified: false })] };
    unknown.state.domains.items.stash = [one(SWORD, { identified: false })];
    expect(ACT_STASH_EQUIP_UPGRADE.resolve({ state: unknown.state, actor: u as AiActor }, null)).toMatchObject({ request: { id: 'equipStash', stashIndex: 0 } });
  });

  it('respects Range-preferred weapons in both the real pack and the stash, and identifies then equips stash gear across turns (ETH-275)', () => {
    // 1. Back line wearing melee sword with identified Shortbow in real pack rejects stronger melee sword in stash, unless the bow is pinned keep.
    const withPackBow = room();
    const [a1] = withPackBow.members as [ActorEntity, ActorEntity];
    if (a1.ai?.tactics !== undefined) a1.ai.tactics = { ...a1.ai.tactics, range: 'tactic.back_line' };
    a1.inventory = { items: [one(SHORTBOW)], equipped: { mainHand: one(SWORD) } };
    withPackBow.state.domains.items.stash = [one(SWORD, { enchant: 4 })];
    expect(bestUpgrade(withPackBow.state, a1, { swaps: true, candidates: stashItems(withPackBow.state) })).toBeNull();
    expect(ACT_STASH_EQUIP_UPGRADE.resolve({ state: withPackBow.state, actor: a1 as AiActor }, null)).toBeNull();

    a1.inventory.items = [one(SHORTBOW, { chosen: 'keep' })];
    expect(bestUpgrade(withPackBow.state, a1, { swaps: true, candidates: stashItems(withPackBow.state) })).toMatchObject({ index: 0, slot: 'mainHand' });
    expect(ACT_STASH_EQUIP_UPGRADE.resolve({ state: withPackBow.state, actor: a1 as AiActor }, null)).toMatchObject({ request: { id: 'equipStash', stashIndex: 0 } });
    a1.inventory.items.push(one(SWORD, { enchant: 4 }));
    expect(bestUpgrade(withPackBow.state, a1, { swaps: true })).toMatchObject({ index: 1, slot: 'mainHand' });

    // 2. Back line with empty pack and both Shortbow + stronger melee sword in stash picks the Shortbow.
    const bothInStash = room();
    const [a2] = bothInStash.members as [ActorEntity, ActorEntity];
    if (a2.ai?.tactics !== undefined) a2.ai.tactics = { ...a2.ai.tactics, range: 'tactic.back_line' };
    a2.inventory = { items: [], equipped: { mainHand: one(SWORD) } };
    bothInStash.state.domains.items.stash = [one(SWORD, { enchant: 4 }), one(SHORTBOW)];
    expect(ACT_STASH_EQUIP_UPGRADE.resolve({ state: bothInStash.state, actor: a2 as AiActor }, null)).toMatchObject({ request: { id: 'equipStash', stashIndex: 1 } });

    // 3. Unidentified bow + known Scroll of Identify in real pack does not deadlock an identified melee upgrade in the stash.
    const unidBow = room();
    const [a3] = unidBow.members as [ActorEntity, ActorEntity];
    if (a3.ai?.tactics !== undefined) a3.ai.tactics = { ...a3.ai.tactics, range: 'tactic.back_line' };
    unidBow.state.domains.items.identifiedTypes.push(SCROLL);
    a3.inventory = { items: [one(SCROLL), one(SHORTBOW, { identified: false })], equipped: { mainHand: one(SWORD) } };
    unidBow.state.domains.items.stash = [one(SWORD, { enchant: 4 })];
    expect(ACT_STASH_EQUIP_UPGRADE.resolve({ state: unidBow.state, actor: a3 as AiActor }, null)).toMatchObject({ request: { id: 'equipStash', stashIndex: 0 } });

    // 4. End-to-end: Scroll of Identify names unidentified stash mail on turn 1, unblocking equipStash on turn 2 if uncursed (and keeping it if cursed).
    const cleanRun = room([A]);
    const [c0] = cleanRun.members as [ActorEntity];
    cleanRun.state.domains.items.identifiedTypes.push(SCROLL);
    c0.inventory = { items: [one(SCROLL)], equipped: { body: one(MAIL) } };
    cleanRun.state.domains.items.stash = [one(MAIL, { enchant: 3, identified: false })];
    const t1 = step(cleanRun.state, []);
    expect(ofType(t1, 'itemIdentified')).toMatchObject([{ item: MAIL, method: 'effect' }]);
    expect(stashItems(cleanRun.state)[0]?.identified).toBeUndefined();
    const t2 = step(cleanRun.state, []);
    expect(ofType(t2, 'itemTaken')).toMatchObject([{ actor: c0.id, item: MAIL, use: 'equip' }]);
    expect(c0.inventory?.equipped?.body?.enchant).toBe(3);

    const cursedRun = room([A]);
    const [c1] = cursedRun.members as [ActorEntity];
    cursedRun.state.domains.items.identifiedTypes.push(SCROLL);
    c1.inventory = { items: [one(SCROLL)], equipped: { body: one(MAIL) } };
    cursedRun.state.domains.items.stash = [one(MAIL, { enchant: -1, blessing: 'cursed', identified: false })];
    step(cursedRun.state, []);
    expect(stashItems(cursedRun.state)[0]?.blessing).toBe('cursed');
    expect(chosen(cursedRun.state, c1).action).not.toBe('act.stash_equip_upgrade');
  });
});

describe('the stairs pass', () => {
  it('runs after the swap, lets the overloaded stash the surplus no ally could take, and a clear upgrade comes out', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    // Brannoc is overloaded and Mira is full too: the swap can't take it, the stash does.
    overload(state, a, one(DRAUGHT));
    overload(state, b, one(DRAUGHT));
    const events = descend(state, members);
    expect(ofType(events, 'itemStashed').filter((e) => e.how === 'swap' && e.by === 'ai')).not.toHaveLength(0);
    for (const e of ofType(events, 'itemStashed')) expect(e.why).toMatch(/instead of dropping/);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('runs the player’s queue first, within the cap shared with the swap, and says what it can’t do', () => {
    const { state, members } = stairs();
    const [a, b] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT), one(CAP)] };
    state.domains.items.stash = [one(CAP, { enchant: 1 }), one(CAP, { enchant: 2 }), one(CAP, { enchant: 3 })];
    b.inventory = { items: [] };
    go(state, cmd('orderStash', a.id, { order: 'queueDeposit', index: 0 }), cmd('orderStash', b.id, { order: 'queueWithdraw', index: 0 }));
    go(state, cmd('orderStash', b.id, { order: 'queueWithdraw', index: 1 }), cmd('orderStash', b.id, { order: 'queueWithdraw', index: 2 }));
    expect(b.ai?.stashOrders).toHaveLength(3);
    const events = descend(state, members);
    expect(ofType(events, 'itemStashed').filter((e) => e.by === 'order')).toHaveLength(1);
    expect(ofType(events, 'itemTaken').filter((e) => e.by === 'order')).toHaveLength(HANDOVER_SWAP_CAP);
    // The third withdrawal waits for the next stairs with a note.
    expect(ofType(events, 'stashOrderDropped').map((e) => e.note).join(' ')).toMatch(/can take no more this time/);
    expect(b.ai?.stashOrders).toHaveLength(1);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('drops an order whose item is gone, with a line', () => {
    const { state, members } = stairs();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT)] };
    go(state, cmd('orderStash', a.id, { order: 'queueDeposit', index: 0 }));
    a.inventory = { items: [] };
    const events = descend(state, members);
    expect(ofType(events, 'stashOrderDropped')).toMatchObject([{ actor: a.id, note: 'the item is no longer in the pack' }]);
    expect(a.ai?.stashOrders).toBeUndefined();
  });

  it('does nothing without the node', () => {
    const { state, members } = stairs([A, B], { handover: HANDOVER_SWAP_CAP });
    const [a] = members as [ActorEntity, ActorEntity];
    overload(state, a, one(DRAUGHT));
    const events = descend(state, members);
    expect(ofType(events, 'itemStashed')).toEqual([]);
  });

  it('respects real-pack Scrolls of Identify and Range-preferred weapons in runStashPass (ETH-275)', () => {
    const withScroll = stairs([A]);
    const [a1] = withScroll.members as [ActorEntity];
    withScroll.state.domains.items.identifiedTypes.push(SCROLL);
    a1.inventory = { items: [one(SCROLL)] };
    withScroll.state.domains.items.stash = [one(SWORD, { identified: false })];
    const ev1 = descend(withScroll.state, withScroll.members);
    expect(ofType(ev1, 'itemTaken')).toEqual([]);
    expect(stashDefs(withScroll.state)).toEqual([SWORD]);

    const withUnknownScroll = stairs([A]);
    const [a2] = withUnknownScroll.members as [ActorEntity];
    a2.inventory = { items: [one(SCROLL, { identified: false })] };
    withUnknownScroll.state.domains.items.stash = [one(SWORD, { identified: false })];
    const ev2 = descend(withUnknownScroll.state, withUnknownScroll.members);
    expect(ofType(ev2, 'itemTaken')).toMatchObject([{ actor: a2.id, item: SWORD, how: 'swap', by: 'ai' }]);

    const backLine = stairs([A]);
    const [a3] = backLine.members as [ActorEntity];
    if (a3.ai?.tactics !== undefined) a3.ai.tactics = { ...a3.ai.tactics, range: 'tactic.back_line' };
    a3.inventory = { items: [one(SHORTBOW)], equipped: { mainHand: one(SWORD) } };
    backLine.state.domains.items.stash = [one(SWORD, { enchant: 4 })];
    const ev3 = descend(backLine.state, backLine.members);
    expect(ofType(ev3, 'itemTaken')).toEqual([]);

    const pinnedBow = stairs([A]);
    const [a4] = pinnedBow.members as [ActorEntity];
    if (a4.ai?.tactics !== undefined) a4.ai.tactics = { ...a4.ai.tactics, range: 'tactic.back_line' };
    a4.inventory = { items: [one(SHORTBOW, { chosen: 'keep' })], equipped: { mainHand: one(SWORD) } };
    pinnedBow.state.domains.items.stash = [one(SWORD, { enchant: 4 })];
    const ev4 = descend(pinnedBow.state, pinnedBow.members);
    expect(ofType(ev4, 'itemTaken')).toMatchObject([{ actor: a4.id, item: SWORD, how: 'swap', by: 'ai' }]);
  });

  it('preserves queued stash withdrawals across in-place identification, including cross-member orders and duplicate copies (ETH-275)', () => {
    // 1. Solo Vanguard (seed 3) queues unidentified cursed mail, AI identifies it in place, then stairs pass withdraws it cleanly.
    const solo = stairs([A]);
    const [s0] = solo.members as [ActorEntity];
    solo.state.domains.items.identifiedTypes.push(SCROLL);
    solo.state.domains.items.stash = [one(MAIL, { identified: false, blessing: 'cursed' })];
    s0.inventory = { items: [one(SCROLL)] };
    go(solo.state, cmd('orderStash', s0.id, { order: 'queueWithdraw', index: 0 }));
    const idEvents = step(solo.state, []);
    expect(ofType(idEvents, 'itemIdentified')).toMatchObject([{ actor: s0.id, item: MAIL, method: 'effect' }]);
    expect(stashItems(solo.state)[0]?.identified).toBeUndefined();
    const soloPass = descend(solo.state, solo.members);
    expect(ofType(soloPass, 'stashOrderDropped')).toEqual([]);
    expect(ofType(soloPass, 'itemTaken')).toMatchObject([{ actor: s0.id, item: MAIL, how: 'swap', by: 'order' }]);
    expect(inventoryOf(s0)).toMatchObject([{ def: MAIL, blessing: 'cursed' }]);
    expect(checkInvariants(solo.state)).toEqual([]);

    // 2. Two initially identical unidentified cursed copies: A queues index 0, B queues index 1; A identifies index 0.
    // A receives the identified copy (0) and B stays bound to the still-unidentified copy (1).
    const dupes = stairs([A, B]);
    const [a, b] = dupes.members as [ActorEntity, ActorEntity];
    dupes.state.domains.items.identifiedTypes.push(SCROLL);
    dupes.state.domains.items.stash = [
      one(MAIL, { identified: false, blessing: 'cursed' }),
      one(MAIL, { identified: false, blessing: 'cursed' }),
    ];
    a.inventory = { items: [one(SCROLL)], equipped: { body: one(MAIL) } };
    b.inventory = { items: [], equipped: { body: one(MAIL) } };
    go(
      dupes.state,
      cmd('orderStash', a.id, { order: 'queueWithdraw', index: 0 }),
      cmd('orderStash', b.id, { order: 'queueWithdraw', index: 1 }),
    );
    const idEvents2 = step(dupes.state, []);
    expect(ofType(idEvents2, 'itemIdentified')).toMatchObject([{ actor: a.id, item: MAIL }]);
    expect(stashItems(dupes.state)[0]?.identified).toBeUndefined();
    expect(stashItems(dupes.state)[1]?.identified).toBe(false);
    const dupPass = descend(dupes.state, dupes.members);
    expect(ofType(dupPass, 'stashOrderDropped')).toEqual([]);
    expect(ofType(dupPass, 'itemTaken')).toMatchObject([
      { actor: a.id, item: MAIL, how: 'swap', by: 'order' },
      { actor: b.id, item: MAIL, how: 'swap', by: 'order' },
    ]);
    expect(inventoryOf(a)).toMatchObject([{ def: MAIL, blessing: 'cursed' }]);
    expect(inventoryOf(a)[0]?.identified).toBeUndefined();
    expect(inventoryOf(b)).toMatchObject([{ def: MAIL, identified: false, blessing: 'cursed' }]);
    expect(checkInvariants(dupes.state)).toEqual([]);

    // 3. Only B queues copy at index 1 while A identifies copy at index 0: B still withdraws the unidentified copy 1.
    const onlySecond = stairs([A, B]);
    const [oa, ob] = onlySecond.members as [ActorEntity, ActorEntity];
    onlySecond.state.domains.items.identifiedTypes.push(SCROLL);
    onlySecond.state.domains.items.stash = [
      one(MAIL, { identified: false, blessing: 'cursed' }),
      one(MAIL, { identified: false, blessing: 'cursed' }),
    ];
    oa.inventory = { items: [one(SCROLL)], equipped: { body: one(MAIL) } };
    ob.inventory = { items: [], equipped: { body: one(MAIL) } };
    go(onlySecond.state, cmd('orderStash', ob.id, { order: 'queueWithdraw', index: 1 }));
    step(onlySecond.state, []);
    const onlySecondPass = descend(onlySecond.state, onlySecond.members);
    expect(ofType(onlySecondPass, 'stashOrderDropped')).toEqual([]);
    expect(stashItems(onlySecond.state)).toHaveLength(1);
    expect(stashItems(onlySecond.state)[0]?.identified).toBeUndefined();
    expect(inventoryOf(ob)).toMatchObject([{ def: MAIL, identified: false, blessing: 'cursed' }]);
  });
});

describe('the player’s orders', () => {
  it('deposit, withdraw and equip run on the next turn as the player’s, and orderGear cancel takes one back', () => {
    const { state, members } = room();
    const [a, b2] = members as [ActorEntity, ActorEntity];
    b2.inventory = { items: [], equipped: { body: one(MAIL, { enchant: 9 }) } };
    a.inventory = { items: [one(MAIL), one(DRAUGHT)], equipped: { body: one(MAIL, { enchant: 9 }) } };
    const accepted = go(state, cmd('orderStash', a.id, { order: 'deposit', index: 0 }));
    expect(ofType(accepted, 'commandRejected')).toEqual([]);
    expect(ofType(accepted, 'stashOrdered')).toMatchObject([{ actor: a.id, order: 'deposit', item: MAIL }]);
    expect(snapshot(state).domains.items.members[a.id]?.order).toMatch(/put the .* in the stash/);
    const events = step(state, []);
    expect(ofType(events, 'ruleFired').find((e) => e.actor === a.id)).toMatchObject({ rule: { set: 'player' }, action: 'stash' });
    expect(ofType(events, 'itemStashed')).toMatchObject([{ actor: a.id, by: 'order', how: 'turn' }]);
    // Cancel.
    const w = go(state, cmd('orderStash', a.id, { order: 'withdraw', index: 0 }));
    expect(ofType(w, 'commandRejected')).toEqual([]);
    expect(a.ai?.order).toBeDefined();
    go(state, cmd('orderGear', a.id, { order: 'cancel' }));
    expect(a.ai?.order).toBeUndefined();
    // Equip from the stash.
    go(state, cmd('orderStash', a.id, { order: 'equip', index: 0 }));
    expect(ofType(step(state, []), 'itemTaken')).toMatchObject([{ actor: a.id, use: 'equip', by: 'order' }]);
    expect(a.inventory?.equipped?.body?.def).toBe(MAIL);
  });

  it('a use order can name the stash as its source', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.actor.hp = Math.max(1, a.actor.hp - 5);
    state.domains.items.stash = [one(DRAUGHT, { qty: 2 })];
    const accepted = go(state, cmd('orderGear', a.id, { order: 'use', index: 0, stash: true }));
    expect(ofType(accepted, 'commandRejected')).toEqual([]);
    const events = step(state, []);
    expect(ofType(events, 'itemTaken')).toMatchObject([{ actor: a.id, use: 'quaff', by: 'order' }]);
    expect(ofType(events, 'used')).toHaveLength(1);
    expect(stashItems(state)[0]?.qty).toBe(1);
  });

  it('refuses a bad order with a reason and drops one that no longer holds without spending the turn', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(SCROLL), one(MAIL)] };
    const why = (c: Command) => ofType(go(state, c), 'commandRejected')[0]?.reason;
    expect(why(cmd('orderStash', a.id, { order: 'deposit', index: 0 }))).toMatch(/only gear and potions/);
    expect(why(cmd('orderStash', a.id, { order: 'withdraw', index: 3 }))).toMatch(/no such item in the stash/);
    expect(why(cmd('orderStash', a.id, { order: 'nonsense', index: 0 }))).toMatch(/must be one of/);
    expect(why(cmd('orderStash', a.id, { order: 'deposit', index: 1, extra: 1 }))).toMatch(/Unknown field/);
    go(state, cmd('orderStash', a.id, { order: 'deposit', index: 1 }));
    a.inventory = { items: [] };
    const events = step(state, []);
    expect(ofType(events, 'stashOrderDropped')).toMatchObject([{ actor: a.id, note: 'the item is no longer in the pack' }]);
  });

  it('an unidentified item is named by its appearance and carries no Codex link', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT, { identified: false })] };
    const accepted = go(state, cmd('orderStash', a.id, { order: 'deposit', index: 0 }));
    const ordered = ofType(accepted, 'stashOrdered')[0];
    expect(ordered?.item).toBeUndefined();
    expect(ordered?.name).toBeDefined();
    const stashed = ofType(step(state, []), 'itemStashed')[0];
    expect(stashed?.identified).toBe(false);
    expect(stashed?.name).not.toBe(itemDef(one(DRAUGHT)).name);
  });

  it('preserves pending immediate unstash and equipStash orders across in-place identification while keeping ordinary validation (ETH-275)', () => {
    // 1. Pending immediate unstash held by B survives A identifying the stash item in place.
    const unstashRun = room();
    const [a1, b1] = unstashRun.members as [ActorEntity, ActorEntity];
    unstashRun.state.domains.items.identifiedTypes.push(SCROLL);
    unstashRun.state.domains.items.stash = [one(MAIL, { identified: false })];
    a1.inventory = { items: [one(SCROLL)], equipped: { body: one(MAIL) } };
    b1.inventory = { items: [], equipped: { body: one(MAIL) } };
    go(unstashRun.state, cmd('orderStash', b1.id, { order: 'withdraw', index: 0 }));
    expect(b1.ai?.order?.kind).toBe('unstash');
    const idEv1 = go(unstashRun.state, act(a1.id, { id: 'use', index: 0 }));
    expect(ofType(idEv1, 'itemIdentified')).toMatchObject([{ actor: a1.id, item: MAIL }]);
    const exec1 = step(unstashRun.state, []);
    expect(ofType(exec1, 'stashOrderDropped')).toEqual([]);
    expect(ofType(exec1, 'itemTaken')).toMatchObject([{ actor: b1.id, item: MAIL, by: 'order', how: 'turn' }]);
    expect(inventoryOf(b1)).toMatchObject([{ def: MAIL }]);
    expect(inventoryOf(b1)[0]?.identified).toBeUndefined();

    // 2. Pending immediate equipStash held by B survives identification when calm, and drops for enemy-in-sight when not calm.
    const equipCalm = room();
    const [a2, b2] = equipCalm.members as [ActorEntity, ActorEntity];
    equipCalm.state.domains.items.identifiedTypes.push(SCROLL);
    equipCalm.state.domains.items.stash = [one(MAIL, { identified: false })];
    a2.inventory = { items: [one(SCROLL)], equipped: { body: one(MAIL) } };
    b2.inventory = { items: [] };
    go(equipCalm.state, cmd('orderStash', b2.id, { order: 'equip', index: 0 }));
    go(equipCalm.state, act(a2.id, { id: 'use', index: 0 }));
    const exec2 = step(equipCalm.state, []);
    expect(ofType(exec2, 'stashOrderDropped')).toEqual([]);
    expect(ofType(exec2, 'itemTaken')).toMatchObject([{ actor: b2.id, item: MAIL, use: 'equip', by: 'order' }]);
    expect(b2.inventory?.equipped?.body?.def).toBe(MAIL);

    const equipUnsafe = room();
    const [a3, b3] = equipUnsafe.members as [ActorEntity, ActorEntity];
    equipUnsafe.state.domains.items.identifiedTypes.push(SCROLL);
    equipUnsafe.state.domains.items.stash = [one(MAIL, { identified: false })];
    a3.inventory = { items: [one(SCROLL)], equipped: { body: one(MAIL) } };
    b3.inventory = { items: [] };
    go(equipUnsafe.state, cmd('orderStash', b3.id, { order: 'equip', index: 0 }));
    go(equipUnsafe.state, act(a3.id, { id: 'use', index: 0 }));
    spawnMonster(equipUnsafe.state, 'monster.gloam_rat', 'd1', { x: b3.pos.x + 2, y: b3.pos.y });
    const exec3 = step(equipUnsafe.state, []);
    expect(ofType(exec3, 'stashOrderDropped')).toMatchObject([{ actor: b3.id, note: 'Not while an enemy is in sight' }]);
    expect(stashItems(equipUnsafe.state)[0]?.identified).toBeUndefined();
  });
});

describe('selling the stash at the end of a run', () => {
  const exit = (state: RunState): SimEvent[] => {
    const events: SimEvent[] = [];
    let commands: Command[] = [{ type: 'retreat' }];
    for (let i = 0; i < 30 && state.domains.run.end === null; i++) {
      events.push(...step(state, commands));
      commands = [];
    }
    return events;
  };
  const withVictory = <T>(fn: () => T): T => {
    const check: VictoryCheck = { id: 'victory.test_stash', check: () => ({ applies: true, met: true, detail: 'Contract met.' }) };
    VICTORY_CHECKS.push(check);
    try {
      return fn();
    } finally {
      VICTORY_CHECKS.splice(VICTORY_CHECKS.indexOf(check), 1);
    }
  };
  const loaded = () => {
    const state = createRun({ party: [A, B], depth: 1, floorText: ['#######', '#<@@..#', '#######'], monsters: false, ...NODE }, 3);
    const members = state.party.map((id) => getEntity(state, id) as ActorEntity);
    // 4 draughts at 30 each: 120 value; a kit piece never sells.
    state.domains.items.stash = [one(DRAUGHT, { qty: 4 }), one(MAIL, { kit: true })];
    (members[0] as ActorEntity).inventory = { items: [one(DRAUGHT, { qty: 2 })] };
    return { state, members };
  };

  it('sells it at full price on a retreat and a victory, with the packs, kit items never', () => {
    const { state } = loaded();
    const events = exit(state);
    // 6 draughts: 180 value, 18 Trophies.
    expect(ofType(events, 'itemsSettled')).toMatchObject([{ items: 6, value: 180, trophies: 18, lost: false }]);
    expect(ofType(events, 'stashSettled')).toEqual([]);
    expect(runResult(state).converted).toMatchObject({ trophies: 18 });
    withVictory(() => {
      const v = loaded();
      exit(v.state);
      expect(runResult(v.state).outcome).toBe('victory');
      expect(runResult(v.state).extras['run.items']).toMatchObject({ items: 6, trophies: 18 });
    });
  });

  it('sells it at half price on a wipe while the packs are lost, with no Omen multiplier', () => {
    const { state, members } = loaded();
    for (const m of members) m.actor.hp = 0;
    const events = step(state, []);
    expect(ofType(events, 'itemsSettled')).toMatchObject([{ items: 2, value: 60, trophies: 0, lost: true }]);
    expect(ofType(events, 'stashSettled')).toMatchObject([{ items: 4, value: 120, trophies: 6 }]);
    expect(events.map((e) => e.type).slice(-3)).toEqual(['itemsSettled', 'stashSettled', 'runEnded']);
    const result = runResult(state);
    expect(result.outcome).toBe('wipe');
    expect(result.converted).toEqual({ trophies: 6 });
    expect(result.extras['run.stash']).toMatchObject({ items: 4, value: 120, trophies: 6 });
  });

  it('banks stash-backed wipe Trophies through applyRunResult without throwing', () => {
    const { state, members } = loaded();
    state.domains.run.rewards.atRisk[TROPHIES] = 4;
    for (const m of members) m.actor.hp = 0;
    step(state, []);
    const result = runResult(state);
    expect(result.outcome).toBe('wipe');
    expect(result.converted).toEqual({ trophies: 6 });

    const after = applyRunResult(newProfile(), result);
    expect(checkProfile(after)).toEqual([]);
    expect(after.currencies.trophies).toBe((result.atRisk[TROPHIES] ?? 0) - (result.lost[TROPHIES] ?? 0) + 6);
  });

  it('is exactly the old result without the node', () => {
    const { state, members } = room([A, B], { handover: HANDOVER_SWAP_CAP });
    (members[0] as ActorEntity).inventory = { items: [one(DRAUGHT, { qty: 2 })] };
    for (const m of members) m.actor.hp = 0;
    const events = step(state, []);
    expect(ofType(events, 'stashSettled')).toEqual([]);
    expect('converted' in runResult(state)).toBe(false);
  });
});

describe('secrecy and saves', () => {
  it('chooses the same whatever an unidentified piece hides', () => {
    const picks = [one(MAIL, { identified: false }), one(MAIL, { identified: false, enchant: 3 }), one(MAIL, { identified: false, blessing: 'cursed' }), one(CAP, { identified: false, enchant: -2 })];
    const results = picks.map((spare) => {
      const { state, members } = room();
      const [a] = members as [ActorEntity, ActorEntity];
      a.inventory = { items: [], equipped: { body: one(MAIL) } };
      state.domains.items.stash = [spare];
      const c = chosen(state, a);
      return { def: spare.def, ...c };
    });
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toEqual(results[2]);
    // The surplus rule and the stairs pass do the same.
    const surplus = [one(MAIL, { identified: false }), one(MAIL, { identified: false, enchant: 3 })].map((spare) => {
      const { state, members } = room();
      const [a] = members as [ActorEntity, ActorEntity];
      overload(state, a, spare);
      return chosen(state, a);
    });
    expect(surplus[0]?.action).toBe(surplus[1]?.action);
    const swaps = [one(MAIL, { identified: false }), one(MAIL, { identified: false, enchant: 3 })].map((spare) => {
      const { state, members } = stairs();
      const [a, b] = members as [ActorEntity, ActorEntity];
      overload(state, a, spare);
      overload(state, b, one(DRAUGHT));
      return ofType(descend(state, members), 'itemStashed').map((e) => [e.item, e.name, e.identified, e.how, e.why]);
    });
    expect(swaps[0]).toEqual(swaps[1]);

    // ETH-275 §11.6 guard: mutating hidden properties on unidentified stash gear (with or without a known Identify scroll or pack bow) never alters chooseRule or runStashPass.
    const hiddenVariants: ItemInstance[] = [
      one(SWORD, { identified: false }),
      one(SWORD, { identified: false, enchant: 3, blessing: 'blessed' }),
      one(SWORD, { identified: false, enchant: -2, blessing: 'cursed' }),
      one(SWORD, { identified: false, enchantments: [{ id: ENCHANT_KEEN.id, level: 2 }] }),
      one(SWORD, { identified: false, affixes: [{ id: 'affix.brutal', roll: 2 }] }),
      one(SWORD, { identified: false, artifact: 'artifact.emberbrand' }),
    ];
    for (const hasKnownScroll of [true, false]) {
      const ruleDecisions = hiddenVariants.map((variant) => {
        const { state, members } = room();
        const [a] = members as [ActorEntity, ActorEntity];
        if (hasKnownScroll) state.domains.items.identifiedTypes.push(SCROLL);
        a.inventory = { items: hasKnownScroll ? [one(SCROLL)] : [] };
        state.domains.items.stash = [structuredClone(variant)];
        return chosen(state, a);
      });
      for (const decision of ruleDecisions) expect(decision).toEqual(ruleDecisions[0]);

      const passEvents = hiddenVariants.map((variant) => {
        const { state, members } = stairs([A]);
        const [a] = members as [ActorEntity];
        if (hasKnownScroll) state.domains.items.identifiedTypes.push(SCROLL);
        a.inventory = { items: hasKnownScroll ? [one(SCROLL)] : [] };
        state.domains.items.stash = [structuredClone(variant)];
        return ofType(descend(state, members), 'itemTaken').map((e) => [e.actor, e.item, e.identified, e.why]);
      });
      for (const ev of passEvents) expect(ev).toEqual(passEvents[0]);
    }
  });

  it('survives a save with stash contents and queued orders, and shows them in the snapshot', () => {
    const { state, members } = room();
    const [a] = members as [ActorEntity, ActorEntity];
    a.inventory = { items: [one(DRAUGHT), one(CAP)] };
    state.domains.items.stash = [one(MAIL, { identified: false })];
    go(state, cmd('orderStash', a.id, { order: 'queueDeposit', index: 0 }), cmd('orderStash', a.id, { order: 'queueWithdraw', index: 0 }));
    const copy = deserialize(serialize(state));
    expect(copy.domains.items.stash).toHaveLength(1);
    expect((getEntity(copy, a.id) as ActorEntity).ai?.stashOrders).toHaveLength(2);
    const view = snapshot(copy).domains.items.members[a.id];
    expect(view?.stash).toMatchObject({ used: stashWeight(copy), limit: stashLimit(copy), queued: [expect.stringContaining('stash'), expect.stringContaining('take')] });
    expect(view?.stash?.items[0]).toMatchObject({ wearable: true, unidentified: true });
    expect(view?.items.every((i) => i.stashReason === undefined)).toBe(true);
    // Without the node the view has nothing about it.
    const bare = room([A, B], {});
    expect(snapshot(bare.state).domains.items.members[(bare.members[0] as ActorEntity).id]?.stash).toBeUndefined();
  });

  it('a mixed unidentified stack split by a player is drawn from the seeded loot stream, the same way each time', () => {
    const run = () => {
      const { state, members } = room();
      const [a] = members as [ActorEntity, ActorEntity];
      a.inventory = { items: [{ def: DRAUGHT, qty: 4, identified: false, mix: { plain: 2, blessed: 1, cursed: 1 } } as ItemInstance] };
      go(state, act(a.id, { id: 'stash', index: 0, qty: 2 }));
      return JSON.stringify([stashItems(state), inventoryOf(a)]);
    };
    expect(run()).toBe(run());
  });
});

describe('whole runs with the node owned', () => {
  it('stay valid and save cleanly in generated dungeons', () => {
    for (const seed of [1, 2, 3]) {
      const state = createRun({ party: [A, B, { name: 'Tove', classId: 'class.test_stash', raceId: 'race.human' }], depth: 3, ...NODE }, seed);
      let ended = false;
      for (let turns = 1; !ended && turns <= 2500; turns++) {
        const events = step(state, []);
        ended = ofType(events, 'runEnded').length > 0;
        if (turns % 200 === 0) expect(checkInvariants(state), `seed ${seed}`).toEqual([]);
      }
      expect(checkInvariants(state), `seed ${seed}`).toEqual([]);
      expect(deserialize(serialize(state)).turn).toBe(state.turn);
      expect(carryWeight(state, getEntity(state, state.party[0] as EntityId))).toBeGreaterThanOrEqual(0);
    }
  }, 60_000);
});


