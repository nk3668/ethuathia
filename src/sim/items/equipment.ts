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
 * - `compareGear`, `gearBeats` and `bestUpgrade` decide what an upgrade is, for the baseline's
 *   `act.equip_upgrade`: one that is at least as good in every stat and better in one, or (ETH-211)
 *   one with a tradeoff whose weighed net is above zero (`gearValue.ts`: per-stat weights, changed by
 *   the wearer's Role pick). Every stat gear changes has a weight (ETH-363), so only gear with
 *   triggers or effects is left to the player's rules or to possession.
 * - Ranged weapons (ETH-208): an adventurer carries a ranged and a melee weapon and wields the kind
 *   its Range pick wants (`preferredWeaponKind`); `evaluateUpgrade` makes a swap to that kind an
 *   upgrade whatever the stats, and holds back every other kind. A two-handed weapon is never taken
 *   over a worn shield, nor a shield over one.
 * - Training (ETH-035, `training.ts`): gear the wearer is not trained with gives half its bonuses, so
 *   `compareGear` weighs it that way; among equally good candidates the better-trained one is taken, and
 *   an untrained item that would be an upgrade for a trained wearer is held back with a reason
 *   (`untrainedHeld`). The Range pick still wins over training.
 * - A gear type may fit several slots (a ring fits either ring slot, ETH-111): `slotFor` picks
 *   where a piece goes when put on, `upgradeSlot` where it would be an upgrade.
 *
 * Enchantment (ETH-044), affixes (ETH-045) and weapon scaling (ETH-082, a derived property in
 * `scaling.ts`) are item properties (`properties.ts`) with `bundles`, so stats, triggers and the
 * upgrade comparison all pick them up through `gearBundles` with no change here. Since weapon
 * scaling depends on the wielder, `compareGear` weighs a sword higher for a deft wielder than for
 * a strong one.
 */
import { baseEnchantmentFor, EQUIP_SLOT_INFO, EQUIP_SLOTS, gearFamily, gearSlots, hasEffectKind, isRangedWeapon, isTwoHanded, ITEM_SCROLL_OF_IDENTIFY, isWeighedChange, TACTICS } from '../../content';
import type { Bundle, EquipSlot, Modifier } from '../../content';
import type { Entity, RunState } from '../state';
import { scaleModifier } from '../stats/getStat';
import type { BundleSource } from '../stats/types';
import { isStatId, STAT_INFO } from '../stats/statIds';
import { isCursed, isKnownCursed } from './enchant';
import { GEAR_VALUE_EPSILON, gearWeightsFor, weighingText, weighTotals } from './gearValue';
import type { GearWeighing } from './gearValue';
import { isInstanceTypeKnown, isItemIdentified } from './identify';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { inventoryOf } from './inventory';
import { hiddenGearMargin } from './hiddenValue';
import { itemName } from './name';
import { ITEM_PROPERTIES, itemPropertiesRevision, propertyBundleParts } from './properties';
import { worthPair, worthText } from './worthTiebreak';
import { weaponScaling } from './scaling';
import { itemTraining, trainingShortfall } from './training';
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
  const cached = worn.get(item);
  if (
    cached !== undefined &&
    cached.revision === revision &&
    cached.def === item.def &&
    cached.classId === adventurer?.classId &&
    cached.raceId === adventurer?.raceId &&
    cached.scaled === scaled &&
    cached.unarmed === unarmed &&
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

// ---------------------------------------------------------------------------------------------
// Comparing gear

/** "Damage +2", "Evasion −1", "Speed ×1.1": one modifier in words. */
export function modifierText(m: Pick<Modifier, 'stat' | 'op' | 'value'>): string {
  const label = isStatId(m.stat) ? STAT_INFO[m.stat].label : m.stat;
  if (m.op === 'mul') return `${label} ×${m.value}`;
  // Attribute formulas make fractions (ETH-177): round off float noise like 2.4000000000000004.
  return `${label} ${m.value < 0 ? '−' : '+'}${Number(Math.abs(m.value).toFixed(2))}`;
}

/** An item's stat changes, keyed `add:<stat>` / `mul:<stat>`; `null` if it has triggers or effects. */
function statTotals(state: RunState, wearer: Entity | undefined, item: ItemInstance | null, knownOnly = false, skipTraining = false, stripTriggers = false): Map<string, number> | null {
  const totals = new Map<string, number>();
  if (item === null) return totals;
  for (const part of gearBundleParts(state, wearer, item, knownOnly, skipTraining)) {
    const bundle = part.bundle;
    if (!stripTriggers && ((bundle.triggers?.length ?? 0) > 0 || (bundle.effects?.length ?? 0) > 0)) return null;
    const potency = part.potency ?? 1;
    for (const m of bundle.modifiers ?? []) {
      const scaled = scaleModifier(m.op, m.value, potency);
      const key = `${m.op}:${m.stat}`;
      const before = totals.get(key) ?? (m.op === 'mul' ? 1 : 0);
      totals.set(key, m.op === 'mul' ? before * scaled : before + scaled);
    }
  }
  return totals;
}

/** How `a` compares with `b` as gear for one slot (either may be an empty slot, `null`). */
export type GearComparison = 'better' | 'worse' | 'same' | 'mixed';

/**
 * Compares two pieces of gear stat by stat: `better` if `a` is at least as good in every stat
 * and better in one, `worse` the other way round, `same` if equal, `mixed` for a tradeoff. Gear
 * with triggers is always `mixed` (against anything but nothing at all on both sides): the AI
 * can't tell whether a trigger helps. Every stat counts higher as better. Both are weighed as
 * `wearer` would wear them (`gearBundles`), item properties included. When `knownOnly` is true,
 * unidentified hidden properties are ignored so the AI doesn't peek. `skipTraining` leaves gear
 * training (ETH-035) out of one side or the other, to weigh an item as if its wearer were trained
 * while the other side stays as it really is.
 */
export function compareGear(
  state: RunState,
  wearer: Entity | undefined,
  a: ItemInstance | null,
  b: ItemInstance | null,
  knownOnly = false,
  skipTraining: { a?: boolean; b?: boolean } = {},
): GearComparison {
  const ta = statTotals(state, wearer, a, knownOnly, skipTraining.a === true);
  const tb = statTotals(state, wearer, b, knownOnly, skipTraining.b === true);
  return compareTotals(ta, tb);
}

function compareTotals(ta: Map<string, number> | null, tb: Map<string, number> | null): GearComparison {
  if (ta === null || tb === null) return 'mixed';
  let up = false;
  let down = false;
  for (const key of new Set([...ta.keys(), ...tb.keys()])) {
    const neutral = key.startsWith('mul:') ? 1 : 0;
    const va = ta.get(key) ?? neutral;
    const vb = tb.get(key) ?? neutral;
    // Fractional totals (weapon scaling, ETH-177) carry float dust: 3.8 − 1.8 is not exactly 2.
    if (va - vb > 1e-9) up = true;
    else if (vb - va > 1e-9) down = true;
  }
  if (up && down) return 'mixed';
  return up ? 'better' : down ? 'worse' : 'same';
}

/**
 * True if `a` is worth putting on in place of `b` (ETH-211): `compareGear` says `better`, or it says
 * `mixed` and the weighing (`gearValue.ts`) nets above zero for `wearer`. Exact opposites never both
 * hold, so two mixed items never swap back and forth.
 * Worth breaks a tie (ETH-045, `worthTiebreak.ts`), with triggers set aside; `gearVerdict` also returns the worths.
 */
export function gearBeats(state: RunState, wearer: Entity | undefined, a: ItemInstance | null, b: ItemInstance | null, knownOnly = false, skipTraining: { a?: boolean; b?: boolean } = {}): boolean {
  return gearVerdict(state, wearer, a, b, knownOnly, skipTraining).beats;
}

export function gearVerdict(state: RunState, wearer: Entity | undefined, a: ItemInstance | null, b: ItemInstance | null, knownOnly = false, skipTraining: { a?: boolean; b?: boolean } = {}): { beats: boolean; worth?: { a: number; b: number } } {
  const worth = worthPair(state, a, b);
  const strip = worth !== null;
  const ta = statTotals(state, wearer, a, knownOnly, skipTraining.a === true, strip);
  const tb = statTotals(state, wearer, b, knownOnly, skipTraining.b === true, strip);
  const cmp = compareTotals(ta, tb);
  if (cmp === 'better') return { beats: true };
  if (cmp === 'worse') return { beats: false };
  const w = cmp === 'mixed' ? weighGearTotals(ta, tb, wearer) : null;
  if (w !== null && Math.abs(w.net) > GEAR_VALUE_EPSILON) return { beats: w.net > 0 };
  if (worth !== null && (cmp === 'same' || w !== null)) return { beats: worth.a > worth.b, ...(worth.a > worth.b ? { worth } : {}) };
  return { beats: false };
}

function weighGearTotals(ta: Map<string, number> | null, tb: Map<string, number> | null, wearer: Entity | undefined): GearWeighing | null {
  return ta === null || tb === null ? null : weighTotals(ta, tb, wearer);
}

/** The weighing of `a` against `b` as `wearer` would wear them, or `null` if they can't be weighed (triggers, a change with no weight). */
export function weighGear(state: RunState, wearer: Entity | undefined, a: ItemInstance | null, b: ItemInstance | null, knownOnly = false): GearWeighing | null {
  return weighGearTotals(statTotals(state, wearer, a, knownOnly), statTotals(state, wearer, b, knownOnly), wearer);
}

/** Verdict badge kind for comparing a pack or stash item against what is currently equipped (ETH-384). */
export type GearCompareKind = 'upgrade' | 'downgrade' | 'sidegrade' | 'same';

/** Concise hover comparison between a candidate piece of gear and the worn item it would replace (ETH-384). */
export interface GearCompareSummary {
  readonly kind: GearCompareKind;
  /** Plain-English delta note, e.g. "▲ Upgrade vs Quilted jerkin: Armor +2, Evasion −1, Max HP +6." */
  readonly note: string;
}

/**
 * Visible stat-delta comparison between `item` and the item `entity` currently wears in its
 * target slot (`slotFor`). Strictly respects identification secrecy (`isInstanceTypeKnown` +
 * `knownOnly = true`) so unidentified items never leak hidden stats or curses.
 */
export function gearCompareSummary(state: RunState, entity: Entity, item: ItemInstance): GearCompareSummary | null {
  if (itemDef(item).gear === undefined) return null;
  if (!isInstanceTypeKnown(state, item)) return null;
  const slot = slotFor(entity, item);
  if (slot === null) return null;
  const worn = equippedIn(entity, slot);
  const ta = statTotals(state, entity, item, true, false, true);
  const tb = statTotals(state, entity, worn, true, false, true);
  if (ta === null || tb === null) return null;

  const deltas: string[] = [];
  for (const key of new Set([...ta.keys(), ...tb.keys()])) {
    const [op = '', stat = ''] = key.split(':');
    const statLabel = isStatId(stat) ? STAT_INFO[stat].label : stat;
    if (op === 'mul') {
      const deltaPct = Math.round(((ta.get(key) ?? 1) - (tb.get(key) ?? 1)) * 100);
      if (deltaPct !== 0) deltas.push(`${statLabel} ${deltaPct > 0 ? '+' : '−'}${Math.abs(deltaPct)}%`);
    } else {
      const delta = (ta.get(key) ?? 0) - (tb.get(key) ?? 0);
      if (Math.abs(delta) > 1e-9) {
        const unit = isStatId(stat) && STAT_INFO[stat].percent === true ? '%' : '';
        deltas.push(`${statLabel} ${delta > 0 ? '+' : '−'}${Number(Math.abs(delta).toFixed(2))}${unit}`);
      }
    }
  }

  const cmp = compareTotals(ta, tb);
  const target = worn === null ? `empty ${EQUIP_SLOT_INFO[slot].label.toLowerCase()} slot` : itemName(state, worn, entity);
  let kind: GearCompareKind;
  let label: string;
  if (isKnownCursed(state, item)) {
    kind = 'downgrade';
    label = '▼ Cursed';
  } else if (cmp === 'better') {
    kind = 'upgrade';
    label = '▲ Upgrade';
  } else if (cmp === 'worse') {
    kind = 'downgrade';
    label = '▼ Downgrade';
  } else if (cmp === 'same') {
    kind = 'same';
    label = '= Same stats';
  } else {
    const w = weighTotals(ta, tb, entity);
    if (w !== null && w.net > GEAR_VALUE_EPSILON) {
      kind = 'upgrade';
      label = w.role !== undefined ? `▲ Upgrade (${w.role})` : '▲ Upgrade';
    } else if (w !== null && w.net < -GEAR_VALUE_EPSILON) {
      kind = 'downgrade';
      label = w.role !== undefined ? `▼ Downgrade (${w.role})` : '▼ Downgrade';
    } else {
      kind = 'sidegrade';
      label = '≈ Sidegrade';
    }
  }

  if (deltas.length > 0) return { kind, note: `${label} vs ${target}: ${deltas.join(', ')}.` };
  if (kind === 'same') return { kind, note: `= Same stats as ${target}.` };
  return null;
}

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

/**
 * The slot where putting on `item` would be a clear upgrade, or `null`. Known-cursed items are
 * never chosen, and slots holding cursed gear cannot be replaced (ETH-044). Uses `knownOnly` so
 * the AI compares only known stats.
 */
export function upgradeSlot(state: RunState, entity: Entity, item: ItemInstance): EquipSlot | null {
  return evaluateUpgrade(state, entity, item).slot;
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

/** The name of `entity`'s Range pick ("Back line"), for the trace. */
function rangePickName(entity: Entity): string {
  const id = entity.ai?.tactics?.range;
  return id !== undefined && TACTICS.has(id) ? TACTICS.get(id).name : 'no range pick';
}

/**
 * For the pack's Equip tooltip (ETH-215, ETH-208): how `item` sits with `entity`'s Range pick, or `undefined` when it
 * agrees or there is no pick. Says the AI keeps what the player chose.
 */
export function weaponPickNote(entity: Entity, item: ItemInstance): string | undefined {
  const kind = weaponKindOf(item);
  const pref = preferredWeaponKind(entity);
  if (kind === null || pref === null || kind === pref) return undefined;
  return `Its Range pick is ${rangePickName(entity)}, which favors ${pref} weapons; the ${kind} weapon you order on is kept regardless.`;
}

/** True if `item` could be put in the main hand now: not known-cursed, and a two-hander only with the off hand empty. */
function wieldable(state: RunState, entity: Entity, item: ItemInstance): boolean {
  return !isKnownCursed(state, item) && !(isTwoHanded(itemDef(item)) && equippedIn(entity, 'offHand') !== null);
}

/**
 * True if the Range pick's kind of weapon is on hand for the main hand now (ETH-208): `item` itself
 * (the one being weighed, maybe still on the floor) or a weapon of that kind that can be wielded,
 * is not pinned unequipped (`chosen: 'keep'`), and would pass the identify gate, so an unidentified
 * or keep-pinned bow does not block the melee upgrades that the pick would otherwise let through.
 * `item` skips the gate here: `evaluateUpgrade` applies it and says why when it holds the item back.
 */
function preferredAvailable(state: RunState, entity: Entity, pref: WeaponKind, item: ItemInstance, extra: readonly ItemInstance[], noScrollHold: boolean): boolean {
  return [...inventoryOf(entity), ...extra, item].some(
    (it) => it.chosen !== 'keep' && weaponKindOf(it) === pref && wieldable(state, entity, it) && (it === item || passesIdentifyGate(state, entity, it, noScrollHold)),
  );
}

/**
 * What the Range pick makes of a weapon for the main hand (ETH-208): `no` (the wrong kind, or a hand
 * rule), `swap` (the pick wants this kind and the wielded weapon is the other, or nothing is wielded and
 * the pick wants a ranged weapon) or `compare` (the same kind as the wielded one, so the stats decide).
 * The kind wanted is the pick's if a weapon of it can be wielded (`preferredAvailable`), else the kind
 * already wielded, so nothing flaps.
 */
function weaponChoice(state: RunState, entity: Entity, item: ItemInstance, extra: readonly ItemInstance[], noScrollHold: boolean): 'no' | 'swap' | 'compare' {
  const def = itemDef(item);
  const mainWorn = equippedIn(entity, 'mainHand');
  // A shield never goes on over a two-hander.
  if (gearSlots(def).includes('offHand')) return mainWorn !== null && isTwoHanded(itemDef(mainWorn)) ? 'no' : 'compare';
  const kind = weaponKindOf(item);
  if (kind === null) return 'compare';
  if (!wieldable(state, entity, item)) return 'no';
  const worn = mainWorn === null ? null : (weaponKindOf(mainWorn) ?? 'melee');
  const pref = preferredWeaponKind(entity);
  if (pref !== null && pref !== worn && preferredAvailable(state, entity, pref, item, extra, noScrollHold)) {
    if (kind !== pref) return 'no';
    // Bare-handed: a ranged pick takes its weapon at once; a melee pick just weighs it against nothing.
    return worn === null && pref !== 'ranged' ? 'compare' : 'swap';
  }
  if (worn === null) return 'compare';
  return kind === worn ? 'compare' : 'no';
}

/** What the baseline decided about putting `item` on (ETH-142): where, and why it did or didn't. */
export interface UpgradeVerdict {
  /** The slot it would go in, or `null` if it won't be put on. */
  slot: EquipSlot | null;
  /** Set when the item is taken up because the Range pick wants its kind of weapon (ETH-208): the pick's name. */
  swap?: string;
  /** Set when the item is put on because its weighed net beat what it replaces (ETH-211): "Riveted mail (Tank weights): armor +2 (5.2), evasion -2 (-1.6), HP +6 (2.7), net +6.3". */
  weighing?: string;
  /** Set only when the item is put on (`slot` is set) although the wearer is not trained with it (ETH-035): "untrained with axes: half its bonuses". */
  training?: string;
  /** Why an item that looks better was held back (a locked slot, an unidentified item not worth the risk, a pending identify, training). Stable while nothing changes. */
  held?: string;
  /**
   * Set with `held` when the item is held back only because the wearer is not trained with it (ETH-035):
   * not a temporary hold (a cursed lock, a pending identify), so the item is plain spare gear and may be salvaged.
   */
  heldFor?: 'training';
  /** For an unidentified item put on anyway: the numbers it beat. */
  gate?: string;
}

/**
 * The slot `act.equip_upgrade` would put a verdict's item in. With `swaps: false` (the overloaded rule) a change of
 * weapon kind for the Range pick is left out (ETH-208); `wantsItem` asks the same question (ETH-362).
 */
export function equipSlotOf(verdict: UpgradeVerdict, swaps: boolean): EquipSlot | null {
  return swaps || verdict.swap === undefined ? verdict.slot : null;
}

/** `1.04`, `0.9`, `2`: a number to at most two decimals, without trailing zeros. */
function fmt(n: number): string {
  return String(Number(n.toFixed(2)));
}

/** True if `entity` carries a Scroll of Identify whose type is known: it can identify before it equips. */
function canIdentifyFirst(state: RunState, entity: Entity): boolean {
  return inventoryOf(entity).some((it) => isInstanceTypeKnown(state, it) && hasEffectKind(itemDef(it), 'identify'));
}

/**
 * Total change in known stats from swapping `worn` for `item`, in enhancement points of the def's
 * base enchantment (one point is what one level of it adds), so a gain of +2 Damage on a weapon is 2 points.
 * Only stats the party can see count. When the pair can be weighed (ETH-211) the change is the weighed
 * net over what one point of the base stat is worth. It is measured twice, with the wearer's weights
 * (their Role's included) and with the normal ones, and the larger counts (ETH-361): a Role that prizes
 * the base stat must not shrink every other stat against a margin that is the same for everyone.
 * `gearBeats` still decides with the wearer's weights whether it is an upgrade at all. `normal` is set
 * when the normal weights gave the larger number. A single-stat change gives the plain stat delta either way.
 * Otherwise (a change with no weight, or the base stat is not a weighed one) the raw `add` deltas just add up.
 */
function knownGainPoints(state: RunState, entity: Entity, item: ItemInstance, worn: ItemInstance | null): { gain: number; normal: boolean } {
  const mod = baseEnchantmentFor(itemDef(item))?.bundle.modifiers?.[0];
  if (mod === undefined || mod.op !== 'add' || mod.value === 0) return { gain: 0, normal: false };
  const now = statTotals(state, entity, worn, true);
  const next = statTotals(state, entity, item, true);
  if (now === null || next === null) return { gain: 0, normal: false };
  const baseStat = mod.stat;
  if (isWeighedChange(mod.op, baseStat)) {
    const points = (who: Entity | undefined): number | null => {
      const weighed = weighTotals(next, now, who);
      return weighed === null ? null : weighed.net / (Math.abs(mod.value) * gearWeightsFor(who).weights[baseStat]);
    };
    const own = points(entity);
    const base = points(undefined);
    // Float dust between the two is no difference: the line then stays the wearer's own.
    if (own !== null && base !== null) return base > own + GEAR_VALUE_EPSILON ? { gain: base, normal: true } : { gain: own, normal: false };
  }
  let sum = 0;
  for (const key of new Set([...now.keys(), ...next.keys()])) {
    if (key.startsWith('add:')) sum += (next.get(key) ?? 0) - (now.get(key) ?? 0);
  }
  return { gain: sum / Math.abs(mod.value), normal: false };
}

/** The numbers the identify gate weighs for an unidentified `item` replacing `worn` (ETH-142): its known gain against the margin. */
function identifyGate(state: RunState, entity: Entity, item: ItemInstance, worn: ItemInstance | null) {
  return { ...knownGainPoints(state, entity, item, worn), ...hiddenGearMargin(itemDef(item), floorDepth(state, entity)) };
}

/** True if `entity` is not trained with `item` (ETH-035): it gets half of the item's bonuses, or none. */
function isUntrained(entity: Entity, item: ItemInstance): boolean {
  const trained = itemTraining(entity, item);
  return trained !== null && trained.level < 0;
}

/**
 * True if `item` would be put in the main hand now as far as identification goes (ETH-142): identified, or an
 * unidentified one the party cannot identify first whose gain beats the margin over the wielded weapon. An
 * untrained wearer puts an unidentified one only into an empty hand (ETH-364). `noScrollHold` leaves a Scroll
 * of Identify in the pack out of it (ETH-280).
 */
function passesIdentifyGate(state: RunState, entity: Entity, item: ItemInstance, noScrollHold: boolean): boolean {
  if (isItemIdentified(state, item)) return true;
  if (!noScrollHold && canIdentifyFirst(state, entity)) return false;
  if (isUntrained(entity, item) && equippedIn(entity, 'mainHand') !== null) return false;
  const { gain, margin } = identifyGate(state, entity, item, equippedIn(entity, 'mainHand'));
  return gain > margin;
}

/**
 * `upgradeSlot` with its reasons (ETH-142). Known-cursed items and cursed slots are skipped as
 * before. An item that is not identified yet is put on only if the party cannot identify it first,
 * only into an empty slot if the wearer is also untrained with it (ETH-364), and only if its gain in
 * base stats beats `hiddenGearMargin` for the floor's depth: the expected value of
 * what it may be hiding plus a premium for the cursed slot lock. Everything here reads known stats
 * and the def and depth only, never the hidden properties. `extra` names additional candidate gear
 * (such as the party stash, ETH-275) weighed alongside `entity`'s real pack for Range weapon availability
 * while `canIdentifyFirst` still reads `entity`'s real pack.
 */
export function evaluateUpgrade(state: RunState, entity: Entity, item: ItemInstance, extra: readonly ItemInstance[] = []): UpgradeVerdict {
  return judgeUpgrade(state, entity, item, extra, false);
}

/**
 * The slot `item` would go in from its known stats if identification held nothing back (no identify gate, no
 * empty-slot rule, no wait for a Scroll of Identify), or `null` if it would not be worn. Gear first (ETH-280)
 * asks it which untrained gear is worth naming.
 */
export function knownStatsSlot(state: RunState, entity: Entity, item: ItemInstance, extra: readonly ItemInstance[] = []): EquipSlot | null {
  return judgeUpgrade(state, entity, item, extra, true).slot;
}

/** `evaluateUpgrade`'s slot choice and holds; `named` leaves out what identification holds back (`knownStatsSlot`). */
function judgeUpgrade(state: RunState, entity: Entity, item: ItemInstance, extra: readonly ItemInstance[], named: boolean): UpgradeVerdict {
  if (isKnownCursed(state, item)) return { slot: null };
  // The player took this off (or put it back in the pack) on purpose and said to keep it so (ETH-215).
  if (item.chosen === 'keep') return { slot: null };
  const def = itemDef(item);
  const beats = (a: ItemInstance | null, b: ItemInstance | null) => gearBeats(state, entity, a, b, true);
  const all = gearSlots(def);
  // A worn item the player ordered on and said to keep is never replaced (ETH-215); a `free` one only by something strictly better (below).
  if (all.every((s) => equippedIn(entity, s)?.chosen === 'keep')) return { slot: null };
  const slots = all.filter((s) => !isCursed(equippedIn(entity, s)) && equippedIn(entity, s)?.chosen !== 'keep');
  // The weapon choice comes first, so a cursed weapon says nothing about a bow that was never an option (ETH-208).
  const choice = weaponChoice(state, entity, item, extra, named);
  if (choice === 'no') {
    // A two-handed weapon the pick wants, but a shield is worn: say why it stays in the pack (ETH-208).
    const off = equippedIn(entity, 'offHand');
    if (off !== null && isTwoHanded(def) && preferredWeaponKind(entity) === 'ranged') {
      return { slot: null, held: `keeps its ${itemName(state, off, entity)}: the ${itemName(state, item, entity)} takes both hands` };
    }
    return { slot: null };
  }
  if (slots.length === 0) {
    // A weapon the pick wants is held back by the curse whatever its stats; anything else only if it would be better.
    const locked = all.find((s) => choice === 'swap' || beats(item, equippedIn(entity, s)));
    if (locked === undefined) return { slot: null };
    const worn = equippedIn(entity, locked) as ItemInstance;
    const why = choice === 'swap' ? `is what ${rangePickName(entity)} wants` : 'would be better';
    return {
      slot: null,
      held: `the ${itemName(state, item, entity)} ${why}, but the ${EQUIP_SLOT_INFO[locked].label.toLowerCase()} slot is locked by the cursed ${itemName(state, worn, entity)} (a Scroll of Uncursing frees it)`,
    };
  }
  const empty = slots.find((s) => equippedIn(entity, s) === null);
  let slot: EquipSlot | null;
  if (choice === 'swap') {
    slot = 'mainHand';
  } else if (empty !== undefined) {
    slot = beats(item, null) ? empty : null;
  } else {
    const beaten = slots.filter((s) => beats(item, equippedIn(entity, s)));
    slot = beaten.find((s) => beaten.some((o) => o !== s && beats(equippedIn(entity, o), equippedIn(entity, s)))) ?? beaten[0] ?? null;
  }
  // A free pin gives way only to gear that is strictly better, never to a tradeoff or the Range pick's swap (ETH-215).
  const freed = slot === null ? null : equippedIn(entity, slot);
  if (slot !== null && freed?.chosen === 'free' && (choice === 'swap' || !beats(item, freed))) return { slot: null };
  const swap = choice === 'swap' ? { swap: rangePickName(entity) } : {};
  const trained = itemTraining(entity, item);
  const untrained = isUntrained(entity, item);
  if (slot === null && untrained && choice === 'compare') {
    const held = untrainedHeld(state, entity, item, slots, empty);
    if (held !== null) return { slot: null, held, heldFor: 'training' };
  }
  const weighed = slot !== null && choice === 'compare' && compareGear(state, entity, item, equippedIn(entity, slot), true) === 'mixed' ? weighGear(state, entity, item, equippedIn(entity, slot), true) : null;
  const worthed = slot !== null && choice === 'compare' && weighed === null ? gearVerdict(state, entity, item, equippedIn(entity, slot), true) : null;
  const worn = slot === null ? null : equippedIn(entity, slot);
  const name0 = itemName(state, item, entity);
  const weighing = weighed !== null ? { weighing: weighingText(name0, weighed) } : worthed?.worth !== undefined && worn !== null ? { weighing: worthText(name0, itemName(state, worn, entity), worthed.worth) } : {};
  const note = trained !== null && untrained && slot !== null ? { training: `${trained.label.charAt(0).toLowerCase()}${trained.label.slice(1)}: ${trained.level === -1 ? 'half its bonuses' : 'no bonuses'}` } : {};
  if (slot === null || named || isItemIdentified(state, item)) return { slot, ...swap, ...weighing, ...note };

  const name = itemName(state, item, entity);
  if (canIdentifyFirst(state, entity)) return { slot: null, held: `the ${name} can wait: a ${ITEM_SCROLL_OF_IDENTIFY.name} will name it first` };
  // Half bonuses and a possible curse are not worth giving up a worn piece for (ETH-364). No `heldFor`: naming it can change the verdict.
  const replaced = equippedIn(entity, slot);
  if (untrained && replaced !== null) {
    return { slot: null, held: `keeps its ${itemName(state, replaced, entity)}: ${trainingShortfall(entity, item)}, and the unidentified ${name} only goes into an empty slot` };
  }
  const { gain, normal, expected, curseRisk, margin } = identifyGate(state, entity, item, equippedIn(entity, slot));
  const numbers = `${normal ? 'normal-weight ' : ''}gain ${gain < 0 ? '' : '+'}${fmt(gain)} vs margin ${fmt(margin)} (expected hidden ${expected < 0 ? '' : '+'}${fmt(expected)}, curse lock risk +${fmt(curseRisk)})`;
  if (gain <= margin) return { slot: null, held: `the unidentified ${name} isn't worth the risk: ${numbers}` };
  return { slot, ...swap, ...weighing, ...note, gate: `unidentified, but ${numbers}` };
}

/**
 * Why an untrained item that would be an upgrade by its raw numbers stays in the pack (ETH-035), or
 * `null` if it would not be better even for a trained wearer. Reads known stats only.
 */
function untrainedHeld(state: RunState, entity: Entity, item: ItemInstance, slots: readonly EquipSlot[], empty: EquipSlot | undefined): string | null {
  const family = gearFamily(itemDef(item));
  if (family === undefined) return null;
  // The candidate as if trained, against what the worn item really gives this wearer (its own training applied).
  const rawBetter = (b: ItemInstance | null) => gearBeats(state, entity, item, b, true, { a: true });
  const against = empty !== undefined ? null : (slots.find((s) => rawBetter(equippedIn(entity, s))) ?? undefined);
  if (against === undefined || (empty !== undefined && !rawBetter(null))) return null;
  const worn = against === null ? null : equippedIn(entity, against);
  const name = itemName(state, item, entity);
  const gives = gearStatsText(state, entity, item, true) ?? 'nothing';
  const would = gearStatsText(state, entity, item, true, true) ?? 'nothing';
  const why = `${trainingShortfall(entity, item) ?? 'not trained'}: the ${name} gives ${gives} here, not ${would}`;
  return worn === null ? `leaves the ${name} in the pack: ${why}` : `keeps its ${itemName(state, worn, entity)}: ${why}`;
}

/** The depth number of the floor `entity` is on (1 is the first floor): what the party can count, not the hidden dungeon depth. */
export function floorDepth(state: RunState, entity: Entity): number {
  return state.dungeon.nodes[entity.floor]?.depth ?? 1;
}

/** The reasons items in `entity`'s pack that look like upgrades are being held back, without repeats (ETH-142). */
export function heldUpgradeNotes(state: RunState, entity: Entity): string[] {
  const notes: string[] = [];
  for (const item of inventoryOf(entity)) {
    const held = evaluateUpgrade(state, entity, item).held;
    if (held !== undefined && !notes.includes(held)) notes.push(held);
  }
  return notes;
}

/** A clear upgrade found in a pack: the pack index, its slot and what it would replace. */
export interface GearUpgrade {
  index: number;
  slot: EquipSlot;
  item: ItemInstance;
  replaces: ItemInstance | null;
  /** For an unidentified item put on anyway: the numbers it beat (ETH-142). */
  gate?: string;
  /** Set when the item won by weighing a tradeoff (ETH-211): the trace line. */
  weighing?: string;
  /** Set when the Range pick (this name) wants this kind of weapon (ETH-208). */
  swap?: string;
  /** Set when the wearer is not trained with the item and puts it on anyway (ETH-035). */
  training?: string;
}

/** Of equally good pack candidates, the index the wearer is best trained with (the earliest in the pack on a tie), ETH-035. */
function bestTrained(candidates: readonly number[], pack: readonly ItemInstance[], entity: Entity): number | undefined {
  let best: number | undefined;
  let bestLevel = -Infinity;
  for (const i of candidates) {
    const level = itemTraining(entity, pack[i] as ItemInstance)?.level ?? 0;
    if (level > bestLevel) {
      best = i;
      bestLevel = level;
    }
  }
  return best;
}

/**
 * The weapon the Range pick wants in the main hand that is not wielded yet (ETH-208): a pack weapon of
 * the pick's kind while the other kind is wielded, as an upgrade for `equip`. `null` if the wielded
 * kind is already the one wanted or nothing wieldable of it is carried. Same-kind stat upgrades are
 * `bestUpgrade`'s business; this one is for the swap rule, which does not wait for a calm moment.
 */
export function bestWieldSwap(state: RunState, entity: Entity): GearUpgrade | null {
  // Nearly every turn the wielded kind is the wanted one: answer without weighing a single item.
  const pref = preferredWeaponKind(entity);
  const mainWorn = equippedIn(entity, 'mainHand');
  // Bare-handed, only a ranged pick takes its weapon here; a melee pick leaves it to the calm equip rule.
  if (pref === null || (mainWorn === null ? pref !== 'ranged' : weaponKindOf(mainWorn) === pref)) return null;
  const pack = inventoryOf(entity);
  const candidates: number[] = [];
  pack.forEach((item, index) => {
    if (weaponKindOf(item) === pref && evaluateUpgrade(state, entity, item).swap !== undefined) candidates.push(index);
  });
  const best = bestTrained(candidates.filter((i) => !candidates.some((j) => gearBeats(state, entity, pack[j] as ItemInstance, pack[i] as ItemInstance, true))), pack, entity);
  if (best === undefined) return null;
  const item = pack[best] as ItemInstance;
  const verdict = evaluateUpgrade(state, entity, item);
  if (verdict.slot === null || verdict.swap === undefined) return null;
  return { index: best, slot: verdict.slot, item, replaces: equippedIn(entity, verdict.slot), swap: verdict.swap, ...(verdict.gate === undefined ? {} : { gate: verdict.gate }), ...(verdict.training === undefined ? {} : { training: verdict.training }) };
}

/**
 * The upgrade to put on next: a pack item (or an entry of `opts.candidates`, such as the party stash, ETH-275)
 * that `gearBeats` what is worn where it would go (`upgradeSlot`): better in every stat, or a tradeoff whose
 * weighed net is above zero (ETH-211). Slots are checked in `EQUIP_SLOTS` order; within a slot the candidate
 * no other candidate beats, the earliest in the list on a tie. `null` if there is none. Taking one never makes
 * the item it replaced (or any other) an upgrade again, so the AI never swaps back and forth. With `swaps: false`
 * a swap of weapon kind for the Range pick's sake is left out (the urgent overloaded path takes only what
 * lightens the load, ETH-208).
 */
export function bestUpgrade(state: RunState, entity: Entity, opts: { swaps?: boolean; candidates?: readonly ItemInstance[] } = {}): GearUpgrade | null {
  const pack = opts.candidates ?? inventoryOf(entity);
  const extra = opts.candidates ?? [];
  const verdicts = pack.map((item) => evaluateUpgrade(state, entity, item, extra));
  const targets = verdicts.map((verdict) => equipSlotOf(verdict, opts.swaps !== false));
  for (const slot of EQUIP_SLOTS) {
    const worn = equippedIn(entity, slot);
    const candidates: number[] = [];
    targets.forEach((target, index) => {
      if (target === slot) candidates.push(index);
    });
    const best = bestTrained(candidates.filter((i) => !candidates.some((j) => gearBeats(state, entity, pack[j] as ItemInstance, pack[i] as ItemInstance, true))), pack, entity);
    if (best !== undefined) {
      const item = pack[best] as ItemInstance;
      const verdict = verdicts[best] as UpgradeVerdict;
      return { index: best, slot, item, replaces: worn, ...(verdict.gate === undefined ? {} : { gate: verdict.gate }), ...(verdict.swap === undefined ? {} : { swap: verdict.swap }), ...(verdict.weighing === undefined ? {} : { weighing: verdict.weighing }), ...(verdict.training === undefined ? {} : { training: verdict.training }) };
    }
  }
  return null;
}

/**
 * "Damage +2, Accuracy +1": an item's stat modifiers (as `wearer` would wear it) in words, or
 * `null` if it has none. Modifiers of one stat and op are summed into one (weapon scaling's
 * parts net into the damage, ETH-082), and one that sums to nothing is left out.
 */
export function gearStatsText(state: RunState, wearer: Entity | undefined, item: ItemInstance, knownOnly = false, skipTraining = false): string | null {
  const totals = new Map<string, Pick<Modifier, 'stat' | 'op' | 'value'>>();
  for (const part of gearBundleParts(state, wearer, item, knownOnly, skipTraining)) {
    const potency = part.potency ?? 1;
    for (const m of part.bundle.modifiers ?? []) {
      const scaled = scaleModifier(m.op, m.value, potency);
      const key = `${m.op}:${m.stat}`;
      const before = totals.get(key);
      const value = before === undefined ? scaled : m.op === 'mul' ? before.value * scaled : before.value + scaled;
      totals.set(key, { stat: m.stat, op: m.op, value });
    }
  }
  const parts = [...totals.values()].filter((m) => m.value !== (m.op === 'mul' ? 1 : 0)).map(modifierText);
  return parts.length === 0 ? null : parts.join(', ');
}

/** "Damage +2, Accuracy +1": the stat modifiers of `bundles` in words, or `null` if there are none. The Codex uses it on a def's bundle. */
export function bundleStatsText(bundles: readonly Bundle[]): string | null {
  const parts = bundles.flatMap((b) => (b.modifiers ?? []).map(modifierText));
  return parts.length === 0 ? null : parts.join(', ');
}
