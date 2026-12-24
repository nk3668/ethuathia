/**
 * Chart Fragments and Lost Charts in the run (ETH-300): the events that award them,
 * `track.fragments`, and what a mini-boss's death pays. The stratum arrival award rides on the
 * floors domain's `stratumEntered`, and the relic's on the contract reward (`quests/contracts.ts`).
 *
 * A mini-boss is settled at the kill, so one that dies in the step that ends the run still counts.
 * Its drop rolls on a stream of its own (`lost-chart/<stratum>`), so what the guild owns never
 * changes another roll.
 */
import { CURRENCY_FRAGMENTS, LOST_CHART_CAP, LOST_CHART_CHANCE, LOST_CHARTS, MONSTERS, WARDEN_FRAGMENTS } from '../../content';
import type { StratumDef } from '../../content';
import { Rng } from '../../core';
import type { Pos } from '../../core';
import type { DiscoveryRules } from './codex';
import type { RunTracker } from '../domain';
import type { Emit } from '../events';
import { registerInvariant } from '../invariants';
import type { FloorId, RunState } from '../state';
import { FRAGMENTS } from './result';
import { routeFloorId } from '../floors/route';
import { floorStratumDef } from '../floors/stratum';

export type FragmentEvent =
  /**
   * `amount` Chart Fragments from `source` (a mini-boss's `monster.*` or a section's `encounter.*`),
   * named `name`, at the spot given.
   */
  | { type: 'fragmentsAwarded'; amount: number; source: string; name: string; floor: FloorId; pos: Pos }
  /** The mini-boss `monsterDef` dropped the Lost Chart `chart` (`chart.*`), named `name`. */
  | { type: 'lostChartFound'; chart: string; name: string; monsterDef: string; floor: FloorId; pos: Pos };

/** What the run has done with its mini-bosses, at `state.domains.run.lostCharts`. */
export interface LostChartRecord {
  /** Strata whose mini-boss has been settled: each pays at most once a run. */
  wardens: string[];
  /** Lost Charts found this run, at most `LOST_CHART_CAP`. */
  found: string[];
}

export interface FragmentsTrackerState {
  /** Fragments from arrivals, mini-bosses and sections (the relic's are on its contract). */
  readonly fragments: number;
  /** Lost Charts found this run: what meta banks on a victory or a retreat. */
  readonly found: readonly string[];
}

/** `track.fragments`: at risk like any currency, so Omens multiply it and a wipe takes its share. */
export const FRAGMENTS_TRACKER: RunTracker<FragmentsTrackerState> = {
  id: 'track.fragments',
  init: () => ({ fragments: 0, found: [] }),
  reduce: (s, e) => {
    if (e.type === 'fragmentsAwarded') return { ...s, fragments: s.fragments + e.amount };
    if (e.type === 'stratumEntered' && e.fragments !== undefined) return { ...s, fragments: s.fragments + e.fragments };
    if (e.type === 'lostChartFound') return { ...s, found: [...s.found, e.chart] };
    return s;
  },
  rewards: (s) => ({ [FRAGMENTS]: s.fragments }),
};

const seenFragments = [{ id: CURRENCY_FRAGMENTS.id, mark: 'seen' as const }];

/** The currency is met when first earned, and a Lost Chart when first found. */
export const FRAGMENT_DISCOVERIES: DiscoveryRules = {
  fragmentsAwarded: () => seenFragments,
  lostChartFound: (e) => [{ id: e.chart, mark: 'seen' }],
  stratumEntered: (e) => (e.fragments === undefined ? [] : seenFragments),
  contractCompleted: (e) => ((e.reward[FRAGMENTS] ?? 0) > 0 ? seenFragments : []),
};

/** The stratum of this run whose mini-boss is `monster` and has a Lost Chart slot, if any. */
function chartStratum(state: RunState, monster: string): StratumDef | undefined {
  for (const span of state.dungeon.strata) {
    // The stratum of the party's route over these depths, which may be a fork's alternate (ETH-297).
    const def = floorStratumDef(state, routeFloorId(state, span.to));
    if (def?.lostChart !== undefined && def.miniBoss?.monster === monster) return def;
  }
  return undefined;
}

/**
 * Settles a mini-boss the party has just killed: its chart already owned pays Fragments; else, with
 * the cap reached, nothing; else `LOST_CHART_CHANCE` for its chart.
 */
export function settleWarden(state: RunState, monster: string, floor: FloorId, pos: Pos, emit: Emit): void {
  const stratum = chartStratum(state, monster);
  if (stratum === undefined) return;
  const record = (state.domains.run.lostCharts ??= { wardens: [], found: [] });
  if (record.wardens.includes(stratum.id)) return;
  record.wardens.push(stratum.id);

  const owned = state.config.ownedLostCharts ?? [];
  const carried = stratum.lostChart as string;
  const at = { floor, pos: { x: pos.x, y: pos.y } };
  const payFragments = () =>
    emit({ type: 'fragmentsAwarded', amount: WARDEN_FRAGMENTS, source: monster, name: MONSTERS.get(monster).name, ...at });
  if (owned.includes(carried)) {
    payFragments();
    return;
  }
  if (record.found.length >= LOST_CHART_CAP) return;
  // Only a run saved before Wave 17 can have found this chart already, from another stratum's mini-boss.
  if (record.found.includes(carried)) {
    payFragments();
    return;
  }
  const rng = Rng.seeded(state.seed, `lost-chart/${stratum.id}`);
  if (!rng.chance(LOST_CHART_CHANCE)) return;
  record.found.push(carried);
  emit({ type: 'lostChartFound', chart: carried, name: LOST_CHARTS.get(carried).name, monsterDef: monster, ...at });
}

registerInvariant('run.lostCharts', (state) => {
  const record = state.domains.run.lostCharts;
  if (record === undefined) return [];
  const problems: string[] = [];
  if (record.found.length > LOST_CHART_CAP) problems.push(`${record.found.length} Lost Charts found, at most ${LOST_CHART_CAP}`);
  if (new Set(record.found).size !== record.found.length) problems.push('a Lost Chart was found twice');
  if (new Set(record.wardens).size !== record.wardens.length) problems.push('a mini-boss was settled twice');
  for (const id of record.found) if (!LOST_CHARTS.has(id)) problems.push(`unknown Lost Chart "${id}"`);
  return problems;
});
