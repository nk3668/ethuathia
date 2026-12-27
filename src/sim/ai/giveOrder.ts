/**
 * Give orders (ETH-216, the Smithy's Bucket Brigade): the player has an adventurer hand a gear piece or potion to an
 * ally without possessing them. Built beside the gear orders (`gearOrder.ts`) and in the same way.
 *
 * - `giveItem`: hand it over now, as a turn. The order sits on `AiPart.give`; the decision engine carries it out
 *   as the next action (`takeGiveOrder`), refusing with a reason if the ally is no longer next to the giver.
 * - `queueGive`: hand it over at the next stairs, free of turns and adjacency (`runFloorSwap`). The order sits in
 *   `AiPart.gives` until then; `unqueueGive` takes it back.
 *
 * The item is named by its position and exact instance (`instanceFingerprint`), so it is never confused with
 * another of the same def, and what is shown uses `itemName` as the giver sees it, with no def id while its type is
 * unknown (docs/ARCHITECTURE.md §11.6).
 */
import { validateAction } from '../actions';
import type { ActionRequest } from '../actions';
import type { CommandRecord } from '../commands';
import type { Emit } from '../events';
import { fallenGiveParticipants, giveReason, handoverCap, isHandable, oversizedStairsOrder, queuedIndex } from '../items/handover';
import type { QueuedGive } from '../items/handover';
import { isInstanceTypeKnown } from '../items/identify';
import type { ItemInstance } from '../items/instance';
import { instanceFingerprint, inventoryOf } from '../items/inventory';
import { itemName, theName } from '../items/name';
import type { ActorEntity, Entity, EntityId, RunState } from '../state';
import { partyMember, PLAYER_RULE } from './possession';
import type { AiPart } from './types';

/**
 * `giveItem` hands pack entry `index` (`qty` of it, all if left out) to the adjacent ally `to` as the adventurer's next
 * action; `queueGive` queues it for the next stairs; `unqueueGive` takes the queued give at position `index` back;
 * `cancelGive` drops the pending `giveItem`.
 */
interface GiveOrderBase {
  actor: EntityId;
  index?: number;
  to?: EntityId;
  qty?: number;
}
export type GiveOrderCommand =
  | ({ type: 'giveItem' } & GiveOrderBase)
  | ({ type: 'queueGive' } & GiveOrderBase)
  | ({ type: 'unqueueGive' } & GiveOrderBase)
  | ({ type: 'cancelGive' } & GiveOrderBase);

const KNOWN_FIELDS = new Set(['type', 'actor', 'index', 'to', 'qty']);
/** At most this many gives wait for the next stairs, per adventurer. */
export const MAX_QUEUED_GIVES = 8;

/** What the log needs of an item: as the giver sees it, with no def id while its type is unknown. */
function itemFields(state: RunState, giver: Entity, item: ItemInstance): { item?: string; name?: string } {
  return { ...(isInstanceTypeKnown(state, item) ? { item: item.def } : {}), name: itemName(state, item, giver) };
}

type Parsed = { giver: ActorEntity & { ai: AiPart }; index: number; to: Entity; qty: number; item: ItemInstance; cap: number } | string;

/** Checks the fields every giving order shares, with the checks that don't depend on where the ally stands. */
function parse(state: RunState, raw: Readonly<Record<string, unknown>>): Parsed {
  for (const key of Object.keys(raw)) if (!KNOWN_FIELDS.has(key)) return `Unknown field "${key}"`;
  const member = partyMember(state, raw);
  if (typeof member === 'string') return member;
  const giver = member as ActorEntity & { ai: AiPart };
  const name = giver.adventurer?.name ?? String(giver.id);
  if (giver.actor.hp <= 0) return `${name} is dead`;
  const cap = handoverCap(state);
  if (cap === null) return 'The party has no way to hand items over';
  if (typeof raw.index !== 'number' || !Number.isSafeInteger(raw.index) || raw.index < 0) return 'The pack index must be a whole number from 0';
  const item = inventoryOf(giver)[raw.index];
  if (item === undefined) return 'There is no such item in the pack';
  if (!isHandable(item)) return 'That kind of item can’t be handed over yet (only gear and potions)';
  const to = typeof raw.to === 'number' ? state.entities[raw.to] : undefined;
  if (to === undefined || to.adventurer === undefined || !state.party.includes(to.id)) return 'Name a party member to hand it to';
  if (to.id === giver.id) return 'An adventurer can’t hand an item to themselves';
  const qty = raw.qty === undefined ? item.qty : raw.qty;
  if (typeof qty !== 'number' || !Number.isSafeInteger(qty) || qty < 1 || qty > item.qty) return `The count must be a whole number from 1 to ${item.qty}`;
  return { giver, index: raw.index, to, qty, item, cap };
}

export const GIVE_ORDER_COMMANDS: CommandRecord<GiveOrderCommand> = {
  giveItem: {
    type: 'giveItem',
    apply(state, raw, emit: Emit) {
      const p = parse(state, raw);
      if (typeof p === 'string') return p;
      if (p.giver.ai.possessed === true) return `${p.giver.adventurer?.name ?? 'They'} is possessed: give the command yourself`;
      const request: ActionRequest = { id: 'give', index: p.index, to: p.to.id, qty: p.qty, order: true };
      const reason = validateAction(state, p.giver, request);
      if (reason !== null) return reason;
      p.giver.ai.give = { fingerprint: instanceFingerprint(p.item), index: p.index, to: p.to.id, qty: p.qty };
      emit({ type: 'giveOrdered', actor: p.giver.id, to: p.to.id, order: 'now', qty: p.qty, ...itemFields(state, p.giver, p.item) });
      return null;
    },
  },
  cancelGive: {
    type: 'cancelGive',
    apply(state, raw, emit: Emit) {
      const member = partyMember(state, raw);
      if (typeof member === 'string') return member;
      const give = member.ai.give;
      if (give === undefined) return `${member.adventurer?.name ?? 'They'} has no hand-over to cancel`;
      delete member.ai.give;
      emit({ type: 'giveOrdered', actor: member.id, to: give.to, order: 'cancel' });
      return null;
    },
  },
  queueGive: {
    type: 'queueGive',
    apply(state, raw, emit: Emit) {
      const p = parse(state, raw);
      if (typeof p === 'string') return p;
      if (p.qty > p.cap) return oversizedStairsOrder(p.qty, p.cap);
      const queue = p.giver.ai.gives ?? [];
      const fingerprint = instanceFingerprint(p.item);
      if (queue.some((g) => g.fingerprint === fingerprint && g.to === p.to.id)) return 'That is already queued for the next stairs';
      if (queue.length >= MAX_QUEUED_GIVES) return `At most ${MAX_QUEUED_GIVES} gives can wait for the next stairs`;
      p.giver.ai.gives = [...queue, { fingerprint, index: p.index, to: p.to.id, qty: p.qty }];
      emit({ type: 'giveOrdered', actor: p.giver.id, to: p.to.id, order: 'queue', qty: p.qty, ...itemFields(state, p.giver, p.item) });
      return null;
    },
  },
  unqueueGive: {
    type: 'unqueueGive',
    apply(state, raw, emit: Emit) {
      for (const key of Object.keys(raw)) if (!KNOWN_FIELDS.has(key)) return `Unknown field "${key}"`;
      const member = partyMember(state, raw);
      if (typeof member === 'string') return member;
      const queue = member.ai.gives;
      const at = typeof raw.index === 'number' ? raw.index : -1;
      const give = queue?.[at];
      if (queue === undefined || give === undefined) return 'There is no such queued give';
      const rest = queue.filter((_, i) => i !== at);
      if (rest.length > 0) member.ai.gives = rest;
      else delete member.ai.gives;
      const pack = inventoryOf(member);
      const found = pack[queuedIndex(member, give)];
      emit({ type: 'giveOrdered', actor: member.id, to: give.to, order: 'unqueue', ...(found === undefined ? {} : itemFields(state, member, found)) });
      return null;
    },
  },
};

/**
 * The decision engine's look at a party member's pending hand-over (ETH-216), after any gear order: the `give` as the
 * action to take, traced as the player's, or `null`. An order that no longer holds (the item is gone, the ally has
 * moved off, died or is full) is dropped with a `giveDropped` event, without spending the turn.
 */
export function takeGiveOrder(state: RunState, actor: ActorEntity & { ai: AiPart }, emit: Emit): ActionRequest | null {
  const order = actor.ai.give;
  if (order === undefined) return null;
  delete actor.ai.give;
  const drop = (note: string): null => {
    emit({ type: 'giveDropped', actor: actor.id, note });
    return null;
  };
  const index = queuedIndex(actor, order);
  const entry = inventoryOf(actor)[index];
  if (entry === undefined) return drop('the item is no longer in the pack');
  const request: ActionRequest = { id: 'give', index, to: order.to, qty: order.qty, order: true };
  const reason = giveReason(state, actor, state.entities[order.to], index, order.qty, true);
  if (reason !== null) return drop(reason);
  const to = state.entities[order.to];
  const what = order.qty === 1 ? theName(itemName(state, entry, actor)) : `${order.qty} × ${itemName(state, entry, actor)}`;
  const detail = `Your order: hand ${what} to ${to?.adventurer?.name ?? 'an ally'}`;
  actor.ai.memory.intent = { rule: { ...PLAYER_RULE }, action: request.id, detail };
  emit({ type: 'ruleFired', actor: actor.id, rule: { ...PLAYER_RULE }, condition: 'player', action: request.id, detail });
  return request;
}

/** A queued give, for a view: what and to whom, in words (as the giver sees the item). */
export function queuedGiveText(state: RunState, giver: Entity, give: QueuedGive): string {
  const item = inventoryOf(giver)[queuedIndex(giver, give)];
  const to = state.entities[give.to]?.adventurer?.name ?? 'an ally';
  const text = item === undefined ? `(gone) to ${to}` : `${give.qty === 1 ? '' : `${give.qty} × `}${itemName(state, item, giver)} to ${to}`;
  const fallen = fallenGiveParticipants(state, giver, give);
  return fallen.length === 0 ? text : `${text} — ${fallen.join(' and ')} ${fallen.length === 1 ? 'has' : 'have'} fallen. This transfer will cancel at the next stairs unless ${fallen.length === 1 ? 'they revive' : 'both revive'}.`;
}
