/**
 * Per-monster spawn and kill counts (ETH-239): how often each monster appeared, and was killed by the
 * party, over a report's seeds, and on which strata. A smoke run uses it to confirm that new content
 * actually shows up. Counts come from sampling the run's monsters each step (`debugMonsters`) and
 * from `died` / `killed` events; nothing here touches the sim's state or RNG.
 *
 * A spawn is a monster entity first seen alive in the run: floor population, respawn waves and
 * summons all count. One that spawned and died within a single step is still counted, with the
 * stratum `?` (its floor depth isn't sampled).
 */
import { MONSTERS } from '../../src/content';
import type { DebugMonster, SimEvent } from '../../src/sim';
import type { SeedResult } from './runner';

/** The stratum label for a dungeon without strata, and for a monster seen only in a `died` event. */
export const NO_STRATUM = '-';
export const UNSAMPLED_STRATUM = '?';

/** One seed's counts for one monster def. */
export interface MonsterCount {
  spawns: number;
  kills: number;
  /** Spawns per stratum id (`stratum.*`, or `-` / `?`). */
  strata: Record<string, number>;
}

/** One monster across a report: the sum of its seeds, and how many seeds saw it. */
export interface SpawnRow extends MonsterCount {
  def: string;
  /** Seeds in which it spawned at least once. */
  seeds: number;
}

/** Collects one seed's monster counts. */
export class SpawnTracker {
  private readonly seen = new Set<number>();
  private readonly counts: Record<string, MonsterCount> = {};

  private count(def: string): MonsterCount {
    return (this.counts[def] ??= { spawns: 0, kills: 0, strata: {} });
  }

  private spawn(def: string, stratum: string): void {
    const c = this.count(def);
    c.spawns++;
    c.strata[stratum] = (c.strata[stratum] ?? 0) + 1;
  }

  /** Call after each step with the step's events and the run's monsters now. */
  record(events: readonly SimEvent[], monsters: readonly DebugMonster[]): void {
    for (const m of monsters) {
      if (this.seen.has(m.id)) continue;
      this.seen.add(m.id);
      this.spawn(m.def, m.stratum ?? NO_STRATUM);
    }
    for (const e of events) {
      if (e.type === 'died' && !this.seen.has(e.actor)) {
        this.seen.add(e.actor);
        this.spawn(e.def, UNSAMPLED_STRATUM);
      }
      if (e.type === 'killed' && e.byParty && MONSTERS.has(e.victimDef)) this.count(e.victimDef).kills++;
    }
  }

  result(): Record<string, MonsterCount> {
    return this.counts;
  }
}

/** The per-monster table over every seed that has counts, biggest spawn count first. Reports from before ETH-239 add nothing. */
export function summarizeSpawns(results: readonly SeedResult[]): SpawnRow[] {
  const rows = new Map<string, SpawnRow>();
  for (const r of results) {
    for (const [def, c] of Object.entries(r.monsters ?? {})) {
      const row = rows.get(def) ?? { def, spawns: 0, kills: 0, strata: {}, seeds: 0 };
      row.spawns += c.spawns;
      row.kills += c.kills;
      if (c.spawns > 0) row.seeds++;
      for (const [s, n] of Object.entries(c.strata)) row.strata[s] = (row.strata[s] ?? 0) + n;
      rows.set(def, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.spawns - a.spawns || a.def.localeCompare(b.def));
}

/** Whether the results carry monster counts at all (reports from before ETH-239 don't). */
export function hasSpawnCounts(results: readonly SeedResult[]): boolean {
  return results.some((r) => r.monsters !== undefined);
}

/** Every monster def in the content that never spawned in `rows`, sorted. */
export function zeroSpawnDefs(rows: readonly SpawnRow[]): string[] {
  const spawned = new Set(rows.filter((r) => r.spawns > 0).map((r) => r.def));
  return MONSTERS.all()
    .map((d) => d.id)
    .filter((id) => !spawned.has(id))
    .sort();
}

const strip = (id: string): string => id.replace(/^(monster|stratum)\./, '');

function strataText(strata: Readonly<Record<string, number>>): string {
  return Object.entries(strata)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([s, n]) => `${strip(s)} ${n}`)
    .join(', ');
}

/** How many rows the console shows before cutting the table; the full one is in the JSON report. */
export const SPAWN_TOP_N = 15;

/**
 * The console section: the top `top` monsters by spawns (spawns, kills, seeds, strata), a count of
 * the rest, then the monsters that never spawned. Empty for results without counts.
 */
export function formatSpawns(results: readonly SeedResult[], top = SPAWN_TOP_N): string {
  if (!hasSpawnCounts(results)) return '';
  const rows = summarizeSpawns(results);
  const shown = rows.filter((r) => r.spawns > 0).slice(0, top);
  const rest = rows.filter((r) => r.spawns > 0).length - shown.length;
  const header = ['monster', 'spawns', 'kills', 'seeds', 'strata'];
  const body = shown.map((r) => [strip(r.def), String(r.spawns), String(r.kills), `${r.seeds}/${results.length}`, strataText(r.strata)]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((row) => (row[i] as string).length)));
  const line = (cells: string[]) =>
    cells.map((c, i) => (i === 0 || i === 4 ? c.padEnd(widths[i] as number) : c.padStart(widths[i] as number))).join('  ').trimEnd();
  const zero = zeroSpawnDefs(rows).map(strip);
  return [
    `Monster spawns (top ${shown.length} of ${shown.length + rest}${rest > 0 ? `, ${rest} more in the JSON report` : ''}):`,
    line(header),
    ...body.map(line),
    zero.length === 0 ? 'Zero-spawn monsters: none.' : `Zero-spawn monsters (${zero.length}): ${zero.join(', ')}.`,
  ].join('\n');
}

/** One monster's change between two reports. */
export interface SpawnDelta {
  def: string;
  before: number;
  after: number;
  /** `appeared` went from zero to some spawns, `vanished` the reverse. */
  flag: 'appeared' | 'vanished' | null;
}

/** Monsters whose spawn count changed, flagged ones first, then by the size of the change. */
export function spawnDeltas(before: readonly SeedResult[], after: readonly SeedResult[]): SpawnDelta[] {
  const b = new Map(summarizeSpawns(before).map((r) => [r.def, r.spawns]));
  const a = new Map(summarizeSpawns(after).map((r) => [r.def, r.spawns]));
  const defs = new Set([...b.keys(), ...a.keys(), ...MONSTERS.all().map((d) => d.id)]);
  const out: SpawnDelta[] = [];
  for (const def of defs) {
    const x = b.get(def) ?? 0;
    const y = a.get(def) ?? 0;
    if (x === y) continue;
    out.push({ def, before: x, after: y, flag: x === 0 ? 'appeared' : y === 0 ? 'vanished' : null });
  }
  return out.sort(
    (p, q) => Number(q.flag !== null) - Number(p.flag !== null) || Math.abs(q.after - q.before) - Math.abs(p.after - p.before) || p.def.localeCompare(q.def),
  );
}

/** How many unflagged changes the comparison lists. */
const COMPARE_TOP_N = 8;

/**
 * The comparison section: every monster that went from zero spawns to some (or back), then the
 * biggest other changes. Says so when only one side has counts (a ref from before ETH-239), and is empty when neither has.
 */
export function formatSpawnComparison(before: readonly SeedResult[], after: readonly SeedResult[], labels: { before: string; after: string }): string {
  if (!hasSpawnCounts(before) && !hasSpawnCounts(after)) return '';
  if (!hasSpawnCounts(before) || !hasSpawnCounts(after)) {
    return 'Monster spawns: not compared, one report has no per-monster counts (made before ETH-239).';
  }
  const deltas = spawnDeltas(before, after);
  if (deltas.length === 0) return 'Monster spawns: no monster changed its spawn count.';
  const flagged = deltas.filter((d) => d.flag !== null);
  const others = deltas.filter((d) => d.flag === null);
  const shown = others.slice(0, COMPARE_TOP_N);
  const text = (d: SpawnDelta) => {
    const sign = d.after - d.before > 0 ? '+' : '';
    const tag = d.flag === 'appeared' ? '  NEW: now spawns' : d.flag === 'vanished' ? '  GONE: no longer spawns' : '';
    return `  ${strip(d.def)}: ${d.before} -> ${d.after} (${sign}${d.after - d.before})${tag}`;
  };
  return [
    `Monster spawns (${labels.before} -> ${labels.after}): ${flagged.length} flagged, ${others.length} other change${others.length === 1 ? '' : 's'}.`,
    ...flagged.map(text),
    ...shown.map(text),
    ...(others.length > shown.length ? [`  ... ${others.length - shown.length} smaller changes not shown`] : []),
  ].join('\n');
}
