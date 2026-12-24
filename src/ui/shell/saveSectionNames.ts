import type { ProfileSliceKey } from '../../meta';

/** Each part of the save in the player's words, for what a damaged one would cost (ETH-309). */
export const SAVE_SECTION_NAMES: Readonly<Record<ProfileSliceKey, string>> = {
  currencies: 'Your Renown, Trophies, Favor and Chart Fragments',
  history: 'Your run history and lifetime totals',
  upgrades: 'Your Town upgrades (what you spent on them is not refunded)',
  codex: 'Your Codex',
  settings: 'Your auto-restart setting',
  milestones: 'What your milestones have unlocked',
  prepare: 'Your choices on the Embark screen',
  adventurers: 'Your roster and graveyard',
  mastery: 'Your Class Mastery',
  loadouts: 'Your saved loadouts and builds',
  supplies: 'Your town supplies',
  lostCharts: 'Your Lost Charts',
  goal: 'Your pinned goal',
};
