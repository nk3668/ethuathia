/**
 * Floor types (docs/ARCHITECTURE.md §3.6): how a floor is built, as an ordered list of generation
 * steps with parameters. The steps themselves are code in `src/sim/gen`; a floor type names them
 * by id. Validation checks the ids against the sim's `GEN_STEPS` (a ref of kind
 * `generation step`), and the sim's `validateGame` also checks each step's parameters.
 */
import { z } from 'zod';
import { Registry } from '../core';
import type { Def } from '../core';
import type { ContentKind } from './kind';
import { defShape, idSchema } from './schema';

/** One step of a floor type: a generation step id and its parameters (defaults when left out). */
export interface FloorStepRef {
  /** Id of a generation step, e.g. `gen.rooms`. */
  readonly step: string;
  readonly params?: unknown;
}

export interface FloorTypeDef extends Def {
  /** Size of the floor in tiles, border included. */
  readonly size: { readonly w: number; readonly h: number };
  /** Run in order on an all-wall floor. */
  readonly steps: readonly FloorStepRef[];
}

export const FLOOR_TYPES = new Registry<FloorTypeDef>('floor type');

/** The smallest floor side: room for a wall border round one floor tile. */
const side = z.number().int('must be a whole number').min(3, 'must be at least 3');

export const FLOOR_TYPE_KIND: ContentKind<FloorTypeDef> = {
  registry: FLOOR_TYPES,
  schema: z.strictObject({
    ...defShape('floor'),
    size: z.strictObject({ w: side, h: side }),
    steps: z.array(z.strictObject({ step: idSchema('gen'), params: z.unknown().optional() })).min(1, 'needs at least one step'),
  }),
  refs: (def) => def.steps.map((s, i) => ({ path: `steps[${i}].step`, kind: 'generation step', id: s.step })),
};

/** Registers a floor type and returns it. Its shape is checked by `validateContent`. */
export function defineFloorType(def: FloorTypeDef): FloorTypeDef {
  return FLOOR_TYPES.register(def);
}

/** Rectangular chambers joined by passages, with doors at the chamber mouths. */
export const FLOOR_HALLS = defineFloorType({
  id: 'floor.halls',
  name: 'Hewn Halls',
  description:
    'Rectangular chambers cut from the rock and joined by narrow passages. Most chamber mouths are fitted with doors.',
  hint: 'Square-cut chambers linked by narrow corridors and heavy doors.',
  tags: ['floor'],
  size: { w: 64, h: 32 },
  steps: [
    { step: 'gen.rooms', params: { maxRooms: 12, minWidth: 4, maxWidth: 12, minHeight: 3, maxHeight: 7 } },
    { step: 'gen.corridors', params: { extraChance: 0.15 } },
    { step: 'gen.doors', params: { chance: 0.7, openChance: 0.25 } },
    { step: 'gen.stairs' },
    { step: 'gen.fountains', params: { min: 0, max: 2, minDraughts: 2, maxDraughts: 4 } },
    { step: 'gen.loot', params: { minItems: 5, maxItems: 8 } },
    { step: 'gen.monsters' },
    { step: 'gen.caches' },
  ],
});

const CAVE_POPULATION = [
  { step: 'gen.fountains', params: { min: 0, max: 2, minDraughts: 2, maxDraughts: 4 } },
  { step: 'gen.loot', params: { minItems: 5, maxItems: 8 } },
  { step: 'gen.monsters' },
  { step: 'gen.caches' },
] satisfies readonly FloorStepRef[];

defineFloorType({
  id: 'floor.caves',
  name: 'Winding Hollows',
  description: 'The rock here has grown around something long since gone. Narrow throats open into damp chambers, and every passage seems to know another way round.',
  hint: 'Winding passages link hollows in the rock.',
  tags: ['floor'],
  size: { w: 72, h: 36 },
  steps: [
    { step: 'gen.cave', params: { wallShare: 0.46, smoothingPasses: 4, minPocketSize: 30, loopLinks: 3, targetPockets: 12 } },
    ...CAVE_POPULATION,
  ],
});

defineFloorType({
  id: 'floor.caves_vast',
  name: 'Stonewild Caverns',
  description: 'Great pillars stand where the earth forgot to bury them. Beyond their shadows, the cavern opens wide enough to lose sight of the opposite wall.',
  hint: 'Broad clearings lie around natural stone pillars.',
  tags: ['floor'],
  size: { w: 100, h: 50 },
  steps: [
    { step: 'gen.cave', params: { wallShare: 0.43, smoothingPasses: 5, minPocketSize: 30, loopLinks: 6, targetPockets: 20 } },
    ...CAVE_POPULATION,
  ],
});

/**
 * Placeholder floor sizes for the Underfold (ETH-230): hewn halls at each size on the design page, with room
 * and item counts scaled to the area, so the first long-run report meets realistic floor areas. Each real
 * floor-type item swaps its stratum's `floorType` in place, and ETH-248 deletes what is left.
 */
export const UNDERFOLD_PLACEHOLDER_SIZES: readonly { readonly w: number; readonly h: number }[] = [
  { w: 72, h: 36 },
  { w: 80, h: 40 },
  { w: 88, h: 44 },
  { w: 96, h: 48 },
  { w: 100, h: 50 },
  { w: 108, h: 54 },
  { w: 112, h: 56 },
];

/** The id of the placeholder halls of `size` (`floor.underfold_72x36`). */
export function underfoldPlaceholderFloorId(size: { readonly w: number; readonly h: number }): string {
  return `floor.underfold_${size.w}x${size.h}`;
}

for (const size of UNDERFOLD_PLACEHOLDER_SIZES) {
  const ratio = (size.w * size.h) / (FLOOR_HALLS.size.w * FLOOR_HALLS.size.h);
  const scaled = (n: number): number => Math.round(n * ratio * 0.8);
  defineFloorType({
    id: underfoldPlaceholderFloorId(size),
    name: `Hewn Halls (${size.w}x${size.h})`,
    description: 'Placeholder halls of a larger size, standing in for a deep stratum’s own floor type until it is built.',
    hint: 'Square-cut chambers on a wider floor.',
    tags: ['floor'],
    size,
    steps: [
      { step: 'gen.rooms', params: { maxRooms: scaled(12), attempts: Math.round(200 * ratio), minWidth: 4, maxWidth: 12, minHeight: 3, maxHeight: 7 } },
      { step: 'gen.corridors', params: { extraChance: 0.15 } },
      { step: 'gen.doors', params: { chance: 0.7, openChance: 0.25 } },
      { step: 'gen.stairs' },
      { step: 'gen.fountains', params: { min: 0, max: 2, minDraughts: 2, maxDraughts: 4 } },
      { step: 'gen.loot', params: { minItems: scaled(5), maxItems: scaled(8) } },
      { step: 'gen.monsters' },
      { step: 'gen.caches' },
    ],
  });
}

/** Loot counts for a floor of `size`, scaled from the Old Delve's the way the placeholder halls are (ETH-230). */
function lootFor(size: { readonly w: number; readonly h: number }): { minItems: number; maxItems: number } {
  const ratio = (size.w * size.h) / (FLOOR_HALLS.size.w * FLOOR_HALLS.size.h);
  return { minItems: Math.round(5 * ratio * 0.8), maxItems: Math.round(8 * ratio * 0.8) };
}

/**
 * A fortress floor (ETH-250): `cells` small rooms (3x3 to 6x5) two walls apart, joined by short passages with a door on
 * nearly every mouth (90%, mostly closed), round a central keep that holds the stairs down. `maxRooms` counts the keep.
 */
function defineFortress(
  id: string,
  name: string,
  description: string,
  size: { w: number; h: number },
  cells: number,
  keep: { width: number; height: number },
): FloorTypeDef {
  return defineFloorType({
    id,
    name,
    description,
    hint: 'Many small cells behind thick walls and shut doors, round a great hall.',
    tags: ['floor'],
    size,
    steps: [
      { step: 'gen.keep', params: keep },
      { step: 'gen.rooms', params: { maxRooms: cells + 1, attempts: cells * 70, minWidth: 3, maxWidth: 6, minHeight: 3, maxHeight: 5, gap: 2 } },
      { step: 'gen.corridors', params: { extraChance: 0.15 } },
      { step: 'gen.doors', params: { chance: 0.9, openChance: 0.1 } },
      { step: 'gen.stairs', params: { keep: 1 } },
      { step: 'gen.fountains', params: { min: 0, max: 2, minDraughts: 2, maxDraughts: 4 } },
      { step: 'gen.loot', params: lootFor(size) },
      { step: 'gen.monsters' },
      { step: 'gen.caches' },
    ],
  });
}

defineFortress(
  'floor.fortress',
  'Cellblock Fortress',
  'A warren of cramped cells behind walls too thick to hear through, nearly every doorway shut. They all lead toward the same great hall.',
  { w: 88, h: 44 },
  26,
  { width: 14, height: 8 },
);

defineFortress(
  'floor.fortress_vast',
  'Sealed Citadel',
  'Ward upon ward of narrow cells, every threshold shut behind you, and at the middle a hall large enough to hold an order.',
  { w: 112, h: 56 },
  40,
  { width: 18, height: 10 },
);

defineFloorType({
  id: 'floor.halls_wide',
  name: 'Burial Halls',
  description:
    'The same square-cut halls, laid out on a grander plan. Small niches are cut into the walls of the passages, each holding what someone was buried with.',
  hint: 'Wide halls with burial niches in the passage walls.',
  tags: ['floor'],
  size: { w: 96, h: 48 },
  steps: [
    { step: 'gen.rooms', params: { maxRooms: 22, attempts: 800, minWidth: 4, maxWidth: 12, minHeight: 3, maxHeight: 7 } },
    { step: 'gen.corridors', params: { extraChance: 0.15 } },
    { step: 'gen.doors', params: { chance: 0.7, openChance: 0.25 } },
    { step: 'gen.stairs' },
    { step: 'gen.fountains', params: { min: 0, max: 2, minDraughts: 2, maxDraughts: 4 } },
    { step: 'gen.loot', params: lootFor({ w: 96, h: 48 }) },
    { step: 'gen.monsters' },
    { step: 'gen.caches' },
    // After the monsters and the cache, so nothing is ever placed in a niche but its item.
    { step: 'gen.niches', params: { count: 6 } },
  ],
});

/**
 * A flooded floor (ETH-313): hewn halls joined by winding passages, with ponds and channels of deep water laid over
 * rooms and passages after the stairs, so a dry route always joins every room, door and stairs. `water` is the share
 * of open tiles under water. Water slows the party and never blocks it.
 */
function defineFlooded(
  id: string,
  name: string,
  description: string,
  size: { w: number; h: number },
  rooms: { maxRooms: number; attempts: number; minWidth: number; maxWidth: number; minHeight: number; maxHeight: number },
  flood: { waterShare: number; blobMin: number; blobMax: number; dryPerRoom: number },
): FloorTypeDef {
  return defineFloorType({
    id,
    name,
    description,
    hint: 'Halls and passages half under black water, with dry ground threading through.',
    tags: ['floor'],
    size,
    steps: [
      { step: 'gen.rooms', params: rooms },
      { step: 'gen.winding', params: { extraChance: 0.2, bends: 3 } },
      { step: 'gen.doors', params: { chance: 0.7, openChance: 0.25 } },
      { step: 'gen.stairs' },
      { step: 'gen.flood', params: flood },
      { step: 'gen.fountains', params: { min: 0, max: 2, minDraughts: 2, maxDraughts: 4 } },
      { step: 'gen.loot', params: lootFor(size) },
      { step: 'gen.monsters' },
      { step: 'gen.caches' },
    ],
  });
}

export const FLOOR_FLOODED = defineFlooded(
  'floor.flooded',
  'Flooded Halls',
  'The cut stone is the same, but a slow black tide has risen into it. Dry ground winds between the pools, and the water is deep enough to wade only with effort.',
  { w: 80, h: 40 },
  { maxRooms: 14, attempts: 400, minWidth: 4, maxWidth: 12, minHeight: 3, maxHeight: 7 },
  { waterShare: 0.15, blobMin: 6, blobMax: 24, dryPerRoom: 8 },
);

export const FLOOR_FLOODED_VAST = defineFlooded(
  'floor.flooded_vast',
  'Drowned Expanse',
  'Hall after hall lies under black water, with only narrow causeways of dry stone between them. Wading is possible, and it is slow.',
  { w: 108, h: 54 },
  { maxRooms: 22, attempts: 900, minWidth: 5, maxWidth: 14, minHeight: 4, maxHeight: 9 },
  { waterShare: 0.35, blobMin: 12, blobMax: 60, dryPerRoom: 8 },
);
