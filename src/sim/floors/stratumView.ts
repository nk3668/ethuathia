/**
 * What the party and the UI learn about strata (ETH-229): the entry event and the snapshot's
 * stratum names. Hand-built floors (test maps, `floorText`) have no theme, so they show none.
 */
import { STRATA } from '../../content';
import type { Emit } from '../events';
import type { FloorId, RunState } from '../state';
import { floorTypeOf } from './dungeon';
import { routeFloorId } from './route';
import { floorSpan } from './stratum';

/**
 * Emits `stratumEntered` when `floorId` (at `depth`) is the first floor of its stratum and has just
 * been reached for the first time: the log line and the Codex discovery. Quiet anywhere else.
 */
export function announceStratum(state: RunState, floorId: FloorId, depth: number, firstVisit: boolean, emit: Emit): void {
  const span = floorSpan(state, floorId);
  if (span === undefined || !firstVisit || span.from !== depth || !STRATA.has(span.stratum) || floorTypeOf(state, floorId) === null) return;
  const { name, arrivalFragments } = STRATA.get(span.stratum);
  emit({ type: 'stratumEntered', floor: floorId, depth, stratum: span.stratum, name, ...(arrivalFragments === undefined ? {} : { fragments: arrivalFragments }) });
}

/** The stratum of each generated floor depth reached so far (1 to `deepest`), for the snapshot. Never a floor not yet reached. */
export function reachedStrata(state: RunState): Record<number, { id: string; name: string; description: string }> {
  const out: Record<number, { id: string; name: string; description: string }> = {};
  for (let d = 1; d <= state.domains.floors.deepest; d++) {
    const floorId = routeFloorId(state, d);
    const span = floorSpan(state, floorId);
    if (span === undefined || !STRATA.has(span.stratum) || floorTypeOf(state, floorId) === null) continue;
    const def = STRATA.get(span.stratum);
    out[d] = { id: def.id, name: def.name, description: def.description };
  }
  return out;
}
