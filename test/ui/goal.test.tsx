// @vitest-environment jsdom
/** The goal line (ETH-227): the top bar, the run summary and the Town's pin toggle. */
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BUILDING_GUILD_HALL } from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { createRun, emptyRunResult, snapshot } from '../../src/sim';
import type { RunReport } from '../../src/sim';
import { RunSummary } from '../../src/ui/shell/RunSummary';
import { TopBar } from '../../src/ui/shell/TopBar';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { UpgradeTree } from '../../src/ui/town/UpgradeTree';

const HARDY = 'upgrade.hardy_recruits';
const RATIONS = 'upgrade.field_rations';

function reset(): void {
  resetProfileStore();
  useSimStore.getState().reset();
  useRunStore.getState().runStarted();
  useRunStore.getState().showPastRun(null);
}
beforeEach(reset);
afterEach(() => {
  cleanup();
  reset();
});

function setProfile(renown: number, changes: Partial<Profile> = {}): void {
  const base = newProfile();
  useProfileStore.setState({ profile: { ...base, currencies: { ...base.currencies, renown }, ...changes } });
}

const topBar = () => <TopBar narrow={false} drawerOpen={false} drawerId="d" onToggleDrawer={() => undefined} />;

/** A run on screen with `renown` at risk, ended or not. */
function running(renown: number, ended = false): void {
  const snap = snapshot(createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], depth: 2 }, 7));
  const end = ended ? { outcome: 'retreat' as const, turn: 1, cause: 'Done.', depth: 1 } : null;
  act(() => {
    useRunStore.setState({ screen: 'run' });
    useSimStore.getState().receiveSnapshot({ ...snap, domains: { ...snap.domains, run: { ...snap.domains.run, atRisk: { renown }, end } } });
  });
}

/** The focusable goal line. */
const line = () => screen.getByText(/^(Pinned goal|Goal):$/).closest('[tabindex="0"]') as HTMLElement;

describe('the goal line in the top bar', () => {
  it('shows the automatic pick in camp, with the banked count', () => {
    useRunStore.setState({ screen: 'prepare' });
    setProfile(60);
    render(topBar());
    expect(line().textContent).toContain('Goal: Hardy Recruits I');
    expect(line().textContent).toContain('60/120');
    expect(line().textContent).not.toContain('at risk');
  });

  it('keeps at-risk currency apart from the banked count, and drops it once the run has ended', async () => {
    setProfile(60);
    render(topBar());
    running(100);
    expect(line().textContent).toContain('60/120');
    expect(line().textContent).toContain('+100 at risk');
    act(() => line().focus());
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip.textContent).toContain('60 of 120 banked (50%), +100 at risk');
    expect(tooltip.textContent).toContain('would cover the price');
    expect(tooltip.textContent).toContain('Picked automatically');
    running(100, true);
    expect(line().textContent).not.toContain('at risk');
  });

  it('names a pinned upgrade and what locks it', () => {
    setProfile(60, { goal: { pinned: RATIONS } });
    render(topBar());
    expect(line().textContent).toContain('Pinned goal: Field Rations I');
    expect(line().textContent).toContain('Needs Hardy Recruits first.');
  });

  it('says in words when it is ready to buy', () => {
    setProfile(500, { goal: { pinned: HARDY } });
    render(topBar());
    expect(line().textContent).toContain('Ready to buy');
  });
});

const report: RunReport = {
  result: { ...emptyRunResult('retreat'), atRisk: { renown: 120 }, turns: 10, deepestDepth: 1 },
  end: { outcome: 'retreat', turn: 10, cause: 'The party turned back.', depth: 1 },
};

/** Banks `report` on top of `renown`, then ends the run. */
function endRun(renown: number): void {
  setProfile(renown);
  act(() => useProfileStore.setState((s) => ({ profile: applyRunResult(s.profile, report.result) })));
  act(() => useRunStore.getState().runEnded(report));
}

describe('the goal line in the run summary', () => {
  it('shows the goal from before the run, paid for by it', () => {
    render(<RunSummary />);
    endRun(50);
    const goal = screen.getByRole('group', { name: 'Goal' });
    expect(goal.textContent).toContain('Goal: Hardy Recruits I');
    expect(goal.textContent).toContain('170/120');
    expect(goal.textContent).toContain('This run paid for it: ready to buy in Town.');
    expect(screen.queryByLabelText('Run receipt')).toBeNull();
    expect(screen.queryByLabelText('Currency banked versus lost')).toBeNull();
  });

  it('shows the banked total after a run that did not pay for it all', () => {
    render(<RunSummary />);
    setProfile(0, { goal: { pinned: 'upgrade.contract_bounty' } });
    act(() => useProfileStore.setState((s) => ({ profile: applyRunResult(s.profile, report.result) })));
    act(() => useRunStore.getState().runEnded(report));
    const goal = screen.getByRole('group', { name: 'Goal' });
    expect(goal.textContent).toContain('120/');
    expect(goal.textContent).not.toContain('ready to buy');
  });

  it('has none for a run opened from the history', () => {
    render(<RunSummary />);
    const profile = applyRunResult(newProfile(), report.result);
    act(() => useProfileStore.setState({ profile }));
    act(() => useRunStore.getState().showPastRun(profile.history.recent[0] ?? null));
    expect(screen.getByRole('dialog', { name: 'Run 1 · Retreat' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Goal' })).toBeNull();
  });
});

describe('the pin in the Town', () => {
  it('toggles, marks the node, works during a run, and Start over clears it', async () => {
    const user = userEvent.setup();
    setProfile(0);
    useRunStore.setState({ screen: 'run' });
    render(<UpgradeTree buildingId={BUILDING_GUILD_HALL.id} />);
    await user.click(screen.getByRole('button', { name: /^Hardy Recruits/ }));
    const pin = screen.getByRole('button', { name: 'Pin as goal' });
    expect(pin.getAttribute('aria-pressed')).toBe('false');
    await user.click(pin);
    expect(useProfileStore.getState().profile.goal.pinned).toBe(HARDY);
    expect(screen.getByRole('button', { name: 'Pinned as goal' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /^Hardy Recruits/ }).textContent).toContain('Goal');
    await user.click(screen.getByRole('button', { name: 'Pinned as goal' }));
    expect(useProfileStore.getState().profile.goal.pinned).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Pin as goal' }));
    await act(async () => void (await useProfileStore.getState().hardReset()));
    expect(useProfileStore.getState().profile.goal.pinned).toBeNull();
  });

  it('is not offered for a fully bought upgrade', async () => {
    const user = userEvent.setup();
    setProfile(0, { upgrades: { owned: ['upgrade.second_berth'], ranks: {} } });
    render(<UpgradeTree buildingId={BUILDING_GUILD_HALL.id} />);
    await user.click(screen.getByRole('button', { name: /^Second Berth/ }));
    expect(screen.queryByRole('button', { name: /as goal/ })).toBeNull();
  });
});
