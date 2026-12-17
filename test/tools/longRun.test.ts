import { describe, expect, it } from 'vitest';
import { formatReport, headlessParty, runSeed } from '../../tools/headless';
import type { SeedResult } from '../../tools/headless';
import { formatLongRun, goldPerHour, levelByFloor, longestFloor } from '../../tools/headless/longRun';

const run = (seed: number, over: Partial<SeedResult> = {}): SeedResult => ({
  seed,
  outcome: 'done',
  turns: 300,
  steps: 3600,
  explored: { seen: 1, total: 1, fraction: 1 },
  stuck: { count: 0, firstTurn: null },
  hash: '0',
  depth: 3,
  bottom: 3,
  gold: 100,
  floors: [
    { depth: 1, turns: 100, explored: 1, level: 1, floorType: null },
    { depth: 2, turns: 150, explored: 1, level: 3, floorType: 'floor.halls' },
    { depth: 3, turns: 900, explored: 1, level: 5, floorType: 'floor.halls' },
  ],
  ...over,
});

describe('long-run columns (ETH-248)', () => {
  it('averages the level on arrival per depth over the runs that reached it', () => {
    const a = run(1);
    const b = run(2, { floors: [{ depth: 1, turns: 10, explored: 1, level: 1 }, { depth: 2, turns: 10, explored: 1, level: 5 }] });
    expect(levelByFloor([a, b])).toEqual([
      { depth: 1, level: 1, runs: 2 },
      { depth: 2, level: 4, runs: 2 },
      { depth: 3, level: 5, runs: 1 },
    ]);
  });

  it('finds the longest floor with its type and seed', () => {
    expect(longestFloor([run(1), run(2, { floors: [{ depth: 1, turns: 5, explored: 1 }] })])).toMatchObject({ depth: 3, turns: 900, seed: 1, floorType: 'floor.halls' });
    expect(longestFloor([run(1, { floors: [] })])).toBeNull();
  });

  it('turns gold and steps into gold per hour at 1x', () => {
    expect(goldPerHour([run(1, { gold: 50, steps: 18000 })])).toBeCloseTo(50);
    expect(goldPerHour([run(1, { gold: undefined })])).toBeNull();
  });

  it('prints nothing for reports without the new fields and the lines for new ones', () => {
    expect(formatLongRun([run(1, { floors: undefined, gold: undefined })])).toBe('');
    const text = formatLongRun([run(1)]);
    expect(text).toContain('Gold per hour at 1x');
    expect(text).toContain('Level by floor');
    expect(text).toContain('floor.halls 64x32');
    expect(text).toContain('turns on floor 3 (floor.halls 64x32)');
  });

  it('records level and floor type on a real run, and the report shows them', () => {
    const r = runSeed(1, { cap: 400 });
    expect(r.floors?.[0]?.level).toBeGreaterThanOrEqual(1);
    expect(formatReport([r], 400)).toContain('Level by floor');
  });

  it('keeps the arrival level and floor type of the first visit through a victory with its return trip', () => {
    const r = runSeed(1, { depth: 2, party: headlessParty(4) });
    expect(r.end).toBe('victory');
    const floors = r.floors ?? [];
    expect(floors.map((f) => f.depth)).toEqual([1, 2]);
    expect(floors[0]?.floorType).toBe('floor.halls');
    expect(floors[1]?.floorType).toBe('floor.halls');
    expect(floors[1]?.level).toBeGreaterThanOrEqual(floors[0]?.level ?? 0);
  });
});
