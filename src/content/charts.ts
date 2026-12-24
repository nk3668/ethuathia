/**
 * Chart Fragments and Lost Charts (ETH-300; the numbers are ETH-292's settled rules). Fragments are
 * a currency (`currency.fragments` is only its Codex entry). A Lost Chart is a one-time piece a
 * stratum's mini-boss carries (`StratumDef.lostChart`) that the Cartographer will want.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import { defShape } from './schema';

/** The chance a mini-boss drops a Lost Chart (tunable). */
export const LOST_CHART_CHANCE = 0.5;

/** The most Lost Charts one run can find (tunable). */
export const LOST_CHART_CAP = 2;

/** Fragments a mini-boss pays instead of a chart: its chart is already owned, or no spare is left. */
export const WARDEN_FRAGMENTS = 2;

/** `StratumDef.lostChart` for a mini-boss that drops a spare: any chart the guild still lacks. */
export const SPARE_CHART = 'spare';

export type CurrencyDef = Def;

export const CURRENCY_ENTRIES = new Registry<CurrencyDef>('currency');

export const CURRENCY_KIND: ContentKind<CurrencyDef> = {
  registry: CURRENCY_ENTRIES,
  schema: z.strictObject(defShape('currency')),
};

export const CURRENCY_FRAGMENTS = CURRENCY_ENTRIES.register({
  id: 'currency.fragments',
  name: 'Chart Fragments',
  description:
    'Torn pieces of old surveys, which the Cartographer can make whole. The deep strata of the Underfold hold them, ' +
    'as do its relic and some of its named foes. What a run finds is at risk until it ends: a victory or a retreat banks ' +
    'all of it, and a wipe loses a quarter. Omens multiply them.',
  hint: 'Something a surveyor would want, found far below.',
  tags: ['currency'],
});

export type LostChartDef = Def;

export const LOST_CHARTS = new Registry<LostChartDef>('lost chart');

export const LOST_CHART_KIND: ContentKind<LostChartDef> = {
  registry: LOST_CHARTS,
  schema: z.strictObject(defShape('chart')),
};

const chart = (id: string, name: string, description: string): LostChartDef =>
  LOST_CHARTS.register({ id, name, description, hint: 'Carried by something deeper in the Underfold.', tags: ['lost_chart'] });

export const CHART_ROOTWARDEN = chart(
  'chart.rootwarden_sketch',
  'The Rootwarden’s Sketch',
  'A half-finished drawing of the paths under the roots, in a careful hand. The Cartographer will want it.',
);

export const CHART_BELL_LEDGER = chart(
  'chart.bell_ledger',
  'The Founder’s Bell Ledger',
  'A founder’s accounts of bronze and tin, with a floor plan folded inside the back cover. The Cartographer will want it.',
);

export const CHART_STRONGROOM = chart(
  'chart.strongroom_survey',
  'The Strongroom Survey',
  'Measurements of walls that are far too thick, and of one door. The Cartographer will want it.',
);

export const CHART_LAST_PAGE = chart(
  'chart.last_page',
  'The Last Page of the Survey',
  'The end of a survey that was never filed, stiff with stone dust. The Cartographer will want it.',
);

export const CHART_CHAMPION_WRIT = chart(
  'chart.champion_writ',
  'The Champion’s Writ',
  'A sealed summons to a hall of trials, with directions on the back. The Cartographer will want it.',
);

export const CHART_GLASSBLOWER = chart(
  'chart.glassblower_folio',
  'The Glassblower’s Folio',
  'Patterns for lenses and phials, scorched at the edges, with the flues of a glasshouse drawn on the last leaf. The Cartographer will want it.',
);

export const CHART_QUENCH_STAMP = chart(
  'chart.quench_stamp',
  'The Quench-Master’s Stamp',
  'A maker’s stamp with a drain plan scratched round its haft, green from long under water. The Cartographer will want it.',
);
