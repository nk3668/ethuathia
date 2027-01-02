/**
 * Decision prompts (ETH-226) at a Reach's reward: the Trial Hall's challenge stone and the Cold
 * Crucible's anvil. An answer goes against the stance, and never against the flee line.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BONUS_SECTIONS } from '../../src/content';
import { checkInvariants, runOver, snapshot, step, strikeDecline } from '../../src/sim';
import type { Command, PromptView, RunState, SimEvent } from '../../src/sim';
import { temperChoice } from '../../src/sim/floors/temper';
import { statValue } from '../../src/sim/stats/getStat';
import { anvilDef, anvilOf, config as crucibleConfig, crucibleRun, guardianOf, kill, member as smith, onlyCrucible, place } from './coldCrucibleSetup';
import { performAction, validateAction } from '../../src/sim/actions';
import { config as hallConfig, hallRun, member, ofType, onlyHall, stageOf, strike } from './trialHallSetup';

afterEach(() => vi.restoreAllMocks());

const reward = (state: RunState): PromptView | undefined => snapshot(state).domains.prompts.open.find((p) => p.kind === 'reward');
const answer = (id: string, choice: string): Command => ({ type: 'answerPrompt', prompt: id, choice });
const used = (events: readonly SimEvent[], encounter: string) => ofType(events, 'encounterUsed').filter((e) => e.encounter === encounter);

/** Steps until `done` or the run ends, keeping `keep` true on the way. */
function play(state: RunState, done: (events: readonly SimEvent[]) => boolean, keep: () => void = () => undefined, limit = 4000): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < limit && !runOver(state); i++) {
    keep();
    const next = step(state, []);
    events.push(...next);
    if (i % 50 === 0) expect(checkInvariants(state)).toEqual([]);
    if (done(next)) break;
  }
  return events;
}

const setHp = (state: RunState, i: number, percent: number): void => {
  const m = member(state, i);
  m.actor.hp = Math.max(1, Math.floor((statValue(state, m, 'hp') * percent) / 100));
};
const emptyPacks = (state: RunState): void => {
  for (const id of state.party) {
    const bag = state.entities[id]?.inventory;
    if (bag !== undefined) bag.items = [];
  }
};

describe('the challenge stone', () => {
  const STONE = 'encounter.challenge_stone';
  let seed = 0;
  /** A run stopped on the step that asked about the stone. */
  function atPrompt(stance = 'tactic.steady'): { state: RunState; view: PromptView } {
    onlyHall();
    if (seed === 0) seed = hallRun().seed;
    const state = hallRun(hallConfig({ stance, extra: { prompts: true } }), seed);
    play(state, (next) => next.some((e) => e.type === 'promptOpened' && e.kind === 'reward'));
    emptyPacks(state);
    return { state, view: reward(state) as PromptView };
  }
  const def = () => BONUS_SECTIONS.get('section.trial_hall');

  it('is asked on the visit, with the stance’s choice marked', () => {
    const { state, view } = atPrompt();
    expect(stageOf(state)).toBe('inside');
    expect(view).toMatchObject({ id: 'reward:d1', title: 'Challenge stone', answer: null, stance: { choice: 'strike', reason: 'Steady always goes in' } });
    expect(view.choices.map((c) => c.label)).toEqual(['Strike', 'Leave alone']);
  });

  it('“Leave alone” keeps Steady from striking, and says it was your choice', () => {
    const { state, view } = atPrompt();
    const events = step(state, [answer(view.id, 'leave')]);
    events.push(...play(state, () => false));
    expect(used(events, STONE)).toEqual([]);
    expect(ofType(events, 'sectionLeft').map((e) => e.reason)).toEqual(['the challenge stone is left alone: your choice']);
    expect(ofType(events, 'promptClosed').find((e) => e.kind === 'reward')?.reason).toBeUndefined();
  });

  it('“Strike” overrides the entry rule: Cautious strikes below the HP it goes in at', () => {
    const { state, view } = atPrompt('tactic.cautious');
    const hurt = () => state.party.forEach((_, i) => setHp(state, i, 60));
    hurt();
    expect(strikeDecline(state, member(state, 0), def())).not.toBeNull();
    const events = step(state, [answer(view.id, 'strike')]);
    expect(strikeDecline(state, member(state, 0), def())).toBeNull();
    events.push(...play(state, (next) => used(next, STONE).length > 0, () => stageOf(state) === 'inside' && hurt()));
    expect(used(events, STONE)).toHaveLength(1);
  });

  /** A run that was told to go in at the gate, stopped where the stone asks. */
  function sentIn(stance: string): { state: RunState; view: PromptView } {
    onlyHall();
    if (seed === 0) seed = hallRun().seed;
    const state = hallRun(hallConfig({ stance, extra: { prompts: true } }), seed);
    for (let i = 0; i < 600 && snapshot(state).domains.prompts.open.length === 0; i++) step(state, []);
    step(state, [answer('reach:d1', 'go')]);
    play(state, (next) => next.some((e) => e.type === 'promptOpened' && e.kind === 'reward'));
    emptyPacks(state);
    return { state, view: reward(state) as PromptView };
  }

  it('keeps Cautious’s HP rule at the stone after “Go in”', () => {
    const { state } = sentIn('tactic.cautious');
    const hurt = () => state.party.forEach((_, i) => setHp(state, i, 57));
    hurt();
    step(state, []);
    expect(reward(state)?.stance).toMatchObject({ choice: 'leave' });
    expect(reward(state)?.stance.reason).toContain('Cautious goes in at');
    const events = play(state, () => false, () => stageOf(state) === 'inside' && hurt());
    expect(used(events, STONE)).toEqual([]);
  });

  it('takes “Go in” as “Strike” under Delve, which has no rule there', () => {
    const { state, view } = sentIn('tactic.delve');
    expect(view.stance).toEqual({ choice: 'strike', reason: 'you sent the party in, and Delve has no rule for the stone' });
    const events = play(state, (next) => used(next, STONE).length > 0);
    expect(used(events, STONE)).toHaveLength(1);
  });

  it('doesn’t credit the stance with a blow the player struck', () => {
    const { state } = atPrompt();
    const events = strike(state, 0);
    for (let i = 0; i < 3 && used(events, STONE).length === 0; i++) events.push(...step(state, []));
    expect(used(events, STONE)).toHaveLength(1);
    const closed = ofType(events, 'promptClosed').filter((e) => e.kind === 'reward');
    expect(closed.map((e) => e.reason)).toEqual([undefined]);
  });

  it('never overrides the flee line', () => {
    const { state, view } = atPrompt();
    step(state, [answer(view.id, 'strike')]);
    setHp(state, 2, 5);
    expect(strikeDecline(state, member(state, 0), def())?.reason).toContain('at which they flee');
    const events = play(state, () => false, () => stageOf(state) === 'inside' && setHp(state, 2, 5));
    expect(used(events, STONE)).toEqual([]);
  });

  it('can be changed until the stone is struck, and no later', () => {
    const { state, view } = atPrompt();
    step(state, [answer(view.id, 'leave'), answer(view.id, 'strike')]);
    expect(reward(state)?.answer).toBe('strike');
    play(state, (next) => used(next, STONE).length > 0);
    expect(reward(state)).toBeUndefined();
    expect(ofType(step(state, [answer(view.id, 'leave')]), 'commandRejected').map((e) => e.reason)).toEqual(['There is nothing to decide there']);
  });

  it('credits the stance with the blow when nobody answered', () => {
    const { state } = atPrompt();
    const events = play(state, (next) => next.some((e) => e.type === 'promptClosed' && e.kind === 'reward'));
    expect(ofType(events, 'promptClosed').filter((e) => e.kind === 'reward')).toEqual([expect.objectContaining({ choice: 'strike', reason: 'Steady always goes in' })]);
  });
});

describe('the Quench Anvil', () => {
  function atPrompt(stance = 'tactic.steady'): { state: RunState; view: PromptView } {
    onlyCrucible();
    const state = crucibleRun(crucibleConfig({ stance, extra: { prompts: true } }));
    play(state, (next) => next.some((e) => e.type === 'promptOpened' && e.kind === 'reward'));
    return { state, view: reward(state) as PromptView };
  }

  it.each([true, false])('respects a protected weapon unless the player answers the anvil prompt (%s)', (answered) => {
    const { state, view } = atPrompt();
    const actor = smith(state, 0);
    actor.inventory = { items: [], equipped: { mainHand: { def: 'item.flanged_mace', qty: 1, chosen: 'keep',
      blessing: 'cursed', enchantments: [{ id: 'enchant.wild_swing', level: 1 }] } } };
    actor.actor.hp = statValue(state, actor, 'hp');
    if (answered) step(state, [answer(view.id, 'weapons')]);
    const anvil = anvilOf(state);
    kill(state, guardianOf(state));
    place(state, 0, { ...anvil.pos, x: anvil.pos.x - 1 });
    const choice = temperChoice(state, actor, anvilDef());
    if (choice === null) throw Error('missing anvil choice');
    const request = { id: 'interact', choice: choice.id, pos: anvil.pos } as const;
    expect(validateAction(state, actor, request)).toBeNull();
    const events: SimEvent[] = [];
    performAction(state, actor, request, (e) => events.push({ ...e, turn: state.turn } as SimEvent));
    expect(used(events, anvilDef().id)).toHaveLength(1);
    expect(actor.inventory.equipped?.mainHand?.blessing).toBe(answered ? undefined : 'cursed');
    expect(actor.inventory.equipped?.mainHand?.enchant).toBe(answered ? 1 : undefined);
    if (!answered) expect(ofType(events, 'temperSalvaged').some((e) => e.actor === actor.id)).toBe(true);
  });

  it('asks which to temper, and the answer is the one the party takes', () => {
    const { state, view } = atPrompt();
    expect(view).toMatchObject({ title: 'Quench Anvil', stance: { choice: 'weapons', reason: 'Steady takes weapons' } });
    expect(view.choices.map((c) => c.id)).toEqual(['weapons', 'armor']);
    step(state, [answer(view.id, 'armor')]);
    expect(temperChoice(state, smith(state, 0), anvilDef())).toEqual({ id: 'armor', why: 'Your choice' });
    // The stance's own choice doesn't move with the answer.
    expect(reward(state)?.stance.choice).toBe('weapons');
    step(state, [answer(view.id, 'weapons')]);
    expect(temperChoice(state, smith(state, 0), anvilDef())).toEqual({ id: 'weapons', why: 'Your choice' });
  });

  it('takes armor for Cautious, or weapons when told', () => {
    const { state, view } = atPrompt('tactic.cautious');
    expect(view.stance.choice).toBe('armor');
    step(state, [answer(view.id, 'weapons')]);
    expect(temperChoice(state, smith(state, 0), anvilDef())?.id).toBe('weapons');
  });
});
