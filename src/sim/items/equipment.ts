/**
 * Equipment (ETH-043): what an actor wears, one item per slot (`EQUIP_SLOTS`), and how worn gear
 * changes its stats.
 *
 * - Worn items sit in `InventoryPart.equipped`, keyed by slot. They are not pack entries and
 *   don't count against the Carry limit.
 * - `SOURCE_EQUIPPED` is a `BundleSource`: every worn item's bundles (`gearBundles`: the def's,
 *   then each item property's, ETH-118) feed `getStat`, each credited to the item's def (so a stat
 *   tooltip says "Iron hatchet +2", one part per bundle), and their
 *   triggers fire with `fireTrigger`. Taking an item off removes them with nothing else to undo.
 * - A gear type may fit several slots (a ring fits either ring slot, ETH-111): `slotFor` picks
 *   where a piece goes when put on, `upgradeSlot` where it would be an upgrade.
 *
 * Enchantment (ETH-044), affixes (ETH-045) and weapon scaling (ETH-082, a derived property in
 * `scaling.ts`) are item properties (`properties.ts`) with `bundles`, so stats, triggers and the
 * upgrade comparison all pick them up through `gearBundles` with no change here. Since weapon
 * scaling depends on the wielder, `compareGear` weighs a sword higher for a deft wielder than for
 * a strong one.
 *
 * Comparing and weighing gear is `gearVerdict.ts`; what the AI puts on is `gearUpgrade.ts`.
 */
import { EQUIP_SLOTS, gearSlots, isRangedWeapon, TACTICS } from '../../content';
import type { Bundle, EquipSlot } from '../../content';
import type { Entity, RunState } from '../state';
import type { BundleSource } from '../stats/types';
import { isCursed } from './enchant';
import { isInstanceTypeKnown } from './identify';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { ITEM_PROPERTIES, itemPropertiesRevision, propertyBundleParts } from './properties';
import { weaponScaling } from './scaling';
import type { ItemBundle } from './properties';

/** One worn item and its slot. */
export interface WornItem {
  slot: EquipSlot;
  item: ItemInstance;
}

/** The item `entity` wears in `slot`, or `null`. Don't change the result. */
export function equippedIn(entity: Entity, slot: EquipSlot): ItemInstance | null {
  return entity.inventory?.equipped?.[slot] ?? null;
}

/** Everything `entity` wears, in `EQUIP_SLOTS` order. Don't change the items. */
export function wornItems(entity: Entity): WornItem[] {
  const equipped = entity.inventory?.equipped;
  if (equipped === undefined) return [];
  const out: WornItem[] = [];
  for (const slot of EQUIP_SLOTS) {
    const item = equipped[slot];
    if (item !== undefined) out.push({ slot, item });
  }
  return out;
}

/**
 * The bundles `item` applies while `wearer` wears it: its def's bundle, then each item property's
 * `bundles` in `ITEM_PROPERTIES` order (ETH-118). `wearer` is who wears it or would (the AI
 * comparing gear); leave it out where there is no one (a Codex entry), and a property that
 * depends on the wearer (ETH-082 scaling) adds nothing.
 */
export function gearBundles(state: RunState, wearer: Entity | undefined, item: ItemInstance, knownOnly = false): Bundle[] {
  return gearBundleParts(state, wearer, item, knownOnly).map((p) => p.bundle);
}

/**
 * `gearBundles` with how `getStat` credits each one: a property's bundle may name another source
 * and a label (ETH-082's weapon scaling credits the wielder's attributes) and a `potency` (ETH-044).
 * When `knownOnly` is true, hidden properties (and unidentified jewelry base stats) are omitted.
 * The result may be shared with later calls: don't change it.
 */
export function gearBundleParts(state: RunState, wearer: Entity | undefined, item: ItemInstance, knownOnly = false, skipTraining = false): readonly ItemBundle[] {
  // What combat reads on every stat lookup; the other views depend on what the party has identified.
  if (!knownOnly && !skipTraining) return wornBundleParts(state, wearer, item);
  return buildBundleParts(state, wearer, item, knownOnly, skipTraining);
}

/** An item's worn bundles and what they were worked out from. */
interface WornParts {
  readonly revision: number;
  readonly def: string;
  readonly classId: string | undefined;
  readonly raceId: string | undefined;
  /** The wielder's two weapon scaling attributes, `null` when the weapon doesn't scale for them. */
  readonly scaled: number | null;
  readonly unarmed: number | null;
  /** Whether the run has legendary effects (ETH-351): an item carried into another run must not keep them. */
  readonly legendaries: boolean;
  /** The item's value of each property field, in `ITEM_PROPERTIES` order. */
  readonly fields: readonly unknown[];
  readonly parts: readonly ItemBundle[];
}

/** Each item's last worn bundles (ETH-352). Outside `RunState`, so saves and hashes don't see it. */
const worn = new WeakMap<ItemInstance, WornParts>();

/** `buildBundleParts` for the worn case, reused while everything it reads is unchanged. */
function wornBundleParts(state: RunState, wearer: Entity | undefined, item: ItemInstance): readonly ItemBundle[] {
  const revision = itemPropertiesRevision();
  const adventurer = wearer?.adventurer;
  const scaling = weaponScaling(wearer, item);
  const scaled = scaling?.value ?? null;
  const unarmed = scaling?.unarmedValue ?? null;
  const values = item as unknown as Record<string, unknown>;
  const legendaries = state.config.legendaries === true;
  const cached = worn.get(item);
  if (
    cached !== undefined &&
    cached.revision === revision &&
    cached.def === item.def &&
    cached.classId === adventurer?.classId &&
    cached.raceId === adventurer?.raceId &&
    cached.scaled === scaled &&
    cached.unarmed === unarmed &&
    cached.legendaries === legendaries &&
    ITEM_PROPERTIES.every((kind, i) => cached.fields[i] === values[kind.field])
  ) {
    return cached.parts;
  }
  const parts = buildBundleParts(state, wearer, item, false, false);
  worn.set(item, {
    revision,
    def: item.def,
    classId: adventurer?.classId,
    raceId: adventurer?.raceId,
    scaled,
    unarmed,
    legendaries,
    fields: ITEM_PROPERTIES.map((kind) => values[kind.field]),
    parts,
  });
  return parts;
}

function buildBundleParts(state: RunState, wearer: Entity | undefined, item: ItemInstance, knownOnly: boolean, skipTraining: boolean): ItemBundle[] {
  if (knownOnly && wearer !== undefined && !isInstanceTypeKnown(state, item)) return [];
  const bundle = itemDef(item).bundle;
  const own: ItemBundle[] = bundle === undefined ? [] : [{ bundle }];
  const flags = { ...(knownOnly ? { knownOnly: true } : {}), ...(skipTraining ? { skipTraining: true } : {}) };
  const ctx = wearer === undefined ? { state, item, ...flags } : { state, item, wearer, ...flags };
  return [...own, ...propertyBundleParts(ctx)];
}

/** Every worn item's bundles, credited to the item's def id (or the source a property names), in slot order. */
export const SOURCE_EQUIPPED: BundleSource = {
  id: 'items.equipped',
  visit(state, entity, visit) {
    for (const { item } of wornItems(entity)) {
      for (const part of gearBundleParts(state, entity, item)) {
        visit(part.bundle, part.source ?? item.def, part.potency ?? 1, part.label, undefined, true);
      }
    }
  },
};

/**
 * Where `item` goes when put on without naming a slot: the first of its slots that is empty,
 * otherwise the first uncursed slot it fits, otherwise its first slot. `null` if it can't be worn.
 */
export function slotFor(entity: Entity, item: ItemInstance): EquipSlot | null {
  const slots = gearSlots(itemDef(item));
  return (
    slots.find((s) => equippedIn(entity, s) === null) ??
    slots.find((s) => !isCursed(equippedIn(entity, s))) ??
    slots[0] ??
    null
  );
}

/** Which kind of main-hand weapon: shot from a distance, or swung. */
export type WeaponKind = 'ranged' | 'melee';

/** Which kind of weapon `item` is, or `null` if it doesn't fit the main hand. */
export function weaponKindOf(item: ItemInstance): WeaponKind | null {
  const def = itemDef(item);
  if (!gearSlots(def).includes('mainHand')) return null;
  return isRangedWeapon(def) ? 'ranged' : 'melee';
}

/**
 * The kind of main-hand weapon `entity`'s Range pick wants (ETH-208): ranged for Back line and Keep
 * away (`engage` 4 or more), melee for Front line and Close support. `null` for an actor with no
 * picks (a monster, a hand-built actor), which never changes kind.
 */
export function preferredWeaponKind(entity: Entity): WeaponKind | null {
  return weaponKindForRange(entity.ai?.tactics?.range);
}

/** `preferredWeaponKind` for a Range pick's id alone (the Prepare screen has picks, not an actor yet); `null` for no or an unknown pick. */
export function weaponKindForRange(id: string | undefined): WeaponKind | null {
  if (id === undefined || !TACTICS.has(id)) return null;
  const engage = TACTICS.get(id).params?.engage;
  return typeof engage === 'number' && engage >= 4 ? 'ranged' : 'melee';
}
