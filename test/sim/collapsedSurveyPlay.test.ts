/**
 * The Collapsed Survey played by the AI (ETH-307): the visit and its ambush, each stance on a mapped
 * floor, a relic there, and whole runs with the other sections. One run to a test.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS, CONTRACT_RECOVER_RELIC, DELVE_DESCEND_PERCENT, RECKLESS_DESCEND_PERCENT } from '../../src/content';
import { checkInvariants, createRun, explored, mapNextFloor, moveEntity, partyVisible, perceiveParty, runOver, step } from '../../src/sim';
import type { RunState, SimEvent } from '../../src/sim';
import { buildHeadlessConfig } from '../../tools/headless/config';
import { burrowers, config, D1, D2, D3, floorOf, member, NOTES, ofType, onlyTypes, sectionOf, SURVEY, surveyRun } from './collapsedSurveySetup';

afterEach(() => vi.restoreAllMocks());

/** For a call whose events the test doesn't read. */
const unheard = () => undefined;

/** Steps until `done` or the run ends, checking invariants now and then. */
function play(state: RunState, done: (next: readonly SimEvent[]) => boolean, limit = 4000): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < limit && !runOver(state); i++) {
    const next = step(state, []);
    events.push(...next);
    if (i % 50 === 0) expect(checkInvariants(state), `turn ${state.turn}`).toEqual([]);
    if (done(next)) break;
  }
  return events;
}

/** The party has seen the gate, so a stance that leaves a floor early knows of the survey. */
function sightGate(state: RunState): RunState {
  const lead = member(state, 0);
  const home = { ...lead.pos };
  moveEntity(state, lead.id, D1, sectionOf(state).approach);
  perceiveParty(state);
  moveEntity(state, lead.id, D1, home);
  return state;
}

const used = (events: readonly SimEvent[]) => ofType(events, 'encounterUsed').filter((e) => e.encounter === NOTES);
const leftFloorOne = (next: readonly SimEvent[]) => ofType(next, 'floorEntered').some((e) => e.floor === D2);

describe('a visit by the party itself', () => {
  beforeEach(() => onlyTypes(SURVEY));

  it.each(['tactic.steady', 'tactic.reckless'])('opens the gate, meets the ambush, reads the notes and finds the floor below mapped: %s', (stance) => {
    const state = sightGate(surveyRun(config({ stance, extra: { monsters: true } })));
    const events = play(state, leftFloorOne);
    const at = (type: SimEvent['type']) => events.findIndex((e) => e.type === type);
    expect(ofType(events, 'gateOpened')).toHaveLength(1);
    expect(ofType(events, 'ambushSprung')).toHaveLength(1);
    expect(used(events)).toHaveLength(1);
    expect(at('ambushSprung')).toBeLessThan(at('encounterUsed'));
    expect(ofType(events, 'floorMapped').map((e) => e.floor)).toEqual([D2]);
  });

  it.each(['tactic.steady', 'tactic.plunder', 'tactic.cautious'])('reads the notes only once no awake burrower is in view: %s', (stance) => {
    const state = surveyRun(config({ stance, extra: { monsters: true } }));
    const inView: number[] = [];
    const events = play(state, (next) => {
      if (used(next).length > 0) {
        const seen = partyVisible(state, D1);
        inView.push(burrowers(state).filter((b) => b.monster?.asleep !== true && seen.get(b.pos.x, b.pos.y) === 1).length);
      }
      return leftFloorOne(next);
    });
    expect(ofType(events, 'ambushSprung')).toHaveLength(1);
    expect(inView).toEqual([0]);
    expect(ofType(events, 'ruleFired').some((e) => e.action === 'act.use_section_reward' && e.detail.includes('before reading the survey notes'))).toBe(true);
  });

  it('springs once even when a hurt member flees it', () => {
    const state = surveyRun(config({ extra: { monsters: true } }));
    const events = play(state, (next) => ofType(next, 'ambushSprung').length > 0);
    expect(burrowers(state).length).toBeGreaterThan(0);
    // No healing for anyone, so the hurt one has to run.
    for (let i = 0; i < state.party.length; i++) {
      const each = member(state, i);
      if (each.inventory !== undefined) each.inventory.items = [];
      delete each.adventurer?.abilities;
    }
    // The third in line: the burrowers are near enough to it to run from.
    const hurt = member(state, 2);
    hurt.actor.hp = 1 + Math.floor(hurt.actor.hp * 0.1);
    events.push(...play(state, leftFloorOne));
    expect(ofType(events, 'ruleFired').some((e) => e.actor === hurt.id && e.action === 'act.flee')).toBe(true);
    expect(ofType(events, 'ambushSprung')).toHaveLength(1);
    expect(sectionOf(state).ambush).toBeUndefined();
  });

  it('leaves the gate shut and the camp unsprung without the chart', () => {
    const state = surveyRun(config({ extra: { monsters: true, openSections: [] } }));
    const events = play(state, leftFloorOne);
    expect(ofType(events, 'gateOpened')).toEqual([]);
    expect(ofType(events, 'ambushSprung')).toEqual([]);
    expect(sectionOf(state).stored).toBeDefined();
  });
});

describe('each stance on a mapped floor', () => {
  /** A run whose second floor is mapped from the start, not the bottom, played until the party leaves it. */
  it.each(['tactic.cautious', 'tactic.steady', 'tactic.reckless', 'tactic.delve', 'tactic.plunder'])('still explores it by what it has seen: %s', (stance) => {
    const state = createRun(config({ stance, depth: 3, extra: { bonusSections: 'none' } }), 3);
    mapNextFloor(state, D1, state.party[0] as number, unheard);
    let share = 0;
    const events = play(state, (next) => {
      const gone = ofType(next, 'floorEntered').some((e) => e.floor === D3);
      // Taken as the first one leaves: only what has been seen by then.
      if (gone) share = explored(state, D2).fraction;
      return gone;
    });
    expect(ofType(events, 'floorMapped')).toHaveLength(1);
    expect(floorOf(state, D3)).toBeDefined();
    const least = stance === 'tactic.delve' ? DELVE_DESCEND_PERCENT : stance === 'tactic.reckless' ? RECKLESS_DESCEND_PERCENT : 99;
    expect(share * 100).toBeGreaterThanOrEqual(least);
  });
});

describe('a contract relic on a mapped floor', () => {
  beforeEach(() => onlyTypes(SURVEY));

  it.each(['tactic.steady', 'tactic.delve'])('is still found: %s', (stance) => {
    // Shut gates: the party goes straight down, to the bottom floor, where the relic lies.
    const state = surveyRun(config({ stance, extra: { openSections: [], contracts: [CONTRACT_RECOVER_RELIC.id] } }));
    mapNextFloor(state, D1, state.party[0] as number, unheard);
    const events = play(state, (next) => ofType(next, 'contractCompleted').length > 0);
    expect(ofType(events, 'floorMapped')).toHaveLength(1);
    expect(ofType(events, 'contractCompleted')).toHaveLength(1);
  });
});

describe('the survey with the other sections', () => {
  const RUNS = ['tactic.steady', 'tactic.reckless'].flatMap((stance) => [1, 2].map((seed) => ({ stance, seed })));

  it.each(RUNS)('keeps every invariant through a run: $stance, seed $seed', ({ stance, seed }) => {
    const all = BONUS_SECTIONS.all().map((d) => d.id);
    expect(all).toContain(SURVEY);
    const base = buildHeadlessConfig({ preset: 'progressed', bonusSections: 'all', tactics: 'base', openSections: true } as never);
    const state = createRun({ ...base, openSections: all, tactics: { ...base.tactics, stance } }, seed);
    for (let i = 0; i < 6000 && !runOver(state); i++) {
      const events = step(state, []);
      if (i % 25 === 0 || events.some((e) => e.type === 'floorEntered' || e.type === 'floorMapped' || e.type === 'ambushSprung' || e.type === 'encounterUsed')) {
        expect(checkInvariants(state), `${stance} seed ${seed} turn ${state.turn}`).toEqual([]);
      }
    }
  });
});
