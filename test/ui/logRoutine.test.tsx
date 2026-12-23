// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EntityId, RuleRef, SimEvent } from '../../src/sim';
import { LogPanel } from '../../src/ui/shell/LogPanel';
import type { LogTextRecord } from '../../src/ui/shell/logText/types';
import { isRoutine, LOG_TEXT, logLines } from '../../src/ui/shell/text';
import { intentView } from '../../src/ui/tactics/intentText';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

const BASELINE: RuleRef = { set: 'baseline', index: 47 };
const PLAYER: RuleRef = { set: 'player', index: 0 };

const fired = (turn: number, rule: RuleRef = BASELINE, actor: EntityId = 1, detail = 'Explore'): SimEvent => ({
  type: 'ruleFired',
  turn,
  actor,
  rule,
  condition: 'cond.always',
  action: 'act.explore',
  detail,
});
const resting = (turn: number, actor: EntityId = 1): SimEvent => ({
  type: 'recovering',
  turn,
  actor,
  rule: BASELINE,
  turns: 40,
  detail: 'Resting.',
  floor: 'f1',
  pos: { x: 1, y: 1 },
});
const refused = (turn: number): SimEvent => ({ type: 'gateRefused', turn, actor: 1, section: 's1', floor: 'f1', pos: { x: 2, y: 2 }, reason: 'Sealed.' });
const names = (id: EntityId) => (id === 1 ? 'Mira' : id === 2 ? 'Bo' : `#${id}`);
const lines = (events: SimEvent[], hideRoutine: boolean) =>
  logLines(
    events.map((event, seq) => ({ seq, event })),
    names,
    [],
    { hideRoutine },
  );

describe('routine AI lines (ETH-396)', () => {
  it('lists every AI event and whether All hides it, so a new one has to choose', () => {
    const chosen = Object.fromEntries(
      Object.entries(LOG_TEXT).flatMap(([type, entry]) =>
        entry.category === 'ai' ? [[type, typeof entry.routine === 'function' ? 'by event' : entry.routine]] : [],
      ),
    );
    expect(chosen).toEqual({
      // Hidden from All: they only explain a choice.
      ruleFired: 'by event',
      recovering: true,
      zoneTolerated: true,
      zoneHoldEnded: true,
      gearHeld: true,
      // Shown in All.
      stuck: false,
      floorBudgetSpent: false,
      bossRally: false,
      turnedBack: false,
      possessed: false,
      released: false,
      tacticsSet: false,
      gearOrdered: false,
      gearOrderDropped: false,
      throwOrderRedirected: false,
      giveOrdered: false,
      giveDropped: false,
      stashOrdered: false,
      stashOrderDropped: false,
    });
  });

  it('requires the choice on an ai entry at compile time', () => {
    // @ts-expect-error: an `ai` entry must say whether it is routine.
    const missing: LogTextRecord<{ type: 'y' }> = { y: { category: 'ai', text: () => '' } };
    // @ts-expect-error: only `ai` entries can be routine.
    const other: LogTextRecord<{ type: 'y' }> = { y: { category: 'loot', routine: true, text: () => '' } };
    expect([missing, other]).toHaveLength(2);
  });

  it('keeps a decision that carries out the player’s own order', () => {
    expect(isRoutine(fired(1, PLAYER))).toBe(false);
    expect(isRoutine(fired(1))).toBe(true);
    expect(isRoutine(fired(1, { set: 'own', index: 0, option: 'tactic.role.healer' }))).toBe(true);
    expect(isRoutine(fired(1, { set: 'status', index: 0 }))).toBe(true);
    const out = lines([fired(1), fired(2, PLAYER, 1, 'Your command: wait')], true);
    expect(out.map((l) => l.text)).toEqual(['Mira: Your command: wait (player)']);
  });

  it('names where a decision came from, never a rule number', () => {
    const rules: RuleRef[] = [BASELINE, PLAYER, { set: 'own', index: 3, option: 'tactic.role.healer' }, { set: 'own', index: 3 }, { set: 'status', index: 2 }];
    expect(rules.map((rule) => intentView({ rule, detail: 'x' }).via).slice(0, 2)).toEqual(['baseline', 'player']);
    const texts = rules.map((rule, i) => lines([fired(i, rule)], false)[0]?.text);
    expect(texts).toEqual(['Mira: Explore (baseline)', 'Mira: Explore (player)', 'Mira: Explore (tactic)', 'Mira: Explore (own rule)', 'Mira: Explore (status)']);
    for (const rule of rules) expect(intentView({ rule, detail: 'x' }).via).not.toMatch(/#|\d|^$/);
  });

  it('does not let a hidden line end the count on a shown one', () => {
    const order = (turn: number) => fired(turn, PLAYER, 1, 'Your command: wait');
    const events = [order(1), resting(2, 2), fired(3, BASELINE, 2), order(4)];
    expect(lines(events, true).map((l) => l.repeat)).toEqual([{ count: 2, lastTurn: 4 }]);
    // Where Bo's lines show, they end it, as before: the later order is left out uncounted.
    expect(lines(events, false).map((l) => l.repeat?.count)).toEqual([undefined, undefined, undefined]);
    // Two refusals in one turn stay one line across another adventurer's hidden line.
    const gates = [refused(5), resting(5, 2), refused(5)];
    expect(lines(gates, true).map((l) => l.repeat?.count)).toEqual([2]);
    expect(lines(gates, false)).toHaveLength(3);
  });

  it('does not join two shown decisions that a hidden change of goal separates', () => {
    const order = (turn: number) => fired(turn, PLAYER, 1, 'Your command: wait');
    const out = lines([order(1), fired(2), fired(3), order(4)], true);
    expect(out.map((l) => [l.turn, l.repeat])).toEqual([
      [1, undefined],
      [4, undefined],
    ]);
  });
});

beforeEach(() => {
  useSimStore.getState().reset();
  useUiStore.setState({ logFilter: 'all', logActor: null, logCollapsed: false });
});
afterEach(() => {
  cleanup();
  useUiStore.setState({ logFilter: 'all', logActor: null, logCollapsed: false });
});

describe('the log panel and routine lines (ETH-396)', () => {
  it('says where the hidden lines are when All has nothing else, and shows them under AI', async () => {
    const user = userEvent.setup();
    render(<LogPanel />);
    const log = screen.getByRole('region', { name: 'Log' });
    expect(log.textContent).toContain('Nothing has happened yet.');
    act(() => useSimStore.getState().receiveEvents([fired(1)]));
    expect(within(log).queryByRole('listitem')).toBeNull();
    expect(log.textContent).toContain('Nothing to show yet. Routine AI reasoning is under the AI filter.');
    await user.click(within(log).getByRole('button', { name: /AI/ }));
    expect(within(log).getByRole('listitem').textContent).toContain('Explore (baseline)');
  });

  it('explains the All and AI filters in their tooltips', async () => {
    render(<LogPanel />);
    act(() => screen.getByRole('button', { name: 'All' }).focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain('Everything except routine AI reasoning');
    act(() => screen.getByRole('button', { name: /AI/ }).focus());
    expect((await screen.findByRole('tooltip')).textContent).toBe('Every AI line, routine reasoning included.');
  });

  it('keeps the last shown line in the collapsed log', () => {
    useUiStore.setState({ logCollapsed: true });
    render(<LogPanel />);
    act(() => useSimStore.getState().receiveEvents([{ type: 'doorOpened', turn: 1, actor: 1, door: 9, pos: { x: 1, y: 1 } }, fired(2)]));
    const ticker = screen.getByRole('list', { name: 'Latest log entry' });
    expect(ticker.textContent).toContain('opens a door');
    expect(ticker.textContent).not.toContain('Explore');
  });
});
