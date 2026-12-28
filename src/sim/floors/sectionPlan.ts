/**
 * Builds a floor's bonus section into its plan (ETH-302), as the last step of `planFloor`. The
 * section is stored beside the floor (`FloorPlan.section`), never written into its terrain or
 * entities, so nothing that reads the floor can tell it is there. Everything here draws from
 * streams of its own.
 */
import { Grid, Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import { BONUS_SECTIONS, FLOOR_HALLS } from '../../content';
import type { BonusSectionDef, SectionSize } from '../../content';
import type { FloorPlan } from '../floorText';
import { artifactsCarried } from '../combat/eliteLoot';
import { miniBossFloors } from '../items/exclusive';
import { SECTION_BUILDERS } from '../registries';
import { Terrain } from '../state';
import type { BonusSection, FloorId, RunState, SectionArea, SectionSide } from '../state';
import { chooseSectionFloors } from './sectionChoice';
import type { SectionFloor } from './sectionChoice';
import { findGate, reachableFrom, sideStep } from './sectionGate';
import type { GateSite } from './sectionGate';
import type { SectionDraft, SectionFloorContext } from './sectionTypes';
import { floorIdAt } from './floorIds';
import { stratumAt } from './stratum';

/** The floor areas a type's `small` and `large` sizes are for: the Old Delve's halls and the biggest Underfold floors. */
const SMALL_AREA = FLOOR_HALLS.size.w * FLOOR_HALLS.size.h;
const LARGE_AREA = 112 * 56;

/** The size of a section of `def` beside a floor of `w` x `h`, linear by floor area and clamped to the def's two sizes. */
export function sectionSize(def: BonusSectionDef, w: number, h: number): SectionSize {
  const t = Math.min(1, Math.max(0, (w * h - SMALL_AREA) / (LARGE_AREA - SMALL_AREA)));
  const { small, large } = def.size;
  return { w: Math.round(small.w + t * (large.w - small.w)), h: Math.round(small.h + t * (large.h - small.h)) };
}

/**
 * The floor's section type, or `undefined`. `handBuilt` floors come from the config's text and get none.
 * The choice is among depths, seen as the main line has them, so a route fork changes neither the odds
 * nor the draw (ETH-297): the floor built at the chosen depth gets the section, on either branch.
 */
export function sectionTypeOn(state: RunState, floorId: FloorId, handBuilt: (floorId: FloorId) => boolean): string | undefined {
  const types = BONUS_SECTIONS.all();
  if (types.length === 0 || handBuilt(floorId)) return undefined;
  const bosses = new Set(miniBossFloors(state));
  const floors: SectionFloor[] = Object.values(state.dungeon.nodes)
    .filter((n) => n.alternate !== true && !handBuilt(n.id))
    .sort((a, b) => a.depth - b.depth)
    .map((n) => {
      const stratum = stratumAt(state, n.depth)?.stratum;
      return { id: n.id, depth: n.depth, ...(stratum === undefined ? {} : { stratum }), boss: bosses.has(n.depth), last: n.down.length === 0 };
    });
  const depth = state.dungeon.nodes[floorId]?.depth;
  if (depth === undefined) return undefined;
  return chooseSectionFloors(state.seed, floors, types, state.config.bonusSections ?? 'all').get(floorIdAt(depth));
}

/** Where a section of `size` goes for a gate: outside the floor on `side`, centered on the gate as far as the floor allows. */
function sectionArea(floor: Grid, side: SectionSide, gate: Pos, size: SectionSize): SectionArea {
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  return side === 'right'
    ? { x: floor.width, y: clamp(gate.y - Math.floor(size.h / 2), floor.height - size.h), ...size }
    : { x: clamp(gate.x - Math.floor(size.w / 2), floor.width - size.w), y: floor.height, ...size };
}

/** Throws if a builder wrote outside its section, left ground that can't be reached or put something in rock. */
function checkDraft(draft: SectionDraft, typeId: string): void {
  const { terrain, area, entrance } = draft;
  const fail = (why: string): never => {
    throw new Error(`Bonus section "${typeId}" on floor "${draft.floorId}": ${why}`);
  };
  if (terrain.get(entrance.x, entrance.y) !== Terrain.Floor) fail('the entrance is not floor');
  const reach = reachableFrom(terrain, entrance);
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      if (terrain.get(x, y) === Terrain.Wall) continue;
      if (x <= area.x || y <= area.y || x >= area.x + area.w - 1 || y >= area.y + area.h - 1) fail(`(${x}, ${y}) is outside the inside of the section`);
      if (reach.get(x, y) !== 1) fail(`(${x}, ${y}) can't be reached from the entrance`);
    }
  }
  for (const { pos } of [...draft.features, ...draft.items, ...draft.spawns]) {
    if (!terrain.inBounds(pos.x, pos.y) || terrain.get(pos.x, pos.y) === Terrain.Wall) fail(`something is placed in rock at (${pos.x}, ${pos.y})`);
    if (terrain.get(pos.x, pos.y) === Terrain.FireVent) fail(`something is placed on a fire vent at (${pos.x}, ${pos.y})`);
  }
}

/** Builds the section of type `typeId` for `floorId`, gated at `site`, without touching the floor. */
function buildSection(
  state: RunState,
  floorId: FloorId,
  plan: FloorPlan,
  typeId: string,
  side: SectionSide,
  site: GateSite,
  context: SectionFloorContext,
): BonusSection {
  const def = BONUS_SECTIONS.get(typeId);
  const floor = plan.terrain;
  const size = sectionSize(def, floor.width, floor.height);
  const area = sectionArea(floor, side, site.gate, size);
  const d = sideStep(side);
  // Past the floor's edge and the section's own border.
  const entrance = side === 'right' ? { x: area.x + 1, y: site.gate.y } : { x: site.gate.x, y: area.y + 1 };
  const tunnel: Pos[] = [];
  for (let p = { x: site.gate.x + d.x, y: site.gate.y + d.y }; p.x !== entrance.x || p.y !== entrance.y; p = { x: p.x + d.x, y: p.y + d.y }) {
    tunnel.push(p);
  }
  const width = Math.max(floor.width, area.x + area.w);
  const height = Math.max(floor.height, area.y + area.h);
  const draft: SectionDraft = {
    ...context,
    terrain: new Grid(width, height, 'u8', Terrain.Wall),
    area,
    side,
    entrance,
    seed: state.seed,
    floorId,
    // For `rollExclusive`, computed as the floor's own monsters are.
    bossFloors: miniBossFloors(state),
    legendaries: state.config.legendaries === true,
    claimed: artifactsCarried((plan.spawns ?? []).map((s) => s.monster?.overlay)),
    scale: (size.w * size.h) / (def.size.small.w * def.size.small.h),
    nextGroupId: (plan.spawns ?? []).reduce((n, s) => Math.max(n, (s.monster?.groupId ?? 0) + 1), 1),
    rng: new Rng(seedState(state.seed, `bonus/build/${floorId}`)),
    loot: new Rng(seedState(state.seed, `bonus/loot/${floorId}`)),
    features: [],
    items: [],
    spawns: [],
  };
  SECTION_BUILDERS.get(def.builder).build(draft);
  checkDraft(draft, typeId);
  const own = new Grid(area.w, area.h, 'u8', Terrain.Wall);
  for (let y = 0; y < area.h; y++) {
    for (let x = 0; x < area.w; x++) own.set(x, y, draft.terrain.get(area.x + x, area.y + y));
  }
  return {
    type: typeId,
    side,
    gate: site.gate,
    approach: site.approach,
    tunnel,
    entrance,
    area,
    // `RunConfig.monsters: false` brings no ambush either (ETH-307).
    ...(draft.ambush === undefined || state.config.monsters === false ? {} : { ambush: draft.ambush }),
    stored: {
      terrain: own.toBuffer(),
      features: draft.features,
      items: draft.items,
      // `RunConfig.monsters: false` omits the section's monsters. Friendly keepers join separately.
      spawns: state.config.monsters === false ? [] : draft.spawns,
    },
  };
}

/**
 * Sets `plan.section` if this floor has one. If neither side has room for a gate and tunnel, the
 * section is left out and `plan.notes` says so.
 */
export function addBonusSection(
  state: RunState,
  floorId: FloorId,
  plan: FloorPlan,
  handBuilt: (floorId: FloorId) => boolean,
  context: () => SectionFloorContext,
): void {
  const typeId = sectionTypeOn(state, floorId, handBuilt);
  if (typeId === undefined) return;
  // Types or `bonusSections` changed since another floor was built (a save from an older build) can name its type
  // again. A built floor keeps what it has, so this one goes without.
  if (Object.values(state.floors).some((f) => f.id !== floorId && f.section?.type === typeId)) return;
  const def = BONUS_SECTIONS.get(typeId);
  const size = sectionSize(def, plan.terrain.width, plan.terrain.height);
  const rng = new Rng(seedState(state.seed, `bonus/gate/${floorId}`));
  const sides: SectionSide[] = rng.chance(0.5) ? ['right', 'below'] : ['below', 'right'];
  for (const side of sides) {
    // Only one dimension of the floor grows, so the section must fit inside the other.
    if (side === 'right' ? size.h > plan.terrain.height : size.w > plan.terrain.width) continue;
    const site = findGate(plan, side, rng);
    if (site === undefined) continue;
    plan.section = buildSection(state, floorId, plan, typeId, side, site, context());
    return;
  }
  (plan.notes ??= []).push(`bonus section ${typeId} left out of ${floorId}: nowhere for a gate and tunnel`);
}
