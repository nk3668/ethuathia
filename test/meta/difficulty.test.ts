import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, DUNGEONS, STRATA } from '../../src/content';
import type { DungeonDef } from '../../src/content';
import { buildRunConfig, defaultRunChoices, DIFFICULTY_BANDS, dungeonDifficulty, newProfile } from '../../src/meta';
import { createRun } from '../../src/sim';

/** A plain definition, with only what the preview reads varied. */
function fixture(over: Partial<DungeonDef> = {}): DungeonDef {
  return { id: 'dungeon.fixture', name: 'Fixture', description: 'x', tags: [], depth: { min: 9, max: 12 }, danger: { start: 1, perFloor: 1 }, floorType: 'floor.halls', ...over };
}

const SURGE = { surge: { dangerWindow: 2, templateBonus: 0.1, countMul: 1.1 } };

describe('dungeonDifficulty tiers', () => {
  it('puts the Old Delve in Moderate and the Underfold in Brutal, by the bottom Danger of the shortest descent', () => {
    expect(dungeonDifficulty(DUNGEON_OLD_DELVE)).toMatchObject({ tier: 1, tierCount: 4, label: 'Moderate' });
    expect(dungeonDifficulty(DUNGEON_UNDERFOLD)).toMatchObject({ tier: 4, tierCount: 4, label: 'Brutal' });
  });

  it('follows DIFFICULTY_BANDS, inclusive at each edge', () => {
    expect(DIFFICULTY_BANDS).toEqual([12, 16, 20]);
    // perFloor 1, start 1: bottom Danger = depth.min.
    const tierAt = (bottom: number) => dungeonDifficulty(fixture({ depth: { min: bottom, max: bottom } })).tier;
    expect([1, 12, 13, 16, 17, 20, 21, 99].map(tierAt)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(dungeonDifficulty(fixture({ depth: { min: 21, max: 21 } })).label).toBe('Brutal');
  });

  it('uses the shortest descent, not the longest', () => {
    expect(dungeonDifficulty(fixture({ depth: { min: 12, max: 40 } })).tier).toBe(1);
  });

  it('is a plain function of the definition', () => {
    expect(dungeonDifficulty(DUNGEON_UNDERFOLD)).toEqual(dungeonDifficulty({ ...DUNGEON_UNDERFOLD }));
  });
});

describe('dungeonDifficulty text', () => {
  it('says the Danger range, the climb home and the surge', () => {
    expect(dungeonDifficulty(fixture({ encounters: SURGE })).summary).toBe(
      'Danger 1 at the top, 9 to 12 at the bottom. The climb home is the same 9 to 12 floors, and the way up is harder than the way down.',
    );
  });

  it('adds the steepness clause only in the Severe and Brutal tiers, adapting wording when Danger starts above 2', () => {
    expect(dungeonDifficulty(DUNGEON_UNDERFOLD).summary).toBe(
      'Danger 4 at the top, 24 to 28 at the bottom: danger climbs steeply toward the bottom. The climb home is the same 21 to 25 floors, and the way up is harder than the way down.',
    );
    expect(dungeonDifficulty(fixture({ depth: { min: 21, max: 25 }, danger: { start: 1, perFloor: 1 }, encounters: SURGE })).summary).toBe(
      'Danger 1 at the top, 21 to 25 at the bottom: the first floors are gentle, the last are far harder. The climb home is the same 21 to 25 floors, and the way up is harder than the way down.',
    );
    expect(dungeonDifficulty(DUNGEON_OLD_DELVE).summary).not.toContain('gentle');
  });

  it('leaves the surge half-sentence out of a dungeon with none', () => {
    const { summary } = dungeonDifficulty(fixture());
    expect(summary).toBe('Danger 1 at the top, 9 to 12 at the bottom. The climb home is the same 9 to 12 floors.');
  });

  it('prints a fixed depth as one number', () => {
    expect(dungeonDifficulty(fixture({ depth: { min: 9, max: 9 } })).summary).toBe('Danger 1 at the top, 9 at the bottom. The climb home is the same 9 floors.');
    expect(dungeonDifficulty(fixture({ depth: { min: 1, max: 1 } })).summary).toContain('the same 1 floor.');
  });

  it('skips the steepness clause when the Danger does not climb', () => {
    const flat = dungeonDifficulty(fixture({ depth: { min: 40, max: 40 }, danger: { start: 40, perFloor: 0 } }));
    expect(flat.tier).toBe(4);
    expect(flat.summary).toBe('Danger 40 at the top, 40 at the bottom. The climb home is the same 40 floors.');
  });

  it('rounds a fractional slope down and collapses a range that rounds the same', () => {
    const slow = dungeonDifficulty(fixture({ depth: { min: 9, max: 10 }, danger: { start: 4, perFloor: 0.1 } }));
    expect(slow.summary).toContain('Danger 4 at the top, 4 at the bottom.');
    const steep = dungeonDifficulty(fixture({ depth: { min: 10, max: 12 }, danger: { start: 4, perFloor: 1.2 } }));
    expect(steep.summary).toContain('Danger 4 at the top, 14 to 17 at the bottom.');
  });

  it('has a tooltip that repeats the summary and what the label is not', () => {
    const d = dungeonDifficulty(DUNGEON_UNDERFOLD);
    expect(d.detail).toContain(d.summary);
    expect(d.detail).toContain('Brutal (4 of 4)');
    expect(d.detail).toContain('does not predict how a run will go');
  });
});

describe('the preview never leaks what a run rolls or what lies below (ETH-295)', () => {
  const dungeons = [...DUNGEONS.all(), fixture({ encounters: SURGE }), fixture({ depth: { min: 9, max: 9 } })];

  function previewText(def: DungeonDef): string {
    const d = dungeonDifficulty(def);
    return [d.label, d.summary, d.detail].join('\n');
  }

  it('is unchanged by creating runs that roll different depths (it reads only the definition)', () => {
    const profile = newProfile();
    const choices = defaultRunChoices();
    const depthOf = (seed: number) => Object.keys(createRun(buildRunConfig(profile, choices, seed), seed).dungeon.nodes).length;
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const a = seeds[0] as number;
    const b = seeds.find((s) => depthOf(s) !== depthOf(a));
    expect(b).toBeDefined();
    expect(depthOf(b as number)).not.toBe(depthOf(a));
    const before = dungeonDifficulty(DUNGEON_OLD_DELVE);
    createRun(buildRunConfig(profile, choices, a), a);
    createRun(buildRunConfig(profile, choices, b as number), b as number);
    expect(dungeonDifficulty(DUNGEON_OLD_DELVE)).toEqual(before);
  });

  it('names no stratum, and prints only the allowed integers', () => {
    for (const def of dungeons) {
      const text = previewText(def);
      for (const stratum of STRATA.all()) {
        expect(text).not.toContain(stratum.id);
        expect(text).not.toContain(stratum.name);
      }
      expect(text).not.toMatch(/strat/i);
      const bottom = (floors: number) => Math.floor(def.danger.start + (floors - 1) * def.danger.perFloor);
      const tier = dungeonDifficulty(def);
      const allowed = new Set([def.depth.min, def.depth.max, def.danger.start, bottom(def.depth.min), bottom(def.depth.max), tier.tier, tier.tierCount]);
      for (const n of text.match(/\d+/g) ?? []) expect(allowed.has(Number(n))).toBe(true);
      // The count of strata a dungeon has, and its stratum lengths, appear nowhere.
      if (def.strata !== undefined) expect(text).not.toMatch(new RegExp(`\\b${def.strata.length}\\s+(strata|bands|themes)`, 'i'));
    }
  });

  it('takes the definition as its only argument', () => {
    expect(dungeonDifficulty.length).toBe(1);
  });

  it('never imports from the simulation', () => {
    const source = readFileSync('src/meta/prepare/difficulty.ts', 'utf8');
    expect(source).not.toMatch(/from\s+['"][^'"]*\/sim(\/|['"])/);
    expect(source).not.toMatch(/from\s+['"][^'"]*\/ui(\/|['"])/);
  });

  it('keeps to plain wording: no odds, no percentages, no advice', () => {
    for (const def of dungeons) {
      const text = previewText(def);
      for (const word of ['chance', 'probability', 'odds', '%', 'recommended', 'you will', 'win rate', 'likely']) {
        expect(text.toLowerCase()).not.toContain(word);
      }
    }
  });
});
