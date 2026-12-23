/** The events of the Collapsed Survey (ETH-307). Each has wording in `ui/shell/logText/floors.ts`. */
import type { Pos } from '../../core';
import type { EntityId, FloorId } from '../state';

export type SurveyEvent =
  /** `actor` read notes that chart floor `floor` (at `depth`), the floor below. */
  | { type: 'floorCharted'; actor: EntityId; floor: FloorId; depth: number }
  /** The notes' map of `floor` was laid over the party's map: on arriving there, or at once if it had been visited. */
  | { type: 'floorMapped'; actor: EntityId; floor: FloorId; depth: number }
  /** `actor` stepped into the camp of section `section` at `pos`, and `count` monsters came out of its walls. */
  | { type: 'ambushSprung'; actor: EntityId; section: string; count: number; floor: FloorId; pos: Pos };
