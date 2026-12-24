/**
 * Declined tiles (ETH-407, from ETH-327). `act.pick_up` walks to what the party's memory of a tile says lies there, and judges the
 * real item once it stands on it. Should the two ever disagree (the memory dropped something the real item shows, as before
 * ETH-319), the actor would walk off, see the tile as wanted again and come back. `checkDeclinedTile` remembers such a tile for
 * the rest of the floor. It records only a disagreement, so a run without one is unchanged.
 */
import type { Pos } from '../../core';
import { ITEMS } from '../../content';
import { getFloor } from '../entities';
import { itemsAt, knownAsItem, knownItems, wantsItem } from '../items/inventory';
import type { AiActor, AiCtx, AiMemory } from './types';

/** Forgets another floor's tiles, and records the actor's own tile if the party's memory of it promises more than is there. */
export function checkDeclinedTile({ state, actor }: AiCtx): void {
  const memory = actor.ai.memory;
  if (memory.declined !== undefined && memory.declined.floor !== actor.floor) delete memory.declined;
  const { x, y } = actor.pos;
  const known = knownItems(state, actor.floor)[y * getFloor(state, actor.floor).terrain.width + x];
  if (known === undefined || declinedTiles(actor).some((p) => p.x === x && p.y === y)) return;
  if (!known.some((k) => ITEMS.has(k.def) && wantsItem(state, actor, knownAsItem(k)))) return;
  if (itemsAt(state, actor.floor, actor.pos).some((e) => wantsItem(state, actor, e.item))) return;
  memory.declined ??= { floor: actor.floor, tiles: [] };
  memory.declined.tiles.push({ x, y });
}

/** The tiles of its current floor `actor` has declined. */
export function declinedTiles(actor: AiActor): readonly Pos[] {
  const declined = actor.ai.memory.declined;
  return declined !== undefined && declined.floor === actor.floor ? declined.tiles : [];
}

/** What is wrong with `memory.declined`, or null (the engine invariant). */
export function declinedProblem(memory: AiMemory, arrived: Readonly<Record<string, number>>): string | null {
  const declined = memory.declined;
  if (declined === undefined) return null;
  if (typeof declined.floor !== 'string' || arrived[declined.floor] === undefined) return 'has declined tiles on a floor never reached';
  if (!Array.isArray(declined.tiles) || declined.tiles.length === 0) return 'has invalid declined.tiles';
  const whole = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
  return declined.tiles.every((p) => whole(p?.x) && whole(p?.y)) ? null : 'has an invalid declined tile';
}
