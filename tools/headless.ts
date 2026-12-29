/**
 * Headless runs (docs/ARCHITECTURE.md §10): runs seeded dungeons with no UI through `SimSession`,
 * the same loop the hosts use, and reports how each went: how deep the party got, the turns it
 * spent on each floor, and whether it settled at the bottom. The seed of the balance harness: in
 * M1 it grows death causes and currency per hour. `tools/sim.ts` is the command line for it
 * (`npm run sim -- --seeds N [--jobs N]`); `test/tools/headless.test.ts` runs it in the test suite.
 *
 * Public barrel re-exporting focused modules under `tools/headless/`.
 */
export {
  buildHeadlessConfig,
  buildHeadlessProfile,
  CAP_CEILING_FACTOR,
  CAUTIOUS_RULES,
  DEFAULT_TURN_CAP,
  defaultJobs,
  HEADLESS_CONTRACTS,
  HEADLESS_PRESETS,
  HEADLESS_RULES_PRESETS,
  headlessParty,
  MAX_JOBS,
  MAX_PARTY,
  mixedParty,
  partyOptions,
  PROGRESSED_UPGRADES,
  resolveHeadlessRules,
  sectionPlacementText,
} from './headless/config';
export type { HeadlessOptions, HeadlessPreset, HeadlessRulesPreset } from './headless/config';

export { hasTactics, loadoutNote, runHabitSlots, setupTactics } from './headless/tactics';
export type { TacticsMode, TacticsOptions, TacticsSetup } from './headless/tactics';
export { parseTalents } from './headless/tacticsArgs';
export type { TalentSpec } from './headless/tacticsArgs';
export { setupTalents } from './headless/talents';

export { completeRunArgs, runOptionsOf, tacticsOptionsOf } from './headless/runOptions';
export type { PartialRunArgs, RunArgs } from './headless/runOptions';

export { formatTacticsSweep, SWEEP_BASELINE, sweepConfigs, sweepConflicts, tacticsSweepRow, withDeltas } from './headless/tacticsSweep';
export type { SweepConfig, TacticsSweepRow } from './headless/tacticsSweep';

export { controlKind, FIGHT_ACTIONS, formatTactics, summarizeTactics, TACTICS_METRIC_ROWS, TacticsTracker } from './headless/tacticsMetrics';
export type { ControlMetrics, FleeMetrics, OptionRow, TacticsMetrics, TacticsSummary } from './headless/tacticsMetrics';

export { runSeed, runSeeds } from './headless/runner';
export type { FloorResult, MemberResult, Outcome, SeedResult } from './headless/runner';

export { formatMixed, summarizeMixed } from './headless/mixed';
export type { MixedRow, MixedSummary } from './headless/mixed';

export {
  bankedRenown,
  bankedFragments,
  bankedTrophies,
  flagReason,
  floorTurns,
  median,
  PARTY_SWEEP_MIN_RATIO,
  partySweepRow,
  partySweepWarnings,
  renownPerHour,
  STEPS_PER_HOUR_AT_1X,
  summarizeReport,
  trophiesPerHour,
} from './headless/summary';
export type { PartySweepRow, ReportSummary } from './headless/summary';

export { formatPartySweep, formatReport } from './headless/format';

export { formatSpawnComparison, formatSpawns, hasSpawnCounts, spawnDeltas, SpawnTracker, summarizeSpawns, zeroSpawnDefs } from './headless/spawns';
export type { MonsterCount, SpawnDelta, SpawnRow } from './headless/spawns';

export { formatStuckComparison, formatStuckReport, groupStuck, hasStuckRecords, StuckRecorder, stuckSweepConflict } from './headless/stuckReport';
export type { StuckKind, StuckRecord, StuckRow } from './headless/stuckReport';

export { formatPacing, pacedPrice, runsToEarn } from './headless/pacing';
export type { PacingIncome } from './headless/pacing';

export { int, parseSimArgs, USAGE } from './headless/args';
export type { SimArgs } from './headless/args';
