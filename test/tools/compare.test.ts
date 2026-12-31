import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatComparison,
  makeReport,
  parseReport,
  parseReportText,
  resolveCompareRef,
  refArgs,
  REPO_ROOT,
  simArgv,
  staleBaseWarning,
} from '../../tools/compare';
import { unsupportedFlags, unsupportedMessage } from '../../tools/compareFlags';
import { formatReport, headlessParty, parseSimArgs, runSeeds } from '../../tools/headless';
import type { SeedResult } from '../../tools/headless';

const ARGS = { from: 1, seeds: 3, cap: 1000, party: 4 };

function gitIn(cwd: string, args: string[]): string {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout.trim();
}

function commitFile(cwd: string, name: string, content: string): string {
  writeFileSync(join(cwd, name), content);
  gitIn(cwd, ['add', name]);
  gitIn(cwd, ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', 'commit', '-m', name]);
  return gitIn(cwd, ['rev-parse', 'HEAD']);
}

describe('tools/compare', () => {
  it('reads the printed report table back, for refs from before --json', () => {
    const results = runSeeds(1, 3, { depth: 2, party: headlessParty(4) });
    const parsed = parseReportText(formatReport(results));
    expect(parsed.map((r) => [r.seed, r.turns, r.depth, r.bottom, r.outcome, r.stuck.count, r.hash])).toEqual(
      results.map((r) => [r.seed, r.turns, r.depth, r.bottom, r.outcome, r.stuck.count, r.hash]),
    );
    // Tables from before ETH-058 have no depth column.
    expect(parseReportText('   7    212    100.0%      -  done    0abc')).toEqual([
      expect.objectContaining({ seed: 7, turns: 212, outcome: 'done', hash: '0abc' }),
    ]);
    expect(parseReportText('   7    212    100.0%      -  done    0abc')[0]?.depth).toBeUndefined();
    expect(parsed[0]?.explored.fraction).toBeCloseTo(results[0]?.explored.fraction ?? 0, 3);
  });

  it('round-trips a JSON report and rejects anything else', () => {
    const report = makeReport(ARGS, runSeeds(1, 2, { depth: 2, party: headlessParty(4) }));
    expect(parseReport(JSON.stringify(report), 'r.json')).toEqual(report);
    expect(() => parseReport('{"version":99}', 'old.json')).toThrow('old.json is not a sim report');
    expect(() => parseReport('nope', 'bad.json')).toThrow('bad.json is not JSON');
  });

  it('prints before, after and delta per metric, and which seeds changed', () => {
    const before = makeReport(ARGS, runSeeds(1, 3, { depth: 2, party: headlessParty(4) }));
    const same = formatComparison(before, before);
    expect(same).toMatch(/^metric\s+before\s+after\s+delta/);
    expect(same).toMatch(/runs\s+3\s+3\s+0/);
    expect(same).toMatch(/depth, mean\s+2\.00\s+2\.00\s+0/);
    expect(same).toContain('all 3 shared seeds end the same');

    const slower: SeedResult[] = before.results.map((r) => (r.seed === 2 ? { ...r, turns: r.turns + 50, hash: 'changed' } : r));
    const text = formatComparison(before, makeReport(ARGS, slower));
    expect(text).toMatch(/turns, mean \(done\)\s+[\d.]+\s+[\d.]+\s+\+16\.7 \(\+\d+\.\d%\)/);
    expect(text).toContain('1 of 3 shared seeds end differently: 2.');

    // Reports from different arguments are not comparable: an error, not a note.
    expect(() => formatComparison(before, makeReport({ ...ARGS, cap: 500 }, before.results))).toThrow(/different arguments/);
    expect(() => formatComparison(before, makeReport({ ...ARGS, preset: 'progressed' }, before.results))).toThrow(/different arguments/);
    const withWarning = formatComparison(before, before, undefined, ['Warning: stale base']);
    expect(withWarning).toContain('Warning: stale base');
  });

  it('says which bonus sections each side placed (ETH-406)', () => {
    const before = makeReport(ARGS, []);
    const live = { ...before, sections: 'the live 40% chance per type' };
    expect(formatComparison(before, before)).not.toContain('Bonus sections');
    // A report from before ETH-406 has no field: every type it had (maybe none yet), unless they were switched off.
    expect(formatComparison(before, live)).toContain('Bonus sections differ: before placed every type it had, after placed the live 40% chance per type');
    expect(formatComparison(live, live)).toContain('Bonus sections: the live 40% chance per type on both sides.');
  });

  it('leaves an extendable default --cap to the ref, but passes an explicit one even when it equals the default', () => {
    const extending = parseSimArgs(['--dungeon', 'underfold']);
    const explicit = parseSimArgs(['--dungeon', 'underfold', '--cap', '25000']);
    expect(extending.cap).toBe(explicit.cap);
    expect(simArgv(makeReport(extending, []).args)).not.toContain('--cap');
    expect(makeReport(extending, []).args.capExtends).toBe(true);
    expect(simArgv(makeReport(explicit, []).args)).toContain('--cap');
    expect(makeReport(explicit, []).args.capExtends).toBeUndefined();

    // Large standalone floor types follow the same contract (ETH-347).
    const vastDefault = parseSimArgs(['--floor-type', 'flooded_vast']);
    const vastExplicit = parseSimArgs(['--floor-type', 'flooded_vast', '--cap', '17100']);
    const vastSixK = parseSimArgs(['--floor-type', 'flooded_vast', '--cap', '6000']);
    const hallsDefault = parseSimArgs(['--floor-type', 'halls']);
    expect(vastDefault.cap).toBe(17100);
    expect(simArgv(makeReport(vastDefault, []).args)).not.toContain('--cap');
    expect(makeReport(vastDefault, []).args.capExtends).toBe(true);
    expect(simArgv(makeReport(vastExplicit, []).args)).toEqual(expect.arrayContaining(['--cap', '17100']));
    expect(makeReport(vastExplicit, []).args.capExtends).toBeUndefined();
    expect(simArgv(makeReport(vastSixK, []).args)).toEqual(expect.arrayContaining(['--cap', '6000']));
    expect(makeReport(vastSixK, []).args.capExtends).toBeUndefined();
    expect(simArgv(makeReport(hallsDefault, []).args)).toEqual(expect.arrayContaining(['--cap', '6000']));
    expect(makeReport(hallsDefault, []).args.capExtends).toBeUndefined();
  });

  it('forwards every report argument to the ref, leaving out defaults', () => {
    expect(simArgv(ARGS)).toEqual(['--seeds', '3', '--from', '1', '--cap', '1000', '--party', '4']);
    expect(simArgv({ ...ARGS, preset: 'progressed', upgrades: ['upgrade.a', 'upgrade.b'], rules: 'cautious' })).toEqual([
      '--seeds', '3', '--from', '1', '--cap', '1000', '--party', '4',
      '--preset', 'progressed', '--upgrades', 'upgrade.a,upgrade.b', '--rules', 'cautious',
    ]);
    expect(simArgv({ ...ARGS, preset: 'fresh', upgrades: [], rules: 'baseline' })).toEqual(simArgv(ARGS));
    expect(simArgv({ ...ARGS, recruits: true })).toEqual([...simArgv(ARGS), '--recruits']);
    expect(makeReport({ ...ARGS, recruits: true }, []).args.recruits).toBe(true);
    expect(makeReport(ARGS, []).args).not.toHaveProperty('recruits');
  });

  it('forwards every tactics flag to the ref, and records them in the report arguments (ETH-165)', () => {
    const flags = [
      '--classes', 'vanguard,reaver', '--contract', 'cold_anvil', '--tactics', 'none', '--stance', 'delve', '--formation', 'loose',
      '--role', 'healer', '--range', 'back_line', '--focus', 'strongest', '--habit', 'treasure_hunter,finisher', '--habit-slots', '2',
    ];
    const parsed = parseSimArgs(flags);
    expect(simArgv(parsed)).toEqual([
      '--seeds', '10', '--from', '1', '--cap', '6000', '--party', '2',
      '--classes', 'class.vanguard,class.reaver', '--contract', 'contract.cold_anvil', '--tactics', 'none',
      '--stance', 'tactic.delve', '--formation', 'tactic.loose', '--role', 'tactic.healer', '--range', 'tactic.back_line',
      '--focus', 'tactic.strongest', '--habit', 'tactic.treasure_hunter,tactic.finisher', '--habit-slots', '2',
    ]);
    // What the ref is asked to run parses back to the same arguments.
    expect(parseSimArgs(simArgv(parsed))).toMatchObject({
      classes: parsed.classes, contract: parsed.contract, tactics: 'none', stance: parsed.stance, formation: parsed.formation,
      role: parsed.role, range: parsed.range, focus: parsed.focus, habits: parsed.habits, habitSlots: 2,
    });
    const report = makeReport(parsed, []);
    expect(report.args).toMatchObject({ classes: parsed.classes, tactics: 'none', habits: parsed.habits, habitSlots: 2, range: 'tactic.back_line' });
    // A loadout is forwarded too (it can't be combined with --tactics none).
    expect(simArgv(parseSimArgs(['--loadout', 'bold']))).toEqual([...simArgv(parseSimArgs([])), '--loadout', 'loadout.bold']);
    expect(makeReport(parseSimArgs(['--loadout', 'bold']), []).args).toMatchObject({ loadout: 'loadout.bold' });
    // A plain run records none of them, so reports from before them still compare.
    expect(makeReport(parseSimArgs([]), []).args).toEqual({ from: 1, seeds: 10, cap: 6000, party: 1 });
    expect(simArgv(parseSimArgs([]))).toEqual(['--seeds', '10', '--from', '1', '--cap', '6000', '--party', '1']);
    // A ref that records the arguments in another order still compares equal.
    const shuffled = { ...report, args: Object.fromEntries(Object.entries(report.args).reverse()) as typeof report.args };
    expect(formatComparison(report, shuffled)).toContain('State hashes');
    // Reports run with different tactics are not comparable.
    expect(() => formatComparison(makeReport(parseSimArgs(['--stance', 'delve']), []), makeReport(parseSimArgs([]), []))).toThrow(/different arguments/);
  });

  it('stops when the base harness lacks a tactics flag, instead of dropping it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'eth-flags-'));
    try {
      mkdirSync(join(dir, 'tools', 'headless'), { recursive: true });
      // A harness from before ETH-165: it knows --stance and --jobs, takes one --habit, and has --tactics-sweep-like words but none of the new flags.
      writeFileSync(join(dir, 'tools', 'headless', 'args.ts'), '--jobs N  --stance ID  --habit ID  --formation ID  --role ID');
      const base = parseSimArgs([]);
      expect(unsupportedFlags(dir, base)).toEqual([]);
      expect(unsupportedFlags(dir, parseSimArgs(['--stance', 'delve', '--habit', 'curious']))).toEqual([]);
      expect(unsupportedFlags(dir, parseSimArgs(['--range', 'back_line', '--focus', 'strongest', '--loadout', 'bold']))).toEqual(['--loadout', '--range', '--focus']);
      expect(unsupportedFlags(dir, parseSimArgs(['--tactics', 'none', '--classes', 'vanguard', '--habit-slots', '2']))).toEqual(['--classes', '--tactics', '--habit-slots']);
      // The list form of --habit is a flag of its own.
      expect(unsupportedFlags(dir, parseSimArgs(['--habit', 'curious,finisher', '--habit-slots', '2']))).toEqual(['--habit-slots', '--habit with a list']);
      // A word that only starts with the flag does not count: --tactics-sweep is not --tactics.
      writeFileSync(join(dir, 'tools', 'headless', 'args.ts'), '--tactics-sweep  --habit ID,ID,... --habit-slots N');
      expect(unsupportedFlags(dir, parseSimArgs(['--tactics', 'none']))).toEqual(['--tactics']);
      expect(unsupportedFlags(dir, parseSimArgs(['--habit', 'curious,finisher', '--habit-slots', '2']))).toEqual([]);
      expect(unsupportedMessage('origin/main', ['--range'])).toBe(
        "origin/main's harness doesn't know --range, so --compare can't run the same setup on it. Compare against a newer ref, or drop that flag.",
      );
      expect(unsupportedMessage('v1', ['--range', '--focus'])).toContain('drop those flags');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('compares banked Renown per hour before and after, and prints - for older reports without it (ETH-085)', () => {
    const before = makeReport(ARGS, runSeeds(1, 3, { depth: 2, party: headlessParty(4) }));
    const doubled: SeedResult[] = before.results.map((r) => ({
      ...r,
      atRisk: { ...r.atRisk, renown: (r.atRisk?.renown ?? 0) * 2 },
      lost: { ...r.lost, renown: (r.lost?.renown ?? 0) * 2 },
    }));
    const diff = formatComparison(before, makeReport(ARGS, doubled));
    expect(diff).toMatch(/renown\/hr \(1x\), banked\s+[\d.]+\s+[\d.]+\s+\+[\d.]+ \(\+100\.0%\)/);

    const legacy = makeReport(ARGS, parseReportText(formatReport(before.results)));
    const fromLegacy = formatComparison(legacy, before);
    expect(fromLegacy).toMatch(/renown\/hr \(1x\), banked\s+-\s+[\d.]+\s+-/);
    expect(fromLegacy).toMatch(/party level, median\s+-\s+[\d.]+\s+-/);
    expect(fromLegacy).toMatch(/win rate %\s+[\d.]+\s+[\d.]+\s+/);

    // Pre-summary JSON reports (e.g. origin/main) parse cleanly and leave default args unmodified.
    const originJson = JSON.stringify({ version: 1, args: ARGS, results: before.results });
    const parsedOrigin = parseReport(originJson, 'origin.json');
    expect(parsedOrigin.args).toEqual(ARGS);
    expect(formatComparison(parsedOrigin, before)).toContain('all 3 shared seeds end the same');
  });

  it('formats stale-base warnings only when ahead of the merge base', () => {
    expect(staleBaseWarning('origin/main', 0, 'abcdef1234567')).toBeNull();
    expect(staleBaseWarning('origin/main', 1, 'abcdef1234567')).toBe(
      'Warning: origin/main is 1 commit ahead of merge-base abcdef1, so hash diffs may include changes from origin/main. Rebase onto origin/main or run with --compare merge-base.',
    );
    expect(staleBaseWarning('origin/main', 3, 'abcdef1234567')).toContain('origin/main is 3 commits ahead of merge-base abcdef1');
  });

  it('warns when the compare ref moved since the branch was cut, and resolves --compare merge-base', () => {
    const dir = mkdtempSync(join(tmpdir(), 'eth-compare-'));
    try {
      gitIn(dir, ['init']);
      gitIn(dir, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
      const shaA = commitFile(dir, 'a.txt', 'a');
      gitIn(dir, ['checkout', '-b', 'feat']);
      commitFile(dir, 'b.txt', 'b');
      gitIn(dir, ['checkout', 'main']);
      commitFile(dir, 'c.txt', 'c');
      const shaD = commitFile(dir, 'd.txt', 'd');
      gitIn(dir, ['checkout', 'feat']);

      const staleMain = resolveCompareRef('main', dir);
      expect(staleMain).toMatchObject({ ref: 'main', sha: shaD, label: 'main', mergeBase: shaA, ahead: 2 });
      expect(staleMain.warning).toContain(`main is 2 commits ahead of merge-base ${shaA.slice(0, 7)}`);
      expect(staleMain.warning).toContain('Rebase onto main or run with --compare merge-base');

      expect(resolveCompareRef('merge-base', dir)).toEqual({
        ref: 'merge-base',
        sha: shaA,
        label: 'merge-base',
        baseRef: 'main',
        mergeBase: shaA,
        ahead: 0,
        warning: null,
      });

      gitIn(dir, ['update-ref', 'refs/remotes/origin/main', shaD]);
      const staleOrigin = resolveCompareRef('origin/main', dir);
      expect(staleOrigin.ahead).toBe(2);
      expect(staleOrigin.warning).toContain('origin/main is 2 commits ahead');
      expect(resolveCompareRef('merge-base', dir)).toMatchObject({ sha: shaA, baseRef: 'origin/main', ahead: 0, warning: null });

      gitIn(dir, ['checkout', 'main']);
      expect(resolveCompareRef('origin/main', dir)).toMatchObject({ sha: shaD, ahead: 0, warning: null });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('a ref from before traps', () => {
  it('is run without --no-traps, which it does not know', () => {
    const off = { ...ARGS, traps: false };
    // A folder with no harness in it knows no flags, as an old ref knows none of the new ones.
    expect(simArgv(refArgs('no-such-checkout', off))).not.toContain('--no-traps');
    expect(simArgv(refArgs(REPO_ROOT, off))).toContain('--no-traps');
  });
});

describe('a ref from before spore beds', () => {
  it('is run without --no-spore-beds, and each switch is dropped on its own', () => {
    const off = { ...ARGS, traps: false, sporeBeds: false };
    expect(simArgv(refArgs(REPO_ROOT, off))).toEqual(expect.arrayContaining(['--no-traps', '--no-spore-beds']));
    expect(simArgv(refArgs('no-such-checkout', off))).not.toContain('--no-spore-beds');
    expect(simArgv(ARGS)).not.toContain('--no-spore-beds');
  });
});
