/**
 * The item actions: `pickup`, `drop` and `use` (ETH-061), `equip` and `unequip` (ETH-043). The AI, behavior rules and a possessed
 * adventurer all go through these, like every other action (docs/ARCHITECTURE.md §2.3).
 */
import { EQUIP_SLOTS, gearSlots, isEquipSlot, isThrown, isTwoHanded, isUsable } from '../../content';
import type { EquipSlot } from '../../content';
import type { ActionRecord } from '../actions';
import { removeEntity } from '../entities';
import type { EntityId } from '../state';
import { runEffects } from '../stats/effects';
import { clampVitals } from '../stats/getStat';
import { affixIdsOf } from './affixes';
import { openCacheAt } from './caches';
import { identifyItemFor, tryIdentifyOnPickup } from './effects';
import { consumablePotency, isCursed, itemEnchantmentIds } from './enchant';
import { mealAsEaten } from './foodState';
import { equippedIn, slotFor } from './equipment';
import { isInstanceTypeKnown } from './identify';
import { gildedYokeGoldAmount } from '../stats/cursedEffects';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { itemName, nameField } from './name';
import { actorHasRaceTrait, isHealingPotion, knownUseBlockedReason } from './restrictions';
import { giveReason, transferItem } from './handover';
import { canSalvage } from './salvage';
import { addToInventory, ensureInventory, inventoryOf, itemsAt, placeItem, rememberTile, takeFromInventory } from './inventory';
import { itemValue } from './value';

/** Pick up an item lying on your tile: `item` (an entity id), or the one on top. Gold goes to the purse. */
export interface PickupRequest {
  id: 'pickup';
  item?: EntityId;
}

/** Drop `qty` (default all) of the pack entry at `index` onto your tile. */
export interface DropRequest {
  id: 'drop';
  index: number;
  qty?: number;
}

/** Use one of the pack entry at `index`: quaff a potion, read a scroll, eat food. */
export interface UseRequest {
  id: 'use';
  index: number;
  /** Set by a player's use order (ETH-244), only so the trace can tell it apart; the use itself is the same. */
  order?: true;
}

/**
 * Put on the pack entry at `index` (ETH-043), in `slot` if given (a ring fits either ring slot,
 * ETH-111), else the first empty slot it fits, else its first slot. Whatever was worn there goes
 * into the pack.
 */
export interface EquipRequest {
  id: 'equip';
  index: number;
  slot?: EquipSlot;
  /** Set by a player's gear order (ETH-215): the gear put on is pinned (`chosen`), what it replaced stays in the pack. */
  order?: true;
}

/** Take off what is worn in `slot` and put it in the pack (ETH-043). */
export interface UnequipRequest {
  id: 'unequip';
  slot: EquipSlot;
  /** Set by a player's gear order (ETH-215): the item taken off is marked `chosen`, so the AI doesn't put it back. */
  order?: true;
}

/** Break the pack entry at `index` down into scrap (Field Salvage Kit, ETH-188): plain identified gear only. */
export interface SalvageRequest {
  id: 'salvage';
  index: number;
}

/**
 * Hand `qty` (all if left out) of the pack entry at `index` to the adjacent ally `to` (ETH-216, Bucket Brigade). `order` is set
 * by the player's `giveItem` order, so the log says so.
 */
export interface GiveRequest {
  id: 'give';
  index: number;
  to: number;
  qty?: number;
  order?: true;
}

export type CoreItemsRequest = PickupRequest | DropRequest | SalvageRequest | GiveRequest | UseRequest | EquipRequest | UnequipRequest;

/** A player's gear order marks the item (`keep`); anything else the AI does with it clears the mark (ETH-215). */
function setChoice(item: ItemInstance, ordered: boolean): void {
  if (ordered) item.chosen = 'keep';
  else Reflect.deleteProperty(item, 'chosen');
}

const isIndex = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 1;

export const ITEMS_ACTIONS: ActionRecord<CoreItemsRequest> = {
  pickup: {
    id: 'pickup',
    name: 'Pick up',
    description:
      'Pick up an item from the tile you stand on and put it in your pack. Gold goes into the party’s purse instead and weighs nothing.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (raw.item === undefined) return { id: 'pickup' };
      return typeof raw.item === 'number' && Number.isSafeInteger(raw.item) && raw.item > 0
        ? { id: 'pickup', item: raw.item }
        : 'The item must be an entity id';
    },
    validate: ({ state, actor }, { item }) => {
      const here = itemsAt(state, actor.floor, actor.pos);
      if (here.length === 0) return 'There is nothing here to pick up';
      if (item !== undefined && !here.some((e) => e.id === item)) return 'That item is not here';
      return null;
    },
    execute: ({ state, actor, emit }, { item }) => {
      const here = itemsAt(state, actor.floor, actor.pos);
      const target = item === undefined ? here[here.length - 1] : here.find((e) => e.id === item);
      if (target === undefined) return;
      const instance = target.item;
      const def = itemDef(instance);
      const floor = actor.floor;
      const pos = { x: actor.pos.x, y: actor.pos.y };
      removeEntity(state, target.id);
      // The cache opens when its artifact is taken, or when nothing else is left on the tile.
      if (instance.artifact !== undefined || itemsAt(state, floor, pos).length === 0) openCacheAt(state, floor, pos, actor.id, emit);
      if (def.category === 'gold') {
        const gained = gildedYokeGoldAmount(state, instance.qty);
        state.domains.items.gold += gained;
        const bountyGold = state.party.includes(actor.id) && state.domains.quests.objectives.some(
          (o) => o.owner.kind === 'bounty' && o.status === 'active' && o.spec.kind === 'count' && o.spec.event === 'goldPickedUp' && o.spec.match?.bountyGold === true,
        );
        emit({ type: 'goldPickedUp', actor: actor.id, item: def.id, amount: gained, floor, pos, ...(bountyGold ? { bountyGold: true as const } : {}) });
      } else {
        const value = itemValue(state, instance);
        const typeUnknown = !isInstanceTypeKnown(state, instance);
        const named = nameField(state, instance, actor);
        emit({
          type: 'pickedUp',
          actor: actor.id,
          item: def.id,
          ...named,
          ...(typeUnknown ? { identified: false as const } : {}),
          qty: instance.qty,
          value,
          floor,
          pos,
        });
        // Roll the Wits-based identify skill on pickup (ETH-044, ETH-081) before stacking.
        tryIdentifyOnPickup(state, actor, instance, emit);
        addToInventory(actor, instance);
      }
      rememberTile(state, floor, pos);
    },
  },
  drop: {
    id: 'drop',
    name: 'Drop',
    description: 'Put an item from your pack down on the tile you stand on, to lighten the load.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (!isIndex(raw.index)) return 'The pack index must be a whole number from 0';
      if (raw.qty === undefined) return { id: 'drop', index: raw.index };
      return isCount(raw.qty) ? { id: 'drop', index: raw.index, qty: raw.qty } : 'The quantity must be a whole number from 1';
    },
    validate: ({ actor }, { index, qty }) => {
      const entry = inventoryOf(actor)[index];
      if (entry === undefined) return 'There is no such item in the pack';
      if (qty !== undefined && qty > entry.qty) return `There are only ${entry.qty} to drop`;
      return null;
    },
    execute: ({ state, actor, emit }, { index, qty }) => {
      const entry = inventoryOf(actor)[index];
      if (entry === undefined) return;
      const taken = takeFromInventory(actor, index, qty ?? entry.qty, state);
      Reflect.deleteProperty(taken, 'chosen');
      const pos = { x: actor.pos.x, y: actor.pos.y };
      const typeKnown = isInstanceTypeKnown(state, taken);
      placeItem(state, actor.floor, pos, taken);
      rememberTile(state, actor.floor, pos);
      emit({
        type: 'dropped',
        actor: actor.id,
        item: taken.def,
        ...nameField(state, taken, actor),
        ...(typeKnown ? {} : { identified: false as const }),
        qty: taken.qty,
        floor: actor.floor,
        pos,
      });
    },
  },
  salvage: {
    id: 'salvage',
    name: 'Salvage',
    description:
      'Break a piece of plain, identified gear from your pack down into weightless scrap worth Trophies. Needs the Smithy’s Field Salvage Kit; never enchanted, cursed, unidentified or kit items.',
    tags: [],
    cost: 100,
    parse: (raw) => (isIndex(raw.index) ? { id: 'salvage', index: raw.index } : 'The pack index must be a whole number from 0'),
    validate: ({ state, actor }, { index }) => {
      const entry = inventoryOf(actor)[index];
      if (entry === undefined) return 'There is no such item in the pack';
      return canSalvage(state, actor, entry) ? null : 'That can’t be salvaged';
    },
    execute: ({ state, actor, emit }, { index }) => {
      const entry = inventoryOf(actor)[index];
      if (entry === undefined) return;
      const taken = takeFromInventory(actor, index, 1, state);
      emit({
        type: 'itemSalvaged',
        actor: actor.id,
        item: taken.def,
        ...nameField(state, taken, actor),
        qty: 1,
        value: itemDef(taken).value,
        floor: actor.floor,
        pos: { x: actor.pos.x, y: actor.pos.y },
      });
    },
  },
  give: {
    id: 'give',
    name: 'Hand over',
    description:
      'With the Smithy’s Bucket Brigade: hand an item from your pack to an ally standing next to you. It takes a turn. Only gear and potions, and only to an ally with room to carry it.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (!isIndex(raw.index)) return 'The pack index must be a whole number from 0';
      if (!isIndex(raw.to)) return 'Name the ally to hand it to';
      if (raw.qty !== undefined && !isCount(raw.qty)) return 'The count must be a whole number from 1';
      return { id: 'give', index: raw.index, to: raw.to, ...(raw.qty === undefined ? {} : { qty: raw.qty }), ...(raw.order === true ? { order: true as const } : {}) };
    },
    validate: ({ state, actor }, { index, to, qty }) => giveReason(state, actor, state.entities[to], index, qty ?? inventoryOf(actor)[index]?.qty ?? 1, true),
    execute: ({ state, actor, emit }, { index, to, qty, order }) => {
      const target = state.entities[to];
      const entry = inventoryOf(actor)[index];
      if (target === undefined || entry === undefined) return;
      const byPlayer = order === true || actor.ai?.possessed === true;
      transferItem(state, actor, target, index, qty ?? entry.qty, emit, { how: 'hand', by: byPlayer ? 'order' : 'ai' });
    },
  },
  use: {
    id: 'use',
    name: 'Use',
    description: 'Use one item from your pack: quaff a potion, read a scroll or eat some food. It is used up.',
    tags: [],
    cost: 100,
    parse: (raw) => (isIndex(raw.index) ? { id: 'use', index: raw.index, ...(raw.order === true ? { order: true as const } : {}) } : 'The pack index must be a whole number from 0'),
    validate: ({ state, actor }, { index }) => {
      const entry = inventoryOf(actor)[index];
      if (entry === undefined) return 'There is no such item in the pack';
      if (isThrown(itemDef(entry))) return `${itemDef(entry).name} is thrown at an enemy, not used`;
      if (!isUsable(itemDef(entry))) return `${itemDef(entry).name} can't be used`;
      return knownUseBlockedReason(state, actor, entry);
    },
    execute: ({ state, actor, emit }, { index }) => {
      const entry = inventoryOf(actor)[index];
      if (entry === undefined) return;
      const def = itemDef(entry);
      const used = takeFromInventory(actor, index, 1, state);
      const potency = consumablePotency(used);
      // Using a consumable identifies its type for the rest of the run (ETH-044).
      identifyItemFor(state, actor, used, 'use', emit);
      const named = nameField(state, used, actor);
      emit({ type: 'used', actor: actor.id, item: def.id, ...named, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
      if (actorHasRaceTrait(actor, 'no_healing_potions') && isHealingPotion(def)) {
        emit({ type: 'potionIneffective', actor: actor.id, item: def.id, ...named, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
        return;
      }
      // Food gives what this run lets it (ETH-053); anything else runs as written.
      const meal = mealAsEaten(state, def);
      runEffects({ state, emit, self: actor.id, source: def.id, potency: potency * meal.potency, origin: { kind: 'consumable', actor: actor.id } }, meal.effects);
    },
  },
  equip: {
    id: 'equip',
    name: 'Equip',
    description:
      'Put on a weapon or piece of armor from your pack. Its stats count while it is worn. Whatever was worn in the same slot goes back into the pack.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (!isIndex(raw.index)) return 'The pack index must be a whole number from 0';
      const order = raw.order === true ? { order: true as const } : {};
      if (raw.slot === undefined) return { id: 'equip', index: raw.index, ...order };
      return isEquipSlot(raw.slot) ? { id: 'equip', index: raw.index, slot: raw.slot, ...order } : `The slot must be one of ${EQUIP_SLOTS.join(', ')}`;
    },
    validate: ({ state, actor }, { index, slot }) => {
      const entry = inventoryOf(actor)[index];
      if (entry === undefined) return 'There is no such item in the pack';
      const def = itemDef(entry);
      const slots = gearSlots(def);
      if (slots.length === 0) return `${def.name} can't be worn`;
      if (slot !== undefined && !slots.includes(slot)) return `${def.name} can't be worn there`;
      const target = slot ?? slotFor(actor, entry);
      if (target !== null) {
        const worn = equippedIn(actor, target);
        if (worn !== null && isCursed(worn)) return `${itemName(state, worn, actor)} is cursed and cannot be replaced`;
        // Two hands (ETH-208): a two-handed weapon pushes the off-hand item into the pack, and a shield never goes on over one.
        if (target === 'mainHand' && isTwoHanded(def)) {
          const off = equippedIn(actor, 'offHand');
          if (off !== null && isCursed(off)) return `the cursed ${itemName(state, off, actor)} in your off hand cannot be removed`;
        }
        if (target === 'offHand') {
          const main = equippedIn(actor, 'mainHand');
          if (main !== null && isTwoHanded(itemDef(main))) return `the ${itemDef(main).name} takes both hands: take it off first`;
        }
      }
      return null;
    },
    execute: ({ state, actor, emit }, { index, slot: asked, order }) => {
      const entry = inventoryOf(actor)[index];
      const slot = entry === undefined ? null : (asked ?? slotFor(actor, entry));
      if (entry === undefined || slot === null) return;
      const item = takeFromInventory(actor, index, 1);
      const equipped = (ensureInventory(actor).equipped ??= {});
      const old = equipped[slot];
      // A two-handed weapon takes the off hand too: the shield goes back into the pack first (ETH-208).
      const off = slot === 'mainHand' && isTwoHanded(itemDef(item)) ? equipped.offHand : undefined;
      if (off !== undefined) {
        Reflect.deleteProperty(equipped, 'offHand');
        setChoice(off, order === true);
        addToInventory(actor, off);
        emit({ type: 'unequipped', actor: actor.id, item: off.def, ...nameField(state, off, actor), slot: 'offHand', floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
      }
      equipped[slot] = item;
      // A gear order pins what is put on and keeps what it replaced out of the AI's hands; the AI's own change clears both (ETH-215).
      setChoice(item, order === true);
      if (old !== undefined) {
        setChoice(old, order === true);
        addToInventory(actor, old);
      }
      // Putting on gear identifies its properties and reveals any curse immediately (ETH-044).
      identifyItemFor(state, actor, item, 'equip', emit);
      clampVitals(state, actor);
      const pos = { x: actor.pos.x, y: actor.pos.y };
      const replacedName = old === undefined ? {} : nameField(state, old, actor);
      const enchantments = itemEnchantmentIds(item);
      emit({
        type: 'equipped',
        actor: actor.id,
        item: item.def,
        ...nameField(state, item, actor),
        slot,
        replaced: old?.def ?? null,
        ...(replacedName.name === undefined ? {} : { replacedName: replacedName.name }),
        ...(enchantments.length > 0 ? { enchantments } : {}),
        ...(item.affixes !== undefined ? { affixes: affixIdsOf(item) } : {}),
        ...(item.artifact !== undefined ? { artifact: item.artifact } : {}),
        floor: actor.floor,
        pos,
      });
    },
  },
  unequip: {
    id: 'unequip',
    name: 'Unequip',
    description: 'Take off a worn weapon or piece of armor and put it in your pack. Its stats stop counting.',
    tags: [],
    cost: 100,
    parse: (raw) => (isEquipSlot(raw.slot) ? { id: 'unequip', slot: raw.slot, ...(raw.order === true ? { order: true as const } : {}) } : `The slot must be one of ${EQUIP_SLOTS.join(', ')}`),
    validate: ({ state, actor }, { slot }) => {
      const worn = equippedIn(actor, slot);
      if (worn === null) return 'Nothing is worn there';
      if (isCursed(worn)) return `${itemName(state, worn, actor)} is cursed and cannot be removed`;
      return null;
    },
    execute: ({ state, actor, emit }, { slot, order }) => {
      const equipped = actor.inventory?.equipped;
      const item = equipped?.[slot];
      if (equipped === undefined || item === undefined) return;
      Reflect.deleteProperty(equipped, slot);
      setChoice(item, order === true);
      if (Object.keys(equipped).length === 0) Reflect.deleteProperty(ensureInventory(actor), 'equipped');
      addToInventory(actor, item);
      clampVitals(state, actor);
      emit({ type: 'unequipped', actor: actor.id, item: item.def, ...nameField(state, item, actor), slot, floor: actor.floor, pos: { x: actor.pos.x, y: actor.pos.y } });
    },
  },
};
