/**
 * Helpers on their way to a resting ally (ETH-374): in a one-tile corridor, one that would swap places
 * with another queues behind it instead, or the two trade places for as long as the rest lasts.
 */
import { describe, expect, it } from 'vitest';
import type { Pos } from '../../src/core';
import {
  aiPathGrid,
  buildGoalMap,
  checkInvariants,
  createRun,
  defineRuleAction,
  deserialize,
  followMap,
  getEntity,
  getFloor,
  getMemory,
  RULE_ACTIONS,
  serialize,
  step,
} from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

RULE_ACTIONS.register(
  defineRuleAction<Pos>({
    id: 'act.test_errand_to',
    name: 'Walk to',
    description: 'Walk to the tile given as params.',
    parse: (raw) => {
      const p = raw as Partial<Pos> | undefined;
      return typeof p?.x === 'number' && typeof p.y === 'number' ? { x: p.x, y: p.y } : 'Not a tile';
    },
    resolve: (ctx, goal) => {
      const paths = aiPathGrid(ctx);
      return followMap(ctx, paths, buildGoalMap(paths, [goal]), `walking to (${goal.x}, ${goal.y})`);
    },
    describe: (goal) => `walk to (${goal.x}, ${goal.y})`,
  }),
);

const NAMES = ['Mira', 'Brannoc', 'Isolde', 'Corvin'];
const W = 24;
const wall = '#'.repeat(W);
// A one-tile corridor, the party at its west end.
const CORRIDOR = [wall, `#@${'.'.repeat(W - 3)}#`, wall];

/** A hurt ally resting at the west end of the corridor, and one helper at each of `xs`. */
function setup(xs: readonly number[]): { state: RunState; resting: AiActor; helpers: AiActor[] } {
  const party = NAMES.slice(0, xs.length + 1).map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' }));
  const floorText = [wall, `#${'@'.repeat(party.length)}${'.'.repeat(W - party.length - 2)}#`, CORRIDOR[2] as string];
  const state = createRun(
    { party, tactics: { stance: 'tactic.steady', formation: 'tactic.stick_together' }, floorText, depth: 1, monsters: false },
    1,
  );
  const [resting, ...helpers] = state.party.map((id: EntityId) => getEntity(state, id) as AiActor) as [AiActor, ...AiActor[]];
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  resting.pos = { x: 1, y: 1 };
  helpers.forEach((h, i) => (h.pos = { x: xs[i] as number, y: 1 }));
  resting.actor.hp = Math.round(resting.actor.hp * 0.3);
  resting.ai.memory.fleeCycle = { episodes: 3, last: 0, pos: { ...resting.pos }, restUntil: 400, rests: 1 };
  return { state, resting, helpers };
}

function run(state: RunState, steps: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < steps; i++) events.push(...step(state, []));
  return events;
}

const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

describe('helpers queueing for a resting ally (ETH-374)', () => {
  it.each([[[9, 10]], [[9, 10, 11]]])('helpers at x = %j settle instead of trading places', (xs) => {
    const { state, resting, helpers } = setup(xs);
    const events = run(state, 60);
    expect(resting.ai.memory.intent?.action).toBe('act.rest');
    expect(ofType(events, 'swapped')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'actionFailed')).toEqual([]);
    // The front one walks up to within the close distance (3); the rest close up behind it.
    expect(helpers.map((h) => h.pos.x)).toEqual(xs.map((_, i) => 4 + i));
    for (const [i, h] of helpers.entries()) expect(h.ai.memory.intent?.action, NAMES[i + 1]).toBe('act.wait_for_ally');
    const [front, behind] = helpers as [AiActor, AiActor];
    expect(behind.ai.memory.waitingFor).toBe(front.id);
    expect(behind.ai.memory.intent?.detail).toContain('who is resting');
    expect(behind.ai.memory.intent?.detail).toContain('; queueing behind Brannoc');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('lets a member with somewhere else to go past a queueing helper', () => {
    const { state, helpers } = setup([4, 5, 2]);
    const [, behind, passer] = helpers as [AiActor, AiActor, AiActor];
    // The third starts between the resting ally and the queue, heading east through it.
    passer.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.test_errand_to', params: { x: 20, y: 1 } }, enabled: true }];
    delete passer.ai.tactics;
    const events = run(state, 60);
    expect(passer.pos).toEqual({ x: 20, y: 1 });
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'ruleFired').some((e) => e.actor === behind.id && e.detail.includes('queueing behind'))).toBe(true);
    // Only the one passing swaps, once with each, and the two it passed stay by the resting ally.
    expect(ofType(events, 'swapped').map((e) => e.actor)).toEqual([passer.id, passer.id]);
    expect(helpers.slice(0, 2).map((h) => h.pos.x).sort()).toEqual([3, 4]);
  });

  it('carries on identically after a save and load mid-queue', () => {
    const { state } = setup([9, 10, 11]);
    run(state, 8);
    const copy = deserialize(serialize(state));
    const after = run(state, 30);
    expect(run(copy, 30)).toEqual(after);
    expect(ofType(after, 'swapped')).toEqual([]);
    expect(serialize(copy)).toEqual(serialize(state));
  });
});
