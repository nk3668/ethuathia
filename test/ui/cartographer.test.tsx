// @vitest-environment jsdom
/**
 * The Cartographer on screen (ETH-301): the Town tree and the Codex, with test section types registered
 * in this file only (Vitest isolates modules per file).
 */
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BUILDINGS, CURRENCY_FRAGMENTS, registerCartographer, UPGRADES, BONUS_SECTIONS, CARTOGRAPHER_CHARTS } from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { CodexModal, CodexPanel } from '../../src/ui/codex/CodexPanel';
import currency from '../../src/ui/codex/renderers/currency';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { TownPanel } from '../../src/ui/town/TownPanel';
import { emptyRunResult } from '../../src/sim';
import { registerTestSection } from '../../tools/testSection';
import { cloneTestSection } from '../sectionClone';

beforeAll(() => {
  registerTestSection();
  cloneTestSection('section.elder_grove', 'Elder Grove');
  registerCartographer();
});
beforeEach(() => {
  resetProfileStore();
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
});
afterEach(() => {
  cleanup();
  resetProfileStore();
});

function opened(): Profile {
  const p = newProfile();
  return { ...p, milestones: { unlocked: [{ id: 'building.cartographer', run: 1 }] } };
}

describe('the Cartographer on screen', () => {
  it('shows a chart’s risk, reward and Lost Chart without naming an unentered stratum', async () => {
    const user = userEvent.setup();
    useProfileStore.setState({ profile: opened() });
    render(<TownPanel />);
    await user.click(screen.getByRole('tab', { name: /Cartographer/ }));
    await user.click(screen.getByRole('button', { name: /Rootpaths/ }));
    const detail = screen.getByRole('region', { name: 'Rootpaths details' });
    expect(detail.textContent).toContain('Risk:');
    expect(detail.textContent).toContain('Reward:');
    expect(detail.textContent).toContain('The Rootwarden’s Sketch (not held)');
    expect(detail.textContent).toContain('carried by something deeper in the Underfold');
    expect(document.body.textContent).not.toContain('Mycelial Warren');
    // No chart is listed for a section type the game doesn't have.
    for (const chart of CARTOGRAPHER_CHARTS.filter((n) => !n.grants.some((g) => g.kind === 'unlock' && BONUS_SECTIONS.has(g.id)))) {
      expect(screen.queryAllByRole('button', { name: new RegExp(chart.name), hidden: true }), chart.name).toHaveLength(0);
    }
  });

  it('lists the building and its chart in the Codex, with the same carrier words', async () => {
    const user = userEvent.setup();
    useProfileStore.setState({ profile: opened() });
    render(<CodexPanel />);
    await user.click(screen.getByRole('button', { name: /^Rootpaths/ }));
    expect(document.body.textContent).toContain('The Rootwarden’s Sketch, carried by something deeper in the Underfold');
    expect(document.body.textContent).toContain('10 Chart Fragments');
    expect(document.body.textContent).not.toContain('Mycelial Warren');
    expect(screen.getByRole('button', { name: /^Cartographer/ })).toBeTruthy();
    // No other building or upgrade joins the Codex.
    expect(screen.queryByRole('button', { name: /^Smithy/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Hardy Recruits/ })).toBeNull();
    expect(BUILDINGS.all().length).toBeGreaterThan(1);
    expect(UPGRADES.all().length).toBeGreaterThan(1);
  });

  it('lists Prospector’s Eye in the Codex with its prices and numbers', async () => {
    const user = userEvent.setup();
    useProfileStore.setState({ profile: opened() });
    render(<CodexPanel />);
    await user.click(screen.getByRole('button', { name: /^Prospector’s Eye/ }));
    expect(document.body.textContent).toContain('4 Chart Fragments, then 8 Chart Fragments, then 16 Chart Fragments');
    expect(document.body.textContent).toContain('+5 points to the chance floor gear is enchanted');
    expect(document.body.textContent).toContain('Rank 0 of 3');
  });

  it('names the bonus among this run’s town upgrades on Prepare', () => {
    useProfileStore.setState({ profile: { ...opened(), upgrades: { ...newProfile().upgrades, owned: ['upgrade.prospectors_eye'] } } });
    useRunStore.setState({ screen: 'prepare', startError: null });
    render(<PrepareScreen />);
    expect(document.body.textContent).toContain('+5 points to the chance floor gear is enchanted');
    expect(document.body.textContent).toContain('(rank 1/3)');
  });

  it('keeps it all out of sight until the Underfold is open, then shows it without a remount', async () => {
    const user = userEvent.setup();
    render(
      <>
        <TownPanel />
        <CodexPanel />
      </>,
    );
    const secrets = ['Underfold', 'Cartographer', 'Rootpaths', 'Prospector', 'Cartography', 'Rootwarden', 'Surveyor’s Case'];
    const unseen = () => {
      for (const secret of secrets) expect(document.body.textContent, secret).not.toContain(secret);
    };
    unseen();
    const search = screen.getByRole('searchbox', { name: 'Search the Codex' });
    for (const query of ['Underfold', 'Cartographer', 'Rootpaths', 'Sketch', 'surveyor']) {
      await user.clear(search);
      await user.type(search, query);
      expect(screen.queryByRole('button', { name: /Cartographer|Rootpaths|Sketch|Surveyor/ }), query).toBeNull();
    }
    await user.clear(search);

    act(() => useProfileStore.getState().applyRunResult(emptyRunResult('victory')));
    expect(screen.getByRole('tab', { name: /Cartographer/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Rootpaths/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Cartographer/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cartography' })).toBeTruthy();
  });

  it('counts its building and chart only once the Underfold is open', () => {
    const total = () => Number(/(\d+) \/ (\d+)/.exec(document.body.textContent ?? '')?.[2]);
    useUiStore.setState({ openWindow: 'codex' });
    render(<CodexModal />);
    const before = total();
    act(() => useProfileStore.getState().applyRunResult(emptyRunResult('victory')));
    // The building, the chart, the surveyor's case contract and the Underfold with its contracts.
    expect(total()).toBeGreaterThanOrEqual(before + 4);
    act(() => resetProfileStore());
    expect(total()).toBe(before);
  });

  it('says where Fragments go in words that fit before and after', () => {
    const spent = (p: Profile) => currency.fields?.(CURRENCY_FRAGMENTS, p).find((f) => f.label === 'Spent')?.hint;
    expect(spent(newProfile())).toBe('The Cartographer is not in town yet. What you bank is kept for it.');
    expect(spent(applyRunResult(newProfile(), emptyRunResult('victory')))).toBe('On access charts, which open sealed Reaches, and on better floor finds.');
  });

  it('keeps the quest off a fresh Prepare screen', () => {
    useRunStore.setState({ screen: 'prepare', startError: null });
    render(<PrepareScreen />);
    expect(document.body.textContent).not.toMatch(/Surveyor|Cartographer|Underfold/);
  });

  it('offers the quest on Prepare once the Underfold is open', () => {
    useProfileStore.setState({ profile: applyRunResult(newProfile(), emptyRunResult('victory')) });
    useRunStore.setState({ screen: 'prepare', startError: null });
    render(<PrepareScreen />);
    const contracts = screen.getByTestId('prepare-contracts');
    const box = () => within(contracts).getByRole('checkbox', { name: /The Surveyor’s Case/ }) as HTMLInputElement;
    expect(box().disabled).toBe(true);
    expect(box().closest('label')?.textContent).toContain('only offered in The Underfold');
    act(() => screen.getByRole('radio', { name: /The Underfold/ }).click());
    expect(box().disabled).toBe(false);
  });

  it('says what a chart pays and asks for nothing it doesn’t need', async () => {
    const user = userEvent.setup();
    useProfileStore.setState({ profile: opened() });
    render(<TownPanel />);
    await user.click(screen.getByRole('tab', { name: /Cartographer/ }));
    await user.click(screen.getByRole('button', { name: /Rootpaths/ }));
    const detail = screen.getByRole('region', { name: 'Rootpaths details' });
    expect(detail.textContent).toContain('predators patrol the ring around a safe clearing, with more in larger groves');
    expect(detail.textContent).toContain('Also pays 5 Chart Fragments, once per run.');
    expect(detail.textContent).not.toContain('Requires');
  });

  it('keeps an open building shown', () => {
    useProfileStore.setState({ profile: opened() });
    render(<TownPanel />);
    expect(screen.getByRole('tab', { name: /Cartographer/ })).toBeTruthy();
  });
});
