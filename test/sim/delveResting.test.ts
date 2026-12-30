/**
 * Delve and Reckless with a member resting far from the stairs (ETH-388): the others go back to them
 * rather than wait at the stairs until the wait is dropped as stuck, and all go down together.
 */
import { describe, expect, it } from 'vitest';
import { RECKLESS_LEASH_PERCENT, STANCE_DELVE, STANCE_RECKLESS } from '../../src/content';
import { checkInvariants, createRun, getEntity, getFloor, getMemory, killActor, PARTY_CLOSE, step } from '../../src/sim';
import type { AiActor, EntityId, RunState, SimEvent } from '../../src/sim';
import { withoutClassAbilities } from '../setup/noClassAbilities';

withoutClassAbilities();

const NAMES = ['Mira', 'Brannoc', 'Isolde'];
const W = 64;
const STAIRS_X = 58;
const wall = '#'.repeat(W);
const row = (at: string): string => `#${at}${'.'.repeat(W - 2 - at.length)}#`;
// A long hall: the party starts at the west end, the way down is far to the east.
const HALL = [wall, row('<@@@'), `#${'.'.repeat(STAIRS_X - 1)}>${'.'.repeat(W - STAIRS_X - 2)}#`, row(''), wall];
// The longest a rest can be booked ahead (`FLEE_REST_TURNS`); no test here runs that long.
const REST_UNTIL = 500;

interface Setup {
  state: RunState;
  rester: AiActor;
  helpers: [AiActor, AiActor];
}

/**
 * A hurt ally resting at the west end, two helpers beside the stairs, the whole floor seen. The rester has given up on a
 * foe between it and the way down (`blocked`), so its own stance rows have no way there and it rests.
 */
function setup(stance: string, floorTurnCap?: number): Setup {
  const party = NAMES.map((name) => ({ name, classId: 'class.vanguard', raceId: 'race.human' }));
  const config = { party, tactics: { stance }, floorText: HALL, depth: 2, monsters: false, ...(floorTurnCap === undefined ? {} : { floorTurnCap }) };
  const state = createRun(config, 7);
  const [rester, ...helpers] = state.party.map((id: EntityId) => getEntity(state, id) as AiActor) as [AiActor, AiActor, AiActor];
  const terrain = getFloor(state, 'd1').terrain.cells;
  const memory = getMemory(state, 'd1').terrain.cells;
  for (let i = 0; i < terrain.length; i++) memory[i] = (terrain[i] as number) + 1;
  rester.pos = { x: 2, y: 2 };
  helpers[0].pos = { x: STAIRS_X - 2, y: 2 };
  helpers[1].pos = { x: STAIRS_X - 3, y: 1 };
  hurt(rester);
  rester.ai.memory.fleeCycle = { episodes: 3, last: 0, pos: { ...rester.pos }, restUntil: REST_UNTIL, rests: 1, blocked: { x: 12, y: 2 } };
  return { state, rester, helpers: helpers as [AiActor, AiActor] };
}

const maxHp = new WeakMap<AiActor, number>();
function hurt(rester: AiActor): void {
  if (!maxHp.has(rester)) maxHp.set(rester, rester.actor.hp);
  rester.actor.hp = Math.round((maxHp.get(rester) as number) * 0.3);
}

const gap = (a: AiActor, b: AiActor): number => Math.max(Math.abs(a.pos.x - b.pos.x), Math.abs(a.pos.y - b.pos.y));
const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

/** Steps `steps` times; `each` runs before every step. */
function run(state: RunState, steps: number, each?: () => void): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < steps; i++) {
    each?.();
    events.push(...step(state, []));
  }
  return events;
}

describe.each([
  ['Delve', STANCE_DELVE.id, PARTY_CLOSE],
  // Reckless loosens the formation, so its members stop further off.
  ['Reckless', STANCE_RECKLESS.id, Math.round((PARTY_CLOSE * RECKLESS_LEASH_PERCENT) / 100)],
])('%s with a member resting far from the stairs (ETH-388)', (_name, stance, close) => {
  it('walks back, waits beside them without being stuck, then all go down together', () => {
    const { state, rester, helpers } = setup(stance);
    // Long enough for two 50-turn stuck waits, with the rest never ending.
    const resting = run(state, 200, () => hurt(rester));
    expect(rester.ai.memory.intent?.action).toBe('act.rest');
    expect(ofType(resting, 'stuck')).toEqual([]);
    for (const h of helpers) {
      expect(gap(h, rester)).toBeLessThanOrEqual(close);
      expect(h.ai.memory.intent?.action).toBe('act.wait_for_ally');
    }
    expect(ofType(resting, 'ruleFired').some((e) => e.detail.includes(`going back to ${NAMES[0]}, who is resting`))).toBe(true);

    // Back on their feet: everyone takes the stairs, and nobody sets off without the others.
    rester.actor.hp = maxHp.get(rester) as number;
    const events: SimEvent[] = [];
    for (let i = 0; i < 300 && [rester, ...helpers].some((m) => m.floor === 'd1'); i++) events.push(...step(state, []));
    expect([rester, ...helpers].map((m) => m.floor)).toEqual(['d2', 'd2', 'd2']);
    expect(ofType(events, 'stuck')).toEqual([]);
    const taking = ofType(events, 'ruleFired').filter((e) => e.detail.includes('taking the stairs down'));
    expect(taking[0]?.detail).toContain('the party is gathered');
    expect(checkInvariants(state)).toEqual([]);
  });

  it('does not go back and forth between the rester and the stairs while the rest lasts', () => {
    const { state, rester, helpers } = setup(stance);
    const actions = new Map<number, string[]>();
    const gaps = helpers.map((h) => [gap(h, rester)]);
    const events: SimEvent[] = [];
    for (let i = 0; i < 200; i++) {
      hurt(rester);
      events.push(...step(state, []));
      helpers.forEach((h, n) => (gaps[n] as number[]).push(gap(h, rester)));
    }
    for (const e of ofType(events, 'ruleFired')) actions.set(e.actor, [...(actions.get(e.actor) ?? []), e.action]);
    for (const [n, h] of helpers.entries()) {
      expect(new Set(actions.get(h.id))).toEqual(new Set(['act.wait_for_ally']));
      const seen = gaps[n] as number[];
      expect(seen.every((g, i) => i === 0 || g <= (seen[i - 1] as number))).toBe(true);
    }
    expect(ofType(events, 'swapped')).toEqual([]);
  });

  it('is not held past the turn cap by a rest that never ends', () => {
    const cap = 150;
    const { state, rester, helpers } = setup(stance, cap);
    run(state, 120, () => hurt(rester));
    expect(state.turn).toBeLessThan(cap);
    expect(helpers.map((h) => h.floor)).toEqual(['d1', 'd1']);
    for (const h of helpers) expect(gap(h, rester)).toBeLessThanOrEqual(close);
    const events = run(state, 200, () => hurt(rester));
    expect(helpers.map((h) => h.floor)).toEqual(['d2', 'd2']);
    expect(rester.floor).toBe('d1');
    expect(rester.ai.memory.intent?.action).toBe('act.rest');
    const down = ofType(events, 'ruleFired').filter((e) => e.condition === 'cond.floor_overstayed');
    expect(new Set(down.map((e) => e.actor))).toEqual(new Set(helpers.map((h) => h.id)));
    expect(ofType(events, 'stuck')).toEqual([]);
  });

  it('goes on down once the rester dies', () => {
    const { state, rester, helpers } = setup(stance);
    run(state, 20, () => hurt(rester));
    for (const h of helpers) expect(h.ai.memory.intent?.action).toBe('act.wait_for_ally');
    rester.actor.hp = 0;
    killActor(state, rester, () => undefined, { cause: 'combat.unknown', killer: null });
    const events = run(state, 200);
    expect(helpers.map((h) => h.floor)).toEqual(['d2', 'd2']);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(checkInvariants(state)).toEqual([]);
  });
});
