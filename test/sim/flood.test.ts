import { describe, expect, it } from 'vitest';
import { CONTRACT_RECOVER_RELIC, defineDungeon, DUNGEON_OLD_DELVE, FLOOR_TYPES } from '../../src/content';
import type { FloorTypeDef } from '../../src/content';
import { DIRS_8, Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import {
  checkInvariants,
  createRun,
  ensureFloor,
  generateFloor,
  GEN_STEPS,
  getEntity,
  getFloor,
  moveEntity,
  parseFloorText,
  spawnMonster,
  step,
  Terrain,
} from '../../src/sim';
import type { ActorEntity, EntityId, FloorPlan, SimEvent } from '../../src/sim';
import { findReviveSpot } from '../../src/sim/abilities/reviveEffects';
import { detectFloorRooms } from '../../src/sim/combat/encounterSurge';
import { arrivalTile } from '../../src/sim/floors/dungeon';
import { dryProblems } from '../../src/sim/gen/dryNetwork';
import type { FloorDraft } from '../../src/sim/gen/types';
import { loreConfig, VAN } from './resurrectionScene';

const FLOODED = FLOOR_TYPES.get('floor.flooded');
const VAST = FLOOR_TYPES.get('floor.flooded_vast');
const DEFS = [
  { type: FLOODED, rooms: 14, share: 0.15 },
  { type: VAST, rooms: 22, share: 0.35 },
] as const;
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);
const FEW = Array.from({ length: 24 }, (_, i) => i + 1);

const bareDraft = (type: FloorTypeDef, seed: number): FloorDraft => ({
  terrain: new Grid(type.size.w, type.size.h, 'u8', Terrain.Wall),
  rooms: [],
  features: [],
  starts: [],
  depth: 8,
  danger: 8,
  partySize: 1,
  loot: Rng.seeded(seed, 'loot'),
  items: [],
  spawns: [],
});

/** Runs the steps of `type` up to and including `gen.flood` on a bare draft, so the rooms can be read. */
function layout(type: FloorTypeDef, seed: number): FloorDraft {
  const rng = Rng.seeded(seed, 'dungeon');
  const draft = bareDraft(type, seed);
  for (const { step: id, params } of type.steps) {
    GEN_STEPS.get(id).bind(params)(draft, rng);
    if (id === 'gen.flood') break;
  }
  return draft;
}

const gen = (type: FloorTypeDef, seed: number, depth = 8): FloorPlan => generateFloor(type, Rng.seeded(seed, 'dungeon'), { depth });

function shareOf(terrain: Grid): number {
  let water = 0;
  let open = 0;
  for (const c of terrain.cells) {
    if (c === Terrain.DeepWater) water++;
    if (c !== Terrain.Wall) open++;
  }
  return water / open;
}

/** Variant of `type` with the `gen.flood` params changed. */
function withFlood(type: FloorTypeDef, params: Record<string, number>): FloorTypeDef {
  return { ...type, steps: type.steps.map((s) => (s.step === 'gen.flood' ? { ...s, params: { ...(s.params as object), ...params } } : s)) };
}

/** Number of 8-way connected water ponds, and the water tiles. */
function ponds(terrain: Grid): { count: number; tiles: number } {
  const seen = new Grid(terrain.width, terrain.height, 'u8');
  let count = 0;
  let tiles = 0;
  for (let y = 0; y < terrain.height; y++) {
    for (let x = 0; x < terrain.width; x++) {
      if (terrain.get(x, y) !== Terrain.DeepWater || seen.get(x, y) === 1) continue;
      count++;
      seen.set(x, y, 1);
      const queue = [{ x, y }];
      for (const p of queue) {
        tiles++;
        terrain.forEachNeighbor(
          p.x,
          p.y,
          (nx, ny) => {
            if (seen.get(nx, ny) === 1 || terrain.get(nx, ny) !== Terrain.DeepWater) return;
            seen.set(nx, ny, 1);
            queue.push({ x: nx, y: ny });
          },
          DIRS_8,
        );
      }
    }
  }
  return { count, tiles };
}

const DUNGEONS = new Map(DEFS.map(({ type }) => [type.id, makeDungeon(type)]));
const dungeonFor = (type: FloorTypeDef) => DUNGEONS.get(type.id) as ReturnType<typeof makeDungeon>;

function makeDungeon(type: FloorTypeDef) {
  return defineDungeon({
    ...DUNGEON_OLD_DELVE,
    id: `dungeon.test_${type.id.slice('floor.'.length)}`,
    depth: { min: 2, max: 2 },
    floorType: type.id,
    danger: { start: 6, perFloor: 1 },
    strata: undefined,
  });
}

describe.each(DEFS)('$type.id (ETH-313)', ({ type, rooms, share }) => {
  it('has the size of its design and a registered, bindable step list', () => {
    expect(type.size).toEqual(type === FLOODED ? { w: 80, h: 40 } : { w: 108, h: 54 });
    expect(() => layout(type, 1)).not.toThrow();
    expect(type.steps.map((s) => s.step)).toEqual([
      'gen.rooms', 'gen.winding', 'gen.doors', 'gen.stairs', 'gen.flood', 'gen.fountains', 'gen.loot', 'gen.monsters', 'gen.caches',
    ]);
  });

  it('keeps a dry route to every room, door, stairs and dry tile, with the share of water on target (200 seeds)', () => {
    const dryPerRoom = (type.steps.find((s) => s.step === 'gen.flood')?.params as { dryPerRoom: number }).dryPerRoom;
    for (const seed of SEEDS) {
      const draft = layout(type, seed);
      expect(dryProblems(draft.terrain, draft.features, draft.rooms, dryPerRoom), `seed ${seed}`).toEqual([]);
      expect(draft.rooms.length).toBeGreaterThanOrEqual(Math.ceil(rooms * 0.9));
      expect(Math.abs(shareOf(draft.terrain) - share), `seed ${seed}`).toBeLessThanOrEqual(0.03);
    }
  });

  it('puts nothing on water: no feature, item or spawn, and every dry tile is still reachable after the later steps', () => {
    for (const seed of FEW) {
      const plan = gen(type, seed);
      expect(dryProblems(plan.terrain, plan.features, [], 0), `seed ${seed}`).toEqual([]);
      for (const f of plan.features) expect(plan.terrain.get(f.pos.x, f.pos.y)).toBe(Terrain.Floor);
      for (const i of plan.items ?? []) expect(plan.terrain.get(i.pos.x, i.pos.y)).toBe(Terrain.Floor);
      for (const s of plan.spawns ?? []) expect(plan.terrain.get(s.pos.x, s.pos.y)).toBe(Terrain.Floor);
      expect((plan.items ?? []).length).toBeGreaterThan(0);
      expect((plan.spawns ?? []).length).toBeGreaterThan(0);
    }
  });

  it('generates the same floor from the same seed, and different floors from different seeds', () => {
    expect(gen(type, 7)).toEqual(gen(type, 7));
    expect(gen(type, 7).terrain.cells).not.toEqual(gen(type, 8).terrain.cells);
  });

  it('leaves a surge room (a dry 3x3) on every floor, and finds the stairs a free tile when their patch is full', () => {
    for (const seed of FEW) expect(detectFloorRooms(gen(type, seed).terrain).length, `seed ${seed}`).toBeGreaterThan(0);
    const state = createRun({ party: [loreConfig(), VAN], dungeonId: dungeonFor(type).id, monsters: false }, 3);
    const up = getFloor(state, 'd1').entities.map((id) => getEntity(state, id)).find((e) => e.feature?.kind === 'stairs' && e.feature.dir === 'up') as { pos: Pos };
    const terrain = Grid.wrap(getFloor(state, 'd1').terrain);
    // Stand monsters on every dry tile round the stairs: the fix-up still finds a dry tile.
    const around: Pos[] = [];
    terrain.forEachNeighbor(up.pos.x, up.pos.y, (x, y) => around.push({ x, y }), DIRS_8);
    for (const p of around) {
      if (terrain.get(p.x, p.y) !== Terrain.Floor) continue;
      try {
        spawnMonster(state, 'monster.gloam_rat', 'd1', p);
      } catch {
        // The party already stands here.
      }
    }
    const tile = arrivalTile(state, 'd1', up.pos);
    expect(tile).not.toBeNull();
    expect(terrain.get((tile as Pos).x, (tile as Pos).y)).toBe(Terrain.Floor);
  });
});

describe('flooded floors in play (ETH-313)', () => {
  for (const { type } of DEFS) {
    const dungeon = dungeonFor(type);
    it(`${type.id}: lets the baseline recover the relic and make it back out with no stuck events`, () => {
      for (const seed of [2, 5, 9]) {
        const state = createRun({ party: [loreConfig(), VAN], dungeonId: dungeon.id, contracts: [CONTRACT_RECOVER_RELIC.id], monsters: false, floorTurnCap: 3000 }, seed);
        for (const id of state.party) {
          const a = getEntity(state, id as EntityId) as ActorEntity;
          expect(Grid.wrap(getFloor(state, a.floor).terrain).get(a.pos.x, a.pos.y)).toBe(Terrain.Floor);
        }
        const events: SimEvent[] = [];
        for (let i = 0; i < 9000 && state.domains.run.end === null; i++) events.push(...step(state, []));
        expect(events.some((e) => e.type === 'stuck'), `seed ${seed}`).toBe(false);
        expect(state.domains.run.end?.outcome, `seed ${seed}`).toBe('victory');
        expect(checkInvariants(state)).toEqual([]);
      }
    });

    it(`${type.id}: puts the relic, the monsters and the party's starts on dry floor`, () => {
      for (const seed of [2, 5, 9]) {
        const state = createRun({ party: [loreConfig(), VAN], dungeonId: dungeon.id, contracts: [CONTRACT_RECOVER_RELIC.id] }, seed);
        ensureFloor(state, 'd2');
        for (const floor of ['d1', 'd2']) {
          const terrain = Grid.wrap(getFloor(state, floor).terrain);
          for (const id of getFloor(state, floor).entities) {
            const e = getEntity(state, id);
            expect(terrain.get(e.pos.x, e.pos.y), `${floor} ${e.def}`).toBe(Terrain.Floor);
          }
        }
        expect(checkInvariants(state)).toEqual([]);
      }
    });
  }
});

describe('gen.flood knobs and checks (ETH-313)', () => {
  it('with no water share leaves no water', () => {
    for (const seed of [1, 2, 3]) expect(shareOf(layout(withFlood(FLOODED, { waterShare: 0 }), seed).terrain)).toBe(0);
  });

  it('rejects out-of-range, inverted and unknown parameters with a clear message', () => {
    const bind = (params: unknown) => () => GEN_STEPS.get('gen.flood').bind(params);
    expect(bind({ waterShare: 0.9 })).toThrow(/waterShare/);
    expect(bind({ blobMin: 30, blobMax: 10 })).toThrow(/blobMin \(30\) is above blobMax \(10\)/);
    expect(bind({ blobMin: 1, blobMax: 0 })).toThrow(RangeError);
    expect(bind({ dryPerRoom: 2 })).toThrow(/dryPerRoom/);
    expect(bind({ lakes: 3 })).toThrow(/unknown parameter "lakes"/);
    expect(bind({})).not.toThrow();
    expect(() => GEN_STEPS.get('gen.winding').bind({ bends: 99 })).toThrow(/bends/);
  });

  it('keeps more dry floor in the rooms when dryPerRoom grows', () => {
    const dryInRooms = (type: FloorTypeDef) => {
      let dry = 0;
      for (const seed of [1, 2, 3, 4]) {
        const d = layout(type, seed);
        for (const r of d.rooms) {
          for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (d.terrain.get(x, y) === Terrain.Floor) dry++;
        }
      }
      return dry;
    };
    const wet = withFlood(VAST, { waterShare: 0.5 });
    expect(dryInRooms(withFlood(wet, { dryPerRoom: 30 }))).toBeGreaterThan(dryInRooms(withFlood(wet, { dryPerRoom: 4 })));
  });

  it('makes fewer, larger ponds from larger blobs', () => {
    const measure = (type: FloorTypeDef) => {
      let count = 0;
      let tiles = 0;
      for (const seed of [1, 2, 3, 4]) {
        const p = ponds(layout(type, seed).terrain);
        count += p.count;
        tiles += p.tiles;
      }
      return { count, size: tiles / count };
    };
    const small = measure(withFlood(FLOODED, { blobMin: 2, blobMax: 4 }));
    const large = measure(withFlood(FLOODED, { blobMin: 30, blobMax: 60 }));
    expect(large.count).toBeLessThan(small.count);
    expect(large.size).toBeGreaterThan(small.size);
  });

  it('throws when it runs with no stairs or no rooms, and a floor type error names the step', () => {
    const flood = GEN_STEPS.get('gen.flood').bind({});
    expect(() => flood(bareDraft(FLOODED, 1), Rng.seeded(1, 'dungeon'))).toThrow(/stairs/);
    const rng = Rng.seeded(1, 'dungeon');
    const draft = bareDraft(FLOODED, 1);
    for (const id of ['gen.rooms', 'gen.winding', 'gen.doors', 'gen.stairs']) GEN_STEPS.get(id).bind(FLOODED.steps.find((s) => s.step === id)?.params)(draft, rng);
    draft.rooms.length = 0;
    expect(() => flood(draft, rng)).toThrow(/rooms/);
    const broken: FloorTypeDef = { ...FLOODED, id: 'floor.test_broken', steps: [FLOODED.steps[0] as never, { step: 'gen.flood' }] };
    expect(() => generateFloor(broken, Rng.seeded(1, 'dungeon'))).toThrow(/Floor type "floor.test_broken" step 2 \("gen.flood"\)/);
  });

  it('fails readably when water already cuts the stairs off, and the validator names each fault', () => {
    const plan = parseFloorText(['#########', '#<.~~~.>#', '#########']);
    const draft = bareDraft(FLOODED, 1);
    draft.terrain = plan.terrain;
    draft.features = plan.features;
    draft.rooms = [{ x: 1, y: 1, w: 2, h: 1 }, { x: 6, y: 1, w: 2, h: 1 }];
    expect(() => GEN_STEPS.get('gen.flood').bind({})(draft, Rng.seeded(1, 'dungeon'))).toThrow(/no dry route/);
    const problems = dryProblems(plan.terrain, plan.features, draft.rooms, 4).join('; ');
    expect(problems).toMatch(/stairs at \(7, 1\) has no dry route from the stairs up/);
    expect(problems).toMatch(/dry tiles are cut off/);
    expect(problems).toMatch(/room 2 has 0 dry tiles/);
  });
});

describe('winding passages (ETH-313)', () => {
  it('connect every room, take more floor with a higher bends knob, and are deterministic', () => {
    const build = (bends: number, seed: number) => {
      const type = { ...FLOODED, steps: FLOODED.steps.slice(0, 2).map((s) => (s.step === 'gen.winding' ? { ...s, params: { extraChance: 0, bends } } : s)) };
      const rng = Rng.seeded(seed, 'dungeon');
      const draft = bareDraft(type, seed);
      for (const s of type.steps) GEN_STEPS.get(s.step).bind(s.params)(draft, rng);
      return draft;
    };
    let straight = 0;
    let bent = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const a = build(0, seed);
      const b = build(6, seed);
      for (const d of [a, b]) {
        const start = { x: d.rooms[0]?.x as number, y: d.rooms[0]?.y as number };
        const seen = new Grid(d.terrain.width, d.terrain.height, 'u8');
        seen.set(start.x, start.y, 1);
        const queue = [start];
        for (const p of queue) {
          d.terrain.forEachNeighbor(p.x, p.y, (x, y) => {
            if (seen.get(x, y) === 1 || d.terrain.get(x, y) === Terrain.Wall) return;
            seen.set(x, y, 1);
            queue.push({ x, y });
          });
        }
        expect(queue.length).toBe(d.terrain.cells.filter((c) => c !== Terrain.Wall).length);
      }
      straight += a.terrain.cells.filter((c) => c !== Terrain.Wall).length;
      bent += b.terrain.cells.filter((c) => c !== Terrain.Wall).length;
    }
    expect(bent).toBeGreaterThan(straight);
    expect(build(3, 4).terrain.cells).toEqual(build(3, 4).terrain.cells);
  });
});

describe('floor types and water, across the registry (ETH-313)', () => {
  it('never puts a feature, item or spawn on water on any registered floor type', () => {
    for (const type of FLOOR_TYPES.all()) {
      for (const seed of [1, 2]) {
        const plan = gen(type, seed);
        for (const f of plan.features) expect(plan.terrain.get(f.pos.x, f.pos.y), `${type.id} feature`).toBe(Terrain.Floor);
        for (const i of plan.items ?? []) expect(plan.terrain.get(i.pos.x, i.pos.y), `${type.id} item`).toBe(Terrain.Floor);
        for (const s of plan.spawns ?? []) expect(plan.terrain.get(s.pos.x, s.pos.y), `${type.id} spawn`).toBe(Terrain.Floor);
      }
    }
  });
});

describe('reviving a body in a pond (ETH-313)', () => {
  it('lands on the nearest dry tile, not in the water and not nowhere', () => {
    const state = createRun({ party: [loreConfig(), VAN], floorText: ['###########', '#<..~~~...#', '#@..~~~..>#', '###########'], monsters: false }, 1);
    const lore = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const van = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    moveEntity(state, van.id, 'd1', { x: 5, y: 2 });
    const spot = findReviveSpot(state, lore, van);
    expect(spot).not.toBeNull();
    expect(Grid.wrap(getFloor(state, 'd1').terrain).get((spot as Pos).x, (spot as Pos).y)).toBe(Terrain.Floor);
  });
});
