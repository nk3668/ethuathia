/**
 * Gear upgrades (ETH-043): which slot a piece would be an upgrade in, what is held back and why, and
 * the next one for `act.equip_upgrade` (`bestUpgrade`, `bestWieldSwap`). How two pieces compare is
 * `gearVerdict.ts`.
 *
 * - Ranged weapons (ETH-208): an adventurer carries a ranged and a melee weapon and wields the kind
 *   its Range pick wants (`preferredWeaponKind`); `evaluateUpgrade` makes a swap to that kind an
 *   upgrade whatever the stats, and holds back every other kind. A two-handed weapon is never taken
 *   over a worn shield, nor a shield over one.
 * - Training (ETH-035, `training.ts`): gear the wearer is not trained with gives half its bonuses, so
 *   `compareGear` weighs it that way; among equally good candidates the better-trained one is taken, and
 *   an untrained item that would be an upgrade for a trained wearer is held back with a reason
 *   (`untrainedHeld`). The Range pick still wins over training.
 */
import { baseEnchantmentFor, EQUIP_SLOT_INFO, EQUIP_SLOTS, gearFamily, gearSlots, hasEffectKind, isTwoHanded, ITEM_SCROLL_OF_IDENTIFY, isWeighedChange, TACTICS } from '../../content';
import type { EquipSlot } from '../../content';
import type { Entity, RunState } from '../state';
import { knownCursedBargain } from './bargain';
import { bargainEquipWeighing, bargainWeighing } from './bargainDecision';
import { isCursed, isKnownCursed } from './enchant';
import { equippedIn, preferredWeaponKind, weaponKindOf } from './equipment';
import type { WeaponKind } from './equipment';
import { GEAR_VALUE_EPSILON, gearWeightsFor, weighingText, weighTotals, effectsText } from './gearValue';
import { compareGear, gearBeats, gearStatsText, gearVerdict, legendaryEffects, statTotals, weighGear } from './gearVerdict';
import { isInstanceTypeKnown, isItemIdentified } from './identify';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { inventoryOf } from './inventory';
import { hiddenGearMargin } from './hiddenValue';
import { legendaryPoints } from './legendaryPoints';
import { itemName, theName } from './name';
import { worthText } from './worthTiebreak';
import { itemTraining, trainingShortfall } from './training';

/**
 * The slot where putting on `item` would be a clear upgrade, or `null`. A known curse needs
 * a worthwhile, safe bargain (ETH-463). Slots holding cursed gear cannot be replaced. Uses `knownOnly` so
 * the AI compares only known stats.
 */
export function upgradeSlot(state: RunState, entity: Entity, item: ItemInstance): EquipSlot | null {
  return evaluateUpgrade(state, entity, item).slot;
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

/** True if the weapon can be considered for main hand, including the gates on a known curse. */
function wieldable(state: RunState, entity: Entity, item: ItemInstance, unlocked?: EquipSlot): boolean {
  if (isTwoHanded(itemDef(item)) && equippedIn(entity, 'offHand') !== null) return false;
  if (!isKnownCursed(state, item)) return true;
  const bargain = knownCursedBargain(state, item);
  return bargain !== undefined && bargainEquipWeighing(state, entity, item, bargain, 'mainHand', unlocked) !== null;
}

/**
 * True if the Range pick's kind of weapon is on hand for the main hand now (ETH-208): `item` itself
 * (the one being weighed, maybe still on the floor) or a weapon of that kind that can be wielded,
 * is not pinned unequipped (`chosen: 'keep'`), and would pass the identify gate, so an unidentified
 * or keep-pinned bow does not block the melee upgrades that the pick would otherwise let through.
 * `item` skips the gate here: `evaluateUpgrade` applies it and says why when it holds the item back.
 */
function preferredAvailable(state: RunState, entity: Entity, pref: WeaponKind, item: ItemInstance, extra: readonly ItemInstance[], noScrollHold: boolean, unlocked?: EquipSlot): boolean {
  return [...inventoryOf(entity), ...extra, item].some(
    (it) => it.chosen !== 'keep' && weaponKindOf(it) === pref && wieldable(state, entity, it, unlocked) && (it === item || passesIdentifyGate(state, entity, it, noScrollHold)),
  );
}

/**
 * What the Range pick makes of a weapon for the main hand (ETH-208): `no` (the wrong kind, or a hand
 * rule), `swap` (the pick wants this kind and the wielded weapon is the other, or nothing is wielded and
 * the pick wants a ranged weapon) or `compare` (the same kind as the wielded one, so the stats decide).
 * The kind wanted is the pick's if a weapon of it can be wielded (`preferredAvailable`), else the kind
 * already wielded, so nothing flaps.
 */
function weaponChoice(state: RunState, entity: Entity, item: ItemInstance, extra: readonly ItemInstance[], noScrollHold: boolean, unlocked?: EquipSlot): 'no' | 'swap' | 'compare' {
  const def = itemDef(item);
  const mainWorn = equippedIn(entity, 'mainHand');
  // A shield never goes on over a two-hander.
  if (gearSlots(def).includes('offHand')) return mainWorn !== null && isTwoHanded(itemDef(mainWorn)) ? 'no' : 'compare';
  const kind = weaponKindOf(item);
  if (kind === null) return 'compare';
  if (!wieldable(state, entity, item, unlocked)) return 'no';
  const worn = mainWorn === null ? null : (weaponKindOf(mainWorn) ?? 'melee');
  const pref = preferredWeaponKind(entity);
  if (pref !== null && pref !== worn && preferredAvailable(state, entity, pref, item, extra, noScrollHold, unlocked)) {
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
  // What the two sides' legendary effects add to the weighed net (ETH-351).
  const effects = legendaryPoints(state, entity, item) - legendaryPoints(state, entity, worn);
  if (isWeighedChange(mod.op, baseStat)) {
    const points = (who: Entity | undefined): number | null => {
      const weighed = weighTotals(next, now, who);
      return weighed === null ? null : (weighed.net + effects) / (Math.abs(mod.value) * gearWeightsFor(who).weights[baseStat]);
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
 * `upgradeSlot` with its reasons (ETH-142). Only safe bargains can bypass the known curse
 * exclusion. An unknown item is put on only if the party cannot identify it first,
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

/** Can a known pack replacement improve the locked slot if a scroll first frees it? */
export function replacementBeatsBargain(state: RunState, entity: Entity, item: ItemInstance, worn: ItemInstance, slot: EquipSlot): boolean {
  if (!isItemIdentified(state, item) || !gearSlots(itemDef(item)).includes(slot)) return false;
  const verdict = judgeUpgrade(state, entity, item, [], false, slot);
  return verdict.slot === slot && (verdict.swap !== undefined || (bargainWeighing(state, entity, item, worn)?.net ?? 0) > GEAR_VALUE_EPSILON);
}

/** `named` leaves out the identify gate. `unlocked` is used only to weigh the value of a Scroll of Uncursing. */
function judgeUpgrade(state: RunState, entity: Entity, item: ItemInstance, extra: readonly ItemInstance[], named: boolean, unlocked?: EquipSlot): UpgradeVerdict {
  const bargain = knownCursedBargain(state, item);
  if (bargain === undefined && isKnownCursed(state, item)) return { slot: null };
  // The player took this off (or put it back in the pack) on purpose and said to keep it so (ETH-215).
  if (item.chosen === 'keep') return { slot: null };
  const def = itemDef(item);
  const beats = (a: ItemInstance | null, b: ItemInstance | null) => gearBeats(state, entity, a, b, true);
  const all = gearSlots(def);
  // A worn item the player ordered on and said to keep is never replaced (ETH-215); a `free` one only by something strictly better (below).
  if (all.every((s) => equippedIn(entity, s)?.chosen === 'keep')) return { slot: null };
  const slots = all.filter((s) => (s === unlocked || !isCursed(equippedIn(entity, s))) && equippedIn(entity, s)?.chosen !== 'keep');
  // The weapon choice comes first, so a cursed weapon says nothing about a bow that was never an option (ETH-208).
  const choice = weaponChoice(state, entity, item, extra, named, unlocked);
  if (choice === 'no') {
    // A two-handed weapon the pick wants, but a shield is worn: say why it stays in the pack (ETH-208).
    const off = equippedIn(entity, 'offHand');
    if (off !== null && isTwoHanded(def) && preferredWeaponKind(entity) === 'ranged') {
      return { slot: null, held: `keeps its ${itemName(state, off, entity)}: ${theName(itemName(state, item, entity))} takes both hands` };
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
      held: `${theName(itemName(state, item, entity))} ${why}, but the ${EQUIP_SLOT_INFO[locked].label.toLowerCase()} slot is locked by the cursed ${itemName(state, worn, entity)} (a Scroll of Uncursing frees it)`,
    };
  }
  const empty = slots.find((s) => equippedIn(entity, s) === null);
  const accepts = (s: EquipSlot) => bargain === undefined
    ? beats(item, equippedIn(entity, s))
    : bargainEquipWeighing(state, entity, item, bargain, s, unlocked) !== null;
  let slot: EquipSlot | null;
  if (choice === 'swap') {
    slot = 'mainHand';
  } else if (empty !== undefined) {
    slot = accepts(empty) ? empty : null;
  } else {
    const beaten = slots.filter(accepts);
    slot = beaten.find((s) => beaten.some((o) => o !== s && beats(equippedIn(entity, o), equippedIn(entity, s)))) ?? beaten[0] ?? null;
  }
  // A free pin gives way only to gear that is strictly better, never to a tradeoff or the Range pick's swap (ETH-215).
  const freed = slot === null ? null : equippedIn(entity, slot);
  if (slot !== null && freed?.chosen === 'free' && (choice === 'swap' || !beats(item, freed))) return { slot: null };
  if (bargain !== undefined) {
    const weighed = slot === null ? null : bargainEquipWeighing(state, entity, item, bargain, slot, unlocked);
    if (weighed === null) return { slot: null };
    return { slot, weighing: weighingText(itemName(state, item, entity), weighed), ...(choice === 'swap' ? { swap: rangePickName(entity) } : {}) };
  }
  const swap = choice === 'swap' ? { swap: rangePickName(entity) } : {};
  const trained = itemTraining(entity, item);
  const untrained = isUntrained(entity, item);
  if (slot === null && untrained && choice === 'compare') {
    const held = untrainedHeld(state, entity, item, slots, empty);
    if (held !== null) return { slot: null, held, heldFor: 'training' };
  }
  const effectDecides = slot !== null && legendaryPoints(state, entity, item) !== legendaryPoints(state, entity, equippedIn(entity, slot));
  const weighed = slot !== null && choice === 'compare' && (effectDecides || compareGear(state, entity, item, equippedIn(entity, slot), true) === 'mixed') ? weighGear(state, entity, item, equippedIn(entity, slot), true) : null;
  const worthed = slot !== null && choice === 'compare' && weighed === null ? gearVerdict(state, entity, item, equippedIn(entity, slot), true) : null;
  const worn = slot === null ? null : equippedIn(entity, slot);
  const name0 = itemName(state, item, entity);
  const weighing = weighed !== null
    ? { weighing: weighingText(name0, weighed) }
    : worthed?.worth !== undefined && worn !== null
      ? { weighing: worthText(name0, itemName(state, worn, entity), worthed.worth) }
      // Stats that can't be weighed still leave the effect to name (ETH-351).
      : effectDecides && choice === 'compare'
        ? { weighing: effectsText(name0, legendaryEffects(state, entity, item, worn)) }
        : {};
  const note = trained !== null && untrained && slot !== null ? { training: `${trained.label.charAt(0).toLowerCase()}${trained.label.slice(1)}: ${trained.level === -1 ? 'half its bonuses' : 'no bonuses'}` } : {};
  if (slot === null || named || isItemIdentified(state, item)) return { slot, ...swap, ...weighing, ...note };

  const name = itemName(state, item, entity);
  if (canIdentifyFirst(state, entity)) return { slot: null, held: `${theName(name)} can wait: a ${ITEM_SCROLL_OF_IDENTIFY.name} will name it first` };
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
  const why = `${trainingShortfall(entity, item) ?? 'not trained'}: ${theName(name)} gives ${gives} here, not ${would}`;
  return worn === null ? `leaves ${theName(name)} in the pack: ${why}` : `keeps its ${itemName(state, worn, entity)}: ${why}`;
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

function betterCandidate(state: RunState, entity: Entity, a: ItemInstance, b: ItemInstance): boolean {
  return knownCursedBargain(state, a) === undefined && knownCursedBargain(state, b) === undefined
    ? gearBeats(state, entity, a, b, true)
    : (bargainWeighing(state, entity, a, b)?.net ?? 0) > GEAR_VALUE_EPSILON;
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
  const best = bestTrained(candidates.filter((i) => !candidates.some((j) => betterCandidate(state, entity, pack[j] as ItemInstance, pack[i] as ItemInstance))), pack, entity);
  if (best === undefined) return null;
  const item = pack[best] as ItemInstance;
  const verdict = evaluateUpgrade(state, entity, item);
  if (verdict.slot === null || verdict.swap === undefined) return null;
  return { index: best, slot: verdict.slot, item, replaces: equippedIn(entity, verdict.slot), swap: verdict.swap, ...(verdict.gate === undefined ? {} : { gate: verdict.gate }), ...(verdict.training === undefined ? {} : { training: verdict.training }), ...(verdict.weighing === undefined ? {} : { weighing: verdict.weighing }) };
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
    const best = bestTrained(candidates.filter((i) => !candidates.some((j) => betterCandidate(state, entity, pack[j] as ItemInstance, pack[i] as ItemInstance))), pack, entity);
    if (best !== undefined) {
      const item = pack[best] as ItemInstance;
      const verdict = verdicts[best] as UpgradeVerdict;
      return { index: best, slot, item, replaces: worn, ...(verdict.gate === undefined ? {} : { gate: verdict.gate }), ...(verdict.swap === undefined ? {} : { swap: verdict.swap }), ...(verdict.weighing === undefined ? {} : { weighing: verdict.weighing }), ...(verdict.training === undefined ? {} : { training: verdict.training }) };
    }
  }
  return null;
}
