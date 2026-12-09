/**
 * Floor loot has its own RNG stream (ETH-243): a loot-table change moves only loot.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core';
import { defineItem, DUNGEON_OLD_DELVE, FLOOR_HALLS } from '../../src/content';
import { generateFloor } from '../../src/sim';

function build(seed: number, depth: number) {
  return generateFloor(FLOOR_HALLS, Rng.seeded(seed, 'loot-stream'), { depth, danger: depth, dungeon: DUNGEON_OLD_DELVE });
}

describe('loot stream (ETH-243)', () => {
  it('adding a loot entry leaves layout, features and spawns identical and only changes the items', () => {
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
    const before = seeds.map((s) => build(s, 3 + (s % 5)));
    defineItem({
      id: 'item.test_loot_stream_trinket',
      name: 'Stream trinket',
      description: 'A test item with a very heavy loot weight.',
      hint: 'Test.',
      tags: [],
      glyph: { ch: '*', color: '#ffffff' },
      category: 'junk',
      weight: 1,
      value: 1,
      loot: { weight: 500 },
    });
    const after = seeds.map((s) => build(s, 3 + (s % 5)));
    seeds.forEach((_, i) => {
      expect(after[i]?.terrain.toData()).toEqual(before[i]?.terrain.toData());
      expect(after[i]?.features).toEqual(before[i]?.features);
      expect(after[i]?.starts).toEqual(before[i]?.starts);
      expect(after[i]?.spawns).toEqual(before[i]?.spawns);
    });
    expect(after.some((p, i) => JSON.stringify(p.items) !== JSON.stringify(before[i]?.items))).toBe(true);
  });
});
