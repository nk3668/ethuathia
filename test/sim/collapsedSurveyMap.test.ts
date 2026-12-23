/** The Collapsed Survey's notes (ETH-307): the map of the floor below, kept apart from what the party has seen. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TALENT_OUTRIDER_LAY_OF_THE_LAND } from '../../src/content';
import { DIRS_8, Grid } from '../../src/core';
import {
  aiPathGrid,
  buildGoalMap,
  checkInvariants,
  createRun,
  deserialize,
  explored,
  frontier,
  getMemory,
  joinSection,
  knownFeatures,
  knownStairs,
  mapNextFloor,
  moveEntity,
  serialize,
  snapshot,
  stateHash,
  step,
  Terrain,
  UNREACHABLE,
} from '../../src/sim';
import type { Entity, RunState, SimEvent } from '../../src/sim';
import { chartedGate } from '../../src/sim';
import { act, config, D1, D2, D3, floorOf, member, notesOf, ofType, onlyTypes, possess, readNotes, surveyRun, SURVEY, takeStairs } from './collapsedSurveySetup';

afterEach(() => vi.restoreAllMocks());

const VAULT = 'section.treasure_vault';
/** For a call whose events the test doesn't read. */
const unheard = () => undefined;

/** A run with the survey on floor 1 and, on the floor below, the vault behind its gate. */
function run(depth = 2): RunState {
  onlyTypes(SURVEY, VAULT);
  return surveyRun(config({ depth, extra: { monsters: true, openSections: [SURVEY, VAULT] } }));
}

/** The indexes of tile `i`'s neighbors that are on the floor. */
function neighbors(state: RunState, floorId: string, i: number): number[] {
  const { width, height } = floorOf(state, floorId).terrain;
  const x = i % width;
  const y = Math.floor(i / width);
  return DIRS_8.map((d) => ({ x: x + d.x, y: y + d.y }))
    .filter((p) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height)
    .map((p) => p.y * width + p.x);
}

const besideOpen = (state: RunState, floorId: string, i: number): boolean =>
  neighbors(state, floorId, i).some((n) => floorOf(state, floorId).terrain.cells[n] !== Terrain.Wall);

/** What the map of `floorId` should be, worked out from the floor itself. */
function expectedMap(state: RunState, floorId: string) {
  const floor = floorOf(state, floorId);
  const { width, cells } = floor.terrain;
  const seen = getMemory(state, floorId).terrain.cells;
  const features = new Map<number, string>();
  for (const id of floor.entities) {
    const e = state.entities[id] as Entity;
    if (e.feature?.kind === 'door' || e.feature?.kind === 'stairs' || e.feature?.kind === 'gate') features.set(e.pos.y * width + e.pos.x, e.feature.kind);
  }
  const gate = floor.section?.stored === undefined ? undefined : floor.section.gate;
  if (gate !== undefined) features.set(gate.y * width + gate.x, 'gate');
  return {
    // Rock only beside open ground. For a floor with no opened section, whose ground is all on the map.
    terrain: Array.from(cells, (c, i) => (seen[i] === 0 && (c !== Terrain.Wall || besideOpen(state, floorId, i)) ? c + 1 : 0)),
    features: [...features].filter(([i]) => seen[i] === 0).sort((a, b) => a[0] - b[0]),
  };
}

/** The map as the party holds it, on tiles not seen. */
function shownMap(state: RunState, floorId: string) {
  const memory = getMemory(state, floorId);
  const seen = memory.terrain.cells;
  return {
    terrain: Array.from(memory.mapped?.terrain.cells ?? [], (c, i) => (seen[i] === 0 ? c : 0)),
    features: Object.entries(memory.mapped?.features ?? {})
      .filter(([i]) => seen[Number(i)] === 0)
      .map(([i, f]) => [Number(i), f.feature.kind] as [number, string]),
  };
}

describe('reading the notes', () => {
  it('charts the floor below without building it, and maps it on arrival exactly', () => {
    const state = run();
    const read = readNotes(state);
    expect(ofType(read, 'floorCharted')).toEqual([expect.objectContaining({ floor: D2, depth: 2 })]);
    expect(ofType(read, 'fragmentsAwarded').map((e) => e.amount)).toEqual([12]);
    expect(ofType(read, 'floorMapped')).toEqual([]);
    expect(state.floors[D2]).toBeUndefined();
    expect(state.domains.floors.mapPending).toEqual([D2]);
    expect(checkInvariants(state)).toEqual([]);

    const events = takeStairs(state);
    expect(ofType(events, 'floorMapped')).toEqual([expect.objectContaining({ floor: D2 })]);
    expect(events.findIndex((e) => e.type === 'floorMapped')).toBeGreaterThan(events.findIndex((e) => e.type === 'floorEntered'));
    expect(state.domains.floors.mapPending).toBeUndefined();
    expect(shownMap(state, D2)).toEqual(expectedMap(state, D2));
    expect(floorOf(state, D2).section?.type).toBe(VAULT);
    expect(checkInvariants(state)).toEqual([]);
    // Once only.
    expect(ofType(act(state, member(state, 0), { id: 'interact' }), 'floorMapped')).toEqual([]);
  });

  it.each([1, 2, 3, 4, 5])('leaves solid rock off and walls in every open tile it shows: seed %i', (seed) => {
    const state = createRun(config({ depth: 3 }), seed);
    takeStairs(state);
    const { terrain } = floorOf(state, D2);
    const { width, height } = terrain;
    // Open ground in two corners, as generated floors keep a rock rim: a neighbor off the grid must not wrap round.
    const real = Grid.wrap(terrain);
    real.set(0, 0, Terrain.Floor);
    real.set(width - 1, height - 1, Terrain.Floor);
    mapNextFloor(state, D1, state.party[0] as number, unheard);
    const memory = getMemory(state, D2);
    const seen = memory.terrain.cells;
    const mapped = memory.mapped?.terrain.cells as ArrayLike<number>;
    expect(shownMap(state, D2)).toEqual(expectedMap(state, D2));
    let open = 0;
    let solid = 0;
    for (let i = 0; i < width * height; i++) {
      if (seen[i] !== 0) continue;
      if (terrain.cells[i] === Terrain.Wall) {
        if (mapped[i] === 0) solid++;
        continue;
      }
      open++;
      // Nothing around it is left for the frontier to take as unknown.
      for (const n of neighbors(state, D2, i)) expect(seen[n] !== 0 || mapped[n] !== 0, `${n} beside ${i}`).toBe(true);
    }
    expect(open).toBeGreaterThan(20);
    expect(solid).toBeGreaterThan(20);
    expect(mapped[width - 1]).toBe(0);
  });

  it('shows no creature, item, encounter or cache, nothing behind the gate, and counts none of it as seen', () => {
    const state = run();
    readNotes(state);
    takeStairs(state);
    const view = snapshot(state).floor;
    expect(view.id).toBe(D2);
    const unseen = view.features.filter((f) => view.terrain[f.pos.y * view.width + f.pos.x] === 0);
    expect(unseen.length).toBeGreaterThan(0);
    for (const f of unseen) {
      expect(f.mapped).toBe(true);
      expect(['door', 'stairs', 'gate']).toContain(f.feature.kind);
    }
    for (const a of view.actors) expect(view.visible[a.pos.y * view.width + a.pos.x]).toBe(1);
    for (const i of snapshot(state).domains.items.floor) expect(view.terrain[i.pos.y * view.width + i.pos.x]).not.toBe(0);
    // The section is stored beside the floor, so the map is the floor's size and holds none of it.
    const { area } = floorOf(state, D2).section as NonNullable<ReturnType<typeof floorOf>['section']>;
    expect(area.x >= view.width || area.y >= view.height).toBe(true);
    const seen = getMemory(state, D2).terrain.cells;
    const walked = Array.from(floorOf(state, D2).terrain.cells).filter((c, i) => c !== Terrain.Wall && seen[i] !== 0).length;
    expect(explored(state, D2).seen).toBe(walked);
    expect(explored(state, D2).fraction).toBeLessThan(0.5);
  });

  it('knows the gate and both stairs without having seen them, and the gate is made at first sight', () => {
    const state = run();
    readNotes(state);
    takeStairs(state);
    const section = floorOf(state, D2).section as NonNullable<ReturnType<typeof floorOf>['section']>;
    const { width } = floorOf(state, D2).terrain;
    const i = section.gate.y * width + section.gate.x;
    const gates = () => floorOf(state, D2).entities.filter((id) => state.entities[id]?.feature?.kind === 'gate');
    // This seed's gate is out of sight of the stairs, so the check below means something.
    expect(getMemory(state, D2).terrain.cells[i]).toBe(0);
    expect(gates()).toEqual([]);
    expect(chartedGate(state, D2)).toMatchObject({ pos: section.gate, open: false });
    expect(knownFeatures(getMemory(state, D2))[i]?.feature).toEqual({ kind: 'gate', section: VAULT, open: false });

    const lead = member(state, 0);
    moveEntity(state, lead.id, D2, section.approach);
    const events = act(state, lead, { id: 'wait' });
    expect(ofType(events, 'gateSighted')).toEqual([expect.objectContaining({ section: VAULT })]);
    expect(gates()).toHaveLength(1);
    // Opening it grows the floor, and the map with it.
    const opened = act(state, lead, { id: 'interact' });
    expect(ofType(opened, 'gateOpened')).toHaveLength(1);
    expect(checkInvariants(state)).toEqual([]);
    const joined = floorOf(state, D2).terrain;
    expect(getMemory(state, D2).mapped?.terrain.width).toBe(joined.width);
    for (const p of section.tunnel) expect(getMemory(state, D2).mapped?.terrain.cells[p.y * joined.width + p.x]).toBe(0);
  });

  it('maps a floor the party has been to at once, without its opened section', () => {
    const state = run();
    // One goes down first, opens the vault there and comes back to nothing seen inside it.
    takeStairs(state, 0);
    const scout = member(state, 0);
    const section = floorOf(state, D2).section as NonNullable<ReturnType<typeof floorOf>['section']>;
    moveEntity(state, scout.id, D2, section.approach);
    act(state, scout, { id: 'wait' });
    expect(ofType(act(state, scout, { id: 'interact' }), 'gateOpened')).toHaveLength(1);
    step(state, [{ type: 'release', actor: scout.id }]);

    const read = readNotes(state, 1);
    expect(ofType(read, 'floorMapped')).toEqual([expect.objectContaining({ floor: D2 })]);
    expect(state.domains.floors.mapPending).toBeUndefined();
    const memory = getMemory(state, D2);
    const { width, height } = floorOf(state, D2).terrain;
    const { area, side, tunnel } = section;
    let behind = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (side === 'right' ? x < area.x && !tunnel.some((p) => p.x === x && p.y === y) : y < area.y && !tunnel.some((p) => p.x === x && p.y === y)) continue;
        behind++;
        expect(memory.mapped?.terrain.cells[y * width + x], `(${x}, ${y})`).toBe(0);
        expect(memory.mapped?.features[y * width + x]).toBeUndefined();
      }
    }
    expect(behind).toBeGreaterThan(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('draws no rock whose only open neighbors are in an opened section', () => {
    const state = run();
    takeStairs(state, 0);
    // Opened with nobody near, so the rock around it is still unseen when the notes are read.
    joinSection(state, D2);
    step(state, [{ type: 'release', actor: state.party[0] as number }]);
    expect(ofType(readNotes(state, 1), 'floorMapped')).toHaveLength(1);
    const memory = getMemory(state, D2);
    const { width, cells } = floorOf(state, D2).terrain;
    const { area, side, tunnel } = floorOf(state, D2).section as NonNullable<ReturnType<typeof floorOf>['section']>;
    const inside = (i: number) => {
      const x = i % width;
      const y = Math.floor(i / width);
      return (side === 'right' ? x >= area.x : y >= area.y) || tunnel.some((p) => p.x === x && p.y === y);
    };
    const hinting = Array.from(cells.keys()).filter((i) => {
      if (cells[i] !== Terrain.Wall || memory.terrain.cells[i] !== 0 || inside(i)) return false;
      const open = neighbors(state, D2, i).filter((n) => cells[n] !== Terrain.Wall);
      return open.length > 0 && open.every(inside);
    });
    expect(hinting.length).toBeGreaterThan(0);
    for (const i of hinting) expect(memory.mapped?.terrain.cells[i], `tile ${i}`).toBe(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('maps nothing two floors down', () => {
    const state = createRun(config({ depth: 3 }), 1);
    const events: SimEvent[] = [];
    mapNextFloor(state, D1, state.party[0] as number, (e) => events.push({ ...e, turn: state.turn }));
    expect(ofType(events, 'floorCharted').map((e) => e.floor)).toEqual([D2]);
    events.push(...takeStairs(state), ...takeStairs(state));
    expect(ofType(events, 'floorMapped').map((e) => e.floor)).toEqual([D2]);
    expect(getMemory(state, D3).mapped).toBeUndefined();
    expect(state.domains.floors.mapPending).toBeUndefined();
  });

  it('leaves Lay of the Land nothing to say', () => {
    for (const mapped of [false, true]) {
      const state = createRun(config({ depth: 3 }), 1);
      (member(state, 0).adventurer as { talents?: Record<string, number> }).talents = { [TALENT_OUTRIDER_LAY_OF_THE_LAND.id]: 1 };
      if (mapped) mapNextFloor(state, D1, state.party[0] as number, unheard);
      const events = takeStairs(state);
      expect(knownStairs(state, D2, 'down')).not.toBeNull();
      // The stairs may be in plain sight from the arrival, in which case neither run has anything to reveal.
      expect(ofType(events, 'stairsRevealed'), String(mapped)).toHaveLength(mapped ? 0 : 1);
    }
  });

  it('makes unseen ground the frontier, reached over mapped ground', () => {
    const state = run();
    readNotes(state);
    takeStairs(state);
    const lead = member(state, 0);
    const ctx = { state, actor: lead };
    const paths = aiPathGrid(ctx);
    const seen = getMemory(state, D2).terrain.cells;
    const { width, height, cells } = floorOf(state, D2).terrain;
    const goals = frontier(ctx, paths);
    const real = Grid.wrap(floorOf(state, D2).terrain);
    for (const g of goals) {
      expect(seen[g.y * width + g.x], `(${g.x}, ${g.y}) is unseen`).toBe(0);
      expect(real.get(g.x, g.y)).not.toBe(Terrain.Wall);
    }
    // Every unseen walkable tile with a way to it is a goal, so nothing is skipped; no seen tile next to unseen rock is one.
    const from = buildGoalMap(paths, [lead.pos]);
    let reachable = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (cells[i] !== Terrain.Wall && seen[i] === 0 && from.get(x, y) !== UNREACHABLE) reachable++;
      }
    }
    expect(reachable).toBeGreaterThan(20);
    expect(goals.filter((g) => from.get(g.x, g.y) !== UNREACHABLE)).toHaveLength(reachable);
  });

  it('survives a reload before reading, after reading and after arriving', () => {
    const state = run();
    const play = (s: RunState, fn: (s: RunState) => unknown) => {
      const copy = deserialize(serialize(s));
      expect(stateHash(copy)).toBe(stateHash(s));
      fn(s);
      fn(copy);
      expect(stateHash(copy)).toBe(stateHash(s));
    };
    play(state, (s) => readNotes(s));
    expect(state.domains.floors.mapPending).toEqual([D2]);
    play(state, (s) => takeStairs(s));
    expect(getMemory(state, D2).mapped).toBeDefined();
    play(state, (s) => {
      step(s, [{ type: 'release', actor: s.party[0] as number }]);
      for (let i = 0; i < 40; i++) step(s, []);
    });
    // A reload doesn't bring the notes back.
    const again = deserialize(serialize(state));
    expect(again.domains.floors.mapPending).toBeUndefined();
    expect(notesOf(again).feature).toMatchObject({ usesLeft: 0 });
    possess(again, 0);
    expect(checkInvariants(again)).toEqual([]);
  });
});
