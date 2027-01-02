/**
 * Dungeon-exclusive artifacts (ETH-294): the pools, the seeded drop floor, the depth gate at the
 * floor's own depth, the carry chances (an elite below a mini-boss), no cross-dungeon rolls, no
 * duplicates, no drops on the return trip, Codex text without depth, and identification secrecy.
 * Fixed seeds throughout.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core';
import {
  ARTIFACTS,
  DUNGEON_OLD_DELVE,
  DUNGEON_UNDERFOLD,
  EXCLUSIVE_CARRY_CHANCES,
  exclusiveCarryChance,
  ITEMS,
  MONSTERS,
  rareDropProblems,
} from '../../src/content';
import type { ArtifactDef } from '../../src/content';
import {
  checkGame,
  createRun,
  ensureFloor,
  getEntity,
  getFloor,
  identifyInstance,
  itemName,
  makeArtifact,
  respawnFloor,
  rollArtifact,
  rollEliteCarries,
  runArtifact,
  stairsOn,
  surgeFloor,
} from '../../src/sim';
import type { ActorEntity, RunState } from '../../src/sim';
import { exclusiveDropFloor, exclusivesOf, miniBossFloors, rollExclusive } from '../../src/sim/items/exclusive';
import artifactRenderer from '../../src/ui/codex/renderers/artifact';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const OLD = DUNGEON_OLD_DELVE.id;
const UNDER = DUNGEON_UNDERFOLD.id;
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);
const BOSS_FLOORS = [3, 7, 11, 14, 17, 20, 24];

const underfoldDefs = exclusivesOf(UNDER);
const oldDefs = exclusivesOf(OLD);

/** A seed in which `def`'s drop floor is `floor`, given the boss floors. */
function seedWithDropFloor(def: ArtifactDef, floor: number, bossFloors: readonly number[] = BOSS_FLOORS): number {
  const seed = SEEDS.find((s) => exclusiveDropFloor(s, def, bossFloors) === floor);
  if (seed === undefined) throw new Error(`no seed puts ${def.id} on floor ${floor}`);
  return seed;
}

/** Keys (monster names) until one of them carries `def` at `tier`, or `undefined`. */
function hitKey(seed: number, def: ArtifactDef, depth: number, tier: number, bossFloors: readonly number[] = BOSS_FLOORS): number | undefined {
  for (let k = 0; k < 600; k++) {
    const got = rollExclusive({ seed, dungeon: def.dungeon as string, depth, bossFloors, claimed: [], legendaries: true, key: `k${k}` }, tier);
    if (got?.id === def.id) return k;
  }
  return undefined;
}

describe('the two floors of a fork at one depth (ETH-297)', () => {
  it('each carry an exclusive about as often, from their own streams, and only at its drop depth', () => {
    const tier = 3;
    for (const def of underfoldDefs) {
      const found = [0, 0];
      let chances = 0;
      let apart = 0;
      // More seeds than elsewhere: with eight tier II defs, few seeds leave a floor to one of them (ETH-461).
      for (const seed of Array.from({ length: 1500 }, (_, i) => i + 1)) {
        const depth = exclusiveDropFloor(seed, def, BOSS_FLOORS);
        const roll = (floorId: string, at: number) =>
          rollExclusive({ seed, dungeon: UNDER, depth: at, bossFloors: BOSS_FLOORS, claimed: [], legendaries: true, key: `${floorId}/boss` }, tier)?.id === def.id;
        const floors = [`d${depth}`, `d${depth}b`];
        for (const floorId of floors) expect([roll(floorId, depth - 1), roll(floorId, depth + 1)]).toEqual([false, false]);
        // The rate is only that of one exclusive where no other shares the floor.
        if (underfoldDefs.filter((d) => exclusiveDropFloor(seed, d, BOSS_FLOORS) === depth).length !== 1) continue;
        chances++;
        const [main, alternate] = floors.map((floorId) => roll(floorId, depth));
        if (main === true) found[0] = (found[0] as number) + 1;
        if (alternate === true) found[1] = (found[1] as number) + 1;
        if (main !== alternate) apart++;
      }
      expect(chances, def.id).toBeGreaterThan(50);
      for (const count of found) expect(Math.abs(count / chances - exclusiveCarryChance(tier)), def.id).toBeLessThan(0.15);
      expect(apart, def.id).toBeGreaterThan(0);
    }
  });
});

describe('the pools', () => {
  it('hold eight Old Delve and nineteen Underfold exclusives including one bargain each', () => {
    expect(oldDefs).toHaveLength(8);
    expect(underfoldDefs).toHaveLength(19);
    for (const pool of [oldDefs, underfoldDefs]) expect(pool.filter((d) => d.curseBargain)).toHaveLength(1);
    // The legendary-only ones (ETH-351, ETH-461): three in tier I, five in tier II, one in tier III.
    expect([7, 13, 19].map((gate) => underfoldDefs.filter((d) => d.minDepth === gate).length)).toEqual([6, 9, 4]);
    // The bargains are available even when legendaries are off.
    expect([oldDefs, underfoldDefs].map((pool) => pool.filter((d) => d.legendary?.only !== true).length)).toEqual([5, 10]);
    expect(ARTIFACTS.all().filter((a) => a.dungeon === undefined)).toHaveLength(7);
  });

  it('are valid content: weight 0, a gear base, a window inside the dungeon’s shallowest roll', () => {
    expect(checkGame()).toEqual([]);
    for (const def of [...oldDefs, ...underfoldDefs]) {
      expect(def.weight, def.id).toBe(0);
      expect(ITEMS.get(def.base).gear, def.id).toBeDefined();
      const dungeon = def.dungeon === OLD ? DUNGEON_OLD_DELVE : DUNGEON_UNDERFOLD;
      expect(def.maxDepth as number, def.id).toBeLessThanOrEqual(dungeon.depth.min);
      expect(def.maxDepth as number, def.id).toBeGreaterThanOrEqual(def.minDepth);
    }
  });

  it('are never rolled as a cache artifact or a shared drop', () => {
    const exclusive = new Set([...oldDefs, ...underfoldDefs].map((d) => d.id));
    for (const seed of SEEDS) {
      const held = runArtifact(seed);
      if (held !== null) expect(exclusive.has(held.def.id)).toBe(false);
      for (const depth of [3, 8, 13, 19]) {
        const picked = rollArtifact(seed, Rng.seeded(seed, 'x'), depth, []);
        if (picked !== undefined) expect(exclusive.has(picked.id)).toBe(false);
      }
    }
  });
});

describe('the drop floor', () => {
  it('is a pure function of the seed, the def and the boss floors, always inside the window', () => {
    for (const def of [...oldDefs, ...underfoldDefs]) {
      for (const seed of SEEDS.slice(0, 60)) {
        const floor = exclusiveDropFloor(seed, def, BOSS_FLOORS);
        expect(floor).toBe(exclusiveDropFloor(seed, def, BOSS_FLOORS));
        expect(floor).toBeGreaterThanOrEqual(def.minDepth);
        expect(floor).toBeLessThanOrEqual(def.maxDepth as number);
      }
    }
  });

  it('lands on a mini-boss floor about half the time when one lies in the window', () => {
    const def = underfoldDefs.find((d) => d.minDepth === 13) as ArtifactDef;
    const onBoss = SEEDS.filter((s) => [14, 17].includes(exclusiveDropFloor(s, def, BOSS_FLOORS))).length;
    // Window 13-18: bosses 14 and 17 are 2 of 6 floors, so about 0.5 + 0.5 * 2/6 = 0.67 of seeds.
    expect(onBoss / SEEDS.length).toBeGreaterThan(0.55);
    expect(onBoss / SEEDS.length).toBeLessThan(0.78);
  });
});

describe('the depth gate', () => {
  // One floor below and at each Underfold threshold: 6/7, 12/13, 18/19. A drop floor is never below the gate, and a roll made
  // one floor below it never carries, whoever rolls (a mini-boss, a tier 2 elite or a tier 1 elite).
  for (const [gate, tiers] of [[7, 'I'], [13, 'II'], [19, 'III']] as const) {
    for (const [tier, name] of [[3, 'mini-boss'], [2, 'tier 2 elite'], [1, 'tier 1 elite']] as const) {
      it(`tier ${tiers}: a ${name} carries at floor ${gate} and never at floor ${gate - 1}`, () => {
        for (const def of underfoldDefs.filter((d) => d.minDepth === gate)) {
          const seed = seedWithDropFloor(def, gate);
          expect(hitKey(seed, def, gate, tier), `${def.id} at ${gate}`).toBeDefined();
          for (const s of SEEDS) {
            for (let k = 0; k < 4; k++) {
              const got = rollExclusive({ seed: s, dungeon: UNDER, depth: gate - 1, bossFloors: BOSS_FLOORS, claimed: [], legendaries: true, key: `k${k}` }, tier);
              expect(got?.id === def.id, `${def.id} seed ${s}`).toBe(false);
            }
          }
        }
      });
    }
  }

  it('rejects a roll below minDepth for the very key and seed that hit at minDepth', () => {
    for (const def of [...oldDefs, ...underfoldDefs]) {
      const bosses = def.dungeon === OLD ? [4, 8, 12] : BOSS_FLOORS;
      const seed = seedWithDropFloor(def, def.minDepth, bosses);
      const k = hitKey(seed, def, def.minDepth, 3, bosses) as number;
      expect(k, def.id).toBeDefined();
      const site = { seed, dungeon: def.dungeon as string, bossFloors: bosses, claimed: [], legendaries: true, key: `k${k}` };
      expect(rollExclusive({ ...site, depth: def.minDepth }, 3)?.id).toBe(def.id);
      expect(rollExclusive({ ...site, depth: def.minDepth - 1 }, 3)?.id).not.toBe(def.id);
    }
  });

  it('never lets the item table’s extra depth or a deeper Danger pass a shallow floor', () => {
    // `rollEliteCarries` takes only the floor depth: an elite on a shallow floor rolled for a high-tier table never carries a deeper def.
    for (const def of underfoldDefs) {
      const seed = seedWithDropFloor(def, def.minDepth);
      for (let k = 0; k < 200; k++) {
        const site = { seed, depth: def.minDepth - 1, artifacts: true, exclusive: { dungeon: UNDER, bossFloors: BOSS_FLOORS, legendaries: true, key: `k${k}` } };
        const carried = rollEliteCarries(3, true, Rng.seeded(k, 'g'), site);
        expect(carried.some((i) => i.artifact === def.id)).toBe(false);
      }
    }
  });
});

describe('the carry chances', () => {
  it('are 0.5 for a mini-boss, 0.12 for a tier 2 elite and 0.06 for a tier 1 elite, 0 below', () => {
    expect([exclusiveCarryChance(3), exclusiveCarryChance(2), exclusiveCarryChance(1), exclusiveCarryChance(0)]).toEqual([0.5, 0.12, 0.06, 0]);
    expect(EXCLUSIVE_CARRY_CHANCES.tier1).toBeLessThan(EXCLUSIVE_CARRY_CHANCES.tier2);
    expect(EXCLUSIVE_CARRY_CHANCES.tier2).toBeLessThan(EXCLUSIVE_CARRY_CHANCES.miniBoss);
  });

  it('show up as carry rates on a forced drop floor, elites below the boss', () => {
    const def = underfoldDefs.find((d) => d.id === 'artifact.saltcut') as ArtifactDef;
    const seed = seedWithDropFloor(def, 13);
    const rate = (tier: number): number => {
      let hits = 0;
      const n = 3000;
      for (let k = 0; k < n; k++) {
        if (rollExclusive({ seed, dungeon: UNDER, depth: 13, bossFloors: BOSS_FLOORS, claimed: [], legendaries: true, key: `k${k}` }, tier)?.id === def.id) hits++;
      }
      return hits / n;
    };
    const [boss, two, one] = [rate(3), rate(2), rate(1)];
    expect(boss).toBeGreaterThan(0.46);
    expect(boss).toBeLessThan(0.54);
    expect(two).toBeGreaterThan(0.1);
    expect(two).toBeLessThan(0.14);
    expect(one).toBeGreaterThan(0.045);
    expect(one).toBeLessThan(0.075);
    expect(one).toBeLessThan(two);
    expect(two).toBeLessThan(boss);
    expect(rate(0)).toBe(0);
  });
});

describe('one copy, one dungeon', () => {
  it('never rolls another dungeon’s exclusive, at any depth, for any tier', () => {
    for (const seed of SEEDS.slice(0, 100)) {
      for (let depth = 1; depth <= 25; depth++) {
        for (const tier of [1, 2, 3]) {
          const key = `s${seed}`;
          const old = rollExclusive({ seed, dungeon: OLD, depth, bossFloors: [4, 8, 12], claimed: [], key }, tier);
          if (old !== undefined) expect(old.dungeon).toBe(OLD);
          const under = rollExclusive({ seed, dungeon: UNDER, depth, bossFloors: BOSS_FLOORS, claimed: [], key }, tier);
          if (under !== undefined) expect(under.dungeon).toBe(UNDER);
        }
      }
    }
    expect(rollExclusive({ seed: 1, dungeon: 'dungeon.third', depth: 9, bossFloors: [], claimed: [], legendaries: true, key: 'a' }, 3)).toBeUndefined();
  });

  it('is claimed once: a def already carried on the floor is never rolled again', () => {
    const def = underfoldDefs.find((d) => d.id === 'artifact.sapdrawn') as ArtifactDef;
    const seed = seedWithDropFloor(def, 13);
    const k = hitKey(seed, def, 13, 3) as number;
    const site = { seed, dungeon: UNDER, depth: 13, bossFloors: BOSS_FLOORS, claimed: [def.id], key: `k${k}` };
    expect(rollExclusive(site, 3)?.id).not.toBe(def.id);
    // Two monsters on the drop floor: the second sees the first's carry through the hook's `claimed` list and carries none.
    const first = rollEliteCarries(3, false, Rng.seeded(1, 'a'), { seed, depth: 13, claimed: [], exclusive: { dungeon: UNDER, bossFloors: BOSS_FLOORS, legendaries: true, key: `k${k}` } });
    expect(first.some((i) => i.artifact === def.id)).toBe(true);
    const second = rollEliteCarries(3, false, Rng.seeded(1, 'a'), { seed, depth: 13, claimed: [def.id], exclusive: { dungeon: UNDER, bossFloors: BOSS_FLOORS, legendaries: true, key: `k${k}` } });
    expect(second.some((i) => i.artifact === def.id)).toBe(false);
  });

  it('replaces the monster’s gear and moves no main-stream draw', () => {
    const def = underfoldDefs.find((d) => d.id === 'artifact.oathless') as ArtifactDef;
    const seed = seedWithDropFloor(def, 19);
    const k = hitKey(seed, def, 19, 3) as number;
    const base = { seed, depth: 19, artifacts: true };
    const a = rollEliteCarries(3, false, Rng.seeded(7, 'm'), base);
    const rngA = Rng.seeded(7, 'm');
    rollEliteCarries(3, false, rngA, base);
    const rngB = Rng.seeded(7, 'm');
    const b = rollEliteCarries(3, false, rngB, { ...base, exclusive: { dungeon: UNDER, bossFloors: BOSS_FLOORS, legendaries: true, key: `k${k}` } });
    expect(rngB.int(0, 1 << 30)).toBe(rngA.int(0, 1 << 30));
    expect(b.filter((i) => i.artifact === def.id)).toHaveLength(1);
    expect(b).toHaveLength(a.length);
  });

  it('replaces standard boss gear with an exclusive lacking fixed affixes or +2 enchantment (ETH-341)', () => {
    const def = oldDefs.find((d) => d.id === 'artifact.shiftbell') as ArtifactDef;
    const oldBossFloors = [4, 8, 12];
    const seed = seedWithDropFloor(def, 4, oldBossFloors);
    const k = hitKey(seed, def, 4, 3, oldBossFloors) as number;
    expect(k).toBeDefined();
    // Pick a main-stream seed where the boss rolls ordinary gear (not a shared artifact).
    let plainSeed = 0;
    for (let s = 1; s <= 100; s++) {
      const rolled = rollEliteCarries(3, false, Rng.seeded(s, 'boss-plain'), { seed, depth: 4, artifacts: true });
      if (rolled.length === 2 && rolled[0]?.artifact === undefined) {
        plainSeed = s;
        break;
      }
    }
    expect(plainSeed).toBeGreaterThan(0);
    const base = { seed, depth: 4, artifacts: true };
    const without = rollEliteCarries(3, false, Rng.seeded(plainSeed, 'boss-plain'), base);
    expect(without[0]?.artifact).toBeUndefined();
    expect(without[0]?.affixes).toHaveLength(2);
    expect(without[0]?.enchant ?? 0).toBeGreaterThanOrEqual(2);
    const withEx = rollEliteCarries(3, false, Rng.seeded(plainSeed, 'boss-plain'), {
      ...base,
      exclusive: { dungeon: OLD, bossFloors: oldBossFloors, key: `k${k}` },
    });
    expect(withEx).toHaveLength(2);
    expect(withEx[0]?.artifact).toBe(def.id);
    expect(withEx[0]?.identified).toBe(false);
    expect(withEx[0]?.affixes).toBeUndefined();
    expect(withEx[0]?.enchant).toBeUndefined();
    expect(withEx[1]).toEqual(without[1]);
  });

  it('lets a tier-one elite carry an exclusive even when its ordinary carry roll misses (ETH-341)', () => {
    const def = oldDefs.find((d) => d.id === 'artifact.shiftbell') as ArtifactDef;
    const oldBossFloors = [4, 8, 12];
    const seed = seedWithDropFloor(def, 4, oldBossFloors);
    const k = hitKey(seed, def, 4, 1, oldBossFloors) as number;
    expect(k).toBeDefined();
    // Pick a main-stream seed where the tier-one ordinary carry roll (50%) misses.
    let missSeed = 0;
    for (let s = 1; s <= 100; s++) {
      if (rollEliteCarries(1, false, Rng.seeded(s, 't1-miss'), { seed, depth: 4 }).length === 0) {
        missSeed = s;
        break;
      }
    }
    expect(missSeed).toBeGreaterThan(0);
    const withEx = rollEliteCarries(1, false, Rng.seeded(missSeed, 't1-miss'), {
      seed,
      depth: 4,
      exclusive: { dungeon: OLD, bossFloors: oldBossFloors, key: `k${k}` },
    });
    expect(withEx).toHaveLength(1);
    expect(withEx[0]?.artifact).toBe(def.id);
    expect(withEx[0]?.identified).toBe(false);
    expect(withEx[0]?.affixes).toBeUndefined();
    expect(withEx[0]?.enchant).toBeUndefined();
  });

  it('is rolled by no return-trip wave, whatever floor and depth', () => {
    let waves = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const state = createRun({ party: [HERO] }, seed);
      const depth = Object.keys(state.dungeon.nodes).length;
      for (let d = 2; d <= Math.min(depth, 9); d++) {
        const id = `d${d}`;
        ensureFloor(state, id);
        const arrival = stairsOn(state, id, 'up')?.pos ?? { x: 1, y: 1 };
        const before = new Set(getFloor(state, id).entities);
        respawnFloor(state, id, arrival, 1, { templateChance: 1, min: 6, max: 6 });
        surgeFloor(state, id, arrival, 2, { templateChance: 1 });
        for (const eid of getFloor(state, id).entities) {
          if (before.has(eid)) continue;
          const e = getEntity(state, eid) as ActorEntity;
          waves++;
          expect((e.monster?.overlay?.carries ?? []).filter((i) => i.artifact !== undefined && ARTIFACTS.get(i.artifact).dungeon !== undefined)).toEqual([]);
        }
      }
    }
    expect(waves).toBeGreaterThan(0);
  });
});

/** Every exclusive carried by a monster in `state`, with the floor depth it stands on. */
function carriedExclusives(state: RunState): { def: ArtifactDef; depth: number; boss: boolean }[] {
  const out: { def: ArtifactDef; depth: number; boss: boolean }[] = [];
  for (const e of Object.values(state.entities)) {
    if (e.monster === undefined) continue;
    for (const item of e.monster.overlay?.carries ?? []) {
      if (item.artifact === undefined || ARTIFACTS.get(item.artifact).dungeon === undefined) continue;
      out.push({ def: ARTIFACTS.get(item.artifact), depth: getFloor(state, e.floor).depth, boss: e.monster.overlay?.lootTier === 3 });
    }
  }
  return out;
}

function buildFloors(dungeonId: string, seed: number, floors: readonly number[], order: 'down' | 'up' = 'down'): RunState {
  const state = createRun({ party: [HERO], eliteBonus: 0.3, dungeonId }, seed);
  const ids = floors.map((d) => `d${d}`).filter((id) => state.dungeon.nodes[id] !== undefined);
  for (const id of order === 'down' ? ids : [...ids].reverse()) ensureFloor(state, id);
  return state;
}

describe('in real runs', () => {
  it('the Old Delve’s carriers hold only Old Delve exclusives, on the drop floor, at most once per run, in any build order', () => {
    let found = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const floors = Array.from({ length: 9 }, (_, i) => i + 1);
      const down = buildFloors(OLD, seed, floors);
      const found1 = carriedExclusives(down);
      const up = buildFloors(OLD, seed, floors, 'up');
      expect(carriedExclusives(up).map((c) => [c.def.id, c.depth]).sort()).toEqual(found1.map((c) => [c.def.id, c.depth]).sort());
      const ids = found1.map((c) => c.def.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const c of found1) {
        found++;
        expect(c.def.dungeon).toBe(OLD);
        expect(c.depth).toBeGreaterThanOrEqual(c.def.minDepth);
        expect(c.depth).toBe(exclusiveDropFloor(seed, c.def, miniBossFloors(down)));
      }
    }
    expect(found).toBeGreaterThan(0);
  }, 180_000);

  it('the Underfold’s carriers hold only Underfold exclusives at or below their gate', () => {
    let found = 0;
    for (let seed = 1; seed <= 12 && found < 3; seed++) {
      const state = buildFloors(UNDER, seed, Array.from({ length: 12 }, (_, i) => i + 1));
      for (const c of carriedExclusives(state)) {
        found++;
        expect(c.def.dungeon).toBe(UNDER);
        expect(c.depth).toBeGreaterThanOrEqual(c.def.minDepth);
        expect(c.depth).toBe(exclusiveDropFloor(seed, c.def, miniBossFloors(state)));
        // Carried unidentified, like all gear.
        const item = Object.values(state.entities)
          .flatMap((e) => e.monster?.overlay?.carries ?? [])
          .find((i) => i.artifact === c.def.id);
        expect(item?.identified).toBe(false);
      }
    }
    expect(found).toBeGreaterThan(0);
  }, 240_000);
});

describe('the deep tiers in real runs', () => {
  // Build only the drop floor (floors are built lazily, in any order), so the hooks run end to end at 13+ and 19+ quickly.
  const tiers: [number, string[]][] = [
    [13, ['artifact.saltcut', 'artifact.rootbound_cuirass', 'artifact.sapdrawn']],
    [19, ['artifact.tidewrights_crown', 'artifact.oathless', 'artifact.hushcord']],
  ];
  for (const [gate, ids] of tiers) {
    it(`a carrier at floor ${gate}+ is built by the hooks on the drop floor`, () => {
      let found = 0;
      for (let seed = 1; seed <= 400 && found === 0; seed++) {
        const probe = createRun({ party: [HERO], dungeonId: UNDER }, seed);
        const bosses = miniBossFloors(probe);
        const def = ids.map((id) => ARTIFACTS.get(id)).find((d) => exclusiveDropFloor(seed, d, bosses) >= gate);
        if (def === undefined) continue;
        const floor = exclusiveDropFloor(seed, def, bosses);
        if (probe.dungeon.nodes[`d${floor}`] === undefined) continue;
        const state = buildFloors(UNDER, seed, [floor]);
        for (const c of carriedExclusives(state)) {
          found++;
          expect(c.def.dungeon).toBe(UNDER);
          expect(c.depth).toBeGreaterThanOrEqual(gate);
          expect(c.depth).toBe(exclusiveDropFloor(seed, c.def, bosses));
        }
      }
      expect(found).toBeGreaterThan(0);
    }, 180_000);
  }
});

describe('a rare unique’s drop', () => {
  it('may not be a dungeon-exclusive artifact', () => {
    const ethan = MONSTERS.get('monster.ethan');
    const bad = { ...ethan, rare: { ...(ethan.rare as object), drop: 'artifact.shiftbell' } } as typeof ethan;
    expect(rareDropProblems(bad).join()).toMatch(/exclusive to dungeon\.old_delve/);
    expect(rareDropProblems(ethan)).toEqual([]);
  });
});

describe('Codex text and secrecy', () => {
  it('names the dungeon and the first floor, never the window’s end or the dungeon’s depth', () => {
    for (const def of [...oldDefs, ...underfoldDefs]) {
      const fields = (artifactRenderer.fields?.(def) as readonly { label: string; value: string }[] | undefined) ?? [];
      const found = fields.find((f) => f.label === 'Found');
      const home = def.dungeon === OLD ? DUNGEON_OLD_DELVE : DUNGEON_UNDERFOLD;
      const closed = (def.maxDepth as number) < home.depth.min;
      expect(found?.value, def.id).toContain(closed ? `floors ${def.minDepth} to ${def.maxDepth}` : `floor ${def.minDepth} or deeper`);
      expect(found?.value, def.id).toContain(def.dungeon === OLD ? 'The Old Delve' : 'The Underfold');
      const text = JSON.stringify(fields);
      // A window's end is shown only when it lies above the shallowest bottom floor: it can never equal or pass it.
      for (const m of text.matchAll(/to (\d+)/g)) expect(Number(m[1]), def.id).toBeLessThan(home.depth.min);
      expect(def.hint ?? '', def.id).not.toMatch(/\d/);
      expect(def.hint ?? '', def.id).not.toMatch(/floor|depth|deep/i);
    }
  });

  it('builds unidentified instances of an ordinary base item, named only once identified', () => {
    const state = createRun({ party: [HERO], dungeonId: UNDER }, 1);
    const actor = getEntity(state, state.party[0] as number) as ActorEntity;
    for (const def of [...oldDefs, ...underfoldDefs]) {
      const item = makeArtifact(def);
      expect(item.identified).toBe(false);
      expect(item.def).toBe(def.base);
      const plain = itemName(state, { def: def.base, qty: 1, identified: false }, actor);
      expect(itemName(state, item, actor)).toBe(plain);
      expect(itemName(state, item, actor)).not.toBe(def.name);
      identifyInstance(state, item);
      expect(itemName(state, item, actor)).toBe(def.name);
    }
  });
});
