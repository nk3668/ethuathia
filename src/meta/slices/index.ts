/**
 * The one place profile slices are composed (docs/ARCHITECTURE.md §6.1). A feature that keeps
 * data between runs adds its slice file next to these and one line here; the `Profile` type,
 * `newProfile`, `applyRunResult`, validation and saves all follow from this record.
 *
 * Order matters only for `applyRunResult`: slices run their `onRunResult` steps in this order.
 */
import { adventurersSlice } from './adventurers';
import { codexSlice } from './codex';
import { currenciesSlice } from './currencies';
import { goalSlice } from './goal';
import { historySlice } from './history';
import { loadoutsSlice } from './loadouts';
import { lostChartsSlice } from './lostCharts';
import { masterySlice } from './mastery';
import { milestonesSlice } from './milestones';
import { prepareSlice } from './prepare';
import { settingsSlice } from './settings';
import { suppliesSlice } from './supplies';
import { upgradesSlice } from './upgrades';

export const PROFILE_SLICES = {
  currencies: currenciesSlice,
  history: historySlice,
  upgrades: upgradesSlice,
  codex: codexSlice,
  settings: settingsSlice,
  milestones: milestonesSlice,
  prepare: prepareSlice,
  adventurers: adventurersSlice,
  mastery: masterySlice,
  loadouts: loadoutsSlice,
  supplies: suppliesSlice,
  lostCharts: lostChartsSlice,
  goal: goalSlice,
} as const;
