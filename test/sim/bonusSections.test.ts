import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { DIRS_8, Grid, Rng } from '../../src/core';
import type { Pos } from '../../src/core';
import { BONUS_SECTIONS, defineBonusSection, defineFeature, DUNGEON_UNDERFOLD, FEATURES, FLOOR_TYPES } from '../../src/content';
import type { BonusSectionDef } from '../../src/content';
import { checkRunConfig } from '../../src/meta';
import {
  checkGame,
  checkInvariants,
  chooseSectionFloors,
  createRun,
  deserialize,
  dungeonDepth,
  ensureFloor,
  artifactsCarried,
  arrivalTile,
  findGate,
  floorIdAt,
  floorTurnCap,
  floorTypeOf,
  generateFloor,
  joinSection,
  miniBossFloors,
  moveEntity,
  planFloor,
  removeEntity,
  runOver,
  SECTION_BUILDERS,
  sectionSize,
  serialize,
  snapshot,
  spawnMonster,
  stateHash,
  step,
  surgeFloor,
  Terrain,
} from '../../src/sim';
import type { BonusSection, Floor, RunConfig, RunState, SectionDraft, SectionFloor, SimEvent, Snapshot } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { registerTestSection, TEST_GATE_ID, TEST_SECTION_ID, TEST_STRONGBOX_ID } from '../../tools/testSection';
import { hideShippedSections } from '../onlyTestSections';

/** A second type, to tell "one open" from "all open" and to cover the needs-a-next-floor rule in a run. */
const SECOND_ID = 'section.test_second';

const config = (extra: Partial<RunConfig> = {}): RunConfig => ({ ...buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all' }), ...extra });
const underfold = (extra: Partial<RunConfig> = {}): RunConfig => config({ dungeonId: DUNGEON_UNDERFOLD.id, contracts: [], ...extra });

/** Every floor's plan for a run, without building any. */
function plans(state: RunState) {
  return Array.from({ length: dungeonDepth(state) }, (_, i) => ({ id: floorIdAt(i + 1), plan: planFloor(state, floorIdAt(i + 1)) }));
}

const planned = new Map<string, { state: RunState; floors: ReturnType<typeof plans> }>();

/** A run of `dungeon` for `seed` and its plans, made once and shared by the tests that only read them. */
function shared(dungeon: 'delve' | 'underfold', seed: number) {
  const key = `${dungeon}/${seed}`;
  let entry = planned.get(key);
  if (entry === undefined) {
    const state = createRun(dungeon === 'delve' ? config() : underfold(), seed);
    entry = { state, floors: plans(state) };
    planned.set(key, entry);
  }
  return entry;
}

/** The floors of a run that hold a section, built. */
function sectionFloors(state: RunState): Floor[] {
  return plans(state)
    .filter((p) => p.plan.section !== undefined)
    .map((p) => ensureFloor(state, p.id));
}

/**
 * The first run (by seed) whose floor `d1` has a section on `side`, played until the party remembers both features and
 * items there: a one-floor dungeon, so the party stands on it.
 */
function oneFloorRun(side: BonusSection['side']): RunState {
  const id = floorIdAt(1);
  for (let seed = 1; seed < 200; seed++) {
    const state = createRun(config({ depth: 1 }), seed);
    if (state.floors[id]?.section?.side !== side) continue;
    play(state, 120);
    const items = Object.keys(state.domains.items.known[id] ?? {}).length;
    if (!runOver(state) && items > 0 && Object.keys(state.memory[id]?.features ?? {}).length > 0) return state;
  }
  throw new Error(`no seed puts a section on the ${side}`);
}

function play(state: RunState, steps: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < steps && !runOver(state); i++) events.push(...step(state, []));
  return events;
}

/** The top left `w` x `h` of a grid, row by row. */
function corner(cells: ArrayLike<number>, width: number, w: number, h: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push(cells[y * width + x] as number);
  return out;
}

/** The state without what a section adds: the stored sections and the config field that placed them. */
function withoutSections(state: RunState): string {
  const copy = deserialize(serialize(state));
  delete copy.config.bonusSections;
  for (const floor of Object.values(copy.floors)) delete floor.section;
  // A seen gate, and its Codex mark, is the one thing a found section adds (ETH-303).
  const codex = (copy.domains.run.trackers as Record<string, unknown>)['track.codex'] as Record<string, unknown>;
  for (const def of BONUS_SECTIONS.all()) Reflect.deleteProperty(codex, def.gate);
  for (const e of Object.values(copy.entities)) {
    if (e.feature?.kind !== 'gate') continue;
    const floor = copy.floors[e.floor] as Floor;
    Reflect.deleteProperty((copy.memory[e.floor] as RunState['memory'][string]).features, e.pos.y * floor.terrain.width + e.pos.x);
    removeEntity(copy, e.id);
  }
  return serialize(copy);
}

/** A snapshot without the gates the party has seen. */
function withoutGates(view: Snapshot): Snapshot {
  return { ...view, floor: { ...view.floor, features: view.floor.features.filter((f) => f.feature.kind !== 'gate') } };
}

/** The floors of a run that hold a section, with the tile each gate opens off. */
function gateFloors(state: RunState): { id: string; approach: Pos }[] {
  return plans(state).flatMap(({ id, plan }) => (plan.section === undefined ? [] : [{ id, approach: plan.section.approach }]));
}

describe('bonus sections with nothing registered', () => {
  // As a game with no section type, whatever types this one registers. Put back before the test section is added.
  let none: MockInstance;
  beforeEach(() => {
    none = vi.spyOn(BONUS_SECTIONS, 'all').mockReturnValue([]);
  });
  afterEach(() => none.mockRestore());

  it('plans no section', () => {
    const state = createRun(config(), 3);
    expect(plans(state).some((p) => p.plan.section !== undefined)).toBe(false);
    expect(Object.values(state.floors).some((f) => 'section' in f)).toBe(false);
  });

  it('loads a version 59 state, leaving its built floors alone', () => {
    const state = createRun(config(), 3);
    const old = JSON.parse(serialize(state)) as { version: number };
    old.version = 59;
    const loaded = deserialize(JSON.stringify(old));
    // The pre-ETH-141 relic still pays its legacy price. Nothing else changes.
    Object.assign(state.domains.run.trackers['track.contracts'] as object, { legacyRewards: true });
    expect(stateHash(loaded)).toBe(stateHash(state));
  });
});

describe('choosing section floors', () => {
  const type = (id: string, needsNextFloor?: boolean) => ({ id, ...(needsNextFloor === true ? { needsNextFloor } : {}) }) as BonusSectionDef;
  const types = ['a', 'b', 'c', 'd', 'e'].map((n) => type(`section.${n}`, n === 'e'));
  // Three strata of three floors, the last of each a mini-boss floor.
  const floors: SectionFloor[] = Array.from({ length: 9 }, (_, i) => ({
    id: floorIdAt(i + 1),
    depth: i + 1,
    stratum: `s${Math.floor(i / 3)}`,
    boss: i % 3 === 2,
    last: i === 8,
  }));

  it('places none, some or all, one per floor and one of each', () => {
    const counts = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      expect(chooseSectionFloors(seed, floors, types, 'none').size).toBe(0);
      expect(chooseSectionFloors(seed, floors, types, { chance: 0 }).size).toBe(0);
      expect([...chooseSectionFloors(seed, floors, types, 'all').values()].sort()).toEqual(types.map((t) => t.id));
      expect(chooseSectionFloors(seed, floors, types, { chance: 1 })).toEqual(chooseSectionFloors(seed, floors, types, 'all'));
      const some = chooseSectionFloors(seed, floors, types, { chance: 0.4 });
      expect(new Set(some.values()).size).toBe(some.size);
      counts.add(some.size);
    }
    expect(counts.size).toBeGreaterThan(3);
  });

  it('spreads over strata, keeps off floor 1 and mini-boss floors, and never puts a needs-next-floor type last', () => {
    for (let seed = 0; seed < 200; seed++) {
      const chosen = chooseSectionFloors(seed, floors, types, 'all');
      const on = floors.filter((f) => chosen.has(f.id));
      // Five good floors (2, 4, 5, 7, 8) for five types, in all three strata.
      expect(on.map((f) => f.depth)).toEqual([2, 4, 5, 7, 8]);
      expect(new Set(on.map((f) => f.stratum)).size).toBe(3);
      expect(new Set([...chooseSectionFloors(seed, floors, types.slice(0, 3), 'all').keys()].map((id) => floors.find((f) => f.id === id)?.stratum)).size).toBe(3);
    }
  });

  it('uses the poor floors only when nothing else is left, and leaves types out when floors run out', () => {
    const two: SectionFloor[] = [
      { id: 'd1', depth: 1, boss: false, last: false },
      { id: 'd2', depth: 2, boss: true, last: true },
    ];
    for (let seed = 0; seed < 100; seed++) {
      const chosen = chooseSectionFloors(seed, two, types, 'all');
      expect(chosen.size).toBe(2);
      expect(chosen.get('d2')).not.toBe('section.e');
      expect(chosen.get('d1')).toBe('section.e');
    }
  });

  it('gives each type its own chance roll, whatever else is registered and in whatever order', () => {
    for (let seed = 0; seed < 100; seed++) {
      const alone = chooseSectionFloors(seed, floors, [types[0] as BonusSectionDef], { chance: 0.5 }).size === 1;
      expect([...chooseSectionFloors(seed, floors, types, { chance: 0.5 }).values()].includes('section.a')).toBe(alone);
      expect(chooseSectionFloors(seed, floors, [...types].reverse(), 'all')).toEqual(chooseSectionFloors(seed, floors, types, 'all'));
    }
  });
});

describe('bonus sections in a run', () => {
  beforeAll(() => {
    hideShippedSections();
    registerTestSection();
    const gate = defineFeature({ ...FEATURES.get(TEST_GATE_ID), id: 'feature.test_second_gate', name: 'Second test gate' });
    defineBonusSection({ ...BONUS_SECTIONS.get(TEST_SECTION_ID), id: SECOND_ID, name: 'Second Test Hall', needsNextFloor: true, gate: gate.id });
  });

  it('passes content validation, and the run config names only registered types', () => {
    expect(checkGame()).toEqual([]);
    expect(checkRunConfig(config({ openSections: [TEST_SECTION_ID, SECOND_ID], bonusSections: { chance: 0.4 } }))).toEqual([]);
    for (const bad of [{ openSections: ['section.nothing'] }, { openSections: [SECOND_ID, SECOND_ID] }, { bonusSections: { chance: 2 } }, { bonusSections: 'some' as 'all' }]) {
      expect(checkRunConfig(config(bad)), JSON.stringify(bad)).toHaveLength(1);
    }
  });

  it('plans the same floors and sections whatever the guild can open', () => {
    for (let seed = 1; seed <= 2; seed++) {
      const [none, one, all] = [[], [TEST_SECTION_ID], [TEST_SECTION_ID, SECOND_ID]].map((openSections) => plans(createRun(config({ openSections }), seed)));
      expect(one).toEqual(none);
      expect(all).toEqual(none);
      expect(shared('delve', seed).floors).toEqual(none);
      expect((none ?? []).flatMap((p) => p.plan.section?.type ?? []).sort()).toEqual([TEST_SECTION_ID, SECOND_ID].sort());
    }
  });

  it('loads a version 59 run with sections only on floors built from then on', () => {
    const state = createRun(config({ depth: 3, bonusSections: 'none' }), 7);
    const old = JSON.parse(serialize(state)) as { version: number; config: RunConfig };
    old.version = 59;
    delete old.config.bonusSections;
    const loaded = deserialize(JSON.stringify(old));
    ensureFloor(loaded, floorIdAt(2));
    ensureFloor(loaded, floorIdAt(3));
    // `d1` was built before. Two types over three floors, so `d2` or `d3` draws one.
    expect(loaded.floors[floorIdAt(1)]?.section).toBeUndefined();
    expect([2, 3].some((d) => loaded.floors[floorIdAt(d)]?.section !== undefined)).toBe(true);
    expect(checkInvariants(loaded)).toEqual([]);
  });

  it('gives a builder what rollExclusive needs, without drawing for it', () => {
    const builder = SECTION_BUILDERS.get('builder.test_hall');
    const build = vi.spyOn(builder, 'build');
    let checked = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const state = createRun(underfold(), seed);
      for (const { plan } of plans(state)) {
        if (plan.section === undefined) continue;
        const draft = build.mock.calls[checked]?.[0] as SectionDraft;
        expect(draft.bossFloors).toEqual(miniBossFloors(state));
        expect(draft.bossFloors.length).toBeGreaterThan(0);
        expect(draft.claimed).toEqual(artifactsCarried((plan.spawns ?? []).map((s) => s.monster?.overlay)));
        checked++;
      }
    }
    expect(checked).toBe(6);
    build.mockRestore();
  });

  it('leaves the main floor of every plan exactly as it was', () => {
    for (const [dungeon, make] of [['delve', config], ['underfold', underfold]] as const) {
      const without = plans(createRun(make({ bonusSections: 'none' }), 1));
      const withSections = shared(dungeon, 1).floors;
      expect(withSections.map((p) => ({ ...p.plan, section: undefined }))).toEqual(without.map((p) => ({ ...p.plan, section: undefined })));
      expect(withSections.filter((p) => p.plan.section !== undefined)).toHaveLength(2);
    }
  });

  it('gives hand-built floors none', () => {
    const state = createRun(config({ floorText: ['#####', '#<..#', '#####'] }), 4);
    expect(state.floors[floorIdAt(1)]?.section).toBeUndefined();
    expect(planFloor(state, floorIdAt(1)).section).toBeUndefined();
  });

  it('builds no creatures when the config has no monsters', () => {
    for (const floor of sectionFloors(createRun(config({ monsters: false }), 2))) {
      expect(floor.section?.stored?.spawns).toEqual([]);
      expect(floor.section?.stored?.features).toHaveLength(1);
    }
  });

  it('grows with the floor between the two sizes of its type', () => {
    const def = BONUS_SECTIONS.get(TEST_SECTION_ID);
    expect(sectionSize(def, 64, 32)).toEqual({ w: 32, h: 20 });
    expect(sectionSize(def, 112, 56)).toEqual({ w: 44, h: 28 });
    const mid = sectionSize(def, 88, 44);
    expect(mid.w).toBeGreaterThan(32);
    expect(mid.w).toBeLessThan(44);
  });

  it('keeps a sealed section out of the snapshot', () => {
    const state = createRun(config({ depth: 1 }), 1);
    const floor = state.floors[floorIdAt(1)] as Floor;
    expect(floor.section).toBeDefined();
    const before = JSON.stringify(snapshot(state));
    expect(before).not.toMatch(/section|tunnel|test_hall/i);
    expect(snapshot(state).floor.width).toBe(floor.terrain.width);
    delete floor.section;
    expect(JSON.stringify(snapshot(state))).toBe(before);
  });

  it('plays the same at the gates of two floors with sections as without them, but for the gates, through fights and a reload', () => {
    // Three floors, so both types are on floors the test can walk the party to.
    let present = createRun(config({ depth: 3 }), 7);
    const absent = createRun(config({ depth: 3, bonusSections: 'none' }), 7);
    const floors = gateFloors(present);
    expect(floors.length).toBe(2);
    const events: SimEvent[] = [];
    for (const { id, approach } of floors) {
      for (const state of [present, absent]) {
        ensureFloor(state, id);
        // The whole party stands by the gate, with a monster beside it.
        for (const member of state.party) moveEntity(state, member, id, arrivalTile(state, id, approach) as Pos);
        spawnMonster(state, 'monster.gloam_rat', id, arrivalTile(state, id, approach) as Pos);
        // What taking the stairs would have recorded.
        const floors = state.domains.floors;
        floors.arrived[id] ??= state.turn;
        floors.deepest = Math.max(floors.deepest, (state.floors[id] as Floor).depth);
      }
      for (let i = 0; i < 80; i++) {
        if (i === 40) present = deserialize(serialize(present));
        const seen = step(present, []);
        // Events carry the rules that fired and why: the AI trace.
        expect(JSON.stringify(seen.filter((e) => e.type !== 'gateSighted'))).toBe(JSON.stringify(step(absent, [])));
        // The gate took an entity id when it was seen: keep the two runs numbering alike.
        absent.nextEntityId = present.nextEntityId;
        events.push(...seen);
        if (i % 20 === 0) expect(withoutGates(snapshot(present))).toEqual(snapshot(absent));
      }
      expect(present.floors[id]?.section?.stored).toBeDefined();
    }
    expect(events.some((e) => e.type === 'attacked')).toBe(true);
    expect(events.filter((e) => e.type === 'gateSighted')).toHaveLength(2);
    expect(runOver(present)).toBe(false);
    expect(withoutGates(snapshot(present))).toEqual(snapshot(absent));
    expect(withoutSections(present)).toBe(withoutSections(absent));
    expect(checkInvariants(present)).toEqual([]);
  });

  it('finds a gate on every Old Delve and Underfold floor, over many seeds', () => {
    const seen = new Set<string>();
    const leftOut: string[] = [];
    let floors = 0;
    let gates = 0;
    for (const [dungeon, seeds] of [['delve', 8], ['underfold', 3]] as const) {
      for (let seed = 1; seed <= seeds; seed++) {
        const { state, floors: all } = shared(dungeon, seed);
        for (const { id, plan } of all) {
          const type = floorTypeOf(state, id) as string;
          seen.add(type);
          floors++;
          if (plan.section !== undefined) gates++;
          leftOut.push(...(plan.notes ?? []).filter((n) => n.startsWith('bonus section')));
          // The floors that didn't draw a section this run must be able to take one too.
          if (findGate(plan, 'right', new Rng([seed, 1, 2, 3])) === undefined && findGate(plan, 'below', new Rng([seed, 1, 2, 3])) === undefined) leftOut.push(`${seed}/${id} ${type}`);
        }
      }
    }
    expect(leftOut).toEqual([]);
    expect(seen.size).toBeGreaterThan(5);
    expect(floors).toBeGreaterThan(120);
    expect(gates).toBe(22);
  }, 60_000);

  it('finds a gate on either side of every floor type', () => {
    const failed: string[] = [];
    for (const type of FLOOR_TYPES.all()) {
      for (let seed = 1; seed <= 6; seed++) {
        const plan = generateFloor(type, Rng.seeded(seed, type.id), { depth: 5, seed, floorId: 'd5' });
        const rng = Rng.seeded(seed);
        if (findGate(plan, 'right', rng) === undefined && findGate(plan, 'below', rng) === undefined) failed.push(`${type.id} seed ${seed}`);
      }
    }
    expect(failed).toEqual([]);
  }, 60_000);

  it('opens no other way than the gate', () => {
    let checked = 0;
    for (let seed = 1; seed <= 6; seed++) {
      for (const { plan } of shared(seed <= 3 ? 'delve' : 'underfold', ((seed - 1) % 3) + 1).floors) {
        const section = plan.section;
        if (section === undefined) continue;
        const d = section.side === 'right' ? { x: 1, y: 0 } : { x: 0, y: 1 };
        const floor = plan.terrain;
        const inMain = (p: Pos) => floor.inBounds(p.x, p.y);
        for (const tile of [section.gate, ...section.tunnel].filter(inMain)) {
          expect(floor.get(tile.x, tile.y)).toBe(Terrain.Wall);
          for (const n of DIRS_8) {
            const p = { x: tile.x + n.x, y: tile.y + n.y };
            if (!inMain(p) || floor.get(p.x, p.y) === Terrain.Wall) continue;
            expect(tile).toEqual(section.gate);
            // The approach or a tile beside it along the wall.
            expect((p.x - section.approach.x) * d.x + (p.y - section.approach.y) * d.y).toBe(0);
          }
        }
        for (const s of [-1, 1]) {
          const x = section.approach.x + d.y * s;
          const y = section.approach.y + d.x * s;
          const beside = plan.features.filter((f) => f.pos.x === x && f.pos.y === y).map((f) => f.feature.kind);
          expect(beside.filter((k) => k === 'door' || k === 'stairs')).toEqual([]);
        }
        checked++;
      }
    }
    expect(checked).toBe(12);
  });

  describe.each(['right', 'below'] as const)('joining a section on the %s', (side) => {
    it('grows the floor, keeps what the party remembers where it was, and reaches every new tile', () => {
      const state = oneFloorRun(side);
      const id = floorIdAt(1);
      const floor = state.floors[id] as Floor;
      const section = structuredClone(floor.section) as BonusSection;
      const { width, height } = floor.terrain;
      const main = corner(floor.terrain.cells, width, width, height);
      const entities = structuredClone(Object.values(state.entities));
      const before = snapshot(state);
      const known = snapshot(state).domains.items;
      expect(before.floor.features.length).toBeGreaterThan(0);
      expect(Object.keys(state.domains.items.known[id] ?? {}).length).toBeGreaterThan(0);
      const saved = serialize(state);
      expect(serialize(deserialize(saved))).toBe(saved);

      expect(joinSection(state, id)).toBe(true);
      expect(joinSection(state, id)).toBe(false);
      expect(checkInvariants(state)).toEqual([]);

      const grown = floor.terrain;
      expect(grown.width > width).toBe(side === 'right');
      expect(grown.height > height).toBe(side === 'below');
      // The main floor is as it was, but for the gate and tunnel carved through its rock.
      const carved = new Set([section.gate, ...section.tunnel].map((p) => p.y * width + p.x).filter((_, i) => {
        const p = [section.gate, ...section.tunnel][i] as Pos;
        return p.x < width && p.y < height;
      }));
      const after = corner(grown.cells, grown.width, width, height);
      after.forEach((cell, i) => expect(cell).toBe(carved.has(i) ? Terrain.Floor : main[i]));
      // Nothing already there moved, and the section's contents arrived.
      // A gate the party had seen is open now.
      for (const e of entities) if (e.feature?.kind === 'gate') e.feature.open = true;
      expect(Object.values(state.entities).slice(0, entities.length)).toEqual(entities);
      const added = Object.values(state.entities).slice(entities.length);
      expect(added.filter((e) => e.monster !== undefined)).toHaveLength(2);
      expect(added.map((e) => (e.feature?.kind === 'encounter' ? e.feature.encounter : null))).toContain(TEST_STRONGBOX_ID);

      const now = snapshot(state);
      expect(now.floor.features).toEqual(before.floor.features);
      expect(now.domains.items).toEqual(known);
      expect(corner(now.floor.terrain, now.floor.width, width, height)).toEqual(corner(before.floor.terrain, width, width, height));

      const terrain = Grid.wrap(grown);
      const up = Object.values(state.entities).find((e) => e.floor === id && e.feature?.kind === 'stairs' && e.feature.dir === 'up')?.pos as Pos;
      const reached = new Set([up.y * terrain.width + up.x]);
      const queue = [up];
      for (const p of queue) {
        for (const n of DIRS_8) {
          const q = { x: p.x + n.x, y: p.y + n.y };
          if (!terrain.inBounds(q.x, q.y) || terrain.get(q.x, q.y) === Terrain.Wall || reached.has(q.y * terrain.width + q.x)) continue;
          reached.add(q.y * terrain.width + q.x);
          queue.push(q);
        }
      }
      let inside = 0;
      for (let y = section.area.y; y < section.area.y + section.area.h; y++) {
        for (let x = section.area.x; x < section.area.x + section.area.w; x++) {
          if (terrain.get(x, y) === Terrain.Wall) continue;
          inside++;
          expect(reached.has(y * terrain.width + x), `(${x}, ${y})`).toBe(true);
        }
      }
      expect(inside).toBeGreaterThan(100);

      const joined = serialize(state);
      const reloaded = deserialize(joined);
      expect(serialize(reloaded)).toBe(joined);
      play(state, 60);
      play(reloaded, 60);
      expect(stateHash(reloaded)).toBe(stateHash(state));
      expect(checkInvariants(state)).toEqual([]);
    });
  });

  it.each(['right', 'below'] as const)('surges a cave floor joined on the %s, the section included', (side) => {
    const id = floorIdAt(1);
    let state: RunState | undefined;
    for (let seed = 1; seed < 100 && state === undefined; seed++) {
      const run = createRun(buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all', floorType: 'floor.caves', depth: 1 }), seed);
      if (run.floors[id]?.section?.side === side) state = run;
    }
    if (state === undefined) throw new Error(`no seed puts a section on the ${side} of a cave floor`);
    const floor = state.floors[id] as Floor;
    const sealedCap = floorTurnCap(state, id);
    const area = (floor.section as BonusSection).area;
    // A group number the section also planned, as an earlier surge would have used it.
    const early = spawnMonster(state, 'monster.gloam_rat', id, arrivalTile(state, id, (floor.section as BonusSection).approach) as Pos);
    (early.monster as { groupId?: number }).groupId = 90;
    for (const spawn of floor.section?.stored?.spawns ?? []) (spawn.monster as { groupId?: number }).groupId = 90;
    expect(joinSection(state, id)).toBe(true);
    const groups = floor.entities.map((e) => state.entities[e]?.monster?.groupId).filter((g) => g === 90);
    expect(groups).toHaveLength(1);
    expect(floorTurnCap(state, id)).toBeGreaterThan(sealedCap);

    // Cave floods read fixed neighbours, so the joined floor must keep a rock border.
    const terrain = Grid.wrap(floor.terrain);
    for (let x = 0; x < terrain.width; x++) expect([terrain.get(x, 0), terrain.get(x, terrain.height - 1)]).toEqual([Terrain.Wall, Terrain.Wall]);
    for (let y = 0; y < terrain.height; y++) expect([terrain.get(0, y), terrain.get(terrain.width - 1, y)]).toEqual([Terrain.Wall, Terrain.Wall]);

    const arrival = Object.values(state.entities).find((e) => e.floor === id && e.feature?.kind === 'stairs')?.pos as Pos;
    const before = floor.entities.length;
    const spawned = surgeFloor(state, id, arrival, 1, { min: 60, max: 60 });
    expect(spawned).toBeGreaterThan(20);
    const added = floor.entities.slice(before).map((e) => (state.entities[e] as { pos: Pos }).pos);
    expect(added.some((p) => p.x >= area.x && p.y >= area.y && p.x < area.x + area.w && p.y < area.y + area.h)).toBe(true);
    expect(checkInvariants(state)).toEqual([]);
  });
});

describe('bonus sections across a change of registry', () => {
  it('never places a type twice when types are registered between building floors', () => {
    registerTestSection();
    const saves: { saved: string; seed: number }[] = [];
    for (let seed = 1; seed <= 8; seed++) {
      const state = createRun(config(), seed);
      // Down to the first floor with a section.
      for (let depth = 1; depth <= dungeonDepth(state); depth++) {
        if (ensureFloor(state, floorIdAt(depth)).section !== undefined) break;
      }
      saves.push({ saved: serialize(state), seed });
    }
    for (const n of [3, 4, 5]) defineBonusSection({ ...BONUS_SECTIONS.get(TEST_SECTION_ID), id: `section.test_late_${n}`, name: `Late Test Hall ${n}` });

    let clashes = 0;
    for (const { saved, seed } of saves) {
      const state = deserialize(saved);
      const held = Object.values(state.floors).flatMap((f) => f.section?.type ?? []);
      const fresh = createRun(config(), seed);
      for (let depth = 1; depth <= dungeonDepth(state); depth++) {
        const id = floorIdAt(depth);
        if (state.floors[id] !== undefined) continue;
        if (held.includes(planFloor(fresh, id).section?.type ?? '')) clashes++;
        ensureFloor(state, id);
      }
      const types = Object.values(state.floors).flatMap((f) => f.section?.type ?? []);
      expect(new Set(types).size, `seed ${seed}: ${types.join(', ')}`).toBe(types.length);
    }
    // Without the check these would have been duplicates.
    expect(clashes).toBeGreaterThan(0);
  });
});
