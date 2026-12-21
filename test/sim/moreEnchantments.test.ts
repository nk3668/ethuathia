/**
 * The ETH-130 special enchantments: their triggers and stats work through the existing hit/struck seam, and a
 * Thorned wearer is credited with the kill when the thorns finish an attacker.
 */
import { describe, expect, it } from 'vitest';
import { AFFIXES, ENCHANTMENTS, ITEMS, specialEnchantmentsFor, enchantmentFits, defineClass, CLASS_VANGUARD, GEAR_FAMILIES } from '../../src/content';
import { bundleKeys } from '../../src/content/affixes';
import { checkInvariants, createRun, getEntity, spawnMonster, statValue, step, strike, waitDecide,
  clampVitals,
} from '../../src/sim';
import type { ActionRequest, ActorEntity, Command, EntityId, ItemInstance, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

defineClass({ ...CLASS_VANGUARD, id: 'class.test_trained_more', name: 'Trained', proficiencies: [...GEAR_FAMILIES], tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] } });
const HERO = { name: 'Brannoc', classId: 'class.test_trained_more', raceId: 'race.human' };
const HATCHET = 'item.iron_hatchet';
const JERKIN = 'item.quilted_jerkin';
const BOOTS = 'item.soft_boots';
const BAND = 'item.copper_band';
const SHIELD = 'item.round_shield';
const ROOM = ['#########', '#@......#', '#.......#', '#########'];

function setup(): { state: RunState; hero: ActorEntity } {
  const state = createRun({ party: [HERO], depth: 1, floorText: ROOM, monsters: false }, 1);
  const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  Reflect.deleteProperty(hero, 'inventory'); clampVitals(state, hero);
  return { state, hero };
}

const act = (actor: EntityId, action: ActionRequest): Command => ({ type: 'playerAction', actor, action });
const by = (state: RunState, ...commands: Command[]) => step(state, commands, { decide: waitDecide });
const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) => events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const ench = (id: string, level = 1): ItemInstance['enchantments'] => [{ id, level }];
const ids = ['frostbitten', 'sapping', 'rending', 'siphoning', 'thorned', 'retort', 'windstride', 'farsight', 'bearing', 'mending_hands'].map((n) => `enchant.${n}`);

describe('ETH-130 enchantment content', () => {
  it('registers all ten, each with a prefix or suffix and a hint', () => {
    for (const id of ids) {
      const def = ENCHANTMENTS.get(id);
      expect(def.kind).toBe('special');
      expect(def.hint?.length ?? 0).toBeGreaterThan(0);
      expect(def.prefix !== undefined || def.suffix !== undefined).toBe(true);
    }
  });

  it('fits only its gear and appears from its depth', () => {
    expect(enchantmentFits(ENCHANTMENTS.get('enchant.retort'), ITEMS.get(SHIELD))).toBe(true);
    expect(enchantmentFits(ENCHANTMENTS.get('enchant.retort'), ITEMS.get(JERKIN))).toBe(false);
    expect(enchantmentFits(ENCHANTMENTS.get('enchant.thorned'), ITEMS.get(SHIELD))).toBe(true);
    expect(enchantmentFits(ENCHANTMENTS.get('enchant.windstride'), ITEMS.get(BOOTS))).toBe(true);
    expect(enchantmentFits(ENCHANTMENTS.get('enchant.windstride'), ITEMS.get(BAND))).toBe(false);
    expect(specialEnchantmentsFor(ITEMS.get(HATCHET), 3).map((e) => e.id)).not.toContain('enchant.frostbitten');
    expect(specialEnchantmentsFor(ITEMS.get(HATCHET), 6).map((e) => e.id)).toEqual(expect.arrayContaining(['enchant.frostbitten', 'enchant.sapping', 'enchant.rending', 'enchant.siphoning']));
  });

  it('does not repeat what an affix already does', () => {
    const affixKeys = new Set(AFFIXES.all().flatMap((a) => [...bundleKeys(a.bundle)]));
    for (const id of ids) {
      for (const key of bundleKeys(ENCHANTMENTS.get(id).bundle)) expect(affixKeys.has(key), `${id} ${key}`).toBe(false);
    }
  });
});

describe('ETH-130 stats on gear', () => {
  it('raises speed, sight, carry and healing received while worn', () => {
    const { state, hero } = setup();
    const speed = statValue(state, hero, 'speed');
    const sight = statValue(state, hero, 'sight');
    const carry = statValue(state, hero, 'carry');
    const heal = statValue(state, hero, 'healingReceived');
    hero.inventory = {
      items: [],
      equipped: {
        feet: { def: BOOTS, qty: 1, enchantments: [...(ench('enchant.windstride', 2) ?? []), ...(ench('enchant.bearing', 2) ?? [])] },
        ring1: { def: BAND, qty: 1, enchantments: [...(ench('enchant.farsight') ?? [])] },
        ring2: { def: BAND, qty: 1, enchantments: [...(ench('enchant.mending_hands', 2) ?? [])] },
      },
    };
    expect(statValue(state, hero, 'speed')).toBeGreaterThan(speed);
    expect(statValue(state, hero, 'sight')).toBe(sight + 1);
    expect(statValue(state, hero, 'carry')).toBe(carry + 8);
    expect(statValue(state, hero, 'healingReceived')).toBe(heal + 2);
  });
});

describe('ETH-130 triggers', () => {
  const hitWith = (id: string): { events: SimEvent[]; foe: ActorEntity; hero: ActorEntity } => {
    const { state, hero } = setup();
    hero.inventory = { items: [], equipped: { mainHand: { def: HATCHET, qty: 1, enchantments: ench(id) } } };
    const foe = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: hero.pos.x + 1, y: hero.pos.y });
    if (foe.actor !== undefined) foe.actor.hp = 60;
    if (foe.stats !== undefined) foe.stats.base.hp = 60;
    if (hero.stats !== undefined) hero.stats.base.accuracy = 60;
    if (hero.stats !== undefined) hero.stats.base.mp = 10;
    if (hero.actor !== undefined) hero.actor.mp = 0;
    const events = by(state, act(hero.id, { id: 'attack', dir: { x: 1, y: 0 } }));
    expect(checkInvariants(state)).toEqual([]);
    return { events, foe: foe as ActorEntity, hero };
  };

  it.each([
    ['enchant.frostbitten', 'status.chilled'],
    ['enchant.sapping', 'status.weakened'],
    ['enchant.rending', 'status.exposed'],
  ])('%s puts %s on the target', (id, status) => {
    const { events, foe } = hitWith(id);
    expect(ofType(events, 'attacked').length).toBeGreaterThan(0);
    expect(ofType(events, 'statusApplied')).toContainEqual(expect.objectContaining({ actor: foe.id, status }));
  });

  it('siphoning restores MP to the wielder', () => {
    const { events, hero } = hitWith('enchant.siphoning');
    const restored = events.filter((e) => JSON.stringify(e).includes('enchant.siphoning'));
    expect(restored.length).toBeGreaterThan(0);
    expect(hero.actor?.mp).toBeGreaterThan(0);
  });
});

describe('ETH-130 struck effects', () => {
  function struckBy(item: ItemInstance, slot: 'body' | 'offHand', foeHp: number, distance = 1, ranged = false) {
    const { state, hero } = setup();
    hero.inventory = { items: [], equipped: { [slot]: item } };
    if (hero.stats !== undefined) hero.stats.base.hp = 200;
    if (hero.actor !== undefined) hero.actor.hp = 200;
    const foe = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: hero.pos.x + distance, y: hero.pos.y });
    if (foe.actor !== undefined) foe.actor.hp = foeHp;
    if (foe.stats !== undefined) {
      foe.stats.base.hp = Math.max(foeHp, 1);
      foe.stats.base.accuracy = 500;
    }
    const events: SimEvent[] = [];
    strike(state, foe as ActorEntity, hero, (e) => events.push({ ...e, turn: 0 }), ranged ? { ranged: true } : {});
    return { state, hero, foe, events };
  }

  it('Thorned hurts the attacker, and a fall to it is the wearer’s kill', () => {
    const { state, hero, foe, events } = struckBy({ def: JERKIN, qty: 1, enchantments: ench('enchant.thorned') }, 'body', 1);
    expect(ofType(events, 'damaged')).toContainEqual(expect.objectContaining({ actor: foe.id, source: 'enchant.thorned', origin: { kind: 'equipment', actor: hero.id }, lethal: true }));
    expect(ofType(events, 'killed')).toContainEqual(expect.objectContaining({ killer: hero.id, victim: foe.id, byParty: true }));
    expect(state.entities[foe.id]).toBeUndefined();
    expect(checkInvariants(state)).toEqual([]);
  });

  it('Thorned leaves a sturdy attacker standing', () => {
    const { state, foe, events } = struckBy({ def: JERKIN, qty: 1, enchantments: ench('enchant.thorned') }, 'body', 50);
    expect(ofType(events, 'killed')).toHaveLength(0);
    expect(state.entities[foe.id]?.actor?.hp).toBeLessThan(50);
  });

  it('Retort pushes the attacker back', () => {
    const { hero, foe, events } = struckBy({ def: SHIELD, qty: 1, enchantments: ench('enchant.retort') }, 'offHand', 50);
    expect(ofType(events, 'attacked').length).toBeGreaterThan(0);
    expect(foe.pos.x).toBeGreaterThan(hero.pos.x + 1);
  });

  it('a ranged hit sets off neither Thorned nor Retort', () => {
    const thorned = struckBy({ def: JERKIN, qty: 1, enchantments: ench('enchant.thorned') }, 'body', 50, 4, true);
    expect(ofType(thorned.events, 'attacked').length).toBeGreaterThan(0);
    expect(ofType(thorned.events, 'damaged')).toHaveLength(0);
    expect(thorned.foe.actor?.hp).toBe(50);
    const retort = struckBy({ def: SHIELD, qty: 1, enchantments: ench('enchant.retort') }, 'offHand', 50, 4, true);
    expect(ofType(retort.events, 'attacked').length).toBeGreaterThan(0);
    expect(retort.foe.pos.x).toBe(retort.hero.pos.x + 4);
  });

  it('an adjacent hit sets off both', () => {
    const thorned = struckBy({ def: JERKIN, qty: 1, enchantments: ench('enchant.thorned') }, 'body', 50);
    expect(ofType(thorned.events, 'damaged')).toContainEqual(expect.objectContaining({ actor: thorned.foe.id, source: 'enchant.thorned' }));
    const retort = struckBy({ def: SHIELD, qty: 1, enchantments: ench('enchant.retort') }, 'offHand', 50);
    expect(retort.foe.pos.x).toBeGreaterThan(retort.hero.pos.x + 1);
  });
});
