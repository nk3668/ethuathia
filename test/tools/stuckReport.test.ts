import { describe, expect, it } from 'vitest';
import { CAUTIOUS_RULES, formatStuckComparison, formatStuckReport, groupStuck, headlessParty, parseSimArgs, runSeed, StuckRecorder, stuckSweepConflict } from '../../tools/headless';
import { FUTILE_FLEE_DETAIL } from '../../src/sim/combat/futileFlee';
import { BASELINE_RULES, baselineRuleAt } from '../../src/sim';
import { ruleKey, ruleLabel } from '../../tools/headless/stuckReport';
import type { Rule, SimEvent } from '../../src/sim';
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

  it('resolves Rally and every extra rule indexed past the baseline, with a safe fallback for unknown refs (ETH-343)', () => {
    const extras: { index: number; rule: Rule }[] = [];
    for (let i = BASELINE_RULES.length; ; i++) {
      const rule = baselineRuleAt(i);
      if (rule === undefined) break;
      extras.push({ index: i, rule });
    }
    const expectedActions = [
      'act.rally',
      'act.visit_section',
      'act.await_section',
      'act.use_section_reward',
      'act.leave_vent',
      'act.hold_front',
      'act.wait_before_foe',
      'act.hunt_contract_foe',
      'act.hold_for_contract_foe',
      'act.fetch_goods',
      'act.wait_at_trap',
      'act.go_disarm',
      'act.search_traps',
      'act.take_contract_item',
      'act.seek_bounty',
      'act.take_curse',
    ];
    expect(extras.map((e) => e.rule.action.id)).toEqual(expectedActions);

    const recorder = new StuckRecorder(
      () => ({ floor: { width: 40, height: 20, depth: 2 }, domains: { floors: { strata: {} } } }) as never,
      undefined,
      undefined,
    );
    const rally = extras.find((e) => e.rule.action.id === 'act.rally');
    expect(rally).toBeDefined();
    if (rally === undefined) return;
    expect(rally.rule.condition.id).toBe('cond.boss_rally');
    expect(ruleLabel({ set: 'baseline', index: rally.index })).toBe(`baseline#${rally.index} cond.boss_rally`);
    recorder.record({ type: 'stuck', turn: 1, actor: 1, rule: { set: 'baseline', index: rally.index }, action: 'act.rally', turns: 10, detail: '', floor: 'd2', pos: { x: 1, y: 1 } });

    for (const { index, rule } of extras) {
      expect(ruleLabel({ set: 'baseline', index })).toBe(`baseline#${index} ${rule.condition.id}`);
      // Notice events omit `action`, so StuckRecorder must resolve it from baselineRuleAt too.
      recorder.record({ type: 'recovering', turn: 1, actor: 1, rule: { set: 'baseline', index }, turns: 10, detail: '', floor: 'd2', pos: { x: 1, y: 1 } });
    }

    const last = extras.at(-1);
    expect(last).toBeDefined();
    if (last === undefined) return;
    const unknownIndex = last.index + 50;
    expect(ruleLabel({ set: 'baseline', index: unknownIndex })).toBe(`baseline#${unknownIndex} ?`);
    expect(ruleLabel({ set: 'baseline', index: -1 })).toBe('baseline#-1 ?');
    recorder.record({ type: 'stuck', turn: 1, actor: 1, rule: { set: 'baseline', index: unknownIndex }, action: 'act.legacy', turns: 10, detail: '', floor: 'd2', pos: { x: 1, y: 1 } });
    recorder.record({ type: 'recovering', turn: 1, actor: 1, rule: { set: 'baseline', index: unknownIndex + 1 }, turns: 10, detail: '', floor: 'd2', pos: { x: 1, y: 1 } });

    expect(recorder.records[0]).toEqual(expect.objectContaining({ kind: 'stuck', rule: `baseline#${rally.index} cond.boss_rally`, action: 'act.rally' }));
    expect(recorder.records.slice(1, 1 + extras.length).map((r) => [r.rule, r.action])).toEqual(
      extras.map(({ index, rule }) => [`baseline#${index} ${rule.condition.id}`, rule.action.id]),
    );
    expect(recorder.records.at(-2)).toEqual(expect.objectContaining({ kind: 'stuck', rule: `baseline#${unknownIndex} ?`, action: 'act.legacy' }));
    expect(recorder.records.at(-1)).toEqual(expect.objectContaining({ kind: 'recovering', rule: `baseline#${unknownIndex + 1} ?`, action: '-' }));

    // Distinct unknown historical indices must not collapse together.
    expect(ruleKey(`baseline#${unknownIndex} ?`)).toBe(`baseline#${unknownIndex} ?`);
    expect(ruleKey(`baseline#${unknownIndex + 1} ?`)).toBe(`baseline#${unknownIndex + 1} ?`);
    expect(ruleKey('baseline#-1 ?')).toBe('baseline#-1 ?');
  });

  it('distinguishes the three cautious retreat conditions and keeps seed lists and totals accurate (ETH-343)', () => {
    const snap = () => ({ floor: { width: 40, height: 20, depth: 2 }, domains: { floors: { strata: {} } } }) as never;
    const record = (seed: number, indices: number[]) => {
      const recorder = new StuckRecorder(snap, undefined, undefined, CAUTIOUS_RULES);
      for (const index of indices) {
        recorder.record({ type: 'stuck', turn: 1, actor: 1, rule: { set: 'own', index }, action: 'act.retreat_run', turns: 10, detail: '', floor: 'd2', pos: { x: 1, y: 1 } });
      }
      return seedOf(seed, recorder.records);
    };

    const before = [record(1, [2, 3]), record(2, [2, 5])];
    const after = [record(1, [2, 3]), record(2, [5, 5]), record(3, [3])];

    const rows = groupStuck(before, 'rule');
    expect(rows.map((r) => [r.key, r.events, r.seeds])).toEqual([
      ['own cond.hurt_no_healing act.retreat_run', 2, [1, 2]],
      ['own cond.contracts_complete act.retreat_run', 1, [2]],
      ['own cond.heading_out act.retreat_run', 1, [1]],
    ]);

    const report = formatStuckReport(before);
    expect(report).toContain('2 seeds, 4 stuck events in 2 runs');
    expect(report).toMatch(/own cond\.hurt_no_healing act\.retreat_run\s+2\s+2\s+1, 2/);
    expect(report).toMatch(/own cond\.contracts_complete act\.retreat_run\s+1\s+1\s+2/);
    expect(report).toMatch(/own cond\.heading_out act\.retreat_run\s+1\s+1\s+1/);

    const diff = formatStuckComparison(before, after, { before: 'base', after: 'new' });
    expect(diff).toContain('own cond.contracts_complete act.retreat_run');
    expect(diff).toContain('own cond.heading_out act.retreat_run');
    expect(diff).toContain('own cond.hurt_no_healing act.retreat_run');
    expect(diff).toMatch(/own cond\.hurt_no_healing act\.retreat_run\s+2 -> 1 \(-1\)\s+2 -> 1 \(-1\)/);
    expect(diff).toMatch(/own cond\.contracts_complete act\.retreat_run\s+1 -> 2 \(\+1\)\s+1 -> 1 \(\+0\)/);
    expect(diff).toMatch(/own cond\.heading_out act\.retreat_run\s+1 -> 2 \(\+1\)\s+1 -> 2 \(\+1\)/);
  });

  it('preserves identity for legacy own and tactic labels without condition metadata and aligns shifted conditions (ETH-343)', () => {
    expect(ruleKey('own#2')).toBe('own#2');
    expect(ruleKey('own#3')).toBe('own#3');
    expect(ruleKey('own#5')).toBe('own#5');
    expect(ruleKey('own#3 (tactic.delve)')).toBe('own#3 (tactic.delve)');
    expect(ruleKey('own#4 (tactic.delve)')).toBe('own#4 (tactic.delve)');
    expect(ruleKey('own#2 cond.hurt_no_healing')).toBe('own cond.hurt_no_healing');
    expect(ruleKey('own#4 cond.hurt_no_healing')).toBe('own cond.hurt_no_healing');
    expect(ruleKey('own#3 cond.wounded (tactic.cautious)')).toBe('own cond.wounded (tactic.cautious)');
    expect(ruleKey('status#0')).toBe('status#0');
    expect(ruleKey('player#0')).toBe('player#0');

    const args = { from: 1, seeds: 2, cap: 100, party: 1 };
    const floors = [
      { depth: 1, turns: 5, explored: 1 },
      { depth: 3, turns: 5, explored: 1 },
    ];
    const legacy = parseReport(
      JSON.stringify(
        makeReport(args, [
          {
            ...seedOf(1, [
              rec({ rule: 'own#2', action: 'act.retreat_run' }),
              rec({ rule: 'own#3', action: 'act.retreat_run' }),
              rec({ rule: 'own#5', action: 'act.retreat_run' }),
              rec({ rule: 'own#3 (tactic.delve)', action: 'act.retreat_run' }),
              rec({ rule: 'own#4 (tactic.delve)', action: 'act.retreat_run' }),
            ]),
            floors,
            outcome: 'done',
            turns: 10,
            steps: 10,
            explored: { seen: 1, total: 1, fraction: 1 },
            stuck: { count: 5, firstTurn: 1 },
            hash: 'a',
          },
          {
            ...seedOf(2),
            floors,
            outcome: 'done',
            turns: 10,
            steps: 10,
            explored: { seen: 1, total: 1, fraction: 1 },
            stuck: { count: 0, firstTurn: null },
            hash: 'b',
          },
        ]),
      ),
      'legacy',
    );
    expect(groupStuck(legacy.results, 'rule').map((r) => [r.key, r.events])).toEqual([
      ['own#2 act.retreat_run', 1],
      ['own#3 (tactic.delve) act.retreat_run', 1],
      ['own#3 act.retreat_run', 1],
      ['own#4 (tactic.delve) act.retreat_run', 1],
      ['own#5 act.retreat_run', 1],
    ]);

    const missing = parseReport(
      JSON.stringify(
        makeReport(args, [
          {
            ...seedOf(1),
            floors,
            outcome: 'done',
            turns: 10,
            steps: 10,
            explored: { seen: 1, total: 1, fraction: 1 },
            stuck: { count: 0, firstTurn: null },
            hash: 'a',
          },
        ]),
      ),
      'legacy-no-stuck',
    );
    expect(formatStuckComparison(missing.results, legacy.results, { before: 'legacy', after: 'new' })).toContain('legacy has no per-rule data');
  });

  it('aligns shifted Rally and baseline indices plus notices across revisions (ETH-343)', () => {
    const before = [
      seedOf(1, [
        rec({ rule: `baseline#${BASELINE_RULES.length} cond.boss_rally`, action: 'act.rally' }),
        rec({ kind: 'recovering', rule: 'baseline#29 cond.recovering', action: 'act.rest' }),
        rec({ kind: 'zoneTolerated', rule: 'baseline#6 cond.in_harmful_zone', action: 'act.leave_zone' }),
        rec({ kind: 'floorBudget', rule: 'baseline#4 cond.floor_budget_spent', action: 'act.floor_net' }),
      ]),
    ];
    const after = [
      seedOf(1, [
        rec({ rule: `baseline#${BASELINE_RULES.length + 4} cond.boss_rally`, action: 'act.rally' }),
        rec({ kind: 'recovering', rule: 'baseline#33 cond.recovering', action: 'act.rest' }),
        rec({ kind: 'zoneTolerated', rule: 'baseline#8 cond.in_harmful_zone', action: 'act.leave_zone' }),
        rec({ kind: 'floorBudget', rule: 'baseline#5 cond.floor_budget_spent', action: 'act.floor_net' }),
      ]),
    ];
    const diff = formatStuckComparison(before, after, { before: 'old', after: 'new' });
    expect(diff).toContain('baseline cond.boss_rally act.rally');
    expect(diff).toMatch(/baseline cond\.boss_rally act\.rally\s+1 -> 1 \(\+0\)\s+1 -> 1 \(\+0\)/);
    expect(diff).not.toContain('0 -> 1');
    expect(diff).toContain('Notices (not stuck)');
    expect(diff).toMatch(/recovering\s+1 -> 1 \(\+0\)/);
    expect(diff).toMatch(/zoneTolerated\s+1 -> 1 \(\+0\)/);
    expect(diff).toMatch(/floorBudget\s+1 -> 1 \(\+0\)/);

    const recorder = new StuckRecorder(
      () => ({ floor: { width: 40, height: 20, depth: 2 }, domains: { floors: { strata: {} } } }) as never,
      undefined,
      undefined,
      CAUTIOUS_RULES,
    );
    recorder.record({ type: 'zoneHoldEnded', turn: 1, actor: 1, rule: { set: 'own', index: 3 }, zone: 'smoke', turns: 5, detail: '', floor: 'd2', pos: { x: 1, y: 1 } });
    expect(recorder.records).toEqual([expect.objectContaining({ kind: 'zoneHoldEnded', rule: 'own#3 cond.heading_out', action: 'act.retreat_run' })]);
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
    // Seed 1 reports a futile flight on floor 8. Seed 19 stopped getting stuck after ETH-436.
    const options = { cap: 2300, recruits: true, partySize: 2 };
    const plain = runSeed(1, options);
    const flagged = runSeed(1, { ...options, stuckByRule: true });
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
