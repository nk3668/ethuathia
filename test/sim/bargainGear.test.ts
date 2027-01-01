import { describe, expect, it } from 'vitest';
import { ARTIFACTS, ITEMS, ITEM_SCROLL_OF_UNCURSING } from '../../src/content';
import {
  bestUpgrade, checkInvariants, createRun, deserialize, evaluateUpgrade, getEntity, itemName,
  itemValue, serialize, snapshot, statValue, step, upgradeSlot, waitDecide, wantsItem,
} from '../../src/sim';
import type { ActorEntity, ItemInstance } from '../../src/sim';
import { temperMember } from '../../src/sim/floors/temper';
import { makeArtifact } from '../../src/sim/items/artifact';
import { applyFloorBargain } from '../../src/sim/items/bargainLoot';
import { bargainUncurseDecision } from '../../src/sim/items/bargainUncurse';
import { uncurseItem } from '../../src/sim/items/effects';
import { statTotals } from '../../src/sim/items/gearVerdict';

function setup(role = 'tactic.damage') {
  const party = [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human', tactics: { role } }];
  const state = createRun({ party, depth: 1, floorText: ['#########', '#@......#', '#.......#', '#########'], monsters: false }, 3);
  const hero = getEntity(state, state.party[0] as number) as ActorEntity;
  hero.inventory = { items: [] };
  hero.actor.hp = statValue(state, hero, 'hp');
  return { state, hero };
}

function special(armor = false): ItemInstance {
  return { def: armor ? 'item.riveted_mail' : 'item.flanged_mace', qty: 1, blessing: 'cursed',
    enchantments: [{ id: armor ? 'enchant.ironbound' : 'enchant.wild_swing', level: 1 }] };
}

function artifact(ring = false) {
  const item = makeArtifact(ARTIFACTS.get(ring ? 'artifact.borrowed_hour' : 'artifact.bellringers_debt'));
  delete item.identified;
  return item;
}

const scroll = (): ItemInstance => ({ def: ITEM_SCROLL_OF_UNCURSING.id, qty: 1 });

describe('gear worth keeping cursed (ETH-463)', () => {
  it.each([
    { make: () => special(), gain: 'add:damage', high: 4, low: 1, cost: 'add:accuracy', penalty: -3 },
    { make: () => special(true), gain: 'add:armor', high: 4, low: 1, cost: 'mul:speed', penalty: 0.9 },
    { make: () => artifact(), gain: 'add:damage', high: 6, low: 2, cost: 'add:armor', penalty: -2 },
    { make: () => artifact(true), gain: 'mul:speed', high: 1.2, low: 1.08, cost: 'add:evasion', penalty: -3 },
  ])('applies $gain $high once, hides the whole bargain and keeps $low after a save', ({ make, gain, high, low, cost, penalty }) => {
    const { state, hero } = setup();
    const item = make();
    const base: ItemInstance = { def: item.def, qty: 1 };
    function visible(copy: ItemInstance) {
      const hidden: ItemInstance = { ...copy, identified: false };
      hero.inventory = { items: [hidden] };
      return [snapshot(state).domains.items.members[hero.id], itemName(state, hidden, hero), itemValue(state, hidden),
        wantsItem(state, hero, hidden), evaluateUpgrade(state, hero, hidden), bestUpgrade(state, hero)?.slot];
    }
    expect(visible(item)).toEqual(visible(base));
    hero.inventory = { items: [item] };
    const quality = () => snapshot(state).domains.items.members[hero.id]?.items[0]?.quality;
    expect(quality()).toBe('cursed');
    const totals = (gear: ItemInstance) => statTotals(state, undefined, gear, true, true);
    function difference(key: string) {
      const mul = key.startsWith('mul:');
      const a = totals(item)?.get(key) ?? (mul ? 1 : 0);
      const b = totals(base)?.get(key) ?? (mul ? 1 : 0);
      return mul ? a / b : a - b;
    }
    const saved = () => deserialize(serialize(state)).entities[hero.id]?.inventory?.items[0];
    expect(saved()).toEqual(item);
    expect(difference(gain)).toBeCloseTo(high);
    expect(difference(cost)).toBeCloseTo(penalty);
    const events: unknown[] = [];
    expect(uncurseItem(state, hero, item, null, (e) => events.push(e))).toBe(true);
    expect(uncurseItem(state, hero, item, null, (e) => events.push(e))).toBe(false);
    expect(events).toMatchObject([{ type: 'itemUncursed', retainedBargain: expect.any(String) }]);
    expect(saved()).toEqual(item);
    expect(item.blessing).toBeUndefined();
    expect(quality()).toBe(item.artifact === undefined ? 'uncommon' : 'artifact');
    expect(difference(gain)).toBeCloseTo(low);
    expect(difference(cost)).toBeCloseTo(cost.startsWith('mul:') ? 1 : 0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('only converts existing eligible floor curses from floor four, reproducibly', () => {
    function roll(seed: number, depth: number, props: Partial<ItemInstance> = {}) {
      const item: ItemInstance = { def: 'item.flanged_mace', qty: 1, identified: false, blessing: 'cursed', enchant: -2, ...props };
      applyFloorBargain(item, ITEMS.get(item.def), depth, seed, 'd4', 0);
      return item;
    }
    const seed = Array.from({ length: 20 }, (_, i) => i + 1).find((s) => roll(s, 4).enchantments !== undefined);
    if (seed === undefined) throw Error('missing seeded bargain');
    expect(roll(seed, 4)).toEqual({ ...special(), identified: false });
    expect(roll(seed, 4, { def: 'item.riveted_mail' })).toEqual({ ...special(true), identified: false });
    expect(roll(seed, 3).enchant).toBe(-2);
    const excluded: Partial<ItemInstance>[] = [{ def: 'item.round_shield' }, { kit: true }, { blessing: 'blessed' }, { enchantments: [{ id: 'enchant.keen', level: 1 }] }];
    for (const skip of excluded) {
      expect(roll(seed, 4, skip).enchant).toBe(-2);
    }
  });

  it('takes a safe lock, then saves its scroll across repeated decisions until HP falls', () => {
    const { state, hero } = setup();
    const weapon = special();
    hero.inventory = { items: [weapon, scroll()] };
    expect(wantsItem(state, hero, weapon)).toBe(true);
    expect(upgradeSlot(state, hero, weapon)).toBe('mainHand');
    expect(step(state, []).some((e) => e.type === 'equipped')).toBe(true);
    for (let i = 0; i < 3; i++) {
      expect(bargainUncurseDecision(state, hero).use).toBe(false);
      expect(bestUpgrade(state, hero)).toBeNull();
    }
    expect(upgradeSlot(state, hero, special(true))).toBeNull();
    hero.actor.hp = Math.floor(statValue(state, hero, 'hp') * 0.5);
    expect(step(state, []).some((e) => e.type === 'itemUncursed')).toBe(true);
    expect(hero.inventory.equipped?.mainHand?.blessing).toBeUndefined();
    expect(bargainUncurseDecision(state, hero).use).toBe(false);
  });

  it('checks health, projected armor and role before deliberately taking a mace', () => {
    const { state, hero } = setup();
    const mace = artifact();
    if (hero.stats === undefined) throw Error('missing stats');
    hero.stats.base.armor = 3;
    expect(upgradeSlot(state, hero, mace)).toBeNull();
    hero.stats.base.armor = 4;
    expect(upgradeSlot(state, hero, mace)).toBe('mainHand');
    hero.actor.hp = Math.ceil(statValue(state, hero, 'hp') * 0.6);
    expect(wantsItem(state, hero, mace)).toBe(true);
    hero.actor.hp--;
    expect(wantsItem(state, hero, mace)).toBe(false);
    expect(upgradeSlot(state, hero, mace)).toBeNull();
    const tank = setup('tactic.tank');
    expect(upgradeSlot(tank.state, tank.hero, artifact(true))).not.toBeNull();
    hero.actor.hp = statValue(state, hero, 'hp');
    expect(upgradeSlot(state, hero, artifact(true))).toBeNull();
  });

  it('respects another lock and only frees a useful bargain for a known, legal upgrade', () => {
    const { state, hero } = setup();
    const better: ItemInstance = { def: 'item.flanged_mace', qty: 1, enchant: 5, identified: false };
    hero.inventory = { items: [better], equipped: { mainHand: special() } };
    const use = () => bargainUncurseDecision(state, hero).use;
    expect(use()).toBe(false);
    delete better.identified;
    better.chosen = 'keep';
    expect(use()).toBe(false);
    delete better.chosen;
    expect(use()).toBe(true);
    hero.inventory = { items: [{ def: 'item.yew_warbow', qty: 1, enchant: 5 }],
      equipped: { mainHand: special(), offHand: { def: 'item.round_shield', qty: 1 } } };
    expect(use()).toBe(false);
    hero.inventory = { items: [], equipped: { mainHand: special(), body: special(true) } };
    expect(use()).toBe(true);
  });

  it.each([false, true])('wearing reveals the lock, blessed scroll reaches unknown gear silently (%s)', (blessed) => {
    const { state, hero } = setup();
    const pack: ItemInstance = { ...special(true), identified: false };
    hero.inventory = { items: [{ ...special(), identified: false }, { ...scroll(), ...(blessed ? { blessing: 'blessed' as const } : {}) }, pack] };
    const act = (id: 'equip' | 'use') => step(state, [{ type: 'playerAction', actor: hero.id, action: { id, index: 0 } }], { decide: waitDecide });
    expect(act('equip').some((e) => e.type === 'itemIdentified')).toBe(true);
    expect(hero.inventory.equipped?.mainHand?.blessing).toBe('cursed');
    const events = act('use');
    expect(events.filter((e) => e.type === 'itemUncursed')).toHaveLength(1);
    expect(JSON.stringify(events)).not.toContain('Ironbound');
    expect(hero.inventory.items[0]?.identified).toBe(false);
    expect(hero.inventory.items[0]?.blessing).toBe(blessed ? undefined : 'cursed');
    expect(hero.inventory.equipped?.mainHand?.blessing).toBeUndefined();
  });

  it('tempers the cleansed piece and keeps its special', () => {
    const { state, hero } = setup();
    const item = special();
    hero.inventory = { items: [], equipped: { mainHand: item } };
    const events: string[] = [];
    temperMember(state, hero, 'weapons', (event) => events.push(event.type));
    expect(events).toContain('itemUncursed');
    expect(item).toEqual({ def: item.def, qty: 1, enchant: 1, enchantments: special().enchantments });
  });
});
