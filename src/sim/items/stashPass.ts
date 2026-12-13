/**
 * The stash on the stairs (ETH-245): once the whole living party has arrived on a new floor, and after ETH-216's floor-change
 * swap, packs and stash trade for free: no turn, no adjacency, no calm needed. In this order:
 *
 * 1. The player's queued deposits and withdrawals (`AiPart.stashOrders`), in party order and the order given. A withdrawal counts
 *    against the same per-adventurer cap as the swap (`handoverCap`), so a stairs loop can't shuffle for free.
 * 2. The AI's deposits: an adventurer still overloaded (no ally had room for the surplus) puts what the drop rule would drop in the stash.
 * 3. The AI's withdrawals: a piece that is a clear upgrade for an adventurer (`bestUpgrade`, known information only), at most one each.
 *
 * Nothing here draws a random number, except that a queued transfer of part of a mixed stack comes off by the seeded loot draw.
 */
import type { QueuedStashOrder } from '../ai/types';
import { isHandable, moveQueuedCopies, orderIndex, oversizedStairsOrder, packStairsOrders, stashWithdrawalCap } from './handover';
import { bestUpgrade } from './equipment';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { inventoryOf, isOverloaded, carryLimit, carryWeight, lowestValueIndex } from './inventory';
import { depositItem, depositReason, livingMembers, packHasRoom, stashItems, stashShare, withdrawItem, withdrawReason, withPack } from './stash';
import type { Emit } from '../events';
import type { ActorEntity, EntityId, RunState } from '../state';

/**
 * Runs the stash's stairs pass. `taken` is how many items each adventurer already took in this stairs' swap (the return value
 * of `runFloorSwap`); withdrawals add to it. Does nothing without the node or until every living member is on `floor`.
 */
export function runStashPass(state: RunState, floor: string, emit: Emit, taken: Map<EntityId, number>): void {
  if (stashShare(state) === null) return;
  const members = livingMembers(state);
  if (members.length === 0 || members.some((m) => m.floor !== floor)) return;
  const cap = stashWithdrawalCap(state);
  const left = (m: ActorEntity): number => cap - (taken.get(m.id) ?? 0);
  const count = (m: ActorEntity, n: number): void => void taken.set(m.id, (taken.get(m.id) ?? 0) + n);

  // 1. The player's queued orders. Withdrawals from one stack can span several members.
  const withdrawals = () => members.flatMap((member) => (member.ai?.stashOrders ?? []).filter((order) => order.kind === 'withdraw'));
  for (const m of members) {
    const queue = m.ai?.stashOrders;
    if (m.ai === undefined || queue === undefined || queue.length === 0) continue;
    const keep: QueuedStashOrder[] = [];
    const drop = (note: string): void => void emit({ type: 'stashOrderDropped', actor: m.id, note });
    for (const order of queue) {
      if (order.kind === 'deposit') {
        const index = orderIndex(inventoryOf(m), order);
        if (index < 0) {
          drop('the item is no longer in the pack');
          continue;
        }
        const why = depositReason(state, m, index, order.qty, false);
        if (why !== null) {
          drop(`${why}; it waits for the next stairs`);
          keep.push(order);
          continue;
        }
        moveQueuedCopies({
          source: inventoryOf(m),
          index,
          qty: order.qty,
          sourceOrders: packStairsOrders(m),
          dest: stashItems(state),
          destOrders: withdrawals(),
          current: order,
          move: () => {
            depositItem(state, m, index, order.qty, emit, { how: 'swap', by: 'order' });
          },
        });
      } else {
        if (order.qty > cap) {
          drop(oversizedStairsOrder(order.qty, cap));
          continue;
        }
        const stash = stashItems(state);
        const index = orderIndex(stash, order);
        if (index < 0) {
          drop('the item is no longer in the stash');
          continue;
        }
        if (order.qty > left(m)) {
          drop(`${m.adventurer?.name ?? 'they'} can take no more this time; it waits for the next stairs`);
          keep.push(order);
          continue;
        }
        const why = withdrawReason(state, m, index, order.qty);
        if (why !== null) {
          drop(`${why}; it waits for the next stairs`);
          keep.push(order);
          continue;
        }
        moveQueuedCopies({
          source: stash,
          index,
          qty: order.qty,
          sourceOrders: withdrawals(),
          dest: inventoryOf(m),
          destOrders: packStairsOrders(m),
          current: order,
          move: () => {
            withdrawItem(state, m, index, order.qty, emit, { how: 'swap', by: 'order' });
          },
        });
        count(m, order.qty);
      }
    }
    if (keep.length > 0) m.ai.stashOrders = keep;
    else delete m.ai.stashOrders;
  }

  // 2. The AI's deposits: whoever is still overloaded stashes what the drop rule would drop.
  for (const m of members) {
    if (m.ai?.possessed === true) continue;
    while (isOverloaded(state, m)) {
      const index = lowestValueIndex(state, m);
      if (index === null) break;
      const entry = inventoryOf(m)[index] as ItemInstance;
      if (!isHandable(entry) || entry.chosen === 'keep') break;
      const excess = carryWeight(state, m) - carryLimit(state, m);
      const qty = Math.max(1, Math.min(entry.qty, Math.ceil(excess / Math.max(1, itemDef(entry).weight))));
      if ((entry.mix !== undefined && qty < entry.qty) || depositReason(state, m, index, qty, false) !== null) break;
      moveQueuedCopies({
        source: inventoryOf(m),
        index,
        qty,
        sourceOrders: packStairsOrders(m),
        dest: stashItems(state),
        destOrders: withdrawals(),
        move: () => {
          depositItem(state, m, index, qty, emit, { how: 'swap', by: 'ai', why: `instead of dropping ${qty === 1 ? 'it' : 'them'} (carrying ${carryWeight(state, m)} of ${carryLimit(state, m)})` });
        },
      });
    }
  }

  // 3. The AI's withdrawals: a clear upgrade, one each, into a pack with room and a cap left.
  for (const m of members) {
    if (m.ai?.possessed === true || left(m) < 1 || stashItems(state).length === 0) continue;
    const up = bestUpgrade(state, withPack(m, [...stashItems(state)]), { swaps: true });
    if (up === null || !packHasRoom(state, m, up.item, 1) || withdrawReason(state, m, up.index, 1) !== null) continue;
    moveQueuedCopies({
      source: stashItems(state),
      index: up.index,
      qty: 1,
      sourceOrders: withdrawals(),
      dest: inventoryOf(m),
      destOrders: packStairsOrders(m),
      move: () => {
        withdrawItem(state, m, up.index, 1, emit, { how: 'swap', by: 'ai', why: up.training === undefined ? 'a clear upgrade' : `clear upgrade: ${up.training}` });
      },
    });
    count(m, 1);
  }
}
