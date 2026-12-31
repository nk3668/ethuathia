/**
 * Which item a Scroll of Identify is read on (ETH-155). One ordering shared by the baseline's
 * `act.use_identify` (to decide whether to read, and to name the target) and `EFFECT_IDENTIFY`
 * (to act), so the item named in the trace is the item hit.
 *
 * Order: (1) unidentified gear the actor wears or could wear, by `hiddenGearMargin` (highest
 * first, worn before pack on a tie); (2) consumables whose type is unknown; (3) consumables whose
 * type is known (larger stack first), then gear the actor could not wear; (4) with Quartermaster's
 * Cache, unidentified gear in the party stash (wearable by a living party member first by margin,
 * favoring `actor`-wearable on ties, then unwearable stash gear by margin, ETH-275); (5) another
 * Identify stack, which the baseline never reads on (it is returned only when asked for).
 *
 * Gear only (Gear first) is (1), then untrained pack gear the actor would wear once named (`knownStatsSlot`,
 * ETH-280), then the trained stash gear of (4), then untrained stash gear a living member would wear.
 *
 * Secrecy (docs/ARCHITECTURE.md section 11.6): only the def, the floor depth, the slot, training, known
 * stats and whether the type is known are read. Never a hidden `enchant`, `blessing`, `mix`, `affixes` or `artifact`,
 * so the order is the same whatever an unidentified item hides.
 */
import { hasEffectKind } from '../../content';
import type { Entity, RunState } from '../state';
import { slotFor, wornItems } from './equipment';
import { floorDepth, knownStatsSlot } from './gearUpgrade';
import { hiddenGearMargin } from './hiddenValue';
import { isGearDef, isInstanceTypeKnown, isItemIdentified } from './identify';
import { itemDef } from './instance';
import type { ItemInstance } from './instance';
import { inventoryOf } from './inventory';
import { livingMembers, stashItems, stashShare } from './stash';
import { trainingShortfall } from './training';

/** Why a target was chosen, in the order they rank. */
export type IdentifyReason = 'worn' | 'wearable' | 'unknownType' | 'knownType' | 'unwearable' | 'stashWearable' | 'stashUnwearable' | 'identifyStack';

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
  const canWear = (member: Entity, item: ItemInstance): boolean => slotFor(member, item) !== null && trainingShortfall(member, item) === null;
  for (const { item } of wornItems(actor)) if (!isItemIdentified(state, item)) worn.push(item);
  for (const item of inventoryOf(actor)) {
    if (isItemIdentified(state, item)) continue;
    if (isGearDef(item.def)) (canWear(actor, item) ? wearable : unwearable).push(item);
    else if (isKnownIdentifyScroll(state, item)) stacks.push(item);
    else (isInstanceTypeKnown(state, item) ? knownType : unknownType).push(item);
  }
  const stashWearable: ItemInstance[] = [];
  const stashUnwearable: ItemInstance[] = [];
  if (stashShare(state) !== null && state.party.includes(actor.id)) {
    const members = livingMembers(state);
    for (const item of stashItems(state)) {
      if (isItemIdentified(state, item) || !isGearDef(item.def)) continue;
      (members.some((m) => canWear(m, item)) ? stashWearable : stashUnwearable).push(item);
    }
  }
  // Array.prototype.sort is stable, so equal margins keep pack/stash order.
  const gear = [
    ...worn.map((item): IdentifyTarget => ({ item, reason: 'worn' })),
    ...wearable.map((item): IdentifyTarget => ({ item, reason: 'wearable' })),
  ].sort((a, b) => byMargin(a.item, b.item));
  const byStashWearable = (a: ItemInstance, b: ItemInstance): number =>
    byMargin(a, b) || (canWear(actor, b) ? 1 : 0) - (canWear(actor, a) ? 1 : 0);
  const stashGear = [...stashWearable].sort(byStashWearable).map((item): IdentifyTarget => ({ item, reason: 'stashWearable' }));
  if (opts.gearOnly === true) {
    // Untrained gear that would be worn once named (ETH-280), or `evaluateUpgrade`'s wait for the scroll never ends.
    const untrained = unwearable.filter((item) => knownStatsSlot(state, actor, item) !== null).sort(byMargin);
    const members = livingMembers(state);
    const stash = stashItems(state);
    const untrainedStash = stashUnwearable.filter((item) => members.some((m) => knownStatsSlot(state, m, item, stash) !== null)).sort(byStashWearable);
    return [
      ...gear,
      ...untrained.map((item): IdentifyTarget => ({ item, reason: 'wearable' })),
      ...stashGear,
      ...untrainedStash.map((item): IdentifyTarget => ({ item, reason: 'stashWearable' })),
    ];
  }
  const out: IdentifyTarget[] = [
    ...gear,
    ...unknownType.map((item): IdentifyTarget => ({ item, reason: 'unknownType' })),
    ...[...knownType].sort((a, b) => b.qty - a.qty).map((item): IdentifyTarget => ({ item, reason: 'knownType' })),
    ...[...unwearable].sort(byMargin).map((item): IdentifyTarget => ({ item, reason: 'unwearable' })),
    ...stashGear,
    ...[...stashUnwearable].sort(byMargin).map((item): IdentifyTarget => ({ item, reason: 'stashUnwearable' })),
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
    case 'stashWearable':
      return 'it sits in the party stash and may be worth wearing';
    case 'stashUnwearable':
      return 'it sits in the party stash and may sell better named';
    case 'identifyStack':
      return 'nothing else is left to name';
  }
}
