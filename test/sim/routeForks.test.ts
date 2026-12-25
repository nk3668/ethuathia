/**
 * The shape of a route fork (ETH-297): where the content may put one, the graph and rolled strata,
 * the stairs it adds to a floor, and what sits on each branch.
 */
import { describe, expect, it } from 'vitest';
import {
  defineDungeon,
  defineStratum,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  dungeonForkProblems,
  DUNGEONS,
  FEATURE_COLLAPSED_STAIRS,
  FLOOR_TYPES,
  forkConfigProblems,
  STRATA,
  STRATUM_KIND,
  stratumPossibleSpans,
  validateContent,
} from '../../src/content';
import type { DungeonDef } from '../../src/content';
import { Rng } from '../../src/core';
import type { Grid, Pos } from '../../src/core';
import { checkInvariants, createRun, ensureFloor, floorEcology, planFloor, routeFloorId, snapshot, Terrain } from '../../src/sim';
import type { FloorPlan, RunConfig, RunState } from '../../src/sim';
import { surgeSourceFloors } from '../../src/sim/combat/surgeSource';
import { dungeonDepth } from '../../src/sim/floors/dungeon';
import { addForkStairs } from '../../src/sim/floors/forkPlan';
import { sectionTypeOn } from '../../src/sim/floors/sectionPlan';
import { floorSpan } from '../../src/sim/floors/stratum';
import { generateFloor } from '../../src/sim/gen/generate';
import { miniBossFloors } from '../../src/sim/items/exclusive';
import { depthOfFloor } from '../../src/sim/run/chronicle';
import { settleWarden } from '../../src/sim/run/fragments';
import { floorDepthOf } from '../../src/ui/map/follow';
import { handBuilt, LOWER, MIDDLE, UPPER, WARREN } from './forkSetup';

const emitNothing = (): void => undefined;
const UNDER_FORKS = { 'stratum.drowned_cisterns': MIDDLE, 'stratum.salt_catacombs': LOWER };

const delve = (extra: Partial<RunConfig> = {}): RunConfig => ({
  party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
  forks: { [MIDDLE]: WARREN },
  ...extra,
});

const withStrata = (strata: DungeonDef['strata']): DungeonDef => ({ ...DUNGEON_OLD_DELVE, strata });
const length = { min: 3, max: 4 };
const ref = (stratum: string, alternate?: string) => ({ stratum, length, ...(alternate === undefined ? {} : { alternate }) });

describe('where a fork may go', () => {
  const MINIBOSSLESS = 'stratum.test_no_boss';
  if (!STRATA.has(MINIBOSSLESS)) defineStratum({ ...STRATA.get(WARREN), id: MINIBOSSLESS, miniBoss: undefined, lostChart: undefined });

  const cases: [string, DungeonDef['strata'], RegExp][] = [
    ['the first stratum', [ref(UPPER, WARREN), ref(MIDDLE), ref(LOWER)], /first stratum can't fork/],
    ['the last stratum', [ref(UPPER), ref(MIDDLE), ref(LOWER, WARREN)], /last stratum can't fork/],
    ['two in a row', [ref(UPPER), ref(MIDDLE, WARREN), ref(LOWER, 'stratum.drowned_cisterns'), ref('stratum.ash_kilns')], /two strata in a row/],
    ['a stratum already there', [ref(UPPER), ref(MIDDLE, LOWER), ref(LOWER)], /already in the dungeon/],
    ['one alternate twice', [ref(UPPER), ref(MIDDLE, WARREN), ref(LOWER), ref('stratum.ash_kilns', WARREN), ref('stratum.salt_catacombs')], /already in the dungeon/],
    ['no mini-boss', [ref(UPPER), ref(MIDDLE, MINIBOSSLESS), ref(LOWER)], /has no mini-boss/],
    ['other arrival Fragments', [ref(UPPER), ref(MIDDLE, 'stratum.petrified_grove'), ref(LOWER)], /same arrival Fragments/],
    ['another Lost Chart', [ref(UPPER), ref(MIDDLE, WARREN), ref(LOWER)], /same Lost Chart/],
  ];
  for (const [name, strata, problem] of cases) {
    it(`refuses ${name}`, () => {
      expect(dungeonForkProblems(withStrata(strata)).join('\n')).toMatch(problem);
    });
  }

  it('allows a middle stratum an alternate that pays the same, and the live dungeons fork three strata', () => {
    expect(dungeonForkProblems(withStrata([ref(UPPER), ref(MIDDLE, MINIBOSSLESS), ref(LOWER)])).join()).not.toMatch(/Fragments|Lost Chart/);
    expect(DUNGEONS.all().filter((d) => d.id.startsWith('dungeon.test_') === false).flatMap((d) => (d.strata ?? []).flatMap((r) => (r.alternate === undefined ? [] : [`${d.id} ${r.stratum} ${r.alternate}`])))).toEqual([
      'dungeon.old_delve stratum.middle_workings stratum.chandlery',
      'dungeon.underfold stratum.ash_kilns stratum.rime_larders',
      'dungeon.underfold stratum.petrified_grove stratum.pale_orchard',
    ]);
  });

  it('lets an alternate carry the Lost Chart of the stratum it replaces, and no other', () => {
    const chart = STRATA.get(WARREN);
    const twin = 'stratum.test_twin';
    if (!STRATA.has(twin)) defineStratum({ ...chart, id: twin });
    const both = () => (STRATUM_KIND.check?.([chart, STRATA.get(twin)]) ?? []).filter((p) => p.includes('carried by two strata'));
    expect(both()).toHaveLength(1);
    if (!DUNGEONS.has('dungeon.test_twin')) {
      defineDungeon({ ...DUNGEON_OLD_DELVE, id: 'dungeon.test_twin', strata: [ref(UPPER), ref(WARREN, twin), ref(LOWER)] });
    }
    expect(both()).toEqual([]);
    expect(() => validateContent()).not.toThrow(/test_twin/);
    // A dungeon that runs through both of them would carry the chart twice.
    DUNGEONS.register({ ...DUNGEON_OLD_DELVE, id: 'dungeon.test_both_charts', strata: [ref(UPPER), ref(WARREN), ref(twin), ref(LOWER)] });
    expect(both()).toHaveLength(1);
  });

  it('checks the alternates when content is loaded', () => {
    DUNGEONS.register({ ...DUNGEON_OLD_DELVE, id: 'dungeon.test_bad_fork', strata: [ref(UPPER, WARREN), ref(MIDDLE), ref(LOWER)] });
    expect(() => validateContent()).toThrow(/test_bad_fork.*first stratum can't fork/);
  });

  it('counts an alternate among a dungeon’s possible floors', () => {
    const spans = stratumPossibleSpans(withStrata([ref(UPPER), ref(MIDDLE, WARREN), ref(LOWER)]));
    expect(spans.find((s) => s.stratum === WARREN)).toEqual({ stratum: WARREN, from: 4, to: 8 });
  });

  it('holds the config override to the placement rules, but not the pay rules', () => {
    expect(forkConfigProblems(DUNGEON_OLD_DELVE, { [MIDDLE]: 'stratum.petrified_grove' }, 'alternate')).toEqual([]);
    expect(forkConfigProblems(DUNGEON_OLD_DELVE, { [LOWER]: WARREN }, undefined).join()).toMatch(/last stratum/);
    expect(forkConfigProblems(DUNGEON_OLD_DELVE, { 'stratum.ash_kilns': WARREN }, undefined).join()).toMatch(/not a stratum of/);
    expect(forkConfigProblems(DUNGEON_OLD_DELVE, { [MIDDLE]: 'stratum.nowhere' }, undefined).join()).toMatch(/unknown stratum/);
    expect(forkConfigProblems(DUNGEON_OLD_DELVE, undefined, 'left').join()).toMatch(/routePreference/);
    expect(() => createRun(delve({ forks: { [UPPER]: WARREN } }), 1)).toThrow(/first stratum/);
  });
});

describe('the graph', () => {
  it('runs a second branch from the mini-boss floor to the first floor of the stratum below', () => {
    const state = createRun(delve(), 3);
    const [upper, middle, lower] = state.dungeon.strata;
    expect(middle?.alternate).toBe(WARREN);
    const { from, to } = middle as { from: number; to: number };
    expect(state.dungeon.nodes[`d${from - 1}`]?.down).toEqual([`d${from}`, `d${from}b`]);
    expect(state.dungeon.nodes[`d${from}b`]).toEqual({ id: `d${from}b`, depth: from, up: `d${from - 1}`, down: [from === to ? `d${to + 1}` : `d${from + 1}b`], alternate: true });
    expect(state.dungeon.nodes[`d${to + 1}`]).toMatchObject({ up: `d${to}`, upAlt: `d${to}b` });
    expect(dungeonDepth(state)).toBe(lower?.to);
    expect(upper?.alternate).toBeUndefined();
    expect(floorSpan(state, `d${from}b`)?.stratum).toBe(WARREN);
    expect(floorSpan(state, `d${from}`)?.stratum).toBe(MIDDLE);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('leaves a fork out when the depth ends before the floor the branches rejoin on', () => {
    for (const depth of [2, 5, 6]) {
      const state = createRun(delve({ depth }), 1);
      expect(state.dungeon.strata.some((s) => s.alternate !== undefined)).toBe(false);
      expect(Object.keys(state.dungeon.nodes)).toHaveLength(depth);
    }
    const state = createRun(delve({ depth: 7 }), 1);
    expect(state.dungeon.nodes.d7?.upAlt).toBe('d6b');
  });

  it('holds two forks in the Underfold, at the same depth of run', () => {
    const config = { party: delve().party, dungeonId: DUNGEON_UNDERFOLD.id };
    const forked = createRun({ ...config, forks: UNDER_FORKS }, 4);
    const straight = createRun({ ...config, forks: {} }, 4);
    expect(dungeonDepth(forked)).toBe(dungeonDepth(straight));
    expect(forked.dungeon.strata.map(({ from, to }) => [from, to])).toEqual(straight.dungeon.strata.map(({ from, to }) => [from, to]));
    expect(Object.values(forked.dungeon.nodes).filter((n) => n.down.length === 2)).toHaveLength(2);
    expect(checkInvariants(forked)).toEqual([]);
  });

  it('keeps every new field absent without a fork', () => {
    const state = createRun({ party: delve().party, dungeonId: DUNGEON_UNDERFOLD.id, forks: {} }, 3);
    expect(JSON.stringify(state.dungeon)).not.toMatch(/alternate|upAlt|routes/);
    expect(JSON.stringify({ ...state.config, forks: undefined })).not.toMatch(/fork/);
  });

  it('reads the depth from either form of floor id', () => {
    expect([depthOfFloor('d5'), depthOfFloor('d5b'), depthOfFloor('cellar')]).toEqual([5, 5, 0]);
    expect(floorDepthOf('d5b', { id: 'd1', depth: 1 }, 6)).toBe(5);
  });

  it('flags a floor built off the route', () => {
    const state = createRun(handBuilt(), 1);
    ensureFloor(state, 'd2');
    expect(checkInvariants(state).join()).toMatch(/before the party chose/);
    state.dungeon.routes = { d1: 'alternate' };
    expect(checkInvariants(state).join()).toMatch(/off the party's route/);
  });
});

/** Steps of a walk over walkable ground from `from` to `to`. */
function stepsBetween(terrain: Grid, from: Pos, to: Pos): number {
  const seen = new Set([`${from.x},${from.y}`]);
  const queue = [{ ...from, n: 0 }];
  for (const p of queue) {
    if (p.x === to.x && p.y === to.y) return p.n;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const x = p.x + dx;
        const y = p.y + dy;
        if (seen.has(`${x},${y}`) || !terrain.inBounds(x, y) || terrain.get(x, y) === Terrain.Wall) continue;
        seen.add(`${x},${y}`);
        queue.push({ x, y, n: p.n + 1 });
      }
    }
  }
  return Infinity;
}

const stairsOf = (plan: FloorPlan, dir: 'up' | 'down') => plan.features.filter((f) => f.feature.kind === 'stairs' && f.feature.dir === dir);

describe('the second staircase and the rubble', () => {
  for (const type of FLOOR_TYPES.all()) {
    it(`stand a few steps from the first on ${type.name}`, () => {
      let near = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const generate = () => generateFloor(type, Rng.seeded(seed, 'fork-test'), { depth: 3, danger: 3, seed, floorId: 'd3' });
        const plan = generate();
        if (stairsOf(plan, 'down').length === 0) continue;
        const before = plan.features.length;
        const node = { id: 'd3', depth: 3, up: 'd2', down: ['d4', 'd4b'], upAlt: 'd2b' };
        addForkStairs(seed, 'd3', node, plan, false);
        expect(plan.features).toHaveLength(before + 2);
        const [first, second] = stairsOf(plan, 'down');
        expect([first?.feature, second?.feature]).toEqual([
          { kind: 'stairs', dir: 'down', to: 'd4' },
          { kind: 'stairs', dir: 'down', to: 'd4b' },
        ]);
        const rubble = plan.features.find((f) => f.def === FEATURE_COLLAPSED_STAIRS.id);
        for (const [added, beside] of [
          [second, first],
          [rubble, stairsOf(plan, 'up')[0]],
        ] as const) {
          const pos = added?.pos as Pos;
          expect(plan.terrain.get(pos.x, pos.y)).toBe(Terrain.Floor);
          const taken = [...plan.features.filter((f) => f !== added).map((f) => f.pos), ...(plan.spawns ?? []).map((s) => s.pos), ...(plan.items ?? []).map((i) => i.pos), ...plan.starts];
          expect(taken).not.toContainEqual(pos);
          const steps = stepsBetween(plan.terrain, beside?.pos as Pos, pos);
          expect(steps).toBeLessThan(Infinity);
          if (steps >= 2 && steps <= 4) near++;
        }
        const again = generate();
        addForkStairs(seed, 'd3', node, again, false);
        expect(again.features).toEqual(plan.features);
      }
      // The fallback (the nearest free tile) is for cramped spots, not the rule.
      expect(near).toBeGreaterThanOrEqual(10);
    });
  }

  it('keeps the second staircase off a patrol’s waypoints', () => {
    const generate = () => generateFloor(FLOOR_TYPES.get('floor.halls'), Rng.seeded(1, 'fork-test'), { depth: 3, danger: 3, seed: 1, floorId: 'd3' });
    const node = { id: 'd3', depth: 3, up: 'd2', down: ['d4', 'd4b'] };
    const first = generate();
    addForkStairs(1, 'd3', node, first, false);
    const picked = stairsOf(first, 'down')[1]?.pos as Pos;
    const patrolled = generate();
    const monster = patrolled.spawns?.[0]?.monster;
    expect(monster).toBeDefined();
    if (monster !== undefined) monster.patrol = { waypoints: [picked], next: 0 };
    addForkStairs(1, 'd3', node, patrolled, false);
    expect(stairsOf(patrolled, 'down')[1]?.pos).not.toEqual(picked);
  });

  it('needs two stairs drawn on a hand-built fork floor', () => {
    expect(() => createRun(handBuilt({ floorTexts: [['######', '#<@.>#', '######']] }), 1)).toThrow(/needs two stairs down/);
  });

  it('keeps the terrain and the first staircase where they are without the fork', () => {
    const forked = createRun(delve({ forks: { [MIDDLE]: WARREN } }), 3);
    const straight = createRun(delve({ forks: {} }), 3);
    const forkFloor = `d${(forked.dungeon.strata[1]?.from as number) - 1}`;
    const a = planFloor(forked, forkFloor);
    const b = planFloor(straight, forkFloor);
    expect(a.terrain.cells).toEqual(b.terrain.cells);
    expect(stairsOf(a, 'down')).toHaveLength(2);
    expect(stairsOf(b, 'down')).toHaveLength(1);
    expect(stairsOf(a, 'down')[0]?.pos).toEqual(stairsOf(b, 'down')[0]?.pos);
  });
});

describe('what sits on a branch', () => {
  const both = (state: RunState, depth: number) => [planFloor(state, `d${depth}`), planFloor(state, `d${depth}b`)] as const;

  it('plans a contract item at its depth on both branches', () => {
    const state = createRun(delve({ contracts: ['contract.chained_folio'] }), 3);
    for (const plan of both(state, 4)) expect(plan.items?.filter((i) => i.item.def === 'item.chained_folio')).toHaveLength(1);
  });

  it('puts a mini-boss at the end of each branch and lists its depth once', () => {
    const state = createRun(delve(), 3);
    const to = state.dungeon.strata[1]?.to as number;
    const [usual, alternate] = both(state, to);
    expect(usual.spawns?.some((s) => s.def === STRATA.get(MIDDLE).miniBoss?.monster)).toBe(true);
    expect(alternate.spawns?.some((s) => s.def === STRATA.get(WARREN).miniBoss?.monster)).toBe(true);
    expect(miniBossFloors(state)).toEqual(state.dungeon.strata.map((s) => s.to));
  });

  it('settles the alternate’s mini-boss by the stratum of the route taken', () => {
    const state = createRun(delve(), 3);
    state.dungeon.routes = { d3: 'alternate' };
    settleWarden(state, STRATA.get(WARREN).miniBoss?.monster as string, 'd6b', { x: 1, y: 1 }, emitNothing);
    expect(state.domains.run.lostCharts?.wardens).toEqual([WARREN]);
    const usual = createRun(delve(), 3);
    settleWarden(usual, STRATA.get(WARREN).miniBoss?.monster as string, 'd6b', { x: 1, y: 1 }, emitNothing);
    expect(usual.domains.run.lostCharts).toBeUndefined();
  });

  it('gives a depth the same Reach on either branch, chosen as without the fork', () => {
    let seen = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const forked = createRun(delve({ bonusSections: 'all' }), seed);
      const straight = createRun(delve({ bonusSections: 'all', forks: {} }), seed);
      const none = () => false;
      const { from, to } = forked.dungeon.strata[1] as { from: number; to: number };
      for (let d = 1; d <= dungeonDepth(forked); d++) {
        const usual = sectionTypeOn(forked, `d${d}`, none);
        expect(usual).toBe(sectionTypeOn(straight, `d${d}`, none));
        if (d < from || d > to) continue;
        expect(sectionTypeOn(forked, `d${d}b`, none)).toBe(usual);
        if (usual !== undefined) seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('counts the return surge’s floors along the party’s route', () => {
    const state = createRun(delve({ depth: 9 }), 3);
    state.dungeon.routes = { d3: 'alternate' };
    expect(surgeSourceFloors(state, 2, 6, 99)).toContain(5);
    expect(routeFloorId(state, 5)).toBe('d5b');
    expect(floorEcology(state, routeFloorId(state, 5))).toEqual(STRATA.get(WARREN).ecology);
    state.dungeon.routes = { d3: 'usual' };
    expect(floorEcology(state, routeFloorId(state, 5))).toEqual(STRATA.get(MIDDLE).ecology);
  });

  it('names the reached strata along the route, and never an unreached floor', () => {
    const state = createRun(delve({ depth: 9 }), 3);
    state.dungeon.routes = { d3: 'alternate' };
    state.domains.floors.deepest = 4;
    const strata = snapshot(state).domains.floors.strata;
    expect(Object.keys(strata)).toEqual(['1', '2', '3', '4']);
    expect(strata[4]?.id).toBe(WARREN);
  });
});
