/**
 * The `lostCharts` slice (ETH-300): the Lost Charts the guild owns, for good. A run's finds are
 * banked on a victory or a retreat and lost on a wipe.
 */
import { z } from 'zod';
import { LOST_CHARTS } from '../../content';
import { FRAGMENTS_TRACKER } from '../../sim';
import { defineSlice } from '../slice';

export interface OwnedLostCharts {
  /** `chart.*` ids, in the order banked, without repeats. */
  readonly owned: readonly string[];
}

const schema = z.object({
  // An id the content no longer has is dropped, so it can't stop a run from starting.
  owned: z
    .array(z.string().max(80))
    .max(100)
    .transform((ids) => [...new Set(ids)].filter((id) => LOST_CHARTS.has(id))),
});

const extrasSchema = z.object({ found: z.array(z.string()) });

export const lostChartsSlice = defineSlice<OwnedLostCharts>({
  version: 1,
  schema,
  init: () => ({ owned: [] }),
  onRunResult: (charts, result) => {
    if (result.outcome === 'wipe') return charts;
    const parsed = extrasSchema.safeParse(result.extras[FRAGMENTS_TRACKER.id]);
    if (!parsed.success) return charts;
    const gained = parsed.data.found.filter((id) => LOST_CHARTS.has(id) && !charts.owned.includes(id));
    return gained.length === 0 ? charts : { owned: [...charts.owned, ...gained] };
  },
});
