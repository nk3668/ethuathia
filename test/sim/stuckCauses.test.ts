/**
 * The causes of the Delve and Cautious stuck events (ETH-382), on hand-built maps with a fixed seed: exploring past a
 * threat in sight flipped against heading down, two members needing an escort at once waited for each other, and the rest
 * after repeated flights was reported as stuck with the wrong release level.
 */
import { describe, expect, it } from 'vitest';
import { CAUTIOUS_FLEE_RELEASE, STANCE_CAUTIOUS, STANCE_DELVE, STANCE_RECKLESS } from '../../src/content';
import {
  BASELINE_RULES,
  checkInvariants,
  CONDITIONS,
  createRun,
  getEntity,
  getFloor,
  getMemory,
  moveEntity,
  perceiveParty,
  RULE_ACTIONS,
  spawnMonster,
  statValue,
  step,
} from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { ESCORT_FAIL_LIMIT } from '../../src/sim/combat/fleeConfig';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const NAMES = ['Brannoc', 'Mira', 'Oren', 'Tam'];
const hero = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human' });
const W = 40;
const wall = '#'.repeat(W);
const water = `#${'~'.repeat(W - 2)}#`;
/** A hall with the way down close by, and a strip of deep water (seen across, waded at double cost) with a foe beyond it. */
const HALL = [wall, `#<@...>${'.'.repeat(W - 8)}#`, water, `#${'.'.repeat(W - 2)}#`, wall];
/** A hall whose way down is walled off: the party remembers it and cannot reach it. */
const CUT_OFF = [wall, `#<@${'.'.repeat(W - 4)}#`, wall, `#....>${'.'.repeat(W - 7)}#`, wall];

type Fired = Extract<SimEvent, { type: 'ruleFired' }>;
const fired = (events: SimEvent[], actor?: AiActor): Fired[] =>
  events.filter((e): e is Fired => e.type === 'ruleFired' && (actor === undefined || e.actor === actor.id));

function remember(state: RunState, floor: string, upTo: number, width: number): void {
  const terrain = getFloor(state, floor).terrain.cells;
  const memory = getMemory(state, floor).terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = i % width <= upTo ? (terrain[i] as number) + 1 : 0;
}

/** A party on `floorText` with `stance`, the columns up to `seenX` remembered, and a foe in sight that never moves. */
function threatened(floorText: string[], stance: string, seenX: number, size = 1) {
  const state = createRun({ party: NAMES.slice(0, size).map(hero), floorText, depth: 2, monsters: false, tactics: { stance } }, 5);
  const members = state.party.map((id) => getEntity(state, id as EntityId) as AiActor);
  remember(state, 'd1', seenX, W);
  const foe = spawnMonster(state, 'monster.pit_badger', 'd1', { x: 9, y: floorText === CUT_OFF ? 1 : 3 }) as AiActor;
  foe.ai.rules = [];
  perceiveParty(state);
  return { state, members, leader: members[0] as AiActor };
}

/** The first decision `actor` makes. */
function decide(state: RunState, actor: AiActor): Fired {
  for (let i = 0; i < 20; i++) {
    const f = fired(step(state, []), actor)[0];
    if (f !== undefined) return f;
  }
  throw new Error('never decided');
}

describe('a threat in sight does not send a stance that heads down exploring', () => {
  it.each([
    ['Delve', STANCE_DELVE.id, 25],
    ['Reckless', STANCE_RECKLESS.id, 30],
  ])('%s makes for the stairs and takes them, with the trace saying why', (name, stance, seenX) => {
    const { state, leader } = threatened(HALL, stance, seenX);
    // Reckless charges what it can reach: here stuck detection has given up on the charge, which left exploring.
    const charge = leader.ai.rules.findIndex((r) => r.action.id === 'act.charge');
    if (charge !== -1) {
      leader.ai.memory.dropped = { rule: { set: 'own', index: charge }, action: 'act.charge', floor: 'd1', pos: { ...leader.pos }, since: state.turn, until: state.turn + 20, backedOff: true };
    }
    const first = decide(state, leader);
    expect(first).toMatchObject({ rule: { set: 'baseline' }, action: 'act.descend' });
    expect(first.skipped).toContain(`${name}: the stairs are known and enough is seen, so not exploring past a threat in sight`);
    const events: SimEvent[] = [];
    for (let i = 0; i < 20 && leader.floor === 'd1'; i++) events.push(...step(state, []));
    expect(leader.floor).toBe('d2');
    expect(fired(events, leader).some((f) => f.action === 'act.explore')).toBe(false);
  });

  it('waits at the stairs for the others rather than exploring off', () => {
    const { state, leader } = threatened(HALL, STANCE_DELVE.id, 25, 2);
    moveEntity(state, state.party[1] as EntityId, 'd1', { x: 20, y: 1 });
    moveEntity(state, leader.id, 'd1', { x: 6, y: 1 });
    perceiveParty(state);
    expect(decide(state, leader)).toMatchObject({ rule: { set: 'baseline' }, action: 'act.gather' });
  });

  it('still explores when the stairs cannot be reached', () => {
    const { state, leader } = threatened(CUT_OFF, STANCE_DELVE.id, 25);
    expect(decide(state, leader).action).toBe('act.explore');
  });

  it('still explores while stuck detection has dropped the descent', () => {
    const { state, leader } = threatened(HALL, STANCE_DELVE.id, 25);
    const index = BASELINE_RULES.findIndex((r) => r.action.id === 'act.descend' && r.condition.id === 'cond.always');
    leader.ai.memory.dropped = { rule: { set: 'baseline', index }, action: 'act.descend', floor: 'd1', pos: { ...leader.pos }, since: state.turn, until: state.turn + 20, backedOff: true };
    expect(decide(state, leader).action).toBe('act.explore');
  });

  it('still explores, round the threat, when wounded with nothing to heal with', () => {
    const { state, leader } = threatened(HALL, STANCE_DELVE.id, 25);
    leader.actor.hp = Math.round(statValue(state, leader, 'hp') * 0.5);
    const first = decide(state, leader);
    expect(first.action).toBe('act.explore');
    expect(first.detail).toContain("avoiding the pit badger's last position while wounded");
  });

  it('leaves Steady exploring', () => {
    const { state, leader } = threatened(HALL, 'tactic.steady', 30);
    expect(decide(state, leader).action).toBe('act.explore');
  });
});

const CORRIDOR = ['#'.repeat(30), `#<${'.'.repeat(26)}@#`, '#'.repeat(30)];

/**
 * A party heading out: the first member is already being escorted, the second is resting further in because it cannot get
 * past a foe, and any others stand beside the second.
 */
function twoHurt(size: number, failed = 0) {
  const state = createRun({ party: NAMES.slice(0, size).map(hero), floorText: CORRIDOR, depth: 1, monsters: false }, 3);
  const members = state.party.map((id) => getEntity(state, id as EntityId) as AiActor);
  remember(state, 'd1', 30, 30);
  // Everyone has walked in past the way up, so the party knows it.
  members.forEach((m, i) => moveEntity(state, m.id, 'd1', { x: 5 - i, y: 1 }));
  perceiveParty(state);
  members.forEach((m, i) => moveEntity(state, m.id, 'd1', { x: 27 - i, y: 1 }));
  [10, 20, 19, 18].slice(0, size).forEach((x, i) => moveEntity(state, (members[i] as AiActor).id, 'd1', { x, y: 1 }));
  perceiveParty(state);
  state.domains.run.leaving = { turn: 0, reason: 'ordered', by: null, announced: false };
  const [first, second] = members as [AiActor, AiActor];
  for (const m of [first, second]) {
    m.actor.hp = Math.round(statValue(state, m, 'hp') * 0.27);
    m.ai.memory.fleeCycle = { episodes: 8, last: state.turn, pos: { ...m.pos }, blocked: { x: 12, y: 1 } };
  }
  first.ai.memory.escort = { floor: 'd1', failed: 0, on: true };
  second.ai.memory.escort = { floor: 'd1', failed };
  return { state, first, second };
}

describe('two members who both need an escort wait together', () => {
  it.each([2, 3, 4])('a party of %i sets off together and gets out, with nothing reported stuck', (size) => {
    const { state, first, second } = twoHurt(size);
    const events: SimEvent[] = [];
    let setOffAt: number | null = null;
    for (let i = 0; i < 400 && state.domains.run.end === null; i++) {
      events.push(...step(state, []));
      if (second.ai.memory.escort?.on === true) setOffAt ??= state.turn;
      expect(checkInvariants(state)).toEqual([]);
    }
    expect(setOffAt).not.toBeNull();
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    expect(fired(events, first).some((f) => f.detail.startsWith("Go back for an ally: going back to Mira, who can't get past a foe"))).toBe(true);
  });

  it('says a party of two is leaving together, not that others have gone ahead', () => {
    const { state, first, second } = twoHurt(2);
    const events: SimEvent[] = [];
    for (let i = 0; i < 100 && state.domains.run.end === null; i++) events.push(...step(state, []));
    const details = fired(events).map((f) => f.detail);
    expect(details.some((d) => d.startsWith('Set off with an escort: heading out together with Mira'))).toBe(true);
    expect(fired(events, second).some((f) => f.detail.startsWith('Set off with an escort: heading out together with Brannoc'))).toBe(true);
    expect(details.some((d) => d.includes('while the others take the stairs'))).toBe(false);
    expect(first.id).not.toBe(second.id);
  });

  it('rests beside a member whose escorts have run out until it recovers, past the 50-turn wait limit', () => {
    const { state, first } = twoHurt(3, ESCORT_FAIL_LIMIT);
    const events: SimEvent[] = [];
    for (let i = 0; i < 90; i++) events.push(...step(state, []));
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
    expect(first.ai.memory.intent?.detail).toMatch(/^Go back for an ally: resting beside Mira until we can both set off/);
    for (let i = 0; i < 900 && state.domains.run.end === null; i++) events.push(...step(state, []));
    expect(state.domains.run.end?.outcome).toBe('retreat');
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
  });
});

describe('the rest after repeated flights', () => {
  it('is a recovering notice with the stance’s own release level, not a stuck event', () => {
    const shaft = `${'#'.repeat(30)}.${'#'.repeat(W - 31)}`;
    const floorText = [wall, `#${'.'.repeat(4)}@${'.'.repeat(W - 7)}#`, shaft, shaft, wall];
    const state = createRun({ party: [hero('Brannoc')], floorText, depth: 1, monsters: false, tactics: { stance: STANCE_CAUTIOUS.id } }, 1);
    const actor = getEntity(state, state.party[0] as EntityId) as AiActor;
    remember(state, 'd1', W, W);
    for (let y = 2; y < 4; y++) getMemory(state, 'd1').terrain.cells[y * W + 30] = 0;
    const foe = spawnMonster(state, 'monster.tarn_spitter', 'd1', { x: 20, y: 1 }) as AiActor;
    foe.ai.rules = [];
    actor.actor.hp = Math.round(actor.actor.hp * 0.2);
    const events: SimEvent[] = [];
    for (let i = 0; i < 600 && !events.some((e) => e.type === 'recovering'); i++) events.push(...step(state, []));
    const notice = events.find((e) => e.type === 'recovering');
    expect(notice).toMatchObject({ actor: actor.id, rule: { set: 'baseline', index: BASELINE_RULES.findIndex((r) => r.condition.id === 'cond.recovering') } });
    expect(notice?.type === 'recovering' ? notice.detail : '').toContain(`until HP is back to ${CAUTIOUS_FLEE_RELEASE}%, before going back.`);
    expect(events.filter((e) => e.type === 'stuck')).toEqual([]);
  });

  it('is described with every release level', () => {
    for (const text of [RULE_ACTIONS.get('act.rest').description, CONDITIONS.get('cond.recovering').description, CONDITIONS.get('cond.boxed_in').description, CONDITIONS.get('cond.fleeing').description]) {
      expect(text).toContain(`Cautious ${CAUTIOUS_FLEE_RELEASE}%`);
    }
  });
});
