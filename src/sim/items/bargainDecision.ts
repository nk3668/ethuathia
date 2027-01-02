import type { EquipSlot } from '../../content';
import type { Entity, RunState } from '../state';
import { statValue } from '../stats/getStat';
import { liftItemCurse, protectedBargain } from './bargain';
import type { BargainDef } from './bargain';
import { isKnownCursed } from './enchant';
import { equippedIn, wornItems } from './equipment';
import { GEAR_VALUE_EPSILON } from './gearValue';
import { weighGear } from './gearVerdict';
import type { ItemInstance } from './instance';

const MIN_LOCK_HP_PERCENT = 60;
const MIN_BARGAIN_GAIN = 2;

/** Check the same safety limits for a proposed lock and a lock the party already wears. */
export function bargainSafetyReason(state: RunState, actor: Entity, item: ItemInstance, bargain: BargainDef, slot: EquipSlot, unlocked?: EquipSlot): string | undefined {
  const maxHp = statValue(state, actor, 'hp');
  if (actor.actor === undefined || actor.actor.hp * 100 < maxHp * MIN_LOCK_HP_PERCENT) return 'HP is below 60%';
  // A kept curse still blocks a new lock, but never counts towards a reason to spend a scroll.
  const alreadyWorn = equippedIn(actor, slot) === item;
  if (wornItems(actor).some((w) => w.item !== item && w.slot !== unlocked && isKnownCursed(state, w.item)
    && !(alreadyWorn && protectedBargain(w.item)))) return 'another curse is locking a slot';
  const minArmor = bargain.curseBargain.minArmor;
  if (minArmor !== undefined) {
    const inventory = actor.inventory;
    const projected: Entity = inventory === undefined || equippedIn(actor, slot) === item
      ? actor
      : { ...actor, inventory: { ...inventory, equipped: { ...inventory.equipped, [slot]: item } } };
    const armor = statValue(state, projected, 'armor');
    if (armor < minArmor) return `armor would be ${armor}, below ${minArmor}`;
  }
  return undefined;
}

/** Score the same actual modifiers and training on both sides, without a worth tie-break. */
export function bargainWeighing(state: RunState, actor: Entity, item: ItemInstance | null, worn: ItemInstance | null) {
  return weighGear(state, actor, item, worn, true, true);
}

export function bargainEquipWeighing(state: RunState, actor: Entity, item: ItemInstance, bargain: BargainDef, slot: EquipSlot, unlocked?: EquipSlot) {
  if (bargainSafetyReason(state, actor, item, bargain, slot, unlocked) !== undefined) return null;
  const gaining = bargainWeighing(state, actor, item, equippedIn(actor, slot));
  if (gaining === null || gaining.net < MIN_BARGAIN_GAIN - GEAR_VALUE_EPSILON) return null;
  const towardsCleansed = bargainWeighing(state, actor, item, cleansedCopy(item));
  return towardsCleansed !== null && towardsCleansed.net > GEAR_VALUE_EPSILON ? gaining : null;
}

export function cleansedCopy(item: ItemInstance): ItemInstance {
  const cleansed = { ...item };
  liftItemCurse(cleansed);
  return cleansed;
}
