/**
 * Long-run columns for the headless report (ETH-248): level by floor, gold per hour, and the longest floor
 * with its floor type and size (wall time per run is printed by tools/sim.ts, since it varies between runs). Built from `SeedResult` fields only, so reports
 * made before ETH-248 simply print nothing here.
 */
import { FLOOR_TYPES } from '../../src/content';
import type { SeedResult } from './runner';
import { STEPS_PER_HOUR_AT_1X } from './summary';

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

/** Mean member level on first arrival at each depth (over the runs that reached it), by depth. Empty for older reports. */
export function levelByFloor(results: readonly SeedResult[]): { depth: number; level: number; runs: number }[] {
  const byDepth = new Map<number, number[]>();
  for (const r of results) {
    for (const f of r.floors ?? []) {
      if (f.level === undefined) continue;
      const list = byDepth.get(f.depth) ?? [];
      list.push(f.level);
      byDepth.set(f.depth, list);
    }
  }
  return [...byDepth.entries()].sort((a, b) => a[0] - b[0]).map(([depth, xs]) => ({ depth, level: mean(xs), runs: xs.length }));
}

/** Gold the runs picked up per hour of real time at 1x speed, or `null` without gold or steps. */
export function goldPerHour(results: readonly SeedResult[]): number | null {
  const steps = results.reduce((n, r) => n + (r.gold === undefined ? 0 : r.steps), 0);
  if (steps <= 0) return null;
  return (results.reduce((n, r) => n + (r.gold ?? 0), 0) / steps) * STEPS_PER_HOUR_AT_1X;
}

/** The floor type's name and size ("floor.caves 72x36"), or just the id, or "unknown". */
function describeFloor(floorType: string | null | undefined): string {
  if (floorType === undefined || floorType === null) return 'unknown type';
  if (!FLOOR_TYPES.has(floorType)) return floorType;
  const { w, h } = FLOOR_TYPES.get(floorType).size;
  return `${floorType} ${w}x${h}`;
}

/** The longest single floor of any run (turns from first arrival to first arrival on the next floor, or to where the run turned back or stopped). */
export function longestFloor(results: readonly SeedResult[]): { turns: number; depth: number; seed: number; floorType: string | null | undefined } | null {
  let best: { turns: number; depth: number; seed: number; floorType: string | null | undefined } | null = null;
  for (const r of results) {
    for (const f of (r.floors ?? [])) {
      if (best === null || f.turns > best.turns) best = { turns: f.turns, depth: f.depth, seed: r.seed, floorType: f.floorType };
    }
  }
  return best;
}

/** The report's long-run lines, or an empty string when the results carry none of the ETH-248 fields. */
export function formatLongRun(results: readonly SeedResult[]): string {
  const lines: string[] = [];
  const gold = goldPerHour(results);
  if (gold !== null) lines.push(`Gold per hour at 1x: ${gold.toFixed(1)}/hr.`);
  const levels = levelByFloor(results);
  if (levels.length > 0) {
    lines.push(`Level by floor (mean member level on first arrival, runs reaching it in brackets): ${levels.map((l) => `${l.depth}: ${l.level.toFixed(1)} (${l.runs})`).join(', ')}.`);
  }
  const longest = longestFloor(results);
  if (longest !== null) {
    lines.push(`Longest floor (to the next floor, or to where the run turned back or stopped): ${longest.turns} turns on floor ${longest.depth} (${describeFloor(longest.floorType)}), seed ${longest.seed}.`);
  }
  return lines.join('\n');
}
