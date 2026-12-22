import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultJobs, formatPartySweep, formatReport, headlessParty, MAX_JOBS, parseSimArgs, partySweepRow, runSeeds } from '../../tools/headless';
import { runPartySweep, runSeedsParallel } from '../../tools/parallel';
import { formatComparison, jobsFlagSupported, makeReport } from '../../tools/compare';

describe('parallel harness (ETH-152)', () => {
  it('gives the same report for --jobs 1 and --jobs 3', async () => {
    const cap = 300;
    const options = { cap, party: headlessParty(1) };
    const serial = runSeeds(1, 6, options);
    const parallel = await runSeedsParallel(1, 6, options, 3);
    expect(parallel.map((r) => r.seed)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(parallel.map((r) => r.hash)).toEqual(serial.map((r) => r.hash));
    // The workers run a bundle of the harness, this thread the sources: every field must agree (ETH-352).
    expect(parallel).toEqual(serial);
    expect(formatReport(parallel, cap)).toBe(formatReport(serial, cap));
    const args = { from: 1, seeds: 6, cap, party: 1 };
    expect(JSON.stringify(makeReport(args, parallel))).toBe(JSON.stringify(makeReport(args, serial)));
  }, 60_000);

  it('gives the same --party-sweep table for --jobs 1 and --jobs 3', async () => {
    const base = { from: 1, seeds: 3, cap: 200, preset: 'fresh' as const, upgrades: [], rules: 'baseline' as const };
    const one = await runPartySweep({ ...base, jobs: 1 });
    const three = await runPartySweep({ ...base, jobs: 3 });
    expect(three).toBe(one);
  }, 120_000);

  it('forwards --omens and --contract in --party-sweep', async () => {
    const base = { from: 1, seeds: 2, cap: 200, preset: 'fresh' as const, upgrades: [], rules: 'baseline' as const, jobs: 1 };
    await expect(runPartySweep({ ...base, omens: [{ id: 'omen.nope', rank: 1 }] })).rejects.toThrow(/unknown Omen/);
    await expect(runPartySweep({ ...base, contract: 'contract.nope' })).rejects.toThrow(/unknown contract/);
    const omens = [{ id: 'omen.stalkers_ledger', rank: 3 }];
    const contract = 'contract.cold_anvil';
    const swept = await runPartySweep({ ...base, omens, contract });
    const expected = formatPartySweep(
      [1, 2, 3, 4].map((size) =>
        partySweepRow(size, runSeeds(1, 2, { cap: 200, party: headlessParty(size), preset: 'fresh', upgrades: [], rules: 'baseline', contracts: [contract], omens })),
      ),
    );
    expect(swept).toBe(expected);
  }, 60_000);

  it('parses --jobs', () => {
    expect(parseSimArgs([]).jobs).toBe(defaultJobs());
    expect(parseSimArgs(['--jobs', '4']).jobs).toBe(4);
    expect(() => parseSimArgs(['--jobs', '0'])).toThrow(/--jobs/);
    expect(() => parseSimArgs(['--jobs', String(MAX_JOBS + 1)])).toThrow(/--jobs/);
  });

  it('omits jobs from report args so reports with different --jobs compare cleanly', () => {
    const results = runSeeds(1, 2, { cap: 200, party: headlessParty(1) });
    const base = { from: 1, seeds: 2, cap: 200, party: 1 };
    const r1 = makeReport({ ...base, jobs: 1 }, results);
    const r4 = makeReport({ ...base, jobs: 4 }, results);
    expect(r1.args).toEqual(base);
    expect(r4.args).toEqual(base);
    const comparison = formatComparison(r1, r4);
    expect(comparison).toContain('all 2 shared seeds end the same');
    expect(comparison).not.toContain('different arguments');
  });

  it('detects whether a checkout supports --jobs', () => {
    expect(jobsFlagSupported(join(import.meta.dirname, '..', '..'))).toBe(true);
    expect(jobsFlagSupported(tmpdir())).toBe(false);
  });
});
