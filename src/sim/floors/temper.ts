/**
 * Tempering (ETH-312): which worn piece a `temper` outcome raises, raising it, and which choice the AI
 * takes. A member's own slots are the main hand for weapons, and the body armor or shield for armor;
 * with nothing to raise there, any other worn piece does.
 *
 * The AI's choice reads only what the party knows: an unidentified piece counts as one that can be raised.
 */
import { baseEnchantmentFor, choiceTempers, EQUIP_SLOTS, ITEMS, sectionStanceName, STANCE_CAUTIOUS } from '../../content';
import type { EncounterDef, EquipSlot, TemperTarget } from '../../content';
import { stanceOf } from '../ai/stanceParams';
import type { AiActor } from '../ai/types';
import type { Emit } from '../events';
import { identifyItemFor, uncurseItem } from '../items/effects';
import { protectedBargain } from '../items/bargain';
import { wornItems } from '../items/equipment';
import { isItemIdentified } from '../items/identify';
import type { ItemInstance } from '../items/instance';
import { itemName } from '../items/name';
import { promptAnswer, promptId } from '../prompts/answers';
import type { ActorEntity, RunState } from '../state';
import { partyLead, partyOnFloor } from './rules';

/** Whether `item` has a rank left to gain; `known` asks it of what the party knows of it. */
function raisable(state: RunState, item: ItemInstance, known: boolean): boolean {
  const base = baseEnchantmentFor(ITEMS.get(item.def));
  if (base === undefined) return false;
  return (known && !isItemIdentified(state, item)) || (item.enchant ?? 0) < base.maxLevel;
}

const isShield = (item: ItemInstance): boolean => ITEMS.get(item.def).gear?.type === 'shield';

/** The slots a tempering of `what` looks at first, on this member. */
function ownSlots(member: ActorEntity, what: TemperTarget): EquipSlot[] {
  if (what === 'weapons') return ['mainHand'];
  const offHand = member.inventory?.equipped?.offHand;
  return offHand !== undefined && isShield(offHand) ? ['body', 'offHand'] : ['body'];
}

/** The worn piece a tempering of `what` raises on `member`: one of its own slots, else the first other one with a rank left. */
function temperTarget(state: RunState, member: ActorEntity, what: TemperTarget, worn: ReturnType<typeof wornItems>): { slot: EquipSlot; item: ItemInstance } | null {
  const own = ownSlots(member, what);
  const order = [...own, ...EQUIP_SLOTS.filter((s) => !own.includes(s))];
  for (const slot of order) {
    const piece = worn.find((w) => w.slot === slot);
    if (piece !== undefined && raisable(state, piece.item, false)) return piece;
  }
  return null;
}

/**
 * With nothing to raise, identify and cleanse all eligible gear. Only a player choice can
 * include protected bargains, even in this fallback.
 */
export function temperMember(state: RunState, member: ActorEntity, what: TemperTarget, emit: Emit, playerChoice = false): { item: string; name: string; enchant: number } | null {
  const eligible = wornItems(member).filter(({ item }) => playerChoice || !protectedBargain(item));
  const target = temperTarget(state, member, what, eligible);
  for (const { slot, item } of target === null ? eligible : [target]) {
    identifyItemFor(state, member, item, 'effect', emit);
    uncurseItem(state, member, item, slot, emit);
  }
  if (target === null) return null;
  const { item } = target;
  const enchant = (item.enchant ?? 0) + 1;
  if (enchant === 0) delete item.enchant;
  else item.enchant = enchant;
  return { item: item.def, name: itemName(state, item, member), enchant };
}

/** Whether a tempering of `what` would raise anyone's piece in its own slots, as far as the party knows. */
function raisesSomeone(state: RunState, floorId: string, what: TemperTarget): boolean {
  return partyOnFloor(state, floorId).some((member) => {
    const own = ownSlots(member, what);
    return wornItems(member).some(({ slot, item }) => own.includes(slot)
      && (!isItemIdentified(state, item) || !protectedBargain(item)) && raisable(state, item, true));
  });
}

/**
 * The choice the AI takes at `def`, and why, or `null` for an encounter that tempers nothing. Cautious
 * takes armor and the rest weapons, unless that would raise nobody's and the other would.
 */
export function temperChoice(state: RunState, actor: ActorEntity, def: EncounterDef, stanceOnly = false): { id: string; why: string } | null {
  const choices = (def.choices ?? []).flatMap((c) => {
    const what = choiceTempers(c.outcome);
    return what === null ? [] : [{ id: c.id, what }];
  });
  const lead = partyLead(state, actor.floor);
  if (choices.length === 0 || lead?.ai === undefined) return null;
  // The player's answer at the anvil (ETH-226).
  const answer = stanceOnly ? undefined : promptAnswer(state, promptId('reward', actor.floor));
  if (answer !== undefined && choices.some((c) => c.id === answer)) return { id: answer, why: 'Your choice' };
  const stance = stanceOf(lead as AiActor);
  const preferred: TemperTarget = stance === STANCE_CAUTIOUS.id ? 'armor' : 'weapons';
  const other: TemperTarget = preferred === 'armor' ? 'weapons' : 'armor';
  const switched = !raisesSomeone(state, actor.floor, preferred) && raisesSomeone(state, actor.floor, other);
  const taken = choices.find((c) => c.what === (switched ? other : preferred));
  if (taken === undefined) return null;
  const why = switched
    ? `${sectionStanceName(stance)} takes ${preferred}, but that would raise nothing, so ${other}`
    : `${sectionStanceName(stance)} takes ${preferred}`;
  return { id: taken.id, why };
}
