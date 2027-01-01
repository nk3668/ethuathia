/**
 * Going back for a hurt party member on the way home (ETH-370): the others walk back to a member resting because it cannot
 * get past a foe, then escort it out instead of waiting at the stairs.
 */
import { describe, expect, it } from 'vitest';
import type { Pos } from '../../src/core';
import {
  BASELINE_RULES,
  checkInvariants,
  chooseRule,
  createRun,
  deserialize,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  perceiveParty,
  serialize,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { AiActor, Command, RunState, SimEvent } from '../../src/sim';
import { FORMATION_STICK_TOGETHER, SPREAD_OUT_CLOSE, STICK_TOGETHER_CLOSE } from '../../src/content';
import { checkEscort } from '../../src/sim/combat/escort';
import { updateThreatMemory } from '../../src/sim/combat/threat';
import { ESCORT_APART_TURNS, ESCORT_FAIL_LIMIT } from '../../src/sim/combat/fleeConfig';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const NAMES = ['Brannoc', 'Mira', 'Oren', 'Tam'];
const hero = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human' });

/** A one-tile corridor from the way out (west) to the far end. */
const CORRIDOR = ['#'.repeat(30), `#<${'.'.repeat(26)}@#`, '#'.repeat(30)];
/** A one-tile corridor running east from the stairs at (1,1), then south from (12,1) to (12,5). */
const BEND = ['##############', '#<...@@@@....#', '############.#', '############.#', '############.#', '############.#', '##############'];
/** A hall three tiles high. */
const HALL = ['#'.repeat(30), `#${'.'.repeat(28)}#`, `#<${'.'.repeat(26)}@#`, `#${'.'.repeat(28)}#`, '#'.repeat(30)];
/** The corridor with a wall across it: nobody can get past x = 14. */
const WALLED = ['#'.repeat(30), `#<${'.'.repeat(12)}#${'.'.repeat(13)}@#`, '#'.repeat(30)];

interface Party {
  state: RunState;
  members: AiActor[];
  patient: AiActor;
  others: AiActor[];
}

/** `size` adventurers heading out, the first of them (the patient) far from the stairs and unable to get past a foe. */
function setup(floor: string[], size: number, at: readonly (number | Pos)[] = [20, 3, 2, 4], leaving = true, tactics: { formation?: string } = { formation: FORMATION_STICK_TOGETHER.id }): Party {
  const state = createRun({ party: NAMES.slice(0, size).map(hero), floorText: floor, depth: 1, monsters: false, tactics }, 3);
  const members = state.party.map((id) => getEntity(state, id) as AiActor);
  const y = floor.findIndex((row) => row.includes('<'));
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  members.forEach((m, i) => {
    const pos = at[i] as number | Pos;
    moveEntity(state, m.id, 'd1', typeof pos === 'number' ? { x: pos, y } : pos);
  });
  perceiveParty(state);
  if (leaving) state.domains.run.leaving = { turn: 0, reason: 'ordered', by: null, announced: false };
  const patient = members[0] as AiActor;
  strand(state, patient);
  return { state, members, patient, others: members.slice(1) };
}

function strand(state: RunState, member: AiActor): void {
  member.actor.hp = Math.round(statValue(state, member, 'hp') * 0.27);
  member.ai.memory.fleeCycle = { episodes: 8, last: state.turn, pos: { ...member.pos }, blocked: { x: 12, y: member.pos.y } };
}

const UPPER = ['##############', '#<....@....>.#', '##############'];
const LOWER = ['#'.repeat(30), `#<${'.'.repeat(27)}#`, '#'.repeat(30)];

/** A party of three that has gone down to a second floor and is heading out from it, the first of them stranded at `at[0]`. */
function downstairs(at: readonly number[]): Party {
  const state = createRun({ party: NAMES.slice(0, 3).map(hero), depth: 2, floorTexts: [UPPER, LOWER], monsters: false, tactics: { formation: FORMATION_STICK_TOGETHER.id } }, 3);
  const members = state.party.map((id) => getEntity(state, id) as AiActor);
  run(state, 200, () => members.every((m) => m.floor === 'd2'));
  expect(members.map((m) => m.floor)).toEqual(['d2', 'd2', 'd2']);
  const terrain = getFloor(state, 'd2').terrain.cells;
  const memory = getMemory(state, 'd2').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  members.forEach((m, i) => moveEntity(state, m.id, 'd2', { x: 28 - i, y: 1 }));
  members.forEach((m, i) => moveEntity(state, m.id, 'd2', { x: at[i] as number, y: 1 }));
  perceiveParty(state);
  state.domains.run.leaving = { turn: state.turn, reason: 'ordered', by: null, announced: false };
  const patient = members[0] as AiActor;
  strand(state, patient);
  return { state, members, patient, others: members.slice(1) };
}

const gap = (a: AiActor, b: AiActor) => Math.max(Math.abs(a.pos.x - b.pos.x), Math.abs(a.pos.y - b.pos.y));
const hpShare = (state: RunState, m: AiActor) => m.actor.hp / statValue(state, m, 'hp');

/** Steps until `done` or `turns` pass, collecting events. */
function run(state: RunState, turns: number, done: () => boolean = () => false, commands: Command[] = []): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < turns && !done() && state.domains.run.end === null; i++) events.push(...step(state, commands));
  return events;
}

type Fired = Extract<SimEvent, { type: 'ruleFired' }>;
const fired = (events: SimEvent[], actor?: AiActor): Fired[] =>
  events.filter((e): e is Fired => e.type === 'ruleFired' && (actor === undefined || e.actor === actor.id));

describe('escorting a hurt member home (ETH-370)', () => {
  it('sets off with an escort from the starting formation’s wider close distance', () => {
    const { state, patient, others } = setup(CORRIDOR, 2, [20, 3], true, {});
    run(state, 80, () => patient.ai.memory.escort?.on === true);
    expect(patient.ai.memory.escort?.on).toBe(true);
    const escortGap = gap(patient, others[0] as AiActor);
    expect(escortGap).toBeGreaterThan(STICK_TOGETHER_CLOSE);
    expect(escortGap).toBeLessThanOrEqual(SPREAD_OUT_CLOSE);
    run(state, 200);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it.each([
    ['a corridor', 2, CORRIDOR],
    ['a corridor', 4, CORRIDOR],
    ['a hall', 3, HALL],
    ['a hall', 4, HALL],
  ] as const)('goes back through %s, then walks a party of %i out long before the rest would have ended', (_, size, floor) => {
    const { state, patient, others } = setup(floor, size);
    let setOffAt: number | null = null;
    const events: SimEvent[] = [];
    let widest = 0;
    for (let i = 0; i < 200 && state.domains.run.end === null; i++) {
      events.push(...step(state, []));
      if (patient.ai.memory.escort?.on === true) {
        setOffAt ??= hpShare(state, patient);
        widest = Math.max(widest, ...others.map((o) => gap(o, patient)));
      }
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(setOffAt).toBeLessThan(0.5);
    expect(widest).toBeLessThanOrEqual(STICK_TOGETHER_CLOSE);
    expect(events.some((e) => e.type === 'stuck')).toBe(false);
    const details = fired(events).map((f) => f.detail);
    expect(details.some((d) => d.startsWith("Go back for an ally: going back to Brannoc, who can't get past a foe on the way out (HP "))).toBe(true);
    expect(fired(events, patient).some((f) => f.detail.startsWith('Set off with an escort: escorted by Mira'))).toBe(true);
    expect(details.some((d) => d.startsWith('Escort an ally: escorting Brannoc out'))).toBe(true);
  });

  it('does not wait for a member queued behind the one escorted, which would hold the whole file up', () => {
    const { state } = setup(CORRIDOR, 4, [6, 7, 8, 9]);
    const events = run(state, 100);
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(events.some((e) => e.type === 'stuck')).toBe(false);
  });

  it.each([2, 3])('queues %i helpers around a bend and escorts the ally out', (count) => {
    const starts = [3, ...Array.from({ length: count }, (_, i) => ({ x: 12, y: 5 - i }))];
    const { state, patient, others } = setup(BEND, count + 1, starts);
    const approach = run(state, 100, () => patient.ai.memory.escort?.on === true);
    const swaps = approach.filter((e) => e.type === 'swapped');

    // With no prior decision the first swap can happen, but the helpers should then queue.
    expect(swaps.length).toBeLessThanOrEqual(1);
    expect(fired(approach).some((e) => e.action === 'act.go_back_for_ally' && e.detail.includes('queueing behind'))).toBe(true);
    expect(patient.ai.memory.escort?.on).toBe(true);
    expect(others.every((helper) => gap(helper, patient) <= STICK_TOGETHER_CLOSE)).toBe(true);
    const departure = run(state, 100);
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect([...approach, ...departure].some((e) => e.type === 'stuck' || e.type === 'actionFailed')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it.each([2, 3])('lets %i separated helpers rejoin an active escort around a bend', (count) => {
    const starts = [3, ...Array.from({ length: count }, (_, i) => ({ x: 12, y: 5 - i }))];
    const { state, patient, others } = setup(BEND, count + 1, starts);
    patient.ai.memory.escort = { floor: patient.floor, failed: 0, on: true };
    const events = run(state, 100);
    const helpers = new Set(others.map((m) => m.id));

    expect(events.filter((e) => e.type === 'swapped' && helpers.has(e.actor) && helpers.has(e.other)).length).toBeLessThanOrEqual(1);
    expect(fired(events).some((e) => e.action === 'act.escort_ally' && e.detail.includes('queueing behind'))).toBe(true);
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(events.some((e) => e.type === 'stuck' || e.type === 'actionFailed')).toBe(false);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('lets a member heading for the stairs pass a queueing helper', () => {
    const { state, others } = setup(CORRIDOR, 4, [10, 7, 6, 8]);
    const [front, queued, passer] = others as [AiActor, AiActor, AiActor];
    delete passer.ai.tactics;
    passer.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.wait' }, enabled: true }];
    run(state, 2, () => queued.ai.memory.waitingFor === front.id);
    expect(queued.ai.memory.waitingFor).toBe(front.id);
    expect(queued.ai.memory.intent?.detail).toContain('queueing behind Mira');

    passer.ai.rules = [{ condition: { id: 'cond.always' }, action: { id: 'act.retreat_run' }, enabled: true }];
    const events = run(state, 20, () => passer.pos.x === 1);
    expect(passer.pos).toEqual({ x: 1, y: 1 });
    expect(events).toContainEqual(expect.objectContaining({ type: 'swapped', actor: passer.id, other: queued.id }));
    expect(checkInvariants(state)).toEqual([]);
  });

  it('counts a flight as a failed escort and, after two, stays beside the member until it recovers', () => {
    const { state, patient, others } = setup(CORRIDOR, 3);
    for (let n = 1; n <= ESCORT_FAIL_LIMIT; n++) {
      run(state, 100, () => patient.ai.memory.escort?.on === true);
      expect(patient.ai.memory.escort?.on).toBe(true);
      // Driven back: a flight begins.
      patient.ai.memory.fleeing = { since: state.turn, lastSeen: state.turn, held: 0 };
      run(state, 3, () => patient.ai.memory.escort?.on !== true);
      expect(patient.ai.memory.escort).toEqual({ floor: 'd1', failed: n });
      patient.ai.memory.fleeing = null;
    }
    const events = run(state, 80);
    expect(patient.ai.memory.escort).toEqual({ floor: 'd1', failed: ESCORT_FAIL_LIMIT });
    expect(patient.ai.memory.intent?.action).toBe('act.rest');
    for (const o of others) expect(gap(o, patient)).toBeLessThanOrEqual(STICK_TOGETHER_CLOSE);
    expect(events.some((e) => e.type === 'stuck')).toBe(false);
    expect(fired(events).some((f) => f.detail.includes(`staying with Brannoc until they recover, escorting them failed ${ESCORT_FAIL_LIMIT} times`))).toBe(true);
    // The usual recovery then ends it, and the party leaves.
    run(state, 600);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('fights what is in the way, and gets out', () => {
    const { state, patient } = setup(HALL, 4);
    const foe = spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 8, y: 2 }) as AiActor;
    run(state, 800);
    expect(foe.actor.hp).toBeLessThan(statValue(state, foe, 'hp'));
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(patient.actor.hp).toBeGreaterThan(0);
    expect(checkInvariants(state)).toEqual([]);
  });

  it('never starts a retreat, and does nothing until the party is heading out', () => {
    const { state, patient, others } = setup(CORRIDOR, 3, [20, 3, 2], false);
    const events = run(state, 60);
    expect(state.domains.run.leaving).toBeNull();
    expect(patient.ai.memory.escort).toBeUndefined();
    for (const o of others) expect(fired(events, o).some((f) => f.action.includes('escort') || f.action === 'act.go_back_for_ally')).toBe(false);
  });

  it('leaves a lone adventurer to rest as before, with no escort memory', () => {
    const { state, patient } = setup(CORRIDOR, 1);
    const events = run(state, 40);
    expect(patient.ai.memory.escort).toBeUndefined();
    expect(fired(events, patient).every((f) => f.action === 'act.rest')).toBe(true);
  });

  it('gathers as before when there is no way to the member', () => {
    const { state, patient, others } = setup(WALLED, 3);
    const events = run(state, 40);
    for (const o of others) {
      expect(o.ai.memory.intent?.action).toBe('act.gather');
      expect(fired(events, o).some((f) => f.action === 'act.go_back_for_ally')).toBe(false);
    }
    expect(patient.ai.memory.intent?.action).toBe('act.rest');
    expect(patient.ai.memory.escort?.on).toBeUndefined();
  });

  it('goes to the nearer of two resting members, and changes nothing when everyone rests', () => {
    const two = setup(CORRIDOR, 3, [26, 8, 4]);
    const [mira, oren] = two.others as [AiActor, AiActor];
    strand(two.state, mira);
    run(two.state, 2);
    expect(oren.ai.memory.intent).toMatchObject({ action: 'act.go_back_for_ally' });
    expect(oren.ai.memory.intent?.detail).toContain('going back to Mira');
    run(two.state, 600);
    expect(two.state.domains.run.end?.outcome).toBe('retreat');

    const all = setup(CORRIDOR, 2, [26, 8]);
    strand(all.state, all.others[0] as AiActor);
    run(all.state, 30);
    expect(all.members.map((m) => m.ai.memory.intent?.action)).toEqual(['act.rest', 'act.rest']);
  });

  it('carries on when a member of the escort dies, or the member escorted does', () => {
    const helper = setup(CORRIDOR, 3);
    run(helper.state, 100, () => helper.patient.ai.memory.escort?.on === true);
    (helper.others[0] as AiActor).actor.hp = 0;
    run(helper.state, 300);
    expect(helper.state.domains.run.end?.outcome).toBe('retreat');

    const lost = setup(CORRIDOR, 3);
    run(lost.state, 100, () => lost.patient.ai.memory.escort?.on === true);
    lost.patient.actor.hp = 0;
    run(lost.state, 300);
    expect(lost.state.domains.run.end?.outcome).toBe('retreat');
  });

  it('ends the escort, with nothing failed, when the helpers die, and the member rests again', () => {
    const { state, patient, others } = setup(CORRIDOR, 3);
    run(state, 100, () => patient.ai.memory.escort?.on === true);
    expect(patient.ai.memory.escort?.on).toBe(true);
    for (const o of others) o.actor.hp = 0;
    run(state, 3);
    expect(patient.ai.memory.escort).toEqual({ floor: 'd1', failed: 0 });
    expect(patient.ai.memory.intent?.action).toBe('act.rest');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('keeps the escort for a short separation by the stairs, and ends it after a long one', () => {
    const { state, patient } = downstairs([20, 3, 2]);
    run(state, 100, () => patient.ai.memory.escort?.on === true);
    expect(patient.ai.memory.escort?.on).toBe(true);
    // Only the hurt one goes up, and only its own check runs, so the others stay below.
    moveEntity(state, patient.id, 'd1', { x: 10, y: 1 });
    const ctx = { state, actor: patient };
    checkEscort(ctx);
    expect(patient.ai.memory.escort).toMatchObject({ floor: 'd1', on: true, apart: state.turn });
    expect(checkInvariants(state)).toEqual([]);
    state.turn += ESCORT_APART_TURNS - 1;
    checkEscort(ctx);
    expect(patient.ai.memory.escort?.on).toBe(true);
    state.turn += 1;
    checkEscort(ctx);
    // The blocked foe stayed downstairs. Losing the escort cannot restart that rest (ETH-373).
    expect(patient.ai.memory.escort).toBeUndefined();
    expect(patient.ai.memory.fleeCycle).toBeUndefined();
    expect(chooseRule(ctx)?.action).not.toBe('act.rest');
  });

  /** An escort under way that has just climbed the stairs: no flee cycle left, a helper beside the hurt member. */
  function crossed(): Party {
    const party = downstairs([20, 3, 2]);
    const { state, members, patient } = party;
    patient.ai.memory.escort = { floor: 'd2', failed: 1, on: true };
    members.forEach((m, i) => moveEntity(state, m.id, 'd1', { x: 7 - i, y: 1 }));
    perceiveParty(state);
    expect(patient.ai.memory.escort).toEqual({ floor: 'd1', failed: 0, on: true });
    expect(patient.ai.memory.fleeCycle).toBeUndefined();
    return party;
  }

  it('drops a carried escort outright when the hurt member flees on the new floor', () => {
    const { state, patient } = crossed();
    spawnMonster(state, 'monster.tarn_spitter', 'd1', { x: 10, y: 1 });
    perceiveParty(state);
    updateThreatMemory(state, patient);
    expect(patient.ai.memory.fleeing).not.toBeNull();

    checkEscort({ state, actor: patient });

    // Gone, not failed: nothing is left to count against this floor, or to rest for.
    expect(patient.ai.memory.escort).toBeUndefined();
    expect(chooseRule({ state, actor: patient })?.action).not.toBe('act.rest');
  });

  it('drops a carried escort once HP is back, with no flee cycle to end', () => {
    const { state, patient } = crossed();
    patient.actor.hp = Math.ceil(statValue(state, patient, 'hp') * 0.9);

    updateThreatMemory(state, patient);

    expect(patient.ai.memory.escort).toBeUndefined();
  });

  it.each([
    ['the helpers climb first', [20, 3, 2], false],
    ['the hurt member climbs first', [20, 22, 23], true],
  ] as const)('carries the escort over the stairs without a rest on arrival, when %s', (_, at, hurtFirst) => {
    const { state, patient, members } = downstairs(at);
    run(state, 100, () => patient.ai.memory.escort?.on === true);
    expect(patient.ai.memory.escort?.on).toBe(true);
    let patientFirst: boolean | undefined;
    const events: SimEvent[] = [];
    for (let i = 0; i < 300 && state.domains.run.end === null; i++) {
      events.push(...step(state, []));
      if (patientFirst === undefined && members.some((m) => m.floor === 'd1')) patientFirst = patient.floor === 'd1';
      if (state.domains.run.end === null) expect(patient.ai.memory.escort?.on).toBe(true);
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(patientFirst).toBe(hurtFirst);
    expect(fired(events, patient).some((f) => f.action === 'act.rest')).toBe(false);
    expect(patient.ai.memory.escort?.floor).toBe('d1');
  });

  it('leaves a possessed member to the player', () => {
    const { state, patient, others } = setup(CORRIDOR, 3);
    patient.ai.possessed = true;
    for (const o of others) expect(chooseRule({ state, actor: o })?.action).not.toBe('act.go_back_for_ally');
  });

  it('already on the stairs, walks back and lets the member use them', () => {
    const { state, patient, others } = setup(CORRIDOR, 2, [10, 1]);
    run(state, 10, () => patient.ai.memory.escort !== undefined);
    run(state, 2);
    expect((others[0] as AiActor).ai.memory.intent?.action).toBe('act.go_back_for_ally');
    run(state, 200);
    expect(state.domains.run.end?.outcome).toBe('retreat');
  });

  it('keeps the escort through a save, drops it on recovery and rejects a malformed record', () => {
    const { state, patient } = setup(CORRIDOR, 3);
    run(state, 100, () => patient.ai.memory.escort?.on === true);
    const back = deserialize(serialize(state));
    const loaded = getEntity(back, patient.id) as AiActor;
    expect(loaded.ai.memory.escort).toEqual(patient.ai.memory.escort);
    expect(checkInvariants(back)).toEqual([]);
    for (let i = 0; i < 30; i++) expect(step(back, [])).toEqual(step(state, []));

    loaded.actor.hp = statValue(back, loaded, 'hp');
    if (back.domains.run.end === null) {
      run(back, 3, () => loaded.ai.memory.fleeCycle === undefined);
      expect(loaded.ai.memory.escort).toBeUndefined();
    }
    patient.ai.memory.escort = { floor: 'd1', failed: ESCORT_FAIL_LIMIT + 1 };
    expect(checkInvariants(state)).toEqual(expect.arrayContaining([expect.stringContaining('invalid escort')]));
  });

  it('restores the baseline references saved before the escort rows, clearing the three that older layouts share', () => {
    const added = new Set(['act.head_out_escorted', 'act.go_back_for_ally', 'act.escort_ally']);
    const current = [...BASELINE_RULES.map((r) => r.action.id), 'act.rally'];
    // The previous layout, each row with its index in today's.
    const before = current.flatMap((action, now) => (added.has(action) ? [] : [{ action, now }]));
    const lost: string[] = [];
    before.forEach(({ action, now }, index) => {
      const { state, patient } = setup(CORRIDOR, 2);
      delete patient.ai.memory.fleeCycle;
      patient.ai.memory.intent = { rule: { set: 'baseline', index }, action, detail: 'Remembered goal' };
      const back = deserialize(serialize(state));
      const restored = (getEntity(back, patient.id) as AiActor).ai.memory.intent;
      if (restored === null) lost.push(action);
      else expect({ action, index: restored.rule.index }).toEqual({ action, index: current[index] === action ? index : now });
      expect(checkInvariants(back)).toEqual([]);
    });
    expect(lost).toEqual(['act.retreat_run', 'act.rest', 'act.wait']);
  });
});
