// @vitest-environment jsdom
/** Where Chart Fragments and Lost Charts show (ETH-300), and that nothing shows before they are met. */
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CURRENCY_FRAGMENTS, LOST_CHARTS, OMENS } from '../../src/content';
import { applyRunResult, newProfile } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';
import type { RunReport, SimEvent, Snapshot } from '../../src/sim';
import { CodexPanel } from '../../src/ui/codex/CodexPanel';
import { codexEntry, entryMarks } from '../../src/ui/codex/registry';
import { OmensPanel } from '../../src/ui/prepare/components/OmensPanel';
import type { PreparePanelProps } from '../../src/ui/prepare/types';
import { RunStatusPill } from '../../src/ui/shell/RunStatusPill';
import { RunSummary } from '../../src/ui/shell/RunSummary';
import { currencyRows, lostChartsOf, reportFromRecord } from '../../src/ui/shell/runSummaryText';
import { describe as describeEvent } from '../../src/ui/shell/text';
import { TopBar } from '../../src/ui/shell/TopBar';
import { StatsPanel } from '../../src/ui/stats/StatsPanel';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { TownPanel } from '../../src/ui/town/TownPanel';
import { fixtureDomains } from './fixtures';

const SKETCH = 'chart.rootwarden_sketch';
const SKETCH_NAME = 'The Rootwarden’s Sketch';

const reportOf = (outcome: 'victory' | 'wipe'): RunReport => ({
  result: {
    ...emptyRunResult(outcome),
    atRisk: { fragments: 10 },
    ...(outcome === 'wipe' ? { lost: { fragments: 3 } } : {}),
    extras: {
      'track.fragments': { fragments: 10, found: [SKETCH] },
      'track.codex': { [CURRENCY_FRAGMENTS.id]: ['seen'], [SKETCH]: ['seen'] },
    },
  },
  end: { outcome, turn: 10, cause: 'Done.', depth: 10 },
});

const bank = (report: RunReport) => useProfileStore.setState({ profile: applyRunResult(newProfile(), report.result) });

beforeEach(() => {
  resetProfileStore();
  useSimStore.getState().reset();
  useRunStore.getState().runStarted();
  useRunStore.getState().showPastRun(null);
});
afterEach(cleanup);

const topBar = () => <TopBar narrow={false} drawerOpen={false} drawerId="d" onToggleDrawer={() => undefined} />;

describe('before any Fragments', () => {
  it('shows none on the top bar or in town, and no chart name in the Codex', () => {
    render(topBar());
    expect(screen.queryByText('Chart Fragments')).toBeNull();
    cleanup();
    render(<TownPanel />);
    expect(screen.queryByText('Chart Fragments')).toBeNull();
    cleanup();
    render(<CodexPanel />);
    for (const chart of LOST_CHARTS.all()) expect(document.body.textContent).not.toContain(chart.name);
    for (const chart of LOST_CHARTS.all()) expect(entryMarks(codexEntry(chart.id) as NonNullable<ReturnType<typeof codexEntry>>, {})).toBeNull();
  });

  const omen = OMENS.all()[0]?.id as string;
  const focusTooltip = async (inside: HTMLElement) => {
    act(() => (inside.closest('[tabindex="0"]') as HTMLElement).focus());
    return (await screen.findByRole('tooltip')).textContent;
  };

  it('names no hidden currency in the Omens panel', async () => {
    const props = { profile: newProfile(), choices: { omens: { ranks: {} } }, update: () => undefined };
    render(<OmensPanel {...(props as unknown as PreparePanelProps)} />);
    const text = await focusTooltip(screen.getByText('Reward multiplier'));
    expect(text).toContain('every currency the run earns');
    expect(text).not.toContain('Fragments');
  });

  it('names none in the run status pill', async () => {
    const domains = fixtureDomains();
    const snap = {
      turn: 1,
      seed: 1,
      habitSlots: 1,
      runModifiers: [],
      floor: { id: 'd1', depth: 1, width: 1, height: 1, terrain: new Uint8Array(1), explored: { seen: 1, total: 1, fraction: 1 } },
      domains: { ...domains, stats: { ...domains.stats, rewardMultiplier: 1.25 } },
    } as unknown as Snapshot;
    useSimStore.getState().receiveSnapshot(snap);
    render(<RunStatusPill />);
    const text = await focusTooltip(screen.getByText('✦'));
    expect(text).toContain('every currency earned');
    expect(document.body.textContent).not.toContain('Fragments');
  });

  it('names none on a run summary with Omens', async () => {
    const result = { ...emptyRunResult('retreat'), extras: { 'run.omens': { omens: [{ id: omen, rank: 1 }], multiplier: 1.25 } } };
    render(<RunSummary />);
    act(() => useRunStore.getState().runEnded({ result, end: { outcome: 'retreat', turn: 1, cause: 'Done.', depth: 1 } }));
    const text = await focusTooltip(screen.getByText('Omen multiplier'));
    expect(text).toContain('every currency the run earns');
    expect(document.body.textContent).not.toContain('Fragments');
  });
});

describe('once earned', () => {
  it('shows them on the top bar and in town, even after a wipe that kept only some', () => {
    bank(reportOf('wipe'));
    render(topBar());
    expect(screen.getByText('Chart Fragments')).toBeTruthy();
    cleanup();
    render(<TownPanel />);
    expect(screen.getByText('Chart Fragments')).toBeTruthy();
    cleanup();
    // All spent: the Codex remembers the currency was met.
    const profile = useProfileStore.getState().profile;
    useProfileStore.setState({ profile: { ...profile, currencies: { ...profile.currencies, fragments: 0 } } });
    render(topBar());
    expect(screen.getByText('Chart Fragments')).toBeTruthy();
  });

  it('lists the charts found on the summary as banked or lost', () => {
    for (const [outcome, word] of [
      ['victory', '✔ banked'],
      ['wipe', '✘ lost in the wipe'],
    ] as const) {
      render(<RunSummary />);
      act(() => useRunStore.getState().runEnded(reportOf(outcome)));
      const section = screen.getByRole('region', { name: 'Lost Charts' });
      expect(section.textContent).toContain(`${SKETCH_NAME} ${word}`);
      expect(section.textContent).toContain(outcome === 'wipe' ? 'They can be found again.' : 'The Cartographer will want them.');
      expect(screen.getByRole('region', { name: 'Currencies' }).textContent).toContain('Chart Fragments');
      cleanup();
      useRunStore.getState().runStarted();
    }
  });

  it('keeps them in the run history and its rebuilt summary', () => {
    bank(reportOf('victory'));
    const record = useProfileStore.getState().profile.history.recent[0];
    if (record === undefined) throw new Error('no record');
    const past = reportFromRecord(record);
    expect(lostChartsOf(past)).toEqual([SKETCH]);
    expect(currencyRows(past).find((r) => r.key === 'fragments')).toMatchObject({ atRisk: 10, banked: 10 });
    render(<StatsPanel />);
    expect(document.body.textContent).toContain(`Lost Charts banked: ${SKETCH_NAME}`);
    expect(document.body.textContent).toContain('10 Chart Fragments');
  });

  it('logs each award, naming the chart in the fallen boss’s line', () => {
    const at = { floor: 'd1', pos: { x: 1, y: 1 }, turn: 1 };
    const text = (e: SimEvent) => describeEvent(e, () => 'Brannoc').text;
    expect(text({ type: 'lostChartFound', chart: SKETCH, name: SKETCH_NAME, monsterDef: 'monster.elder_brightcap', ...at } as SimEvent)).toContain(`carried ${SKETCH_NAME}`);
    expect(text({ type: 'fragmentsAwarded', amount: 8, source: 'encounter.x', name: 'Silent Bellfoundry', ...at })).toBe('Silent Bellfoundry: +8 Chart Fragments.');
    expect(text({ type: 'stratumEntered', stratum: 'stratum.salt_catacombs', name: 'The Salt Catacombs', depth: 10, fragments: 4, floor: 'd10', turn: 1 })).toBe(
      'The party enters The Salt Catacombs. +4 Chart Fragments.',
    );
  });
});
