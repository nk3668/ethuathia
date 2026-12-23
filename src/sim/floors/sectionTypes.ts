/**
 * The shapes of bonus section generation (ETH-302): what a layout builder is given.
 */
import type { Def, Grid, Pos, Rng } from '../../core';
import type { DungeonDef } from '../../content';
import type { FloorPlan, PlannedItem } from '../floorText';
import type { FloorRisk } from '../gen/types';
import type { FloorId, SectionAmbush, SectionArea, SectionSide } from '../state';

/** What a floor's section is built for. */
export interface SectionFloorContext {
  readonly depth: number;
  readonly danger: number;
  /** The dungeon as this floor sees it (its stratum's ecology and encounters). */
  readonly dungeon: DungeonDef;
  readonly risk?: FloorRisk;
  readonly partySize: number;
}

/**
 * A section being built. All positions are joined-floor coordinates (the floor as it will be once
 * `joinSection` runs), so homes, patrols and items need no moving later.
 */
export interface SectionDraft extends SectionFloorContext {
  /** `u8` grid of `Terrain` codes, the size of the joined floor, all wall. Only the inside of `area` may be changed. */
  readonly terrain: Grid;
  /** Where the section goes, its rock border included. */
  readonly area: SectionArea;
  readonly side: SectionSide;
  /** The first tile inside, at the end of the tunnel: on the left edge for `right`, the top edge for `below`. Must be floor, and every open tile must be reachable from it. */
  readonly entrance: Pos;
  readonly seed: number;
  readonly floorId: FloorId;
  /** The run's mini-boss floors (`miniBossFloors`), for `rollExclusive`. */
  readonly bossFloors: readonly number[];
  /** The ids of every floor at this depth (`siblingFloors`), for `rollExclusive`. */
  readonly siblings: readonly string[];
  /** Exclusive artifacts already carried by this floor's monsters, for `rollExclusive`. */
  readonly claimed: readonly string[];
  /** The section's area over its area beside the smallest floor, 1 or more: scale monster counts by it. */
  readonly scale: number;
  /** The first monster group id the floor's own monsters don't use. */
  readonly nextGroupId: number;
  /** The section's own layout stream. */
  readonly rng: Rng;
  /** The section's own loot stream. */
  readonly loot: Rng;
  features: FloorPlan['features'];
  items: PlannedItem[];
  spawns: NonNullable<FloorPlan['spawns']>;
  /** Where the type's `ambush` is sprung and where it comes out (ETH-307). Left out for a type with none. */
  ambush?: SectionAmbush;
}

/** A layout builder, as stored in `SECTION_BUILDERS`. Must be deterministic from the draft alone. */
export interface SectionBuilderDef extends Def {
  build(draft: SectionDraft): void;
}
