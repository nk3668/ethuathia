/**
 * Perception (docs/ARCHITECTURE.md §3.7): what actors can see, and what the party remembers.
 *
 * Sight uses symmetric shadowcasting (`fov.ts`). Walls, closed doors and curtains (ETH-305) block
 * it; open doors do not. The party shares one memory per floor (`RunState.memory`): every tile any member has seen,
 * with the terrain and feature it had when last seen. The map's fog and the AI's frontier both
 * come from it. A floor can also be mapped (ETH-307): `FloorMemory.mapped`, read through `knownCells` and
 * `knownFeatures`, is for planning only and never counts as seen.
 */
import { clonePlain, Grid } from '../core';
import type { GridCells, Pos } from '../core';
import type { DecisionCache } from './ai/types';
import { announceSigns, signsUnread } from './floors/forkSigns';
import { getEntity, getFloor } from './entities';
import type { Emit } from './events';
import { sightGate } from './floors/gateSight';
import { markTraps, noticeTraps } from './traps/spot';
import { computeFov } from './fov';
import type { SightBlocker } from './fov';
import { isWalkable } from './state';
import type { Terrain } from './state';
import type { ActorEntity, Entity, EntityId, FloorId, FloorMemory, RememberedFeature, RunState } from './state';
import { statValue } from './stats/getStat';

export { BASE_SIGHT_RADIUS } from './stats/statIds';

/**
 * How far `actor` can see, in tiles: its `sight` stat (base `BASE_SIGHT_RADIUS`). Every FOV goes
 * through this one function, so whatever changes sight (the Gloom Omen, a dazzled status, a
 * lantern) does it as a `sight` modifier in a bundle.
 */
export function sightRadius(state: RunState, actor: ActorEntity): number {
  return statValue(state, actor, 'sight');
}

/**
 * Whether each tile of a floor blocks sight right now: walls, closed doors and curtains. Build it
 * once and reuse it for several FOVs on the same floor in the same moment. A curtain's tile blocks
 * sight but can be stood on, so asking whether a tile can be aimed at also asks `onCurtain`.
 */
export function sightBlockers(state: RunState, floorId: FloorId): SightBlocker {
  const floor = getFloor(state, floorId);
  const { width, cells } = floor.terrain;
  const blocked = new Set<number>();
  let curtains: Set<number> | undefined;
  for (const id of floor.entities) {
    const f = getEntity(state, id);
    if (f.feature?.kind === 'curtain') (curtains ??= new Set()).add(f.pos.y * width + f.pos.x);
    else if (f.feature?.kind === 'door' && !f.feature.open) blocked.add(f.pos.y * width + f.pos.x);
  }
  const blocks: SightBlocker = (x, y) => {
    const i = y * width + x;
    return !isWalkable(cells[i] as number) || blocked.has(i) || curtains?.has(i) === true;
  };
  if (curtains !== undefined) blocks.standable = (x, y) => curtains.has(y * width + x);
  return blocks;
}

/** `blocks` for what is drawn and remembered: a curtain shows wherever light reaches it, as a wall does (ETH-305). */
const asWalls = (blocks: SightBlocker): SightBlocker => (blocks.standable === undefined ? blocks : (x, y) => blocks(x, y));

/**
 * The tiles `actor` can see from where it stands, as `{ x, y }` positions, its own tile
 * included. Each tile appears once, in a fixed order.
 */
export function fieldOfView(state: RunState, actor: ActorEntity, blocksSight = sightBlockers(state, actor.floor)): Pos[] {
  const { width, height } = getFloor(state, actor.floor).terrain;
  const tiles = computeFov({ width, height, origin: actor.pos, radius: sightRadius(state, actor), blocksSight });
  return tiles.map((i) => ({ x: i % width, y: Math.floor(i / width) }));
}

/** True if `viewer` can see the tile `pos` on its own floor right now. */
export function canSee(state: RunState, viewer: ActorEntity, pos: Pos): boolean {
  return fieldOfView(state, viewer).some((p) => p.x === pos.x && p.y === pos.y);
}

function cacheMatchesFloor(cache: DecisionCache | undefined, floorId: FloorId): cache is DecisionCache {
  return cache !== undefined && (cache.floor === undefined || cache.floor === floorId);
}

/** `sightBlockers` backed by a per-decision `DecisionCache` when on the same floor (`ETH-219`). */
export function cachedBlocksSight(state: RunState, floorId: FloorId, cache?: DecisionCache): (x: number, y: number) => boolean {
  if (!cacheMatchesFloor(cache, floorId)) return sightBlockers(state, floorId);
  cache.floor = floorId;
  return (cache.blocksSight ??= sightBlockers(state, floorId));
}

/** `fieldOfView` backed by a per-decision `DecisionCache` (`ETH-219`). */
export function cachedFov(state: RunState, actor: ActorEntity, cache?: DecisionCache): Pos[] {
  if (!cacheMatchesFloor(cache, actor.floor)) return fieldOfView(state, actor);
  cache.floor = actor.floor;
  if (cache.fov !== undefined) return cache.fov;
  const blocks = cachedBlocksSight(state, actor.floor, cache);
  return (cache.fov = fieldOfView(state, actor, blocks));
}

/** Tile-key set (`y * width + x`) for `actor`'s FOV, backed by `DecisionCache` (`ETH-219`). */
export function cachedFovSet(state: RunState, actor: ActorEntity, cache?: DecisionCache): Set<number> {
  const { width } = getFloor(state, actor.floor).terrain;
  if (!cacheMatchesFloor(cache, actor.floor)) {
    return new Set(fieldOfView(state, actor).map((p) => p.y * width + p.x));
  }
  cache.floor = actor.floor;
  if (cache.fovSet !== undefined) return cache.fovSet;
  const fov = cachedFov(state, actor, cache);
  return (cache.fovSet = new Set(fov.map((p) => p.y * width + p.x)));
}

/** `partyVisible` backed by a per-decision `DecisionCache` (`ETH-219`). */
export function cachedPartyVisible(state: RunState, floorId: FloorId, cache?: DecisionCache): Grid {
  if (!cacheMatchesFloor(cache, floorId)) return partyVisible(state, floorId);
  cache.floor = floorId;
  return (cache.partyVisible ??= partyVisible(state, floorId));
}

// ---------------------------------------------------------------------------------------------
// Party memory

/** The party's memory of a floor. Throws if the floor has not been built. */
export function getMemory(state: RunState, floorId: FloorId): FloorMemory {
  const memory = state.memory[floorId];
  if (memory === undefined) throw new Error(`No memory for floor "${floorId}"`);
  return memory;
}

/** The terrain the party last saw at `pos`, or `null` if nobody has seen it. */
export function rememberedTerrain(memory: FloorMemory, pos: Pos): Terrain | null {
  const code = Grid.wrap(memory.terrain).get(pos.x, pos.y);
  return code === 0 ? null : ((code - 1) as Terrain);
}

/**
 * The terrain codes the party plans with, as `FloorMemory.terrain`: what it has seen and, on a mapped floor
 * (ETH-307), what the map shows on ground it has not. On any other floor, the memory's own cells.
 */
export function knownCells(memory: FloorMemory): GridCells {
  if (memory.mapped === undefined) return memory.terrain.cells;
  const seen = memory.terrain.cells;
  const out = Uint8Array.from(memory.mapped.terrain.cells);
  for (let i = 0; i < out.length; i++) if (seen[i] !== 0) out[i] = seen[i] as number;
  return out;
}

/** The features the party plans with: `memory.features`, plus what a map shows on tiles not seen yet (ETH-307). */
export function knownFeatures(memory: FloorMemory): Readonly<Record<number, RememberedFeature>> {
  if (memory.mapped === undefined) return memory.features;
  const out: Record<number, RememberedFeature> = {};
  for (const [key, feature] of Object.entries(memory.mapped.features)) {
    if (memory.terrain.cells[Number(key)] === 0) out[Number(key)] = feature;
  }
  return Object.assign(out, memory.features);
}

/**
 * `sightBlockers` as far as the party knows (`knownCells`, `knownFeatures`), for planning a walk: walls, ground nobody
 * has seen or mapped, doors last known to be closed and curtains. `opened` holds tiles whose door counts as open
 * (read as it is at each call, so a caller may add to it along a walk).
 */
export function knownSightBlockers(memory: FloorMemory, opened: ReadonlySet<number> = new Set()): SightBlocker {
  const { width } = memory.terrain;
  const cells = knownCells(memory);
  const doors = new Set<number>();
  const curtains = new Set<number>();
  for (const [key, { feature }] of Object.entries(knownFeatures(memory))) {
    if (feature.kind === 'curtain') curtains.add(Number(key));
    else if (feature.kind === 'door' && !feature.open) doors.add(Number(key));
  }
  const blocks: SightBlocker = (x, y) => {
    const i = y * width + x;
    const code = cells[i] as number;
    return code === 0 || !isWalkable(code - 1) || curtains.has(i) || (doors.has(i) && !opened.has(i));
  };
  if (curtains.size > 0) blocks.standable = (x, y) => curtains.has(y * width + x);
  return blocks;
}

/** The `charted` flag of a `gateSighted` event. */
const charted = (state: RunState, section: string): { charted?: true } => (state.config.openSections?.includes(section) === true ? { charted: true } : {});

/**
 * Updates the party's memory with what `actorId` sees now: each visible tile's terrain and
 * feature are recorded, replacing what was remembered there. Tiles out of sight keep their last
 * known state, even if they have changed since. Returns the visible tiles.
 *
 * With `emit`, an encounter the party had not seen on its tile is announced (`encounterSighted`,
 * ETH-116): the memory itself is what says it is the first time. A bonus section's gate is made
 * here, the first time its tile is in view (ETH-303), and announced the same way (`gateSighted`).
 */
export function perceive(state: RunState, actorId: EntityId, emit?: Emit): Pos[] {
  const actor = getEntity(state, actorId) as ActorEntity;
  const floor = getFloor(state, actor.floor);
  const memory = getMemory(state, actor.floor);
  const { width, cells } = floor.terrain;
  const remembered = memory.terrain.cells;

  const featureByTile = new Map<number, Entity>();
  for (const id of floor.entities) {
    const e = getEntity(state, id);
    if (e.feature !== undefined) featureByTile.set(e.pos.y * width + e.pos.x, e);
  }

  const visible = fieldOfView(state, actor, asWalls(sightBlockers(state, actor.floor)));
  const grove = floor.section?.grove;
  if (emit !== undefined && grove !== undefined && grove.sighted !== true && actor.actor.hp > 0 && state.party.includes(actorId)) {
    const keys = new Set(visible.map(({ x, y }) => y * width + x));
    const keeper = floor.entities.map((id) => state.entities[id]).find((e) =>
      e?.groveKeeper !== undefined && (e.actor?.hp ?? 0) > 0 && keys.has(e.pos.y * width + e.pos.x) && canSee(state, actor, e.pos),
    );
    if (keeper !== undefined) {
      grove.sighted = true;
      emit({ type: 'encounterSighted', actor: actorId, feature: keeper.id, encounter: grove.offer.encounter, floor: floor.id, pos: { ...keeper.pos } });
    }
  }
  // Seeing either staircase of a fork reads both signs (ETH-413), so it is asked before anything is recorded.
  const unread = emit !== undefined && signsUnread(state, actor.floor);
  const gate = sightGate(state, floor, visible);
  if (gate !== undefined) featureByTile.set(gate.pos.y * width + gate.pos.x, gate);
  // Traps the party learns of now (ETH-046): the Ledger's marks on arrival, then what this member notices.
  if (emit !== undefined && floor.traps !== undefined && state.party.includes(actorId) && actor.actor.hp > 0) {
    const known = [...markTraps(state, floor.id, actorId, emit), ...noticeTraps(state, actor, visible, emit)];
    for (const trap of known) featureByTile.set(trap.pos.y * width + trap.pos.x, trap);
  }
  for (const { x, y } of visible) {
    const i = y * width + x;
    remembered[i] = (cells[i] as number) + 1;
    const feature = featureByTile.get(i);
    if (feature?.feature === undefined) {
      Reflect.deleteProperty(memory.features, i);
    } else {
      const part = feature.feature;
      const before = memory.features[i]?.feature;
      if (emit !== undefined && part.kind === 'encounter' && (before?.kind !== 'encounter' || before.encounter !== part.encounter)) {
        emit({ type: 'encounterSighted', actor: actorId, feature: feature.id, encounter: part.encounter, floor: actor.floor, pos: { x, y } });
      }
      if (emit !== undefined && part.kind === 'curtain' && before?.kind !== 'curtain') {
        emit({ type: 'curtainSighted', actor: actorId, feature: feature.id, def: feature.def, floor: actor.floor, pos: { x, y } });
      }
      if (emit !== undefined && part.kind === 'scenery' && before?.kind !== 'scenery') {
        emit({ type: 'scenerySighted', actor: actorId, feature: feature.id, def: feature.def, floor: actor.floor, pos: { x, y } });
      }
      if (emit !== undefined && part.kind === 'gate' && before?.kind !== 'gate') {
        emit({ type: 'gateSighted', actor: actorId, feature: feature.id, section: part.section, ...charted(state, part.section), floor: actor.floor, pos: { x, y } });
      }
      memory.features[i] = { def: feature.def, feature: clonePlain(part) };
    }
  }
  if (unread) announceSigns(state, actor.floor, actorId, emit);
  return visible;
}

/**
 * Announces every encounter and gate the party already remembers on `floorId`: the ones in view when
 * the run starts, which `createRun` recorded before there was a step to report them in (ETH-116, ETH-303).
 */
export function announceRememberedEncounters(state: RunState, actorId: EntityId, floorId: FloorId, emit: Emit): void {
  const memory = getMemory(state, floorId);
  const { width } = memory.terrain;
  for (const id of getFloor(state, floorId).entities) {
    const e = getEntity(state, id);
    const part = e.feature;
    if (part?.kind !== 'encounter' && part?.kind !== 'gate') continue;
    if (memory.features[e.pos.y * width + e.pos.x]?.feature.kind !== part.kind) continue;
    const at = { floor: floorId, pos: { x: e.pos.x, y: e.pos.y } };
    if (part.kind === 'gate') emit({ type: 'gateSighted', actor: actorId, feature: e.id, section: part.section, ...charted(state, part.section), ...at });
    else emit({ type: 'encounterSighted', actor: actorId, feature: e.id, encounter: part.encounter, ...at });
  }
  announceSigns(state, floorId, actorId, emit);
}

/** Updates the memory with what every living party member sees now. */
export function perceiveParty(state: RunState): void {
  for (const id of state.party) {
    const member = state.entities[id];
    if (member?.actor !== undefined && member.actor.hp > 0) perceive(state, id);
  }
}

/**
 * A `u8` mask of the tiles on `floorId` that at least one living party member there can see
 * right now (1 seen, 0 not). This is the map's "in view" layer. Use `standing` for actors whose
 * visibility on an occupied curtain must match the two-way line-of-sight check.
 */
export function partyVisible(state: RunState, floorId: FloorId, standing = false): Grid {
  const { width, height } = getFloor(state, floorId).terrain;
  const mask = new Grid(width, height, 'u8');
  const sight = sightBlockers(state, floorId);
  const blocks = standing ? sight : asWalls(sight);
  for (const id of state.party) {
    const member = state.entities[id];
    if (member?.actor === undefined || member.floor !== floorId || member.actor.hp <= 0) continue;
    for (const { x, y } of fieldOfView(state, member as ActorEntity, blocks)) mask.cells[y * width + x] = 1;
  }
  return mask;
}

/** How much of a floor the party has seen. */
export interface Explored {
  /** Floor tiles the party has seen. */
  seen: number;
  /** Floor tiles on the floor, reachable or not. */
  total: number;
  /** `seen / total`, from 0 to 1 (1 for a floor with no floor tiles). */
  fraction: number;
}

/**
 * How much of a floor's walkable ground the party has seen. Walls don't count, so a fully seen
 * floor is at 1 however much rock surrounds it. Doors and stairs stand on floor tiles and count.
 * Tiles `skip` names are left out of both numbers.
 */
export function explored(state: RunState, floorId: FloorId, skip?: (x: number, y: number) => boolean): Explored {
  const { cells: terrain, width } = getFloor(state, floorId).terrain;
  const remembered = getMemory(state, floorId).terrain.cells;
  let seen = 0;
  let total = 0;
  for (let i = 0; i < terrain.length; i++) {
    if (!isWalkable(terrain[i] as number) || skip?.(i % width, Math.floor(i / width)) === true) continue;
    total++;
    if (remembered[i] !== 0) seen++;
  }
  return { seen, total, fraction: total === 0 ? 1 : seen / total };
}
