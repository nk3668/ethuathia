/**
 * The return-trip deep surge (ETH-136, ETH-157): places the wave `surgePlan.ts` sizes on the floor
 * `surgeContext.ts` reads, as room squads, hunter patrols and a fallback, biased toward the ascent.
 */
import { Rng, seedState } from '../../core';
import type { Grid, Pos } from '../../core';
import { configEliteBonus } from '../../content';
import type { DungeonEcology, MonsterDef, MonsterRole, SquadSlot } from '../../content';
import { dungeonDepth, floorDanger, floorDungeon, floorEcology } from '../floors/dungeon';
import { roomInterior, roomTiles } from '../gen/roomGeometry';
import type { DraftRoom, Rect } from '../gen/types';
import { buildGoalMap, UNREACHABLE } from '../goalMap';
import { Terrain } from '../state';
import { surgeEffect } from '../stats/omenEffects';
import type { FloorId, RunState } from '../state';
import { buildPatrolWaypoints } from './encounterPatrols';
import {
  chebyshev,
  pickBlueprint,
  pickClusteredTile,
  pickMonsterForSlot,
  recordPlacement,
  sharedTagsAcrossRequiredSlots,
  tileKey,
} from './encounterShared';
import type { FloorLayout } from './encounterShared';
import type { MonsterPatrol } from './groupAi';
import { pickWeightedForDanger, spawnMonster } from './monsters';
import type { RespawnOptions } from './monsters';
import { rollTemplates } from './overlay';
import { buildScaledLocalSurgeOverlay } from './dangerScaling';
import { pickSurgeSource, surgeSourceFloors } from './surgeSource';
import { eliteLootStream, withEliteLoot } from './eliteLoot';
import { monsterRiskOverlay } from './risk';
import { buildSurgeFloorContext } from './surgeContext';
import { pickSurgeDangerAndPool, resolveSurgeWavePlan, surgeTemplateChance } from './surgePlan';

/**
 * Spawns a deterministic post-contract return-trip deep surge on `floorId` (ETH-136):
 * - Anchors Danger to `[max(1, bottomDanger - surge.dangerWindow), bottomDanger]` unless an
 *   explicit `options.depthShift` override is passed. `bottomDanger` is the dungeon's bottom; with
 *   a `surgeEcology` it is the deepest floor the party reached.
 * - With a `surgeEcology`, `surge.localShare` of the groups are Roused locals
 *   (`buildScaledLocalSurgeOverlay`). The others draw from the deep ecology once the bottom was
 *   reached, else each group from one of the last floors reached (`surgeSource.ts`, ETH-358).
 * - Raises template probability by `+surge.templateBonus` over `templateChanceFor(dungeon, danger)`.
 * - Scales wave size by `surge.countMul` (honoring `options.min` / `options.max` overrides).
 * - Biases cohesive room squads (`groupId`, `homeRoom`) and hunter patrols (`groupId`, `patrol`)
 *   toward the `arrivalPos -> stairsUp` ascent route while strictly honoring `stairsDistance`
 *   from arrival stairs, exit stairs, and living party members, and excluding stairs rooms.
 */
export function surgeFloor(
  state: RunState,
  floorId: FloorId,
  arrivalPos: Pos,
  wave: number,
  options: RespawnOptions = {},
): number {
  const floor = state.floors[floorId];
  if (floor === undefined) throw new Error(`Unknown floor "${floorId}"`);
  const dungeon = floorDungeon(state, floor.depth);
  const localEcology = floorEcology(state, floor.depth);
  const localDanger = floorDanger(state, floor.depth);
  const surgeConfig = dungeon.encounters?.surge;
  // When a dungeon defines `surgeEcology`, anchor the surge to the deepest floor the party actually reached
  // so mid-depth contracts (e.g. Far Muster on floor 14) don't summon floor-25 pursuers against a level-12 party.
  // Turning back above the bottom, each non-Roused group comes from one of the last floors reached (ETH-358).
  const reachedBottom =
    surgeConfig?.surgeEcology !== undefined
      ? Math.max(floor.depth, Math.min(dungeonDepth(state), state.domains.floors.deepest))
      : dungeonDepth(state);
  const bottomDanger = floorDanger(state, reachedBottom);
  const rng = new Rng(seedState(state.seed, `respawn/${floorId}/${wave}`));

  const plan = resolveSurgeWavePlan(state, dungeon, floor.depth, localDanger, bottomDanger, options, rng);
  if (plan === null) return 0;

  const isFullDescent = surgeConfig?.surgeEcology !== undefined && reachedBottom >= dungeonDepth(state);
  const deepEcology = !plan.hasDepthShift && isFullDescent ? surgeConfig.surgeEcology : localEcology;
  const localShare = !plan.hasDepthShift && surgeConfig?.surgeEcology !== undefined ? Math.max(0, Math.min(1, surgeConfig.localShare ?? 0)) : 0;

  const isMidDepth = !plan.hasDepthShift && surgeConfig?.surgeEcology !== undefined && !isFullDescent;
  const sourceFloors = isMidDepth ? surgeSourceFloors(state, floor.depth, reachedBottom, surgeConfig.dangerWindow) : undefined;

  const ctx = buildSurgeFloorContext(state, floorId, arrivalPos, options, rng);
  if (ctx === null) return 0;

  const { dangerMin, dangerMax, templateBonus, hasDepthShift } = plan;
  // ETH-166: multiplying the endpoints alone rounds away a 10% increase on solo waves.
  // A separate roll preserves placement and composition when the count does not change.
  let targetCount = plan.targetCount;
  const fraction = dungeon.encounters?.surge?.extraFraction ?? 0;
  if (fraction > 0 && !hasDepthShift && options.min === undefined && options.max === undefined) {
    const extra = targetCount * fraction;
    const bonus = new Rng(seedState(state.seed, `extra/${floorId}/${wave}`));
    targetCount += Math.floor(extra) + Number(bonus.chance(extra % 1));
  }
  const layout: FloorLayout = { terrain: ctx.terrain, rooms: ctx.rooms };
  const probeWaypoints = buildPatrolWaypoints(layout, ctx.occ, ctx.stairsRoomIndices, ctx.paths, rng, ctx.routeDist);
  const canPatrol = probeWaypoints.length >= 2;

  let patrolTarget = 0;
  let squadTarget = targetCount;
  if (!(hasDepthShift && targetCount === 1)) {
    if (ctx.orderedRooms.length === 0) {
      patrolTarget = canPatrol ? targetCount : 0;
      squadTarget = canPatrol ? 0 : targetCount;
    } else if (targetCount === 1) {
      patrolTarget = canPatrol && rng.chance(0.5) ? 1 : 0;
      squadTarget = 1 - patrolTarget;
    } else if (canPatrol) {
      patrolTarget = targetCount >= 8 ? Math.min(4, Math.floor(targetCount / 3)) : targetCount >= 4 ? rng.int(1, 2) : 1;
      squadTarget = targetCount - patrolTarget;
    }
  }

  // Deep Surge (ETH-186) sends more hunting patrols.
  const extraPatrols = surgeEffect(state)?.patrols ?? 0;
  let minPatrolGroups = 0;
  if (extraPatrols > 0 && canPatrol && !(hasDepthShift && targetCount === 1)) {
    const baseGroups = patrolTarget > 0 ? 1 : 0;
    minPatrolGroups = Math.min(targetCount, baseGroups + extraPatrols);
    patrolTarget = Math.min(targetCount, Math.max(patrolTarget + extraPatrols * 2, minPatrolGroups));
    squadTarget = targetCount - patrolTarget;
  }

  let nextGroupId = ctx.nextGroupId;
  let placed = 0;

  const placeMonster = (
    def: MonsterDef,
    pos: Pos,
    spawnDanger: number,
    monsterOptions: { groupId: number; homeRoom?: Rect; patrol?: MonsterPatrol },
    scaledLocal = false,
  ): void => {
    const tChance = surgeTemplateChance(dungeon, spawnDanger, templateBonus, options.templateChance, hasDepthShift, configEliteBonus(state.config.eliteBonus));
    const templates = rollTemplates(def, rng, tChance);
    const risk = monsterRiskOverlay(state, def, templates.length === 0 ? undefined : { templates }, rng, floor.depth, 'surge');
    const scaled = scaledLocal ? buildScaledLocalSurgeOverlay(localDanger, bottomDanger, risk) : risk;
    // An elite pursuer carries its gear too (ETH-052), from a stream of its own, and never an artifact.
    const overlay = withEliteLoot(scaled, eliteLootStream(state.seed, `${floorId}/surge${wave}/${placed}`), { seed: state.seed, depth: floor.depth, artifacts: false });
    spawnMonster(state, def.id, floorId, pos, overlay, monsterOptions);
    recordPlacement(ctx.occ, def, pos);
    placed++;
  };

  interface GroupMode {
    ecology: DungeonEcology | undefined;
    minD: number;
    maxD: number;
    scaledLocal: boolean;
  }
  /** `held` is the group's earlier non-Roused mode, so a mid-depth group keeps one source floor. */
  const rollGroupMode = (held?: GroupMode): GroupMode => {
    const roused: GroupMode = { ecology: localEcology, minD: localDanger, maxD: localDanger, scaledLocal: true };
    if (localShare > 0 && rng.chance(localShare)) return roused;
    if (sourceFloors === undefined) return { ecology: deepEcology, minD: dangerMin, maxD: dangerMax, scaledLocal: false };
    if (held !== undefined) return held;
    const source = pickSurgeSource(state, sourceFloors, rng);
    return source === undefined ? roused : { ecology: source.ecology, minD: source.danger, maxD: source.danger, scaledLocal: false };
  };

  // 1. Place cohesive room squads in route-biased non-stairs rooms.
  let squadLeft = squadTarget;
  let roomCursor = 0;
  while (squadLeft > 0 && ctx.orderedRooms.length > 0 && roomCursor < ctx.orderedRooms.length * 2) {
    const room = ctx.orderedRooms[roomCursor % ctx.orderedRooms.length] as DraftRoom;
    roomCursor++;
    // Surge squads start on dry floor, swimmers too (ETH-314, Nate Q4 A): only the first-build placement uses water.
    const tiles = roomTiles(room).filter((t) => ctx.terrain.get(t.x, t.y) === Terrain.Floor);
    const mode = rollGroupMode();
    const groupPick = pickSurgeDangerAndPool(mode.minD, mode.maxD, localDanger, bottomDanger, mode.ecology, rng);
    if (groupPick === null) break;

    const groupId = nextGroupId++;
    const wantCount = squadLeft <= 3 ? squadLeft : rng.int(2, Math.min(4, squadLeft));
    const bp = pickBlueprint(groupPick.danger, groupPick.pool, wantCount >= 2 ? 10 : 1, rng);

    let preferTags: string[] | undefined = bp.preferSameTag === true ? sharedTagsAcrossRequiredSlots(bp, groupPick.pool) : undefined;
    let anchorPos: Pos | undefined;
    let squadPlaced = 0;

    for (let sIdx = 0; sIdx < bp.slots.length && squadPlaced < wantCount; sIdx++) {
      const slot = bp.slots[sIdx] as SquadSlot;
      const reserve = bp.slots.slice(sIdx + 1).reduce((sum, s) => sum + s.min, 0);
      const slotMax = Math.max(slot.min, wantCount - squadPlaced - reserve);
      const slotTarget = Math.min(slotMax, Math.max(1, rng.int(slot.min, slot.max)));
      for (let k = 0; k < slotTarget && squadPlaced < wantCount; k++) {
        const picked =
          squadPlaced === 0
            ? groupPick
            : (pickSurgeDangerAndPool(mode.minD, mode.maxD, localDanger, bottomDanger, mode.ecology, rng) ?? groupPick);
        const def = pickMonsterForSlot(slot.roles, picked.pool, picked.danger, rng, mode.ecology, preferTags);
        if (def === undefined) continue;
        const pos = pickClusteredTile(ctx.terrain, ctx.occ, def, tiles, anchorPos, rng);
        if (pos === undefined) break;
        if (anchorPos === undefined) anchorPos = pos;
        if (bp.preferSameTag === true && (preferTags === undefined || preferTags.length === 0)) {
          preferTags = [...def.tags];
        }
        placeMonster(def, pos, picked.danger, { groupId, homeRoom: roomInterior(room, pos) }, mode.scaledLocal);
        squadPlaced++;
        squadLeft--;
      }
    }
  }

  // 2. Place hunter patrol(s) biased toward the ascent route corridors.
  let patrolLeft = patrolTarget;
  const spawnedPatrolStarts: Pos[] = [];
  const basePatrolPool =
    ctx.corridorTiles.length > 0 ? ctx.corridorTiles : ctx.nonStairsRoomTiles.length > 0 ? ctx.nonStairsRoomTiles : ctx.allSafeTiles;

  while (patrolLeft > 0) {
    const waypoints =
      spawnedPatrolStarts.length === 0
        ? probeWaypoints
        : buildPatrolWaypoints(layout, ctx.occ, ctx.stairsRoomIndices, ctx.paths, rng, ctx.routeDist);
    if (waypoints.length < 2) break;

    const groupsLeft = Math.max(1, minPatrolGroups - spawnedPatrolStarts.length);
    const maxForThis = Math.max(1, patrolLeft - (groupsLeft - 1));
    const patrolSize =
      minPatrolGroups === 0 || groupsLeft <= 1
        ? patrolLeft >= 4
          ? rng.int(2, 3)
          : patrolLeft
        : Math.min(maxForThis, maxForThis >= 3 ? rng.int(2, 3) : maxForThis);
    const reach = buildGoalMap(ctx.paths, [waypoints[0] as Pos]);
    const reachablePool = basePatrolPool.filter((t) => reach.get(t.x, t.y) !== UNREACHABLE);
    if (reachablePool.length === 0) break;

    const freeStarts = reachablePool.filter((t) => !ctx.occ.tiles.has(tileKey(t, ctx.width)));
    const startPool = freeStarts.length > 0 ? freeStarts : reachablePool;
    const routeSorted =
      ctx.routeDist === undefined
        ? startPool
        : [...startPool].sort((a, b) => (ctx.routeDist as Grid).get(a.x, a.y) - (ctx.routeDist as Grid).get(b.x, b.y));
    const anchorCandidates =
      spawnedPatrolStarts.length === 0
        ? routeSorted.slice(0, Math.max(1, Math.ceil(routeSorted.length / 2)))
        : [...startPool].sort((a, b) => {
            const minA = Math.min(...spawnedPatrolStarts.map((s) => chebyshev(s, a)));
            const minB = Math.min(...spawnedPatrolStarts.map((s) => chebyshev(s, b)));
            return minB - minA;
          });
    const anchor =
      spawnedPatrolStarts.length === 0
        ? rng.pick(anchorCandidates)
        : rng.pick(anchorCandidates.slice(0, Math.min(8, anchorCandidates.length)));
    spawnedPatrolStarts.push(anchor);

    const nearbyTiles = [...reachablePool].sort((a, b) => chebyshev(a, anchor) - chebyshev(b, anchor));
    const groupId = nextGroupId++;
    const patrol: MonsterPatrol = { waypoints: waypoints.map((w) => ({ x: w.x, y: w.y })), next: 0 };

    let placedInPatrol = 0;
    const mode = rollGroupMode();
    for (let m = 0; m < patrolSize; m++) {
      const picked = pickSurgeDangerAndPool(mode.minD, mode.maxD, localDanger, bottomDanger, mode.ecology, rng);
      if (picked === null) break;
      const patrolRoles: readonly MonsterRole[] = picked.danger < 5 ? ['skirmisher', 'brute'] : ['skirmisher'];
      const def = pickMonsterForSlot(patrolRoles, picked.pool, picked.danger, rng, mode.ecology);
      if (def === undefined) break;
      const pos = pickClusteredTile(ctx.terrain, ctx.occ, def, nearbyTiles, m === 0 ? undefined : anchor, rng);
      if (pos === undefined) break;
      placeMonster(def, pos, picked.danger, {
        groupId,
        patrol: { waypoints: patrol.waypoints.map((w) => ({ x: w.x, y: w.y })), next: 0 },
      }, mode.scaledLocal);
      placedInPatrol++;
      patrolLeft--;
    }
    if (placedInPatrol === 0) break;
  }

  // 3. Fallback if roomless/tiny layouts still have remaining count to place on safe tiles.
  if (placed < targetCount) {
    const sortedFallback =
      ctx.routeDist === undefined
        ? rng.shuffle([...ctx.allSafeTiles])
        : [...ctx.allSafeTiles].sort((a, b) => (ctx.routeDist as Grid).get(a.x, a.y) - (ctx.routeDist as Grid).get(b.x, b.y));
    const fallbackGroupId = nextGroupId;
    let anchor: Pos | undefined;
    let held: GroupMode | undefined;
    while (placed < targetCount) {
      const mode = rollGroupMode(held);
      if (!mode.scaledLocal) held = mode;
      const picked = pickSurgeDangerAndPool(mode.minD, mode.maxD, localDanger, bottomDanger, mode.ecology, rng);
      if (picked === null) break;
      const def = pickWeightedForDanger(picked.pool, picked.danger, rng, mode.ecology);
      const pos = pickClusteredTile(ctx.terrain, ctx.occ, def, sortedFallback, anchor, rng);
      if (pos === undefined) break;
      if (anchor === undefined) anchor = pos;
      placeMonster(def, pos, picked.danger, { groupId: fallbackGroupId }, mode.scaledLocal);
    }
  }

  return placed;
}
