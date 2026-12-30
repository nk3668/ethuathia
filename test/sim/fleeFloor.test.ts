import { expect, it } from 'vitest';
import {
  checkInvariants, createRun, deserialize, getEntity, moveEntity, perceiveParty, serialize, spawnMonster, step, waitDecide,
} from '../../src/sim';
import type { AiActor } from '../../src/sim';
import { aiPathGrid } from '../../src/sim/ai/navigate';
import { checkEscort } from '../../src/sim/combat/escort';
import { updateThreatMemory } from '../../src/sim/combat/threat';
import { blockFleeZone } from '../../src/sim/combat/zone';

function setup() {
  const wall = '############';
  const state = createRun({
    party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
    depth: 2, monsters: false, floorTexts: [[wall, '#<.@.>.....#', wall], [wall, '#....<.....#', wall]],
  }, 373);
  const actor = getEntity(state, state.party[0] as number) as AiActor;
  actor.actor.hp = 1;
  actor.ai.memory.fleeCycle = { episodes: 8, last: state.turn, pos: { x: 5, y: 1 }, rests: 2, blocked: { x: 6, y: 1 } };
  moveEntity(state, actor.id, 'd1', { x: 5, y: 1 });
  const descend = () => {
    step(state, [{ type: 'playerAction', actor: actor.id, action: { id: 'stairs', dir: 'down' } }], { decide: waitDecide });
    expect(actor.floor).toBe('d2');
  };
  return { state, actor, descend };
}

it('leaves the blocked area and its rest target behind on descent', () => {
  const { state, actor, descend } = setup();
  const ctx = { state, actor };
  expect(blockFleeZone(ctx, aiPathGrid(ctx))).not.toBeNull();
  const back = deserialize(serialize(state));
  expect(getEntity(back, actor.id).ai?.memory.fleeCycle).toEqual(actor.ai.memory.fleeCycle);
  descend();
  const paths = aiPathGrid(ctx);
  expect(blockFleeZone(ctx, paths)).toBeNull();
  expect(paths.cost[paths.width + 6]).toBeGreaterThan(0);
  expect(actor.ai.memory.fleeCycle).toBeUndefined();
  expect(checkInvariants(state)).toEqual([]);
});

it('starts at one flight even at identical coordinates on another floor', () => {
  const { state, actor, descend } = setup();
  actor.ai.memory.fleeCycle = { episodes: 2, last: state.turn, pos: { ...actor.pos }, rests: 1 };
  descend();
  spawnMonster(state, 'monster.tarn_spitter', actor.floor, { x: 7, y: 1 });
  perceiveParty(state);
  updateThreatMemory(state, actor);
  expect(actor.ai.memory.fleeCycle).toEqual({ episodes: 1, last: state.turn, pos: actor.pos });
});

it.each([true, false])('loads a v78 cycle of unknown origin, active escort %s', (active) => {
  const { state, actor } = setup();
  actor.ai.memory.escort = { floor: actor.floor, failed: 0, ...(active ? { on: true as const } : {}) };
  const back = deserialize(serialize({ ...state, version: 78 }));
  const loaded = getEntity(back, actor.id) as AiActor;
  expect(loaded.ai.memory.fleeCycle).toBeUndefined();
  expect(loaded.ai.memory.escort).toEqual(active ? actor.ai.memory.escort : undefined);
  expect(checkInvariants(back)).toEqual([]);
  expect(blockFleeZone({ state: back, actor: loaded }, aiPathGrid({ state: back, actor: loaded }))).toBeNull();
});

it('keeps a travelling escort through a save and ends it when separated', () => {
  const { state, actor, descend } = setup();
  actor.ai.memory.escort = { floor: 'd1', failed: 1, on: true };
  descend();
  state.domains.run.leaving = { turn: state.turn, reason: 'ordered', by: null, announced: false };
  const back = deserialize(serialize(state));
  const loaded = getEntity(back, actor.id) as AiActor;
  expect(loaded.ai.memory.escort).toEqual({ floor: 'd2', failed: 0, on: true });
  expect(checkInvariants(back)).toEqual([]);
  checkEscort({ state: back, actor: loaded });
  expect(loaded.ai.memory.escort).toBeUndefined();
});
