import { bundleStatsText } from './modifierText';
import type { BargainDef } from './bargain';

/** The bargain's own modifiers, before training and independent enhancements. */
export function bargainStateText(def: BargainDef, cursed: boolean): string {
  const bound = bundleStatsText([def.bundle]);
  const cleansed = bundleStatsText([def.curseBargain.cleansed]);
  return cursed
    ? `While cursed and locked: ${bound}. Cleansing frees the slot and leaves ${cleansed}. Scrolls and automatic tempering skip bargains marked Keep for the run.`
    : `Cleansed: ${cleansed}. The former curse gave ${bound} and locked the slot.`;
}
