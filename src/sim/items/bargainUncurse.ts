import type { Entity, RunState } from '../state';
import { knownCursedBargain } from './bargain';
import { bargainSafetyReason, bargainWeighing, cleansedCopy } from './bargainDecision';
import { isKnownCursed } from './enchant';
import { wornItems } from './equipment';
import { replacementBeatsBargain } from './gearUpgrade';
import { GEAR_VALUE_EPSILON } from './gearValue';
import { inventoryOf } from './inventory';
import { itemName, theName } from './name';

/** The automatic scroll decision. The custom action, without this policy, still frees any worn curse. */
export function bargainUncurseDecision(state: RunState, actor: Entity): { use: boolean; detail?: string } {
  const locks = wornItems(actor).filter(({ item }) => isKnownCursed(state, item));
  const [lock] = locks;
  if (lock === undefined) return { use: false };
  if (locks.length > 1) return { use: true, detail: 'multiple curses are locking slots' };
  const { item, slot } = lock;
  const bargain = knownCursedBargain(state, item);
  if (bargain === undefined) return { use: true };
  const name = theName(itemName(state, item, actor));
  const unsafe = bargainSafetyReason(state, actor, item, bargain, slot);
  if (unsafe !== undefined) return { use: true, detail: `${name} is unsafe while ${unsafe}` };
  const cleansed = bargainWeighing(state, actor, cleansedCopy(item), item);
  if (cleansed !== null && cleansed.net > GEAR_VALUE_EPSILON) return { use: true, detail: `${name} weighs better cleansed` };
  const replacement = inventoryOf(actor).find((candidate) => replacementBeatsBargain(state, actor, candidate, item, slot));
  if (replacement !== undefined) return { use: true, detail: `${theName(itemName(state, replacement, actor))} would be better once the slot is free` };
  return { use: false, detail: `keeping ${name} and saving the scroll` };
}
