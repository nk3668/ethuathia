/**
 * The pack and stash gear comparison (ETH-384): what it counts as replaced, and when it refuses to
 * give a firm verdict.
 */
import { describe, expect, it } from 'vitest';
import { createRun, gearCompareSummary, getEntity } from '../../src/sim';
import type { ActorEntity, ItemInstance } from '../../src/sim';

function setup() {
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
  const worn = mira.inventory?.equipped;
  if (worn?.mainHand === undefined) throw new Error('expected starting main-hand weapon');
  return { state, mira, worn, weapon: worn.mainHand };
}

describe('gearCompareSummary (ETH-384)', () => {
  it('shows a known bargain’s lock separately from the stat comparison', () => {
    const { state, mira, weapon } = setup();
    const bargain: ItemInstance = { def: weapon.def, qty: 1, blessing: 'cursed', enchantments: [{ id: 'enchant.wild_swing', level: 1 }] };
    const hidden: ItemInstance = { ...bargain, identified: false };
    expect(gearCompareSummary(state, mira, hidden)).toEqual(gearCompareSummary(state, mira, { def: weapon.def, qty: 1, identified: false }));
    const comparison = gearCompareSummary(state, mira, bargain);
    expect(comparison?.note).toContain('locks the slot');
    expect(comparison?.note).not.toContain('▼ Cursed');
    delete bargain.blessing;
    expect(gearCompareSummary(state, mira, bargain)?.note).not.toContain('Cursed');
  });

  it('reports upgrade, downgrade, same stats, cursed, empty slot, and hides unknown jewelry types', () => {
    const { state, mira, weapon: baseWeapon } = setup();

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

  it('counts the off-hand item as lost when a two-handed weapon would take both hands', () => {
    const { state, mira, worn } = setup();
    const warbow: ItemInstance = { def: 'item.yew_warbow', qty: 1 };
    Reflect.deleteProperty(worn, 'offHand');
    const bare = gearCompareSummary(state, mira, warbow);
    worn.offHand = { def: 'item.round_shield', qty: 1 };
    const shielded = gearCompareSummary(state, mira, warbow);
    expect(shielded?.note).toContain('Oak cudgel and Round shield');
    expect(shielded?.note).not.toBe(bare?.note);
    expect(shielded?.kind).not.toBe('upgrade');
    // A one-handed weapon leaves the shield where it is.
    expect(gearCompareSummary(state, mira, { def: 'item.oak_cudgel', qty: 1 })?.note).not.toContain('Round shield');
  });

  it('gives the mixed verdict, and says which item, when a special effect is involved', () => {
    const { state, mira, worn } = setup();
    const hatchet: ItemInstance = { def: 'item.iron_hatchet', qty: 1, enchant: 2 };
    const emberbrand: ItemInstance = { def: 'item.iron_hatchet', qty: 1, enchant: 1, artifact: 'artifact.emberbrand' };
    worn.mainHand = emberbrand;
    const overEmber = gearCompareSummary(state, mira, hatchet);
    expect(overEmber?.kind).toBe('sidegrade');
    expect(overEmber?.note).toContain('Emberbrand has a special effect');
    expect(overEmber?.note).not.toContain('Same stats');
    worn.mainHand = hatchet;
    const toEmber = gearCompareSummary(state, mira, emberbrand);
    expect(toEmber?.kind).toBe('sidegrade');
    expect(toEmber?.note).toContain('This item has a special effect');
  });

  it('gives an unidentified item no firm verdict, and reads the same whatever it hides', () => {
    const { state, mira } = setup();
    const look = { def: 'item.oak_cudgel', qty: 1, identified: false } as const;
    const plain = gearCompareSummary(state, mira, { ...look });
    expect(plain?.kind).toBe('sidegrade');
    expect(plain?.note).toContain('known stats only');
    const hidden: Partial<ItemInstance>[] = [
      { enchant: 3 },
      { enchant: -2 },
      { blessing: 'blessed' },
      { blessing: 'cursed' },
      { affixes: [{ id: 'affix.brutal', roll: 3 }] },
      { affixes: [{ id: 'affix.of_embers', roll: 2 }] },
      { enchantments: [{ id: 'enchant.keen', level: 1 }] },
      { artifact: 'artifact.emberbrand' },
    ];
    for (const extra of hidden) expect(gearCompareSummary(state, mira, { ...look, ...extra }), JSON.stringify(extra)).toEqual(plain);
  });

  it('says an off-hand item cannot go on over a two-handed weapon, whatever it hides', () => {
    const { state, mira, worn } = setup();
    worn.mainHand = { def: 'item.yew_warbow', qty: 1 };
    Reflect.deleteProperty(worn, 'offHand');
    const shield: ItemInstance = { def: 'item.round_shield', qty: 1 };
    const plain = gearCompareSummary(state, mira, shield);
    expect(plain?.kind).toBe('sidegrade');
    expect(plain?.note).toContain("Can't equip yet: take off Yew warbow first");
    expect(plain?.note).not.toContain('Upgrade');

    const cursed = gearCompareSummary(state, mira, { ...shield, blessing: 'cursed' });
    expect(cursed?.kind).toBe('downgrade');
    expect(cursed?.note).toContain('▼ Cursed');
    expect(cursed?.note).toContain('take off Yew warbow');

    const look = { ...shield, identified: false } as const;
    const unknown = gearCompareSummary(state, mira, { ...look });
    for (const extra of [{ enchant: 3 }, { blessing: 'cursed' }, { affixes: [{ id: 'affix.brutal', roll: 3 }] }] satisfies Partial<ItemInstance>[]) {
      expect(gearCompareSummary(state, mira, { ...look, ...extra }), JSON.stringify(extra)).toEqual(unknown);
    }
  });
});
