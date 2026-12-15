import { describe, expect, it } from 'vitest';
import { CONTRACT_RECOVER_RELIC, defineDungeon, DUNGEON_OLD_DELVE, FLOOR_TYPES, ITEM_EMBER_RELIQUARY } from '../../src/content';
import { Grid } from '../../src/core';
import type { Pos } from '../../src/core';
import {
  checkInvariants,
  createRun,
  deserialize,
  getEntity,
  getFloor,
  moveEntity,
  serialize,
  stairsOn,
  stateHash,
  step,
  Terrain,
  waitDecide,
} from '../../src/sim';
import type { ActionRequest, ActorEntity, EntityId, RunState, SimEvent } from '../../src/sim';
import { alertMonsterOnDamage } from '../../src/sim/combat/groupAi';
import { builtCavePockets } from '../../src/sim/gen/cave';
import { inRoom } from '../../src/sim/gen/roomGeometry';
import { rectTiles } from '../../src/sim/gen/types';
import { buildGoalMap, STEP_COST, UNREACHABLE } from '../../src/sim/goalMap';

const HERO = { name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' };
const CONFIGS = [
  { floorType: 'floor.caves', cap: 1300 },
  { floorType: 'floor.caves_vast', cap: 2400 },
] as const;
const cases = CONFIGS.map(({ floorType, cap }) => {
  const dungeon = defineDungeon({
    ...DUNGEON_OLD_DELVE,
    id: `dungeon.test_${floorType.slice('floor.'.length)}`,
    depth: { min: 2, max: 2 },
    floorType,
    danger: { start: 7, perFloor: 1 },
    strata: undefined,
  });
  return { floorType, dungeonId: dungeon.id, cap };
});

const hero = (state: RunState) => getEntity(state, state.party[0] as EntityId) as ActorEntity;
const by = (state: RunState, action: ActionRequest) => step(state, [{ type: 'playerAction', actor: hero(state).id, action }], { decide: waitDecide });
const distance = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const useStairs = (state: RunState, dir: 'up' | 'down') => {
  const actor = hero(state);
  const stairs = stairsOn(state, actor.floor, dir);
  if (stairs === undefined) throw new Error(`Missing ${dir} stairs on ${actor.floor}`);
  moveEntity(state, actor.id, actor.floor, stairs.pos);
  return by(state, { id: 'stairs', dir });
};

describe.each(cases)('$floorType in play', ({ floorType, dungeonId, cap }) => {
  it('lets the baseline explore, recover the relic, and make it back out with no stuck events', () => {
    const state = createRun({ party: [HERO], dungeonId, contracts: [CONTRACT_RECOVER_RELIC.id], floorTurnCap: cap, monsters: false }, 5);
    const events: SimEvent[] = [];
    for (let i = 0; i < 3 * cap && state.domains.run.end === null; i++) events.push(...step(state, []));

    expect(events.filter((e) => e.type === 'tookStairs').map(({ from, to }) => [from, to])).toEqual([
      ['d1', 'd2'],
      ['d2', 'd1'],
    ]);
    expect(events.some((e) => e.type === 'contractCompleted')).toBe(true);
    expect(events.some((e) => e.type === 'stuck')).toBe(false);
    expect(state.domains.run.end?.outcome).toBe('victory');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('alerts generated packmates together and preserves their tether state in saves', () => {
    const state = createRun({ party: [HERO], dungeonId }, 5);
    const members = getFloor(state, 'd1').entities.map((id) => getEntity(state, id)).filter((e) => e.monster?.homeRoom !== undefined);
    const guards = members.find((m) => members.some((other) => m.id !== other.id && m.monster?.groupId === other.monster?.groupId));
    if (guards === undefined) throw new Error('seeded squad required');
    const group = members.filter((m) => m.monster?.groupId === guards.monster?.groupId);
    const target = hero(state);
    alertMonsterOnDamage(state, guards as ActorEntity, target);
    const reloaded = deserialize(serialize(state));
    for (const member of group) {
      expect(member.monster?.alert?.pos).toEqual(target.pos);
      expect(getEntity(reloaded, member.id).monster).toEqual(member.monster);
    }
    expect(stateHash(reloaded)).toBe(stateHash(state));
    expect(checkInvariants(reloaded)).toEqual([]);
  });

  it('spawns a deterministic return wave in safe pockets and on reachable patrols after reloading', () => {
    const state = createRun({ party: [HERO], dungeonId, contracts: [CONTRACT_RECOVER_RELIC.id], respawn: { min: 6, max: 6 } }, 5);
    const before = new Set(getFloor(state, 'd1').entities);
    useStairs(state, 'down');
    expect(hero(state).floor).toBe('d2');
    const relic = Object.values(state.entities).find((e) => e.item?.def === ITEM_EMBER_RELIQUARY.id);
    if (relic === undefined) throw new Error('missing relic on the bottom floor');
    moveEntity(state, hero(state).id, 'd2', relic.pos);
    expect(by(state, { id: 'pickup', item: relic.id }).some((e) => e.type === 'contractCompleted')).toBe(true);
    const reloaded = deserialize(serialize(state));

    const events = useStairs(state, 'up');
    expect(events.filter((e) => e.type === 'floorRespawned')).toMatchObject([{ floor: 'd1', count: 6, surged: true }]);
    expect(useStairs(reloaded, 'up')).toEqual(events);
    expect(stateHash(reloaded)).toBe(stateHash(state));
    expect(checkInvariants(state)).toEqual([]);

    const terrain = Grid.wrap(getFloor(state, 'd1').terrain);
    const pockets = builtCavePockets(FLOOR_TYPES.get(floorType), terrain) ?? [];
    const arrival = hero(state).pos;
    const excluded = [arrival, stairsOn(state, 'd1', 'up')?.pos, stairsOn(state, 'd1', 'down')?.pos] as Pos[];
    const reachable = buildGoalMap({
      width: terrain.width,
      height: terrain.height,
      cost: Uint16Array.from(terrain.cells, (c) => c === Terrain.Floor ? STEP_COST : 0),
      doorway: new Uint8Array(terrain.cells.length),
    }, [arrival]);
    const wave = getFloor(state, 'd1').entities.filter((id) => !before.has(id)).map((id) => getEntity(state, id));
    const monsters = wave.filter((e) => e.monster !== undefined);
    expect(monsters).toHaveLength(6);
    expect(monsters.some((e) => e.monster?.patrol !== undefined)).toBe(true);
    expect(monsters.some((e) => e.monster?.homeRoom !== undefined)).toBe(true);
    for (const e of monsters) {
      expect(excluded.every((pos) => distance(e.pos, pos) >= 7)).toBe(true);
      expect(reachable.get(e.pos.x, e.pos.y)).not.toBe(UNREACHABLE);
      const room = e.monster?.homeRoom;
      if (room !== undefined) {
        const pocket = pockets.find((p) => inRoom(e.pos, p));
        if (pocket === undefined) throw new Error('missing pocket for surge squad');
        expect(excluded.every((pos) => !inRoom(pos, pocket))).toBe(true);
        expect(rectTiles(room).every((pos) => inRoom(pos, pocket))).toBe(true);
      }
      for (const point of e.monster?.patrol?.waypoints ?? []) {
        expect(excluded.every((pos) => distance(point, pos) > 0)).toBe(true);
        expect(reachable.get(point.x, point.y)).not.toBe(UNREACHABLE);
      }
    }
  });
});
