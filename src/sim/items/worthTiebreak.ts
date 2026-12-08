/**
 * Worth as a tiebreak between two pieces of gear (ETH-045). When an identified affixed or artifact
 * piece is up against another identified piece and their stats can't tell them apart (`same`, or a
 * weighing within `GEAR_VALUE_EPSILON`), the one worth more wins. A strict order on worth can't swap
 * back. Only identified gear counts, so worth reads nothing hidden.
 */
import type { RunState } from '../state';
import type { ItemInstance } from './instance';
import { isItemIdentified } from './identify';
import { unitValue } from './value';

/** The worth of each piece, when the tiebreak applies to this pair at all (both identified, and one carries an affix or artifact). */
export function worthPair(state: RunState, a: ItemInstance | null, b: ItemInstance | null): { a: number; b: number } | null {
  if (a === null || b === null || !isItemIdentified(state, a) || !isItemIdentified(state, b)) return null;
  const magic = (i: ItemInstance) => i.affixes !== undefined || i.artifact !== undefined;
  if (!magic(a) && !magic(b)) return null;
  return { a: unitValue(state, a), b: unitValue(state, b) };
}

/** "Emberbrand over Iron hatchet: worth 190 vs 30", the trace line for a pick decided by worth. */
export function worthText(winner: string, loser: string, worth: { a: number; b: number }): string {
  const cap = `${winner.charAt(0).toUpperCase()}${winner.slice(1)}`;
  return `${cap} over ${loser}: worth ${worth.a} vs ${worth.b}`;
}
