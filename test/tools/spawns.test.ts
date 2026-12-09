import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../../src/content';
import { createRun, debugMonsters } from '../../src/sim';
import type { SimEvent } from '../../src/sim';
import { formatComparison, makeReport } from '../../tools/compare';
import {
  buildHeadlessConfig,
  formatSpawnComparison,
  formatSpawns,
  runSeed,
  spawnDeltas,
  SpawnTracker,
  summarizeSpawns,
  zeroSpawnDefs,
} from '../../tools/headless';
import type { MonsterCount, SeedResult } from '../../tools/headless';

const ids = MONSTERS.all().map((d) => d.id);
const [A, B, C] = ids as [string, string, string];

const result = (seed: number, monsters?: Record<string, MonsterCount>): SeedResult => ({
  seed,
  outcome: 'done',
  turns: 100,
  steps: 100,
  explored: { seen: 1, total: 1, fraction: 1 },
  stuck: { count: 0, firstTurn: null },
  hash: 'h',
  ...(monsters === undefined ? {} : { monsters }),
});

const count = (spawns: number, kills: number, strata: Record<string, number>): MonsterCount => ({ spawns, kills, strata });

describe('SpawnTracker', () => {
  const mon = (id: number, def: string, stratum: string | null = 'stratum.x') => ({ id, def, depth: 1, stratum });

  it('counts a monster once however many steps it is seen, and by stratum', () => {
    const t = new SpawnTracker();
    t.record([], [mon(1, A), mon(2, A, 'stratum.y')]);
    t.record([], [mon(1, A), mon(2, A, 'stratum.y'), mon(3, B, null)]);
    expect(t.result()).toEqual({
      [A]: { spawns: 2, kills: 0, strata: { 'stratum.x': 1, 'stratum.y': 1 } },
      [B]: { spawns: 1, kills: 0, strata: { '-': 1 } },
    });
  });

  it('counts party kills only, and a monster that spawned and died within one step', () => {
    const t = new SpawnTracker();
    const killed = (victim: number, def: string, byParty: boolean) => ({ type: 'killed', byParty, victim, victimDef: def }) as unknown as SimEvent;
    const died = (actor: number, def: string) => ({ type: 'died', actor, def }) as unknown as SimEvent;
    t.record([], [mon(1, A)]);
    t.record([killed(1, A, true), died(1, A), killed(9, B, false), died(9, B), killed(5, 'adventurer.x', true)], [mon(2, C)]);
    expect(t.result()[A]).toMatchObject({ spawns: 1, kills: 1 });
    expect(t.result()[B]).toEqual({ spawns: 1, kills: 0, strata: { '?': 1 } });
    expect(t.result()['adventurer.x']).toBeUndefined();
  });
});

describe('debugMonsters', () => {
  it('lists the monsters of a fresh run with their floor depth, and never the party', () => {
    const state = createRun(buildHeadlessConfig({ depth: 3 }, 3), 3);
    const found = debugMonsters(state);
    expect(found.length).toBeGreaterThan(0);
    for (const m of found) {
      expect(MONSTERS.has(m.def)).toBe(true);
      expect(state.party).not.toContain(m.id);
      expect(m.depth).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('summarizeSpawns and formatSpawns', () => {
  const results = [
    result(1, { [A]: count(3, 2, { 's.a': 3 }), [B]: count(1, 0, { 's.b': 1 }) }),
    result(2, { [A]: count(2, 2, { 's.a': 1, 's.b': 1 }), [B]: count(0, 0, {}) }),
  ];

  it('sums seeds, counts the seeds that saw each monster and sorts by spawns', () => {
    const rows = summarizeSpawns(results);
    expect(rows[0]).toEqual({ def: A, spawns: 5, kills: 4, seeds: 2, strata: { 's.a': 4, 's.b': 1 } });
    expect(rows[1]).toMatchObject({ def: B, spawns: 1, seeds: 1 });
  });

  it('lists every content monster that never spawned', () => {
    const zero = zeroSpawnDefs(summarizeSpawns(results));
    expect(zero).not.toContain(A);
    expect(zero).not.toContain(B);
    expect(zero).toContain(C);
    expect(zero).toHaveLength(ids.length - 2);
  });

  it('prints a compact table with the top N and the zero-spawn list', () => {
    const text = formatSpawns(results, 1);
    expect(text).toContain('top 1 of 2, 1 more in the JSON report');
    expect(text).toMatch(/spawns\s+kills\s+seeds\s+strata/);
    expect(text).toContain('5');
    expect(text).toContain('s.a 4, s.b 1');
    expect(text).toContain(`Zero-spawn monsters (${ids.length - 2}):`);
  });

  it('prints nothing for results without counts (reports from before ETH-239)', () => {
    expect(formatSpawns([result(1)])).toBe('');
    expect(summarizeSpawns([result(1)])).toEqual([]);
  });
});

describe('spawn comparison', () => {
  const before = [result(1, { [A]: count(4, 4, {}), [B]: count(0, 0, {}) })];
  const after = [result(1, { [A]: count(0, 0, {}), [B]: count(2, 1, {}), [C]: count(7, 5, {}) })];

  it('flags monsters that went from zero to some spawns, or back', () => {
    const deltas = spawnDeltas(before, after);
    expect(deltas.find((d) => d.def === A)).toMatchObject({ before: 4, after: 0, flag: 'vanished' });
    expect(deltas.find((d) => d.def === B)).toMatchObject({ before: 0, after: 2, flag: 'appeared' });
    expect(deltas.every((d) => d.flag !== null)).toBe(true);
  });

  it('reports plain deltas for monsters that kept spawning, after the flagged ones', () => {
    const deltas = spawnDeltas([result(1, { [A]: count(4, 0, {}), [B]: count(1, 0, {}) })], [result(1, { [A]: count(9, 0, {}), [B]: count(0, 0, {}) })]);
    expect(deltas.map((d) => [d.def, d.flag])).toEqual([[B, 'vanished'], [A, null]]);
    expect(formatSpawnComparison(before, after, { before: 'base', after: 'head' })).toMatch(/NEW: now spawns/);
    expect(formatSpawnComparison(before, after, { before: 'base', after: 'head' })).toMatch(/GONE: no longer spawns/);
  });

  it('says nothing changed, and says so when a side lacks counts', () => {
    expect(formatSpawnComparison(before, before, { before: 'a', after: 'b' })).toMatch(/no monster changed/);
    expect(formatSpawnComparison([result(1)], after, { before: 'a', after: 'b' })).toMatch(/not compared/);
    expect(formatSpawnComparison([result(1)], [result(1)], { before: 'a', after: 'b' })).toBe('');
  });

  it('is part of the comparison table, and the report keeps the full table', () => {
    const args = { from: 1, seeds: 1, cap: 100, party: 1 };
    const b = makeReport(args, before);
    const a = makeReport(args, after);
    expect(a.spawns?.map((r) => r.def)).toContain(C);
    expect(formatComparison(b, a)).toContain('Monster spawns (before -> after): 3 flagged');
    expect(makeReport(args, [result(1)]).spawns).toBeUndefined();
  });
});

describe('a real run', () => {
  it('records spawns for every monster that was killed, with the strata they stood on', () => {
    const r = runSeed(1, { depth: 3 });
    const rows = summarizeSpawns([r]);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.spawns, row.def).toBeGreaterThanOrEqual(row.kills);
      expect(Object.values(row.strata).reduce((x, y) => x + y, 0)).toBe(row.spawns);
    }
    expect(rows.reduce((n, row) => n + row.kills, 0)).toBe(r.kills);
  });
});
