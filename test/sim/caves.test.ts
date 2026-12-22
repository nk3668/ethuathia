import { describe, expect, it } from 'vitest';
import { FLOOR_TYPES } from '../../src/content';
import type { FloorTypeDef } from '../../src/content';
import { DIRS_4, DIRS_8, Rng } from '../../src/core';
import type { Grid, Pos } from '../../src/core';
import { cacheArtifactFor, checkFloorType, generateFloor, Terrain } from '../../src/sim';
import type { FloorPlan } from '../../src/sim';
import { builtCavePockets } from '../../src/sim/gen/cave';
import { inRoom, roomTiles } from '../../src/sim/gen/roomGeometry';
import { rectTiles } from '../../src/sim/gen/types';
import type { DraftRoom, Rect } from '../../src/sim/gen/types';

const WARREN = FLOOR_TYPES.get('floor.caves');
const GROVE = FLOOR_TYPES.get('floor.caves_vast');
const near = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const tile = ({ x, y }: Pos, terrain: Grid) => y * terrain.width + x;

function floorTiles(terrain: Grid): Pos[] {
  const out: Pos[] = [];
  terrain.cells.forEach((value, index) => {
    if (value === Terrain.Floor) out.push({ x: index % terrain.width, y: Math.floor(index / terrain.width) });
  });
  return out;
}

function walk(terrain: Grid, start: Pos, dirs: readonly Pos[], allowed = (pos: Pos) => terrain.get(pos.x, pos.y) === Terrain.Floor) {
  const dist = new Map([[tile(start, terrain), 0]]);
  const queue = [start];
  for (const pos of queue) {
    const steps = dist.get(tile(pos, terrain)) as number;
    terrain.forEachNeighbor(pos.x, pos.y, (x, y) => {
      const next = { x, y };
      const key = tile(next, terrain);
      if (dist.has(key) || !allowed(next)) return;
      dist.set(key, steps + 1);
      queue.push(next);
    }, dirs);
  }
  return dist;
}

function stairs(plan: FloorPlan): [Pos, Pos] {
  const find = (dir: 'up' | 'down') => plan.features.find(({ feature }) => feature.kind === 'stairs' && feature.dir === dir)?.pos;
  return [find('up') as Pos, find('down') as Pos];
}

function caveOnly(type: FloorTypeDef, params: object = {}, size = type.size): FloorTypeDef {
  return { ...type, size, steps: [{ step: 'gen.cave', params: { ...type.steps[0]?.params as object, ...params } }] };
}

function assertInterior(interior: Rect, at: Pos, room: DraftRoom) {
  expect(inRoom(at, interior)).toBe(true);
  expect(rectTiles(interior).every((pos) => inRoom(pos, room))).toBe(true);
  expect(Object.keys(interior).sort()).toEqual(['h', 'w', 'x', 'y']);
}

describe('cellular cave generation', () => {
  it.each([
    [WARREN, 72, 36, 12],
    [GROVE, 100, 50, 20],
  ] as const)('builds deterministic connected rock with irregular, disjoint pockets for $id', (type, width, height, count) => {
    for (const seed of [1, 5, 17]) {
      const plan = generateFloor(type, Rng.seeded(seed));
      const { terrain } = plan;
      expect(generateFloor(type, Rng.seeded(seed))).toEqual(plan);
      expect(terrain.width).toBe(width);
      expect(terrain.height).toBe(height);
      const [up, down] = stairs(plan);
      expect(up).not.toEqual(down);
      expect(plan.features.filter(({ feature }) => feature.kind === 'stairs')).toHaveLength(2);
      expect(plan.features.some(({ feature }) => feature.kind === 'door')).toBe(false);

      const floor = floorTiles(terrain);
      expect(terrain.get(up.x, up.y)).toBe(Terrain.Floor);
      expect(terrain.get(down.x, down.y)).toBe(Terrain.Floor);
      expect(walk(terrain, up, DIRS_4).size).toBe(floor.length);
      expect(floor.every(({ x, y }) => x > 0 && x < width - 1 && y > 0 && y < height - 1)).toBe(true);

      const pockets = builtCavePockets(type, terrain) as DraftRoom[];
      expect(pockets.length).toBeGreaterThanOrEqual(count * 0.8);
      expect(pockets.length).toBeLessThanOrEqual(count);
      const seen = new Set<number>();
      for (const pocket of pockets) {
        const tiles = roomTiles(pocket);
        expect(tiles.length).toBeGreaterThanOrEqual(30);
        expect(tiles.length).toBeLessThanOrEqual(120);
        expect(walk(terrain, tiles[0] as Pos, DIRS_4, (p) => inRoom(p, pocket)).size).toBe(tiles.length);
        for (const p of tiles) {
          expect(terrain.get(p.x, p.y)).toBe(Terrain.Floor);
          const key = tile(p, terrain);
          expect(seen.has(key)).toBe(false);
          seen.add(key);
        }
      }
      expect(pockets.some((p) => p.w * p.h > roomTiles(p).length)).toBe(true);
      expect(seen.size).toBeLessThan(floor.length);
    }
  });

  it('places stairs at the exact movement diameter, including legal diagonal moves', () => {
    for (const seed of [5, 7, 19]) {
      const plan = generateFloor(caveOnly(WARREN, { targetPockets: 2 }, { w: 27, h: 17 }), Rng.seeded(seed));
      const [up, down] = stairs(plan);
      const { terrain } = plan;
      const actual = walk(terrain, up, DIRS_8).get(tile(down, terrain));
      const diameter = Math.max(...floorTiles(terrain).map((p) => Math.max(...walk(terrain, p, DIRS_8).values())));
      expect(actual).toBe(diameter);
    }
  });

  it('makes the Grove more open and carves extra links when requested', () => {
    const openness = (type: FloorTypeDef) => [1, 5, 17].reduce((sum, seed) => {
      const plan = generateFloor(caveOnly(type), Rng.seeded(seed));
      return sum + floorTiles(plan.terrain).length / plan.terrain.cells.length;
    }, 0);
    expect(openness(GROVE)).toBeGreaterThan(openness(WARREN));

    const unlinked = generateFloor(caveOnly(WARREN, { loopLinks: 0 }), Rng.seeded(5)).terrain;
    const linked = generateFloor(caveOnly(WARREN), Rng.seeded(5)).terrain;
    expect(floorTiles(linked).length).toBeGreaterThan(floorTiles(unlinked).length);
    expect(floorTiles(unlinked).every((p) => linked.get(p.x, p.y) === Terrain.Floor)).toBe(true);
  });

  it('falls back after a bounded number of failures, including on a two-tile interior', () => {
    const cave = caveOnly(WARREN, { wallShare: 1, loopLinks: 0 }, { w: 18, h: 10 });
    const rng = Rng.seeded(17);
    const plan = generateFloor(cave, rng);
    expect(generateFloor(cave, Rng.seeded(19))).toEqual(plan);
    expect(walk(plan.terrain, stairs(plan)[0], DIRS_4).size).toBe(floorTiles(plan.terrain).length);
    const expected = Rng.seeded(17);
    for (let draw = 0; draw < (18 - 2) * (10 - 2) * 4; draw++) expected.nextU32();
    expect(rng.state).toEqual(expected.state);

    const tiny = generateFloor(caveOnly(WARREN, { wallShare: 1 }, { w: 3, h: 4 }), Rng.seeded(5));
    expect(stairs(tiny)).toEqual([{ x: 1, y: 1 }, { x: 1, y: 2 }]);
  });

  it.each([
    ['wallShare', 1.1],
    ['smoothingPasses', 4.5],
    ['minPocketSize', 29],
    ['loopLinks', -1],
    ['targetPockets', 0],
    ['unexpected', 1],
  ] as const)('validates %s before generation', (key, value) => {
    expect(() => checkFloorType(caveOnly(WARREN, { [key]: value }))).toThrow(key);
  });

  it('rejects cave floors without room for two stairs', () => {
    expect(() => checkFloorType(caveOnly(WARREN, {}, { w: 3, h: 3 }))).toThrow('at least two tiles');
  });
});

describe('population of irregular cave pockets', () => {
  it.each([WARREN, GROVE])('places rooms, loot, fountains, caches, patrols and guards safely for $id', (type) => {
    // Use the same run seed for both cave types on the depth that holds its artifact.
    const seed = 5;
    const depth = [2, 3, 4, 5, 6, 7, 8].find((d) => cacheArtifactFor(seed, d) !== undefined) as number;
    const forceFountains = {
      ...type,
      steps: type.steps.map((s) => s.step === 'gen.fountains' ? { step: s.step, params: { min: 2, max: 2 } } : s),
    };
    const plan = generateFloor(forceFountains, Rng.seeded(seed), { seed, depth, danger: 7, floorId: `d${depth}` });
    const { terrain } = plan;
    const pockets = builtCavePockets(type, terrain) as DraftRoom[];
    const [up, down] = stairs(plan);
    const pocketAt = (pos: Pos) => pockets.find((room) => inRoom(pos, room));
    const arrivalPocket = pocketAt(up);
    const groups = new Map<number, DraftRoom>();

    const fountains = plan.features.filter(({ feature }) => feature.kind === 'encounter');
    expect(fountains).toHaveLength(2);
    expect(plan.items?.length).toBeGreaterThan(5);
    for (const { pos } of [...fountains, ...(plan.items ?? [])]) expect(pocketAt(pos)).toBeDefined();

    const cache = plan.features.find(({ feature }) => feature.kind === 'cache');
    if (cache?.feature.kind !== 'cache') throw new Error('seeded cache required');
    const cachePocket = pocketAt(cache.pos) as DraftRoom;
    assertInterior(cache.feature.room, cache.pos, cachePocket);
    expect(plan.items?.find((i) => near(i.pos, cache.pos) === 0)?.item.artifact).toBeDefined();

    const spawns = plan.spawns ?? [];
    expect(spawns.some((s) => s.monster?.patrol !== undefined)).toBe(true);
    expect(spawns.some((s) => s.monster?.homeRoom !== undefined && pocketAt(s.pos) === cachePocket)).toBe(true);
    for (const spawn of spawns) {
      expect(terrain.get(spawn.pos.x, spawn.pos.y)).toBe(Terrain.Floor);
      expect(plan.features.some((f) => near(f.pos, spawn.pos) === 0)).toBe(false);
      expect(Math.min(near(up, spawn.pos), near(down, spawn.pos))).toBeGreaterThanOrEqual(7);
      const pocket = pocketAt(spawn.pos);
      const monster = spawn.monster;
      if (monster?.homeRoom !== undefined) {
        expect(pocket).toBeDefined();
        expect(pocket).not.toBe(arrivalPocket);
        assertInterior(monster.homeRoom, spawn.pos, pocket as DraftRoom);
        const group = monster.groupId as number;
        if (groups.has(group)) expect(groups.get(group)).toBe(pocket);
        groups.set(group, pocket as DraftRoom);
      }
      if (monster?.patrol !== undefined) {
        expect(pocket).toBeUndefined();
        const reach = walk(terrain, spawn.pos, DIRS_8);
        const visited = monster.patrol.waypoints.map((p) => {
          expect(reach.has(tile(p, terrain))).toBe(true);
          expect(near(up, p)).toBeGreaterThan(0);
          expect(near(down, p)).toBeGreaterThan(0);
          return pocketAt(p);
        });
        expect(visited.every((p) => p !== undefined && p !== arrivalPocket)).toBe(true);
        expect(new Set(visited).size).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
