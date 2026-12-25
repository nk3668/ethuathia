/**
 * How long a floor lasts: the area scaling the per-floor turn cap uses (`floorTurnCap`, ETH-230) and, on the same
 * scale, the Short Leash Omen's clock (ETH-067). Reading only; `shortLeash.ts` acts on the clock.
 */
import { FLOOR_HALLS, FLOOR_TYPES } from '../../content';
import { leashEffect } from '../stats/omenEffects';
import type { FloorId, RunState } from '../state';
import { floorTypeOf } from './dungeon';

const OLD_DELVE_FLOOR_AREA = FLOOR_HALLS.size.w * FLOOR_HALLS.size.h;

/**
 * `base` turns for a floor of the Old Delve's 64x32, scaled by floor `floorId`'s type and rounded to 100, never below
 * `base`. A hand-built floor, or no `floorId`, gets `base`. A joined bonus section (ETH-302) adds its area to the
 * floor's; a sealed one adds nothing.
 */
export function scaleByFloorArea(state: RunState, base: number, floorId?: FloorId): number {
  const type = floorId === undefined ? null : floorTypeOf(state, floorId);
  if (type === null || !FLOOR_TYPES.has(type)) return base;
  const { w, h } = FLOOR_TYPES.get(type).size;
  const section = state.floors[floorId as FloorId]?.section;
  const joined = section === undefined || section.stored !== undefined ? 0 : section.area.w * section.area.h;
  return Math.max(base, Math.round((base * (w * h + joined)) / (OLD_DELVE_FLOOR_AREA * 100)) * 100);
}

/** Where this visit to a floor stands under Short Leash. */
export interface LeashClock {
  /** Turns a visit to this floor lasts before the first pack. */
  limit: number;
  /** Turns between packs after that. */
  every: number;
  /** Turns since this visit began. */
  elapsed: number;
}

/**
 * The turn this visit to `floorId` began: when a living party member last arrived on it with none there
 * (`restartLeash`), else when the party first reached it.
 */
function visitStart(state: RunState, floorId: FloorId): number {
  return state.domains.floors.leash?.[floorId]?.since ?? state.domains.floors.arrived[floorId] ?? state.turn;
}

/** The Short Leash clock on `floorId`, or `undefined` with the Omen off. */
export function leashClock(state: RunState, floorId: FloorId): LeashClock | undefined {
  const effect = leashEffect(state);
  if (effect === undefined) return undefined;
  return { limit: scaleByFloorArea(state, effect.limit, floorId), every: effect.every, elapsed: state.turn - visitStart(state, floorId) };
}
