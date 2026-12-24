/**
 * Mid-depth return surge (ETH-358, "Pursuers from below"): a party that turns back above the bottom of
 * the Underfold meets about 30% Roused locals, and every other group comes from one of the last four
 * floors it reached.
 */
import { describe, expect, it, vi } from 'vitest';
import { CONTRACT_RECOVER_RELIC, DUNGEON_UNDERFOLD, MONSTERS } from '../../src/content';
import { floorIdAt, createRun, ensureFloor, floorDanger, floorEcology, moveEntity, removeEntity, stairsOn, surgeFloor } from '../../src/sim';
import type * as monsterPools from '../../src/sim/combat/monsters';
import { monstersForDanger } from '../../src/sim/combat/monsters';
import { surgeSourceFloors } from '../../src/sim/combat/surgeSource';
import type { Entity, EntityId, FloorId, RunState } from '../../src/sim';

/** Pools at this Danger or above read as empty while set, to reach the no-pursuer paths. */
const pools = vi.hoisted(() => ({ emptyFrom: Infinity }));
vi.mock('../../src/sim/combat/monsters', async (importOriginal) => {
  const original = await importOriginal<typeof monsterPools>();
  return {
    ...original,
    monstersForDanger: (...[danger, ecology]: Parameters<typeof original.monstersForDanger>) =>
      danger >= pools.emptyFrom ? [] : original.monstersForDanger(danger, ecology),
  };
});

const PARTY = ['Ada', 'Mira', 'Bram', 'Ysolde'].map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' }));
const WINDOW = DUNGEON_UNDERFOLD.encounters?.surge?.dangerWindow ?? 0;

function underfold(seed: number): RunState {
  return createRun({ party: PARTY, dungeonId: DUNGEON_UNDERFOLD.id, contracts: [CONTRACT_RECOVER_RELIC.id] }, seed);
}

/** Surges floor `depth` for a party that turned back on floor `deepest`, and returns the pursuers. */
function surge(state: RunState, depth: number, deepest: number): Entity[] {
  const id = `d${depth}` as FloorId;
  ensureFloor(state, id);
  state.domains.floors.deepest = deepest;
  const monsters = () => Object.values(state.entities).filter((e) => e.floor === id && e.monster !== undefined);
  for (const m of monsters()) removeEntity(state, m.id);
  const down = stairsOn(state, id, 'down')?.pos;
  if (down === undefined) throw new Error(`expected stairs down on ${id}`);
  moveEntity(state, state.party[0] as EntityId, id, down);
  expect(surgeFloor(state, id, down, 1, { min: 10, max: 10 })).toBeGreaterThan(0);
  return monsters();
}

const isRoused = (m: Entity) => m.monster?.overlay?.title === 'the Roused';

/** Ids of the monsters floor `from`'s ecology offers at that floor's Danger. */
function offeredBy(state: RunState, from: number): Set<string> {
  return new Set(monstersForDanger(floorDanger(state, from), floorEcology(state, floorIdAt(from))).map((d) => d.id));
}

/** Per group: whether it is Roused, and the source floors that could have sent all its plain members. */
function groupsOf(state: RunState, monsters: readonly Entity[], sources: readonly number[]) {
  const groups = new Map<number, { roused: boolean; floors: number[] }>();
  for (const m of monsters) {
    const groupId = m.monster?.groupId ?? -1;
    const group = groups.get(groupId) ?? { roused: true, floors: [...sources] };
    if (!isRoused(m)) {
      group.roused = false;
      group.floors = group.floors.filter((from) => offeredBy(state, from).has(m.def));
    }
    groups.set(groupId, group);
  }
  return [...groups.values()];
}

/** The reached floors a surge on `depth` may draw from, stated independently of the helper (1 Danger per floor). */
function expectedSources(depth: number, deepest: number): number[] {
  const floors: number[] = [];
  for (let d = Math.max(depth, deepest - WINDOW); d <= deepest; d++) floors.push(d);
  return floors;
}

describe('mid-depth Underfold return surge (ETH-358)', () => {
  it('draws from the last four floors reached, never above the current floor', () => {
    const state = underfold(1);
    expect(surgeSourceFloors(state, 1, 14, WINDOW)).toEqual([11, 12, 13, 14]);
    expect(surgeSourceFloors(state, 13, 14, WINDOW)).toEqual([13, 14]);
    expect(surgeSourceFloors(state, 14, 14, WINDOW)).toEqual([14]);
    expect(surgeSourceFloors(state, 1, 3, WINDOW)).toEqual([1, 2, 3]);
  });

  it('sends each plain group from one reached floor on every floor above 14, with about 30% Roused groups', () => {
    let groups = 0;
    let roused = 0;
    const shallowDefs = new Set<string>();
    for (let seed = 1; seed <= 5; seed++) {
      const state = underfold(seed);
      for (let depth = 13; depth >= 1; depth--) {
        const monsters = surge(state, depth, 14);
        for (const group of groupsOf(state, monsters, expectedSources(depth, 14))) {
          groups++;
          if (group.roused) roused++;
          else expect(group.floors, `seed ${seed} floor ${depth}`).not.toEqual([]);
        }
        if (depth <= 6) for (const m of monsters) if (!isRoused(m)) shallowDefs.add(m.def);
      }
    }
    expect(roused / groups).toBeGreaterThan(0.2);
    expect(roused / groups).toBeLessThan(0.4);
    // Floors 1-6 offer only sablewing swarms at the pursuers' Danger, which is what they used to send.
    expect(shallowDefs.size).toBeGreaterThan(4);
  });

  it.each([6, 20])('follows the same rule when the party turns back on floor %i', (deepest) => {
    let plain = 0;
    for (let seed = 1; seed <= 2; seed++) {
      const state = underfold(seed);
      for (let depth = deepest - 1; depth >= 1; depth -= 3) {
        for (const group of groupsOf(state, surge(state, depth, deepest), expectedSources(depth, deepest))) {
          if (group.roused) continue;
          plain++;
          expect(group.floors, `seed ${seed} floor ${depth}`).not.toEqual([]);
        }
      }
    }
    expect(plain).toBeGreaterThan(0);
  });

  it('spawns the same pursuers for the same seed', () => {
    const run = () => surge(underfold(9), 3, 14).map((m) => ({ def: m.def, pos: m.pos, overlay: m.monster?.overlay }));
    expect(run()).toEqual(run());
  });

  it('still draws from surgeEcology after a full descent', () => {
    const ecology = DUNGEON_UNDERFOLD.encounters?.surge?.surgeEcology;
    const deep = new Set<string>();
    for (let danger = 1; danger <= 40; danger++) for (const d of monstersForDanger(danger, ecology)) deep.add(d.id);
    const state = underfold(4);
    const plain = surge(state, 1, Object.keys(state.dungeon.nodes).length).filter((m) => !isRoused(m));
    expect(plain.length).toBeGreaterThan(0);
    expect(plain.filter((m) => !deep.has(m.def)).map((m) => m.def)).toEqual([]);
  });

  it('passes to another reached floor when the chosen one has nobody at its Danger', () => {
    const state = underfold(2);
    ensureFloor(state, 'd1');
    pools.emptyFrom = floorDanger(state, 12);
    try {
      const plain = surge(state, 1, 14).filter((m) => !isRoused(m));
      pools.emptyFrom = Infinity;
      expect(plain.length).toBeGreaterThan(0);
      expect(plain.filter((m) => !offeredBy(state, 11).has(m.def)).map((m) => m.def)).toEqual([]);
    } finally {
      pools.emptyFrom = Infinity;
    }
  });

  it('sends Roused locals, never plain floor-level monsters, when no reached floor has anyone', () => {
    const state = underfold(3);
    ensureFloor(state, 'd1');
    pools.emptyFrom = floorDanger(state, 11);
    try {
      const monsters = surge(state, 1, 14);
      expect(monsters.filter((m) => !isRoused(m)).map((m) => m.def)).toEqual([]);
      expect(monsters.every((m) => MONSTERS.get(m.def).danger.min <= floorDanger(state, 1))).toBe(true);
    } finally {
      pools.emptyFrom = Infinity;
    }
  });
});
