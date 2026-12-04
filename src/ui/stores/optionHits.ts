/**
 * Tooltip hit counts (ETH-196). The counting lives in the sim (`src/sim/ai/optionHits.ts`) so the
 * balance harness reads the same numbers; this file keeps the UI's import path.
 */
export { NO_HITS, tallyOptionHits } from '../../sim';
export type { OptionHits } from '../../sim';
