import { ARTIFACTS, ENCHANTMENTS } from '../../content';
import type { Bundle } from '../../content';
import type { CurseBargain } from '../../content/curseBargains';
import type { RunState } from '../state';
import { isItemIdentified } from './identify';
import type { ItemInstance } from './instance';

export interface BargainDef {
  readonly bundle: Bundle;
  readonly curseBargain: CurseBargain;
}

/** The definition owns both stat bundles. Actual state lives in the item's blessing. */
export function itemBargain(item: ItemInstance): BargainDef | undefined {
  const artifact = item.artifact === undefined || !ARTIFACTS.has(item.artifact) ? undefined : ARTIFACTS.get(item.artifact);
  if (artifact?.curseBargain !== undefined) return { bundle: artifact.bundle, curseBargain: artifact.curseBargain };
  for (const { id } of item.enchantments ?? []) {
    const enchantment = ENCHANTMENTS.has(id) ? ENCHANTMENTS.get(id) : undefined;
    if (enchantment?.curseBargain !== undefined) return { bundle: enchantment.bundle, curseBargain: enchantment.curseBargain };
  }
  return undefined;
}

/** The AI can reason about a bargain only once the copy and its curse are known. */
export function knownCursedBargain(state: RunState, item: ItemInstance): BargainDef | undefined {
  return item.blessing === 'cursed' && isItemIdentified(state, item) ? itemBargain(item) : undefined;
}

/** Actual protection, including unidentified gear in the pack. Decisions must check knowledge first. */
export function protectedBargain(item: ItemInstance): boolean {
  return item.chosen === 'keep' && item.blessing === 'cursed' && itemBargain(item) !== undefined;
}

/** The same transition is used when scoring a hypothetical cleansing and when performing it. */
export function liftItemCurse(item: ItemInstance): void {
  delete item.blessing;
}
