/**
 * Derived gear quality tier for UI display (ETH-384).
 *
 * Purely computed from visible properties on gear: unidentified items ALWAYS report
 * `'unidentified'` so hidden artifacts, curses, enchantments, or affixes never leak
 * (docs/ARCHITECTURE.md §11.6). Non-gear returns `undefined`.
 */
import { ITEMS } from '../../content';
import type { RunState } from '../state';
import { isItemIdentified } from './identify';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';

export const ITEM_QUALITIES = ['unidentified', 'cursed', 'common', 'uncommon', 'rare', 'epic', 'artifact'] as const;
export type ItemQuality = (typeof ITEM_QUALITIES)[number];

export const ITEM_QUALITY_INFO: Readonly<Record<ItemQuality, { readonly label: string; readonly symbol: string }>> = {
  unidentified: { label: 'Unidentified', symbol: '?' },
  cursed: { label: 'Cursed', symbol: '✕' },
  common: { label: 'Common', symbol: '' },
  uncommon: { label: 'Uncommon', symbol: '◆' },
  rare: { label: 'Rare', symbol: '◈' },
  epic: { label: 'Epic', symbol: '✦' },
  artifact: { label: 'Artifact', symbol: '★' },
};

/**
 * Returns the visible quality tier for a gear `ItemInstance`, or `undefined` for non-gear.
 * Respects identification secrecy: unidentified gear always returns `'unidentified'`.
 */
export function itemQuality(state: RunState, item: ItemInstance): ItemQuality | undefined {
  if (!ITEMS.has(item.def) || itemDef(item).gear === undefined) return undefined;
  if (!isItemIdentified(state, item)) return 'unidentified';
  if (item.artifact !== undefined) return 'artifact';

  const affixCount = item.affixes?.length ?? 0;
  const affixScore = (item.affixes ?? []).reduce((sum, a) => sum + (a.roll >= 3 ? 2 : 1), 0) + (affixCount >= 2 ? 1 : 0);
  const specialScore = (item.enchantments ?? []).reduce((sum, e) => sum + e.level + 1, 0);
  const enchantScore = item.enchant ?? 0;
  const blessingScore = item.blessing === 'blessed' ? 1 : 0;
  const score = affixScore + specialScore + enchantScore + blessingScore;

  // Only a real curse says so: a damaged (negative) item that isn't cursed falls through to common.
  if (item.blessing === 'cursed') return 'cursed';
  if (score >= 5) return 'epic';
  if (score >= 3) return 'rare';
  if (score >= 1) return 'uncommon';
  return 'common';
}
