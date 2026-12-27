/**
 * Legendary effects on items (ETH-351): what an instance's unique effect is in this run, what the baseline counts it
 * as, and how the party reads it. The effects themselves are content (`ArtifactDef.legendary`): triggers and
 * conditional bonuses ride on the worn item's bundles (`PROP_ARTIFACT`), and the save is a damage interceptor
 * (`combat/legendary.ts`). All of it needs `RunConfig.legendaries`.
 */
import { z } from 'zod';
import { ARTIFACTS } from '../../content';
import type { LegendaryDef } from '../../content';
import type { RunState } from '../state';
import { isItemIdentified } from './identify';
import type { ItemInstance } from './instance';
import type { ItemPropertyKind } from './properties';

/** A used-up save (`prop.spent`): it belongs to the item, so a hand-over or a save and load keeps it. Never stacks. */
export const PROP_SPENT: ItemPropertyKind<true> = {
  id: 'prop.spent',
  field: 'spent',
  schema: z.literal(true),
  stacks: 'never',
};

/** The legendary effect `item` has in this run, known or not. */
export function legendaryOf(state: RunState, item: ItemInstance): LegendaryDef | undefined {
  if (state.config.legendaries !== true || item.artifact === undefined || !ARTIFACTS.has(item.artifact)) return undefined;
  return ARTIFACTS.get(item.artifact).legendary;
}

/** The effect the party knows `item` has: nothing for an unidentified one. */
function knownLegendary(state: RunState, item: ItemInstance): LegendaryDef | undefined {
  return isItemIdentified(state, item) ? legendaryOf(state, item) : undefined;
}

/** What `item`'s effect is worth when gear is weighed: nothing while unidentified, or once its save is used. */
export function legendaryPoints(state: RunState, item: ItemInstance | null): number {
  if (item === null) return 0;
  const def = knownLegendary(state, item);
  if (def === undefined || (def.fatalSave !== undefined && item.spent === true)) return 0;
  return def.gearPoints;
}

/** The effect in words, for a party that knows the item: what it does, and that its save is used up. `null` for none. */
export function legendaryText(state: RunState, item: ItemInstance): string | null {
  const def = knownLegendary(state, item);
  if (def === undefined) return null;
  return item.spent === true ? `${def.text} Its save is used up.` : def.text;
}
