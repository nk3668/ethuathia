/**
 * Item identification and per-run generic appearances (ETH-044).
 *
 * - **Type-level identification:** potions, scrolls and jewelry (`APPEARANCE_CATEGORIES`) start
 *   hidden behind a deterministic per-seed appearance name (`appearanceName(seed, defId)`) until
 *   that def id is recorded in `state.domains.items.identifiedTypes`. Plain items created without
 *   `identified: false` (e.g. hand-built tests) count as already known.
 * - **Instance-level identification:** all gear (ETH-142) and enchanted, blessed, or cursed consumables keep `identified: false`
 *   until identified by a Wits `identify` check on pickup, equipping, using, or a Scroll of Identify.
 *   Learning a potion/scroll/jewelry type reveals what it is, never which copies are special: every
 *   `identified: false` copy keeps its blessing hidden until that copy is identified (ETH-147), and
 *   unidentified potions and scrolls of one type stack together whatever they hold (`mix.ts`).
 */
import { APPEARANCE_POOLS, isAppearanceCategory, ITEMS } from '../../content';
import type { AppearanceCategory, ItemDef } from '../../content';
import { Rng } from '../../core';
import type { RunTracker } from '../domain';
import type { RunState } from '../state';
import type { ItemInstance } from './instance';
import { groupBlessing, hiddenCounts, isSecretConsumable, MIX_GROUPS, setHiddenCounts } from './mix';

export const IDENTIFIED_TRACKER_ID = 'track.identified';

/** State of `IDENTIFIED_TRACKER` (`track.identified`): items the party has identified this run (ETH-184). */
export interface IdentifiedTrackerState {
  readonly count: number;
}

/** `track.identified`: counts `itemIdentified` events this run (Wits on pickup, use, equip or Scroll of Identify). */
export const IDENTIFIED_TRACKER: RunTracker<IdentifiedTrackerState> = {
  id: IDENTIFIED_TRACKER_ID,
  init: () => ({ count: 0 }),
  reduce: (s, e) => (e.type === 'itemIdentified' ? { count: s.count + 1 } : s),
};

/** Items the party has identified so far this run, from `track.identified` (0 if absent). */
export function runIdentified(state: RunState): number {
  const s = state.domains.run.trackers[IDENTIFIED_TRACKER_ID] as Partial<IdentifiedTrackerState> | undefined;
  return typeof s?.count === 'number' && Number.isFinite(s.count) ? s.count : 0;
}

/** Items identified in a finished run's extras (`extras['track.identified']`), or 0 if absent. */
export function identifiedCount(extras: Readonly<Record<string, unknown>>): number {
  const value = extras[IDENTIFIED_TRACKER_ID];
  const count = typeof value === 'object' && value !== null ? (value as { count?: unknown }).count : undefined;
  return typeof count === 'number' && Number.isFinite(count) ? count : 0;
}

/** True if `def`'s base type is hidden behind a per-run generic appearance while unidentified. */
export function needsTypeId(def: ItemDef): boolean {
  return isAppearanceCategory(def.category);
}

/** True if `item` carries instance properties (`enchant`, `blessing`, `enchantments`) hidden until identified. */
export function hasHiddenProperties(item: ItemInstance): boolean {
  return (
    item.enchant !== undefined ||
    item.blessing !== undefined ||
    item.mix !== undefined ||
    item.artifact !== undefined ||
    (item.enchantments?.length ?? 0) > 0 ||
    (item.affixes?.length ?? 0) > 0
  );
}

/** True if the party has identified item type `defId` this run (always true for weapons, armor, food, gold, relics, junk). */
export function isTypeIdentified(state: RunState, defId: string): boolean {
  if (!ITEMS.has(defId)) return true;
  return !needsTypeId(ITEMS.get(defId)) || state.domains.items.identifiedTypes.includes(defId);
}

/**
 * True if `item`'s base type is known: plain items (`identified !== false`), non-appearance
 * categories (weapons/armor), or types already learned in `identifiedTypes`.
 */
export function isInstanceTypeKnown(state: RunState, item: ItemInstance): boolean {
  return item.identified !== false || isTypeIdentified(state, item.def);
}

/**
 * True if `item` is fully known to the party (both its base type and any hidden properties).
 * Items without the flag are always known. An `identified: false` item stays unknown until that
 * instance is identified, whether or not it rolled anything and whether or not its type is known:
 * the flag never depends on what the item is hiding (ETH-142 gear, ETH-147 potions and scrolls).
 */
export function isItemIdentified(_state: RunState, item: ItemInstance): boolean {
  return item.identified !== false;
}

/** `item` as unidentified gear: gear without the flag gets `identified: false`, anything else is returned as it is (ETH-142). */
export function secretGear(item: ItemInstance): ItemInstance {
  return isGearDef(item.def) && item.identified === undefined ? { ...item, identified: false } : item;
}

/** True if `defId` is a weapon, armor or jewelry def: its `identified: false` flag never depends on what it rolled (ETH-142). */
export function isGearDef(defId: string): boolean {
  return ITEMS.has(defId) && ITEMS.get(defId).gear !== undefined;
}

/** Records `defId` in `state.domains.items.identifiedTypes` (sorted, unique). Returns true if newly learned. */
export function identifyType(state: RunState, defId: string): boolean {
  if (!ITEMS.has(defId) || !needsTypeId(ITEMS.get(defId))) return false;
  const list = state.domains.items.identifiedTypes;
  if (list.includes(defId)) return false;
  list.push(defId);
  list.sort();
  return true;
}

/**
 * Marks `item` identified in place (clearing `identified: false` and recording its def in
 * `identifiedTypes` when applicable). Returns whether anything changed.
 */
export function identifyInstance(
  state: RunState,
  item: ItemInstance,
): { changed: boolean; typeNewlyKnown: boolean; extras: ItemInstance[] } {
  const wasKnown = isItemIdentified(state, item);
  const typeNewlyKnown = identifyType(state, item.def);
  // A mixed stack splits by blessing: `item` keeps the first group, the rest come back as `extras`
  // (identified too) for the caller to put in the pack (ETH-147).
  const extras: ItemInstance[] = [];
  if (isSecretConsumable(item) && item.mix !== undefined) {
    const counts = hiddenCounts(item);
    const groups = MIX_GROUPS.filter((g) => counts[g] > 0);
    for (const g of groups.slice(1)) {
      const extra: ItemInstance = { ...item, qty: counts[g] };
      Reflect.deleteProperty(extra, 'mix');
      Reflect.deleteProperty(extra, 'identified');
      Reflect.deleteProperty(extra, 'identifyTried');
      const blessing = groupBlessing(g);
      if (blessing !== undefined) extra.blessing = blessing;
      extras.push(extra);
    }
    const first = groups[0] ?? 'plain';
    item.qty = counts[first];
    setHiddenCounts(item, { plain: 0, blessed: 0, cursed: 0, [first]: item.qty });
  }
  let cleared = false;
  if (item.identified !== undefined) {
    Reflect.deleteProperty(item, 'identified');
    cleared = true;
  }
  // The once-per-instance Wits roll only matters while unidentified (ETH-142).
  Reflect.deleteProperty(item, 'identifyTried');
  return { changed: !wasKnown || typeNewlyKnown || cleared, typeNewlyKnown, extras };
}

// ---------------------------------------------------------------------------------------------
// Deterministic per-seed generic appearances (no save bloat: derived purely from `state.seed`)

const appearanceCache = new Map<number, Map<string, string>>();
const MAX_CACHED_SEEDS = 64;

function buildAppearanceMap(seed: number): Map<string, string> {
  const map = new Map<string, string>();
  const categories: readonly AppearanceCategory[] = ['potion', 'scroll', 'jewelry'];
  for (const category of categories) {
    const defs = ITEMS.all().filter((d) => d.category === category);
    const pool = [...APPEARANCE_POOLS[category]];
    const rng = Rng.seeded(seed, `items/appearances/${category}`);
    // Fisher-Yates shuffle using the dedicated per-category seed.
    for (let i = pool.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      const tmp = pool[i] as string;
      pool[i] = pool[j] as string;
      pool[j] = tmp;
    }
    defs.forEach((def, idx) => {
      const base = pool[idx % pool.length] ?? `Unidentified ${category}`;
      const suffix = idx >= pool.length ? ` #${Math.floor(idx / pool.length) + 1}` : '';
      map.set(def.id, `${base}${suffix}`);
    });
  }
  return map;
}

/**
 * The seeded generic appearance name for `defId` in a run with `seed` (e.g. `"Cloudy red vial"`
 * for an unidentified potion). Deterministic across save/load without storing appearances in state.
 */
export function appearanceName(seed: number, defId: string): string {
  let map = appearanceCache.get(seed);
  if (map === undefined) {
    if (appearanceCache.size >= MAX_CACHED_SEEDS) {
      const oldest = appearanceCache.keys().next().value;
      if (oldest !== undefined) appearanceCache.delete(oldest);
    }
    map = buildAppearanceMap(seed);
    appearanceCache.set(seed, map);
  }
  return map.get(defId) ?? (ITEMS.has(defId) ? `Unidentified ${ITEMS.get(defId).category}` : defId);
}
