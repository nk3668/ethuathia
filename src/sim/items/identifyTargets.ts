/**
 * Which item a Scroll of Identify is read on (ETH-155). One ordering shared by the baseline's
 * `act.use_identify` (to decide whether to read, and to name the target) and `EFFECT_IDENTIFY`
 * (to act), so the item named in the trace is the item hit.
 *
 * Order: (1) unidentified gear the actor wears or could wear, by `hiddenGearMargin` (highest
 * first, worn before pack on a tie); (2) consumables whose type is unknown; (3) consumables whose
 * type is known (larger stack first), then gear the actor could not wear; (4) another Identify
 * stack, which the baseline never reads on (it is returned only when asked for).
 *
 * Secrecy (docs/ARCHITECTURE.md section 11.6): only the def, the floor depth, the slot, training and
 * whether the type is known are read. Never `enchant`, `blessing`, `mix`, `affixes` or `artifact`,
 * so the order is the same whatever an unidentified item hides.
 */
import { hasEffectKind } from '../../content';
import type { Entity, RunState } from '../state';
import { floorDepth, slotFor, wornItems } from './equipment';
import { hiddenGearMargin } from './hiddenValue';
import { isGearDef, isInstanceTypeKnown, isItemIdentified } from './identify';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { inventoryOf } from './inventory';
import { trainingShortfall } from './training';

/** Why a target was chosen, in the order they rank. */
export type IdentifyReason = 'worn' | 'wearable' | 'unknownType' | 'knownType' | 'unwearable' | 'identifyStack';

/** One thing a scroll could be read on. */
export interface IdentifyTarget {
  readonly item: ItemInstance;
  readonly reason: IdentifyReason;
}

/** What `identifyCandidates` can be asked for. */
export interface IdentifyOptions {
  /** Gear only (Gear first): leave out every consumable and Identify stack. */
  readonly gearOnly?: boolean;
  /** Add the Identify stacks as a last resort (the effect, for a manual read). The baseline leaves them out. */
  readonly includeIdentifyStacks?: boolean;
}

/** True if `item` is a Scroll of Identify the party knows by type. */
export function isKnownIdentifyScroll(state: RunState, item: ItemInstance): boolean {
  return isInstanceTypeKnown(state, item) && hasEffectKind(itemDef(item), 'identify');
}

/** The unidentified things `actor` could read a Scroll of Identify on, best first. */
export function identifyCandidates(state: RunState, actor: Entity, opts: IdentifyOptions = {}): IdentifyTarget[] {
  const depth = floorDepth(state, actor);
  const margin = (item: ItemInstance): number => hiddenGearMargin(itemDef(item), depth).margin;
  const byMargin = (a: ItemInstance, b: ItemInstance): number => margin(b) - margin(a);
  const worn: ItemInstance[] = [];
  const wearable: ItemInstance[] = [];
  const unwearable: ItemInstance[] = [];
  const unknownType: ItemInstance[] = [];
  const knownType: ItemInstance[] = [];
  const stacks: ItemInstance[] = [];
  for (const { item } of wornItems(actor)) if (!isItemIdentified(state, item)) worn.push(item);
  for (const item of inventoryOf(actor)) {
    if (isItemIdentified(state, item)) continue;
    if (isGearDef(item.def)) (slotFor(actor, item) !== null && trainingShortfall(actor, item) === null ? wearable : unwearable).push(item);
    else if (isKnownIdentifyScroll(state, item)) stacks.push(item);
    else (isInstanceTypeKnown(state, item) ? knownType : unknownType).push(item);
  }
  // Array.prototype.sort is stable, so equal margins keep pack order.
  const gear = [
    ...worn.map((item): IdentifyTarget => ({ item, reason: 'worn' })),
    ...wearable.map((item): IdentifyTarget => ({ item, reason: 'wearable' })),
  ].sort((a, b) => byMargin(a.item, b.item));
  if (opts.gearOnly === true) return gear;
  const out: IdentifyTarget[] = [
    ...gear,
    ...unknownType.map((item): IdentifyTarget => ({ item, reason: 'unknownType' })),
    ...[...knownType].sort((a, b) => b.qty - a.qty).map((item): IdentifyTarget => ({ item, reason: 'knownType' })),
    ...[...unwearable].sort(byMargin).map((item): IdentifyTarget => ({ item, reason: 'unwearable' })),
  ];
  if (opts.includeIdentifyStacks === true) out.push(...stacks.map((item): IdentifyTarget => ({ item, reason: 'identifyStack' })));
  return out;
}

/** The reason text for the trace: why this target. */
export function identifyReasonText(reason: IdentifyReason): string {
  switch (reason) {
    case 'worn':
      return 'it is worn and its properties are still hidden';
    case 'wearable':
      return 'it may be worth wearing';
    case 'unknownType':
      return 'its type is still unknown';
    case 'knownType':
      return 'one reading names the blessing of the whole stack';
    case 'unwearable':
      return 'nobody here can wear it, but it may sell better named';
    case 'identifyStack':
      return 'nothing else is left to name';
  }
}
