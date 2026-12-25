/**
 * Prospector's Eye on the floor (ETH-190): `RunConfig.lootMagic` raises the enchant, affix and special
 * chances of floor gear through `FloorRisk`. Changed rolls can move later items, and what is placed round them.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, defineBonusSection, defineFeature, FEATURES, ITEMS, LOOT_MAGIC_PER_RANK, lootMagicBonus, OMEN_CURSED_HOARDS } from '../../src/content';
import { Rng } from '../../src/core';
import {
  clampVitals,
  createRun,
  evaluateUpgrade,
  floorRisk,
  getEntity,
  LOOT_ENCHANT_CHANCE,
  LOOT_SPECIAL_MAX_CHANCE,
  placeLootItem,
  planFloor,
  rollItemProperties,
  SECTION_BUILDERS,
  step,
  waitDecide,
} from '../../src/sim';
import type { ActorEntity, EntityId, FloorDraft, ItemInstance, RunConfig, RunState } from '../../src/sim';
import type { FloorRisk } from '../../src/sim/gen/types';
import { HOARD_RANKS } from '../../src/sim/stats/omenEffects';
import { registerTestSection, TEST_GATE_ID, TEST_SECTION_ID } from '../../tools/testSection';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const HATCHET = 'item.iron_hatchet';
const run = (extra: Partial<RunConfig> = {}, seed = 3): RunState => createRun({ party: [HERO], forks: {}, ...extra }, seed);

/** The floor bonus at `ranks`, as `floorRisk` hands it to generation. */
const riskAt = (ranks: number): FloorRisk | undefined => floorRisk(run(ranks > 0 ? { lootMagic: ranks } : {}));

describe('floorRisk', () => {
  it('is undefined with nothing on, and carries the three bonuses per rank', () => {
    expect(riskAt(0)).toBeUndefined();
    expect(floorRisk(run({ lootMagic: 0 }))).toBeUndefined();
    for (const ranks of [1, 2, 3]) {
      const risk = riskAt(ranks);
      expect(risk).toEqual({ enchantBonus: expect.any(Number), affixBonus: expect.any(Number), specialBonus: expect.any(Number) });
      expect(risk?.enchantBonus).toBeCloseTo(0.05 * ranks, 10);
      expect(risk?.affixBonus).toBeCloseTo(0.05 * ranks, 10);
      expect(risk?.specialBonus).toBeCloseTo(0.03 * ranks, 10);
    }
  });

  it('adds to an Omen’s risk and leaves its curse and item numbers alone', () => {
    const omens = [{ id: OMEN_CURSED_HOARDS.id, rank: 3 }];
    // Every shipped rank's enchant bonus is 0, which would hide a lost sum, so give rank 3 one for this test.
    const hoard = HOARD_RANKS[2] as { enchant: number };
    const shipped = hoard.enchant;
    hoard.enchant = 0.2;
    try {
      const plain = floorRisk(run({ omens }));
      const both = floorRisk(run({ omens, lootMagic: 2 }));
      expect(plain).toMatchObject({ enchantBonus: 0.2 });
      expect(plain).not.toHaveProperty('affixBonus');
      const magic = lootMagicBonus(2);
      expect(both).toEqual({ ...plain, enchantBonus: 0.2 + magic.enchant, affixBonus: magic.affix, specialBonus: magic.special });
    } finally {
      hoard.enchant = shipped;
    }
  });

  it('refuses ranks out of range', () => {
    expect(() => floorRisk(run({ lootMagic: 99 }))).toThrow(/lootMagic/);
  });
});

/** `n` rolls of a hatchet, each from its own stream, so ranks see the same draws item for item. */
function rolls(depth: number, ranks: number, n = 20000) {
  const risk = ranks > 0 ? lootMagicBonus(ranks) : undefined;
  const floorBonus: FloorRisk | undefined = risk && { enchantBonus: risk.enchant, specialBonus: risk.special };
  return Array.from({ length: n }, (_, i) => rollItemProperties(ITEMS.get(HATCHET), depth, Rng.seeded(i, 'eye'), floorBonus));
}
const share = <T>(list: readonly T[], of: (t: T) => boolean): number => list.filter(of).length / list.length;

describe('rates per rank', () => {
  it('raises the enchant chance by five points a rank, leaving blessings and curses as they were', () => {
    const base = rolls(1, 0);
    for (const ranks of [0, 1, 2, 3]) {
      const got = rolls(1, ranks);
      expect(got.map((p) => p.blessing)).toEqual(base.map((p) => p.blessing));
      const plain = got.filter((p) => p.blessing === undefined);
      expect(share(plain, (p) => p.enchant !== undefined)).toBeCloseTo(LOOT_ENCHANT_CHANCE + ranks * LOOT_MAGIC_PER_RANK.enchant, 1);
      expect(Math.abs(share(plain, (p) => p.enchant !== undefined) - (0.25 + 0.05 * ranks))).toBeLessThan(0.012);
      expect(got.every((p) => p.identified === false)).toBe(true);
      expect(got.every((p) => (p.enchant ?? 0) <= 1)).toBe(true);
    }
  });

  it('raises the special chance by three points a rank, past its cap on deep floors', () => {
    for (const ranks of [0, 1, 2, 3]) {
      // Floor 6 is under the cap (12% and 2 a floor past the second); floor 20 is well past it.
      expect(Math.abs(share(rolls(6, ranks), (p) => p.enchantments !== undefined) - (0.2 + 0.03 * ranks))).toBeLessThan(0.012);
      expect(Math.abs(share(rolls(20, ranks), (p) => p.enchantments !== undefined) - (LOOT_SPECIAL_MAX_CHANCE + 0.03 * ranks))).toBeLessThan(0.012);
    }
  });

  /** `n` hatchets put on a stand-in floor by `placeLootItem`, the path floor and niche loot take. */
  function placed(ranks: number, affixChance: number, n = 8000): ItemInstance[] {
    const draft = { depth: 5, seed: 11, floorId: 'd5', risk: riskAt(ranks), loot: Rng.seeded(11, 'eye-affix'), items: [] } as unknown as FloorDraft;
    for (let i = 0; i < n; i++) placeLootItem(draft, ITEMS.get(HATCHET), { x: 0, y: 0 }, affixChance);
    return draft.items.map((i) => i.item);
  }

  it('raises the floor affix chance by five points a rank, never on cursed gear', () => {
    for (const ranks of [0, 1, 2, 3]) {
      const got = placed(ranks, 0.15);
      expect(got.filter((i) => i.blessing === 'cursed' && i.affixes !== undefined)).toEqual([]);
      expect(Math.abs(share(got.filter((i) => i.blessing !== 'cursed'), (i) => i.affixes !== undefined) - (0.15 + 0.05 * ranks))).toBeLessThan(0.015);
    }
  });

  it('keeps affixes off where the floor has them off', () => {
    expect(placed(3, 0, 500).filter((i) => i.affixes !== undefined)).toEqual([]);
  });
});

describe('floors', () => {
  const FLOORS = ['d1', 'd2', 'd3', 'd4'];
  const SEEDS = [1, 2, 3, 4, 5, 6];
  /** Floors where rank 3 is known to move a monster, and one where it moves a cache. */
  const MOVED_MONSTERS = [[2, 'd7'], [16, 'd6'], [17, 'd4']] as const;
  const MOVED_FEATURE = [76, 'd4'] as const;

  const plans = (seed: number, id: string) => [planFloor(run({}, seed), id), planFloor(run({ lootMagic: 3 }, seed), id)] as const;
  type Plan = ReturnType<typeof planFloor>;
  const stairs = (plan: Plan) => plan.features.filter((f) => f.feature.kind === 'stairs');
  /** The floor's monsters wherever they stand, as a sorted list. */
  const monsters = (plan: Plan) => (plan.spawns ?? []).map((s) => JSON.stringify({ ...s, pos: undefined })).sort();

  it('keeps terrain, starts, stairs, the item count and the same monsters at rank 3', () => {
    const cases: (readonly [number, string])[] = [...SEEDS.flatMap((seed) => FLOORS.map((id) => [seed, id] as const)), ...MOVED_MONSTERS, MOVED_FEATURE];
    let changed = 0;
    for (const [seed, id] of cases) {
      const [a, b] = plans(seed, id);
      const where = `seed ${seed} ${id}`;
      expect(b.terrain.toData(), where).toEqual(a.terrain.toData());
      expect(b.starts, where).toEqual(a.starts);
      expect(stairs(b), where).toEqual(stairs(a));
      expect(b.items?.length, where).toBe(a.items?.length);
      expect(monsters(b), where).toEqual(monsters(a));
      if (JSON.stringify(a.items) !== JSON.stringify(b.items)) changed++;
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('can move a monster or a cache, where later steps work round items that now lie elsewhere', () => {
    for (const [seed, id] of MOVED_MONSTERS) {
      const [a, b] = plans(seed, id);
      expect(b.spawns, `seed ${seed} ${id}`).not.toEqual(a.spawns);
    }
    const [a, b] = plans(...MOVED_FEATURE);
    expect(b.features).not.toEqual(a.features);
  });

  it('builds the same floors when the config says rank 0 as when it says nothing', () => {
    for (const seed of SEEDS) {
      for (const id of FLOORS) expect(planFloor(run({ lootMagic: 0 }, seed), id)).toEqual(planFloor(run({}, seed), id));
    }
  });
});

describe('bonus sections', () => {
  let seen: (FloorRisk | undefined)[] = [];

  beforeAll(() => {
    registerTestSection();
    const hall = SECTION_BUILDERS.get(BONUS_SECTIONS.get(TEST_SECTION_ID).builder);
    SECTION_BUILDERS.register({ ...hall, id: 'builder.eye_hall', build: (draft) => (seen.push(draft.risk), hall.build(draft)) });
    defineFeature({ ...FEATURES.get(TEST_GATE_ID), id: 'feature.eye_gate' });
    defineBonusSection({ ...BONUS_SECTIONS.get(TEST_SECTION_ID), id: 'section.eye_hall', name: 'Eye hall', gate: 'feature.eye_gate', builder: 'builder.eye_hall' });
  });

  it('are built with the same risk object as their floor', () => {
    const state = run({ lootMagic: 3 });
    seen = [];
    for (let depth = 1; depth <= 10; depth++) planFloor(state, `d${depth}`);
    expect(seen.length).toBeGreaterThan(0);
    for (const risk of seen) expect(risk).toEqual(floorRisk(state));
  });
});

describe('secrecy and the log', () => {
  const ROOM = ['#########', '#@......#', '#.......#', '#########'];

  it('decides the same about unidentified gear whatever it hides, with the bonus on (ETH-142)', () => {
    const variants: ItemInstance[] = [
      { def: 'item.quilted_jerkin', qty: 1, identified: false },
      { def: 'item.quilted_jerkin', qty: 1, enchant: 3, blessing: 'blessed', identified: false },
      { def: 'item.quilted_jerkin', qty: 1, enchant: -2, blessing: 'cursed', identified: false },
    ];
    const verdict = (variant: ItemInstance, lootMagic: number) => {
      const state = createRun({ party: [HERO], depth: 2, floorTexts: [ROOM, ROOM], monsters: false, ...(lootMagic > 0 ? { lootMagic } : {}) }, 5);
      const hero = getEntity(state, state.party[0] as EntityId) as ActorEntity;
      hero.inventory = { items: [variant] };
      clampVitals(state, hero);
      return evaluateUpgrade(state, hero, variant);
    };
    const expected = verdict({ def: 'item.quilted_jerkin', qty: 1, identified: false }, 0);
    for (const v of variants) expect(verdict(v, 3)).toEqual(expected);
  });

  it('logs the bonus once at the start of a run that has it, and never otherwise', () => {
    const events = (state: RunState) => [...step(state, [], { decide: waitDecide }), ...step(state, [], { decide: waitDecide })];
    expect(events(run({ lootMagic: 2 })).filter((e) => e.type === 'prospecting')).toEqual([expect.objectContaining({ ranks: 2 })]);
    expect(events(run()).filter((e) => e.type === 'prospecting')).toEqual([]);
  });
});
