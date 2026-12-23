/**
 * Derived gear quality tiers (ETH-384): computed purely from visible item properties and
 * strictly respecting identification secrecy (never peeking at hidden properties).
 */
import { describe, expect, it } from 'vitest';
import { createRun, itemQuality } from '../../src/sim';
import type { ItemInstance } from '../../src/sim';

const STATE = createRun(
  {
    party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
    depth: 2,
    floorText: ['###', '#@#', '###'],
    monsters: false,
  },
  1,
);

const blade = (extra: Partial<ItemInstance> = {}): ItemInstance => ({
  def: 'item.oak_cudgel',
  qty: 1,
  ...extra,
});

describe('itemQuality (ETH-384)', () => {
  it('returns undefined for non-gear items', () => {
    expect(itemQuality(STATE, { def: 'item.mending_draught', qty: 1 })).toBeUndefined();
  });

  it('always returns unidentified for unidentified gear without leaking hidden artifact or curse', () => {
    expect(itemQuality(STATE, blade({ identified: false }))).toBe('unidentified');
    expect(itemQuality(STATE, blade({ identified: false, artifact: 'artifact.emberbrand' }))).toBe('unidentified');
    expect(itemQuality(STATE, blade({ identified: false, blessing: 'cursed', enchant: -2 }))).toBe('unidentified');
    expect(itemQuality(STATE, blade({ identified: false, enchant: 3, affixes: [{ id: 'affix.brutal', roll: 3 }] }))).toBe('unidentified');
  });

  it('scores identified gear into common, uncommon, rare, epic, artifact, and cursed', () => {
    expect(itemQuality(STATE, blade())).toBe('common');
    expect(itemQuality(STATE, blade({ enchant: 1 }))).toBe('uncommon');
    expect(itemQuality(STATE, blade({ blessing: 'blessed' }))).toBe('uncommon');
    expect(itemQuality(STATE, blade({ affixes: [{ id: 'affix.brutal', roll: 1 }] }))).toBe('uncommon');
    expect(
      itemQuality(STATE, blade({ affixes: [{ id: 'affix.brutal', roll: 1 }, { id: 'affix.of_embers', roll: 1 }] })),
    ).toBe('rare');
    expect(itemQuality(STATE, blade({ enchant: 1, enchantments: [{ id: 'enchant.keen', level: 1 }] }))).toBe('rare');
    expect(itemQuality(STATE, blade({ enchant: 3 }))).toBe('rare');
    expect(
      itemQuality(STATE, blade({ enchant: 2, blessing: 'blessed', affixes: [{ id: 'affix.brutal', roll: 3 }] })),
    ).toBe('epic');
    expect(itemQuality(STATE, blade({ artifact: 'artifact.emberbrand' }))).toBe('artifact');
    expect(itemQuality(STATE, blade({ blessing: 'cursed' }))).toBe('cursed');
    expect(itemQuality(STATE, blade({ enchant: -1, blessing: 'cursed' }))).toBe('cursed');
    // Damaged but not cursed (ETH-384): the label says cursed only for a curse.
    expect(itemQuality(STATE, blade({ enchant: -1 }))).toBe('common');
    expect(itemQuality(STATE, blade({ enchant: -2, blessing: 'blessed' }))).toBe('common');
  });
});
