/**
 * Decision prompts (ETH-226) on hand-built maps with fixed seeds: entering a Reach, a guarded cache
 * and a route fork. Each answer goes against a stance that would choose the other.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { FEATURE_CACHE, FEATURE_STAIRS_DOWN, STANCE_CAUTIOUS } from '../../src/content';
import { addEntity, checkInvariants, createRun, getEntity, moveEntity, perceiveParty, runOver, snapshot, step, tallyOptionHits } from '../../src/sim';
import type { AiActor, Command, EntityId, PromptView, RunState, SimEvent } from '../../src/sim';
import { statValue } from '../../src/sim/stats/getStat';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';
import { withoutClassAbilities } from '../setup/noClassAbilities';
import { floorsWalked, handBuilt, hero, possess, start } from './forkSetup';
import { member, ofType, sectionOf, setup, stageOf, until } from './sectionVisitSetup';
import type { SetupOptions } from './sectionVisitSetup';

beforeAll(() => registerTestSection());
withoutClassAbilities();

const open = (state: RunState): PromptView[] => snapshot(state).domains.prompts.open;
const prompt = (state: RunState, kind: PromptView['kind']): PromptView | undefined => open(state).find((p) => p.kind === kind);
const answer = (id: string, choice: string | null): Command => ({ type: 'answerPrompt', prompt: id, choice });
const rejections = (events: readonly SimEvent[]) => ofType(events, 'commandRejected').map((e) => e.reason);
const NOTHING = 'There is nothing to decide there';

/** Steps to the end of the floor or the run, checking invariants. */
function finish(state: RunState): SimEvent[] {
  return until(state, (next) => {
    expect(checkInvariants(state)).toEqual([]);
    return runOver(state) || ofType(next, 'floorEntered').length > 0;
  });
}

describe('entering a Reach', () => {
  const reach = (options: SetupOptions = {}): RunState => setup({ ...options, extra: { prompts: true, ...options.extra } });

  /** Runs one step, which opens the prompt. */
  function asked(options: SetupOptions = {}): { state: RunState; view: PromptView } {
    const state = reach(options);
    const events = step(state, []);
    expect(ofType(events, 'promptOpened').map((e) => [e.kind, e.section])).toContainEqual(['reach', TEST_SECTION_ID]);
    return { state, view: prompt(state, 'reach') as PromptView };
  }

  const hurt = (state: RunState, percent: number): void =>
    state.party.forEach((_, i) => {
      const m = member(state, i);
      m.actor.hp = Math.max(1, Math.floor((statValue(state, m, 'hp') * percent) / 100));
    });

  it('marks what the stance would do, and why', () => {
    expect(asked().view).toMatchObject({ answer: null, stance: { choice: 'go', reason: 'Steady always goes in' } });
    expect(asked({ stance: 'tactic.delve' }).view.stance).toEqual({ choice: 'pass', reason: 'Delve never goes in' });
  });

  it('says when “Go in” goes in, on the lowest floor too', () => {
    for (const depth of [1, 2]) {
      expect(asked({ depth }).view.choices[0]?.hint).toBe('The party goes in once it knows the stairs down, or on the lowest floor once it has explored the rest.');
    }
  });

  it('“Go in” takes a stance that never goes in through the gate', () => {
    const { state, view } = asked({ stance: 'tactic.delve' });
    const events = step(state, [answer(view.id, 'go')]);
    events.push(...finish(state));
    expect(ofType(events, 'sectionEntered')).toHaveLength(1);
    expect(ofType(events, 'promptAnswered').map((e) => e.choice)).toEqual(['go']);
    // The player decided, so the close says nothing.
    expect(ofType(events, 'promptClosed').find((e) => e.kind === 'reach')?.reason).toBeUndefined();
  });

  it('“Go in” takes Cautious in below its HP line', () => {
    const state = reach({ stance: STANCE_CAUTIOUS.id });
    hurt(state, 50);
    step(state, []);
    const view = prompt(state, 'reach') as PromptView;
    expect(view.stance.choice).toBe('pass');
    const events = step(state, [answer(view.id, 'go')]);
    for (let i = 0; i < 600 && ofType(events, 'sectionEntered').length === 0; i++) {
      hurt(state, 50);
      events.push(...step(state, []));
    }
    expect(ofType(events, 'sectionEntered')).toHaveLength(1);
  });

  it('“Pass” keeps a stance that goes in out of it, and says it was your choice', () => {
    const { state, view } = asked();
    const events = step(state, [answer(view.id, 'pass')]);
    events.push(...finish(state));
    expect(ofType(events, 'sectionEntered')).toEqual([]);
    expect(ofType(events, 'gateOpened')).toEqual([]);
    expect(ofType(events, 'ruleFired').some((e) => e.detail.includes('(your choice)'))).toBe(true);
    expect(ofType(events, 'promptClosed').find((e) => e.kind === 'reach')?.reason).toBeUndefined();
  });

  it('credits the stance, with its reason, when nobody answered', () => {
    const { state } = asked({ stance: 'tactic.delve' });
    const events = finish(state);
    // The rest of the party follows the first one down.
    for (let i = 0; i < 60; i++) events.push(...step(state, []));
    expect(ofType(events, 'promptClosed')).toEqual([expect.objectContaining({ kind: 'reach', choice: 'pass', reason: 'Delve never goes in' })]);
    expect(open(state)).toEqual([]);
  });

  it('can be changed until the party is inside, and no later', () => {
    const { state, view } = asked();
    step(state, [answer(view.id, 'pass')]);
    step(state, []);
    expect(stageOf(state)).toBeUndefined();
    step(state, [answer(view.id, 'go')]);
    until(state, () => stageOf(state) === 'gathering');
    // Called off on the way to the gate, then taken up again.
    step(state, [answer(view.id, 'pass')]);
    expect(stageOf(state)).toBeUndefined();
    step(state, [answer(view.id, 'go')]);
    until(state, () => stageOf(state) === 'inside');
    expect(prompt(state, 'reach')).toBeUndefined();
    expect(rejections(step(state, [answer(view.id, 'pass')]))).toEqual([NOTHING]);
    expect(stageOf(state)).toBe('inside');
  });

  it('doesn’t credit the stance with a gate the player passed', () => {
    const { state } = asked({ stance: 'tactic.delve' });
    const lead = member(state, 0);
    step(state, [{ type: 'possess', actor: lead.id }]);
    const stairs = Object.values(state.entities).find((e) => e.floor === 'd1' && e.def === FEATURE_STAIRS_DOWN.id);
    moveEntity(state, lead.id, 'd1', { ...(stairs as { pos: { x: number; y: number } }).pos });
    // The player takes the lead down and lets go; the rest follow by themselves.
    const events = step(state, [{ type: 'playerAction', actor: lead.id, action: { id: 'stairs', dir: 'down' } }]);
    expect(lead.floor).toBe('d2');
    events.push(...step(state, [{ type: 'release', actor: lead.id }]));
    for (let i = 0; i < 400 && ofType(events, 'promptClosed').length === 0; i++) events.push(...step(state, []));
    expect(ofType(events, 'promptClosed').map((e) => [e.kind, e.reason])).toEqual([['reach', undefined]]);
  });

  it('asks only once', () => {
    const { state } = asked();
    const events = finish(state);
    expect(ofType(events, 'promptOpened').filter((e) => e.kind === 'reach')).toEqual([]);
  });

  it('asks nothing about a gate the guild has no chart for, or that nobody has seen, and a refusal says no more', () => {
    const uncharted = reach({ extra: { openSections: [] } });
    step(uncharted, []);
    expect(open(uncharted)).toEqual([]);
    const seeded = reach();
    // The same floor with its party's memory as a fresh run has it: the gate not yet seen.
    const unseen = createRun(seeded.config, seeded.seed);
    step(unseen, []);
    expect(prompt(unseen, 'reach')).toBeUndefined();
    const refusals = [uncharted, unseen].map((s) => rejections(step(s, [answer('reach:d1', 'go')])));
    expect(refusals).toEqual([[NOTHING], [NOTHING]]);
    expect(rejections(step(uncharted, [answer('reach:d9', 'go')]))).toEqual([NOTHING]);
  });

  it('is not asked while the player controls the lead', () => {
    const state = reach();
    const lead = member(state, 0);
    step(state, [{ type: 'possess', actor: lead.id }]);
    for (let i = 0; i < 3; i++) step(state, [{ type: 'playerAction', actor: lead.id, action: { id: 'wait' } }]);
    expect(state.domains.prompts.moments).toBeUndefined();
    step(state, [{ type: 'release', actor: lead.id }]);
    expect(prompt(state, 'reach')).toBeDefined();
    // Taken over again, it leaves the screen and takes no answer.
    step(state, [{ type: 'possess', actor: lead.id }]);
    expect(prompt(state, 'reach')).toBeUndefined();
    expect(rejections(step(state, [answer('reach:d1', 'pass')]))).toEqual([NOTHING]);
  });

  it('is not asked while heading out', () => {
    const state = reach();
    step(state, [{ type: 'retreat' }]);
    for (let i = 0; i < 5; i++) step(state, []);
    expect(state.domains.prompts.moments).toBeUndefined();
  });

  it('asks nothing in a run without prompts', () => {
    const state = setup();
    step(state, []);
    expect(state.domains.prompts).toEqual({});
    expect(rejections(step(state, [answer('reach:d1', 'go')]))).toEqual([NOTHING]);
  });

  it('refuses a choice the prompt doesn’t have, or a field it doesn’t know', () => {
    const { state, view } = asked();
    expect(rejections(step(state, [answer(view.id, 'strike')]))).toEqual(['That is not one of the choices']);
    expect(rejections(step(state, [answer(view.id, null)]))).toEqual(['That is not one of the choices']);
    expect(rejections(step(state, [{ ...answer(view.id, 'go'), actor: 1 } as unknown as Command]))).toEqual(['Unknown field "actor"']);
    expect(sectionOf(state).stored).toBeDefined();
  });
});

describe('a guarded cache', () => {
  const ROOM = { x: 2, y: 3, w: 7, h: 3 };
  /** As `cacheAvoidance.test.ts`: a hall with a gap down into the cache's room, running on east of the hero. */
  function map(): string[] {
    const wall = '#'.repeat(30);
    const row1 = `#${'.'.repeat(28)}#`.split('');
    row1[5] = '@';
    const gap = wall.split('');
    gap[5] = '.';
    const room = Array.from({ length: 30 }, (_, x) => (x >= 2 && x <= 8 ? '.' : '#')).join('');
    return [wall, row1.join(''), gap.join(''), room, room, room, wall];
  }

  function cacheRun(stance: string): RunState {
    const config = { party: [{ name: 'Brannoc', classId: 'class.vanguard', raceId: 'race.human' }], floorText: map(), depth: 2, monsters: false, tactics: { stance }, prompts: true };
    const state = createRun(config, 5);
    addEntity(state, { def: FEATURE_CACHE.id, floor: 'd1', pos: { x: 5, y: 4 }, feature: { kind: 'cache', open: false, room: ROOM } });
    perceiveParty(state);
    return state;
  }

  const pos = (state: RunState) => (getEntity(state, state.party[0] as EntityId) as AiActor).pos;
  const play = (state: RunState, steps: number): { events: SimEvent[]; deepest: number } => {
    const events: SimEvent[] = [];
    let deepest = 0;
    for (let i = 0; i < steps; i++) {
      events.push(...step(state, []));
      deepest = Math.max(deepest, pos(state).y);
    }
    return { events, deepest };
  };

  /** Opens the prompt without letting the hero walk: the party has seen the marker, so its first step asks. */
  function asked(stance: string): { state: RunState; view: PromptView } {
    const state = cacheRun(stance);
    step(state, []);
    return { state, view: prompt(state, 'cache') as PromptView };
  }

  it('marks what the stance would do', () => {
    expect(asked('tactic.steady').view).toMatchObject({ id: 'cache:d1:5,4', stance: { choice: 'go', reason: 'Steady doesn’t steer around guarded caches' } });
    expect(asked(STANCE_CAUTIOUS.id).view.stance).toEqual({ choice: 'around', reason: 'Cautious steers around guarded caches' });
  });

  it('says nothing of what the cache holds or what guards it', () => {
    expect(asked('tactic.steady').view).toEqual({
      id: 'cache:d1:5,4',
      kind: 'cache',
      floor: 'd1',
      answer: null,
      title: 'Guarded cache',
      choices: [
        { id: 'go', label: 'Go for it', hint: 'The party explores the cache’s room like any other.' },
        { id: 'around', label: 'Steer around', hint: 'The party keeps out of the cache’s room, unless it is the only way on.' },
      ],
      stance: { choice: 'go', reason: 'Steady doesn’t steer around guarded caches' },
    });
  });

  it('“Go for it” sends Cautious through the room', () => {
    expect(play(cacheRun(STANCE_CAUTIOUS.id), 20).deepest).toBeLessThanOrEqual(2);
    const { state, view } = asked(STANCE_CAUTIOUS.id);
    step(state, [answer(view.id, 'go')]);
    expect(play(state, 20).deepest).toBeGreaterThan(2);
  });

  it('“Steer around” keeps Steady out, crediting your choice and no stance', () => {
    const { state, view } = asked('tactic.steady');
    const events = step(state, [answer(view.id, 'around')]);
    const hero = getEntity(state, state.party[0] as EntityId) as AiActor;
    const details: string[] = [];
    for (let i = 0; i < 20; i++) {
      events.push(...step(state, []));
      details.push(hero.ai.memory.intent?.detail ?? '');
      expect(pos(state).y).toBeLessThanOrEqual(2);
    }
    expect(details.filter((d) => d.includes('avoiding the guarded cache, your choice; ')).length).toBeGreaterThan(0);
    expect(ofType(events, 'ruleFired').filter((e) => e.rule.option !== undefined)).toEqual([]);
    expect(tallyOptionHits({}, events)['tactic.steady']).toBeUndefined();
  });

  it('doesn’t credit the stance with a cache the player opened', () => {
    const { state } = asked('tactic.steady');
    step(state, [{ type: 'possess', actor: state.party[0] as number }]);
    const marker = Object.values(state.entities).find((e) => e.feature?.kind === 'cache');
    if (marker?.feature?.kind === 'cache') marker.feature.open = true;
    perceiveParty(state);
    const events = step(state, [{ type: 'playerAction', actor: state.party[0] as number, action: { id: 'wait' } }]);
    expect(ofType(events, 'promptClosed').map((e) => [e.kind, e.reason])).toEqual([['cache', undefined]]);
  });

  it('can be changed back and forth, and closes once the party has gone', () => {
    const { state, view } = asked('tactic.steady');
    step(state, [answer(view.id, 'around')]);
    step(state, [answer(view.id, 'go')]);
    expect(prompt(state, 'cache')?.answer).toBe('go');
    moveEntity(state, state.party[0] as number, 'd1', { x: 20, y: 1 });
    const events = step(state, [{ type: 'retreat' }]);
    expect(ofType(events, 'promptClosed')).toHaveLength(1);
    expect(rejections(step(state, [answer(view.id, 'around')]))).toEqual([NOTHING]);
  });
});

describe('a route fork', () => {
  const fork = (extra = {}) => start(handBuilt({ prompts: true, ...extra }));
  function asked(extra = {}): { state: RunState; view: PromptView } {
    const state = fork(extra);
    step(state, []);
    return { state, view: prompt(state, 'fork') as PromptView };
  }
  const walk = (state: RunState): SimEvent[] => {
    const events: SimEvent[] = [];
    for (let i = 0; i < 400 && state.dungeon.routes?.['d1'] === undefined; i++) events.push(...step(state, []));
    events.push(...step(state, []));
    return events;
  };

  it('marks the stratum the stance would take', () => {
    const { view } = asked();
    expect(view).toMatchObject({ id: 'fork:d1', answer: null, stance: { choice: 'usual', reason: 'Steady takes the usual stratum' } });
    expect(view.choices.map((c) => c.id)).toEqual(['usual', 'alternate']);
  });

  it('answers with the route order, which can be taken back', () => {
    const { state, view } = asked();
    const events = step(state, [answer(view.id, 'alternate')]);
    expect(ofType(events, 'routeOrdered')).toHaveLength(1);
    expect(state.dungeon.routeOrders).toEqual({ d1: 'alternate' });
    expect(prompt(state, 'fork')?.answer).toBe('alternate');
    // The stance's own choice doesn't move with the order.
    expect(prompt(state, 'fork')?.stance.choice).toBe('usual');
    step(state, [answer(view.id, null)]);
    expect(state.dungeon).not.toHaveProperty('routeOrders');
    events.push(...step(state, [answer(view.id, 'alternate')]), ...walk(state));
    expect(state.dungeon.routes).toEqual({ d1: 'alternate' });
    expect(ofType(events, 'promptClosed').filter((e) => e.kind === 'fork').map((e) => e.reason)).toEqual([undefined]);
  });

  it('counts an order clicked on the map as your choice', () => {
    const { state } = asked();
    step(state, [{ type: 'orderRoute', floor: 'd1', route: 'usual' }]);
    const closed = ofType(walk(state), 'promptClosed').filter((e) => e.kind === 'fork');
    expect(closed.map((e) => e.reason)).toEqual([undefined]);
  });

  it('leaves the stance’s reason to the line for the stairs when nobody answered', () => {
    const { state } = asked();
    const events = walk(state);
    expect(ofType(events, 'routeChosen').map((e) => e.reason)).toEqual(['Steady takes the usual stratum']);
    expect(ofType(events, 'promptClosed').filter((e) => e.kind === 'fork').map((e) => e.reason)).toEqual([undefined]);
    expect(rejections(step(state, [answer('fork:d1', 'alternate')]))).toEqual([NOTHING]);
  });

  it('is not asked with a route fixed on Prepare, or while the player controls the lead, and still takes an order', () => {
    for (const routePreference of ['usual', 'alternate'] as const) {
      const state = fork({ routePreference });
      step(state, []);
      expect(open(state)).toEqual([]);
      expect(snapshot(state).floor.fork).toBeDefined();
      expect(ofType(step(state, [{ type: 'orderRoute', floor: 'd1', route: 'alternate' }]), 'routeOrdered')).toHaveLength(1);
    }
    const state = fork();
    possess(state, 0);
    expect(open(state)).toEqual([]);
    expect(snapshot(state).floor.fork).toBeDefined();
  });

  it('marks a fork already ordered by the player as answered when it opens', () => {
    const state = fork();
    const lead = hero(state, 0);
    step(state, [{ type: 'possess', actor: lead.id }]);
    step(state, [{ type: 'orderRoute', floor: 'd1', route: 'alternate' }]);
    const events = step(state, [{ type: 'release', actor: lead.id }]);
    expect(ofType(events, 'promptOpened').map((e) => [e.kind, e.answered])).toEqual([['fork', true]]);
    expect(prompt(state, 'fork')?.answer).toBe('alternate');
  });

  it('asks a party that favors a kind of route', () => {
    expect(asked({ routePreference: 'route.quiet' }).view).toBeDefined();
  });

  it('gives nothing away before the signs are read', () => {
    const state = start(handBuilt({ prompts: true, floorTexts: [['############', '#<@@..#..>.#', '#.....+....#', '#.....#..>.#', '############'], ...(handBuilt().floorTexts ?? []).slice(1)] }));
    const events = step(state, []);
    expect(ofType(events, 'promptOpened')).toEqual([]);
    expect(open(state)).toEqual([]);
    expect(rejections(step(state, [answer('fork:d1', 'alternate')]))).toEqual([NOTHING]);
    expect(hero(state, 0).floor).toBe('d1');
    expect(floorsWalked(events, state.party[0] as number)).toEqual([]);
  });
});
