/**
 * The shapes shared by the floor generator and its steps (docs/ARCHITECTURE.md §3.6).
 */
import type { Def, Grid, Pos, Rng } from '../../core';
import type { DungeonDef, DungeonEcology } from '../../content';
import type { FloorPlan, PlannedItem } from '../floorText';

/** A rectangle of tiles: `x` and `y` are its top-left tile. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Bounds plus exact membership for an irregular room. Rectangular rooms omit `tiles`. */
export interface DraftRoom extends Rect {
  tiles?: readonly Pos[];
}

/**
 * What opt-in Omens (ETH-186), town bonuses and a branch's route type (ETH-413) change about how a
 * floor is built. Every field is optional: added amounts are 0 and multipliers 1 when left out. The
 * whole object is absent on a floor none of them touches, so generation takes the path it always did.
 */
export interface FloorRisk {
  /** Danger levels added when reading the template ramp (Stalker's Ledger). */
  templateShift?: number;
  /** Added to the chance a monster rolls elite traits, where the ramp is above 0 (`RunConfig.eliteBonus`, ETH-052). */
  eliteBonus?: number;
  /** Added to the out-of-depth chance (Stalker's Ledger). */
  oodBonus?: number;
  /** Added to the chance a piece of gear is cursed (Cursed Hoards). */
  curseBonus?: number;
  /** Added to the chance a potion or scroll is cursed (Cursed Hoards). */
  consumableCurseBonus?: number;
  /** Items left off each floor's loot (Cursed Hoards). */
  lootCut?: number;
  /** Added to the chance un-cursed gear is enchanted (Cursed Hoards, and Prospector's Eye, ETH-190). */
  enchantBonus?: number;
  /** Added to the floor's affix chance when that is above 0 (Prospector's Eye). */
  affixBonus?: number;
  /** Added to the chance of a special enchantment, after its cap (Prospector's Eye). */
  specialBonus?: number;
  /** Added to the highest enchantment loot can roll (Cursed Hoards). */
  enchantCapBonus?: number;
  /** Multiplier on each floor's room encounter threat budget (Teeming Dark). */
  budgetMul?: number;
  /** Extra corridor patrols added to each floor (Teeming Dark). */
  extraPatrols?: number;
  /** Multiplier on each floor's corridor patrols (a route type, ETH-413). */
  patrolMul?: number;
  /** Multiplier on the out-of-depth chance, before `oodBonus` (a route type). */
  oodMul?: number;
  /** Where an out-of-depth monster comes from when the floor's own ecology has nothing deeper (a route type). */
  deeperEcology?: DungeonEcology;
  /** No room group starts asleep (a route type). */
  noSleep?: true;
  /** Multiplier on the floor's scattered items, after `lootCut` (a route type). */
  lootMul?: number;
  /** Extra Mending draughts, never cursed (a route type). */
  extraPotions?: number;
}

/**
 * A floor being built. Steps change it in place. It is a `FloorPlan` (terrain, features and
 * starts) plus notes that later steps read, such as where the rooms are.
 */
export interface FloorDraft extends FloorPlan {
  /** `u8` grid of `Terrain` codes. Starts as all wall. */
  terrain: Grid;
  /** Room interiors, in the order they were laid out. */
  rooms: DraftRoom[];
  /** The depth of the floor being built (1 when not known, e.g. in tests). */
  depth: number;
  /** The effective Danger rating of the floor being built (defaults to `depth`). */
  danger: number;
  /** Adventurers the run sets out with (1 when not known): bigger parties meet more monsters (ETH-145). */
  partySize: number;
  /** Overrides `PARTY_SIZE_BUDGET_STEP` while generating this floor (tests and tuning runs). */
  partyBudgetStep?: number;
  /** The dungeon variant being built, if known (carries ecology & encounter curves). */
  dungeon?: DungeonDef;
  /** The run seed and floor id, when known (ETH-045): steps that need a stream of their own (`gen.caches`, affix rolls) name it from these. Absent in bare tests. */
  seed?: number;
  floorId?: string;
  /** What opt-in Omens change about this floor (ETH-186). Absent when none is on. */
  risk?: FloorRisk;
  /**
   * The floor's loot RNG (`lootRngState`), separate from the layout RNG every step gets, so
   * placing items never shifts the layout. Steps that place items draw only from this one.
   */
  loot: Rng;
  /** Items to place on the floor, in order (`gen.loot`). */
  items: PlannedItem[];
  /** Creatures to create with the floor (`FloorPlan.spawns`). */
  spawns: NonNullable<FloorPlan['spawns']>;
}

/** A step bound to checked parameters, ready to run. */
export type BoundGenStep = (draft: FloorDraft, rng: Rng) => void;

/** One generation step, as stored in `GEN_STEPS`. */
export interface GenStepDef extends Def {
  /** Optional additional size requirements beyond the wall border. */
  checkSize?(size: { readonly w: number; readonly h: number }): void;
  /** Checks `params` (`undefined` means all defaults) and returns the step bound to them. Throws on bad params. */
  bind(params: unknown): BoundGenStep;
}

/**
 * Builds a `GenStepDef` from a parser for its parameters and the step itself, so the step's
 * code sees typed parameters and never runs with unchecked ones.
 */
export function defineGenStep<P>(def: {
  id: string;
  name: string;
  description: string;
  tags?: string[];
  checkSize?: GenStepDef['checkSize'];
  parse(params: unknown): P;
  run(draft: FloorDraft, params: P, rng: Rng): void;
}): GenStepDef {
  const { id, name, description, tags = ['gen'], checkSize, parse, run } = def;
  return {
    id,
    name,
    description,
    tags,
    ...(checkSize === undefined ? {} : { checkSize }),
    bind(params) {
      const parsed = parse(params);
      return (draft, rng) => run(draft, parsed, rng);
    },
  };
}

/** The tiles inside `rect`, in row order. */
export function rectTiles(rect: Rect): Pos[] {
  const tiles: Pos[] = [];
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) tiles.push({ x, y });
  }
  return tiles;
}
