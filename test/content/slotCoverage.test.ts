/**
 * ETH-353: every equipment slot keeps an ordinary base in the loot table on every floor of every
 * dungeon, so no slot silently stops dropping partway down.
 */
import { describe, expect, it } from 'vitest';
import { DUNGEONS, EQUIP_SLOTS, gearSlots, type EquipSlot } from '../../src/content';
import { lootTable } from '../../src/sim/items/loot';

/** The one gap by design: amulets start on floor 2. */
const EXCEPTIONS: readonly { readonly slot: EquipSlot; readonly floor: number }[] = [{ slot: 'neck', floor: 1 }];

const covered = (floor: number): Set<EquipSlot> => new Set(lootTable(floor).flatMap((d) => gearSlots(d)));

describe('loot covers every equipment slot (ETH-353)', () => {
  it.each(DUNGEONS.all().map((d) => [d.id, d.depth.max] as const))('%s, floors 1 to %i', (_id, max) => {
    const gaps: string[] = [];
    for (let floor = 1; floor <= max; floor++) {
      const slots = covered(floor);
      for (const slot of EQUIP_SLOTS) {
        const excepted = EXCEPTIONS.some((e) => e.slot === slot && e.floor === floor);
        if (!slots.has(slot) && !excepted) gaps.push(`floor ${floor}: ${slot}`);
      }
    }
    expect(gaps).toEqual([]);
  });

  it.each([
    [14, 'item.catacomb_sallet'],
    [14, 'item.brinehide_gloves'],
    [14, 'item.rootsole_boots'],
    [19, 'item.oathwatch_helm'],
    [19, 'item.fathom_gauntlets'],
    [19, 'item.dusk_treads'],
  ] as const)('drops from floor %i and not above: %s', (from, id) => {
    const deepest = Math.max(...DUNGEONS.all().map((d) => d.depth.max));
    for (let floor = 1; floor <= deepest; floor++) {
      expect(lootTable(floor).some((d) => d.id === id), `floor ${floor}`).toBe(floor >= from);
    }
  });
});
