/**
 * Item identification & uncursing flows + domain `EffectHandler`s (ETH-044).
 *
 * - `tryIdentifyOnPickup`: rolls the actor's Wits-based `identify` stat (ETH-081) on `state.rng.loot`
 *   when picking up an unidentified item, or taking one straight from an encounter (ETH-385).
 * - `identifyTargetItem`: identifies a single item instance, consolidates matching plain stacks in
 *   packs if a consumable type was newly learned, and emits `itemIdentified`.
 * - `EFFECT_IDENTIFY` / `EFFECT_UNCURSE`: registered in `ITEMS_DOMAIN.effectHandlers` so `runEffect`
 *   executes `identify` and `uncurse` effects cleanly without circular imports.
 */
import { Rng } from '../../core';
import { ITEMS } from '../../content';
import type { EquipSlot } from '../../content';
import type { Emit } from '../events';
import type { ActorEntity, Entity, RunState } from '../state';
import { statValue } from '../stats/getStat';
import type { EffectHandler } from '../stats/types';
import { affixIdsOf } from './affixes';
import { itemBargain, liftItemCurse, protectedBargain } from './bargain';
import { isCursed, itemEnchantmentIds } from './enchant';
import { wornItems } from './equipment';
import { bundleStatsText } from './modifierText';
import { identifyGearOnlyHabit } from '../ai/habitParams';
import { identifyCandidates } from './identifyTargets';
import { hasHiddenProperties, identifyInstance, isGearDef, isItemIdentified } from './identify';
import { hiddenCounts, isSecretConsumable, setHiddenCounts } from './mix';
import { addToStacks } from './instance';
import type { ItemInstance } from './instance';
import { addToInventory, instanceFingerprint, inventoryOf } from './inventory';
import { itemName } from './name';
import { stashItems } from './stash';

/** Re-merges stacks in `entity`'s pack after identification makes previously distinct stacks equal. */
export function consolidatePack(entity: Entity): void {
  const inv = entity.inventory;
  if (inv === undefined || inv.items.length < 2) return;
  const merged: ItemInstance[] = [];
  for (const item of inv.items) addToStacks(merged, item);
  inv.items = merged;
}

/** True if `defId` is a potion or scroll, whose blessing stays hidden until identified (ETH-147). */
function isConsumableDef(defId: string): boolean {
  return ITEMS.has(defId) && (ITEMS.get(defId).category === 'potion' || ITEMS.get(defId).category === 'scroll');
}

/** Emits `itemIdentified` after identifying `item` (with `was` captured before identification). */
export function emitIdentified(
  state: RunState,
  actor: Entity,
  item: ItemInstance,
  was: string,
  method: 'wits' | 'use' | 'equip' | 'effect',
  emit: Emit,
): void {
  const name = itemName(state, item, actor);
  const enchantments = itemEnchantmentIds(item);
  emit({
    type: 'itemIdentified',
    actor: actor.id,
    item: item.def,
    name,
    was,
    method,
    ...(enchantments.length > 0 ? { enchantments } : {}),
    ...(item.affixes !== undefined ? { affixes: affixIdsOf(item) } : {}),
    ...(item.artifact !== undefined ? { artifact: item.artifact } : {}),
    ...(isCursed(item) ? { cursed: true } : {}),
    ...((isGearDef(item.def) || isConsumableDef(item.def)) && !hasHiddenProperties(item) ? { plain: true as const } : {}),
    floor: actor.floor,
    pos: { x: actor.pos.x, y: actor.pos.y },
  });
}

interface StashBoundOrder {
  order: { fingerprint: string; index: number };
  withQty: boolean;
}

/** Same lookup order as `stashOrder.ts`/`orderIndex`: prefer `order.index` on a match, else first matching slot. */
function resolveStashOrderIndex(stash: readonly ItemInstance[], order: { fingerprint: string; index: number }, withQty: boolean): number {
  const at = (i: number) => stash[i] !== undefined && instanceFingerprint(stash[i] as ItemInstance, withQty) === order.fingerprint;
  return at(order.index) ? order.index : stash.findIndex((_, i) => at(i));
}

/** Collects every party member's queued withdrawal or pending immediate stash order currently bound to `stash[targetIdx]`. */
function stashOrdersBoundTo(state: RunState, stash: readonly ItemInstance[], targetIdx: number): StashBoundOrder[] {
  const bound: StashBoundOrder[] = [];
  for (const id of state.party) {
    const ai = state.entities[id]?.ai;
    if (ai === undefined) continue;
    for (const queued of ai.stashOrders ?? []) {
      if (queued.kind !== 'withdraw') continue;
      if (resolveStashOrderIndex(stash, queued, true) === targetIdx) bound.push({ order: queued, withQty: true });
    }
    const pending = ai.order;
    if (pending !== undefined && (pending.kind === 'unstash' || pending.kind === 'equipStash' || (pending.kind === 'use' && pending.stash === true))) {
      const withQty = pending.kind !== 'use';
      if (resolveStashOrderIndex(stash, pending, withQty) === targetIdx) bound.push({ order: pending, withQty });
    }
  }
  return bound;
}

/**
 * Identifies `item` for `actor` via `method` and emits `itemIdentified` if anything was unknown.
 * A mixed stack of potions or scrolls splits by blessing: each group is identified and reported
 * on its own, and the groups beyond the first go into `actor`'s pack (ETH-147).
 */
export function identifyItemFor(
  state: RunState,
  actor: Entity,
  item: ItemInstance,
  method: 'wits' | 'use' | 'equip' | 'effect',
  emit: Emit,
  consolidate = true,
): boolean {
  if (isItemIdentified(state, item)) return false;
  const stash = stashItems(state);
  const stashIdx = stash.indexOf(item);
  const boundStashOrders = stashIdx >= 0 ? stashOrdersBoundTo(state, stash, stashIdx) : [];
  const was = itemName(state, item, actor);
  const { changed, extras } = identifyInstance(state, item);
  if (!changed) return false;
  for (const { order, withQty } of boundStashOrders) {
    order.index = stashIdx;
    order.fingerprint = instanceFingerprint(item, withQty);
  }
  emitIdentified(state, actor, item, was, method, emit);
  for (const extra of extras) {
    emitIdentified(state, actor, extra, was, method, emit);
    addToInventory(actor, extra);
  }
  if (consolidate) consolidatePack(actor);
  return true;
}

/**
 * Rolls `actor`'s Wits-based `identify` skill (ETH-081) on `state.rng.loot` when picking up an
 * unidentified item, or when an encounter puts one straight in the pack (ETH-385). Returns true if the item was
 * identified.
 */
export function tryIdentifyOnPickup(state: RunState, actor: ActorEntity, item: ItemInstance, emit: Emit): boolean {
  if (isItemIdentified(state, item) || item.identifyTried === true) return false;
  // One roll per item instance: picking it up again can't farm identification (ETH-142).
  item.identifyTried = true;
  const chance = statValue(state, actor, 'identify') / 100;
  if (chance <= 0) return false;
  const rng = new Rng(state.rng.loot);
  if (!rng.chance(chance)) return false;
  return identifyItemFor(state, actor, item, 'wits', emit);
}

/** Uncurses `item` in place (if cursed) and emits `itemUncursed`. Returns true if a curse was lifted. */
export function uncurseItem(state: RunState, actor: Entity, item: ItemInstance, slot: EquipSlot | null, emit: Emit): boolean {
  const mixedCurse = isSecretConsumable(item) && (item.mix?.cursed ?? 0) > 0;
  if (!isCursed(item) && !mixedCurse) return false;
  const bargain = itemBargain(item);
  if (mixedCurse) {
    // Cursed copies in a hidden mix turn plain; the stack stays unidentified (ETH-147).
    const c = hiddenCounts(item);
    setHiddenCounts(item, { plain: c.plain + c.cursed, blessed: c.blessed, cursed: 0 });
  } else {
    liftItemCurse(item);
  }
  // A blessed scroll can cleanse unseen gear in the pack without identifying it or announcing what changed.
  if (bargain !== undefined && !isItemIdentified(state, item)) return true;
  const name = itemName(state, item, actor);
  const retainedBargain = bargain === undefined ? null : bundleStatsText([bargain.curseBargain.cleansed]);
  emit({
    type: 'itemUncursed',
    actor: actor.id,
    item: item.def,
    name,
    slot,
    ...(retainedBargain === null ? {} : { retainedBargain }),
    floor: actor.floor,
    pos: { x: actor.pos.x, y: actor.pos.y },
  });
  return true;
}

/** `EffectHandler` for `{ kind: 'identify' }`: identifies one unidentified item, or all when `scope: 'all'` or blessed (`potency >= 1.5`). */
export const EFFECT_IDENTIFY: EffectHandler<'identify'> = {
  kind: 'identify',
  run(ctx, target, effect) {
    const all = effect.scope === 'all' || ctx.potency >= 1.5;
    // The same order the baseline reads by (`identifyCandidates`, ETH-155); Gear first leaves consumables alone, except on a read of everything.
    const gearOnly = !all && identifyGearOnlyHabit(target) !== undefined;
    const candidates = identifyCandidates(ctx.state, target, { gearOnly, includeIdentifyStacks: true }).map((t) => t.item);
    let any = false;
    for (const item of candidates) {
      if (isItemIdentified(ctx.state, item)) continue;
      if (identifyItemFor(ctx.state, target, item, 'effect', ctx.emit, false)) any = true;
      if (!all) break;
    }
    if (any) {
      for (const id of ctx.state.party) {
        const member = ctx.state.entities[id];
        if (member !== undefined) consolidatePack(member);
      }
    }
  },
};

/** Lift unprotected curses on worn gear and, for blessed or all-scope effects, pack items. */
export const EFFECT_UNCURSE: EffectHandler<'uncurse'> = {
  kind: 'uncurse',
  run(ctx, target, effect) {
    const all = effect.scope === 'all' || ctx.potency >= 1.5;
    for (const { slot, item } of wornItems(target)) {
      if (!protectedBargain(item)) uncurseItem(ctx.state, target, item, slot, ctx.emit);
    }
    if (all) {
      for (const item of inventoryOf(target)) {
        if (!protectedBargain(item)) uncurseItem(ctx.state, target, item, null, ctx.emit);
      }
      consolidatePack(target);
    }
  },
};

/** Domain effect handlers registered by `ITEMS_DOMAIN.effectHandlers`. */
export const ITEMS_EFFECT_HANDLERS: readonly EffectHandler[] = [
  EFFECT_IDENTIFY as EffectHandler,
  EFFECT_UNCURSE as EffectHandler,
];
