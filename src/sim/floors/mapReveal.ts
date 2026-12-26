/**
 * Mapping a floor the party has only read about (ETH-307): the `mapNextFloor` outcome, and the map
 * it lays over `FloorMemory.mapped`.
 *
 * The map is built from allow-lists, so a new kind of terrain or feature stays hidden until it is
 * added here: floors, deep water, fire vents, the walls beside them, doors (drawn shut), both stairs and a
 * section's gate. Never monsters, items, encounters, caches, curtains, solid rock, or anything behind
 * a gate.
 */
import { clonePlain, DIRS_8, Grid } from '../../core';
import { BONUS_SECTIONS } from '../../content';
import type { Emit } from '../events';
import { getEntity, getFloor } from '../entities';
import { registerInvariant } from '../invariants';
import { getMemory } from '../perception';
import { Terrain } from '../state';
import type { Entity, EntityId, Floor, FloorId, RememberedFeature, RunState } from '../state';
import { floorNode } from './dungeon';
import { floorIdAt } from './floorIds';
import { routeFloorId } from './route';

const MAPPED_TERRAIN: ReadonlySet<number> = new Set([Terrain.Wall, Terrain.Floor, Terrain.DeepWater, Terrain.FireVent, Terrain.SporeBed]);

/** What the map shows of a feature entity, or `null` for one it leaves off. */
function mappedFeature(entity: Entity): RememberedFeature | null {
  const part = entity.feature;
  switch (part?.kind) {
    case 'door':
      // Shut, whatever has happened to it since: the notes are of the workings, not of who has passed.
      return { def: entity.def, feature: { kind: 'door', open: false } };
    case 'stairs':
    case 'gate':
      return { def: entity.def, feature: clonePlain(part) };
    default:
      return null;
  }
}

/**
 * True for a tile of `floor` that is not part of what its map shows: once a section is joined, its
 * whole area (and the rock the floor grew by) and the tunnel to it. Before that they aren't in the
 * floor at all.
 */
function behindGate(floor: Floor): (x: number, y: number) => boolean {
  const section = floor.section;
  if (section === undefined || section.stored !== undefined) return () => false;
  const { area, side, tunnel } = section;
  return (x, y) => (side === 'right' ? x >= area.x : y >= area.y) || tunnel.some((p) => p.x === x && p.y === y);
}

/** Lays the map of floor `floorId` over the party's memory of it, on every tile the party has not seen. */
export function mapFloor(state: RunState, floorId: FloorId): void {
  const floor = getFloor(state, floorId);
  const memory = getMemory(state, floorId);
  const { width, height, cells } = floor.terrain;
  const seen = memory.terrain.cells;
  const hidden = behindGate(floor);
  const terrain = new Grid(width, height, 'u8');
  const showsGround = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height || hidden(x, y)) return false;
    const code = cells[y * width + x] as number;
    return code !== Terrain.Wall && MAPPED_TERRAIN.has(code);
  };
  // Rock is drawn only beside ground the map shows: solid rock says nothing, and rock beside only a hidden area would hint at it.
  const bordersGround = (x: number, y: number) => DIRS_8.some((d) => showsGround(x + d.x, y + d.y));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (seen[i] !== 0 || !MAPPED_TERRAIN.has(cells[i] as number) || hidden(x, y)) continue;
      if (cells[i] === Terrain.Wall && !bordersGround(x, y)) continue;
      terrain.set(x, y, (cells[i] as number) + 1);
    }
  }

  const features: Record<number, RememberedFeature> = {};
  const put = (x: number, y: number, feature: RememberedFeature) => {
    if (terrain.get(x, y) !== 0) features[y * width + x] = feature;
  };
  for (const id of floor.entities) {
    const entity = getEntity(state, id);
    const feature = mappedFeature(entity);
    if (feature !== null) put(entity.pos.x, entity.pos.y, feature);
  }
  // A sealed section has no gate entity until someone sees it (ETH-303). The map shows the gate all the
  // same, and the first real sight of it makes the entity and announces it as ever.
  const section = floor.section;
  if (section?.stored !== undefined && BONUS_SECTIONS.has(section.type)) {
    put(section.gate.x, section.gate.y, { def: BONUS_SECTIONS.get(section.type).gate, feature: { kind: 'gate', section: section.type, open: false } });
  }
  memory.mapped = { terrain: terrain.toBuffer(), features };
}

/**
 * The notes' outcome: the floor below `from` is charted, mapped at once if it has been visited, else
 * when the first of the party arrives there. Nothing is built early. On a fork floor nobody has left
 * yet, both branches' first floors wait, the notes are announced once and under the main line's id, and
 * the choice drops the other (ETH-297, `settleRoute`).
 */
export function mapNextFloor(state: RunState, from: FloorId, actor: EntityId, emit: Emit): void {
  const node = floorNode(state, from);
  const targets = state.dungeon.routes?.[from] === undefined ? node.down : [routeFloorId(state, node.depth + 1)];
  const [first] = targets;
  if (first === undefined) return;
  const depth = node.depth + 1;
  emit({ type: 'floorCharted', actor, floor: targets.length > 1 ? floorIdAt(depth) : first, depth });
  for (const to of targets) {
    if (state.floors[to] !== undefined) {
      mapFloor(state, to);
      emit({ type: 'floorMapped', actor, floor: to, depth });
    } else {
      const slice = state.domains.floors;
      if (!(slice.mapPending ??= []).includes(to)) slice.mapPending.push(to);
    }
  }
}

/** Called on arrival: maps `floorId` if the notes charted it and nobody had been there. */
export function applyPendingMap(state: RunState, floorId: FloorId, actor: EntityId, emit: Emit): void {
  const slice = state.domains.floors;
  if (slice.mapPending?.includes(floorId) !== true) return;
  slice.mapPending = slice.mapPending.filter((id) => id !== floorId);
  if (slice.mapPending.length === 0) delete slice.mapPending;
  mapFloor(state, floorId);
  emit({ type: 'floorMapped', actor, floor: floorId, depth: floorNode(state, floorId).depth });
}

/** A map matches its floor's size, and a floor waiting to be mapped has not been reached. */
registerInvariant('floors.mapped', (state) => {
  const problems: string[] = [];
  for (const [id, memory] of Object.entries(state.memory)) {
    const mapped = memory.mapped;
    if (mapped !== undefined && (mapped.terrain.width !== memory.terrain.width || mapped.terrain.height !== memory.terrain.height)) {
      problems.push(`floor "${id}" map is ${mapped.terrain.width}x${mapped.terrain.height}, the memory ${memory.terrain.width}x${memory.terrain.height}`);
    }
  }
  for (const id of state.domains.floors.mapPending ?? []) {
    if (state.domains.floors.arrived[id] !== undefined) problems.push(`floor "${id}" was reached but still waits to be mapped`);
  }
  return problems;
});
