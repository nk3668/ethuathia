/**
 * Gear orders (ETH-215, CLAUDE.md §5.2 and §5.4): the player puts gear on or takes it off for an adventurer
 * without possessing them. `orderGear` checks the order the way the `equip` / `unequip` actions do and stores
 * it on the adventurer's `AiPart`; the decision engine carries it out as their next action, ahead of their rules
 * (`takeGearOrder`), at the normal cost of a turn. Gear put on, and gear taken off, is marked `chosen` so the AI's
 * auto-equip leaves it alone (`evaluateUpgrade`); `keep` and `release` change that mark, free of cost.
 *
 * It uses only what the player can see: names come from `itemName` as the adventurer sees them, and an item whose
 * type is still unknown is named by its appearance and carries no def id in the event (docs/ARCHITECTURE.md §11.6).
 */
import { EQUIP_SLOTS, isEquipSlot } from '../../content';
import type { EquipSlot } from '../../content';
import { validateAction } from '../actions';
import type { ActionRequest } from '../actions';
import type { CommandRecord } from '../commands';
import type { Emit } from '../events';
import { equippedIn } from '../items/equipment';
import { isInstanceTypeKnown } from '../items/identify';
import type { ItemInstance } from '../items/instance';
import { instanceFingerprint, inventoryOf } from '../items/inventory';
import { itemName, theName } from '../items/name';
import { stashItems, stashShare } from '../items/stash';
import type { ActorEntity, Entity, EntityId, RunState } from '../state';
import { partyMember, PLAYER_RULE } from './possession';
import { isStashOrder, takeStashOrder } from './stashOrder';
import { orderThrow, takeThrowOrder } from './throwOrder';
import type { AiPart, GearOrder } from './types';

/**
 * Orders `actor` to put on the pack item at `index` (`slot` if given), or to take off what is worn in `slot`
 * (`equip` / `unequip`); `cancel` drops the pending order. `keep` (with `keep: false` for "let the AI undo it once
 * something strictly better turns up") and `release` ("let the AI decide") change a gear order's mark on the item
 * worn in `slot`, or at pack `index`; they cost no turn.
 */
export interface OrderGearCommand {
  type: 'orderGear';
  actor: EntityId;
  order: 'equip' | 'unequip' | 'use' | 'throw' | 'cancel' | 'keep' | 'release';
  index?: number;
  slot?: EquipSlot;
  keep?: boolean;
  /** With `use`: `index` is a stash entry, not a pack entry (ETH-245). */
  stash?: boolean;
  /** With `throw` (ETH-246): the enemy to throw at, picked on the map; left out, the nearest one in sight on the turn (held until there is one). */
  target?: EntityId;
}

const ORDERS = ['equip', 'unequip', 'use', 'throw', 'cancel', 'keep', 'release'] as const;
const KNOWN_FIELDS = new Set(['type', 'actor', 'order', 'index', 'slot', 'keep', 'stash', 'target']);

/** What the log needs of an order: the item as the adventurer sees it, with no def id while its type is unknown. */
function itemFields(state: RunState, actor: Entity, item: ItemInstance): { item?: string; name?: string } {
  return { ...(isInstanceTypeKnown(state, item) ? { item: item.def } : {}), name: itemName(state, item, actor) };
}

/** The item a `keep` or `release` names: the one worn in `slot`, else the pack entry at `index`. */
function markedItem(actor: ActorEntity, raw: Readonly<Record<string, unknown>>): ItemInstance | string {
  if (raw.slot !== undefined) {
    if (!isEquipSlot(raw.slot)) return `The slot must be one of ${EQUIP_SLOTS.join(', ')}`;
    return equippedIn(actor, raw.slot) ?? 'Nothing is worn there';
  }
  return typeof raw.index === 'number' ? (inventoryOf(actor)[raw.index] ?? 'There is no such item in the pack') : 'Name a slot or a pack index';
}

export const GEAR_ORDER_COMMANDS: CommandRecord<OrderGearCommand> = {
  orderGear: {
    type: 'orderGear',
    apply(state, raw, emit: Emit) {
      for (const key of Object.keys(raw)) if (!KNOWN_FIELDS.has(key)) return `Unknown field "${key}"`;
      const member = partyMember(state, raw);
      if (typeof member === 'string') return member;
      const name = member.adventurer?.name ?? String(member.id);
      const actor = member as ActorEntity & { ai: AiPart };
      if (actor.actor.hp <= 0) return `${name} is dead`;
      const order = ORDERS.find((o) => o === raw.order);
      if (order === undefined) return `The order must be one of ${ORDERS.join(', ')}`;

      if (order === 'cancel') {
        if (actor.ai.order === undefined) return `${name} has no order to cancel`;
        delete actor.ai.order;
        emit({ type: 'gearOrdered', actor: actor.id, order: 'cancel' });
        return null;
      }
      if (order === 'keep' || order === 'release') {
        const item = markedItem(actor, raw);
        if (typeof item === 'string') return item;
        if (item.chosen === undefined) return 'That item has no gear order to change';
        if (order === 'release') delete item.chosen;
        else item.chosen = raw.keep === false ? 'free' : 'keep';
        const shown = order === 'release' ? 'release' : item.chosen === 'free' ? 'free' : 'keep';
        emit({ type: 'gearOrdered', actor: actor.id, order: shown, ...itemFields(state, actor, item) });
        return null;
      }

      if (actor.ai.possessed === true) return `${name} is possessed: give the command yourself`;
      if (order === 'throw') return orderThrow(state, actor, raw, emit);
      let request: ActionRequest;
      let stored: GearOrder;
      let shown: ItemInstance | undefined;
      if (order === 'use') {
        if (typeof raw.index !== 'number' || !Number.isSafeInteger(raw.index) || raw.index < 0) return 'The pack index must be a whole number from 0';
        // From the party stash (ETH-245) or from the pack: either way the order matches its stack whatever its size,
        // so one used or merged in meanwhile doesn't drop it.
        const fromStash = raw.stash === true;
        if (fromStash && stashShare(state) === null) return 'The party has no stash';
        shown = (fromStash ? stashItems(state) : inventoryOf(actor))[raw.index];
        request = fromStash ? { id: 'quaffStash', stashIndex: raw.index, order: true } : { id: 'use', index: raw.index, order: true };
        stored = { kind: 'use', fingerprint: shown === undefined ? '' : instanceFingerprint(shown, false), index: raw.index, ...(fromStash ? { stash: true as const } : {}) };
      } else if (order === 'equip') {
        if (typeof raw.index !== 'number' || !Number.isSafeInteger(raw.index) || raw.index < 0) return 'The pack index must be a whole number from 0';
        if (raw.slot !== undefined && !isEquipSlot(raw.slot)) return `The slot must be one of ${EQUIP_SLOTS.join(', ')}`;
        shown = inventoryOf(actor)[raw.index];
        request = { id: 'equip', index: raw.index, ...(raw.slot === undefined ? {} : { slot: raw.slot }), order: true };
        stored = { kind: 'equip', fingerprint: shown === undefined ? '' : instanceFingerprint(shown), index: raw.index, ...(raw.slot === undefined ? {} : { slot: raw.slot }) };
      } else {
        if (!isEquipSlot(raw.slot)) return `The slot must be one of ${EQUIP_SLOTS.join(', ')}`;
        shown = equippedIn(actor, raw.slot) ?? undefined;
        request = { id: 'unequip', slot: raw.slot, order: true };
        stored = { kind: 'unequip', slot: raw.slot };
      }
      const reason = validateAction(state, actor, request);
      if (reason !== null || shown === undefined) return reason ?? 'There is no such item';
      const replaced = actor.ai.order !== undefined;
      actor.ai.order = stored;
      emit({ type: 'gearOrdered', actor: actor.id, order, ...(replaced ? { replaced: true as const } : {}), ...itemFields(state, actor, shown) });
      return null;
    },
  },
};

/**
 * The decision engine's first look at a party member's turn (ETH-215): the pending gear order as the action to
 * take, traced as the player's, or `null`. An order that no longer holds (the item is gone, the slot has since been
 * cursed) is dropped with a `gearOrderDropped` event, without spending the turn, and the engine decides as usual.
 */
export function takeGearOrder(state: RunState, actor: ActorEntity & { ai: AiPart }, emit: Emit): ActionRequest | null {
  const order = actor.ai.order;
  if (order === undefined) return null;
  // A throw order may be held, so it clears itself (ETH-246).
  if (order.kind === 'throw') return takeThrowOrder(state, actor, order, emit);
  delete actor.ai.order;
  if (isStashOrder(order)) return takeStashOrder(state, actor, order, emit);
  let request: ActionRequest;
  let detail: string;
  if (order.kind === 'use') {
    const pack = inventoryOf(actor);
    const at = (i: number) => pack[i] !== undefined && instanceFingerprint(pack[i] as ItemInstance, false) === order.fingerprint;
    const index = at(order.index) ? order.index : pack.findIndex((_, i) => at(i));
    const entry = pack[index];
    if (entry === undefined) return dropped(actor, emit, 'the item is no longer in the pack');
    request = { id: 'use', index, order: true };
    detail = `Your order: use ${theName(itemName(state, entry, actor))}`;
  } else if (order.kind === 'equip') {
    const pack = inventoryOf(actor);
    // The exact instance the player picked, never another of the same def (it may differ in enchantment, curse or blessing).
    const at = (i: number) => pack[i] !== undefined && instanceFingerprint(pack[i] as ItemInstance) === order.fingerprint;
    const index = at(order.index) ? order.index : pack.findIndex((_, i) => at(i));
    const entry = pack[index];
    if (entry === undefined) return dropped(actor, emit, 'the item is no longer in the pack');
    request = { id: 'equip', index, ...(order.slot === undefined ? {} : { slot: order.slot }), order: true };
    detail = `Your order: put on ${theName(itemName(state, entry, actor))}`;
  } else {
    const worn = equippedIn(actor, order.slot);
    if (worn === null) return dropped(actor, emit, 'nothing is worn there any more');
    request = { id: 'unequip', slot: order.slot, order: true };
    detail = `Your order: take off ${theName(itemName(state, worn, actor))}`;
  }
  const reason = validateAction(state, actor, request);
  if (reason !== null) return dropped(actor, emit, reason);
  actor.ai.memory.intent = { rule: { ...PLAYER_RULE }, action: request.id, detail };
  emit({ type: 'ruleFired', actor: actor.id, rule: { ...PLAYER_RULE }, condition: 'player', action: request.id, detail });
  return request;
}

function dropped(actor: ActorEntity, emit: Emit, note: string): null {
  emit({ type: 'gearOrderDropped', actor: actor.id, note });
  return null;
}
