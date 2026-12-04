// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTRACT_CHAINED_FOLIO, UPGRADES } from '../../src/content';
import type { UpgradeNodeDef } from '../../src/content';
import { applyRunResult, newProfile, upgradeShare } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';
import type { RunReport } from '../../src/sim';
import { RunSummary } from '../../src/ui/shell/RunSummary';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { TownPanel } from '../../src/ui/town/TownPanel';

beforeEach(resetProfileStore);
afterEach(() => {
  cleanup();
  resetProfileStore();
  useRunStore.getState().runStarted();
});

/** A retreat that brought the guild's anvil home: the Smithy's quest done (ETH-093). */
const ANVIL = [{ key: 'contract:contract.cold_anvil', owner: { kind: 'contract', id: 'contract.cold_anvil' }, status: 'complete' }];
const DEEP: RunReport = {
  result: { ...emptyRunResult('retreat'), turns: 400, deepestDepth: 3, extras: { 'quests.objectives': ANVIL } },
  end: { outcome: 'retreat', turn: 400, cause: 'The party turned back.', depth: 3 },
};

describe('locked buildings in the Town tab', () => {
  it('shows a locked building with its milestone and progress', async () => {
    const user = userEvent.setup();
    const p = newProfile();
    useProfileStore.setState({ profile: { ...p, history: { ...p.history, totals: { ...p.history.totals, runs: 1, deepestDepth: 2 } } } });
    render(<TownPanel />);
    const tab = screen.getByRole('tab', { name: /Smithy/ });
    expect(tab.textContent).toContain('(locked)');
    await user.click(tab);
    const panel = screen.getByRole('tabpanel');
    expect(panel.textContent).toContain('Smithy is locked');
    expect(panel.textContent).toContain('Unlocks when you: Complete the contract The Cold Anvil and walk out of the dungeon');
    expect(panel.textContent).toContain('Not completed yet');
    expect(panel.textContent).toContain('Quest: The Cold Anvil. Take it as a contract on the Prepare screen.');
    expect(within(panel).queryByRole('list', { name: 'Upgrades' })).toBeNull();
  });

  it('opens the building once a run meets the milestone, and the run summary says so', () => {
    render(
      <>
        <TownPanel />
        <RunSummary />
      </>,
    );
    act(() => {
      useProfileStore.getState().applyRunResult(DEEP.result);
      useRunStore.getState().runEnded(DEEP);
    });
    const tab = screen.getByRole('tab', { name: /Smithy/ });
    expect(tab.textContent).not.toContain('(locked)');
    const unlocked = within(screen.getByRole('dialog')).getByRole('region', { name: 'Unlocked' });
    expect(unlocked.textContent).toContain('Smithy opens in town: you brought the anvil home.');
    expect(tab.textContent).toContain('New');
  });

  it('lists nothing unlocked when the run opened nothing', () => {
    useProfileStore.setState({ profile: applyRunResult(newProfile(), { ...DEEP.result, extras: {} }) });
    render(<RunSummary />);
    act(() => useRunStore.getState().runEnded(DEEP));
    expect(within(screen.getByRole('dialog')).queryByRole('region', { name: 'Unlocked' })).toBeNull();
  });

  it('shows the Library locked until The Chained Folio is done, updates the quest hint at 30%, and opens it in Town', async () => {
    const user = userEvent.setup();
    const p = newProfile();
    const total = upgradeShare(p).total;
    render(<TownPanel />);
    const lockedTab = screen.getByRole('tab', { name: /Library/ });
    expect(lockedTab.textContent).toContain('(locked)');
    await user.click(lockedTab);
    const lockedPanel = screen.getByRole('tabpanel');
    expect(lockedPanel.textContent).toContain('Library is locked');
    expect(lockedPanel.textContent).toContain('Unlocks when you: Complete the contract The Chained Folio and walk out of the dungeon');
    expect(lockedPanel.textContent).toContain(`Quest: The Chained Folio. Not offered yet. Buy 30% of the open buildings' upgrades: 0 of ${total}.`);
    cleanup();

    // Once at least 30% of open buildings' upgrades are bought, the hint points to the Prepare screen.
    const seenGroups = new Set<string>();
    const hallIds: string[] = [];
    for (const node of UPGRADES.all() as readonly UpgradeNodeDef[]) {
      if (node.building !== 'building.guild_hall' || node.tier >= 4) continue;
      if (node.exclusiveGroup !== undefined) {
        if (seenGroups.has(node.exclusiveGroup)) continue;
        seenGroups.add(node.exclusiveGroup);
      }
      hallIds.push(node.id);
    }
    const need = Math.ceil(0.3 * total);
    const chosen = hallIds.slice(0, need);
    const ranks = Object.fromEntries(chosen.flatMap((id) => (UPGRADES.get(id).ranks ? [[id, UPGRADES.get(id).ranks?.max ?? 1]] : [])));
    useProfileStore.setState({ profile: { ...p, upgrades: { owned: chosen, ranks } } });
    render(<TownPanel />);
    await user.click(screen.getByRole('tab', { name: /Library/ }));
    expect(screen.getByRole('tabpanel').textContent).toContain('Quest: The Chained Folio. Take it as a contract on the Prepare screen.');
    cleanup();

    // Finishing The Chained Folio opens the Library, announces it in the run summary, and marks the tab New.
    resetProfileStore();
    const folioReport: RunReport = {
      result: {
        ...emptyRunResult('victory'),
        turns: 450,
        deepestDepth: 4,
        extras: {
          'quests.objectives': [{ key: `contract:${CONTRACT_CHAINED_FOLIO.id}`, owner: { kind: 'contract', id: CONTRACT_CHAINED_FOLIO.id }, status: 'complete' }],
        },
      },
      end: { outcome: 'victory', turn: 450, cause: 'The party walked out of the dungeon.', depth: 4 },
    };
    render(
      <>
        <TownPanel />
        <RunSummary />
      </>,
    );
    act(() => {
      useProfileStore.getState().applyRunResult(folioReport.result);
      useRunStore.getState().runEnded(folioReport);
    });
    const openTab = screen.getByRole('tab', { name: /Library/ });
    expect(openTab.textContent).not.toContain('(locked)');
    expect(openTab.textContent).toContain('New');
    const unlocked = within(screen.getByRole('dialog')).getByRole('region', { name: 'Unlocked' });
    expect(unlocked.textContent).toContain('Library opens in town: you brought the chained folio home.');
    await user.click(openTab);
    const libraryPanel = screen.getByRole('tabpanel');
    expect(libraryPanel.textContent).toContain('Tactic tree');
    expect(libraryPanel.textContent).toContain('Retreat Signals');
    expect(libraryPanel.textContent).toContain('Warding Lore');
    expect(libraryPanel.textContent).toContain('The Sealed Index');
  });
});
