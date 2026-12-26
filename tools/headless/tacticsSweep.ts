/**
 * `--tactics-sweep` (ETH-165): one line per tactics configuration on the same seeds, preset and
 * party, so the harness can show how the plain AI, the class defaults, each shipped loadout, each
 * stance and each formation compare. The list comes from content, so a new option joins by itself.
 * With `--party-sweep` it is the configuration x party size grid, one table.
 */
import { DEFAULT_FORMATION, DEFAULT_STANCE, LOADOUTS, TACTICS, tacticsOn } from '../../src/content';
import type { SeedResult } from './runner';
import type { TacticsOptions } from './tactics';
import { summarizeReport } from './summary';

/** One line of the sweep: a name and the tactics options that set it up. */
export interface SweepConfig {
  label: string;
  options: TacticsOptions;
}

/** The label of the line every other line is measured against. */
export const SWEEP_BASELINE = 'class defaults';

/** The configurations, in table order: no tactics, class defaults, loadouts, then each stance and formation but the defaults (class defaults run those). */
export function sweepConfigs(): SweepConfig[] {
  return [
    { label: 'no tactics', options: { tactics: 'none' } },
    { label: SWEEP_BASELINE, options: {} },
    ...LOADOUTS.all().map((d) => ({ label: `loadout ${d.name}`, options: { loadout: d.id } })),
    ...tacticsOn('stance').filter((d) => d.id !== DEFAULT_STANCE).map((d) => ({ label: `stance ${d.name}`, options: { stance: d.id } })),
    ...tacticsOn('formation').filter((d) => d.id !== DEFAULT_FORMATION).map((d) => ({ label: `formation ${d.name}`, options: { formation: d.id } })),
  ];
}

/** Flags that the sweep itself sets on every line, so naming one with it is a mistake. */
export function sweepConflicts(args: {
  tactics: string;
  loadout: string | null;
  stance: string | null;
  formation: string | null;
  role?: string | null;
  range?: string | null;
  focus?: string | null;
  habits?: readonly string[];
}): string | null {
  const named = [
    ...(args.tactics === 'none' ? ['--tactics'] : []),
    ...(args.loadout === null ? [] : ['--loadout']),
    ...(args.stance === null ? [] : ['--stance']),
    ...(args.formation === null ? [] : ['--formation']),
    ...(args.role == null ? [] : ['--role']),
    ...(args.range == null ? [] : ['--range']),
    ...(args.focus == null ? [] : ['--focus']),
    ...((args.habits?.length ?? 0) === 0 ? [] : ['--habit']),
  ];
  return named.length === 0 ? null : `--tactics-sweep sets ${named.join(', ')} itself on each line, so it can't be combined with ${named.length === 1 ? 'it' : 'them'}`;
}

/** One line of the table. */
export interface TacticsSweepRow {
  config: string;
  size: number;
  runs: number;
  winRatePct: number;
  depthMean: number | null;
  deathsPerRun: number | null;
  stuckRuns: number;
  hitCap: number;
  returnTripDeaths: number;
  /** Win-rate points above the class defaults at the same party size; `null` when there is no such line. */
  deltaWinPct: number | null;
}

/** Summarizes one configuration's runs at one party size (the delta is filled in by `withDeltas`). */
export function tacticsSweepRow(config: string, size: number, results: readonly SeedResult[]): TacticsSweepRow {
  const s = summarizeReport(results);
  return {
    config,
    size,
    runs: s.runs,
    winRatePct: s.winRatePct,
    depthMean: s.depthMean,
    deathsPerRun: s.deathsPerRun,
    stuckRuns: s.stuckRuns,
    hitCap: s.hitCap,
    returnTripDeaths: s.relicReturnTripWipes,
    deltaWinPct: null,
  };
}

/** `rows` with each win-rate change against the class defaults of the same party size. */
export function withDeltas(rows: readonly TacticsSweepRow[]): TacticsSweepRow[] {
  return rows.map((r) => {
    const base = rows.find((o) => o.size === r.size && o.config === SWEEP_BASELINE);
    return { ...r, deltaWinPct: base === undefined ? null : r.winRatePct - base.winRatePct };
  });
}

/** The table. A `grid` (several party sizes) adds the party column and groups by size. */
export function formatTacticsSweep(rows: readonly TacticsSweepRow[], grid: boolean): string {
  const fmt = (n: number | null, digits = 1) => (n === null ? '-' : n.toFixed(digits));
  const delta = (n: number | null) => (n === null ? '-' : n === 0 ? '0.0' : `${n > 0 ? '+' : ''}${n.toFixed(1)}`);
  const header = [...(grid ? ['party'] : []), 'configuration', 'runs', 'win %', 'vs defaults', 'depth', 'deaths/run', 'stuck', 'cap', 'return-trip deaths'];
  const sorted = [...rows].sort((a, b) => a.size - b.size);
  const body = sorted.map((r) => [
    ...(grid ? [String(r.size)] : []),
    r.config,
    String(r.runs),
    fmt(r.winRatePct),
    delta(r.deltaWinPct),
    fmt(r.depthMean, 2),
    fmt(r.deathsPerRun, 2),
    String(r.stuckRuns),
    String(r.hitCap),
    String(r.returnTripDeaths),
  ]);
  const text = grid ? 1 : 0;
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((row) => (row[i] as string).length)));
  const line = (cells: string[]) =>
    cells.map((c, i) => (i === text ? c.padEnd(widths[i] as number) : c.padStart(widths[i] as number))).join('  ').trimEnd();
  return [
    line(header),
    ...body.map(line),
    '',
    `"vs defaults" is the win-rate change in points against the ${SWEEP_BASELINE} line of the same party size. It runs ${TACTICS.get(DEFAULT_STANCE).name} and ${TACTICS.get(DEFAULT_FORMATION).name}. "stuck" and "cap" count runs; ` +
      '"return-trip deaths" counts relic runs that wiped on the way out.',
  ].join('\n');
}
