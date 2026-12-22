/**
 * How deep a monster's find rolls (ETH-357): Deep Surge and Stalker's Ledger reach deeper than the
 * monster's floor, but never past the dungeon's last possible floor, so the Old Delve drops none of
 * the Underfold's gear.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '../../src/core';
import { DUNGEON_OLD_DELVE, DUNGEON_UNDERFOLD, ITEMS, MONSTERS, OMEN_DEEP_SURGE, OMEN_STALKERS_LEDGER } from '../../src/content';
import type { OmenSelection } from '../../src/content';
import { checkInvariants, createRun, ensureFloor, getEntity, getFloor, moveEntity, rollEliteCarries, stairsOn, surgeFloor } from '../../src/sim';
import type { RunState } from '../../src/sim';
import { monsterRiskOverlay } from '../../src/sim/combat/risk';
import type { RiskPlacement } from '../../src/sim/combat/risk';
import type { ItemInstance } from '../../src/sim/items/instance';
import { lootTable, pickLootDef, rollItemProperties } from '../../src/sim/items/loot';
import { STALKER_RANKS, SURGE_RANKS } from '../../src/sim/stats/omenEffects';

const HERO = { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' };
const SEEDS = Array.from({ length: 1500 }, (_, i) => i + 1);
const OLD_DELVE_FLOORS = [9, 10, 11, 12];
const RANKS = [1, 2, 3];
/** A variant monster, as Stalker's Ledger needs for a find. */
const VARIANT = { templates: ['template.armed'] };
const surgeRank = (rank: number) => SURGE_RANKS[rank - 1] as (typeof SURGE_RANKS)[number];

const run = (dungeonId: string, omens: OmenSelection[], depth?: number): RunState =>
  createRun({ party: [HERO], dungeonId, omens, ...(depth === undefined ? {} : { depth }) }, 1);

/** What one monster placed at `depth` carries from the Omens in `state`. */
function carried(state: RunState, rng: Rng, depth: number, placement: RiskPlacement): ItemInstance[] {
  const def = MONSTERS.all()[0];
  if (def === undefined) throw new Error('no monsters');
  return [...(monsterRiskOverlay(state, def, placement === 'floor' ? VARIANT : undefined, rng, depth, placement)?.carries ?? [])];
}

const finds = (state: RunState, depth: number, placement: RiskPlacement): ItemInstance[] =>
  SEEDS.flatMap((seed) => carried(state, Rng.seeded(seed, 'find'), depth, placement));

/** The items that could not have been found in the Old Delve: a deep base, or an enchantment past +3. */
const tooDeep = (items: readonly ItemInstance[]): ItemInstance[] =>
  items.filter((i) => (ITEMS.get(i.def).loot?.minDepth ?? 1) >= 14 || (i.enchant ?? 0) > 3);

/** What a find was before the cap for the same rng: the carry roll, then an item from the table at `rollDepth`. */
function rolledAt(rng: Rng, carry: number, rollDepth: number): ItemInstance[] {
  if (!rng.chance(carry)) return [];
  const table = lootTable(rollDepth).filter((d) => !['gold', 'junk', 'relic', 'reagent'].includes(d.category));
  const def = pickLootDef(table, rng);
  return [{ def: def.id, qty: 1, ...rollItemProperties(def, rollDepth, rng) }];
}

/** Checks that finds at `depth` are exactly those rolled at `rollDepth`, drawing the same from the stream. */
function expectRolledAt(state: RunState, depth: number, placement: RiskPlacement, carry: number, rollDepth: number): void {
  for (const seed of SEEDS.slice(0, 300)) {
    const actual = Rng.seeded(seed, 'find');
    const expected = Rng.seeded(seed, 'find');
    // Stalker's Ledger and Deep Surge each make their carry roll before the item, on the same stream.
    expect(carried(state, actual, depth, placement)).toEqual(rolledAt(expected, carry, rollDepth));
    expect(actual.float()).toBe(expected.float());
  }
}

describe('Old Delve finds stay inside the Old Delve', () => {
  it.each(RANKS)('Deep Surge rank %i on floors 9 to 12', (rank) => {
    const state = run(DUNGEON_OLD_DELVE.id, [{ id: OMEN_DEEP_SURGE.id, rank }]);
    for (const depth of OLD_DELVE_FLOORS) {
      const items = finds(state, depth, 'surge');
      expect(items.length).toBeGreaterThan(200);
      expect(tooDeep(items), `floor ${depth}`).toEqual([]);
      expect(items.filter((i) => i.affixes !== undefined)).toEqual([]);
    }
  });

  it.each(RANKS)("Stalker's Ledger rank %i on floors 9 to 12", (rank) => {
    const state = run(DUNGEON_OLD_DELVE.id, [{ id: OMEN_STALKERS_LEDGER.id, rank }]);
    for (const depth of OLD_DELVE_FLOORS) {
      const items = finds(state, depth, 'floor');
      expect(items.length).toBeGreaterThan(50);
      expect(tooDeep(items), `floor ${depth}`).toEqual([]);
      expect(items.filter((i) => i.affixes !== undefined)).toEqual([]);
    }
  });

  it('elite and mini-boss loot on floor 12', () => {
    for (const tier of [1, 2, 3]) {
      const items = SEEDS.flatMap((seed) => rollEliteCarries(tier, true, Rng.seeded(seed, 'elite'), { seed, depth: 12 }));
      expect(items.length).toBeGreaterThan(SEEDS.length);
      expect(tooDeep(items), `tier ${tier}`).toEqual([]);
    }
  });

  it('a real return-trip surge at Deep Surge rank 3 on a deep floor', () => {
    const items: ItemInstance[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const state = createRun({ party: [HERO], depth: 12, omens: [{ id: OMEN_DEEP_SURGE.id, rank: 3 }] }, seed);
      ensureFloor(state, 'd11');
      // The party is put straight on floor 11, so mark it reached as walking down would.
      state.domains.floors.arrived['d11'] = state.turn;
      state.domains.floors.deepest = 11;
      const arrival = stairsOn(state, 'd11', 'down')?.pos;
      if (arrival === undefined) throw new Error('expected stairs down on d11');
      moveEntity(state, state.party[0] as number, 'd11', arrival);
      const before = new Set(getFloor(state, 'd11').entities);
      surgeFloor(state, 'd11', arrival, 1);
      for (const id of getFloor(state, 'd11').entities) {
        if (!before.has(id)) items.push(...(getEntity(state, id).monster?.overlay?.carries ?? []));
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(items.length).toBeGreaterThan(100);
    expect(tooDeep(items)).toEqual([]);
  });
});

describe('inside the range a find still rolls deeper', () => {
  it.each([
    [2, 3, 5],
    [10, 3, 12],
    [11, 2, 12],
    [12, 3, 12],
  ])('Deep Surge on Old Delve floor %i at rank %i rolls at depth %i', (depth, rank, rollDepth) => {
    const state = run(DUNGEON_OLD_DELVE.id, [{ id: OMEN_DEEP_SURGE.id, rank }]);
    expectRolledAt(state, depth, 'surge', surgeRank(rank).carry, rollDepth);
  });

  it('caps by the dungeon, not by how deep this run goes', () => {
    const state = run(DUNGEON_OLD_DELVE.id, [{ id: OMEN_DEEP_SURGE.id, rank: 3 }], 9);
    expectRolledAt(state, 9, 'surge', surgeRank(3).carry, 12);
  });
});

describe('Underfold finds are unchanged by the cap', () => {
  it.each([11, 18, 25])('floor %i rolls the full Omen depth, as before', (depth) => {
    for (const rank of RANKS) {
      const surge = run(DUNGEON_UNDERFOLD.id, [{ id: OMEN_DEEP_SURGE.id, rank }]);
      const { carry, findDepth } = surgeRank(rank);
      expectRolledAt(surge, depth, 'surge', carry, depth + findDepth);

      const stalker = run(DUNGEON_UNDERFOLD.id, [{ id: OMEN_STALKERS_LEDGER.id, rank }]);
      const ledger = STALKER_RANKS[rank - 1] as (typeof STALKER_RANKS)[number];
      expectRolledAt(stalker, depth, 'floor', ledger.carry, depth + ledger.findDepth);
    }
  });
});
