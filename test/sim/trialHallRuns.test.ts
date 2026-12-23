/** How the AI takes the Trial Hall's challenge (ETH-308): every stance on one seed, declining and the champion out of sight. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TACTICS } from '../../src/content';
import { checkInvariants, doneWithReward, moveEntity, runOver, sectionVerdict, snapshot, step, strikeDecline } from '../../src/sim';
import type { ActorEntity, AiActor, Entity, RunState, SimEvent } from '../../src/sim';
import { statValue } from '../../src/sim/stats/getStat';
import { BONUS_SECTIONS } from '../../src/content';
import { champion, config, D1, hallRun, member, monsters, ofType, onlyHall, SECOND, stageOf, strike } from './trialHallSetup';

const STANCES = TACTICS.all().filter((t) => t.axis === 'stance').map((t) => t.id);
const NEVER = ['tactic.delve', 'tactic.fall_back'];

let seed = 0;

beforeAll(() => {
  onlyHall();
  seed = hallRun().seed;
  vi.restoreAllMocks();
});
afterEach(() => vi.restoreAllMocks());

const hall = (stance = 'tactic.steady'): RunState => {
  onlyHall();
  return hallRun(config({ stance }), seed);
};

/** Steps until `done` or the run ends, checking invariants now and then. */
function play(state: RunState, done: (events: readonly SimEvent[]) => boolean = () => false, limit = 4000): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < limit && !runOver(state); i++) {
    const next = step(state, []);
    events.push(...next);
    if (i % 50 === 0 || next.some((e) => e.type === 'encounterUsed' || e.type === 'prizeWon')) expect(checkInvariants(state), `turn ${state.turn}`).toEqual([]);
    if (done(next)) return events;
  }
  return events;
}

const setHp = (state: RunState, i: number, percent: number): void => {
  const m = member(state, i);
  m.actor.hp = Math.max(1, Math.floor((statValue(state, m, 'hp') * percent) / 100));
};

/** Takes every potion and ration away, so hurt stays hurt. */
const emptyPacks = (state: RunState): void => {
  for (const id of state.party) {
    const bag = state.entities[id]?.inventory;
    if (bag !== undefined) bag.items = [];
  }
};

describe('each stance on one seed', () => {
  it.each(STANCES)('gets through the whole run: %s', (stance) => {
    const state = hall(stance);
    const events = play(state);
    expect(runOver(state)).toBe(true);
    expect(ofType(events, 'stuck')).toEqual([]);
    const struck = ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.challenge_stone').length;
    expect(struck).toBe(NEVER.includes(stance) ? 0 : 1);
    expect(ofType(events, 'prizeWon')).toHaveLength(struck);
  });

  it('shows nothing of the champion before it is called', () => {
    const state = hall();
    const events = play(state, (next) => next.some((e) => e.type === 'sectionEntered'));
    expect(JSON.stringify([events, snapshot(state).floor.actors])).not.toMatch(/trial_champion|trial_second/);
  });
});

describe('declining the challenge', () => {
  const entered = (stance: string): RunState => {
    const state = hall(stance);
    play(state, (next) => next.some((e) => e.type === 'sectionEntered'));
    emptyPacks(state);
    return state;
  };

  it('leaves the stone unstruck with someone below the line they flee at, and says why, without stalling', () => {
    const state = entered('tactic.steady');
    setHp(state, 2, 5);
    expect(strikeDecline(state, member(state, 0), BONUS_SECTIONS.get('section.trial_hall'))).toContain('at which they flee');
    const events = play(state, () => {
      // Kept hurt: natural recovery would otherwise make them fit again while the party explores.
      if (stageOf(state) === 'inside') setHp(state, 2, 5);
      return false;
    });
    expect(runOver(state)).toBe(true);
    expect(ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.challenge_stone')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'sectionLeft').map((e) => e.reason)).toEqual([expect.stringContaining('the challenge stone stays unstruck')]);
    expect(ofType(events, 'ruleFired').some((e) => e.skipped?.some((s) => s.startsWith('not striking the challenge stone (')) === true)).toBe(true);
  });

  it('is checked again at the stone: Cautious declines below its entry line', () => {
    const state = entered('tactic.cautious');
    for (let i = 0; i < state.party.length; i++) setHp(state, i, 60);
    const lead = member(state, 0);
    const def = BONUS_SECTIONS.get('section.trial_hall');
    expect(sectionVerdict(state, lead, def).enter).toBe(false);
    expect(strikeDecline(state, lead, def)).toContain('or more');
  });

  it('does not stop a possessed adventurer', () => {
    const state = hall('tactic.delve');
    for (let i = 0; i < state.party.length; i++) setHp(state, i, 5);
    expect(ofType(strike(state), 'encounterSpawned')).toHaveLength(1);
  });
});

describe('after striking', () => {
  it('keeps the visit open while the champion lives, under a stance that leaves once the reward is claimed', () => {
    const state = hall('tactic.reckless');
    strike(state);
    const def = BONUS_SECTIONS.get('section.trial_hall');
    // The strike is seen on the next look.
    step(state, [{ type: 'release', actor: member(state, 1).id }]);
    expect(doneWithReward(state, member(state, 0), def)).toBeNull();
    (champion(state) as ActorEntity).actor.hp = 0;
    play(state, (next) => next.some((e) => e.type === 'prizeWon'));
    expect(doneWithReward(state, member(state, 0), def)).toContain('leaves once the reward is claimed');
  });

  it('pays nothing for a champion left alive', () => {
    const state = hall();
    strike(state);
    const boss = champion(state) as ActorEntity;
    // The order is given at once, and the champion is kept on its feet all the way out.
    const full = boss.actor.hp;
    const events = step(state, [{ type: 'release', actor: member(state, 1).id }, { type: 'retreat' }]);
    events.push(...play(state, () => {
      boss.actor.hp = full;
      return false;
    }));
    expect(runOver(state)).toBe(true);
    expect(ofType(events, 'prizeWon')).toEqual([]);
    expect(ofType(events, 'fragmentsAwarded')).toEqual([]);
    expect(state.domains.run.trackers['track.xp']).not.toHaveProperty('trialMastery');
  });

  it('does not stall with the champion alive and out of sight', () => {
    const state = hall();
    play(state, (next) => next.some((e) => e.type === 'encounterSpawned'));
    for (const s of monsters(state, SECOND)) (s as ActorEntity).actor.hp = 0;
    const boss = champion(state) as AiActor;
    // Far off on the main floor, and never moving, so it neither comes nor is seen.
    const stairs = Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'stairs' && e.feature.dir === 'up') as Entity;
    boss.ai.rules = [];
    delete boss.monster?.groupId;
    delete boss.monster?.alert;
    moveEntity(state, boss.id, D1, stairs.pos);
    const events = play(state);
    expect(runOver(state)).toBe(true);
    // It waits at the stone, gives the visit up and goes on.
    expect(ofType(events, 'sectionGivenUp')).toEqual([expect.objectContaining({ reason: 'stuck' })]);
    expect(ofType(events, 'ruleFired').some((e) => e.detail.includes('waiting in the Trial Hall for the champion'))).toBe(true);
  });
});
