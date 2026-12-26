/** The events traps emit (ETH-046), part of the floors domain's. Each has wording in `ui/shell/logText/floors.ts`. */
import type { Pos } from '../../core';
import type { EventNames } from '../combat';
import type { EntityId, FloorId } from '../state';

export type TrapEvent =
  /**
   * The party learnt of the armed `trap` at `pos` on `floor`: `actor` noticed it or a search of theirs turned it up,
   * or the Tripwire Ledger marked it as `actor` arrived (ETH-046).
   */
  | { type: 'trapFound'; actor: EntityId; trap: string; floor: FloorId; pos: Pos; how: 'noticed' | 'searched' | 'marked' }
  /** `trap` went off on `actor`, who stood on it, was shoved onto it or, `disarming`, fumbled it. */
  | { type: 'trapSprung'; actor: EntityId; actorDef: string; trap: string; floor: FloorId; pos: Pos; disarming?: true; visible?: false; names?: EventNames }
  /** `actor` made `trap` safe. */
  | { type: 'trapDisarmed'; actor: EntityId; trap: string; floor: FloorId; pos: Pos };
