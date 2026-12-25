/**
 * Route types (ETH-413): the five and their words, the two rolled for each fork, what each changes on
 * the floors of its branch and what it leaves alone.
 */
import { describe, expect, it } from 'vitest';
import {
  checkKinds,
  defineFloorType,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  FLOOR_TYPES,
  ITEM_MENDING_DRAUGHT,
  MONSTERS,
  ROUTE_TYPE_KIND,
  ROUTE_TYPES,
  routeRewardText,
  routeRiskText,
  STRATA,
} from '../../src/content';
import type { DungeonDef } from '../../src/content';
import { Rng } from '../../src/core';
import { createRun, deserialize, ensureFloor, floorEcology, planFloor, serialize } from '../../src/sim';
import type { FloorPlan, RunConfig, RunState } from '../../src/sim';
import { surgeFloor } from '../../src/sim/combat/encounterSurge';
import { monstersForDanger, respawnFloor, rollOodDanger } from '../../src/sim/combat/monsters';
import { poolForOodRoll } from '../../src/sim/combat/encounterShared';
import { floorDanger, floorDungeon } from '../../src/sim/floors/dungeon';
import { forkRouteTypes, routeTypeOn, withRouteType } from '../../src/sim/floors/routeTypes';
import type { StratumSpan } from '../../src/sim/state';
import { generateFloor } from '../../src/sim/gen/generate';
import type { FloorRisk } from '../../src/sim/gen/types';
import { floorRisk } from '../../src/sim/stats/omenEffects';
import { forkConfig, LOWER, MIDDLE, ONE_FORK, TWO_FORKS, TWO_FORK_STRATA, WARREN } from './forkSetup';

const IDS = ['route.quiet', 'route.laden', 'route.blooded', 'route.wakeful', 'route.provisioned'] as const;
type TypeId = (typeof IDS)[number];
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const KILNS = 'stratum.ash_kilns';
const GROVE = 'stratum.petrified_grove';

/** `v`, which the test needs to be there. */
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
}
const delve = (extra: Partial<RunConfig> = {}): RunConfig => ({
  party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
  forks: { [MIDDLE]: WARREN },
  bonusSections: 'none',
  ...extra,
});
/** The type on the usual branch; the alternate gets another. */
const typed = (type: TypeId): [string, string] => [type, type === 'route.quiet' ? 'route.laden' : 'route.quiet'];

/** The usual branch's floor ids. */
function branch(state: RunState): string[] {
  const span = state.dungeon.strata.find((s) => s.alternate !== undefined) as StratumSpan;
  return Array.from({ length: span.to - span.from + 1 }, (_, i) => `d${span.from + i}`);
}

/** The same run with no route types: with no alternate in the strata, no floor is on a branch. */
function untyped(config: RunConfig, seed: number): RunState {
  const state = createRun(config, seed);
  for (const s of state.dungeon.strata) delete s.alternate;
  return state;
}

/** The usual branch's plans for each seed, with `type` on it, or none. */
function plans(type: TypeId | null, extra: Partial<RunConfig> = {}): FloorPlan[] {
  return SEEDS.flatMap((seed) => {
    const config = delve({ forkRouteTypes: typed(type ?? 'route.quiet'), ...extra });
    const ids = branch(createRun(config, seed));
    const state = type === null ? untyped(config, seed) : createRun(config, seed);
    return ids.map((id) => planFloor(state, id));
  });
}

const sum = (all: FloorPlan[], count: (plan: FloorPlan) => number) => all.reduce((n, p) => n + count(p), 0);
const items = (p: FloorPlan) => p.items?.length ?? 0;
const monsters = (p: FloorPlan) => p.spawns?.length ?? 0;
const elites = (p: FloorPlan) => p.spawns?.filter((s) => (s.monster?.overlay?.templates?.length ?? 0) > 0).length ?? 0;
const carriers = (p: FloorPlan) => p.spawns?.filter((s) => (s.monster?.overlay?.carries?.length ?? 0) > 0).length ?? 0;
const sleepers = (p: FloorPlan) => p.spawns?.filter((s) => s.monster?.asleep === true).length ?? 0;
const patrols = (p: FloorPlan) => new Set(p.spawns?.filter((s) => s.monster?.patrol !== undefined).map((s) => s.monster?.groupId)).size;
const magical = (p: FloorPlan) =>
  p.items?.filter((i) => (i.item.enchant ?? 0) > 0 || (i.item.enchantments?.length ?? 0) > 0 || (i.item.affixes?.length ?? 0) > 0).length ?? 0;
const deeper = (p: FloorPlan) => p.spawns?.filter((s) => s.monster?.ood === true).length ?? 0;
const mending = (p: FloorPlan) => p.items?.filter((i) => i.item.def === ITEM_MENDING_DRAUGHT.id).length ?? 0;

describe('the five route types', () => {
  it('are typed content with the page’s numbers, and say their risk and reward from them', () => {
    expect(ROUTE_TYPES.all().map((t) => [t.name, routeRiskText(t), routeRewardText(t)])).toEqual([
      ['Quiet Way', 'A quarter fewer items on the floor', 'A quarter fewer monsters'],
      ['Laden Way', 'A quarter more monsters', 'Half again as many items on the floor'],
      ['Blooded Way', 'Elites are 15 points more likely', 'Those elites often carry elite loot'],
      ['Wakeful Way', 'Nothing starts asleep, and half again as many patrols', 'Floor gear is magical more often, like two ranks of Prospector’s Eye'],
      ['Provisioned Way', 'Monsters from deeper floors turn up much more often', 'One extra healing potion on each floor'],
    ]);
    expect(checkKinds([ROUTE_TYPE_KIND as never])).toEqual([]);
  });

  it('refuses a type whose effect is malformed', () => {
    const bad = { id: 'route.bad', name: 'Bad Way', description: 'x', tags: [], risk: [{ kind: 'monsters', mul: -1 }], reward: [{ kind: 'items', mul: 1.5 }] };
    const result = ROUTE_TYPE_KIND.schema.safeParse(bad);
    expect(result.error?.issues.map((i) => i.path)).toEqual([['risk', 0, 'mul']]);
  });
});

describe('the roll', () => {
  const rolled = (seed: number, config = forkConfig()) => forkRouteTypes(createRun(config, seed), 'd1');

  it('gives each fork two different types from the run seed, the same two on a rematch and after a save', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const state = createRun(forkConfig(), seed);
      const types = forkRouteTypes(state, 'd1');
      expect(types[0]).not.toBe(types[1]);
      types.forEach((t) => seen.add(t));
      expect(rolled(seed), 'rematch').toEqual(types);
      expect(forkRouteTypes(deserialize(serialize(state)), 'd1'), 'after a save').toEqual(types);
      expect([routeTypeOn(state, 'd2')?.id, routeTypeOn(state, 'd2b')?.id]).toEqual(types);
      expect([routeTypeOn(state, 'd1'), routeTypeOn(state, 'd3')]).toEqual([undefined, undefined]);
    }
    expect([...seen].sort()).toEqual([...IDS].sort());
  });

  it('rolls two forks in one run separately', () => {
    const config = forkConfig({ dungeonId: TWO_FORKS, forks: TWO_FORK_STRATA });
    const pairs = SEEDS.map((seed) => {
      const state = createRun(config, seed);
      return [forkRouteTypes(state, 'd1').join(), forkRouteTypes(state, 'd3').join()];
    });
    expect(pairs.some(([a, b]) => a !== b)).toBe(true);
  });

  it('draws from no stream the run already uses', () => {
    const state = createRun(forkConfig(), 3);
    const before = serialize(state);
    forkRouteTypes(state, 'd1');
    expect(serialize(state)).toBe(before);
  });

  it('can be set for a test, as two different types', () => {
    expect(rolled(1, forkConfig({ forkRouteTypes: ['route.laden', 'route.wakeful'] }))).toEqual(['route.laden', 'route.wakeful']);
    for (const bad of [['route.laden', 'route.laden'], ['route.laden'], ['route.laden', 'route.nowhere']]) {
      expect(() => createRun(forkConfig({ forkRouteTypes: bad as never }), 1)).toThrow(/forkRouteTypes/);
    }
    expect(forkConfig({ dungeonId: ONE_FORK }).forkRouteTypes).toBeUndefined();
  });
});

describe('what each type does to the floors of its branch', () => {
  const base = plans(null);

  it('Quiet: fewer scattered items and fewer monsters', () => {
    const got = plans('route.quiet');
    expect(sum(got, items)).toBeLessThan(sum(base, items));
    expect(sum(got, monsters)).toBeLessThan(sum(base, monsters));
  });

  it('Laden: more monsters and more scattered items', () => {
    const got = plans('route.laden');
    expect(sum(got, monsters)).toBeGreaterThan(sum(base, monsters));
    expect(sum(got, items)).toBeGreaterThan(sum(base, items));
  });

  it('Blooded: more elites, and they carry from the elite loot table', () => {
    const got = plans('route.blooded');
    expect(sum(got, elites)).toBeGreaterThan(sum(base, elites));
    expect(sum(got, carriers)).toBeGreaterThan(sum(base, carriers));
  });

  it('Wakeful: nobody asleep, more patrols and more magical gear', () => {
    const got = plans('route.wakeful');
    expect(sum(base, sleepers)).toBeGreaterThan(0);
    expect(sum(got, sleepers)).toBe(0);
    expect(sum(got, patrols)).toBeGreaterThan(sum(base, patrols));
    expect(sum(got, magical)).toBeGreaterThan(sum(base, magical));
  });

  it('Provisioned: more deeper monsters, and one more Mending draught on every floor, never cursed', () => {
    const got = plans('route.provisioned');
    expect(sum(got, deeper)).toBeGreaterThan(sum(base, deeper));
    expect(got).toHaveLength(base.length);
    got.forEach((plan, i) => {
      expect(mending(plan)).toBeGreaterThanOrEqual(1);
      expect(items(plan), 'one item more than without').toBe(items(must(base[i])) + 1);
    });
    expect(got.flatMap((p) => p.items ?? []).filter((i) => i.item.def === ITEM_MENDING_DRAUGHT.id && i.item.blessing === 'cursed')).toEqual(
      base.flatMap((p) => p.items ?? []).filter((i) => i.item.def === ITEM_MENDING_DRAUGHT.id && i.item.blessing === 'cursed'),
    );
  });

  it('puts the second type on the alternate branch', () => {
    const config = (types: [string, string]) => delve({ forkRouteTypes: types });
    const span = must(createRun(delve(), 2).dungeon.strata[1]);
    const floor = `d${span.from}b`;
    const plan = (types: [string, string]) => planFloor(createRun(config(types), 2), floor);
    expect(sleepers(plan(['route.wakeful', 'route.quiet']))).toBe(sleepers(plan(['route.laden', 'route.quiet'])));
    expect(items(plan(['route.quiet', 'route.laden']))).toBeGreaterThan(items(plan(['route.laden', 'route.quiet'])));
  });
});

describe('where a type stops', () => {
  it('changes nothing above the first branch floor or from the rejoin floor down', () => {
    for (const seed of [1, 2]) {
      const config = delve();
      const plain = untyped(config, seed);
      const span = must(createRun(config, seed).dungeon.strata[1]);
      const outside = Object.values(plain.dungeon.nodes)
        .filter((n) => n.alternate !== true && (n.depth < span.from || n.depth > span.to))
        .map((n) => n.id);
      for (const type of IDS) {
        const state = createRun(delve({ forkRouteTypes: typed(type) }), seed);
        for (const id of outside) expect(planFloor(state, id), `${type} ${id}`).toEqual(planFloor(plain, id));
      }
    }
  });

  // Held fixed: the kinds, number and elite traits of the boss and its guard. Not held: their tiles,
  // and what the boss carries, since an artifact has one copy and the floor may claim it first.
  it('keeps the kinds, number and elite traits of the mini-boss and its guard', () => {
    const guardOf = (plan: FloorPlan) => {
      const boss = plan.spawns?.find((s) => s.def === STRATA.get(MIDDLE).miniBoss?.monster);
      return plan.spawns?.filter((s) => s.monster?.groupId === boss?.monster?.groupId).map((s) => [s.def, s.monster?.overlay?.templates]);
    };
    for (let seed = 1; seed <= 20; seed++) {
      const config = delve();
      const last = must(branch(createRun(config, seed)).at(-1));
      const want = guardOf(planFloor(untyped(config, seed), last));
      expect(want?.length).toBeGreaterThan(1);
      for (const type of IDS) expect(guardOf(planFloor(createRun(delve({ forkRouteTypes: typed(type) }), seed), last)), type).toEqual(want);
    }
  });

  it('builds the same return surge and the same respawns on a branch floor with and without a type', () => {
    const wave = (state: RunState, id: string, spawn: typeof surgeFloor | typeof respawnFloor) => {
      ensureFloor(state, id);
      // Whatever the floor was built with is cleared, so only what arrives later is compared.
      const floor = must(state.floors[id]);
      const entity = (e: number) => must(state.entities[e]);
      floor.entities = floor.entities.filter((e) => entity(e).monster === undefined);
      const before = new Set(floor.entities);
      spawn(state, id, must(floor.entities.map(entity).find((e) => e.feature?.kind === 'stairs')).pos, 1, { templateChance: 0.5 });
      return floor.entities.filter((e) => !before.has(e)).map((e) => [entity(e).def, entity(e).monster?.overlay?.templates]);
    };
    for (const spawn of [surgeFloor, respawnFloor]) {
      const config = delve();
      const id = must(branch(createRun(config, 4))[0]);
      const want = wave(untyped(config, 4), id, spawn);
      expect(want.length).toBeGreaterThan(0);
      for (const type of IDS) expect(wave(createRun(delve({ forkRouteTypes: typed(type) }), 4), id, spawn), `${spawn.name} ${type}`).toEqual(want);
    }
  });

  it('stops at a bonus section’s gate', () => {
    /** What the floor's bonus section holds, behind its gate. */
    const inside = (type: TypeId | null, seed: number, id: string) => {
      const config = delve({ forkRouteTypes: typed(type ?? 'route.quiet'), bonusSections: 'all' });
      const stored = planFloor(type === null ? untyped(config, seed) : createRun(config, seed), id).section?.stored;
      return stored && { spawns: stored.spawns.map((m) => [m.def, m.monster?.overlay?.templates]), items: stored.items.map((i) => i.item) };
    };
    let found = 0;
    for (const seed of SEEDS) {
      for (const id of branch(createRun(delve(), seed))) {
        const want = inside(null, seed, id);
        if (want === undefined || want.spawns.length === 0) continue;
        found++;
        for (const type of IDS) expect(inside(type, seed, id), `seed ${seed} ${id} ${type}`).toEqual(want);
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('stacking with Omens and town bonuses', () => {
  const state = createRun(
    delve({
      omens: [
        { id: 'omen.teeming_dark', rank: 1 },
        { id: 'omen.cursed_hoards', rank: 1 },
        { id: 'omen.stalkers_ledger', rank: 1 },
      ],
      eliteBonus: 0.1,
      lootMagic: 1,
    }),
    1,
  );
  const base = floorRisk(state) as Required<FloorRisk>;
  const under = (id: TypeId): FloorRisk => withRouteType(base, ROUTE_TYPES.get(id));

  it('multiplies multipliers and adds added chances', () => {
    expect(base).toMatchObject({ budgetMul: 1.25, eliteBonus: 0.1, lootCut: 1 });
    expect(under('route.laden')).toMatchObject({ budgetMul: 1.25 * 1.25, lootMul: 1.5, lootCut: 1 });
    expect(under('route.quiet')).toMatchObject({ budgetMul: 1.25 * 0.75, lootMul: 0.75 });
    expect(under('route.blooded').eliteBonus).toBeCloseTo(0.25);
    expect(under('route.wakeful')).toMatchObject({ patrolMul: 1.5, extraPatrols: base.extraPatrols });
    expect(under('route.wakeful').enchantBonus).toBeCloseTo(base.enchantBonus + 0.1);
    expect(under('route.wakeful').affixBonus).toBeCloseTo(base.affixBonus + 0.1);
    expect(under('route.wakeful').specialBonus).toBeCloseTo(base.specialBonus + 0.06);
    expect(under('route.provisioned')).toMatchObject({ oodMul: 2, oodBonus: base.oodBonus, extraPotions: 1 });
  });

  it('doubles the floor’s out-of-depth chance and then adds Stalker’s', () => {
    const rolled: number[] = [];
    const rng = { chance: (p: number) => (rolled.push(p), false) } as unknown as Rng;
    const dungeon = floorDungeon(state, 'd5');
    rollOodDanger(dungeon, 8, rng, under('route.provisioned'));
    expect(rolled[0]).toBeCloseTo(must(dungeon.encounters?.ood).chance * 2 + base.oodBonus);
  });

  it('multiplies the items Cursed Hoards left, settling a fraction by one draw of its own', () => {
    if (!FLOOR_TYPES.has('floor.test_route_loot')) {
      defineFloorType({
        ...FLOOR_TYPES.get('floor.halls'),
        id: 'floor.test_route_loot',
        steps: [{ step: 'gen.rooms' }, { step: 'gen.corridors' }, { step: 'gen.loot', params: { minItems: 6, maxItems: 6 } }],
      });
    }
    const type = FLOOR_TYPES.get('floor.test_route_loot');
    const count = (risk: FloorRisk, seed: number) => generateFloor(type, Rng.seeded(seed, 'layout'), { depth: 5, seed, floorId: 'd5', risk }).items?.length ?? 0;
    const many = Array.from({ length: 200 }, (_, i) => i + 1);
    for (const seed of SEEDS) expect(count({ lootCut: 2, lootMul: 1.5 }, seed)).toBe(6);
    // Five items at three quarters is 3.75: three, or four three times in four.
    const got = many.map((seed) => count({ lootCut: 1, lootMul: 0.75 }, seed));
    expect([...new Set(got)].sort()).toEqual([3, 4]);
    expect(got.filter((n) => n === 4).length / got.length).toBeGreaterThan(0.65);
    expect(got.filter((n) => n === 4).length / got.length).toBeLessThan(0.85);
  });
});

describe('a Provisioned Way’s deeper monsters', () => {
  const cases: [DungeonDef, Record<string, string>][] = [
    [DUNGEON_OLD_DELVE, { [MIDDLE]: WARREN }],
    [DUNGEON_UNDERFOLD, { [KILNS]: MIDDLE, [GROVE]: LOWER }],
  ];

  it.each(cases)('are found on every branch floor of %o', (dungeon, forks) => {
    let borrowed = 0;
    const floors = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const state = createRun(delve({ dungeonId: dungeon.id, forks }), seed);
      for (const span of state.dungeon.strata.filter((s) => s.alternate !== undefined)) {
        const ids = Array.from({ length: span.to - span.from + 1 }, (_, i) => span.from + i).flatMap((depth) => [
          { depth, id: `d${depth}`, stratum: span.stratum },
          { depth, id: `d${depth}b`, stratum: must(span.alternate) },
        ]);
        for (const { depth, id, stratum } of ids) {
          const own = floorDungeon(state, id);
          const danger = floorDanger(state, depth);
          const risk: FloorRisk = { oodBonus: 1, deeperEcology: must(floorEcology(state, `d${span.to + 1}`)) };
          const roll = rollOodDanger(own, danger, Rng.seeded(seed, 'ood'), risk);
          expect(roll.ood, `${stratum} at Danger ${danger}`).toBe(true);
          const pool = poolForOodRoll(danger, [], roll, roll.ecology ?? own.ecology);
          expect(pool.length).toBeGreaterThan(0);
          expect(pool.every((m) => m.danger.min > danger)).toBe(true);
          // A floor with deeper monsters of its own keeps to them.
          const hasOwn = monstersForDanger(roll.danger, own.ecology).some((m) => m.danger.min > danger);
          expect(roll.ecology === undefined).toBe(hasOwn);
          if (!hasOwn) borrowed++;
          floors.add(`${stratum} ${danger}`);
        }
      }
    }
    expect(borrowed, `${floors.size} floors`).toBeGreaterThan(0);
  });

  it('come from the stratum below on a generated floor that has none of its own', () => {
    let borrowed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const config = delve({ forkRouteTypes: typed('route.provisioned') });
      const state = createRun(config, seed);
      for (const id of branch(state)) {
        const depth = must(state.dungeon.nodes[id]).depth;
        const own = floorEcology(state, id);
        const danger = floorDanger(state, depth);
        if (monstersForDanger(danger + 2, own).some((m) => m.danger.min > danger)) continue;
        for (const s of planFloor(state, id).spawns ?? []) {
          if (s.monster?.ood !== true) continue;
          expect(MONSTERS.get(s.def).danger.min).toBeGreaterThan(danger);
          borrowed++;
        }
      }
    }
    expect(borrowed).toBeGreaterThan(0);
  });
});
