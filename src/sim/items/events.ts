/**
 * The events the items domain emits (split out of `index.ts`, which re-exports it).
 */
import type { Pos } from '../../core';
import type { EquipSlot } from '../../content';
import type { EntityId, FloorId } from '../state';

/** The events this domain emits (bodies, without `turn`). Each has wording in `ui/shell/logText/items.ts`. */
export type ItemsEvent =
  /** A party member saw `qty` of item `item` lying at `pos` for the first time there. */
  | { type: 'itemSighted'; actor: EntityId; item: string; name?: string; identified?: false; qty: number; floor: FloorId; pos: Pos }
  /**
   * `actor` picked up `qty` of `item`, worth `value` in all (`itemValue`). `name` (on this and
   * the events below) is the item's `itemName` as the actor sees it, present only when it differs
   * from the def's name (an item with properties, ETH-118). `identified: false` when the item's
   * base type was unknown at pickup (ETH-044).
   */
  | { type: 'pickedUp'; actor: EntityId; item: string; name?: string; identified?: false; qty: number; value: number; floor: FloorId; pos: Pos }
  /** `actor` picked up a pile of gold (item `item`), adding `amount` to the party's purse. */
  | { type: 'goldPickedUp'; actor: EntityId; item: string; amount: number; floor: FloorId; pos: Pos; bountyGold?: true }
  /** `actor` dropped `qty` of `item` at `pos`. `identified: false` when its base type is still unknown (ETH-044). */
  | { type: 'dropped'; actor: EntityId; item: string; name?: string; identified?: false; qty: number; floor: FloorId; pos: Pos }
  /**
   * `actor` broke `qty` of `item` down into scrap worth `value` (Field Salvage Kit, ETH-188). Only ever plain,
   * identified gear, so `name` is the item's own.
   */
  | { type: 'itemSalvaged'; actor: EntityId; item: string; name?: string; qty: number; value: number; floor: FloorId; pos: Pos }
  /**
   * `actor` handed `qty` of `item` to `to` (ETH-216): `how` is a turn's hand-over or the floor-change swap, `by` who chose it,
   * `why` the AI's reason from what the party knows. `identified: false` when the base type is unknown (ETH-044).
   */
  | { type: 'itemGiven'; actor: EntityId; to: EntityId; item: string; name?: string; identified?: false; qty: number; how: 'hand' | 'swap'; by: 'ai' | 'order'; why?: string; floor: FloorId; pos: Pos }
  /**
   * `actor` put `qty` of `item` in the party stash (ETH-245): the stash then holds `used` of `limit`. `how` is a turn's move or the stairs pass,
   * `by` who chose it, `why` the AI's reason from what the party knows. `identified: false` when the base type is unknown (ETH-044).
   */
  | { type: 'itemStashed'; actor: EntityId; item: string; name?: string; identified?: false; qty: number; used: number; limit: number; how: 'turn' | 'swap'; by: 'ai' | 'order'; why?: string; floor: FloorId; pos: Pos }
  /**
   * `actor` took `qty` of `item` out of the party stash (ETH-245), into the pack or, with `use`, to wear it (`equip`) or drink it (`quaff`) at once.
   * The equipped or used event follows. Fields as for `itemStashed`.
   */
  | { type: 'itemTaken'; actor: EntityId; item: string; name?: string; identified?: false; qty: number; how: 'turn' | 'swap'; by: 'ai' | 'order'; why?: string; use?: 'equip' | 'quaff'; floor: FloorId; pos: Pos }
  /** `actor` used one `item` (quaffed, read, ate). Its effects' events follow. */
  | { type: 'used'; actor: EntityId; item: string; name?: string; floor: FloorId; pos: Pos }
  /** `actor` tasted an unknown healing potion whose race refuses it; it identifies and has no effect (ETH-179). */
  | { type: 'potionIneffective'; actor: EntityId; item: string; name?: string; floor: FloorId; pos: Pos }
  /** `actor` put on `item` in `slot`; `replaced` is the item it took off there (now in its pack), if any, and `replacedName` its name when it differs from the def's. */
  | {
      type: 'equipped';
      actor: EntityId;
      item: string;
      name?: string;
      slot: EquipSlot;
      replaced: string | null;
      replacedName?: string;
      enchantments?: string[];
      /** Affix ids and the artifact's id, once known (ETH-045). */
      affixes?: string[];
      artifact?: string;
      floor: FloorId;
      pos: Pos;
    }
  /** `actor` took off `item` from `slot` and put it in its pack. */
  | { type: 'unequipped'; actor: EntityId; item: string; name?: string; slot: EquipSlot; floor: FloorId; pos: Pos }
  /** `actor` identified an item (ETH-044) via Wits on pickup, using, wearing, or an `identify` effect. */
  | {
      type: 'itemIdentified';
      actor: EntityId;
      item: string;
      name: string;
      was: string;
      method: 'wits' | 'use' | 'equip' | 'effect';
      enchantments?: string[];
      /** Affix ids and the artifact's id the item turned out to carry (ETH-045). */
      affixes?: string[];
      artifact?: string;
      cursed?: true;
      /** Gear that turned out to carry no enchantment, blessing or curse (ETH-142). */
      plain?: true;
      floor: FloorId;
      pos: Pos;
    }
  /**
   * The baseline is holding back gear that looks like an upgrade (ETH-142): an unidentified piece
   * not worth the risk, one waiting for a Scroll of Identify, or a slot locked by cursed gear.
   * Emitted once when the set of reasons changes, not every turn.
   */
  | { type: 'gearHeld'; actor: EntityId; note: string; floor: FloorId; pos: Pos }
  /** A party member first saw a guarded cache (ETH-045). Says nothing about what lies in it. */
  | { type: 'cacheSighted'; actor: EntityId; floor: FloorId; pos: Pos }
  /** `actor` took the artifact from a guarded cache, which is now open (ETH-045). */
  | { type: 'cacheOpened'; actor: EntityId; floor: FloorId; pos: Pos }
  /** A curse was lifted from `item` (ETH-044); `slot` is set when it was worn. */
  | { type: 'itemUncursed'; actor: EntityId; item: string; name: string; slot: EquipSlot | null; retainedBargain?: string; floor: FloorId; pos: Pos };
