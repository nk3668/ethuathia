/**
 * Ability reagents (ETH-173): looking up and consuming item reagents required by abilities like
 * Call Back (`AbilityDef.reagent`). Searches the caster's pack first, then living party members on
 * the same floor.
 */
import { ABILITIES, CLASSES, TALENTS } from '../../content';
import { inventoryOf, takeFromInventory } from '../items/inventory';
import { isKitItem } from '../items/kit';
import type { ActorEntity, AdventurerConfig, RunConfig, RunState } from '../state';
import { abilitiesOf } from './state';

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

/** True if any party member (from entities, or config during floor-1 creation) knows an ability requiring a reagent. */
export function partyHasReagentAbility(state: RunState): boolean {
  if (state.party.length > 0) {
    return state.party.some((id) => {
      const e = state.entities[id];
      return e !== undefined && abilitiesOf(e).some((a) => a.reagent !== undefined);
    });
  }
  return configHasReagentAbility(state.config);
}

function memberAbilityIds(member: AdventurerConfig): string[] {
  const ids = [...(CLASSES.has(member.classId) ? (CLASSES.get(member.classId).abilities ?? []) : []), ...(member.abilities ?? [])];
  for (const [id, rank] of Object.entries(member.talents ?? {})) {
    if (rank <= 0 || !TALENTS.has(id)) continue;
    for (const grant of TALENTS.get(id).grants) {
      if (grant.kind === 'ability') ids.push(grant.ability);
    }
  }
  return ids;
}

/** True if `config.party` names any ability requiring a reagent (via class, explicit abilities, or talents). */
export function configHasReagentAbility(config: RunConfig): boolean {
  return config.party.some((member) => memberAbilityIds(member).some((id) => ABILITIES.has(id) && ABILITIES.get(id).reagent !== undefined));
}
