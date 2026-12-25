import { describe, expect, it } from 'vitest';
import { formatStuckComparison, formatStuckReport, groupStuck, headlessParty, parseSimArgs, runSeed, StuckRecorder, stuckSweepConflict } from '../../tools/headless';
import { FUTILE_FLEE_DETAIL } from '../../src/sim/combat/futileFlee';
import { BASELINE_RULES, baselineRuleAt } from '../../src/sim';
import { ruleLabel } from '../../tools/headless/stuckReport';
import type { SimEvent } from '../../src/sim';
import type { StuckRecord } from '../../tools/headless';
import { makeReport, parseReport } from '../../tools/compare';

const rec = (over: Partial<StuckRecord> = {}): StuckRecord => ({
  kind: 'stuck',
  rule: 'baseline#9 cond.cycle_blocked',
  action: 'act.rest',
  depth: 3,
  stratum: 'stratum.a',
  width: 80,
  height: 40,
  floorType: 'floor.halls',
  ...over,
});
const seedOf = (seed: number, stuckEvents?: StuckRecord[]) => ({ seed, floors: [{ depth: 1 }, { depth: 3 }], ...(stuckEvents === undefined ? {} : { stuckEvents }) });

describe('stuck events by rule (ETH-330)', () => {
  const results = [
    seedOf(1, [rec(), rec(), rec({ kind: 'futileFlee', rule: 'baseline#4 cond.flee', action: 'act.flee', depth: 5 })]),
    seedOf(2, [rec({ rule: 'baseline#22 cond.zone_hold', action: 'act.leave_zone', depth: 5, width: 112, height: 56 }), rec({ kind: 'zoneTolerated', action: '-' })]),
    seedOf(3, []),
  ];

  it('groups stuck events by rule and action, counting runs and listing seeds', () => {
    const rows = groupStuck(results, 'rule');
    expect(rows.map((r) => [r.key, r.events, r.seeds])).toEqual([
      ['baseline cond.cycle_blocked act.rest', 2, [1]],
      ['baseline cond.flee act.flee (futile)', 1, [1]],
      ['baseline cond.zone_hold act.leave_zone', 1, [2]],
    ]);
  });

  it('groups by floor, stratum, and floor size with type', () => {
    expect(groupStuck(results, 'floor').map((r) => [r.key, r.events])).toEqual([['d3', 2], ['d5', 2]]);
    expect(groupStuck(results, 'stratum').map((r) => [r.key, r.events])).toEqual([['stratum.a', 4]]);
    expect(groupStuck(results, 'size').map((r) => [r.key, r.events])).toEqual([['80x40 floor.halls', 3], ['112x56 floor.halls', 1]]);
  });

  it('records a recovery rest as a notice, not a stuck event (ETH-382)', () => {
    const recorder = new StuckRecorder(
      () => ({ floor: { width: 40, height: 5, depth: 2 }, domains: { floors: { strata: {} } } }) as never,
      undefined,
      undefined,
    );
    const index = BASELINE_RULES.findIndex((r) => r.condition.id === 'cond.recovering');
    recorder.record({ type: 'recovering', turn: 1, actor: 1, rule: { set: 'baseline', index }, turns: 60, detail: '', floor: 'd2', pos: { x: 1, y: 1 } });
    expect(recorder.records).toEqual([expect.objectContaining({ kind: 'recovering', action: 'act.rest' })]);
    const results = [seedOf(1, recorder.records)];
    expect(groupStuck(results, 'rule')).toEqual([]);
    expect(groupStuck(results, 'rule', true).map((r) => [r.key, r.events])).toEqual([['recovering', 1]]);
  });

  it('names a baseline rule indexed past the baseline list (ETH-421)', () => {
    const index = Array.from({ length: BASELINE_RULES.length + 16 }, (_, i) => i).find((i) => baselineRuleAt(i)?.action.id === 'act.hold_front') as number;
    expect(index).toBeGreaterThanOrEqual(BASELINE_RULES.length);
    expect(ruleLabel({ set: 'baseline', index })).toBe(`baseline#${index} cond.always`);
  });

  it('keeps notices out of the stuck counts and gives them their own table', () => {
    expect(groupStuck(results, 'rule').reduce((n, r) => n + r.events, 0)).toBe(4);
    expect(groupStuck(results, 'rule', true).map((r) => [r.key, r.events])).toEqual([['zoneTolerated', 1]]);
    const text = formatStuckReport(results);
    expect(text).toContain('3 seeds, 4 stuck events in 2 runs');
    expect(text).toContain('Notices (not stuck, not in the totals above)');
    expect(text).toContain('By floor size and type');
  });

  it('cuts a long seed list and says when there is no data', () => {
    const many = Array.from({ length: 15 }, (_, i) => seedOf(i + 1, [rec()]));
    expect(formatStuckReport(many)).toContain('(+3 more)');
    expect(formatStuckReport([seedOf(1)])).toContain('no per-rule data');
    expect(formatStuckReport([seedOf(1, [])])).toContain('no stuck events');
  });

  it('compares rows base against new, with a row on one side counting 0, and notes a base without data', () => {
    const before = [seedOf(1, [rec()])];
    const after = [seedOf(1, [rec(), rec()]), seedOf(2, [rec({ rule: 'baseline#1 cond.x', action: 'act.y' })])];
    const text = formatStuckComparison(before, after, { before: 'base', after: 'new' });
    expect(text).toContain('baseline cond.cycle_blocked act.rest');
    expect(text).toContain('1 -> 2 (+1)');
    expect(text).toContain('0 -> 1 (+1)');
    expect(formatStuckComparison([seedOf(1)], after, { before: 'base', after: 'new' })).toContain('base has no per-rule data');
  });

  it('records on a real run only with the flag, leaving the result, report and hash otherwise unchanged', () => {
    // This two-member Old Delve run trips stuck detection near turn 1,200. The solo run used before no longer does (ETH-337).
    // Bonus sections are off: a new section type changes where sections are placed on this seed, and so the run itself.
    const options = { cap: 1500, party: headlessParty(2), bonusSections: 'none' as const, forks: {} };
    const plain = runSeed(8, options);
    const flagged = runSeed(8, { ...options, stuckByRule: true });
    expect(plain.stuckEvents).toBeUndefined();
    expect('stuckEvents' in plain).toBe(false);
    expect(flagged.hash).toBe(plain.hash);
    expect(flagged.stuck.count).toBeGreaterThan(0);
    expect(flagged.stuckEvents).toBeDefined();
    expect((flagged.stuckEvents ?? []).filter((r) => r.kind === 'stuck' || r.kind === 'futileFlee')).toHaveLength(flagged.stuck.count);
    const rest: Partial<typeof flagged> = { ...flagged };
    delete rest.stuckEvents;
    expect(rest).toEqual(plain);
  });

  it('survives a JSON report round trip', () => {
    const args = { from: 1, seeds: 1, cap: 100, party: 1 };
    const withRecords = [{ ...runSeed(3, { depth: 2, party: headlessParty(1), cap: 300, stuckByRule: true }) }];
    const parsed = parseReport(JSON.stringify(makeReport(args, withRecords)), 'test');
    expect(parsed.results[0]?.stuckEvents).toEqual(withRecords[0]?.stuckEvents);
  });

  it('keys rules by condition and action, so a shifted rule index still lines up across refs', () => {
    const moved = [seedOf(1, [rec({ rule: 'baseline#10 cond.cycle_blocked' })])];
    const text = formatStuckComparison([seedOf(1, [rec()])], moved, { before: 'base', after: 'new' });
    expect(text).toContain('baseline cond.cycle_blocked act.rest');
    expect(text).toContain('1 -> 1 (+0)');
    expect(text).not.toContain('0 -> 1');
  });

  it('words the missing-data note neutrally and does not double the table titles', () => {
    const text = formatStuckComparison([seedOf(1)], [seedOf(1, [rec()])], { before: 'base', after: 'new' });
    expect(text).toContain('made without --stuck-by-rule, or before it existed');
    const full = formatStuckComparison([seedOf(1, [rec()])], [seedOf(1, [rec()])], { before: 'base', after: 'new' });
    expect(full.match(/By stratum/g)).toHaveLength(1);
  });

  it("splits futile-flee by the sim's own detail prefix", () => {
    const recorder = new StuckRecorder(
      () => ({ floor: { width: 8, height: 8, depth: 2 }, domains: { floors: { strata: {} } } }) as never,
      undefined,
      undefined,
    );
    const stuck = (detail: string) =>
      ({ type: 'stuck', actor: 1, rule: { set: 'baseline', index: 0 }, action: 'act.flee', turns: 5, detail, floor: 'd2', pos: { x: 1, y: 1 } }) as unknown as SimEvent;
    recorder.record(stuck(`${FUTILE_FLEE_DETAIL}a wolf for 20 turns`));
    recorder.record(stuck('Gave up'));
    expect(recorder.records.map((r) => r.kind)).toEqual(['futileFlee', 'stuck']);
  });

  it('refuses the flag with a sweep', () => {
    expect(stuckSweepConflict({ stuckByRule: true, partySweep: true, tacticsSweep: false })).toContain('--party-sweep');
    expect(stuckSweepConflict({ stuckByRule: true, partySweep: false, tacticsSweep: true })).toContain('--tactics-sweep');
    expect(stuckSweepConflict({ stuckByRule: false, partySweep: true, tacticsSweep: true })).toBeNull();
    expect(stuckSweepConflict({ stuckByRule: true, partySweep: false, tacticsSweep: false })).toBeNull();
  });

  it('parses the flag and leaves it off by default', () => {
    expect(parseSimArgs([]).stuckByRule).toBe(false);
    expect(parseSimArgs(['--stuck-by-rule']).stuckByRule).toBe(true);
  });
});
