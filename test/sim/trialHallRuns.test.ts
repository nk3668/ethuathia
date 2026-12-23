/** How the AI takes the Trial Hall's challenge (ETH-308): every stance on one seed, declining and the champion out of sight. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TACTICS } from '../../src/content';
import { checkInvariants, doneWithReward, moveEntity, perceiveParty, runOver, sectionVerdict, snapshot, spawnMonster, step, strikeDecline, Terrain } from '../../src/sim';
import type { Pos } from '../../src/core';
import type { ActorEntity, AiActor, Entity, RunState, SimEvent } from '../../src/sim';
import { statValue } from '../../src/sim/stats/getStat';
import { BONUS_SECTIONS } from '../../src/content';
import { champion, config, D1, hallRun, member, monsters, ofType, onlyHall, SECOND, stageOf, stoneOf, strike } from './trialHallSetup';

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
    expect(strikeDecline(state, member(state, 0), BONUS_SECTIONS.get('section.trial_hall'))?.reason).toContain('at which they flee');
    const events = play(state, () => {
      // Kept hurt: natural recovery would otherwise make them fit again while the party explores.
      if (stageOf(state) === 'inside') setHp(state, 2, 5);
      return false;
    });
    expect(runOver(state)).toBe(true);
    expect(ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.challenge_stone')).toEqual([]);
    expect(ofType(events, 'stuck')).toEqual([]);
    expect(ofType(events, 'sectionLeft').map((e) => e.reason)).toEqual([expect.stringContaining('the challenge stone is left alone')]);
    expect(ofType(events, 'ruleFired').some((e) => e.skipped?.some((s) => s.startsWith('not striking the challenge stone (')) === true)).toBe(true);
  });

  it('is checked again at the stone: Cautious walks in, declines below its entry line and leaves it', () => {
    const state = entered('tactic.cautious');
    const hurt = (percent: number): void => state.party.forEach((_, i) => setHp(state, i, percent));
    hurt(60);
    const lead = member(state, 0);
    const def = BONUS_SECTIONS.get('section.trial_hall');
    expect(sectionVerdict(state, lead, def).enter).toBe(false);
    expect(strikeDecline(state, lead, def)?.reason).toContain('or more, and the party has');
    const events = play(state, () => {
      if (stageOf(state) === 'inside') hurt(60);
      return false;
    });
    expect(runOver(state)).toBe(true);
    expect(ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.challenge_stone')).toEqual([]);
    expect(ofType(events, 'encounterSpawned')).toEqual([]);
    expect(ofType(events, 'sectionLeft').map((e) => e.reason)).toEqual([expect.stringContaining('the challenge stone is left alone: Cautious')]);
  });

  it('says it once: one wording while HP moves inside, nothing after the visit', () => {
    const state = entered('tactic.cautious');
    const wordings = new Set<string>();
    const afterwards: string[] = [];
    let turn = 0;
    const events: SimEvent[] = [];
    for (; turn < 4000 && !runOver(state); turn++) {
      const inside = stageOf(state) === 'inside';
      // A different reading every turn.
      if (turn < 400) state.party.forEach((_, i) => setHp(state, i, 55 + (turn % 15)));
      const next = step(state, []);
      events.push(...next);
      const skips = ofType(next, 'ruleFired').flatMap((e) => e.skipped ?? []).filter((s) => s.startsWith('not striking'));
      for (const s of skips) {
        if (inside) wordings.add(s);
        if (stageOf(state) === 'done' && !inside) afterwards.push(s);
      }
    }
    expect([...wordings]).toEqual(['not striking the challenge stone (Cautious goes in at 70% HP or more)']);
    expect(afterwards).toEqual([]);
    expect(stageOf(state)).toBe('done');
    expect(ofType(events, 'sectionLeft')).toHaveLength(1);
  });

  it('does not stop a possessed adventurer', () => {
    const state = hall('tactic.delve');
    for (let i = 0; i < state.party.length; i++) setHp(state, i, 5);
    expect(ofType(strike(state), 'encounterSpawned')).toHaveLength(1);
  });
});

describe('before striking', () => {
  const entered = (): RunState => {
    const state = hall('tactic.reckless');
    play(state, (next) => next.some((e) => e.type === 'sectionEntered'));
    return state;
  };
  const struck = (events: readonly SimEvent[]) => ofType(events, 'encounterUsed').filter((e) => e.encounter === 'encounter.challenge_stone');
  /** Puts members `who` beside the stone, where they see it. */
  const besideStone = (state: RunState, who: readonly number[]): void => {
    const stone = stoneOf(state).pos;
    for (const i of who) moveEntity(state, member(state, i).id, D1, { x: stone.x - 1, y: stone.y - 1 + i });
    perceiveParty(state);
  };

  it('waits at the stone for a straggler, then strikes', () => {
    const state = entered();
    const stairs = Object.values(state.entities).find((e) => e.floor === D1 && e.feature?.kind === 'stairs' && e.feature.dir === 'up') as Entity;
    const late = member(state, 2);
    const pin = (): void => moveEntity(state, late.id, D1, stairs.pos);
    pin();
    besideStone(state, [0, 1]);
    const held = play(
      state,
      () => {
        pin();
        return false;
      },
      8,
    );
expect(held.some((e) => e.type === 'ruleFired' && e.detail.includes('waiting at the challenge stone for Oren'))).toBe(true);
    expect(struck(held)).toEqual([]);
    expect(struck(play(state, (next) => struck(next).length > 0, 200))).toHaveLength(1);
  });

  it('goes after an enemy in sight that is beside nobody, then strikes', () => {
    const state = entered();
    const lead = member(state, 0);
    besideStone(state, [0, 1, 2]);
    const { width, cells } = (state.floors[D1] as RunState['floors'][string]).terrain;
    const stone = stoneOf(state).pos;
    const far = (p: Pos) => state.party.every((_, i) => Math.max(Math.abs(member(state, i).pos.x - p.x), Math.abs(member(state, i).pos.y - p.y)) > 2);
    const seen = (p: Pos) => Math.max(Math.abs(lead.pos.x - p.x), Math.abs(lead.pos.y - p.y)) <= 5;
    const at = Array.from({ length: cells.length }, (_, i) => ({ x: i % width, y: Math.floor(i / width) })).find(
      (p) => cells[p.y * width + p.x] === Terrain.Floor && (p.x !== stone.x || p.y !== stone.y) && far(p) && seen(p),
    ) as Pos;
    const foe = spawnMonster(state, 'monster.plinth_colossus', D1, at) as AiActor;
    foe.ai.rules = [];
    const full = foe.actor.hp;
    const keep = (): void => {
      foe.actor.hp = full;
    };
    perceiveParty(state);
    const held = step(state, []);
    expect(lead.ai.memory.threats.map((t) => t.id)).toContain(foe.id);
    held.push(
      ...play(
        state,
        () => {
          keep();
          return false;
        },
        30,
      ),
    );
    expect(struck(held)).toEqual([]);
    foe.actor.hp = 0;
    expect(struck(play(state, (next) => struck(next).length > 0, 300))).toHaveLength(1);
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
    expect(ofType(events, 'ruleFired').some((e) => e.detail.includes('waiting in the Trial Hall for the trial champion'))).toBe(true);
  });
});
