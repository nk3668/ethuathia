/**
 * Effective floor layout wording for a dungeon definition, shared by Prepare and the Dungeon Codex
 * (ETH-340). Reads `reachableFloorTypes([def])` so it mirrors floor generation
 * (`stratum.floorType ?? dungeon.floorType`), never inspects a run, seed, rolled depth, or
 * discovery state, and never enumerates individual strata or floor types for a mixed dungeon.
 */
import { findDef, reachableFloorTypes } from '../content';
import type { DungeonDef } from '../content';

export interface DungeonFloorLayout {
  /** Single floor type id when every reachable floor shares one layout, else `null`. */
  readonly floorTypeId: string | null;
  /** Short label shown in Prepare and the Codex `Floors` field. */
  readonly label: string;
  /** Tooltip/hint text explaining the `Floors` field. */
  readonly hint: string;
}

export const VARIED_FLOORS_LABEL = 'Varied floors';
export const VARIED_FLOORS_HINT = 'Its depths use different kinds of floor, found by going down.';

/** Resolves a dungeon's effective floor layout label and hint from its content definition alone. */
export function dungeonFloorLayout(def: DungeonDef): DungeonFloorLayout {
  const types = [...reachableFloorTypes([def])];
  const [only] = types;
  if (types.length === 1 && only !== undefined) {
    return {
      floorTypeId: only,
      label: findDef(only)?.name ?? only,
      hint: 'The kind of floor it is built from.',
    };
  }
  return {
    floorTypeId: null,
    label: VARIED_FLOORS_LABEL,
    hint: VARIED_FLOORS_HINT,
  };
}
