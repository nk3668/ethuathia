/**
 * The party stash's actions (ETH-245): `stash` (put a pack entry in), `unstash` (take an entry into the pack),
 * `equipStash` (wear a stash piece directly) and `quaffStash` (drink from it). Each is the actor's own turn, with no
 * adjacency; putting in and wearing wait for a calm moment (`stash.ts`). The AI, a player's order (`stashOrder.ts`) and
 * a possessed adventurer all go through these, like every other action.
 *
 * Wearing and drinking reuse the `equip` and `use` actions on a one-item stand-in pack (`withPack`), so every rule of
 * those (two hands, cursed slots, race limits, identification on use) holds here without a copy.
 */
import { EQUIP_SLOTS, gearSlots, isEquipSlot, isThrown, isUsable } from '../../content';
import type { EquipSlot } from '../../content';
import type { ActionRecord } from '../actions';
import type { ActorEntity, RunState } from '../state';
import { ITEMS_ACTIONS } from './actions';
import { isHandable } from './handover';
import { itemDef } from './instance';
import { instanceFingerprint, addToInventory, carryLimit, carryWeight, ensureInventory, inventoryOf } from './inventory';
import { depositItem, depositReason, emitTaken, isCalm, stashItems, stashRoom, takeOutOfStash, withdrawItem, withdrawReason, withPack } from './stash';
import type { StashHow } from './stash';

/** Put `qty` (all if left out) of the pack entry at `index` in the party stash. */
export interface StashRequest {
  id: 'stash';
  index: number;
  qty?: number;
  /** Set by a player's order (ETH-245), so the log says so. */
  order?: true;
  /** The AI's reason, from what the party knows, for the log. */
  why?: string;
}

/** Take `qty` (all if left out) of the stash entry at `stashIndex` into the pack. */
export interface UnstashRequest {
  id: 'unstash';
  stashIndex: number;
  qty?: number;
  order?: true;
  why?: string;
}

/** Wear the stash piece at `stashIndex` (in `slot` if given). What was worn goes to the pack, or to the stash if the pack is full. */
export interface EquipStashRequest {
  id: 'equipStash';
  stashIndex: number;
  slot?: EquipSlot;
  /** A player's gear order pins the piece (ETH-215), as `equip` does. */
  order?: true;
  why?: string;
}

/** Drink one potion straight from the stash. */
export interface QuaffStashRequest {
  id: 'quaffStash';
  stashIndex: number;
  order?: true;
}

export type StashActionRequest = StashRequest | UnstashRequest | EquipStashRequest | QuaffStashRequest;

const isIndex = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 1;
const orderOf = (raw: Readonly<Record<string, unknown>>) => (raw.order === true ? { order: true as const } : {});
const whyOf = (raw: Readonly<Record<string, unknown>>) => (typeof raw.why === 'string' && raw.why !== '' ? { why: raw.why } : {});

const howOf = (actor: ActorEntity, order: boolean | undefined, why?: string): StashHow => ({
  how: 'turn',
  by: order === true || actor.ai?.possessed === true ? 'order' : 'ai',
  ...(why === undefined ? {} : { why }),
});

/** Why `actor` can't wear the stash piece at `stashIndex`, or `null`. */
export function equipStashReason(state: RunState, actor: ActorEntity, stashIndex: number, slot?: EquipSlot): string | null {
  const entry = stashItems(state)[stashIndex];
  if (state.config.stash === undefined) return 'The party has no stash';
  if (actor.actor.hp <= 0) return `${actor.adventurer?.name ?? 'They'} is dead`;
  if (entry === undefined) return 'There is no such item in the stash';
  if (gearSlots(itemDef(entry)).length === 0) return `${itemDef(entry).name} can’t be worn`;
  if (!isCalm(state, actor)) return 'Not while an enemy is in sight';
  return ITEMS_ACTIONS.equip.validate({ state, actor: withPack(actor, [{ ...entry, qty: 1 }]) }, { id: 'equip', index: 0, ...(slot === undefined ? {} : { slot }) });
}

/** Why `actor` can't drink the stash potion at `stashIndex`, or `null`. Allowed in a fight. */
export function quaffStashReason(state: RunState, actor: ActorEntity, stashIndex: number): string | null {
  const entry = stashItems(state)[stashIndex];
  if (state.config.stash === undefined) return 'The party has no stash';
  if (actor.actor.hp <= 0) return `${actor.adventurer?.name ?? 'They'} is dead`;
  if (entry === undefined) return 'There is no such item in the stash';
  const def = itemDef(entry);
  if (def.category !== 'potion') return `${def.name} can’t be drunk`;
  if (isThrown(def) || !isUsable(def)) return `${def.name} can’t be used`;
  return ITEMS_ACTIONS.use.validate({ state, actor: withPack(actor, [{ ...entry, qty: 1 }]) }, { id: 'use', index: 0 });
}

export const STASH_ACTIONS: ActionRecord<StashActionRequest> = {
  stash: {
    id: 'stash',
    name: 'Stash',
    description:
      'With the Smithy’s Quartermaster’s Cache: put an item from your pack in the party stash. It takes a turn, no ally needs to be near, and it has to be calm (no enemy in sight). Only gear and potions, and only while the stash has room.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (!isIndex(raw.index)) return 'The pack index must be a whole number from 0';
      if (raw.qty !== undefined && !isCount(raw.qty)) return 'The count must be a whole number from 1';
      return { id: 'stash', index: raw.index, ...(raw.qty === undefined ? {} : { qty: raw.qty }), ...orderOf(raw), ...whyOf(raw) };
    },
    validate: ({ state, actor }, { index, qty }) => depositReason(state, actor, index, qty ?? inventoryOf(actor)[index]?.qty ?? 1),
    execute: ({ state, actor, emit }, { index, qty, order, why }) => {
      const entry = inventoryOf(actor)[index];
      if (entry !== undefined) depositItem(state, actor, index, qty ?? entry.qty, emit, howOf(actor, order, why));
    },
  },
  unstash: {
    id: 'unstash',
    name: 'Take from the stash',
    description: 'With the Smithy’s Quartermaster’s Cache: take an item out of the party stash into your pack. It takes a turn, and your pack needs room for it.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (!isIndex(raw.stashIndex)) return 'The stash index must be a whole number from 0';
      if (raw.qty !== undefined && !isCount(raw.qty)) return 'The count must be a whole number from 1';
      return { id: 'unstash', stashIndex: raw.stashIndex, ...(raw.qty === undefined ? {} : { qty: raw.qty }), ...orderOf(raw), ...whyOf(raw) };
    },
    validate: ({ state, actor }, { stashIndex, qty }) => withdrawReason(state, actor, stashIndex, qty ?? stashItems(state)[stashIndex]?.qty ?? 1),
    execute: ({ state, actor, emit }, { stashIndex, qty, order, why }) => {
      const entry = stashItems(state)[stashIndex];
      if (entry !== undefined) withdrawItem(state, actor, stashIndex, qty ?? entry.qty, emit, howOf(actor, order, why));
    },
  },
  equipStash: {
    id: 'equipStash',
    name: 'Wear from the stash',
    description:
      'With the Smithy’s Quartermaster’s Cache: put on a weapon or piece of armor straight from the party stash, as one turn. It has to be calm. Whatever was worn there goes into your pack, or into the stash if your pack is full.',
    tags: [],
    cost: 100,
    parse: (raw) => {
      if (!isIndex(raw.stashIndex)) return 'The stash index must be a whole number from 0';
      const base = { id: 'equipStash' as const, stashIndex: raw.stashIndex, ...orderOf(raw), ...whyOf(raw) };
      if (raw.slot === undefined) return base;
      return isEquipSlot(raw.slot) ? { ...base, slot: raw.slot } : `The slot must be one of ${EQUIP_SLOTS.join(', ')}`;
    },
    validate: ({ state, actor }, { stashIndex, slot }) => equipStashReason(state, actor, stashIndex, slot),
    execute: ({ state, actor, emit }, { stashIndex, slot, order, why }) => {
      const entry = stashItems(state)[stashIndex];
      if (entry === undefined) return;
      const piece = takeOutOfStash(state, stashIndex, 1);
      emitTaken(state, actor, piece, emit, howOf(actor, order, why), 'equip');
      // The real worn slots, shared with the stand-in, so `equip` puts the piece on and parks what it replaced in the stand-in's pack.
      ensureInventory(actor).equipped ??= {};
      const stand = withPack(actor, [piece]);
      const equip = { id: 'equip' as const, index: 0, ...(slot === undefined ? {} : { slot }), ...(order === true ? { order: true as const } : {}) };
      ITEMS_ACTIONS.equip.execute({ state, actor: stand, emit }, equip);
      // What it replaced goes to the pack, or to the stash if the pack would be over its limit and the stash has room.
      for (const old of stand.inventory?.items ?? []) {
        const fits = carryWeight(state, actor) + itemDef(old).weight * old.qty <= carryLimit(state, actor);
        if (!fits && itemDef(old).weight * old.qty <= stashRoom(state) && isHandable(old)) {
          addToInventory(actor, old);
          const at = inventoryOf(actor).findIndex((i) => instanceFingerprint(i) === instanceFingerprint(old));
          if (at >= 0) depositItem(state, actor, at, old.qty, emit, { ...howOf(actor, order, why), why: 'because the pack was full' });
        } else {
          addToInventory(actor, old);
        }
      }
    },
  },
  quaffStash: {
    id: 'quaffStash',
    name: 'Quaff from the stash',
    description: 'With the Smithy’s Quartermaster’s Cache: drink one potion straight from the party stash, as one turn. Allowed in a fight.',
    tags: [],
    cost: 100,
    parse: (raw) => (isIndex(raw.stashIndex) ? { id: 'quaffStash', stashIndex: raw.stashIndex, ...orderOf(raw) } : 'The stash index must be a whole number from 0'),
    validate: ({ state, actor }, { stashIndex }) => quaffStashReason(state, actor, stashIndex),
    execute: ({ state, actor, emit }, { stashIndex, order }) => {
      const piece = takeOutOfStash(state, stashIndex, 1);
      emitTaken(state, actor, piece, emit, howOf(actor, order), 'quaff');
      ITEMS_ACTIONS.use.execute({ state, actor: withPack(actor, [piece]), emit }, { id: 'use', index: 0 });
    },
  },
};

