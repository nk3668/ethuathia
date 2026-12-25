/**
 * What the party and the UI learn about strata (ETH-229): the entry event and the snapshot's
 * stratum names. Hand-built floors (test maps, `floorText`) have no theme, so they show none.
 */
import { STRATA } from '../../content';
import type { Emit } from '../events';
import type { FloorId, RunState } from '../state';
import { floorTypeOf } from './dungeon';
import { announceScouting } from './forkSigns';
import { routeFloorId } from './route';
import { routeTypeOn } from './routeTypes';
import { floorSpan } from './stratum';

/** The stratum of a floor the party has reached, and on a fork's branch its route type (ETH-413). */
export interface ReachedStratum {
  id: string;
  name: string;
  description: string;
  routeType?: string;
}

/**
 * Emits `stratumEntered` when `floorId` (at `depth`) is the first floor of its stratum and has just
 * been reached for the first time: the log line and the Codex discovery. Quiet anywhere else. With scouting, the
 * signs of a fork below that stratum are said with it (ETH-417).
 */
export function announceStratum(state: RunState, floorId: FloorId, depth: number, firstVisit: boolean, emit: Emit): void {
  const span = floorSpan(state, floorId);
  if (span === undefined || !firstVisit || span.from !== depth) return;
  if (!STRATA.has(span.stratum) || floorTypeOf(state, floorId) === null) {
    // A hand-built floor has no stratum to name, but the fork below it is as real.
    announceScouting(state, depth, emit);
    return;
  }
  const { name, arrivalFragments } = STRATA.get(span.stratum);
  emit({ type: 'stratumEntered', floor: floorId, depth, stratum: span.stratum, name, ...(arrivalFragments === undefined ? {} : { fragments: arrivalFragments }) });
  const route = routeTypeOn(state, floorId);
  if (route !== undefined) emit({ type: 'routeFollowed', floor: floorId, depth, routeType: route.id, name: route.name });
  announceScouting(state, depth, emit);
}

/** The stratum of each generated floor depth reached so far (1 to `deepest`), for the snapshot. Never a floor not yet reached. */
export function reachedStrata(state: RunState): Record<number, ReachedStratum> {
  const out: Record<number, ReachedStratum> = {};
  for (let d = 1; d <= state.domains.floors.deepest; d++) {
    const floorId = routeFloorId(state, d);
    const span = floorSpan(state, floorId);
    if (span === undefined || !STRATA.has(span.stratum) || floorTypeOf(state, floorId) === null) continue;
    const def = STRATA.get(span.stratum);
    const route = routeTypeOn(state, floorId);
    out[d] = { id: def.id, name: def.name, description: def.description, ...(route === undefined ? {} : { routeType: route.id }) };
  }
  return out;
}
