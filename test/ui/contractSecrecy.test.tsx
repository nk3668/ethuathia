// @vitest-environment jsdom
/** What each screen says about the relic contract's depth bonus (ETH-354). */
import { cleanup, render, screen, within, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTRACT_RECOVER_RELIC, DUNGEON_UNDERFOLD } from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import { emptyRunResult, renownForFloor } from '../../src/sim';
import type { RunReport, Snapshot } from '../../src/sim';
import { ExplainCard } from '../../src/ui/codex/Explain';
import { codexEntry } from '../../src/ui/codex/registry';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { RunStatusPill } from '../../src/ui/shell/RunStatusPill';
import { RunSummary } from '../../src/ui/shell/RunSummary';
import { renownFormula } from '../../src/ui/shell/runSummaryText';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { fixtureDomains } from './fixtures';

const RELIC = CONTRACT_RECOVER_RELIC.id;
const RULE = '100 Renown, plus 140 for each floor the dungeon has past 12';

beforeEach(() => {
  resetProfileStore();
  useSimStore.getState().reset();
});
afterEach(cleanup);

/** Banks the first Old Delve victory, which opens the Underfold. */
function openUnderfold(): void {
  const won = applyRunResult(newProfile(), {
    ...emptyRunResult('victory'),
    extras: { 'quests.objectives': [{ key: 'contract:contract.long_muster', owner: { kind: 'contract', id: 'contract.long_muster' }, status: 'complete' }] },
  });
  useProfileStore.setState({ profile: won });
}

/** The Prepare screen's text with `dungeon` chosen (the Underfold opens on a first Old Delve victory). */
function prepareText(dungeon: string | null): string {
  if (dungeon !== null) {
    openUnderfold();
    const won = useProfileStore.getState().profile;
    useProfileStore.setState({ profile: { ...won, prepare: { ...won.prepare, choices: { ...won.prepare.choices, dungeon: { dungeonId: dungeon } } } } });
  }
  useRunStore.setState({ screen: 'prepare', startError: null });
  render(<PrepareScreen />);
  if (screen.queryByTestId('prepare-contracts') === null) {
    act(() => screen.getByRole('tab', { name: /^Embark/ }).click());
  }
  return screen.getByTestId('prepare-contracts').textContent ?? '';
}

describe('contract depth bonus text', () => {
  it('shows exact prices on Prepare in both dungeons', () => {
    expect(prepareText(null)).toContain('Pays 150 Renown');
    expect(screen.getByTestId('prepare-contracts').textContent).not.toContain('for each floor');
    cleanup();
    resetProfileStore();
    const text = prepareText(DUNGEON_UNDERFOLD.id);
    expect((screen.getByRole('radio', { name: /Underfold/ }) as HTMLInputElement).checked).toBe(true);
    expect(text).toContain('Pays 1.2k Renown and 15 Chart Fragments');
    expect(text).not.toContain('for each floor');
  });

  it('shows the full Guild-adjusted quote without truncating the last digits', () => {
    prepareText(DUNGEON_UNDERFOLD.id);
    const profile = useProfileStore.getState().profile;
    const owned = ['upgrade.contract_bounty'];
    act(() => useProfileStore.setState({ profile: { ...profile, upgrades: { owned, ranks: { 'upgrade.contract_bounty': 1 } } } }));
    expect(screen.getByTestId('prepare-contracts').textContent).toContain('Pays 1.32k Renown and 15 Chart Fragments (+10% Guild)');
  });

  it('reveals the second price in the Codex only after the dungeon opens', () => {
    const reward = () => {
      const entry = codexEntry(RELIC);
      const fields = entry?.renderer.fields?.(entry.def as never, useProfileStore.getState().profile) ?? [];
      return fields.find((f) => f.label === 'Reward')?.value;
    };
    expect(reward()).toBe('150 Renown');
    openUnderfold();
    expect(reward()).toBe('The Old Delve · 150 Renown / The Underfold · 1.2k Renown and 15 Chart Fragments');
  });

  it('updates a shown Codex tooltip when the profile opens the dungeon', () => {
    render(<ExplainCard id={RELIC} fields="all" reveal />);
    expect(document.body.textContent).toContain('150 Renown');
    expect(document.body.textContent).not.toContain('Underfold');
    expect(document.body.textContent).not.toContain('for each floor');
    act(() => openUnderfold());
    expect(document.body.textContent).toContain('1.2k Renown and 15 Chart Fragments');
  });

  it('is in the contract chip tooltip until the exact reward is known', async () => {
    const snap = (reward: number, hidden: boolean): Snapshot => {
      const domains = fixtureDomains();
      return {
        turn: 1,
        seed: 1,
        habitSlots: 1,
        floor: { id: 'd1', depth: 1, width: 1, height: 1, terrain: new Uint8Array(1), explored: { seen: 1, total: 1, fraction: 1 } },
        domains: {
          ...domains,
          quests: {
            contracts: [
              { contract: RELIC, current: 0, target: 1, complete: false, reward: { renown: reward }, ...(hidden ? { depthBonus: { perFloor: 140, past: 12 } } : {}) },
            ],
          },
        },
      } as unknown as Snapshot;
    };
    useSimStore.getState().receiveSnapshot(snap(100, true));
    render(<RunStatusPill />);
    const chip = within(screen.getByRole('region', { name: 'Run status' })).getByText(/Recover the relic/);
    act(() => (chip.closest('[tabindex="0"]') as HTMLElement).focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain(`Reward: ${RULE}.`);
    act(() => useSimStore.getState().receiveSnapshot(snap(1500, false)));
    expect(screen.getByRole('tooltip').textContent).toContain('Reward: 1.5k Renown.');
    expect(screen.getByRole('tooltip').textContent).not.toContain('for each floor');
  });

  it('is on the run summary for an unfinished contract on an unrevealed dungeon', () => {
    const report: RunReport = {
      result: {
        ...emptyRunResult('retreat'),
        extras: {
          'track.contracts': [{ contract: RELIC, reward: { renown: 100 }, depthBonus: { perFloor: 140, past: 12 }, complete: false }],
        },
      },
      end: { outcome: 'retreat', turn: 10, cause: 'Left.', depth: 2 },
    };
    useRunStore.setState({ report, summaryOpen: true, pastRun: null });
    render(<RunSummary />);
    expect(screen.getByRole('region', { name: 'Contracts' }).textContent).toContain(`not complete · unpaid: ${RULE}`);
  });

  it('reports both currencies separately from the individual contract prices', () => {
    const report: RunReport = {
      result: {
        ...emptyRunResult('victory'),
        extras: {
          'track.contracts': [
            { contract: RELIC, reward: { renown: 150 }, complete: true },
            { contract: 'contract.cold_anvil', reward: { trophies: 100 }, complete: true },
          ],
          'run.contractBonus': { renown: 15, trophies: 10 },
        },
      },
      end: { outcome: 'victory', turn: 120, cause: 'Home.', depth: 9 },
    };
    useRunStore.setState({ report, summaryOpen: true, pastRun: null });
    render(<RunSummary />);
    expect(screen.getByRole('region', { name: 'Contracts' }).textContent).toContain('Multi-contract bonus · 15 Renown and 10 Trophies before Omens');
  });

  it('includes Contract bonus in the Renown breakdown bar and legend percentages', () => {
    const report: RunReport = {
      result: {
        ...emptyRunResult('victory'),
        atRisk: { renown: 400 },
        turns: 0,
        deepestDepth: 1,
        extras: {
          'track.contracts': [
            { contract: RELIC, reward: { renown: 150 }, complete: true },
            { contract: 'contract.deep_sounding', reward: { renown: 170 }, complete: true },
          ],
          'run.contractBonus': { renown: 32 },
        },
      },
      end: { outcome: 'victory', turn: 0, cause: 'Home.', depth: 1 },
    };
    useRunStore.setState({ report, summaryOpen: true, pastRun: null });
    render(<RunSummary />);
    expect(document.body.textContent).toContain('Floor 1: 0');
    expect(document.body.textContent).toContain('Contract bonus: +32');
    const bonusSeg = document.querySelector('[data-source="contractBonus"]');
    expect(bonusSeg).not.toBeNull();
    // 320 / 400 = 80%, 32 / 400 = 8%, 48 / 400 = 12%
    expect(document.body.textContent).toContain('Contracts 80%');
    expect(document.body.textContent).toContain('Contract bonus 8%');
    expect(document.body.textContent).toContain('Other 12%');
  });

  it('is explained in the Renown formula, with a deep example floor', () => {
    const fresh = newProfile();
    const locked = renownFormula(fresh);
    expect(locked.text).toContain('10 × floor^0.8 in the Old Delve');
    expect(locked.examples).toContain('Old Delve · Floor 2: 17 · Floor 10: 63');
    expect(locked.text + locked.examples).not.toMatch(/Underfold|floor past 12|Floor 20|floor\^1\.3/i);
    const open = renownFormula({ ...fresh, milestones: { unlocked: [{ id: DUNGEON_UNDERFOLD.id, run: 1 }] } });
    expect(open.text).toContain('In the Underfold, earn 30 × floor^0.8');
    expect(open.examples).toContain(`Floor 20: ${renownForFloor(20, 0.8, 30)}`);
    // The formula as worded gives the examples' numbers.
    expect(renownForFloor(20, 0.8, 30)).toBe(Math.round(30 * 20 ** 0.8));
  });
});
