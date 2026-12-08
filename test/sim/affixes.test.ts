/**
 * Affixes (ETH-045): tiered, seeded rolls that never overlap another source's stat, bundles scaled
 * by the roll, names that combine with special enchantments, and floor loot that rolls them from a
 * stream of its own so switching them off leaves every other roll as it was.
 */
import { describe, expect, it } from 'vitest';
import {
  AFFIX_BRUTAL,
  AFFIX_OF_EMBERS,
  AFFIX_PRECISE,
  AFFIXES,
  affixesFor,
  affixTierAt,
  baseEnchantmentFor,
  bundleKeys,
  ENCHANT_KEEN,
  ENCHANT_VAMPIRIC,
  FLOOR_HALLS,
  ITEMS,
} from '../../src/content';
import { Rng } from '../../src/core';
import {
  AFFIX_SECOND_DEPTH,
  canStack,
  createRun,
  deserialize,
  generateFloor,
  evaluateUpgrade,
  gearBeats,
  getEntity,
  getStat,
  identifyInstance,
  itemName,
  itemValue,
  lootRngState,
  propertyProblems,
  rollAffixes,
  serialize,
} from '../../src/sim';
import type { ActorEntity, EntityId, ItemInstance } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const HATCHET = ITEMS.get('item.iron_hatchet');

function setup() {
  const state = createRun({ party: [HERO], depth: 1, floorText: ['#####', '#@..#', '#####'], monsters: false }, 3);
  const actor = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  Reflect.deleteProperty(actor, 'inventory');
  return { state, actor };
}

describe('the affix pool and tiers', () => {
  it('reaches a deeper tier only from its depth', () => {
    expect(affixTierAt(AFFIX_BRUTAL, 1)).toBeUndefined();
    expect(affixTierAt(AFFIX_BRUTAL, 2)).toMatchObject({ min: 1, max: 1 });
    expect(affixTierAt(AFFIX_BRUTAL, 6)).toMatchObject({ min: 1, max: 2 });
    expect(affixesFor(HATCHET, 1)).toEqual([]);
    expect(affixesFor(HATCHET, 4).map((a) => a.id)).toContain(AFFIX_BRUTAL.id);
  });

  it('only offers an affix to gear that fits it', () => {
    for (const def of ITEMS.all().filter((d) => d.gear !== undefined)) {
      for (const a of affixesFor(def, 9)) expect(a.appliesTo.some((t) => t === def.gear?.type || t === def.category)).toBe(true);
    }
  });
});

describe('rolling affixes', () => {
  it('is seeded and deterministic', () => {
    const a = rollAffixes(HATCHET, 6, new Rng([1, 2, 3, 4]), 2);
    const b = rollAffixes(HATCHET, 6, new Rng([1, 2, 3, 4]), 2);
    expect(a).toEqual(b);
  });

  it('gives a prefix and a suffix for two, each roll inside its tier, never two of one slot', () => {
    for (let n = 0; n < 200; n++) {
      const rolled = rollAffixes(HATCHET, 8, new Rng([n, 7, 7, 7]), 2);
      expect(rolled.length).toBeLessThanOrEqual(2);
      const slots = rolled.map((r) => AFFIXES.get(r.id).slot);
      expect(new Set(slots).size).toBe(slots.length);
      for (const r of rolled) {
        const tier = affixTierAt(AFFIXES.get(r.id), 8);
        expect(r.roll).toBeGreaterThanOrEqual(tier?.min ?? 0);
        expect(r.roll).toBeLessThanOrEqual(tier?.max ?? 0);
      }
    }
  });

  it('never overlaps another affix, a special enchantment or the base enchantment on one item', () => {
    for (const def of ITEMS.all().filter((d) => d.gear !== undefined)) {
      for (let n = 0; n < 40; n++) {
        const props = { enchant: 1, enchantments: [{ id: ENCHANT_KEEN.id, level: 1 }] };
        const rolled = rollAffixes(def, 9, new Rng([n, def.id.length, 5, 5]), 2, props);
        const taken = new Set<string>([...bundleKeys(ENCHANT_KEEN.bundle), ...bundleKeys(baseEnchantmentFor(def)?.bundle ?? {})]);
        for (const r of rolled) {
          const keys = bundleKeys(AFFIXES.get(r.id).bundle);
          for (const k of keys) expect(taken.has(k), `${r.id} overlaps ${k} on ${def.id}`).toBe(false);
          for (const k of keys) taken.add(k);
        }
      }
    }
    // Precise and Keen are both accuracy, so a Keen weapon never rolls Precise.
    for (let n = 0; n < 100; n++) {
      const rolled = rollAffixes(HATCHET, 9, new Rng([n, 1, 1, 1]), 2, { enchantments: [{ id: ENCHANT_KEEN.id, level: 1 }] });
      expect(rolled.map((r) => r.id)).not.toContain(AFFIX_PRECISE.id);
    }
  });

  it('reserves the base enchantment keys for a blessed item too, even with no +N', () => {
    const base = baseEnchantmentFor(HATCHET);
    expect(base).toBeDefined();
    const reserved = bundleKeys(base?.bundle ?? {});
    for (let n = 0; n < 200; n++) {
      for (const r of rollAffixes(HATCHET, 9, new Rng([n, 3, 3, 3]), 2, { blessing: 'blessed' })) {
        for (const k of bundleKeys(AFFIXES.get(r.id).bundle)) expect(reserved.has(k), r.id + ' overlaps ' + k).toBe(false);
      }
    }
  });

  it('lifts rolls with a rank bonus but never past the tier maximum', () => {
    for (let n = 0; n < 100; n++) {
      for (const r of rollAffixes(HATCHET, 8, new Rng([n, 2, 2, 2]), 2, {}, 5)) {
        expect(r.roll).toBe(affixTierAt(AFFIXES.get(r.id), 8)?.max);
      }
    }
  });
});

describe('an affixed item', () => {
  const item = (): ItemInstance => ({ def: HATCHET.id, qty: 1, affixes: [{ id: AFFIX_BRUTAL.id, roll: 2 }, { id: AFFIX_OF_EMBERS.id, roll: 1 }], identified: false });

  it('passes the property invariant and stacks only with an equal one', () => {
    expect(propertyProblems(item())).toEqual([]);
    expect(propertyProblems({ def: HATCHET.id, qty: 1, affixes: [{ id: AFFIX_BRUTAL.id, roll: 2 }, { id: AFFIX_PRECISE.id, roll: 1 }] })).toContain('"item.iron_hatchet" has two prefix affixes');
    expect(canStack(item(), item())).toBe(false); // gear never stacks
  });

  it('scales its bundle by the roll, credited to the affix, and shows its name only once identified', () => {
    const { state, actor } = setup();
    const worn = item();
    actor.inventory = { items: [], equipped: { mainHand: worn } };
    expect(itemName(state, worn, actor)).toBe('Iron hatchet');
    const damage = getStat(state, actor, 'damage');
    expect(damage.parts.some((p) => p.source.id === AFFIX_BRUTAL.id && p.value === 2)).toBe(true);
    const base = itemValue(state, worn);
    identifyInstance(state, worn);
    expect(itemName(state, worn, actor)).toBe('Brutal II Iron hatchet of Embers');
    expect(itemValue(state, worn)).toBe(base + 2 * AFFIX_BRUTAL.valuePerPoint + AFFIX_OF_EMBERS.valuePerPoint);
    const reloaded = (getEntity(deserialize(serialize(state)), actor.id) as ActorEntity).inventory?.equipped?.mainHand;
    expect(reloaded?.affixes).toEqual(worn.affixes);
  });

  it('joins its suffix with a special enchantment’s: of Embers and Draining', () => {
    const { state, actor } = setup();
    const worn: ItemInstance = { def: HATCHET.id, qty: 1, affixes: [{ id: AFFIX_OF_EMBERS.id, roll: 1 }], enchantments: [{ id: ENCHANT_VAMPIRIC.id, level: 1 }] };
    expect(itemName(state, worn, actor)).toContain('of Embers and Draining');
    expect(itemName(state, { def: HATCHET.id, qty: 1, enchantments: [{ id: ENCHANT_VAMPIRIC.id, level: 1 }] }, actor)).toBe('Iron hatchet of Draining');
  });
});

describe('floor loot affixes', () => {
  const floor = (seed: number, chance: number) =>
    generateFloor(
      { ...FLOOR_HALLS, steps: FLOOR_HALLS.steps.map((s) => (s.step === 'gen.loot' ? { ...s, params: { ...(s.params as object), affixChance: chance } } : s)) },
      new Rng([5, 5, 5, seed]),
      { depth: 6, danger: 6, seed, floorId: 'd6', loot: new Rng(lootRngState(seed, 'd6')) },
    );

  it('draws from a stream of its own: with affixes off, every other roll is the same', () => {
    let any = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const off = floor(seed, 0);
      const on = floor(seed, 1);
      expect(on.items?.length).toBe(off.items?.length);
      (on.items ?? []).forEach((planned, i) => {
        const { affixes, ...rest } = planned.item;
        if (affixes !== undefined) any++;
        expect(rest).toEqual(off.items?.[i]?.item);
        expect(planned.pos).toEqual(off.items?.[i]?.pos);
      });
      expect(on.spawns).toEqual(off.spawns);
    }
    expect(any).toBeGreaterThan(0);
  });

  it('gives gear affixes and a second only from the second depth, never to cursed gear', () => {
    let seconds = 0;
    for (let seed = 1; seed <= 60; seed++) {
      for (const p of floor(seed, 1).items ?? []) {
        if (p.item.affixes === undefined) continue;
        expect(ITEMS.get(p.item.def).gear).toBeDefined();
        expect(p.item.blessing).not.toBe('cursed');
        expect(p.item.identified).toBe(false);
        if (p.item.affixes.length === 2) seconds++;
      }
    }
    expect(AFFIX_SECOND_DEPTH).toBeLessThanOrEqual(6);
    expect(seconds).toBeGreaterThan(0);
  });
});

describe('worth as a tiebreak', () => {
  it('prefers an identified affixed piece the stats cannot separate from a plain one, never the reverse, never unidentified', () => {
    const { state, actor } = setup();
    const plain: ItemInstance = { def: HATCHET.id, qty: 1 };
    const embers: ItemInstance = { def: HATCHET.id, qty: 1, affixes: [{ id: AFFIX_OF_EMBERS.id, roll: 2 }] };
    expect(gearBeats(state, actor, embers, plain)).toBe(true);
    expect(gearBeats(state, actor, plain, embers)).toBe(false);
    expect(gearBeats(state, actor, { ...embers, identified: false }, plain, true)).toBe(false);
    expect(gearBeats(state, actor, plain, { ...plain })).toBe(false);
  });
});

describe('worth tiebreak safety', () => {
  const plain: ItemInstance = { def: HATCHET.id, qty: 1 };
  const strong: ItemInstance = { def: HATCHET.id, qty: 1, enchant: 3 };
  const embers1: ItemInstance = { def: HATCHET.id, qty: 1, affixes: [{ id: AFFIX_OF_EMBERS.id, roll: 1 }] };
  const embers2: ItemInstance = { def: HATCHET.id, qty: 1, affixes: [{ id: AFFIX_OF_EMBERS.id, roll: 2 }] };

  it('lets a strictly stronger plain weapon beat a weaker trigger-affixed one', () => {
    const { state, actor } = setup();
    expect(gearBeats(state, actor, strong, embers2)).toBe(true);
    expect(gearBeats(state, actor, embers2, strong)).toBe(false);
  });

  it('never cycles: among several pieces, no three beat one another in a ring', () => {
    const { state, actor } = setup();
    const items = [plain, strong, embers1, embers2];
    const beats = items.map((a) => items.map((b) => gearBeats(state, actor, a, b)));
    for (let i = 0; i < items.length; i++) {
      expect(beats[i]?.[i]).toBe(false);
      for (let j = 0; j < items.length; j++) {
        if (beats[i]?.[j] === true) expect(beats[j]?.[i]).toBe(false);
        for (let k = 0; k < items.length; k++) expect(beats[i]?.[j] === true && beats[j]?.[k] === true && beats[k]?.[i] === true).toBe(false);
      }
    }
  });

  it('names worth in the trace when worth decided the pick', () => {
    const { state, actor } = setup();
    actor.inventory = { items: [embers2], equipped: { mainHand: { def: HATCHET.id, qty: 1 } } };
    const verdict = evaluateUpgrade(state, actor, embers2);
    expect(verdict.slot).toBe('mainHand');
    expect(verdict.weighing).toMatch(/over Iron hatchet: worth \d+ vs \d+/);
  });
});
