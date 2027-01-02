import type { Entity, RunState } from '../state';
import { knownCursedBargain, protectedBargain } from './bargain';
import { bargainSafetyReason, bargainWeighing, cleansedCopy } from './bargainDecision';
import { isKnownCursed } from './enchant';
import { wornItems } from './equipment';
import { replacementBeatsBargain } from './gearUpgrade';
import { GEAR_VALUE_EPSILON } from './gearValue';
import { inventoryOf } from './inventory';
import { itemName, theName } from './name';

/** Custom rules skip the comparison, but the player's protection always wins. */
export function bargainUncurseDecision(state: RunState, actor: Entity, weigh = true): { use: boolean; detail?: string } {
  const worn = wornItems(actor).filter(({ item }) => isKnownCursed(state, item));
  const locks = worn.filter(({ item }) => !protectedBargain(item));
  const kept = worn.filter(({ item }) => protectedBargain(item)).map(({ item }) => itemName(state, item, actor));
  const decision = decide(state, actor, locks, weigh);
  if (kept.length === 0) return decision;
  const why = `keeping your pick, ${kept.join(', ')}`;
  return { use: decision.use, detail: decision.detail === undefined ? why : `${decision.detail}, ${why}` };
}

function decide(state: RunState, actor: Entity, locks: ReturnType<typeof wornItems>, weigh: boolean): { use: boolean; detail?: string } {
  const [lock] = locks;
  if (lock === undefined) return { use: false };
  if (!weigh) return { use: true };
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
