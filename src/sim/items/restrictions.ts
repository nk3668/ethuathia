/**
 * Race-based item use restrictions (ETH-179) and shared trait helpers.
 *
 * Secrecy (docs/ARCHITECTURE.md §11.6): `knownUseBlockedReason` only blocks an item once its base
 * type is known to the party (`isInstanceTypeKnown`), so unidentified potions stay indistinguishable
 * in validation, snapshots and AI rule evaluation until tasted.
 */
import { hasEffectKind, healAmount, raceHasTrait, RACES } from '../../content';
import type { ItemDef, RaceTrait } from '../../content';
import type { Entity, RunState } from '../state';
import { isInstanceTypeKnown, isItemIdentified } from './identify';
import { protectedBargain } from './bargain';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';

/** True when `actor` is an adventurer whose race carries `trait` (ETH-179). */
export function actorHasRaceTrait(actor: Entity, trait: RaceTrait): boolean {
  return actor.adventurer !== undefined && raceHasTrait(actor.adventurer.raceId, trait);
}

/**
 * True when `def` is a healing potion (ETH-179): `category === 'potion'` and either tagged `'heal'`
 * or restores HP directly (`healAmount > 0`). Leaves scrolls, food, fountains, non-healing potions
 * and class healing abilities untouched.
 */
export function isHealingPotion(def: ItemDef): boolean {
  return def.category === 'potion' && ((def.abilityTags ?? []).includes('heal') || healAmount(def) > 0);
}

/**
 * If `actor` is known to be barred from using `entry` (based strictly on information the party
 * already knows), returns the human-readable reason; otherwise `null`. Never peeks at hidden types
 * of unidentified items.
 */
export function knownUseBlockedReason(state: RunState, actor: Entity, entry: ItemInstance): string | null {
  if (!isInstanceTypeKnown(state, entry)) return null;
  if (hasEffectKind(itemDef(entry), 'uncurse')) {
    // Only a known blessing promises a pack cleanse. Never reveal hidden curses or potency.
    const targets = Object.values(actor.inventory?.equipped ?? {});
    if (isItemIdentified(state, entry) && entry.blessing === 'blessed') targets.push(...(actor.inventory?.items ?? []));
    const curses = targets.filter((item) => isItemIdentified(state, item) && item.blessing === 'cursed' && item !== entry);
    if (curses.length > 0 && curses.every(protectedBargain)) {
      return 'Only protected bargains are known to be cursed. Untick “Keep for the run” first.';
    }
  }
  if (actorHasRaceTrait(actor, 'no_healing_potions') && isHealingPotion(itemDef(entry))) {
    const raceId = actor.adventurer?.raceId ?? '';
    const raceName = RACES.has(raceId) ? RACES.get(raceId).name : 'This folk';
    return `${raceName} cannot drink healing potions`;
  }
  return null;
}
