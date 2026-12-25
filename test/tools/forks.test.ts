/** The harness's route fork flags (ETH-297): parsed, passed to the run and to `--compare`, and reported. */
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DUNGEON_OLD_DELVE, STRATA } from '../../src/content';
import type { DungeonDef, DungeonStratumRef } from '../../src/content';
import { makeReport, simArgv } from '../../tools/compare';
import { unsupportedFlags } from '../../tools/compareFlags';
import { reachabilityProblems } from '../../tools/content-reachability';
import { parseSimArgs } from '../../tools/headless/args';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { formatReport } from '../../tools/headless/format';
import { runSeed } from '../../tools/headless/runner';
import { runOptionsOf } from '../../tools/headless/runOptions';

const FLAGS = ['--forks', 'stratum.middle_workings:stratum.mycelial_warren', '--route-preference', 'alternate'];

describe('the fork flags', () => {
  it('reach the run’s config, and are left out when not given', () => {
    const args = parseSimArgs(FLAGS);
    const config = buildHeadlessConfig(runOptionsOf(args, 1));
    expect(config.forks).toEqual({ 'stratum.middle_workings': 'stratum.mycelial_warren' });
    expect(config.routePreference).toBe('alternate');
    const plain = buildHeadlessConfig(runOptionsOf(parseSimArgs([]), 1));
    expect('forks' in plain || 'routePreference' in plain).toBe(false);
  });

  it('turn every fork off with none, and pass that to --compare’s base ref', () => {
    const args = parseSimArgs(['--forks', 'none']);
    expect(buildHeadlessConfig(runOptionsOf(args, 1)).forks).toEqual({});
    expect(simArgv(makeReport(args, []).args).join(' ')).toContain('--forks none');
  });

  it('refuse an unknown stratum or route', () => {
    expect(() => parseSimArgs(['--forks', 'stratum.middle_workings:stratum.nowhere'])).toThrow(/STRATUM:ALTERNATE/);
    expect(() => parseSimArgs(['--route-preference', 'left'])).toThrow(/--route-preference is stance, usual, alternate/);
  });

  it('go to --compare’s base ref, which must know them', () => {
    const report = makeReport(parseSimArgs(FLAGS), []);
    expect(simArgv(report.args).join(' ')).toContain(FLAGS.join(' '));
    expect(unsupportedFlags('no-such-checkout', report.args)).toEqual(['--forks', '--route-preference']);
  });

  it('stop --compare at `--forks none` for a base whose --forks refuses it', () => {
    const none = makeReport(parseSimArgs(['--forks', 'none']), []);
    const dir = mkdtempSync(join(tmpdir(), 'eth-forks-'));
    try {
      mkdirSync(join(dir, 'tools', 'headless'), { recursive: true });
      // A harness from before ETH-298: it knows --forks, with pairs only.
      writeFileSync(join(dir, 'tools', 'headless', 'args.ts'), '--forks STRATUM:ALTERNATE,...  --forks PAIRS');
      expect(unsupportedFlags(dir, none.args)).toEqual(['--forks none']);
      expect(unsupportedFlags(dir, parseSimArgs(FLAGS.slice(0, 2)))).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    // This checkout's own harness takes it.
    expect(unsupportedFlags(process.cwd(), none.args)).toEqual([]);
  });

  it('report the depths a run walked on an alternate branch', () => {
    const forks = { 'stratum.middle_workings': 'stratum.mycelial_warren' };
    const options = { preset: 'progressed' as const, forks, cap: 2500 };
    const usual = runSeed(1, options);
    const alternate = runSeed(1, { ...options, routePreference: 'alternate' });
    expect(usual.alternateDepths).toBeUndefined();
    expect(alternate.alternateDepths?.length).toBeGreaterThan(0);
    expect(formatReport([alternate])).toContain('1 of 1 runs went down an alternate branch');
    expect(formatReport([usual])).not.toContain('alternate branch');
  });
});

describe('the route type flag', () => {
  const TYPES = ['--route-types', 'route.wakeful,route.laden'];

  it('reaches the run’s config, and is left out when not given', () => {
    const config = buildHeadlessConfig(runOptionsOf(parseSimArgs([...FLAGS, ...TYPES]), 1));
    expect(config.forkRouteTypes).toEqual(['route.wakeful', 'route.laden']);
    expect('forkRouteTypes' in buildHeadlessConfig(runOptionsOf(parseSimArgs(FLAGS), 1))).toBe(false);
  });

  it('refuses anything but two different types', () => {
    for (const bad of ['route.wakeful', 'route.wakeful,route.wakeful', 'route.wakeful,route.nowhere']) {
      expect(() => parseSimArgs(['--route-types', bad])).toThrow(/two different route type ids/);
    }
  });

  it('goes to --compare’s base ref, which must know it', () => {
    const report = makeReport(parseSimArgs(TYPES), []);
    expect(simArgv(report.args).join(' ')).toContain(TYPES.join(' '));
    expect(unsupportedFlags('no-such-checkout', report.args)).toEqual(['--route-types']);
  });
});

describe('the content reachability check', () => {
  it('counts an alternate stratum as one the party can enter', () => {
    const [upper, middle, lower] = DUNGEON_OLD_DELVE.strata ?? [];
    const strata = [upper, middle, lower].map((ref) => STRATA.get(ref?.stratum ?? '')).concat(STRATA.get('stratum.mycelial_warren'));
    const dungeons = [{ ...DUNGEON_OLD_DELVE, strata: [upper, { ...middle, alternate: 'stratum.mycelial_warren' }, lower] as DungeonStratumRef[] }];
    const problems = (input: DungeonDef[]) => reachabilityProblems({ dungeons: input, strata }).filter((p) => p.startsWith('stratum '));
    expect(problems([DUNGEON_OLD_DELVE])).toHaveLength(1);
    expect(problems(dungeons)).toEqual([]);
  });
});
