/**
 * Throw orders (ETH-246): the player orders an adventurer to throw a flask from their pack without possessing them.
 * Built on the gear order path (`orderGear` with `order: 'throw'`, one slot on `AiPart.order`): `orderThrow` checks it
 * with the `throw` action's own validation, `takeThrowOrder` carries it out as the next action, ahead of the rules.
 *
 * - **Aim:** a `target` the player picked on the map, or the nearest enemy the thrower sees within `THROW_RANGE`, chosen
 *   on the turn (ties by lowest id, no randomness). Only enemies the thrower sees are ever chosen or named.
 * - **Picked target gone** (dead, out of sight or range) on the turn: the nearest visible enemy is thrown at instead, and
 *   the log says so; with none, the order is dropped without spending the turn.
 * - **Held:** given with no enemy in sight, the order waits (the adventurer acts as usual) and fires on the first turn an
 *   enemy is in sight. It lasts until it fires, is cancelled or replaced, or the item leaves the pack; floors, possession
 *   and stuns do not clear it.
 *
 * The item is matched by `instanceFingerprint(item, false)` (never in an event); names are `itemName` as the thrower sees
 * them, with no def id while the type is unknown (docs/ARCHITECTURE.md §11.6).
 */
import { THROW_RANGE } from '../../content';
import { validateAction } from '../actions';
import type { ActionRequest } from '../actions';
import type { ThrowOrderAim } from '../coreEvents';
import { monsterName, namesOf, shownName } from '../combat/overlay';
import { distance, visibleEnemies } from '../combat/rules';
import { throwItemReason } from '../combat/throw';
import type { Emit } from '../events';
import { isInstanceTypeKnown } from '../items/identify';
import type { ItemInstance } from '../items/instance';
import { instanceFingerprint, inventoryOf } from '../items/inventory';
import { itemName, theName } from '../items/name';
import type { ActorEntity, Entity, RunState } from '../state';
import { PLAYER_RULE } from './possession';
import type { AiPart, GearOrder } from './types';

export type ThrowGearOrder = Extract<GearOrder, { kind: 'throw' }>;

/** The enemy `actor` would throw at now: the nearest one it sees within `THROW_RANGE` (ties by id), or `undefined`. */
export function nearestThrowTarget(state: RunState, actor: ActorEntity): ActorEntity | undefined {
  return visibleEnemies(state, actor).find((e) => e.actor.hp > 0 && distance(e.pos, actor.pos) <= THROW_RANGE);
}

/** An enemy as the log names it: "the gloam rat", or a unique's own name. */
function foeText(e: Entity): string {
  return shownName(e)?.proper === true ? monsterName(e) : `the ${monsterName(e).toLowerCase()}`;
}

/** The index in `actor`'s pack of `order`'s item (at its old index, else wherever it sits now), or -1. */
function findIndex(actor: Entity, order: ThrowGearOrder): number {
  const pack = inventoryOf(actor);
  const at = (i: number) => pack[i] !== undefined && instanceFingerprint(pack[i] as ItemInstance, false) === order.fingerprint;
  return at(order.index) ? order.index : pack.findIndex((_, i) => at(i));
}

/** The order command's throw branch: validate, store (replacing any earlier order) and say so. `null` on success, else the refusal. */
export function orderThrow(state: RunState, actor: ActorEntity & { ai: AiPart }, raw: Readonly<Record<string, unknown>>, emit: Emit): string | null {
  if (typeof raw.index !== 'number' || !Number.isSafeInteger(raw.index) || raw.index < 0) return 'The pack index must be a whole number from 0';
  const itemReason = throwItemReason(actor, raw.index);
  if (itemReason !== null) return itemReason;
  const entry = inventoryOf(actor)[raw.index] as ItemInstance;
  let stored: ThrowGearOrder = { kind: 'throw', fingerprint: instanceFingerprint(entry, false), index: raw.index };
  let aim: ThrowOrderAim;
  if (raw.target !== undefined) {
    if (typeof raw.target !== 'number' || !Number.isSafeInteger(raw.target) || raw.target <= 0) return 'The target must be an entity id';
    const reason = validateAction(state, actor, { id: 'throw', index: raw.index, target: raw.target, order: true });
    if (reason !== null) return reason;
    const target = state.entities[raw.target] as Entity;
    const shown = shownName(target);
    stored = { ...stored, target: raw.target, targetDef: target.def, targetName: foeText(target), ...(shown === undefined ? {} : { targetShown: shown }) };
    aim = { mode: 'target', target: target.id, targetDef: target.def, ...namesOf(target) };
  } else if (nearestThrowTarget(state, actor) !== undefined) {
    aim = { mode: 'nearest' };
  } else {
    stored = { ...stored, held: true };
    aim = { mode: 'held' };
  }
  const replaced = actor.ai.order !== undefined;
  actor.ai.order = stored;
  emit({
    type: 'gearOrdered',
    actor: actor.id,
    order: 'throw',
    ...(replaced ? { replaced: true as const } : {}),
    ...(isInstanceTypeKnown(state, entry) ? { item: entry.def } : {}),
    name: itemName(state, entry, actor),
    throwAt: aim,
  });
  return null;
}

/**
 * The engine's look at a pending throw order on the adventurer's turn: the throw as the action to take (traced as the
 * player's), or `null`: held (the order stays), or dropped with a `gearOrderDropped` event (the order is cleared).
 * No turn is spent either way.
 */
export function takeThrowOrder(state: RunState, actor: ActorEntity & { ai: AiPart }, order: ThrowGearOrder, emit: Emit): ActionRequest | null {
  const drop = (note: string): null => {
    delete actor.ai.order;
    emit({ type: 'gearOrderDropped', actor: actor.id, note });
    return null;
  };
  const index = findIndex(actor, order);
  const entry = inventoryOf(actor)[index];
  if (entry === undefined) return drop('the item is no longer in the pack');
  const itemReason = throwItemReason(actor, index);
  if (itemReason !== null) return drop(itemReason);

  const picked = order.target === undefined ? undefined : state.entities[order.target];
  const stillGood = picked !== undefined && validateAction(state, actor, { id: 'throw', index, target: picked.id, order: true }) === null;
  let target: Entity | undefined = stillGood ? picked : undefined;
  let note = '';
  if (target === undefined) {
    target = nearestThrowTarget(state, actor);
    // Nothing in sight: a held order waits; a picked one is dropped.
    if (target === undefined) return order.target === undefined ? null : drop('no enemy in sight to throw at');
    if (order.target !== undefined) {
      // A dead monster may be gone from the state already: then it is named as the player saw it when picking.
      const dead = picked?.actor === undefined || picked.actor.hp <= 0;
      const was = picked === undefined ? (order.targetName ?? 'the target') : foeText(picked);
      // One already reaped from the state is named by what was saved with the order (ETH-288).
      const reaped = picked === undefined && order.targetShown !== undefined ? { [order.target]: order.targetShown } : {};
      const names = { ...reaped, ...namesOf(...(picked === undefined ? [target] : [picked, target])).names };
      emit({ type: 'throwOrderRedirected', actor: actor.id, from: order.target, fromDef: picked?.def ?? order.targetDef ?? target.def, to: target.id, toDef: target.def, why: dead ? 'dead' : 'unseen', ...(Object.keys(names).length === 0 ? {} : { names }) });
      note = `; ${was} is ${dead ? 'dead' : 'out of sight'}, throwing at ${foeText(target)} instead`;
    }
  }
  const request: ActionRequest = { id: 'throw', index, target: target.id, order: true };
  const reason = validateAction(state, actor, request);
  if (reason !== null) return drop(reason);
  delete actor.ai.order;
  const first = order.held === true ? ' (first enemy in sight)' : '';
  const detail = `Your order: throw ${theName(itemName(state, entry, actor))} at ${foeText(target)}${first}${note}`;
  actor.ai.memory.intent = { rule: { ...PLAYER_RULE }, action: 'throw', detail };
  emit({ type: 'ruleFired', actor: actor.id, rule: { ...PLAYER_RULE }, condition: 'player', action: 'throw', detail });
  return request;
}

/** A pending throw order in words, for the pack view: "throw the Thunderpod at the gloam rat". */
export function throwOrderText(state: RunState, actor: Entity, order: ThrowGearOrder): string {
  const item = inventoryOf(actor)[findIndex(actor, order)];
  const what = item === undefined ? 'an item' : theName(itemName(state, item, actor));
  const t = order.target === undefined ? undefined : state.entities[order.target];
  const at = t?.actor !== undefined && t.actor.hp > 0 ? foeText(t) : order.held === true ? 'the first enemy in sight' : 'the nearest enemy';
  return `throw ${what} at ${at}`;
}
