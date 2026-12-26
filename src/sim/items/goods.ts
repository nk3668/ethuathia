/**
 * Contract items: a Gather contract's goods (ETH-027), and the relic or building-quest item a `recover`
 * contract asks for (ETH-431). Contracts count them only in living packs. A fallen member keeps the rest
 * of its pack, but these drop where it fell, so someone can pick them up.
 */
import type { Emit } from '../events';
import type { Entity, RunState } from '../state';
import { itemDef } from './instance';
import { inventoryOf, placeItem, rememberTile, takeFromInventory } from './inventory';

/** The item tags that make an item fall with its bearer. */
const DROPPED_TAGS: readonly string[] = ['goods', 'contract'];

/**
 * Puts `victim`'s contract items down on its tile and into the party's memory, whether or not anyone has the
 * tile in view. A second call on the same body finds nothing left to drop.
 */
export function dropGoods(state: RunState, victim: Entity, emit: Emit): void {
  const { floor } = victim;
  const pos = { x: victim.pos.x, y: victim.pos.y };
  for (let i = inventoryOf(victim).length - 1; i >= 0; i--) {
    const entry = inventoryOf(victim)[i];
    if (entry === undefined || !(itemDef(entry).tags ?? []).some((tag) => DROPPED_TAGS.includes(tag))) continue;
    const taken = takeFromInventory(victim, i, entry.qty, state);
    delete taken.chosen;
    placeItem(state, floor, pos, taken);
    rememberTile(state, floor, pos);
    emit({ type: 'contractGoodsDropped', actor: victim.id, item: taken.def, qty: taken.qty, floor, pos: { ...pos } });
  }
}
