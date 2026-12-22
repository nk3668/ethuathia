// @vitest-environment jsdom
/**
 * The Cartographer on screen (ETH-301): the Town tree and the Codex, with test section types registered
 * in this file only (Vitest isolates modules per file).
 */
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BONUS_SECTIONS, BUILDINGS, CURRENCY_FRAGMENTS, defineBonusSection, registerCartographer, UPGRADES } from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import type { Profile } from '../../src/meta';
import { CodexPanel, CodexTab } from '../../src/ui/codex/CodexPanel';
import currency from '../../src/ui/codex/renderers/currency';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { TownPanel } from '../../src/ui/town/TownPanel';
import { emptyRunResult } from '../../src/sim';
import { registerTestSection, TEST_SECTION_ID } from '../../tools/testSection';

beforeAll(() => {
  registerTestSection();
  defineBonusSection({ ...BONUS_SECTIONS.get(TEST_SECTION_ID), id: 'section.elder_grove', name: 'Elder Grove' });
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
    expect(screen.queryAllByRole('button', { name: /Vault Plans|Trial Writ/, hidden: true })).toHaveLength(0);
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

  it('keeps it all out of sight until the Underfold is open, then shows it without a remount', async () => {
    const user = userEvent.setup();
    render(
      <>
        <TownPanel />
        <CodexPanel />
      </>,
    );
    const secrets = ['Underfold', 'Cartographer', 'Rootpaths', 'Access charts', 'Rootwarden', 'Surveyor’s Case'];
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
    expect(screen.getByRole('button', { name: 'Access charts' })).toBeTruthy();
  });

  it('counts its building and chart only once the Underfold is open', () => {
    const total = () => Number(/(\d+) \/ (\d+)/.exec(document.body.textContent ?? '')?.[2]);
    render(<CodexTab />);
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
    expect(spent(applyRunResult(newProfile(), emptyRunResult('victory')))).toBe('On access charts, which open sealed Reaches.');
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
    expect(detail.textContent).toContain('at least three predators');
    expect(detail.textContent).toContain('Also pays 5 Chart Fragments, once per run.');
    expect(detail.textContent).not.toContain('Requires');
  });

  it('keeps an open building shown', () => {
    useProfileStore.setState({ profile: opened() });
    render(<TownPanel />);
    expect(screen.getByRole('tab', { name: /Cartographer/ })).toBeTruthy();
  });
});
