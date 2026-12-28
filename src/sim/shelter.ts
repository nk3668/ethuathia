/**
 * Shelter (ETH-305): a `curtain` feature hangs across the single opening of a clearing. The curtain's
 * tile and the clearing behind it are sheltered: only actors on the party's side may stand there. The curtain blocks
 * sight both ways, and like a doorway it is only walked through straight on.
 *
 * Enforced in `stepBlocker` (every step and push), `floorPathGrid` (monster pathing), `spawnMonster`
 * and the spawn pickers, `sightBlockers` and `zoneTiles`, and checked by the `floors.shelter`
 * invariant (`sim/floors/elderGrove.ts`). A leaf module: `coreActions.ts` and `goalMap.ts`
 * import it.
 */
import type { Pos } from '../core';
import type { FloorId, RunState } from './state';

/** A curtain: where it hangs, and the clearing behind it. */
export interface Curtain {
  readonly pos: Pos;
  readonly inside: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
}

const NONE: readonly Curtain[] = [];

/** The curtains on a floor: none on almost every floor, and then nothing is allocated. */
export function curtainsOn(state: RunState, floorId: FloorId): readonly Curtain[] {
  let found: Curtain[] | undefined;
  for (const id of state.floors[floorId]?.entities ?? []) {
    const e = state.entities[id];
    if (e?.feature?.kind === 'curtain') (found ??= []).push({ pos: e.pos, inside: e.feature.inside });
  }
  return found ?? NONE;
}

/** True if a curtain hangs on `(x, y)`: it hides what is past it, but whoever stands on it is in the open. */
export function onCurtain(curtains: readonly Curtain[], x: number, y: number): boolean {
  for (const { pos } of curtains) if (pos.x === x && pos.y === y) return true;
  return false;
}

/** True if `(x, y)` is in a clearing behind a curtain. */
export function inClearing(curtains: readonly Curtain[], x: number, y: number): boolean {
  for (const { inside: r } of curtains) if (x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h) return true;
  return false;
}

/** True if no monster may stand on `pos`: a curtain's tile or the clearing behind one. */
export function isSheltered(state: RunState, floorId: FloorId, pos: Pos): boolean {
  const curtains = curtainsOn(state, floorId);
  return curtains !== NONE && (onCurtain(curtains, pos.x, pos.y) || inClearing(curtains, pos.x, pos.y));
}
