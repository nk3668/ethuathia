// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InlineHost } from '../../src/sim';
import type { EntityId, SimEvent } from '../../src/sim';
import { LogPanel } from '../../src/ui/shell/LogPanel';
import { EMPTY_FOLD, foldLines, logLines, wordLine } from '../../src/ui/shell/text';
import { EVENT_BUFFER_SIZE, LOG_LINE_BUFFER_SIZE, useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

const names = (id: EntityId) => `#${id}`;
const waited = (turn: number): SimEvent => ({ type: 'waited', turn, actor: 1 });
const waits = (n: number, from = 0) => Array.from({ length: n }, (_, i) => waited(from + i));
/** A line of its own each time: a release never folds. */
const released = (turn: number, actor: EntityId = 1): SimEvent => ({ type: 'released', turn, actor });
/** The player's order: shown in All, and identical ones fold into one line. */
const order = (turn: number): SimEvent => ({
  type: 'ruleFired',
  turn,
  actor: 1,
  rule: { set: 'player', index: 0 },
  condition: 'player',
  action: 'wait',
  detail: 'Your command: wait',
});

const receive = (events: readonly SimEvent[]) => useSimStore.getState().receiveEvents(events);
const kept = () => useSimStore.getState().allLog.lines.map((line) => wordLine(line, names));
const turns = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);

function reset() {
  useSimStore.getState().reset();
  useUiStore.setState({ logFilter: 'all', logActor: null, logCollapsed: false });
}
beforeEach(reset);
afterEach(() => {
  cleanup();
  reset();
});

describe('the lines All keeps (ETH-400)', () => {
  it('keeps its last lines in order through far more events than the buffer holds', () => {
    for (let turn = 0; turn < 150; turn++) receive([released(turn), ...waits(EVENT_BUFFER_SIZE, turn)]);
    expect(useSimStore.getState().events).toHaveLength(EVENT_BUFFER_SIZE);
    expect(useSimStore.getState().events.some((e) => e.event.type === 'released')).toBe(false);
    expect(kept().map((l) => l.turn)).toEqual(turns(0, 150));
    // The same numbers as in `events`, so keys stay unique.
    expect(kept().map((l) => l.seq)).toEqual(turns(0, 150).map((t) => t * (EVENT_BUFFER_SIZE + 1)));
  });

  it('counts a flood of repeats as one line, which pushes nothing out', () => {
    receive(turns(0, 100).map((t) => released(t)));
    for (let i = 0; i < 20; i++) receive(turns(100 + i * 500, 600 + i * 500).map(order));
    const lines = kept();
    expect(lines).toHaveLength(101);
    expect(lines.slice(0, 100).map((l) => l.turn)).toEqual(turns(0, 100));
    expect(lines.at(-1)).toMatchObject({ seq: 100, turn: 100, repeat: { count: 10_000, lastTurn: 10_099 } });
  });

  it('keeps a line’s key and count while the events behind it roll off', () => {
    receive([released(0), order(1), order(2), order(3)]);
    const before = kept();
    receive(waits(EVENT_BUFFER_SIZE * 3, 4));
    expect(kept()).toEqual(before);
    receive([order(2000)]);
    expect(kept().at(-1)).toMatchObject({ seq: before[1]?.seq, turn: 1, repeat: { count: 4, lastTurn: 2000 } });
  });

  it('stays bounded, one large batch included', () => {
    receive(turns(0, LOG_LINE_BUFFER_SIZE * 3).map((t) => released(t)));
    for (let t = 0; t < 50; t++) receive([released(LOG_LINE_BUFFER_SIZE * 3 + t)]);
    const end = LOG_LINE_BUFFER_SIZE * 3 + 50;
    expect(kept().map((l) => l.turn)).toEqual(turns(end - LOG_LINE_BUFFER_SIZE, end));
    expect(useSimStore.getState().events).toHaveLength(EVENT_BUFFER_SIZE);
    // One adventurer, one goal remembered, however long the run.
    receive(turns(0, 2000).map(order));
    expect(useSimStore.getState().allLog.goals.size).toBe(1);
  });

  it('loses no line to a batch larger than the event buffer', () => {
    receive([released(1), ...waits(EVENT_BUFFER_SIZE * 2, 2)]);
    expect(kept().map((l) => l.turn)).toEqual([1]);
  });

  it('leaves the fold alone when a batch adds nothing to it, and empties it on reset', () => {
    receive([order(1)]);
    const { allLog } = useSimStore.getState();
    receive(waits(10, 2));
    expect(useSimStore.getState().allLog).toBe(allLog);
    useSimStore.getState().reset();
    expect(useSimStore.getState().allLog).toBe(EMPTY_FOLD);
    // The goal is forgotten too, so the next run's first order is a line again.
    receive([order(1)]);
    expect(kept()).toHaveLength(1);
  });

  it('never changes a fold it was given', () => {
    const numbered = (events: SimEvent[], from: number) => events.map((event, i) => ({ seq: from + i, event }));
    const first = foldLines(EMPTY_FOLD, numbered([order(1)], 0), { hideRoutine: true });
    const copy = structuredClone(first);
    foldLines(first, numbered([order(2), released(3)], 1), { hideRoutine: true, limit: 1 });
    expect(first).toEqual(copy);
  });

  it('matches the whole of a seeded run, whatever the batches', () => {
    const host = new InlineHost();
    const all: SimEvent[] = [];
    host.onEvents((events) => {
      all.push(...events);
      receive(events);
    });
    const hero = (name: string) => ({ name, classId: 'class.vanguard', raceId: 'race.human' });
    host.start({ party: [hero('Mira'), hero('Bo'), hero('Cy'), hero('Di')] }, 4);
    for (let i = 0; i < 120; i++) if (host.run(1 + (i % 17)) === 0) break;
    expect(all.length).toBeGreaterThan(EVENT_BUFFER_SIZE * 4);

    // `receive` keeps only the first wade of a run (ETH-249).
    const firstWade = all.findIndex((e) => e.type === 'waded');
    const numbered = all.filter((e, i) => e.type !== 'waded' || i === firstWade).map((event, seq) => ({ seq, event }));
    const whole = logLines(numbered, names, [], { hideRoutine: true });
    expect(kept()).toEqual(whole.slice(-LOG_LINE_BUFFER_SIZE));
    // The recent events alone would give All less.
    const recent = logLines(useSimStore.getState().events, names, [], { hideRoutine: true });
    expect(kept().length).toBeGreaterThan(recent.length);
  });
});

describe('the log panel over a long run (ETH-400)', () => {
  const rows = () => within(screen.getByRole('list', { name: 'Event log' })).getAllByRole('listitem');

  it('keeps a line’s element and text in All while the category filters stay on recent events', () => {
    render(<LogPanel />);
    act(() => receive([released(1), order(2), order(3)]));
    const before = rows();
    const text = before.map((li) => li.textContent);
    act(() => receive(waits(EVENT_BUFFER_SIZE * 2, 4)));
    expect(rows()).toEqual(before);
    expect(rows().map((li) => li.textContent)).toEqual(text);
    expect(text[1]).toContain('×2');

    act(() => useUiStore.getState().setLogFilter('ai'));
    expect(screen.queryByRole('list', { name: 'Event log' })).toBeNull();
    expect(screen.getByText('No AI decisions yet.')).toBeDefined();
  });

  it('shows the latest kept line in the collapsed ticker', () => {
    useUiStore.setState({ logCollapsed: true });
    render(<LogPanel />);
    act(() => receive([released(1), ...waits(EVENT_BUFFER_SIZE, 2)]));
    expect(screen.getByRole('list', { name: 'Latest log entry' }).textContent).toContain('You release #1');
  });
});
