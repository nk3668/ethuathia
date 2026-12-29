/**
 * Stuck events by rule (ETH-330): with `--stuck-by-rule`, every seed records each `stuck` event and the notices that sit
 * beside it (`recovering`, `zoneTolerated`, `zoneHoldEnded`, `floorBudgetSpent`): which rule and action fired and where. The records go in
 * `SeedResult.stuckEvents` (and so into `--json`) only when the flag is on, so a default report is unchanged. The tables group
 * them by rule and action, floor, stratum and floor size and type, with the seeds behind each row. Only `kind: 'stuck'` and
 * `'futileFlee'` count as stuck; the notices get their own table.
 */
import { STRATA } from '../../src/content';
import type { DungeonDef } from '../../src/content';
import { baselineRuleAt } from '../../src/sim';
import { FUTILE_FLEE_DETAIL } from '../../src/sim/combat/futileFlee';
import type { Rule, RuleRef, SimEvent, Snapshot, ViewOptions } from '../../src/sim';

/** What a record is: a `stuck` event, a futile-flee give-up (a `stuck` event with action `act.flee`), or one of the notices. */
export type StuckKind = 'stuck' | 'futileFlee' | 'recovering' | 'zoneTolerated' | 'zoneHoldEnded' | 'floorBudget';

/** One event, with the floor it happened on. */
export interface StuckRecord {
  kind: StuckKind;
  /** The rule's label, e.g. `baseline#9 cond.cycle_blocked`, `own#3 (tactic.delve)`. */
  rule: string;
  /** The action id, e.g. `act.rest`; `-` when the rule has none to name. */
  action: string;
  depth: number;
  /** The stratum id, or `-` for a floor outside every stratum. */
  stratum: string;
  width: number;
  height: number;
  /** The floor type id, or `-`. */
  floorType: string;
}

/** The notice event types a record is made of. */
const NOTICE_KINDS: Readonly<Record<string, StuckKind>> = {
  recovering: 'recovering',
  zoneTolerated: 'zoneTolerated',
  zoneHoldEnded: 'zoneHoldEnded',
  floorBudgetSpent: 'floorBudget',
};

/** The error for `--stuck-by-rule` with a sweep (which prints its own table and never shows the breakdown), or null. */
export function stuckSweepConflict(args: { stuckByRule: boolean; partySweep: boolean; tacticsSweep: boolean }): string | null {
  if (!args.stuckByRule || !(args.partySweep || args.tacticsSweep)) return null;
  return `${args.tacticsSweep ? '--tactics-sweep' : '--party-sweep'} prints its own table, so it can't be combined with --stuck-by-rule`;
}

/**
 * The rule's label: baseline rules by their condition id (`?` when unknown), own rules by condition id when known
 * (keeping set, index and any tactic option), and other rules by set and index (and tactic option, if any).
 */
export function ruleLabel(rule: RuleRef, ownRules?: readonly Rule[]): string {
  if (rule.set === 'baseline') return `baseline#${rule.index} ${baselineRuleAt(rule.index)?.condition.id ?? '?'}`;
  const option = rule.option === undefined ? '' : ` (${rule.option})`;
  if (rule.set === 'own') {
    const cond = ownRules?.[rule.index]?.condition.id;
    return cond === undefined ? `own#${rule.index}${option}` : `own#${rule.index} ${cond}${option}`;
  }
  return `${rule.set}#${rule.index}${option}`;
}

/**
 * A rule label's grouping key. Labels with a known condition id drop their numeric index so shifted revisions align
 * (`baseline#9 cond.x` -> `baseline cond.x`, `own#2 cond.x` -> `own cond.x`). Labels without one keep their index
 * (`own#2` -> `own#2`, `own#3 (opt)` -> `own#3 (opt)`, `baseline#999 ?` -> `baseline#999 ?`) so distinct rules never collapse.
 */
export function ruleKey(label: string): string {
  const m = /^(baseline|own)#\d+ (?!\?(?:\s|$)|\()(\S+.*)$/.exec(label);
  return m === null ? label : `${m[1]} ${m[2]}`;
}

/** Which kind of record `e` is, or null when it is not one. */
function kindOf(e: SimEvent): StuckKind | null {
  if (e.type === 'stuck') return e.action === 'act.flee' && e.detail.startsWith(FUTILE_FLEE_DETAIL) ? 'futileFlee' : 'stuck';
  return NOTICE_KINDS[e.type] ?? null;
}

/** Makes the records for one seed. Floor facts are looked up once per floor. */
export class StuckRecorder {
  private readonly floors = new Map<string, { width: number; height: number; depth: number; stratum: string }>();
  readonly records: StuckRecord[] = [];

  constructor(
    private readonly snapshot: (view: ViewOptions) => Snapshot,
    private readonly floorType: string | undefined,
    private readonly dungeon: DungeonDef | undefined,
    private readonly ownRules?: readonly Rule[],
  ) {}

  /** Records `e` if it is one of the events above. */
  record(e: SimEvent): void {
    const kind = kindOf(e);
    if (kind === null || !('floor' in e) || !('rule' in e)) return;
    let floor = this.floors.get(e.floor);
    if (floor === undefined) {
      const snap = this.snapshot({ floor: e.floor });
      floor = {
        width: snap.floor.width,
        height: snap.floor.height,
        depth: snap.floor.depth,
        stratum: snap.domains.floors.strata[snap.floor.depth]?.id ?? '-',
      };
      this.floors.set(e.floor, floor);
    }
    const stratumType = floor.stratum === '-' || !STRATA.has(floor.stratum) ? undefined : STRATA.get(floor.stratum).floorType;
    const ruleDef =
      e.rule.set === 'baseline'
        ? baselineRuleAt(e.rule.index)
        : e.rule.set === 'own'
          ? this.ownRules?.[e.rule.index]
          : undefined;
    this.records.push({
      kind,
      rule: ruleLabel(e.rule, this.ownRules),
      action: 'action' in e && typeof e.action === 'string' ? e.action : (ruleDef?.action.id ?? '-'),
      depth: floor.depth,
      stratum: floor.stratum,
      width: floor.width,
      height: floor.height,
      // A floor outside every stratum of a dungeon that has strata is a hand-built one: no type.
      floorType: this.floorType ?? stratumType ?? (floor.stratum === '-' && (this.dungeon?.strata?.length ?? 0) > 0 ? undefined : this.dungeon?.floorType) ?? '-',
    });
  }
}

/** One row of a table: how many events, and which seeds they came from. */
export interface StuckRow {
  key: string;
  events: number;
  /** The seeds with at least one event here, ascending. */
  seeds: number[];
}

/** The things a table can be grouped by. */
export type StuckGrouping = 'rule' | 'floor' | 'stratum' | 'size';

/** The slice of a `SeedResult` the tables read. */
export interface StuckResult {
  seed: number;
  stuckEvents?: StuckRecord[];
  floors?: { depth: number }[];
}

/** The row key of `r` under `by`. */
export function stuckKey(r: StuckRecord, by: StuckGrouping): string {
  switch (by) {
    case 'rule':
      // The rule's index is left out of the key (it shifts when `BASELINE_RULES` does), so rows still line up across refs.
      return r.kind === 'futileFlee' ? `${ruleKey(r.rule)} ${r.action} (futile)` : `${ruleKey(r.rule)} ${r.action}`;
    case 'floor':
      return `d${r.depth}`;
    case 'stratum':
      return r.stratum;
    case 'size':
      return `${r.width}x${r.height} ${r.floorType}`;
  }
}

/** Whether a record counts as stuck (not a notice). */
export const isStuck = (r: StuckRecord): boolean => r.kind === 'stuck' || r.kind === 'futileFlee';

/** Whether any seed carries records (a report made without the flag has none; an empty array still counts). */
export function hasStuckRecords(results: readonly StuckResult[]): boolean {
  return results.some((r) => r.stuckEvents !== undefined);
}

/** Groups the records by `by`, biggest first (ties by key). With `notices`, groups the notices by kind instead and ignores `by`. */
export function groupStuck(results: readonly StuckResult[], by: StuckGrouping, notices = false): StuckRow[] {
  const rows = new Map<string, { events: number; seeds: Set<number> }>();
  for (const result of results) {
    for (const r of result.stuckEvents ?? []) {
      if (isStuck(r) === notices) continue;
      const key = notices ? r.kind : stuckKey(r, by);
      const row = rows.get(key) ?? { events: 0, seeds: new Set<number>() };
      row.events++;
      row.seeds.add(result.seed);
      rows.set(key, row);
    }
  }
  return [...rows]
    .map(([key, v]) => ({ key, events: v.events, seeds: [...v.seeds].sort((a, b) => a - b) }))
    .sort((a, b) => b.events - a.events || a.key.localeCompare(b.key));
}

/** How many seeds reached each floor depth, for the floor table's "reaching" column. */
function reaching(results: readonly StuckResult[]): Map<number, number> {
  const out = new Map<number, number>();
  for (const r of results) for (const f of r.floors ?? []) out.set(f.depth, (out.get(f.depth) ?? 0) + 1);
  return out;
}

const SEED_LIST = 12;
const seedText = (seeds: readonly number[]): string =>
  seeds.length <= SEED_LIST ? seeds.join(', ') : `${seeds.slice(0, SEED_LIST).join(', ')} (+${seeds.length - SEED_LIST} more)`;

/** Aligned lines under `header`: the first and last columns left-aligned, the numbers right. */
function table(header: string[], rows: string[][]): string[] {
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)));
  const line = (cells: string[]) =>
    cells.map((c, i) => (i === 0 || i === cells.length - 1 ? c.padEnd(widths[i] as number) : c.padStart(widths[i] as number))).join('  ').trimEnd();
  return [line(header), ...rows.map(line)].map((l) => `  ${l}`);
}

const floorOrder = (a: { key: string }, b: { key: string }) => Number(a.key.slice(1)) - Number(b.key.slice(1));

/** The "Notices (not stuck)" block, or nothing when there were none. */
function noticeLines(results: readonly StuckResult[]): string[] {
  const rows = groupStuck(results, 'rule', true);
  if (rows.length === 0) return [];
  return ['', 'Notices (not stuck, not in the totals above)', ...table(['kind', 'events', 'runs', 'seeds'], rows.map((r) => [r.key, String(r.events), String(r.seeds.length), seedText(r.seeds)]))];
}

/** The `--stuck-by-rule` tables for one report. */
export function formatStuckReport(results: readonly StuckResult[]): string {
  const total = groupStuck(results, 'rule');
  const events = total.reduce((n, r) => n + r.events, 0);
  const runs = new Set(total.flatMap((r) => r.seeds)).size;
  const out = [`Stuck events by rule (${results.length} seeds, ${events} stuck event${events === 1 ? '' : 's'} in ${runs} run${runs === 1 ? '' : 's'})`];
  if (!hasStuckRecords(results)) return `${out[0]}\n  no per-rule data in these results`;
  if (events === 0) return [...out, '  no stuck events', ...noticeLines(results)].join('\n');
  const section = (title: string, rows: StuckRow[], reachedBy?: Map<number, number>) => {
    out.push(
      '',
      ...table(
        [title, 'events', 'runs', ...(reachedBy === undefined ? [] : ['reaching']), 'seeds'],
        rows.map((r) => [r.key, String(r.events), String(r.seeds.length), ...(reachedBy === undefined ? [] : [String(reachedBy.get(Number(r.key.slice(1))) ?? 0)]), seedText(r.seeds)]),
      ),
    );
  };
  section('By rule and action', total);
  section('By floor', groupStuck(results, 'floor').sort(floorOrder), reaching(results));
  section('By stratum', groupStuck(results, 'stratum'));
  section('By floor size and type', groupStuck(results, 'size'));
  return [...out, ...noticeLines(results)].join('\n');
}

/** Rows of both sides by key (a missing side counts 0), the biggest change first unless `order` sorts them. */
function compareRows(before: StuckRow[], after: StuckRow[], order?: (a: { key: string }, b: { key: string }) => number) {
  const b = new Map(before.map((r) => [r.key, r]));
  const a = new Map(after.map((r) => [r.key, r]));
  const rows = [...new Set([...b.keys(), ...a.keys()])].map((key) => ({
    key,
    b: { events: b.get(key)?.events ?? 0, runs: b.get(key)?.seeds.length ?? 0 },
    a: { events: a.get(key)?.events ?? 0, runs: a.get(key)?.seeds.length ?? 0 },
  }));
  return rows.sort((x, y) =>
    order === undefined
      ? Math.abs(y.a.events - y.b.events) - Math.abs(x.a.events - x.b.events) || y.a.events - x.a.events || x.key.localeCompare(y.key)
      : order(x, y),
  );
}

/** The `--stuck-by-rule` comparison: each row's events and runs, base then new. */
export function formatStuckComparison(before: readonly StuckResult[], after: readonly StuckResult[], labels: { before: string; after: string }): string {
  const head = `Stuck events by rule, ${labels.before} -> ${labels.after}`;
  if (!hasStuckRecords(after)) return `${head}\n  no per-rule data in the new results`;
  if (!hasStuckRecords(before)) return `${head}\n  ${labels.before} has no per-rule data (made without --stuck-by-rule, or before it existed): only the new rows above are shown.`;
  const out = [head];
  const diff = (b: number, a: number) => `${b} -> ${a} (${a - b >= 0 ? '+' : ''}${a - b})`;
  const sections: [string, StuckGrouping][] = [
    ['By rule and action', 'rule'],
    ['By floor', 'floor'],
    ['By stratum', 'stratum'],
    ['By floor size and type', 'size'],
  ];
  for (const [title, by] of sections) {
    const rows = compareRows(groupStuck(before, by), groupStuck(after, by), by === 'floor' ? floorOrder : undefined);
    out.push('', ...(rows.length === 0 ? [title, '  none'] : table([title, 'events', 'runs'], rows.map((r) => [r.key, diff(r.b.events, r.a.events), diff(r.b.runs, r.a.runs)]))));
  }
  const notices = compareRows(groupStuck(before, 'rule', true), groupStuck(after, 'rule', true));
  if (notices.length > 0) out.push('', 'Notices (not stuck)', ...table(['kind', 'events', 'runs'], notices.map((r) => [r.key, diff(r.b.events, r.a.events), diff(r.b.runs, r.a.runs)])));
  return out.join('\n');
}
