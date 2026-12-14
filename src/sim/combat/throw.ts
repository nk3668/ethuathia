/**
 * Throwing (ETH-195): the one action that puts a carried item's effects on an enemy rather than on
 * the user. A thrown item (`isThrown`: every effect has `to: 'other'`) is a flask of the `flask`
 * category with the `ranged` ability tag, plus `control` or `debuff` for what it does to the foe.
 *
 * A throw needs a hostile in sight within `THROW_RANGE` and never misses. The status can still be
 * resisted or blocked, and the impact can wake nearby sleepers.
 */
import { isThrown, ITEMS, STATUSES, THROW_RANGE } from '../../content';
import type { ActionDef } from '../actions';
import type { ActorEntity, EntityId } from '../state';
import { itemDef } from '../items/instance';
import { consumablePotency } from '../items/enchant';
import { inventoryOf, takeFromInventory } from '../items/inventory';
import { nameField } from '../items/name';
import { runEffect } from '../stats/effects';
import { alertMonsterOnDamage } from './groupAi';
import { namesOf } from './overlay';
import { canSee } from './roles';
import { distance, isHostile } from './rules';
import { makeNoise } from './sleep';

/** Throw the pack entry at `index` at the enemy `target`. */
export interface ThrowRequest {
  id: 'throw';
  index: number;
  target: EntityId;
  /** Set only by a player's throw order (ETH-246), for the trace. */
  order?: true;
}

const isIndex = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isEntityId = (v: unknown): v is EntityId => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

/** Why the pack entry at `index` can't be thrown, or `null` (the first half of `throw`'s validation; public: `ItemView.throwable`). */
export function throwItemReason(actor: ActorEntity, index: number): string | null {
  const entry = inventoryOf(actor)[index];
  if (entry === undefined) return 'There is no such item in the pack';
  return isThrown(itemDef(entry)) ? null : `${itemDef(entry).name} can't be thrown`;
}

export const THROW_ACTION: ActionDef<ThrowRequest> = {
  id: 'throw',
  name: 'Throw',
  description:
    `Throw one thrown item from your pack (a Thunderpod, Hobbling tar) at an enemy you can see up to ${THROW_RANGE} tiles away. ` +
    'It never misses, and is used up. Items meant for the user (potions, scrolls, food) are used, not thrown.',
  tags: [],
  cost: 100,
  parse: (raw) => {
    if (!isIndex(raw.index)) return 'The pack index must be a whole number from 0';
    if (!isEntityId(raw.target)) return 'The target must be an entity id';
    return { id: 'throw', index: raw.index, target: raw.target, ...(raw.order === true ? { order: true as const } : {}) };
  },
  validate: ({ state, actor }, { index, target }) => {
    const itemReason = throwItemReason(actor, index);
    if (itemReason !== null) return itemReason;
    const t = state.entities[target];
    if (t?.actor === undefined || t.actor.hp <= 0 || !isHostile(actor, t)) return 'There is no enemy to throw at there';
    if (distance(t.pos, actor.pos) > THROW_RANGE || !canSee(state, actor, t)) return 'That enemy is out of sight or range';
    return null;
  },
  execute: ({ state, actor, emit }, { index, target }) => {
    const t = state.entities[target];
    const entry = inventoryOf(actor)[index];
    if (t?.actor === undefined || entry === undefined) return;
    const { floor, pos: { x, y } } = t;
    const impact = { x, y };
    const def = ITEMS.get(entry.def);
    const thrown = takeFromInventory(actor, index, 1, state);
    emit({
      type: 'thrown',
      actor: actor.id,
      actorDef: actor.def,
      target: t.id,
      targetDef: t.def,
      item: def.id,
      ...nameField(state, thrown, actor),
      floor,
      pos: impact,
      ...namesOf(actor, t),
    });
    const ctx = { state, emit, self: actor.id, other: t.id, source: def.id, potency: consumablePotency(thrown), origin: { kind: 'consumable' as const, actor: actor.id } };
    let landedHarmfulStatus = false;
    for (const effect of def.bundle?.effects ?? []) {
      const applied = runEffect(ctx, effect);
      if (effect.kind === 'applyStatus' && applied === true && STATUSES.get(effect.status).harmful) {
        landedHarmfulStatus = true;
      }
    }
    if (landedHarmfulStatus) alertMonsterOnDamage(state, t as ActorEntity, actor, emit);
    makeNoise(state, floor, impact, emit, actor);
  },
};
