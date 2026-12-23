import { describe, expect, it } from 'vitest';
import { CONTRACT_RECOVER_RELIC, MONSTERS, defineDungeon, defineStratum, DUNGEON_OLD_DELVE, FLOOR_TYPES, STRATUM_BLACK_FATHOMS, STRATUM_UPPER_WORKINGS } from '../../src/content';
import type { FloorTypeDef } from '../../src/content';
import { DIRS_8, Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import {
  canStandOn,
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
  stairsOn,
  step,
  Terrain,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, EntityId, FloorPlan, SimEvent } from '../../src/sim';
import { findReviveSpot, MAX_REVIVE_PLACE_DISTANCE, MAX_REVIVE_SEARCH_STEPS } from '../../src/sim/abilities/reviveEffects';
import { detectFloorRooms } from '../../src/sim/combat/encounterSurge';
import { arrivalTile } from '../../src/sim/floors/dungeon';
import { dryProblems, dryReach } from '../../src/sim/gen/dryNetwork';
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
      for (const s of plan.spawns ?? []) expect(canStandOn(MONSTERS.get(s.def), plan.terrain.get(s.pos.x, s.pos.y))).toBe(true);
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
    // Stand monsters on every dry tile within 3 of the stairs, the stairs tile too: the fix-up must search past that.
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const p = { x: up.pos.x + dx, y: up.pos.y + dy };
        if (!terrain.inBounds(p.x, p.y) || terrain.get(p.x, p.y) !== Terrain.Floor) continue;
        try {
          spawnMonster(state, 'monster.gloam_rat', 'd1', p);
        } catch {
          // The party already stands here.
        }
      }
    }
    const taken = (t: Pos) => Object.values(state.entities).some((e) => e.actor !== undefined && e.floor === 'd1' && e.pos.x === t.x && e.pos.y === t.y);
    expect(taken(up.pos)).toBe(true);
    const tile = arrivalTile(state, 'd1', up.pos) as Pos;
    expect(tile).not.toBeNull();
    expect(terrain.get(tile.x, tile.y)).toBe(Terrain.Floor);
    expect(taken(tile)).toBe(false);
    expect(Math.max(Math.abs(tile.x - up.pos.x), Math.abs(tile.y - up.pos.y))).toBeGreaterThanOrEqual(3);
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
            // Only a swimmer (the Floodborn, ETH-314) may start in water.
            if (e.monster === undefined) expect(terrain.get(e.pos.x, e.pos.y), `${floor} ${e.def}`).toBe(Terrain.Floor);
            else expect(canStandOn(MONSTERS.get(e.def), terrain.get(e.pos.x, e.pos.y)), `${floor} ${e.def}`).toBe(true);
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

describe('flooded floors under the encounter systems (ETH-313)', () => {
  /** Every entity (and patrol waypoint) of `floor` is on dry floor reachable on foot from the stairs up. */
  function expectDry(state: ReturnType<typeof createRun>, floor: string, label: string): void {
    const terrain = Grid.wrap(getFloor(state, floor).terrain);
    const up = stairsOn(state, floor, 'up');
    if (up === undefined) throw new Error('no stairs up');
    const reach = dryReach(terrain, up.pos);
    for (const id of getFloor(state, floor).entities) {
      const e = getEntity(state, id);
      if (e.monster !== undefined) {
        // A swimmer (ETH-314) may start in the water, off the dry network.
        expect(canStandOn(MONSTERS.get(e.def), terrain.get(e.pos.x, e.pos.y)), `${label} ${e.def}`).toBe(true);
        if (terrain.get(e.pos.x, e.pos.y) === Terrain.DeepWater) continue;
      } else {
        expect(terrain.get(e.pos.x, e.pos.y), `${label} ${e.def}`).toBe(Terrain.Floor);
      }
      expect(reach.get(e.pos.x, e.pos.y), `${label} ${e.def} on an island`).toBe(1);
      for (const w of e.monster?.patrol?.waypoints ?? []) expect(reach.get(w.x, w.y), `${label} waypoint`).toBe(1);
    }
  }

  for (const { type } of DEFS) {
    // A three-floor stratum of this floor type with the Weeping Outworks' mini-boss and the Fathoms' encounter profile.
    const stratum = defineStratum({
      ...STRATUM_UPPER_WORKINGS,
      id: `stratum.test_${type.id.slice('floor.'.length)}`,
      floorType: type.id,
      ...(STRATUM_BLACK_FATHOMS.encounters === undefined ? {} : { encounters: STRATUM_BLACK_FATHOMS.encounters }),
    });
    const dungeon = defineDungeon({
      ...DUNGEON_OLD_DELVE,
      id: `dungeon.test_strata_${type.id.slice('floor.'.length)}`,
      depth: { min: 3, max: 3 },
      danger: { start: 14, perFloor: 1 },
      strata: [{ stratum: stratum.id, length: { min: 3, max: 3 } }],
    });

    it(`${type.id}: places monsters, patrols, room groups, the mini-boss and its guards on dry reachable floor`, () => {
      let patrols = 0;
      let rooms = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        // No bonus sections: their gates stand in rock by design.
        const state = createRun({ party: [loreConfig(), VAN], dungeonId: dungeon.id, bonusSections: 'none' }, seed);
        for (const floor of ['d1', 'd2', 'd3']) {
          ensureFloor(state, floor);
          expectDry(state, floor, `seed ${seed} ${floor}`);
          for (const id of getFloor(state, floor).entities) {
            const m = getEntity(state, id).monster;
            if (m?.patrol !== undefined) patrols++;
            if (m?.homeRoom !== undefined) rooms++;
          }
        }
        const bosses = getFloor(state, 'd3').entities.filter((id) => getEntity(state, id).def === STRATUM_UPPER_WORKINGS.miniBoss?.monster);
        expect(bosses, `seed ${seed} mini-boss`).toHaveLength(1);
        const boss = getEntity(state, bosses[0] as EntityId);
        const guards = getFloor(state, 'd3').entities.filter((id) => id !== boss.id && getEntity(state, id).monster?.groupId === boss.monster?.groupId);
        expect(guards.length, `seed ${seed} guards`).toBeGreaterThan(0);
        expect(checkInvariants(state)).toEqual([]);
      }
      expect(patrols).toBeGreaterThan(0);
      expect(rooms).toBeGreaterThan(0);
    });

    it(`${type.id}: spawns the return-trip surge on dry reachable floor`, () => {
      for (const seed of [2, 5]) {
        const state = createRun({ party: [VAN], dungeonId: dungeonFor(type).id, contracts: [CONTRACT_RECOVER_RELIC.id], respawn: { min: 6, max: 6 } }, seed);
        const before = new Set(getFloor(state, 'd1').entities);
        const hero = () => getEntity(state, state.party[0] as EntityId) as ActorEntity;
        const go = (dir: 'up' | 'down') => {
          const stairs = stairsOn(state, hero().floor, dir);
          if (stairs === undefined) throw new Error('no stairs');
          moveEntity(state, hero().id, hero().floor, stairs.pos);
          return step(state, [{ type: 'playerAction', actor: hero().id, action: { id: 'stairs', dir } }], { decide: waitDecide });
        };
        go('down');
        const relic = Object.values(state.entities).find((e) => e.item?.def === 'item.ember_reliquary');
        if (relic === undefined) throw new Error('missing relic');
        moveEntity(state, hero().id, 'd2', relic.pos);
        const picked = step(state, [{ type: 'playerAction', actor: hero().id, action: { id: 'pickup', item: relic.id } }], { decide: waitDecide });
        expect(picked.some((e) => e.type === 'contractCompleted')).toBe(true);
        const events = go('up');
        expect(events.some((e) => e.type === 'floorRespawned'), `seed ${seed}`).toBe(true);
        const terrain = Grid.wrap(getFloor(state, 'd1').terrain);
        const reach = dryReach(terrain, stairsOn(state, 'd1', 'up')?.pos as Pos);
        const wave = getFloor(state, 'd1').entities.filter((id) => !before.has(id)).map((id) => getEntity(state, id));
        expect(wave.filter((e) => e.monster !== undefined).length).toBeGreaterThan(0);
        for (const e of wave) {
          expect(terrain.get(e.pos.x, e.pos.y)).toBe(Terrain.Floor);
          expect(reach.get(e.pos.x, e.pos.y)).toBe(1);
        }
        expect(checkInvariants(state)).toEqual([]);
      }
    });
  }

  it('puts the relic on a dry tile joined to the stairs on every tested seed (no named-foe contract exists yet)', () => {
    for (const { type } of DEFS) {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const state = createRun({ party: [loreConfig(), VAN], dungeonId: dungeonFor(type).id, contracts: [CONTRACT_RECOVER_RELIC.id] }, seed);
        ensureFloor(state, 'd2');
        const relic = Object.values(state.entities).find((e) => e.item?.def === 'item.ember_reliquary');
        expect(relic, `${type.id} seed ${seed}`).toBeDefined();
        const terrain = Grid.wrap(getFloor(state, 'd2').terrain);
        const reach = dryReach(terrain, stairsOn(state, 'd2', 'up')?.pos as Pos);
        expect(reach.get((relic as { pos: Pos }).pos.x, (relic as { pos: Pos }).pos.y)).toBe(1);
      }
    }
  });
});

describe('the blob size range at its boundaries (ETH-313, section 11.6 guard)', () => {
  it('rejects a range that is switched off or inverted, and accepts a single-size blob', () => {
    const bind = (params: unknown) => () => GEN_STEPS.get('gen.flood').bind(params);
    expect(bind({ blobMin: 1, blobMax: 0 })).toThrow(RangeError);
    expect(bind({ blobMin: 0, blobMax: 0 })).toThrow(RangeError);
    expect(bind({ blobMin: 5, blobMax: 4 })).toThrow(/above/);
    expect(bind({ blobMin: 1, blobMax: 1 })).not.toThrow();
    const dots = withFlood(FLOODED, { blobMin: 1, blobMax: 1 });
    expect(Math.abs(shareOf(layout(dots, 3).terrain) - 0.15)).toBeLessThanOrEqual(0.03);
  });
});

describe('floor types and water, across the registry (ETH-313)', () => {
  it('never puts a feature, item or spawn on water on any registered floor type', () => {
    for (const type of FLOOR_TYPES.all()) {
      for (const seed of [1, 2]) {
        const plan = gen(type, seed);
        for (const f of plan.features) expect(plan.terrain.get(f.pos.x, f.pos.y), `${type.id} feature`).toBe(Terrain.Floor);
        for (const i of plan.items ?? []) expect(plan.terrain.get(i.pos.x, i.pos.y), `${type.id} item`).toBe(Terrain.Floor);
        for (const s of plan.spawns ?? []) expect(canStandOn(MONSTERS.get(s.def), plan.terrain.get(s.pos.x, s.pos.y)), `${type.id} spawn`).toBe(true);
      }
    }
  });
});

describe('reviving a body in a pond (ETH-313)', () => {
  /** A hall 26 wide with a pond from x 6 to 18 and y 1 to 5, the party at the far west. */
  const POND = Array.from({ length: 7 }, (_, y) =>
    Array.from({ length: 26 }, (_, x) => {
      if (y === 0 || y === 6 || x === 0 || x === 25) return '#';
      if (x >= 6 && x <= 18) return '~';
      if (x === 1 && y === 1) return '<';
      if (x === 1 && y === 5) return '@';
      if (x === 24 && y === 5) return '>';
      return '.';
    }).join(''),
  );
  const scene = (body: Pos) => {
    const state = createRun({ party: [loreConfig(), VAN], floorText: POND, monsters: false }, 1);
    const lore = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const van = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    moveEntity(state, van.id, 'd1', body);
    return { state, lore, van, terrain: Grid.wrap(getFloor(state, 'd1').terrain) };
  };
  const chebyshev = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

  it('puts a body near its shore, not at the caster, even when it floats 6 tiles from the bank', () => {
    expect(MAX_REVIVE_SEARCH_STEPS).toBeGreaterThan(MAX_REVIVE_PLACE_DISTANCE);
    for (const body of [{ x: 8, y: 3 }, { x: 12, y: 3 }, { x: 12, y: 1 }]) {
      const { state, lore, van, terrain } = scene(body);
      expect(chebyshev(lore.pos, body)).toBeGreaterThanOrEqual(7);
      const spot = findReviveSpot(state, lore, van) as Pos;
      expect(spot).not.toBeNull();
      expect(terrain.get(spot.x, spot.y)).toBe(Terrain.Floor);
      // On the body's own shore (within 7 tiles of it), not beside the caster at the far end.
      expect(chebyshev(spot, body)).toBeLessThanOrEqual(7);
      let touchesWater = false;
      terrain.forEachNeighbor(spot.x, spot.y, (x, y) => (touchesWater ||= terrain.get(x, y) === Terrain.DeepWater), DIRS_8);
      expect(touchesWater).toBe(true);
    }
  });

});

describe('bounded revival search (ETH-332)', () => {
  function scene(rows: string[], body: Pos, occupied: Pos[]) {
    const state = createRun({ party: [loreConfig(), VAN], floorText: rows.map((row) => row.replaceAll('~', '.')), monsters: false }, 1);
    const lore = getEntity(state, state.party[0] as EntityId) as ActorEntity;
    const van = getEntity(state, state.party[1] as EntityId) as ActorEntity;
    const terrain = Grid.wrap(getFloor(state, 'd1').terrain);
    rows.forEach((row, y) => [...row].forEach((tile, x) => { if (tile === '~') terrain.set(x, y, Terrain.DeepWater); }));
    moveEntity(state, lore.id, 'd1', body);
    moveEntity(state, van.id, 'd1', body);
    van.actor.hp = 0;
    for (const pos of occupied) spawnMonster(state, 'monster.gloam_rat', 'd1', pos);
    return { state, lore, van };
  }

  it('revisits a junction reached with fewer dry steps', () => {
    const { state, van } = scene([
      '#########',
      '#~#######',
      '##~######',
      '##~######',
      '###..####',
      '####~.~##',
      '#######@#',
      '#########',
    ], { x: 1, y: 1 }, [{ x: 3, y: 4 }, { x: 4, y: 4 }, { x: 5, y: 5 }]);
    expect(findReviveSpot(state, undefined, van)).toEqual({ x: 7, y: 6 });
  });

  it('accepts sixteen steps and rejects seventeen, including dry final steps', () => {
    const rows = ['####################', '#~~~~~~~~~~~~~~~~.@#', '####################'];
    const { state, van } = scene(rows, { x: 1, y: 1 }, []);
    expect(findReviveSpot(state, undefined, van)).toEqual({ x: 17, y: 1 });
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 17, y: 1 });
    expect(findReviveSpot(state, undefined, van)).toBeNull();
  });

  it('limits dry steps and uses the caster fallback deterministically', () => {
    const rows = ['#########', '#~.....@#', '#########'];
    const { state, lore, van } = scene(rows, { x: 1, y: 1 }, [{ x: 2, y: 1 }, { x: 3, y: 1 }]);
    moveEntity(state, lore.id, 'd1', { x: 7, y: 1 });
    expect(findReviveSpot(state, undefined, van)).toEqual({ x: 4, y: 1 });
    spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 });
    expect(findReviveSpot(state, undefined, van)).toBeNull();
    expect(findReviveSpot(state, lore, van)).toEqual({ x: 6, y: 1 });
  });

  it('chooses the same landing among equally near shores', () => {
    const { state, van } = scene(['#######', '#.....#', '#..~..#', '#..@..#', '#######'], { x: 3, y: 2 }, []);
    const first = findReviveSpot(state, undefined, van);
    expect(first).toEqual({ x: 3, y: 1 }); // North comes first in the grid's neighbor order.
    for (let i = 0; i < 5; i++) expect(findReviveSpot(state, undefined, van)).toEqual(first);
  });
});
