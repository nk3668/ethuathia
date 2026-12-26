/**
 * Placing a group of monsters on a floor the party is standing on, out of its sight: what Short Leash's hunting packs
 * (ETH-067) and Unquiet Halls' newcomers (ETH-129) share. It draws only from the caller's own stream.
 */
import { Grid, Rng, seedState } from '../../core';
import type { Pos } from '../../core';
import { MONSTERS } from '../../content';
import type { MonsterDef, MonsterRole } from '../../content';
import { canPlaceOnTile, pickClusteredTile, pickMonsterForSlot, recordPlacement, tileKey } from '../combat/encounterShared';
import type { OccupancyTracker } from '../combat/encounterShared';
import { floorOpenPathGrid } from '../combat/groupAi';
import { DEFAULT_RESPAWN_STAIRS_DISTANCE, monstersForDanger, nextGroupId, templateChanceFor } from '../combat/monsters';
import { rollTemplates } from '../combat/overlay';
import { isStanding, sharesTile } from '../entities';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { partyVisible } from '../perception';
import { isFirmGround } from '../state';
import type { ActorEntity, FloorId, RunState } from '../state';
import { floorRisk } from '../stats/omenEffects';
import { floorDanger, floorDungeon, floorEcology, floorNode } from './dungeon';

/** The floors a living party member stands on, in party order. */
export function partyFloors(state: RunState): FloorId[] {
  const out: FloorId[] = [];
  for (const id of state.party) {
    const e = state.entities[id];
    if (e?.actor !== undefined && e.actor.hp > 0 && !out.includes(e.floor)) out.push(e.floor);
  }
  return out;
}

/** One monster of an arriving group, its tile and rolls settled, for the caller to spawn. */
export interface Arrival {
  def: MonsterDef;
  pos: Pos;
  templates: ReturnType<typeof rollTemplates>;
  groupId: number;
  /** Its place in the group, from 0. */
  index: number;
}

/**
 * Sends one group onto `floorId` and says how many arrived: none when there is no tile to arrive on, no monster to
 * send, or the run has none (`RunConfig.monsters: false`). A group is 1 monster below Danger 5 and 2 or 3 above, never
 * more than `room`, from the floor's own monsters. `spawn` is called for each with the living party on the floor.
 */
export function sendGroup(
  state: RunState,
  floorId: FloorId,
  stream: string,
  room: number,
  spawn: (arrival: Arrival, party: readonly ActorEntity[]) => void,
): number {
  if (state.config.monsters === false) return 0;
  const depth = floorNode(state, floorId).depth;
  const danger = floorDanger(state, depth);
  const ecology = floorEcology(state, floorId);
  const pool = monstersForDanger(danger, ecology).filter((def) => def.unique !== true);
  if (pool.length === 0) return 0;

  const party = state.party.flatMap((id) => {
    const e = state.entities[id];
    return e?.actor !== undefined && e.actor.hp > 0 && e.floor === floorId ? [e as ActorEntity] : [];
  });
  const { terrain, occ, tiles } = arrivalTiles(state, floorId, party);
  if (tiles.length === 0) return 0;

  const rng = new Rng(seedState(state.seed, stream));
  const size = Math.min(room, danger < 5 ? 1 : rng.int(2, 3));
  const roles: readonly MonsterRole[] = danger < 5 ? ['skirmisher', 'brute'] : ['skirmisher'];
  const chance = templateChanceFor(floorDungeon(state, floorId), danger, 0, floorRisk(state));
  const groupId = nextGroupId(state, floorId);
  let anchor: Pos | undefined;
  let placed = 0;
  for (let i = 0; i < size; i++) {
    const def = pickMonsterForSlot(roles, pool, danger, rng, ecology);
    if (def === undefined) break;
    const pos = pickClusteredTile(terrain, occ, def, tiles, anchor, rng);
    if (pos === undefined) continue;
    anchor ??= pos;
    spawn({ def, pos, templates: rollTemplates(def, rng, chance), groupId, index: i }, party);
    recordPlacement(occ, def, pos);
    placed++;
  }
  return placed;
}

/**
 * Where a group may arrive: open floor out of the party's sight, clear of the stairs and of the party, that can walk to
 * it, the nearer half by walking distance so it is met. The walk is a monster's, so a clearing's own tiles can't be
 * entered on it (`floorPathGrid`), but it does reach a curtain's tile: `takenFeatures` is what keeps a group off that
 * one, the curtain being a feature. Don't drop that check.
 */
function arrivalTiles(state: RunState, floorId: FloorId, party: readonly ActorEntity[]): { terrain: Grid; occ: OccupancyTracker; tiles: Pos[] } {
  const floor = state.floors[floorId] as NonNullable<RunState['floors'][FloorId]>;
  const terrain = Grid.wrap(floor.terrain);
  const width = terrain.width;
  const takenFeatures = new Set<number>();
  const avoid: Pos[] = party.map((m) => m.pos);
  const tiles = new Map<number, { count: number; allShare: boolean }>();
  for (const id of floor.entities) {
    const e = state.entities[id];
    if (e === undefined) continue;
    if (e.feature !== undefined) {
      takenFeatures.add(tileKey(e.pos, width));
      if (e.feature.kind === 'stairs') avoid.push(e.pos);
    }
    if (!isStanding(e)) continue;
    const k = tileKey(e.pos, width);
    const existing = tiles.get(k);
    if (existing === undefined) tiles.set(k, { count: 1, allShare: sharesTile(e) });
    else tiles.set(k, { count: existing.count + 1, allShare: existing.allShare && sharesTile(e) });
  }
  const occ: OccupancyTracker = { width, takenFeatures, stairs: [], avoid, stairsDistance: DEFAULT_RESPAWN_STAIRS_DISTANCE, tiles };
  const seen = partyVisible(state, floorId);
  const walk = buildGoalMap(floorOpenPathGrid(state, floorId), party.map((m) => m.pos));
  const open: Pos[] = [];
  // Any pool monster stands on plain floor, so one probe answers for the tile's features, distance and occupancy.
  const probe = MONSTERS.all()[0];
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < width; x++) {
      const p = { x, y };
      if (!isFirmGround(terrain.get(x, y)) || seen.cells[y * width + x] === 1 || walk.get(x, y) === UNREACHABLE) continue;
      if (probe !== undefined && !canPlaceOnTile(terrain, occ, probe, p)) continue;
      open.push(p);
    }
  }
  open.sort((a, b) => walk.get(a.x, a.y) - walk.get(b.x, b.y) || a.y - b.y || a.x - b.x);
  return { terrain, occ, tiles: open.slice(0, Math.ceil(open.length / 2)) };
}
