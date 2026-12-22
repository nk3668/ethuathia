import { describe, expect, it } from 'vitest';
import {
  BASELINE_RULES, checkInvariants, chooseRule, createRun, deserialize, explored, getEntity, moveEntity, perceiveParty, ruleDecide,
  serialize, spawnMonster, stateHash, step, STUCK_TURNS,
} from '../../src/sim';
import type { AiActor, DroppedGoal, Intent, RunState, SimEventBody } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const HERO = { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' };
const CORRIDOR = ['##############################', '#@...........................#', '##############################'];

function heroOf(state: RunState): AiActor {
  return getEntity(state, state.party[0] as number) as AiActor;
}

function setup(): RunState {
  const state = createRun({ party: [HERO], depth: 1, floorTexts: [CORRIDOR], monsters: false }, 11);
  perceiveParty(state);
  return state;
}

function drop(state: RunState, index: number, action: string): DroppedGoal {
  const hero = heroOf(state);
  return { rule: { set: 'baseline', index }, action, floor: hero.floor, pos: { ...hero.pos }, since: state.turn, until: state.turn + 20, backedOff: true };
}

function intent(index: number, action: string): Intent {
  return { rule: { set: 'baseline', index }, action, detail: 'Remembered goal', goal: { x: 20, y: 1 } };
}

function load(state: RunState): RunState {
  return deserialize(serialize(state));
}

describe('ETH-334 saved baseline references', () => {
  // Historical indices from #280 and #283 merge parents, including the extra Rally row at each length. The current indices count ETH-370's three rows.
  it.each([
    [10, 'act.back_off', 10],
    [12, 'act.leave_zone', 13],
    [42, 'act.explore', 47],
    [43, 'act.explore', 47],
    [27, 'act.gather', 32],
    [28, 'act.gather', 32],
    [49, 'act.rally', 54],
    [50, 'act.rally', 54],
  ] as const)('restores historical row %i %s to %i', (oldIndex, action, currentIndex) => {
    const state = setup();
    const memory = heroOf(state).ai.memory;
    memory.dropped = drop(state, oldIndex, action);
    memory.intent = intent(oldIndex, action);
    memory.still = 4;
    memory.waited = 3;
    const back = load(state);
    const restored = heroOf(back).ai.memory;
    expect(restored.dropped).toEqual({ ...memory.dropped, rule: { set: 'baseline', index: currentIndex } });
    expect(restored.intent).toEqual({ ...memory.intent, rule: { set: 'baseline', index: currentIndex } });
    expect(restored.still).toBe(4);
    expect(restored.waited).toBe(3);
    expect(checkInvariants(back)).toEqual([]);
    expect(stateHash(load(state))).toBe(stateHash(back));
  });

  it.each([42, 43])('suppresses historical exploration at index %i until the original expiry', (index) => {
    const state = setup();
    expect(chooseRule({ state, actor: heroOf(state) })?.action).toBe('act.explore');
    heroOf(state).ai.memory.dropped = drop(state, index, 'act.explore');
    const back = load(state);
    const actor = heroOf(back);
    expect(chooseRule({ state: back, actor })?.action).not.toBe('act.explore');
    back.turn = 20;
    expect(chooseRule({ state: back, actor })?.action).toBe('act.explore');
  });

  it('does not suppress fleeing when an old leave-zone drop used the current flee index', () => {
    const state = setup();
    const hero = heroOf(state);
    moveEntity(state, hero.id, hero.floor, { x: 5, y: 1 });
    spawnMonster(state, 'monster.gloam_rat', hero.floor, { x: 7, y: 1 });
    hero.actor.hp = 1;
    perceiveParty(state);
    expect(chooseRule({ state, actor: hero })?.action).toBe('act.flee');
    hero.ai.memory.dropped = drop(state, 12, 'act.leave_zone');
    const back = load(state);
    expect(chooseRule({ state: back, actor: heroOf(back) })?.action).toBe('act.flee');
  });

  it('drops the recovered prior intent when progress reaches the stuck threshold', () => {
    const state = setup();
    const hero = heroOf(state);
    const memory = hero.ai.memory;
    memory.intent = intent(42, 'act.explore');
    memory.still = STUCK_TURNS - 1;
    memory.last = { pos: { ...hero.pos }, floor: hero.floor, seen: explored(state, hero.floor).seen, party: `${hero.floor}:${hero.pos.x},${hero.pos.y}` };
    const back = load(state);
    const actor = heroOf(back);
    const events: SimEventBody[] = [];
    ruleDecide({ state: back, actor, emit: (event) => events.push(event) });
    expect(events).toContainEqual(expect.objectContaining({ type: 'stuck', action: 'act.explore', rule: { set: 'baseline', index: 47 } }));
    expect(actor.ai.memory.dropped).toMatchObject({ action: 'act.explore', rule: { set: 'baseline', index: 47 } });
  });

  it('clears unresolved and ambiguous references independently', () => {
    const state = setup();
    const memory = heroOf(state).ai.memory;
    memory.dropped = drop(state, 33, 'act.rest'); // recovering or boxed-in rest, depending on old layout
    memory.intent = intent(999, 'act.removed');
    memory.still = 9;
    memory.waited = 12;
    memory.waitingFor = 99;
    memory.last = { pos: { x: 1, y: 1 }, floor: 'd1', seen: 3, party: 'd1:1,1' };
    expect(checkInvariants(state)).toEqual(expect.arrayContaining([expect.stringContaining('mismatched baseline reference')]));
    const restored = heroOf(load(state)).ai.memory;
    expect(restored).toMatchObject({ dropped: null, intent: null, still: 0, waited: 0, waitingFor: null, last: memory.last });
    memory.intent = intent(10, 'act.back_off');
    expect(heroOf(load(state)).ai.memory.intent).toEqual(memory.intent);
    expect(heroOf(load(state)).ai.memory.still).toBe(9);
  });

  it('keeps every current indexed pair byte-identical, even duplicate actions and Rally', () => {
    const state = setup();
    const memory = heroOf(state).ai.memory;
    const actions = [...BASELINE_RULES.map((rule) => rule.action.id), 'act.rally'];
    for (const [index, action] of actions.entries()) {
      memory.dropped = drop(state, index, action);
      memory.intent = intent(index, action);
      expect(serialize(load(state))).toBe(serialize(state));
    }
    memory.dropped = drop(state, 47, 'act.explore');
    memory.intent = intent(47, 'act.explore');
    const back = load(state);
    for (let i = 0; i < 30; i++) {
      expect(step(back, [])).toEqual(step(state, []));
      expect(stateHash(back)).toBe(stateHash(state));
    }
  });

  it('preserves player, own, status and monster references', () => {
    const state = setup();
    const memory = heroOf(state).ai.memory;
    const monster = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 5, y: 1 }) as AiActor;
    monster.ai.memory.intent = intent(12, 'act.leave_zone');
    for (const set of ['player', 'own', 'status'] as const) {
      memory.dropped = { ...drop(state, 12, 'act.leave_zone'), rule: { set, index: 12, ...(set === 'own' ? { option: 'tactic.scout' } : {}) } };
      memory.intent = { ...intent(12, 'act.leave_zone'), rule: { ...memory.dropped.rule } };
      expect(serialize(load(state))).toBe(serialize(state));
    }
  });
});
