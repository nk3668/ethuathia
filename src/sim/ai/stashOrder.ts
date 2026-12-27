/**
 * Stash orders (ETH-245, the Smithy's Quartermaster's Cache): the player has an adventurer put something in the party stash,
 * take something out, or wear a stash piece, without possessing them. Built beside the gear and give orders and in the
 * same way.
 *
 * - `orderStash` with `deposit`, `withdraw` or `equip`: the order sits on `AiPart.order` (so `orderGear cancel` takes it back)
 *   and the decision engine carries it out as the next action (`takeStashOrder`), ahead of the rules, as a turn.
 * - `queueDeposit` and `queueWithdraw`: do it at the next stairs, free of turns (`runStashPass`). The orders sit in
 *   `AiPart.stashOrders` until then; `unqueue` takes one back.
 * - A use order from the stash is `orderGear` with `order: 'use'` and `stash: true` (ETH-244); its look-up is `takeStashOrder` too.
 *
 * The item is named by its position and exact instance (`instanceFingerprint`, never in an event), and what is shown uses
 * `itemName` as the adventurer sees it, with no def id while its type is unknown (docs/ARCHITECTURE.md §11.6).
 */
import { isEquipSlot } from '../../content';
import type { EquipSlot } from '../../content';
import { validateAction } from '../actions';
import type { ActionRequest } from '../actions';
import type { CommandRecord } from '../commands';
import type { Emit } from '../events';
import { isHandable, oversizedStairsOrder, stashWithdrawalCap } from '../items/handover';
import { isInstanceTypeKnown } from '../items/identify';
import type { ItemInstance } from '../items/instance';
import { instanceFingerprint, inventoryOf } from '../items/inventory';
import { itemName, theName } from '../items/name';
import { stashItems, stashShare } from '../items/stash';
import type { ActorEntity, Entity, EntityId, RunState } from '../state';
import { partyMember, PLAYER_RULE } from './possession';
import type { AiPart, GearOrder, QueuedStashOrder } from './types';

/** What the player orders about the stash. `index` is the pack index for `deposit` and `queueDeposit`, the stash index for the others, the queue position for `unqueue`. */
export interface OrderStashCommand {
  type: 'orderStash';
  actor: EntityId;
  order: 'deposit' | 'withdraw' | 'equip' | 'queueDeposit' | 'queueWithdraw' | 'unqueue';
  index?: number;
  qty?: number;
  slot?: EquipSlot;
}

const ORDERS = ['deposit', 'withdraw', 'equip', 'queueDeposit', 'queueWithdraw', 'unqueue'] as const;
const KNOWN_FIELDS = new Set(['type', 'actor', 'order', 'index', 'qty', 'slot']);
/** At most this many stash moves wait for the next stairs, per adventurer. */
export const MAX_QUEUED_STASH = 8;

/** The order kinds that act on the stash: everything but the plain pack orders. */
export type StashGearOrder = Extract<GearOrder, { kind: 'stash' | 'unstash' | 'equipStash' }> | (Extract<GearOrder, { kind: 'use' }> & { stash: true });

export function isStashOrder(order: GearOrder): order is StashGearOrder {
  return order.kind === 'stash' || order.kind === 'unstash' || order.kind === 'equipStash' || (order.kind === 'use' && order.stash === true);
}

/** What the log needs of an order: the item as the adventurer sees it, with no def id while its type is unknown. */
function itemFields(state: RunState, actor: Entity, item: ItemInstance): { item?: string; name?: string } {
  return { ...(isInstanceTypeKnown(state, item) ? { item: item.def } : {}), name: itemName(state, item, actor) };
}

/** The index of the entry of `list` that is `order`'s exact item (at its old index, else wherever it sits now), or -1. `withQty` false matches a stack of any size. */
function find(list: readonly ItemInstance[], order: { fingerprint: string; index: number }, withQty: boolean): number {
  const at = (i: number) => list[i] !== undefined && instanceFingerprint(list[i] as ItemInstance, withQty) === order.fingerprint;
  return at(order.index) ? order.index : list.findIndex((_, i) => at(i));
}

const isIndex = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

export const STASH_ORDER_COMMANDS: CommandRecord<OrderStashCommand> = {
  orderStash: {
    type: 'orderStash',
    apply(state, raw, emit: Emit) {
      for (const key of Object.keys(raw)) if (!KNOWN_FIELDS.has(key)) return `Unknown field "${key}"`;
      const member = partyMember(state, raw);
      if (typeof member === 'string') return member;
      const actor = member as ActorEntity & { ai: AiPart };
      const name = actor.adventurer?.name ?? String(actor.id);
      if (actor.actor.hp <= 0) return `${name} is dead`;
      if (stashShare(state) === null) return 'The party has no stash';
      const order = ORDERS.find((o) => o === raw.order);
      if (order === undefined) return `The order must be one of ${ORDERS.join(', ')}`;

      if (order === 'unqueue') {
        const queue = actor.ai.stashOrders;
        const at = typeof raw.index === 'number' ? raw.index : -1;
        const queued = queue?.[at];
        if (queue === undefined || queued === undefined) return 'There is no such queued stash move';
        const rest = queue.filter((_, i) => i !== at);
        if (rest.length > 0) actor.ai.stashOrders = rest;
        else delete actor.ai.stashOrders;
        const found = (queued.kind === 'deposit' ? inventoryOf(actor) : stashItems(state))[find(queued.kind === 'deposit' ? inventoryOf(actor) : stashItems(state), queued, true)];
        emit({ type: 'stashOrdered', actor: actor.id, order: 'unqueue', ...(found === undefined ? {} : itemFields(state, actor, found)) });
        return null;
      }
      if (!isIndex(raw.index)) return order.endsWith('eposit') ? 'The pack index must be a whole number from 0' : 'The stash index must be a whole number from 0';
      const fromPack = order === 'deposit' || order === 'queueDeposit';
      const entry = (fromPack ? inventoryOf(actor) : stashItems(state))[raw.index];
      if (entry === undefined) return fromPack ? 'There is no such item in the pack' : 'There is no such item in the stash';
      const qty = raw.qty === undefined ? entry.qty : raw.qty;
      if (typeof qty !== 'number' || !Number.isSafeInteger(qty) || qty < 1 || qty > entry.qty) return `The count must be a whole number from 1 to ${entry.qty}`;
      const fingerprint = instanceFingerprint(entry);

      if (order === 'queueDeposit' || order === 'queueWithdraw') {
        if (order === 'queueDeposit' && !isHandable(entry)) return 'That kind of item can’t go in the stash (only gear and potions)';
        const cap = stashWithdrawalCap(state);
        if (order === 'queueWithdraw' && qty > cap) return oversizedStairsOrder(qty, cap);
        const queue = actor.ai.stashOrders ?? [];
        const kind = order === 'queueDeposit' ? 'deposit' : 'withdraw';
        if (queue.some((q) => q.kind === kind && q.fingerprint === fingerprint)) return 'That is already queued for the next stairs';
        if (queue.length >= MAX_QUEUED_STASH) return `At most ${MAX_QUEUED_STASH} stash moves can wait for the next stairs`;
        const queued: QueuedStashOrder = { kind, fingerprint, index: raw.index, qty };
        actor.ai.stashOrders = [...queue, queued];
        emit({ type: 'stashOrdered', actor: actor.id, order, qty, ...itemFields(state, actor, entry) });
        return null;
      }

      if (actor.ai.possessed === true) return `${name} is possessed: give the command yourself`;
      let request: ActionRequest;
      let stored: GearOrder;
      if (order === 'deposit') {
        request = { id: 'stash', index: raw.index, qty, order: true };
        stored = { kind: 'stash', fingerprint, index: raw.index, qty };
      } else if (order === 'withdraw') {
        request = { id: 'unstash', stashIndex: raw.index, qty, order: true };
        stored = { kind: 'unstash', fingerprint, index: raw.index, qty };
      } else {
        if (raw.slot !== undefined && !isEquipSlot(raw.slot)) return 'The slot must be an equipment slot';
        const slot = raw.slot as EquipSlot | undefined;
        request = { id: 'equipStash', stashIndex: raw.index, ...(slot === undefined ? {} : { slot }), order: true };
        stored = { kind: 'equipStash', fingerprint, index: raw.index, ...(slot === undefined ? {} : { slot }) };
      }
      const reason = validateAction(state, actor, request);
      if (reason !== null) return reason;
      const replaced = actor.ai.order !== undefined;
      actor.ai.order = stored;
      emit({ type: 'stashOrdered', actor: actor.id, order, qty, ...(replaced ? { replaced: true as const } : {}), ...itemFields(state, actor, entry) });
      return null;
    },
  },
};

/**
 * The decision engine's look at a stash order the player gave (ETH-245), reached from `takeGearOrder`: the order as the action to
 * take, traced as the player's, or `null`. An order that no longer holds (the item is gone, the stash is full, an enemy came into
 * sight) is dropped with a `stashOrderDropped` event, without spending the turn.
 */
export function takeStashOrder(state: RunState, actor: ActorEntity & { ai: AiPart }, order: StashGearOrder, emit: Emit): ActionRequest | null {
  const drop = (note: string): null => {
    emit({ type: 'stashOrderDropped', actor: actor.id, note });
    return null;
  };
  const fromPack = order.kind === 'stash';
  const list = fromPack ? inventoryOf(actor) : stashItems(state);
  const index = find(list, order, order.kind !== 'use');
  const entry = list[index];
  if (entry === undefined) return drop(fromPack ? 'the item is no longer in the pack' : 'the item is no longer in the stash');
  const name = itemName(state, entry, actor);
  let request: ActionRequest;
  let detail: string;
  switch (order.kind) {
    case 'stash':
      request = { id: 'stash', index, qty: order.qty, order: true };
      detail = `Your order: put ${theName(name)} in the party stash`;
      break;
    case 'unstash':
      request = { id: 'unstash', stashIndex: index, qty: order.qty, order: true };
      detail = `Your order: take ${theName(name)} from the stash`;
      break;
    case 'equipStash':
      request = { id: 'equipStash', stashIndex: index, ...(order.slot === undefined ? {} : { slot: order.slot }), order: true };
      detail = `Your order: put on ${theName(name)} from the stash`;
      break;
    case 'use':
      request = { id: 'quaffStash', stashIndex: index, order: true };
      detail = `Your order: use ${theName(name)} from the stash`;
      break;
  }
  const reason = validateAction(state, actor, request);
  if (reason !== null) return drop(reason);
  actor.ai.memory.intent = { rule: { ...PLAYER_RULE }, action: request.id, detail };
  emit({ type: 'ruleFired', actor: actor.id, rule: { ...PLAYER_RULE }, condition: 'player', action: request.id, detail });
  return request;
}

/** A pending stash order in words, for the pack view: "put the Shortbow in the stash". */
export function stashOrderText(state: RunState, actor: Entity, order: StashGearOrder): string {
  const list = order.kind === 'stash' ? inventoryOf(actor) : stashItems(state);
  const item = list[find(list, order, order.kind !== 'use')];
  const name = item === undefined ? 'an item' : theName(itemName(state, item, actor));
  switch (order.kind) {
    case 'stash':
      return `put ${name} in the stash`;
    case 'unstash':
      return `take ${name} from the stash`;
    case 'equipStash':
      return `put on ${name} from the stash`;
    case 'use':
      return `use ${name} from the stash`;
  }
}

/** A queued stash move, for a view: what, in words (as the adventurer sees the item). */
export function queuedStashText(state: RunState, actor: Entity, order: QueuedStashOrder): string {
  const list = order.kind === 'deposit' ? inventoryOf(actor) : stashItems(state);
  const item = list[find(list, order, true)];
  const verb = order.kind === 'deposit' ? 'stash' : 'take';
  if (item === undefined) return `${verb} (gone)`;
  return `${verb} ${order.qty === 1 ? '' : `${order.qty} × `}${itemName(state, item, actor)}`;
}
