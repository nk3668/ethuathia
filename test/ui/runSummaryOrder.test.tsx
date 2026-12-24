// @vitest-environment jsdom
/**
 * The run summary's order (ETH-398): unlocks, earnings and best moments first; the floor by floor
 * and combat details folded away; a run opened from the history reads the same way.
 */
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyRunResult, newProfile } from '../../src/meta';
import { CHRONICLE_TRACKER, emptyRunResult } from '../../src/sim';
import type { ChronicleEntry, RunReport } from '../../src/sim';
import { RunSummary } from '../../src/ui/shell/RunSummary';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { EMPTY_ACTOR_METRICS } from '../../src/ui/stores/runMetrics';
import type { RunMetrics } from '../../src/ui/stores/runMetrics';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';

const MOMENT: ChronicleEntry = {
  kind: 'leveledUp',
  turn: 20,
  floor: 'd1',
  pos: { x: 1, y: 1 },
  depth: 1,
  actors: [1],
  ids: [],
  amount: 2,
};

const ANVIL = [{ key: 'contract:contract.cold_anvil', owner: { kind: 'contract', id: 'contract.cold_anvil' }, status: 'complete' }];

function report(extras: Record<string, unknown> = {}): RunReport {
  return {
    result: {
      ...emptyRunResult('retreat'),
      atRisk: { renown: 120, trophies: 4 },
      turns: 812,
      deepestDepth: 3,
      extras: {
        'run.end': { outcome: 'retreat', turn: 812, cause: 'The party turned back.', depth: 3 },
        'run.party': [{ actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
        'track.codex': { 'class.vanguard': ['seen'] },
        'track.contracts': [{ contract: 'contract.recover_relic', complete: false, reward: { renown: 100 } }],
        [CHRONICLE_TRACKER.id]: [MOMENT],
        ...extras,
      },
    },
    end: { outcome: 'retreat', turn: 812, cause: 'The party turned back.', depth: 3 },
  };
}

const METRICS: RunMetrics = {
  ...useSimStore.getState().runMetrics,
  byActor: { 1: { ...EMPTY_ACTOR_METRICS, damageDealt: 40, kills: 2 } },
};

/** Banks the run in the profile, then ends it, as the app does. */
function endRun(run: RunReport, metrics?: RunMetrics): void {
  act(() => useProfileStore.setState({ profile: applyRunResult(newProfile(), run.result) }));
  act(() => useRunStore.getState().runEnded(run, metrics));
}

/** The names of the dialog's sections, top to bottom, with the fold as `details`. */
function order(dialog: HTMLElement): string[] {
  return [...dialog.querySelectorAll('section[aria-label], details > summary')]
    // Only the body's own sections and folds, not ones nested inside another.
    .filter((el) => (el.tagName === 'SUMMARY' ? el.parentElement : el)?.parentElement?.closest('section, li, details') === null)
    .map((el) => el.getAttribute('aria-label') ?? el.textContent ?? '');
}

const fold = (dialog: HTMLElement, name: string) => within(dialog).getByText(name).closest('details') as HTMLDetailsElement;

/** The dialog's text with the fold taken out. */
function textOutsideFold(dialog: HTMLElement): string {
  const copy = dialog.cloneNode(true) as HTMLElement;
  for (const details of copy.querySelectorAll('details')) details.remove();
  return copy.textContent ?? '';
}

function reset(): void {
  resetProfileStore();
  useRunStore.getState().runStarted();
  useRunStore.getState().showPastRun(null);
  useSimStore.getState().reset();
}

beforeEach(reset);
afterEach(() => {
  cleanup();
  reset();
});

describe('run summary order (ETH-398)', () => {
  it('leads with unlocks, currencies and moments, then the party, contracts and the rest', () => {
    render(<RunSummary />);
    endRun(report({ 'quests.objectives': ANVIL }), METRICS);
    const dialog = screen.getByRole('dialog', { name: /Retreat/ });
    expect(order(dialog)).toEqual([
      'Unlocked',
      'Currencies',
      'Moments',
      'The party',
      'Contracts',
      'Class Mastery',
      'Codex discoveries',
      'Floor and combat details',
    ]);
  });

  it('keeps the floor by floor and combat details folded until the player opens them', async () => {
    const user = userEvent.setup();
    render(<RunSummary />);
    endRun(report(), METRICS);
    const dialog = screen.getByRole('dialog');
    const details = fold(dialog, 'Floor and combat details');
    expect(details.open).toBe(false);
    for (const name of ['Descent progress', 'Combat overview']) {
      expect(details.contains(within(dialog).getByRole('region', { name }))).toBe(true);
    }
    expect(details.contains(within(dialog).getByRole('list', { name: 'Renown per floor' }))).toBe(true);
    // The currency table and its loss note stay out in the open.
    expect(details.contains(within(dialog).getByRole('table', { name: '' }))).toBe(false);

    await user.click(within(details).getByText('Floor and combat details'));
    expect(details.open).toBe(true);
    expect(within(details).getByRole('table', { name: 'Party metric comparison' })).toBeTruthy();
    expect(details.textContent).toContain('Turns (812): +');
  });

  it('shows the floor reached and the turns once above the fold', () => {
    render(<RunSummary />);
    endRun(report(), METRICS);
    const text = textOutsideFold(screen.getByRole('dialog'));
    expect(text.match(/Floor 3/g)).toHaveLength(1);
    expect(text.match(/812/g)).toHaveLength(1);
    expect(text).toContain('Floor 3 reached · 812 turns');
  });

  it('leaves no empty space for unlocks or a receipt when a run opened and banked nothing', () => {
    render(<RunSummary />);
    const empty: RunReport = {
      result: { ...emptyRunResult('retreat'), turns: 5, deepestDepth: 1 },
      end: { outcome: 'retreat', turn: 5, cause: 'The party turned back.', depth: 1 },
    };
    endRun(empty);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('region', { name: 'Unlocked' })).toBeNull();
    expect(within(dialog).queryByLabelText('Run receipt')).toBeNull();
    expect(order(dialog)).toEqual(['Currencies', 'Floor details']);
  });

  it('reads a run opened from the history in the same order, without what its record does not keep', () => {
    render(<RunSummary />);
    const profile = applyRunResult(newProfile(), report({ 'quests.objectives': ANVIL }).result);
    act(() => useProfileStore.setState({ profile }));
    const record = profile.history.recent[0];
    if (record === undefined) throw new Error('Expected a recorded run');
    act(() => useRunStore.getState().showPastRun(record));
    const dialog = screen.getByRole('dialog', { name: 'Run 1 · Retreat' });
    expect(order(dialog)).toEqual(['Unlocked', 'Currencies', 'Moments', 'The party', 'Contracts', 'Codex discoveries', 'Floor details']);
    const details = fold(dialog, 'Floor details');
    expect(details.open).toBe(false);
    expect(within(details).getByRole('region', { name: 'Descent progress' })).toBeTruthy();
    expect(within(dialog).queryByRole('region', { name: 'Combat overview' })).toBeNull();
  });
});
