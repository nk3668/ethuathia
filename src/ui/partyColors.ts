/**
 * One color per party slot (ETH-380, docs/VISUAL-DESIGN.md §2.8), the same on the map, the party
 * cards and the log. The color never stands alone: the slot number or the name is always there.
 */
import type { CSSProperties } from 'react';

/** Slots 1 to 4, in order (`MAX_PARTY_SIZE`). */
export const PARTY_COLORS: readonly string[] = ['#fff0a0', '#5fa8ff', '#e86fc0', '#8edb5a'];

/** The color of party slot `slot` (1-based). A slot past the last color reuses them in order. */
export function partyColor(slot: number): string {
  const count = PARTY_COLORS.length;
  return PARTY_COLORS[(((Math.trunc(slot) - 1) % count) + count) % count] as string;
}

/** Sets `--party-color` for a stylesheet to read. */
export function partyColorStyle(slot: number): CSSProperties {
  return { '--party-color': partyColor(slot) } as CSSProperties;
}
