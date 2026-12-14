/**
 * The party stash (ETH-245, the Smithy's Quartermaster's Cache, built on ETH-216's Bucket Brigade): one run-scoped
 * container the whole party shares, `ItemsState.stash`, present only when the run has the node (`RunConfig.stash`).
 * Packs and carry limits stay as they are; the stash is extra room.
 *
 * - **Room:** `stashLimit` is the pooled carry limit of the living party times the node's share (1). It shrinks when
 *   someone dies; nothing is lost, but nothing more goes in until there is room again. Weight is `weight * qty` as in packs.
 * - **What goes in:** gear and potions only (`isHandable`), never worn gear. Kit marks, hidden mixes, identification and curses
 *   travel with the item; the player's `chosen` mark is cleared on the way in, as for a drop.
 * - **Who and when:** a living adventurer, as their own turn and with no adjacency. Putting in and wearing from the stash
 *   (`depositReason`, `equipStashReason`) wait for a calm moment; taking out and quaffing do not.
 * - **Secrecy:** every choice reads what the party knows (`docs/ARCHITECTURE.md` §11.6), and names are `itemName` as the
 *   carrier sees them. Nothing here draws a random number, except that a part of a mixed stack comes off by the seeded
 *   loot draw, as for a drop.
 *
 * The actions are in `stashActions.ts`, the baseline rules in `stashRules.ts`, the stairs pass and the view in `stashPass.ts`.
 */
import { clonePlain } from '../../core';
import { addToStacks, itemDef, itemWeight } from './instance';
import type { ItemInstance } from './instance';
import { isInstanceTypeKnown } from './identify';
import { addToInventory, carryLimit, carryWeight, takeFromInventory, takeFromList } from './inventory';
import { isHandable } from './handover';
import { nameField } from './name';
import { visibleThreats } from '../combat/threat';
import type { Emit } from '../events';
import type { ActorEntity, Entity, RunState } from '../state';

/** The share of the living party's pooled carry limit the stash holds, with the node owned. */
export const STASH_SHARE = 1;

/** The stash's share, or `null` when the run doesn't have the node. */
export function stashShare(state: RunState): number | null {
  const share = state.config.stash;
  return typeof share === 'number' && share > 0 ? share : null;
}

/** What is in the stash (read only), or nothing without the node. */
export function stashItems(state: RunState): readonly ItemInstance[] {
  return state.domains.items.stash ?? [];
}

/** The stash's own list, made if the run has the node. Only callers that change it use this. */
export function stashList(state: RunState): ItemInstance[] {
  return (state.domains.items.stash ??= []);
}

/** The living party adventurers, in party order. */
export function livingMembers(state: RunState): ActorEntity[] {
  return state.party.flatMap((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && e.adventurer !== undefined ? [e as ActorEntity] : [];
  });
}

/** How much the stash can hold: the share of the living party's pooled carry limits, rounded down. */
export function stashLimit(state: RunState): number {
  const share = stashShare(state);
  if (share === null) return 0;
  return Math.floor(share * livingMembers(state).reduce((sum, m) => sum + carryLimit(state, m), 0));
}

/** The weight in the stash. */
export function stashWeight(state: RunState): number {
  return stashItems(state).reduce((sum, item) => sum + itemWeight(item), 0);
}

/** How much more fits: 0 while the limit has shrunk below what is held. */
export function stashRoom(state: RunState): number {
  return Math.max(0, stashLimit(state) - stashWeight(state));
}

const nameOf = (e: Entity): string => e.adventurer?.name ?? String(e.id);

/** True if `actor` carries `qty` more of `item` without being overloaded. */
export function packHasRoom(state: RunState, actor: Entity, item: ItemInstance, qty: number): boolean {
  return carryWeight(state, actor) + itemDef(item).weight * qty <= carryLimit(state, actor);
}

/** No enemy in sight: the moment the stash allows putting in and wearing. */
export function isCalm(state: RunState, actor: Entity): boolean {
  return actor.actor === undefined || visibleThreats(state, actor as ActorEntity).length === 0;
}

const CALM = 'Not while an enemy is in sight';

/** Why `actor` can't take a stash action at all, or `null`. */
function whyNotStash(state: RunState, actor: Entity): string | null {
  if (stashShare(state) === null) return 'The party has no stash';
  if (actor.actor === undefined || actor.adventurer === undefined || !state.party.includes(actor.id)) return 'Only a party member can use the stash';
  if (actor.actor.hp <= 0) return `${nameOf(actor)} is dead`;
  return null;
}

const countOk = (qty: number, max: number): boolean => Number.isSafeInteger(qty) && qty >= 1 && qty <= max;

/**
 * Why `actor` can't put `qty` of the pack entry at `index` in the stash, or `null`. `calm` is false for the free pass
 * on the stairs, which takes no turn.
 */
export function depositReason(state: RunState, actor: Entity, index: number, qty: number, calm = true): string | null {
  const base = whyNotStash(state, actor);
  if (base !== null) return base;
  const entry = actor.inventory?.items[index];
  if (entry === undefined) return 'There is no such item in the pack';
  if (!countOk(qty, entry.qty)) return `There are only ${entry.qty} to stash`;
  if (!isHandable(entry)) return 'That kind of item can’t go in the stash (only gear and potions)';
  if (calm && !isCalm(state, actor)) return CALM;
  const need = itemWeight({ ...entry, qty });
  if (need > stashRoom(state)) return `The stash is full: ${stashWeight(state)} of ${stashLimit(state)}`;
  return null;
}

/** Why `actor` can't take `qty` of the stash entry at `stashIndex` into their pack, or `null`. */
export function withdrawReason(state: RunState, actor: Entity, stashIndex: number, qty: number): string | null {
  const base = whyNotStash(state, actor);
  if (base !== null) return base;
  const entry = stashItems(state)[stashIndex];
  if (entry === undefined) return 'There is no such item in the stash';
  if (!countOk(qty, entry.qty)) return `There are only ${entry.qty} in the stash`;
  if (!packHasRoom(state, actor, entry, qty)) return `${nameOf(actor)}’s pack is full: ${carryWeight(state, actor)} of ${carryLimit(state, actor)}`;
  return null;
}

/** How a move came about, for the log. */
export interface StashHow {
  how: 'turn' | 'swap';
  by: 'ai' | 'order';
  /** The reason the AI gave it, from what the party knows. */
  why?: string;
}

/** Puts `item` into the stash and emits `itemStashed`. The caller has checked room and handability. */
export function depositInstance(state: RunState, actor: Entity, item: ItemInstance, emit: Emit, how: StashHow): void {
  const copy = clonePlain(item);
  // The player's mark is about this adventurer's pack (ETH-215).
  delete copy.chosen;
  const typeKnown = isInstanceTypeKnown(state, copy);
  const named = nameField(state, copy, actor);
  addToStacks(stashList(state), copy);
  emit({
    type: 'itemStashed',
    actor: actor.id,
    item: copy.def,
    ...named,
    ...(typeKnown ? {} : { identified: false as const }),
    qty: copy.qty,
    used: stashWeight(state),
    limit: stashLimit(state),
    how: how.how,
    by: how.by,
    ...(how.why === undefined ? {} : { why: how.why }),
    floor: actor.floor,
    pos: { x: actor.pos.x, y: actor.pos.y },
  });
}

/** Moves `qty` of the pack entry at `index` into the stash and says so. The caller has checked `depositReason`. */
export function depositItem(state: RunState, actor: Entity, index: number, qty: number, emit: Emit, how: StashHow): void {
  depositInstance(state, actor, takeFromInventory(actor, index, qty, state), emit, how);
}

/** What a stash piece is taken for: into the pack, to be worn, or to be drunk. */
export type TakeUse = 'equip' | 'quaff';

/** Takes `qty` of the stash entry at `stashIndex` out of the stash. The caller says where it goes and has checked the reason. */
export function takeOutOfStash(state: RunState, stashIndex: number, qty: number): ItemInstance {
  const taken = takeFromList(state.domains.items.stash, stashIndex, qty, state, `The stash has no entry ${stashIndex}`);
  delete taken.chosen;
  return taken;
}

/** Says `actor` took `item` out of the stash (`use` when it is to be worn or drunk straight away). */
export function emitTaken(state: RunState, actor: Entity, item: ItemInstance, emit: Emit, how: StashHow, use?: TakeUse): void {
  emit({
    type: 'itemTaken',
    actor: actor.id,
    item: item.def,
    ...nameField(state, item, actor),
    ...(isInstanceTypeKnown(state, item) ? {} : { identified: false as const }),
    qty: item.qty,
    how: how.how,
    by: how.by,
    ...(how.why === undefined ? {} : { why: how.why }),
    ...(use === undefined ? {} : { use }),
    floor: actor.floor,
    pos: { x: actor.pos.x, y: actor.pos.y },
  });
}

/** Moves `qty` of the stash entry at `stashIndex` into `actor`'s pack and says so. The caller has checked `withdrawReason`. */
export function withdrawItem(state: RunState, actor: Entity, stashIndex: number, qty: number, emit: Emit, how: StashHow): void {
  const taken = takeOutOfStash(state, stashIndex, qty);
  addToInventory(actor, taken);
  emitTaken(state, actor, taken, emit, how);
}

/** A copy of `actor` whose pack is `items` and whose worn gear is the same object, so the pack rules can be run on a list (the stash) without moving anything. */
export function withPack(actor: ActorEntity, items: ItemInstance[]): ActorEntity {
  return { ...actor, inventory: { ...(actor.inventory ?? { items: [] }), items } };
}
