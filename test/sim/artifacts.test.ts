/**
 * Named artifacts and guarded caches (ETH-045): which floor an artifact lies on is a pure function
 * of the seed, a cache is a marker plus an ordinary unidentified item plus a guard pack, and the
 * artifact property feeds stats, value and names only once identified.
 */
import { describe, expect, it } from 'vitest';
import { ARTIFACT_EMBERBRAND, ARTIFACT_HOLLOWGRACE, ARTIFACTS, FEATURE_CACHE, FLOOR_HALLS, ITEMS } from '../../src/content';
import { Rng } from '../../src/core';
import {
  artifactFloor,
  runArtifact,
  cacheArtifactFor,
  createRun,
  generateFloor,
  getEntity,
  getStat,
  itemName,
  itemValue,
  lootRngState,
  makeArtifact,
  propertyProblems,
  rollArtifact,
  canStack,
  addEntity,
  placeItem,
  step,
  waitDecide,
  deserialize,
  serialize,
  identifyInstance,
} from '../../src/sim';
import type { ActorEntity, EntityId, ItemInstance, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const ROOM = ['#########', '#@......#', '#.......#', '#########'];

function hero() {
  const state = createRun({ party: [HERO], depth: 1, floorText: ROOM, monsters: false }, 1);
  const actor = getEntity(state, state.party[0] as EntityId) as ActorEntity;
  Reflect.deleteProperty(actor, 'inventory');
  return { state, actor };
}

function floorWithCache(seed: number, depth: number) {
  return generateFloor(FLOOR_HALLS, new Rng([1, 2, 3, 4]), {
    depth,
    danger: depth,
    seed,
    floorId: `d${depth}`,
    loot: new Rng(lootRngState(seed, `d${depth}`)),
  });
}

describe('where artifacts lie', () => {
  it('is a pure function of the seed, whatever order it is asked in', () => {
    const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
    const forward = seeds.map((s) => ARTIFACTS.all().map((a) => artifactFloor(s, a)));
    const backward = [...seeds].reverse().map((s) => ARTIFACTS.all().map((a) => artifactFloor(s, a))).reverse();
    expect(backward).toEqual(forward);
  });

  it('places each artifact at most once per run, inside its depth range, and some run has one', () => {
    let any = 0;
    for (let seed = 1; seed <= 100; seed++) {
      for (const a of ARTIFACTS.all()) {
        const floor = artifactFloor(seed, a);
        if (floor === null) continue;
        any++;
        expect(floor).toBeGreaterThanOrEqual(a.minDepth);
        expect(floor).toBeLessThanOrEqual(a.maxDepth ?? a.minDepth + 4);
        expect(cacheArtifactFor(seed, floor)).toBeDefined();
      }
    }
    expect(any).toBeGreaterThan(20);
  });

  it('keeps an artifact a drop would pick away from one the seed has reserved', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const picked = rollArtifact(seed, new Rng([9, 9, 9, seed]), 5, []);
      if (picked !== undefined) expect(artifactFloor(seed, picked)).toBeNull();
      const none = rollArtifact(seed, new Rng([9, 9, 9, seed]), 5, ARTIFACTS.all().map((a) => a.id));
      expect(none).toBeUndefined();
    }
  });
});

describe('how often a run holds an artifact', () => {
  it('is about one run in two, and never holds two', () => {
    let held = 0;
    const n = 600;
    for (let seed = 1; seed <= n; seed++) {
      const floors = ARTIFACTS.all().filter((a) => artifactFloor(seed, a) !== null);
      expect(floors.length).toBeLessThanOrEqual(1);
      if (runArtifact(seed) !== null) held++;
    }
    expect(held / n).toBeGreaterThan(0.42);
    expect(held / n).toBeLessThan(0.58);
  });
});

describe('a cache on a generated floor', () => {
  it('goes to exactly one of two floors that share a depth (a route fork)', () => {
    let placed = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const held = runArtifact(seed);
      if (held === null) continue;
      const count = ['d3a', 'd3b'].filter((id) => {
        const plan = generateFloor(FLOOR_HALLS, new Rng([1, 2, 3, 4]), { depth: held.depth, danger: held.depth, seed, floorId: id, siblingFloors: ['d3a', 'd3b'], loot: new Rng(lootRngState(seed, id)) });
        return plan.features.some((f) => f.def === FEATURE_CACHE.id);
      }).length;
      expect(count).toBeLessThanOrEqual(1);
      placed += count;
    }
    expect(placed).toBeGreaterThan(0);
  });

  it('holds one ordinary-looking unidentified artifact on a marker, with a guard pack in the room', () => {
    let found = 0;
    for (let seed = 1; seed <= 80 && found < 4; seed++) {
      for (let depth = 2; depth <= 8; depth++) {
        const artifact = cacheArtifactFor(seed, depth);
        if (artifact === undefined) continue;
        const plan = floorWithCache(seed, depth);
        const marker = plan.features.find((f) => f.def === FEATURE_CACHE.id);
        if (marker === undefined || marker.feature.kind !== 'cache') continue;
        found++;
        const item = plan.items?.find((i) => i.pos.x === marker.pos.x && i.pos.y === marker.pos.y);
        expect(item).toBeDefined();
        // Nothing but the base def gives it away, and it is unidentified like all gear.
        expect(item?.item.def).toBe(artifact.base);
        expect(item?.item.identified).toBe(false);
        expect(item?.item.artifact).toBe(artifact.id);
        expect(marker.feature.open).toBe(false);
        const room = marker.feature.room;
        const guards = (plan.spawns ?? []).filter((s) => s.pos.x >= room.x && s.pos.x < room.x + room.w && s.pos.y >= room.y && s.pos.y < room.y + room.h);
        expect(guards.length).toBeGreaterThan(0);
        // Not the arrival room and not the stairs room.
        for (const f of plan.features) {
          if (f.feature.kind !== 'stairs') continue;
          const inside = f.pos.x >= room.x && f.pos.x < room.x + room.w && f.pos.y >= room.y && f.pos.y < room.y + room.h;
          expect(inside).toBe(false);
        }
      }
    }
    expect(found).toBeGreaterThan(0);
  });

  it('is exactly what the same seed gives again, and leaves the layout alone', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (let depth = 2; depth <= 6; depth++) {
        const a = floorWithCache(seed, depth);
        const b = floorWithCache(seed, depth);
        expect(a.items).toEqual(b.items);
        expect(a.spawns).toEqual(b.spawns);
        expect(a.terrain.cells).toEqual(b.terrain.cells);
      }
    }
  });
});

describe('the artifact property', () => {
  it('builds a valid, never-stacking, unidentified instance of an ordinary base item', () => {
    const item = makeArtifact(ARTIFACT_EMBERBRAND);
    expect(propertyProblems(item)).toEqual([]);
    expect(item.def).toBe('item.iron_hatchet');
    expect(item.identified).toBe(false);
    expect(item.blessing).toBeUndefined();
    expect(canStack(item, { ...item })).toBe(false);
  });

  it('shows its bundle, worth and name only once identified, and round-trips a save', () => {
    const { state, actor } = hero();
    const item = makeArtifact(ARTIFACT_EMBERBRAND);
    const base = ITEMS.get(item.def);
    // Unidentified: the base name and the base worth.
    expect(itemName(state, item, actor)).toBe(base.name);
    expect(itemValue(state, item)).toBe(base.value);
    actor.inventory = { items: [], equipped: { mainHand: item } };
    const before = getStat(state, actor, 'damage');
    const worn = actor.inventory.equipped?.mainHand as ItemInstance;
    expect(before.parts.some((p) => p.source.id === ARTIFACT_EMBERBRAND.id)).toBe(true);
    identifyInstance(state, worn);
    expect(itemName(state, worn, actor)).toBe('Emberbrand');
    expect(itemValue(state, worn)).toBeGreaterThan(base.value + ARTIFACT_EMBERBRAND.value - 1);
    const loaded = deserialize(serialize(state));
    const reloaded = (getEntity(loaded, actor.id) as ActorEntity).inventory?.equipped?.mainHand;
    expect(reloaded?.artifact).toBe(ARTIFACT_EMBERBRAND.id);
  });

  it('is rejected by the invariant when its base item is wrong', () => {
    const bad: ItemInstance = { ...makeArtifact(ARTIFACT_HOLLOWGRACE), def: 'item.iron_hatchet' };
    expect(propertyProblems(bad).join('\n')).toContain('is made on');
  });
});

describe('claiming a cache', () => {
  it('stays closed while only another item is taken from its tile', () => {
    const { state, actor } = hero();
    const pos = { x: actor.pos.x, y: actor.pos.y };
    const marker = addEntity(state, { def: FEATURE_CACHE.id, floor: actor.floor, pos, feature: { kind: 'cache', open: false, room: { x: 1, y: 1, w: 7, h: 2 } } });
    placeItem(state, actor.floor, pos, { def: 'item.mending_draught', qty: 1 });
    placeItem(state, actor.floor, pos, makeArtifact(ARTIFACT_EMBERBRAND));
    const potion = Object.values(state.entities).find((e) => e.item?.def === 'item.mending_draught' && e.pos.x === pos.x && e.pos.y === pos.y);
    const events = step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'pickup', item: potion?.id } }], { decide: waitDecide });
    expect(events.filter((e) => e.type === 'cacheOpened')).toHaveLength(0);
    expect(getEntity(state, marker.id).feature).toMatchObject({ kind: 'cache', open: false });
    const more = step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'pickup' } }], { decide: waitDecide });
    expect(more.filter((e) => e.type === 'cacheOpened')).toHaveLength(1);
  });

  it('opens the cache and says so when the artifact is picked up, once', () => {
    const { state, actor } = hero();
    const pos = { x: actor.pos.x, y: actor.pos.y };
    const room = { x: 1, y: 1, w: 7, h: 2 };
    const marker = addEntity(state, { def: FEATURE_CACHE.id, floor: actor.floor, pos, feature: { kind: 'cache', open: false, room } });
    placeItem(state, actor.floor, pos, makeArtifact(ARTIFACT_EMBERBRAND));
    const events: SimEvent[] = step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'pickup' } }], { decide: waitDecide });
    expect(events.filter((e) => e.type === 'cacheOpened')).toHaveLength(1);
    const feature = getEntity(state, marker.id).feature;
    expect(feature).toMatchObject({ kind: 'cache', open: true });
    const held = actor.inventory?.items.find((i) => i.artifact !== undefined);
    expect(held?.artifact).toBe(ARTIFACT_EMBERBRAND.id);
    // A cache feature survives a save (STATE_VERSION unchanged: it only exists in new runs).
    expect(getEntity(deserialize(serialize(state)), marker.id).feature).toMatchObject({ kind: 'cache', open: true, room });
  });
});
