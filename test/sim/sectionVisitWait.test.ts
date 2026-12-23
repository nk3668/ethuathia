/**
 * The bottom floor's wait for an enemy to be gone before a visit (ETH-376): the party neither sets
 * off with a foe in sight nor goes home past the gate, but every other way home still wins.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ITEM_EMBER_RELIQUARY } from '../../src/content';
import { addToInventory, createRun, moveEntity, newItem, runOver, spawnMonster, statValue, step, visibleThreats, WAIT_STUCK_TURNS } from '../../src/sim';
import type { AiActor, Command, RunState, SimEvent } from '../../src/sim';
import { registerTestSection } from '../../tools/testSection';
import { config, D1, fired, livingParty, member, ofType, sectionOf, setup, stageOf, until } from './sectionVisitSetup';
import type { SetupOptions } from './sectionVisitSetup';

beforeAll(() => registerTestSection());

const WAITING = /^Reach: an enemy is in sight, waiting to visit the Test Hall/;
const waits = (events: readonly SimEvent[]) => fired(events).filter((e) => WAITING.test(e.detail));
const leaving = (state: RunState): boolean => state.domains.run.leaving !== null;

/** A bottom floor with a foe standing still a few tiles off, in sight and out of everyone's reach, and the party waiting on it. */
function watched(options: SetupOptions = {}): { state: RunState; foe: AiActor } {
  const state = setup({ depth: 1, ...options });
  const lead = member(state, 0);
  const terrain = state.floors[D1]?.terrain as NonNullable<RunState['floors'][string]>['terrain'];
  const foe = spawnMonster(state, 'monster.plinth_colossus', D1, sectionOf(state).approach) as AiActor;
  foe.ai.rules = [];
  for (let i = 0; i < terrain.cells.length; i++) {
    const at = { x: i % terrain.width, y: Math.floor(i / terrain.width) };
    const away = Math.max(Math.abs(at.x - lead.pos.x), Math.abs(at.y - lead.pos.y));
    if (terrain.cells[i] !== 1 || away < 4 || away > 6) continue;
    moveEntity(state, foe.id, D1, at);
    if (visibleThreats(state, lead).length > 0) break;
  }
  expect(visibleThreats(state, lead)).toHaveLength(1);
  until(state, (next) => waits(next).length > 0, 20);
  expect(stageOf(state)).toBeUndefined();
  expect(leaving(state)).toBe(false);
  return { state, foe };
}

function remove(state: RunState, foe: AiActor): void {
  Reflect.deleteProperty(state.entities, foe.id);
  const floor = state.floors[D1] as NonNullable<RunState['floors'][string]>;
  floor.entities = floor.entities.filter((id) => id !== foe.id);
}

function hurt(state: RunState, share: number): void {
  for (const m of livingParty(state)) m.actor.hp = Math.round(statValue(state, m, 'hp') * share);
}

/** Steps a few times, or until the party has turned back. */
function turnsBack(state: RunState, commands: Command[] = []): SimEvent[] {
  const events = step(state, commands);
  for (let i = 0; i < 10 && !leaving(state); i++) events.push(...step(state, []));
  expect(leaving(state)).toBe(true);
  return events;
}

describe('an enemy in sight on the bottom floor', () => {
  it('leaves: the party then goes in', () => {
    const { state, foe } = watched();
    for (let i = 0; i < 10; i++) step(state, []);
    remove(state, foe);
    const events = until(state, () => stageOf(state) === 'done');
    expect(ofType(events, 'sectionEntered')).toHaveLength(1);
    expect(ofType(events, 'stuck')).toEqual([]);
  });

  it('never leaves: the party gives the section up and goes home, once', () => {
    const { state } = watched();
    const from = state.turn;
    const events = until(state, () => leaving(state), 4 * WAIT_STUCK_TURNS);
    expect(state.turn - from).toBeLessThan(2 * WAIT_STUCK_TURNS);
    expect(ofType(events, 'sectionGivenUp')).toEqual([expect.objectContaining({ reason: 'stuck', floor: D1 })]);
    expect(stageOf(state)).toBe('done');
    const rest = until(state, () => runOver(state));
    expect(waits(rest)).toEqual([]);
    expect(ofType(rest, 'sectionEntered')).toEqual([]);
  });

  it('is waited on no longer than the floor’s turn limit', () => {
    const { state } = watched({ extra: { floorTurnCap: 20 } });
    const events = until(state, () => leaving(state), 60);
    expect(ofType(events, 'stuck')).toEqual([]);
  });

  it('gives way to the player’s retreat order at once', () => {
    const { state } = watched();
    turnsBack(state, [{ type: 'retreat' }]);
  });

  it('gives way to Fall back at once', () => {
    const { state } = watched();
    turnsBack(state, [{ type: 'setTactics', stance: 'tactic.fall_back' } as Command]);
  });

  // With the foe in sight a hurt party flees first, and the 40% rule wants nothing in sight.
  it('gives way to Cautious turning home hurt, once nothing is in sight', () => {
    const { state, foe } = watched({ stance: 'tactic.cautious' });
    remove(state, foe);
    hurt(state, 0.3);
    const events = turnsBack(state);
    expect(fired(events).map((e) => e.detail)).toContainEqual(expect.stringMatching(/down to \d+% of its HP/));
    expect(ofType(events, 'sectionEntered')).toEqual([]);
  });

  it('is not waited out by a Cautious party too hurt to go in', () => {
    const { state } = watched({ stance: 'tactic.cautious' });
    hurt(state, 0.65);
    turnsBack(state);
    expect(stageOf(state)).toBeUndefined();
  });

  it('gives way to a completed contract at once', () => {
    const { state } = watched({ extra: { contracts: ['contract.recover_relic'] } });
    addToInventory(member(state, 0), newItem(ITEM_EMBER_RELIQUARY.id, 1));
    turnsBack(state);
  });
});

describe('a generated bottom floor with monsters', () => {
  // Seed 9 ended in a retreat past the gate before the party waited for the enemy in sight to go.
  it('visits the section all the same', () => {
    const state = createRun(config({ depth: 1, extra: { monsters: true } }), 9);
    const events = until(state, () => runOver(state), 3000);
    expect(ofType(events, 'sectionEntered')).toHaveLength(1);
    expect(waits(events).length).toBeGreaterThan(0);
  });
});
