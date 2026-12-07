/**
 * Ability reagents (ETH-173): looking up and consuming item reagents required by abilities like
 * Call Back (`AbilityDef.reagent`). Searches the caster's pack first, then living party members on
 * the same floor.
 */
import { inventoryOf, takeFromInventory } from '../items/inventory';
import { isKitItem } from '../items/kit';
import type { ActorEntity, RunState } from '../state';

export { configHasReagentAbility, partyHasReagentAbility } from '../items/reagentDrop';

export interface ReagentHolder {
  holder: ActorEntity;
  index: number;
}

/**
 * Finds one stack index holding `itemId` in `caster`'s pack first, then any living party member
 * on the same floor in party order. Prefers town-issued (`kit: true`) stacks over found ones.
 */
export function findReagentHolder(state: RunState, caster: ActorEntity, itemId: string): ReagentHolder | null {
  const candidates: ActorEntity[] = [caster];
  for (const id of state.party) {
    if (id === caster.id) continue;
    const e = state.entities[id];
    if (e?.actor !== undefined && e.actor.hp > 0 && e.floor === caster.floor) candidates.push(e as ActorEntity);
  }
  for (const holder of candidates) {
    const items = inventoryOf(holder);
    let plainIndex = -1;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item === undefined || item.def !== itemId || item.qty < 1) continue;
      if (isKitItem(item)) return { holder, index: i };
      if (plainIndex === -1) plainIndex = i;
    }
    if (plainIndex !== -1) return { holder, index: plainIndex };
  }
  return null;
}

/** Consumes one copy of `itemId` from the party's packs on `caster`'s floor. Throws if none is held. */
export function consumeReagent(state: RunState, caster: ActorEntity, itemId: string): void {
  const found = findReagentHolder(state, caster, itemId);
  if (found === null) throw new Error(`No reagent "${itemId}" held for ${caster.id}`);
  takeFromInventory(found.holder, found.index, 1, state);
}
