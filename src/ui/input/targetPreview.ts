/**
 * Cached targeting previews (ETH-206). The picker's cursor pulse redraws the map every animation
 * frame, and the banner renders on every cursor move, but the snapshot and the targeting state are
 * the same objects between those frames. Judging a cursor and working out the reachable tiles
 * cost several field-of-view passes, so each is done once per (snapshot, targeting) pair.
 *
 * Both caches hold one entry: there is one picker open at a time. A new snapshot or a new
 * targeting object (the cursor moved) misses, so a result is never stale.
 */
import type { Pos } from '../../core';
import type { Snapshot } from '../../sim';
import { evaluateCursor } from './targetEval';
import { reachableTiles, validTargetsFor } from './targetSight';
import type { CursorEvaluation, TargetingState } from './targeting';

let lastEval: { snap: Snapshot; targeting: TargetingState; value: CursorEvaluation } | null = null;

/** `evaluateCursor` at the picker's own cursor, computed once per snapshot and targeting state. */
export function cursorEvaluation(snap: Snapshot, targeting: TargetingState): CursorEvaluation {
  if (lastEval !== null && lastEval.snap === snap && lastEval.targeting === targeting) return lastEval.value;
  const value = evaluateCursor(snap, targeting, targeting.cursor);
  lastEval = { snap, targeting, value };
  return value;
}

/** The tiles the picker marks that depend on the aim but not on the cursor. */
export interface AimTiles {
  inRange: readonly Pos[];
  validTargets: readonly Pos[];
}

let lastAim: { snap: Snapshot; source: TargetingState['source']; key: string; value: AimTiles } | null = null;

/** Reachable tiles and legal targets; the cursor doesn't change them, so moving it reuses the result. */
export function aimTiles(snap: Snapshot, targeting: TargetingState): AimTiles {
  const key = `${targeting.actor}|${targeting.mode}|${targeting.range}|${targeting.radius}`;
  if (lastAim !== null && lastAim.snap === snap && lastAim.source === targeting.source && lastAim.key === key) {
    return lastAim.value;
  }
  const value: AimTiles = {
    inRange: targeting.mode === 'areaSelf' ? [] : reachableTiles(snap, targeting),
    validTargets: targeting.mode === 'tile' ? [] : validTargetsFor(snap, targeting),
  };
  lastAim = { snap, source: targeting.source, key, value };
  return value;
}
