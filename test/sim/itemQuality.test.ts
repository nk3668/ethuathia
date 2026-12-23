/**
 * Derived gear quality tiers (ETH-384): computed purely from visible item properties and
 * strictly respecting identification secrecy (never peeking at hidden properties).
 */
import { describe, expect, it } from 'vitest';
import { createRun, gearCompareSummary, getEntity, itemQuality } from '../../src/sim';
import type { ActorEntity, ItemInstance } from '../../src/sim';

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
    expect(itemQuality(STATE, blade({ enchant: -1 }))).toBe('cursed');
  });
});

describe('gearCompareSummary (ETH-384)', () => {
  it('reports upgrade, downgrade, same stats, cursed, empty slot, and hides unknown jewelry types', () => {
    const state = createRun(
      {
        party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
        depth: 2,
        floorText: ['###', '#@#', '###'],
        monsters: false,
      },
      1,
    );
    const mira = getEntity(state, state.party[0] as number) as ActorEntity;
    const baseWeapon = mira.inventory?.equipped?.mainHand;
    if (baseWeapon === undefined) throw new Error('expected starting main-hand weapon');

    const better = gearCompareSummary(state, mira, { ...baseWeapon, enchant: 2 });
    expect(better?.kind).toBe('upgrade');
    expect(better?.note).toContain('▲ Upgrade');
    expect(better?.note).toContain('Damage +2');

    const same = gearCompareSummary(state, mira, { ...baseWeapon });
    expect(same?.kind).toBe('same');
    expect(same?.note).toContain('= Same stats');

    const cursed = gearCompareSummary(state, mira, { ...baseWeapon, blessing: 'cursed' });
    expect(cursed?.kind).toBe('downgrade');
    expect(cursed?.note).toContain('▼ Cursed');

    const worse = gearCompareSummary(state, mira, { ...baseWeapon, enchant: -1 });
    expect(worse?.kind).toBe('downgrade');
    expect(worse?.note).toContain('▼ Downgrade');

    // Empty head slot: cap is a clear upgrade over empty head slot.
    const cap = gearCompareSummary(state, mira, { def: 'item.iron_cap', qty: 1 });
    expect(cap?.kind).toBe('upgrade');
    expect(cap?.note).toContain('empty head slot');

    // Unidentified jewelry whose base type is unknown returns null (no hidden stat leak).
    const secretRing = gearCompareSummary(state, mira, { def: 'item.brineglass_band', qty: 1, identified: false });
    expect(secretRing).toBeNull();
  });
});
