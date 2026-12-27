// @vitest-environment jsdom
/**
 * Decision prompts on screen (ETH-226): the strip over the map, the pause and its countdown, what ends
 * them, and the options.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FEATURES } from '../../src/content';
import { InlineHost, Listeners, PacedRunner, snapshot, step } from '../../src/sim';
import type { Command, HostMessage, RunState, SimEvent, SimHost, Snapshot } from '../../src/sim';
import featureRenderer from '../../src/ui/codex/renderers/feature';
import { WorkerHost } from '../../src/ui/host/workerHost';
import { watchAutoPause } from '../../src/ui/shell/autoPause';
import { OptionsPanel } from '../../src/ui/shell/OptionsPanel';
import { heldKinds, watchPromptPause } from '../../src/ui/shell/promptPause';
import { PromptStrip } from '../../src/ui/shell/PromptStrip';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { bindHost, useSimStore } from '../../src/ui/stores/simStore';
import { UI_STORAGE_KEY, useUiStore } from '../../src/ui/stores/uiStore';
import { ALTERNATE_STAIRS, handBuilt, MIDDLE, possess, start } from '../sim/forkSetup';

const realSend = useSimStore.getState().send;
let stop: (() => void)[] = [];

beforeEach(() => {
  localStorage.clear();
  useSimStore.getState().reset();
  useSimStore.setState({ send: realSend, resumeSpeed: 1 });
  useUiStore.setState({ promptWait: 10, promptsByTactics: [], autoPause: [], autoPauseEnabled: true, selected: null, targeting: null });
});
afterEach(() => {
  cleanup();
  stop.forEach((off) => off());
  stop = [];
  vi.useRealTimers();
  localStorage.clear();
});

const sim = () => useSimStore.getState();
const region = (name = 'Route at the fork') => screen.queryByRole('region', { name });

describe('the prompt over the map', () => {
  let state: RunState;
  let sent: Command[] = [];
  const show = () => act(() => sim().receiveSnapshot(snapshot(state)));
  function flush(): SimEvent[] {
    const events = step(state, sent.splice(0));
    act(() => sim().receiveEvents(events));
    show();
    return events;
  }
  function open(): void {
    sent = [];
    state = start(handBuilt({ prompts: true }));
    useSimStore.setState({ send: (command) => void sent.push(command) });
    flush();
    render(<PromptStrip />);
  }
  const buttons = () => within(region() as HTMLElement).getAllByRole('button');
  const pressed = () => buttons().map((b) => b.getAttribute('aria-pressed'));

  it('shows both choices with the tactics’ one marked and why', () => {
    open();
    expect(buttons()).toHaveLength(2);
    expect(buttons()[0]?.textContent).toContain('(tactics)');
    expect(buttons()[1]?.textContent).not.toContain('(tactics)');
    expect(region()?.textContent).toContain('Unanswered, your tactics decide: ');
    expect(region()?.textContent).toContain('Steady takes the usual stratum.');
    expect(pressed()).toEqual(['false', 'false']);
  });

  it.each([undefined, 2] as const)('uses the prompt floor’s sign with scouting rank %s', async (forkScouting) => {
    const state = start(handBuilt({
      prompts: true,
      ...(forkScouting === undefined ? {} : { forkScouting }),
      forks: { [MIDDLE]: 'stratum.chandlery' },
      contracts: ['contract.slay_tallowmere'],
    }));
    step(state, []);
    const current = snapshot(state);
    const { fork, ...floor } = current.floor;
    expect(fork).toBeDefined();
    // A party member can be followed on another floor while the fork remains open.
    sim().receiveSnapshot({ ...current, floor: { ...floor, id: 'd2' } });
    render(<PromptStrip />);
    act(() => screen.getByRole('button', { name: /The Lampless Galleries/ }).focus());
    const tip = (await screen.findByRole('tooltip')).textContent;
    expect(tip).toContain('Stairs down: The Lampless Galleries');
    expect(tip).toContain('Risk:');
    expect(tip).toContain('Reward:');
    expect(tip).toContain('Going down here fails your contract: Slay Nan Tallowmere.');
    expect(tip).toContain('Going down here collapses the stairs to The Chandlery');
    if (forkScouting === 2) {
      expect(tip).toContain('Lives here:');
      expect(tip).toContain('Guards the end: Foreman Dunmarrow');
    } else {
      expect(tip).not.toContain('Lives here:');
      expect(tip).not.toContain('Guards the end:');
    }
  });

  it('answers by keyboard, shows it before the sim does, and takes it back', async () => {
    open();
    const user = userEvent.setup();
    buttons()[1]?.focus();
    await user.keyboard('{Enter}');
    expect(sent).toEqual([{ type: 'orderRoute', floor: 'd1', route: 'alternate' }]);
    expect(pressed()).toEqual(['false', 'true']);
    expect(state.dungeon.routeOrders).toBeUndefined();
    flush();
    expect(state.dungeon.routeOrders).toEqual({ d1: 'alternate' });
    await user.keyboard('{Enter}');
    flush();
    expect(pressed()).toEqual(['false', 'false']);
  });

  it('keeps a fork’s buttons, unasked, for a kind left to tactics', () => {
    open();
    act(() => useUiStore.getState().setPromptAsked('fork', false));
    expect(region()?.textContent).not.toContain('(tactics)');
    fireEvent.click(buttons()[1] as HTMLElement);
    expect(sent).toEqual([{ type: 'orderRoute', floor: 'd1', route: 'alternate' }]);
  });

  it('keeps a fork’s buttons while the player controls the lead', () => {
    open();
    act(() => void possess(state, 0));
    show();
    expect(buttons()).toHaveLength(2);
    expect(region()?.textContent).not.toContain('(tactics)');
  });

  it('announces a prompt once, without the countdown', () => {
    open();
    const live = () => document.querySelector('[aria-live="polite"]')?.textContent ?? '';
    const first = live();
    expect(first).toMatch(/^A decision: Route at the fork\. .+ or .+\. Your tactics choose .+\.$/);
    act(() => useSimStore.setState({ speed: 0, promptHold: { ids: ['fork:d1'], until: Date.now() + 5000 } }));
    flush();
    expect(live()).toBe(first);
    expect(first).not.toMatch(/\d+ s\b/);
  });
});

describe('the pause', () => {
  let host: InlineHost;
  function begin({ wait = 10, byTactics = [] as string[], speed = 1 as 1 | 4 | 'max' } = {}): void {
    vi.useFakeTimers();
    useUiStore.setState({ promptWait: wait, promptsByTactics: byTactics });
    host = new InlineHost();
    stop = [bindHost(host), watchPromptPause(host), () => host.dispose()];
    host.start(handBuilt({ prompts: true }), 1);
    sim().setSpeed(speed);
  }
  const run = () => act(() => void host.run(1));
  const wait = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000));
  const paused = () => [sim().speed, host.speed];
  const answerFork = () => {
    render(<PromptStrip />);
    fireEvent.click(within(region() as HTMLElement).getAllByRole('button')[1] as HTMLElement);
  };

  it('holds the run for the set time, then goes on at the speed it had', () => {
    begin({ speed: 4 });
    run();
    expect(paused()).toEqual([0, 0]);
    expect(host.turn).toBeGreaterThan(0);
    render(<PromptStrip />);
    expect(region()?.textContent).toContain('Goes on in 10 s.');
    wait(4);
    expect(region()?.textContent).toContain('Goes on in 6 s.');
    wait(5.9);
    expect(paused()).toEqual([0, 0]);
    wait(0.2);
    expect(paused()).toEqual([4, 4]);
    expect(region()?.textContent).not.toContain('Goes on');
  });

  it('resumes on an answer just before the time is up, once', () => {
    begin({ speed: 4 });
    run();
    wait(9.9);
    answerFork();
    expect(paused()).toEqual([4, 4]);
    expect(sim().promptHold).toBeNull();
    run();
    expect(sim().snapshot?.floor.fork?.order).toBe('alternate');
    act(() => sim().setSpeed(0));
    wait(1);
    expect(paused()).toEqual([0, 0]);
  });

  it('waits until answered at the last step of the wait', () => {
    begin({ wait: 21 });
    run();
    render(<PromptStrip />);
    wait(3600);
    expect(paused()).toEqual([0, 0]);
    expect(region()?.textContent).toContain('Paused until you decide.');
    fireEvent.click(within(region() as HTMLElement).getAllByRole('button')[0] as HTMLElement);
    expect(paused()).toEqual([1, 1]);
  });

  it('goes on at once when the player orders a retreat, at the speed it had', () => {
    for (const wait of [10, 21]) {
      stop.forEach((off) => off());
      stop = [];
      useSimStore.getState().reset();
      begin({ wait, speed: 4 });
      run();
      act(() => sim().send({ type: 'retreat' }));
      expect(paused()).toEqual([4, 4]);
      expect(sim().promptHold).toBeNull();
    }
  });

  it('continues home when an extra-floor answer or Fall back closes several held choices', () => {
    for (const command of [
      { type: 'answerPrompt', prompt: 'extraFloor:d1', choice: 'home' },
      { type: 'setTactics', stance: 'tactic.fall_back' },
    ] as const) {
      stop.forEach((off) => off());
      stop = [];
      useSimStore.getState().reset();
      begin({ wait: 21 });
      run();
      const snapshot = sim().snapshot;
      if (snapshot === null) throw new Error('Expected a live run');
      act(() => sim().receiveSnapshot({ ...snapshot, domains: { ...snapshot.domains, run: { ...snapshot.domains.run, pushingExtraFloors: true } } }));
      act(() => sim().setSpeed(1));
      act(() => sim().holdForPrompts(['fork:d1', 'extraFloor:d1'], null));
      expect(sim().speed).toBe(0);
      act(() => sim().send(command));
      expect(sim().speed).toBe(1);
      expect(sim().promptHold).toBeNull();
    }
  });

  it('leaves a pause the player made when a retreat is ordered', () => {
    begin();
    run();
    act(() => sim().togglePause());
    act(() => sim().togglePause());
    act(() => sim().send({ type: 'retreat' }));
    expect(paused()).toEqual([0, 0]);
  });

  it('drops the countdown when the player pauses, changes speed or steps', () => {
    for (const act_ of [() => sim().setSpeed(0), () => sim().stepOnce()]) {
      cleanup();
      stop.forEach((off) => off());
      stop = [];
      useSimStore.getState().reset();
      begin();
      run();
      // Space, on a run a prompt paused, is the toggle: it resumes. Pausing again is the player's own.
      act(() => sim().togglePause());
      expect(paused()).toEqual([1, 1]);
      act(() => act_());
      expect(sim().promptHold).toBeNull();
      wait(30);
      expect(paused()).toEqual([0, 0]);
    }
  });

  it('leaves a run paused by hand alone when the answer comes', () => {
    begin();
    run();
    act(() => sim().togglePause());
    act(() => sim().togglePause());
    answerFork();
    expect(paused()).toEqual([0, 0]);
  });

  it('never ends a pause auto-pause made on the same step', () => {
    vi.useFakeTimers();
    // A host that stopped for a prompt on a step that also holds something auto-pause watches for.
    const listeners: { events?: (e: readonly SimEvent[]) => void; held?: (ids: readonly string[]) => void } = {};
    const speeds: unknown[] = [];
    const fake: SimHost = {
      start: () => undefined,
      send: () => undefined,
      setSpeed: (speed) => void speeds.push(speed),
      setView: () => undefined,
      setPromptHold: () => undefined,
      onHeld: (l) => ((listeners.held = l), () => undefined),
      onEvents: (l) => ((listeners.events = l), () => undefined),
      onSnapshot: () => () => undefined,
      onRunEnded: () => () => undefined,
      onError: () => () => undefined,
      dispose: () => undefined,
    };
    useUiStore.setState({ autoPause: ['adventurerFell'] });
    stop = [bindHost(fake), watchPromptPause(fake), watchAutoPause()];
    sim().setSpeed(1);
    const fell = { type: 'fell', turn: 1, actor: 1, name: 'Mira', floor: 'd1', pos: { x: 1, y: 1 }, killer: null };
    act(() => {
      listeners.events?.([fell as unknown as SimEvent]);
      listeners.held?.(['fork:d1']);
    });
    expect(useUiStore.getState().autoPaused).not.toBeNull();
    expect(sim().promptHold).toBeNull();
    act(() => sim().releasePrompt('fork:d1'));
    wait(60);
    expect(sim().speed).toBe(0);
    expect(speeds.at(-1)).toBe(0);
  });

  it('never pauses at Max, at no wait, or for a kind left to tactics', () => {
    for (const options of [{ speed: 'max' as const }, { wait: 0 }, { byTactics: ['fork'] }]) {
      stop.forEach((off) => off());
      stop = [];
      useSimStore.getState().reset();
      begin(options);
      run();
      expect(sim().snapshot?.domains.prompts?.open).toHaveLength(1);
      expect(sim().speed).toBe(options.speed ?? 1);
      expect(sim().promptHold).toBeNull();
    }
    expect(heldKinds(0, [])).toEqual([]);
  });

  it('lets go when its kind is turned over to tactics', () => {
    begin({ wait: 21 });
    run();
    act(() => useUiStore.getState().setPromptAsked('fork', false));
    expect(paused()).toEqual([1, 1]);
  });

  it('goes on waiting for the second of two prompts', () => {
    begin({ wait: 21 });
    act(() => sim().holdForPrompts(['reach:d1', 'cache:d1:3,3'], null));
    act(() => sim().releasePrompt('reach:d1'));
    expect(paused()).toEqual([0, 0]);
    act(() => sim().releasePrompt('cache:d1:3,3'));
    expect(paused()).toEqual([1, 1]);
  });

  it('only holds the asked kinds when a mixed worker update arrives after Options changes', () => {
    vi.useFakeTimers();
    useUiStore.setState({ promptWait: 21 });
    const worker = new Listeners<MessageEvent<HostMessage>>();
    const speed = vi.fn();
    const host = new WorkerHost({
      postMessage: (request) => {
        if (request.type === 'setSpeed') speed(request.speed);
      },
      addEventListener: (_, receive) => void worker.add(receive),
    });
    stop = [bindHost(host), watchPromptPause(host), () => host.dispose()];
    sim().setSpeed(4);
    useUiStore.getState().setPromptAsked('cache', false);
    const data: HostMessage = {
      type: 'update', snapshot: snapshot(start(handBuilt())), events: [], held: ['reach:d1', 'cache:d1:3,3'],
    };
    worker.emit(new MessageEvent('message', { data }));
    expect(sim().promptHold?.ids).toEqual(['reach:d1']);
    sim().releasePrompt('reach:d1');
    expect(sim().promptHold).toBeNull();
    expect(speed).toHaveBeenLastCalledWith(4);
  });

  it('resumes when a possessed follower takes the stairs during an indefinite fork pause', () => {
    useUiStore.setState({ promptWait: 21 });
    let clock = 0;
    const worker = new Listeners<MessageEvent<HostMessage>>();
    const runner = new PacedRunner((update) => worker.emit(new MessageEvent('message', { data: { type: 'update', ...update } })), () => clock);
    const host = new WorkerHost({
      postMessage: (request) => {
        if (request.type === 'start') runner.start(request.config, request.seed);
        if (request.type === 'command') runner.send(request.command);
        if (request.type === 'setSpeed') runner.setSpeed(request.speed);
        if (request.type === 'setPromptHold') runner.setPromptHold(request.kinds);
      },
      addEventListener: (_, receive) => void worker.add(receive),
    });
    stop = [bindHost(host), watchPromptPause(host), () => host.dispose()];
    host.start(handBuilt({ prompts: true }), 1);
    sim().setSpeed(1);
    const actor = sim().snapshot?.party[1]?.id as number;
    sim().send({ type: 'possess', actor });
    clock += 200;
    runner.pump();
    expect(sim().promptHold).toEqual({ ids: ['fork:d1'], until: null });
    expect(runner.speed).toBe(0);
    for (const dir of [{ x: 1, y: 1 }, { x: 1, y: 1 }, ...Array.from({ length: 4 }, () => ({ x: 1, y: 0 }))]) {
      sim().send({ type: 'playerAction', actor, action: { id: 'bump', dir } });
    }
    expect(sim().snapshot?.party[1]?.pos).toEqual(ALTERNATE_STAIRS);
    sim().send({ type: 'playerAction', actor, action: { id: 'stairs', dir: 'down' } });
    expect(sim().events.map(({ event }) => event)).toContainEqual(expect.objectContaining({ type: 'promptClosed', prompt: 'fork:d1' }));
    expect(sim().snapshot?.domains.prompts.open).toEqual([]);
    expect(sim().promptHold).toBeNull();
    expect([sim().speed, runner.speed]).toEqual([1, 1]);

    sim().send({ type: 'release', actor });
    clock += 200;
    runner.pump();
    expect(sim().snapshot?.party[1]?.possessed).toBe(false);
  });

  it('removes just the closed IDs, keeps the deadline, and cancels it when the last one closes', () => {
    begin({ speed: 4 });
    run();
    const current = sim().snapshot as Snapshot;
    expect(current.domains.prompts.open.map((prompt) => prompt.id)).toEqual(['fork:d1']);
    sim().setSpeed(4);
    sim().holdForPrompts(['fork:d1', 'reach:d1'], 10);
    const until = sim().promptHold?.until;
    act(() => sim().receiveSnapshot(current));
    expect(sim().promptHold).toEqual({ ids: ['fork:d1'], until });
    expect(paused()).toEqual([0, 0]);
    act(() => sim().receiveSnapshot({ ...current, domains: { ...current.domains, prompts: { open: [] } } }));
    expect(sim().promptHold).toBeNull();
    expect(paused()).toEqual([4, 4]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears a prompt pause when the run ends before the report arrives', () => {
    begin();
    run();
    const current = sim().snapshot as Snapshot;
    const end = { outcome: 'retreat', turn: current.turn, cause: 'Left the dungeon.', depth: 1 } as const;
    sim().receiveSnapshot({ ...current, domains: { ...current.domains, run: { ...current.domains.run, end }, prompts: { open: [] } } });
    expect(sim().promptHold).toBeNull();
    expect(paused()).toEqual([0, 0]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ends nothing once the run is reset', () => {
    begin();
    run();
    act(() => sim().reset());
    act(() => sim().setSpeed(0));
    wait(30);
    expect(paused()).toEqual([0, 0]);
  });
});

describe('the options', () => {
  const slider = () => screen.getByRole('slider', { name: 'Wait for your answer' }) as HTMLInputElement;

  it('start at 10 seconds and ask about every kind', () => {
    render(<OptionsPanel />);
    expect(slider().value).toBe('10');
    expect(slider().getAttribute('aria-valuetext')).toBe('10 seconds');
    for (const name of ['Route forks', 'Entering a Reach', 'A Reach’s reward', 'Guarded caches']) {
      const group = screen.getByRole('radiogroup', { name });
      expect((within(group).getByRole('radio', { name: 'Ask me' }) as HTMLInputElement).checked).toBe(true);
    }
  });

  it('are remembered, with the wait kept in range', async () => {
    render(<OptionsPanel />);
    fireEvent.change(slider(), { target: { value: '21' } });
    expect(slider().getAttribute('aria-valuetext')).toBe('Until I decide');
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Guarded caches' })).getByRole('radio', { name: 'Let tactics decide' }));
    const saved = JSON.parse(localStorage.getItem(UI_STORAGE_KEY) ?? 'null') as { state: Record<string, unknown> };
    expect(saved.state).toMatchObject({ promptWait: 21, promptsByTactics: ['cache'] });
    localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ version: 1, state: { promptWait: 500, promptsByTactics: ['reach', 7] } }));
    await useUiStore.persist.rehydrate();
    expect(useUiStore.getState()).toMatchObject({ promptWait: 21, promptsByTactics: ['reach'] });
  });
});

describe('the words', () => {
  const at = { turn: 1, prompt: 'reach:d1', floor: 'd1', kind: 'reach', section: 'section.trial_hall' } as const;
  const line = (event: object) => describeEvent(event as SimEvent, () => 'Mira').text;
  const words = (event: object) => [line(event)].flat().map((part) => (typeof part === 'string' ? part : '*')).join('');

  it('log who decided: your choice, or the stance and its reason', () => {
    expect(words({ ...at, type: 'promptAnswered', choice: 'pass' })).toBe('Your choice: the party will pass the Trial Hall by.');
    expect(words({ ...at, type: 'promptClosed', choice: 'pass', reason: 'Delve never goes in' })).toBe('The party passed the Trial Hall by. Delve never goes in.');
    expect(words({ ...at, kind: 'cache', type: 'promptClosed', choice: 'around', reason: 'Cautious steers around guarded caches' })).toBe(
      'The party left the guarded cache unopened. Cautious steers around guarded caches.',
    );
  });

  it('tell the Codex that a gate asks', () => {
    const fields = featureRenderer.fields?.(FEATURES.get('feature.trial_arch')) ?? [];
    expect(fields.map((f) => f.value)).toEqual(['Once your guild has the chart, you are asked whether the party goes in. Unanswered, its stance decides.']);
    expect(featureRenderer.fields?.(FEATURES.get('feature.cache'))).toEqual([]);
    expect(FEATURES.get('feature.cache').description).toContain('you are asked whether to go for it or steer around');
  });
});
