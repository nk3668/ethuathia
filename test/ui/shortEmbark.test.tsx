// @vitest-environment jsdom
/**
 * The shorter Embark (ETH-397): one row per hero, one line per Omen, the pace keys quiet outside a
 * run, and every run starting at 1×.
 */
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MASTERY_TALENT_CAP, OMENS, UPGRADES } from '../../src/content';
import { masteryXpForLevel } from '../../src/meta';
import { InlineHost } from '../../src/sim';
import type { RunReport, SimHost } from '../../src/sim';
import { MemorySaveStore } from '../../src/platform';
import { App } from '../../src/ui/App';
import { useKeymap } from '../../src/ui/input/useKeymap';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { bindHost, useSimStore } from '../../src/ui/stores/simStore';

beforeEach(() => {
  resetProfileStore();
  useSimStore.getState().reset();
  useSimStore.setState({ speed: 1, resumeSpeed: 1 });
  useRunStore.setState({ screen: 'prepare', startError: null, report: null });
});
afterEach(() => {
  cleanup();
  useRunStore.getState().runStarted();
});

function fourSlots(extra: Record<string, unknown> = {}) {
  useProfileStore.setState((s) => {
    const owned = ['upgrade.second_berth', 'upgrade.expedition_charter', 'upgrade.reinforced_wagon', 'upgrade.training_grounds'];
    return { profile: { ...s.profile, upgrades: { owned, ranks: {} }, ...extra } };
  });
}

const party = () => within(screen.getByTestId('prepare-party'));
const toggles = () => party().getAllByRole('button', { name: /·/ });

describe('the party rows', () => {
  it('starts a lone hero open, and closes and reopens it', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen />);
    const [toggle] = toggles();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    const body = document.getElementById(toggle?.getAttribute('aria-controls') ?? '');
    expect(body?.hidden).toBe(false);
    await user.click(toggle as HTMLElement);
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(body?.hidden).toBe(true);
    expect(party().queryByRole('combobox', { name: 'Class' })).toBeNull();
    await user.click(toggle as HTMLElement);
    expect(party().getByRole('combobox', { name: 'Class' })).toBeTruthy();
  });

  it('starts a bigger party closed and opens one row at a time', async () => {
    const user = userEvent.setup();
    fourSlots();
    render(<PrepareScreen />);
    expect(toggles().map((t) => t.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'false', 'false']);
    expect(party().queryAllByRole('combobox', { name: 'Class' })).toHaveLength(0);
    await user.click(toggles()[2] as HTMLElement);
    expect(toggles().map((t) => t.getAttribute('aria-expanded'))).toEqual(['false', 'false', 'true', 'false']);
    await user.selectOptions(party().getByRole('combobox', { name: 'Class' }), 'class.vanguard');
    expect(toggles()[2]?.textContent).toContain('Vanguard · Random race');
    expect(party().getByRole('button', { name: 'Tactics' })).toBeTruthy();
    expect(party().getByRole('button', { name: /^Talents/ })).toBeTruthy();
  });

  it('says on the closed row that talent points are unspent', () => {
    fourSlots({ mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(MASTERY_TALENT_CAP), runs: 3 } } } });
    useProfileStore.getState().updateRunChoices({ party: { slots: [{ classId: 'class.vanguard', raceId: 'race.human' }] } });
    render(<PrepareScreen />);
    expect(toggles()[0]?.getAttribute('aria-expanded')).toBe('false');
    expect(party().getByText(/unspent talent points/)).toBeTruthy();
  });

  it('shows the stats on the closed row, ranged where the race is random', () => {
    // A fresh guild recruits only Humans: Briarfolk gives the random race a second answer.
    useProfileStore.setState((s) => ({ profile: { ...s.profile, upgrades: { owned: ['upgrade.briarfolk_recruitment'], ranks: {} } } }));
    useProfileStore.getState().updateRunChoices({ party: { slots: [{ classId: 'class.vanguard', raceId: null }] } });
    render(<PrepareScreen />);
    const chips = within(party().getByRole('list', { name: 'Starting stats' })).getAllByRole('listitem');
    expect(chips.map((c) => c.textContent?.split(' ')[0])).toEqual(['BRN', 'FIN', 'WIT', 'GRT', 'HP', 'MP']);
    expect(chips.some((c) => c.textContent?.includes('–'))).toBe(true);
    expect(party().getByText('(any race)')).toBeTruthy();
  });
});

describe('the Omen lines', () => {
  it('keeps name, ranks and reward on one line with the tooltips', async () => {
    const user = userEvent.setup();
    const omen = OMENS.all()[0];
    if (omen === undefined) throw new Error('no Omens');
    const node = UPGRADES.all().find((n) => n.grants.some((g) => g.kind === 'unlock' && g.id === omen.id));
    useProfileStore.setState((s) => ({ profile: { ...s.profile, upgrades: { owned: [node?.id ?? ''], ranks: {} } } }));
    render(<PrepareScreen />);
    const line = within(screen.getByTestId(`omen-${omen.id}`));
    expect(line.getByText(omen.name, { selector: 'button, button *, span[tabindex]' })).toBeTruthy();
    const reward = line.getByTestId(`omen-reward-${omen.id}`);
    expect(reward.textContent).toBe('Reward +0%');
    await user.click(line.getByRole('radio', { name: 'I' }));
    const percent = Math.round((omen.ranks[0]?.reward ?? 0) * 100);
    expect(reward.textContent).toBe(`Reward +${percent}%`);
    await user.hover(reward);
    expect((await screen.findByRole('tooltip')).textContent).toContain(omen.ranks[0]?.text);
  });
});

describe('the pace keys', () => {
  const setSpeed = vi.fn();
  const off = () => () => undefined;
  const host = { setSpeed, onEvents: off, onSnapshot: off, onError: off } as unknown as SimHost;
  const press = (code: string, key: string) => fireEvent.keyDown(window, { code, key });
  const PACE: [string, string][] = [
    ['Space', ' '],
    ['Digit1', '1'],
    ['Digit3', '3'],
    ['Digit5', '5'],
  ];

  it.each(['camp', 'ended'])('do nothing in %s and leave the key to the browser', (where) => {
    setSpeed.mockReset();
    const unbind = bindHost(host);
    if (where === 'camp') useRunStore.getState().openPrepare();
    else useRunStore.setState({ screen: 'run', report: {} as RunReport });
    useSimStore.setState({ speed: 4, resumeSpeed: 4 });
    renderHook(() => useKeymap());
    for (const [code, key] of PACE) {
      // `true`: not prevented, so Space still presses a focused button.
      expect(press(code, key)).toBe(true);
    }
    expect(setSpeed).not.toHaveBeenCalled();
    expect(useSimStore.getState()).toMatchObject({ speed: 4, resumeSpeed: 4 });
    unbind();
  });

  it('pause and set the speed during a run', () => {
    setSpeed.mockReset();
    const unbind = bindHost(host);
    useRunStore.getState().runStarted();
    renderHook(() => useKeymap());
    act(() => void press('Digit3', '3'));
    expect(useSimStore.getState().speed).toBe(4);
    act(() => void press('Space', ' '));
    expect(useSimStore.getState()).toMatchObject({ speed: 0, resumeSpeed: 4 });
    unbind();
  });
});

describe('the speed a run starts at', () => {
  it.each([
    ['a paused run', 0],
    ['a 4× run', 4],
  ] as const)('is 1× after %s, from Descend and Rematch', (_name, last) => {
    const createHost = () => new InlineHost();
    const createSaveStore = () => new MemorySaveStore();
    render(<App seed={5} createHost={createHost} createSaveStore={createSaveStore} />);
    act(() => useRunStore.getState().startNext());
    for (const start of ['startNext', 'rematch'] as const) {
      act(() => useSimStore.getState().setSpeed(4));
      if (last === 0) act(() => useSimStore.getState().setSpeed(0));
      act(() => useRunStore.getState()[start]());
      expect(useSimStore.getState()).toMatchObject({ speed: 1, resumeSpeed: 1 });
    }
  });
});
