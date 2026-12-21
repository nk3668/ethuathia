/**
 * ETH-319: the party's memory of a floor item keeps what the AI weighs it by, so `act.pick_up` judges a
 * remembered item the way it judges the real one. Hand-built floors and fixed seeds.
 */
import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content';
import {
  carryLimit,
  carryWeight,
  checkInvariants,
  createRun,
  deserialize,
  getEntity,
  itemsAt,
  placeItem,
  serialize,
  step,
  upgradeSlot,
  wantsItem,
  clampVitals,
} from '../../src/sim';
import type { ActorEntity, EntityId, ItemInstance, RunState, SimEvent } from '../../src/sim';
import { knownAsItem, knownItems, knownList, noticeItems, rememberTile } from '../../src/sim/items/inventory';
import type { ItemEntity } from '../../src/sim/items/inventory';
import { itemName } from '../../src/sim/items/name';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const JERKIN = 'item.quilted_jerkin';
const MAIL = 'item.riveted_mail';
const THORNED = [{ id: 'enchant.thorned', level: 1 }];
const CORRIDOR = ['#############', '#@..........#', '#############'];
/** Long enough that exploring has to carry the hero on past the item. */
const LONG = ['#'.repeat(42), `#@${'.'.repeat(39)}#`, '#'.repeat(42)];

function setup(floorText = CORRIDOR, seed = 1): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], depth: 1, floorText }, seed);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  Reflect.deleteProperty(hero, 'inventory'); clampVitals(state, hero);
  return { state, hero };
}

/**
 * Wears a jerkin and fills the pack to the carry limit with Calling salt: reagents have weight but are never dropped
 * (`droppableIndices`), so a new item can only stay in the pack if it is an upgrade to wear.
 */
function fillPack(state: RunState, hero: ActorEntity): void {
  const filler = ITEMS.get('item.calling_salt');
  hero.inventory = { items: [], equipped: { body: { def: JERKIN, qty: 1 } } };
  const limit = carryLimit(state, hero);
  while (carryWeight(state, hero) + filler.weight <= limit) hero.inventory.items.push({ def: filler.id, qty: 1 });
}

function run(state: RunState, steps: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    events.push(...step(state, []));
    expect(checkInvariants(state)).toEqual([]);
  }
  return events;
}

const mailAt = (state: RunState, x: number, extra: Partial<ItemInstance> = {}): ItemEntity =>
  placeItem(state, 'd1', { x, y: 1 }, { def: MAIL, qty: 1, ...extra })[0] as ItemEntity;

describe('a full pack and a remembered enchanted item (ETH-319)', () => {
  it('does not oscillate over an item the real check declines', () => {
    const { state, hero } = setup(LONG);
    const plain = { def: MAIL, qty: 1 };
    fillPack(state, hero);
    const real = { ...plain, enchantments: THORNED };
    expect(wantsItem(state, hero, real)).toBe(false);
    expect(upgradeSlot(state, hero, real)).toBeNull();
    // The plain mail is the clear body upgrade the old memory believed in.
    expect(upgradeSlot(state, hero, plain)).toBe('body');
    mailAt(state, 8, { enchantments: THORNED });

    const events = run(state, 60);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    const steps = events.filter((e) => e.type === 'ruleFired' && e.action === 'act.pick_up');
    expect(steps.length).toBe(0);
    expect(hero.pos.x).toBeGreaterThan(20);
    expect(itemsAt(state, 'd1', { x: 8, y: 1 })).toHaveLength(1);
  });

  it('still picks up the plain mail with the same pack', () => {
    const { state, hero } = setup();
    fillPack(state, hero);
    mailAt(state, 8);
    run(state, 30);
    expect(itemsAt(state, 'd1', { x: 8, y: 1 }).map((e) => e.item.def)).not.toContain(MAIL);
    expect(hero.inventory?.equipped?.body?.def).toBe(MAIL);
  });
});

describe('the memory of an item', () => {
  const rolled: Partial<ItemInstance> = {
    enchant: 2,
    enchantments: THORNED,
    affixes: [{ id: 'affix.stalwart', roll: 1 }],
    blessing: 'blessed',
  };

  it('keeps what an identified item shows, as copies', () => {
    const { state } = setup();
    const e = mailAt(state, 5, rolled);
    rememberTile(state, 'd1', e.pos);
    const k = (knownItems(state, 'd1')[1 * 13 + 5] ?? [])[0];
    expect(k).toMatchObject({ def: MAIL, enchant: 2, enchantments: THORNED, affixes: [{ id: 'affix.stalwart', roll: 1 }], blessed: true });
    // Nothing is shared with the live item.
    k?.enchantments?.forEach((x) => { x.level = 9; });
    k?.affixes?.forEach((x) => { x.roll = 9; });
    expect(e.item.enchantments).toEqual(THORNED);
    expect(e.item.affixes).toEqual([{ id: 'affix.stalwart', roll: 1 }]);
  });

  it('keeps an artifact id, and a curse as before', () => {
    const { state } = setup();
    const a = knownList(state, mailAt(state, 5, { artifact: 'artifact.wardwall' }));
    expect(a.artifact).toBe('artifact.wardwall');
    const c = knownList(state, mailAt(state, 6, { blessing: 'cursed' }));
    expect(c.cursed).toBe(true);
    expect(c.blessed).toBeUndefined();
  });

  it('keeps nothing hidden of an unidentified item', () => {
    const { state } = setup();
    const k = knownList(state, mailAt(state, 5, { ...rolled, artifact: 'artifact.wardwall', identified: false }));
    expect(k).toEqual({ def: MAIL, qty: 1, unidentified: true });
  });

  it('is refreshed by sight from the real item', () => {
    const { state, hero } = setup();
    mailAt(state, 3, rolled);
    noticeItems(state, hero, () => undefined);
    expect((knownItems(state, 'd1')[1 * 13 + 3] ?? [])[0]?.enchantments).toEqual(THORNED);
  });

  it('weighs the same as the real item, with a full pack and a light one', () => {
    const variants: Partial<ItemInstance>[] = [
      {},
      { enchantments: THORNED },
      { affixes: [{ id: 'affix.stalwart', roll: 1 }] },
      { blessing: 'blessed' },
      { blessing: 'cursed' },
      { enchant: -1 },
      { ...rolled, identified: false },
    ];
    for (const full of [true, false]) {
      for (const v of variants) {
        const { state, hero } = setup();
        if (full) fillPack(state, hero);
        else hero.inventory = { items: [], equipped: { body: { def: JERKIN, qty: 1 } } };
        const e = mailAt(state, 5, v);
        expect(wantsItem(state, hero, knownAsItem(knownList(state, e))), JSON.stringify([full, v])).toBe(wantsItem(state, hero, e.item));
      }
    }
  });
});

describe('saves with item memory', () => {
  it('round-trips the new fields, and loads an old-shape entry', () => {
    const { state } = setup();
    const e = mailAt(state, 5, { enchantments: THORNED, blessing: 'blessed' });
    rememberTile(state, 'd1', e.pos);
    const back = deserialize(serialize(state));
    expect((knownItems(back, 'd1')[1 * 13 + 5] ?? [])[0]).toMatchObject({ enchantments: THORNED, blessed: true });

    // An entry saved before the fields existed has only def and qty.
    const old = JSON.parse(serialize(state)) as { domains: { items: { known: Record<string, Record<number, unknown>> } } };
    (old.domains.items.known.d1 as Record<number, unknown>)[1 * 13 + 5] = [{ def: MAIL, qty: 1 }];
    const loaded = deserialize(JSON.stringify(old));
    expect(checkInvariants(loaded)).toEqual([]);
    // Sight heals the stale entry: it now keeps what the real item shows.
    expect((knownItems(loaded, 'd1')[1 * 13 + 5] ?? [])[0]?.enchantments).toBeUndefined();
    noticeItems(loaded, getEntity(loaded, loaded.party[0] as EntityId) as ActorEntity, () => undefined);
    expect((knownItems(loaded, 'd1')[1 * 13 + 5] ?? [])[0]).toMatchObject({ enchantments: THORNED, blessed: true });
    run(loaded, 5);
  });
});

describe('the pick-up label for a remembered item', () => {
  const goingFor = (state: RunState): string | undefined => {
    const fired = run(state, 3).find((e) => e.type === 'ruleFired' && e.action === 'act.pick_up');
    return fired?.type === 'ruleFired' ? fired.detail : undefined;
  };
  const light = (): { state: RunState; hero: ActorEntity } => {
    const s = setup();
    s.hero.inventory = { items: [], equipped: { body: { def: JERKIN, qty: 1 } } };
    return s;
  };

  it('names an identified enchanted item as it is', () => {
    const { state, hero } = light();
    const e = mailAt(state, 8, { enchantments: THORNED });
    rememberTile(state, 'd1', e.pos);
    const name = itemName(state, e.item, hero);
    expect(name).not.toBe(ITEMS.get(MAIL).name);
    expect(goingFor(state)).toContain(`going for a ${name}`);
  });

  it('names an unidentified item as before', () => {
    const { state, hero } = light();
    const e = mailAt(state, 8, { enchantments: THORNED, identified: false });
    rememberTile(state, 'd1', e.pos);
    const name = itemName(state, { def: MAIL, qty: 1, identified: false }, hero);
    expect(goingFor(state)).toContain(`going for a ${name},`);
  });
});
