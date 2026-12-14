/**
 * Handing items between adventurers' packs (ETH-216, the Smithy's Bucket Brigade). Packs and carry limits stay
 * separate; with the node owned (`RunConfig.handover`, the swap cap) an item moves two ways:
 *
 * - **The floor-change swap** (`runFloorSwap`): once the whole living party has arrived on a new floor, items move
 *   between packs with no adjacency and no turn. The player's queued gives go first, then the AI's clear-need gear
 *   moves, then its overload surplus. Each adventurer takes at most the cap in items per swap (`handoverCap`).
 * - **The adjacent hand-over**: the `give` request, a full turn, to an adjacent living ally. It never counts
 *   against the swap cap. The baseline's `act.hand_over_gear` and `act.hand_over_surplus` use it.
 *
 * Only gear and potions move. Every choice reads what the party knows: `upgradeSlot` compares known stats,
 * `lowestValueIndex` the same value the drop rule uses, and names come from `itemName` as the carrier sees them
 * (docs/ARCHITECTURE.md §11.6). A handed item loses the player's `chosen` mark (ETH-215) and the AI never hands
 * away a kept one. Nothing here draws a random number, except that a part of a mixed stack, which only a player
 * can give, is drawn from the seeded loot stream like a drop.
 */
import type { Pos } from '../../core';
import { isGearDef } from './identify';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { isInstanceTypeKnown } from './identify';
import { instanceFingerprint, inventoryOf, addToInventory, carryLimit, carryWeight, isOverloaded, lowestValueIndex, takeFromInventory } from './inventory';
import { nameField, itemName } from './name';
import { upgradeSlot } from './equipment';
import { trainingShortfall } from './training';
import { defineRuleAction, noParams } from '../ai/types';
import type { AiCtx, Resolved, RuleActionDef } from '../ai/types';
import { visibleThreats } from '../combat/threat';
import type { Emit } from '../events';
import type { ActorEntity, Entity, EntityId, RunState } from '../state';

/** How many items each adventurer may take in one floor-change swap, with the node owned and no ranked bonus. */
export const HANDOVER_SWAP_CAP = 2;

/** The swap cap, or `null` when the run doesn't have the node. */
export function handoverCap(state: RunState): number | null {
  const cap = state.config.handover;
  return typeof cap === 'number' ? cap : null;
}

/** The withdrawal allowance also applies when a run has the stash by itself. */
export function stashWithdrawalCap(state: RunState): number {
  return handoverCap(state) ?? HANDOVER_SWAP_CAP;
}

export function oversizedStairsOrder(qty: number, cap: number): string {
  return `The order asks for ${qty} items, but each adventurer can receive at most ${cap} per stairs. Queue a smaller quantity.`;
}

/** Only gear and potions move for now. */
export function isHandable(item: ItemInstance): boolean {
  return isGearDef(item.def) || itemDef(item).category === 'potion';
}

const chebyshev = (a: Pos, b: Pos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** The living party adventurers other than `giver`, in party order. */
export function allies(state: RunState, giver: Entity): ActorEntity[] {
  return state.party.flatMap((id) => {
    const e = state.entities[id];
    return id !== giver.id && e?.actor !== undefined && e.actor.hp > 0 && e.adventurer !== undefined ? [e as ActorEntity] : [];
  });
}

/** True if `target` can carry `qty` more of `item` without being overloaded. */
function hasRoom(state: RunState, target: Entity, item: ItemInstance, qty: number): boolean {
  return carryWeight(state, target) + itemDef(item).weight * qty <= carryLimit(state, target);
}

/**
 * Why `giver` can't hand `qty` of the pack entry at `index` to `target`, or `null` if it can. `adjacent` is
 * true for the hand-over (the ally must be next to the giver), false for the floor-change swap.
 */
export function giveReason(state: RunState, giver: Entity, target: Entity | undefined, index: number, qty: number, adjacent: boolean): string | null {
  if (handoverCap(state) === null) return 'The party has no way to hand items over';
  if (target === undefined || target.actor === undefined || target.adventurer === undefined || !state.party.includes(target.id)) return 'That is not a party member';
  const to = target.adventurer.name;
  if (target.id === giver.id) return 'An adventurer can’t hand an item to themselves';
  if (target.actor.hp <= 0) return `${to} is dead`;
  if (target.floor !== giver.floor) return `${to} is on another floor`;
  if (adjacent && chebyshev(target.pos, giver.pos) > 1) return `${to} is not next to ${giver.adventurer?.name ?? 'them'}`;
  const entry = inventoryOf(giver)[index];
  if (entry === undefined) return 'There is no such item in the pack';
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > entry.qty) return `There are only ${entry.qty} to hand over`;
  if (!isHandable(entry)) return 'That kind of item can’t be handed over yet (only gear and potions)';
  if (!hasRoom(state, target, entry, qty)) return `${to} can’t carry that: ${carryWeight(state, target)} of ${carryLimit(state, target)}`;
  return null;
}

/** How a transfer came about, for the log. */
export interface GiveHow {
  how: 'hand' | 'swap';
  by: 'ai' | 'order';
  /** The reason the AI gave it, from what the party knows. */
  why?: string;
}

/** Moves `qty` of the pack entry at `index` from `giver` to `target` and says so. The caller has checked `giveReason`. */
export function transferItem(state: RunState, giver: Entity, target: Entity, index: number, qty: number, emit: Emit, how: GiveHow): void {
  const taken = takeFromInventory(giver, index, qty, state);
  // The player's mark is about this adventurer's pack; the receiver's AI judges it fresh (ETH-215).
  delete taken.chosen;
  const typeKnown = isInstanceTypeKnown(state, taken);
  addToInventory(target, taken);
  emit({
    type: 'itemGiven',
    actor: giver.id,
    to: target.id,
    item: taken.def,
    ...nameField(state, taken, giver),
    ...(typeKnown ? {} : { identified: false as const }),
    qty: taken.qty,
    how: how.how,
    by: how.by,
    ...(how.why === undefined ? {} : { why: how.why }),
    floor: giver.floor,
    pos: { x: giver.pos.x, y: giver.pos.y },
  });
}

const nameOf = (e: Entity): string => e.adventurer?.name ?? String(e.id);

// ---------------------------------------------------------------------------------------------
// What the AI hands over

/** A move the AI has chosen: pack `index` of the giver, `qty`, to `target`. */
export interface Move {
  index: number;
  qty: number;
  target: ActorEntity;
  why: string;
}

/**
 * The first clear-need move for `giver`: a gear piece it doesn't use that an ally gets a clear upgrade from. Never
 * a kept item, kit gear or a known-cursed one (`upgradeSlot` is null for those). `candidates` are the allies that may
 * take it (the swap: any with cap left; the hand-over: the adjacent ones); `claimed` holds the `ally:slot` pairs
 * already promised this pass, so two helmets don't go to one head.
 */
export function gearNeedMove(state: RunState, giver: Entity, candidates: readonly ActorEntity[], from: number, claimed: ReadonlySet<string>, room: (a: ActorEntity, item: ItemInstance) => boolean): Move | null {
  const pack = inventoryOf(giver);
  for (let index = from; index < pack.length; index++) {
    const item = pack[index] as ItemInstance;
    if (!isGearDef(item.def) || item.chosen === 'keep' || item.kit === true || item.qty !== 1) continue;
    if (upgradeSlot(state, giver, item) !== null) continue;
    for (const target of candidates) {
      const slot = upgradeSlot(state, target, item);
      if (slot === null || claimed.has(`${target.id}:${slot}`) || !room(target, item)) continue;
      const short = trainingShortfall(giver, item);
      return { index, qty: 1, target, why: `a clear upgrade for ${nameOf(target)}${short === null ? '' : `, and ${nameOf(giver)} is ${short}`}` };
    }
  }
  return null;
}

/**
 * The overload move for `giver`: the entry the drop rule would drop first, if it is gear or a potion, goes to the
 * ally with the most room (`candidates`, party order on a tie) that can take all of what must go. Never splits a
 * mixed stack, and never a kept item (`lowestValueIndex` only picks one when nothing else is left, which is skipped).
 */
export function surplusMove(state: RunState, giver: Entity, candidates: readonly ActorEntity[], room: (a: ActorEntity, item: ItemInstance, qty: number) => boolean): Move | null {
  if (!isOverloaded(state, giver)) return null;
  const index = lowestValueIndex(state, giver);
  if (index === null) return null;
  const entry = inventoryOf(giver)[index] as ItemInstance;
  if (!isHandable(entry) || entry.chosen === 'keep') return null;
  const def = itemDef(entry);
  const excess = carryWeight(state, giver) - carryLimit(state, giver);
  const qty = Math.max(1, Math.min(entry.qty, Math.ceil(excess / Math.max(1, def.weight))));
  if (entry.mix !== undefined && qty < entry.qty) return null;
  let best: ActorEntity | null = null;
  let bestFree = -1;
  for (const target of candidates) {
    if (!room(target, entry, qty)) continue;
    const free = carryLimit(state, target) - carryWeight(state, target);
    if (free > bestFree) {
      best = target;
      bestFree = free;
    }
  }
  if (best === null) return null;
  return { index, qty, target: best, why: `instead of dropping it (carrying ${carryWeight(state, giver)} of ${carryLimit(state, giver)})` };
}

const adjacentTo = (giver: Entity) => (a: ActorEntity) => chebyshev(a.pos, giver.pos) <= 1 && a.floor === giver.floor;

/** The item a rule would hand over, as the carrier names it. */
function detailOf(state: RunState, giver: Entity, move: Move): string {
  const entry = inventoryOf(giver)[move.index] as ItemInstance;
  const what = move.qty === 1 ? `the ${itemName(state, entry, giver)}` : `${move.qty} × ${itemName(state, entry, giver)}`;
  return `handing ${what} to ${nameOf(move.target)}, ${move.why}`;
}

/** Clear need, adjacent: hand a gear piece to an ally next to the carrier who gets a clear upgrade from it, while calm. */
export const ACT_HAND_OVER_GEAR = defineRuleAction({
  id: 'act.hand_over_gear',
  name: 'Hand gear to an ally',
  description:
    'With the Smithy’s Bucket Brigade: while no enemy is in sight, hand a piece of gear the adventurer has no use for to an adjacent ally who gets a clear upgrade from it (a trained wearer, a better fit for their Range pick). It takes a turn. Never gear the player chose to keep, kit gear or a known-cursed piece. The ally puts it on at their next turn.',
  parse: noParams,
  resolve(ctx: AiCtx): Resolved | null {
    const { state, actor } = ctx;
    if (handoverCap(state) === null || actor.actor.faction !== 'party' || visibleThreats(state, actor).length > 0) return null;
    const near = allies(state, actor).filter(adjacentTo(actor));
    if (near.length === 0) return null;
    const move = gearNeedMove(state, actor, near, 0, new Set(), (a, item) => hasRoom(state, a, item, 1));
    return move === null ? null : { request: { id: 'give', index: move.index, to: move.target.id, qty: move.qty }, detail: detailOf(state, actor, move) };
  },
  describe: () => 'hand spare gear to an ally who can use it',
});

/** Overload, adjacent: hand what the drop rule would drop to an adjacent ally with room, before dropping it. */
export const ACT_HAND_OVER_SURPLUS = defineRuleAction({
  id: 'act.hand_over_surplus',
  name: 'Hand the surplus to an ally',
  description:
    'With the Smithy’s Bucket Brigade, while overloaded: hand the least valuable thing carried (if it is gear or a potion) to an adjacent ally who has room for it, before salvaging or dropping it. It takes a turn. With nobody adjacent and with room, the usual salvage and drop follow.',
  parse: noParams,
  resolve(ctx: AiCtx): Resolved | null {
    const { state, actor } = ctx;
    if (handoverCap(state) === null || actor.actor.faction !== 'party') return null;
    const near = allies(state, actor).filter(adjacentTo(actor));
    const move = surplusMove(state, actor, near, (a, item, qty) => hasRoom(state, a, item, qty));
    return move === null ? null : { request: { id: 'give', index: move.index, to: move.target.id, qty: move.qty }, detail: detailOf(state, actor, move) };
  },
  describe: () => 'hand the surplus to an adjacent ally',
});

/** The rule actions this file registers (with the items domain's). */
export const HANDOVER_RULE_ACTIONS: readonly RuleActionDef[] = [ACT_HAND_OVER_GEAR, ACT_HAND_OVER_SURPLUS];

// ---------------------------------------------------------------------------------------------
// The floor-change swap

/** A gear piece or potion the player queued to hand over at the next stairs (`AiPart.gives`). */
export interface QueuedGive {
  fingerprint: string;
  index: number;
  to: EntityId;
  qty: number;
}

/** The pack index of the entry matching `give` (at its old index, else wherever it sits now), or -1. */
export function queuedIndex(giver: Entity, give: Pick<QueuedGive, 'fingerprint' | 'index'>): number {
  return orderIndex(inventoryOf(giver), give);
}

export type StackOrder = Pick<QueuedGive, 'qty' | 'fingerprint' | 'index'>;

/** Every stairs order pointing into `actor`'s pack (gives and stash deposits). */
export function packStairsOrders(actor: Entity): StackOrder[] {
  return [
    ...(actor.ai?.gives ?? []),
    ...(actor.ai?.stashOrders?.filter((order) => order.kind === 'deposit') ?? []),
  ];
}

/** Match the original stack even if other items have shifted its index. */
export function orderIndex(list: readonly ItemInstance[], order: Pick<StackOrder, 'fingerprint' | 'index'>): number {
  const at = (i: number) => list[i] !== undefined && instanceFingerprint(list[i] as ItemInstance) === order.fingerprint;
  return at(order.index) ? order.index : list.findIndex((_, i) => at(i));
}

export interface QueuedStackTransfer {
  source: readonly ItemInstance[];
  index: number;
  qty: number;
  sourceOrders: readonly StackOrder[];
  dest: readonly ItemInstance[];
  destOrders: readonly StackOrder[];
  current?: StackOrder;
  move: () => void;
}

/**
 * `takeFromList` and `addToStacks` mutate partial and merged stacks in place. Keep every stairs order already
 * pointing at either stack attached to the updated instance, including after a mixed draw or merge.
 */
export function moveQueuedCopies({
  source,
  index,
  qty,
  sourceOrders,
  dest,
  destOrders,
  current,
  move,
}: QueuedStackTransfer): void {
  const stack = source[index] as ItemInstance;
  const left = stack.qty - qty;
  const sourceWaiting =
    left > 0 ? sourceOrders.filter((order) => order !== current && order.qty <= left && orderIndex(source, order) === index) : [];
  const destWaiting: { order: StackOrder; stack: ItemInstance }[] = [];
  for (const order of destOrders) {
    if (order === current) continue;
    const at = orderIndex(dest, order);
    if (at >= 0) destWaiting.push({ order, stack: dest[at] as ItemInstance });
  }
  move();
  if (sourceWaiting.length > 0) {
    const fingerprint = instanceFingerprint(stack);
    for (const order of sourceWaiting) order.fingerprint = fingerprint;
  }
  for (const entry of destWaiting) entry.order.fingerprint = instanceFingerprint(entry.stack);
}

/**
 * The floor-change swap. Call it after a party member arrives by the stairs: it does nothing unless the node is
 * owned and every living member is now on `floor`. Costs no turn and draws no random number (a queued give of
 * part of a mixed stack aside). Returns how many items each adventurer took, which the stash pass (ETH-245) counts its withdrawals into.
 */
export function runFloorSwap(state: RunState, floor: string, emit: Emit): Map<EntityId, number> {
  const taken = new Map<EntityId, number>();
  const cap = handoverCap(state);
  if (cap === null) return taken;
  const members = state.party.flatMap((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && e.adventurer !== undefined ? [e as ActorEntity] : [];
  });
  if (members.length === 0 || members.some((m) => m.floor !== floor)) return taken;
  // Fallen participants may revive until the party completes its next stairs transfer.
  for (const id of state.party) {
    const giver = state.entities[id];
    const queue = giver?.ai?.gives;
    if (giver?.ai === undefined || queue === undefined) continue;
    const keep = queue.filter((give) => {
      const fallen = fallenGiveParticipants(state, giver, give);
      if (fallen.length === 0) return true;
      emit({ type: 'giveDropped', actor: giver.id, note: `${fallen.join(' and ')} ${fallen.length === 1 ? 'has' : 'have'} fallen; the stairs transfer is canceled` });
      return false;
    });
    if (keep.length > 0) giver.ai.gives = keep;
    else delete giver.ai.gives;
  }
  if (members.length < 2) return taken;
  const left = (m: Entity): number => cap - (taken.get(m.id) ?? 0);
  const take = (m: Entity, n: number): void => void taken.set(m.id, (taken.get(m.id) ?? 0) + n);
  const claimed = new Set<string>();

  // 1. The player's queued gives, in party order and the order given.
  for (const giver of members) {
    const ai = giver.ai;
    const queue = ai?.gives;
    if (ai === undefined || queue === undefined || queue.length === 0) continue;
    const keep: QueuedGive[] = [];
    for (const give of queue) {
      if (give.qty > cap) {
        emit({ type: 'giveDropped', actor: giver.id, note: oversizedStairsOrder(give.qty, cap) });
        continue;
      }
      const target = state.entities[give.to];
      const index = queuedIndex(giver, give);
      if (index < 0) {
        emit({ type: 'giveDropped', actor: giver.id, note: 'the item is no longer in the pack' });
        continue;
      }
      const item = inventoryOf(giver)[index] as ItemInstance;
      const why = giveReason(state, giver, target, index, give.qty, false);
      if (why !== null) {
        // A dead or missing receiver ends the order; a full pack waits for the next stairs.
        const final = target === undefined || target.actor === undefined || target.actor.hp <= 0 || target.floor !== floor || !isHandable(item);
        emit({ type: 'giveDropped', actor: giver.id, note: final ? why : `${why}; it waits for the next stairs` });
        if (!final) keep.push(give);
        continue;
      }
      if (give.qty > left(target as Entity)) {
        emit({ type: 'giveDropped', actor: giver.id, note: `${nameOf(target as Entity)} can take no more this time; it waits for the next stairs` });
        keep.push(give);
        continue;
      }
      moveQueuedCopies({
        source: inventoryOf(giver),
        index,
        qty: give.qty,
        sourceOrders: packStairsOrders(giver),
        dest: inventoryOf(target as Entity),
        destOrders: packStairsOrders(target as Entity),
        current: give,
        move: () => {
          transferItem(state, giver, target as Entity, index, give.qty, emit, { how: 'swap', by: 'order' });
        },
      });
      take(target as Entity, give.qty);
    }
    if (keep.length > 0) ai.gives = keep;
    else delete ai.gives;
  }

  // 2. The AI's clear-need gear moves, then 3. its overload surplus. A possessed adventurer is the player's own.
  const free = (a: ActorEntity, n: number): boolean => left(a) >= n;
  for (const pass of ['gear', 'surplus'] as const) {
    for (const giver of members) {
      if (giver.ai?.possessed === true) continue;
      const others = allies(state, giver);
      for (let from = 0; ; ) {
        const move =
          pass === 'gear'
            ? gearNeedMove(state, giver, others.filter((a) => free(a, 1)), from, claimed, (a, item) => hasRoom(state, a, item, 1))
            : surplusMove(state, giver, others, (a, item, qty) => free(a, qty) && hasRoom(state, a, item, qty));
        if (move === null) break;
        // Worked out before the item leaves the pack, so a second piece for the same slot is left for the next stairs.
        const slot = pass === 'gear' ? upgradeSlot(state, move.target, inventoryOf(giver)[move.index] as ItemInstance) : null;
        if (slot !== null) claimed.add(`${move.target.id}:${slot}`);
        moveQueuedCopies({
          source: inventoryOf(giver),
          index: move.index,
          qty: move.qty,
          sourceOrders: packStairsOrders(giver),
          dest: inventoryOf(move.target),
          destOrders: packStairsOrders(move.target),
          move: () => {
            transferItem(state, giver, move.target, move.index, move.qty, emit, { how: 'swap', by: 'ai', why: move.why });
          },
        });
        take(move.target, move.qty);
        from = pass === 'gear' ? move.index : 0;
      }
    }
  }
  return taken;
}

/** Names of fallen participants in a queued give, in giver-then-recipient order. */
export function fallenGiveParticipants(state: RunState, giver: Entity, give: QueuedGive): string[] {
  const target = state.entities[give.to];
  return [giver, target].flatMap((member) => member?.actor !== undefined && member.actor.hp <= 0 ? [nameOf(member)] : []);
}

/** The pending hand-over wording for the snapshot and the log: "the Shortbow to Bram". */
export function giveText(state: RunState, giver: Entity, item: ItemInstance, to: Entity | undefined, qty: number): string {
  const name = qty === 1 ? `the ${itemName(state, item, giver)}` : `${qty} × ${itemName(state, item, giver)}`;
  return `${name} to ${to === undefined ? 'an ally' : nameOf(to)}`;
}

// ---------------------------------------------------------------------------------------------
// The view

/** An ally a pack item can go to, for the UI. */
export interface ShareAlly {
  id: EntityId;
  name: string;
  /** Next to this member now: the hand-over works. */
  adjacent: boolean;
  /** Tiles away on this floor (Chebyshev), or `null` on another floor. */
  distance: number | null;
  /** How much more it can carry. */
  free: number;
}

/** What the pack view shows about handing items over: present only when the run has the node. */
export interface ShareView {
  /** How many items each adventurer may take per floor-change swap. */
  cap: number;
  allies: ShareAlly[];
  /** The pending hand-over in words, e.g. "the Shortbow to Bram". */
  give?: string;
  /** Gives waiting for the next stairs, in words, in order. */
  gives: string[];
}

/** The `ShareView` for `member`, or `null` without the node. */
export function shareView(state: RunState, member: Entity, queuedText: (give: QueuedGive) => string): ShareView | null {
  const cap = handoverCap(state);
  if (cap === null) return null;
  const pending = member.ai?.give;
  const pendingItem = pending === undefined ? undefined : inventoryOf(member)[queuedIndex(member, pending)];
  return {
    cap,
    allies: allies(state, member).map((a) => ({
      id: a.id,
      name: nameOf(a),
      adjacent: a.floor === member.floor && chebyshev(a.pos, member.pos) <= 1,
      distance: a.floor === member.floor ? chebyshev(a.pos, member.pos) : null,
      free: Math.max(0, carryLimit(state, a) - carryWeight(state, a)),
    })),
    ...(pending === undefined || pendingItem === undefined ? {} : { give: giveText(state, member, pendingItem, state.entities[pending.to], pending.qty) }),
    gives: (member.ai?.gives ?? []).map(queuedText),
  };
}
