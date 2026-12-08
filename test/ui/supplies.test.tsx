// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ITEM_CALLING_SALT } from '../../src/content';
import { completeRunChoices, masteryXpForLevel, newProfile, supplyStock } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';
import type { RunReport } from '../../src/sim';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { RunSummary } from '../../src/ui/shell/RunSummary';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { TownPanel } from '../../src/ui/town/TownPanel';

const CALL_BACK_TALENTS = {
  'talent.lorekeeper_renew': 1,
  'talent.lorekeeper_gentle_hands': 3,
  'talent.lorekeeper_hale': 3,
  'talent.lorekeeper_sanctuary_ward': 1,
  'talent.lorekeeper_wide_circle': 2,
  'talent.lorekeeper_swift_mending': 3,
  'talent.lorekeeper_patient_healer': 2,
  'talent.lorekeeper_serene': 3,
  'talent.lorekeeper_triage': 1,
  'talent.lorekeeper_bulwark_of_faith': 3,
  'talent.lorekeeper_call_back': 1,
};

beforeEach(() => {
  resetProfileStore();
  useRunStore.getState().runStarted();
  useRunStore.getState().showPastRun(null);
  useRunStore.getState().openPrepare();
});

afterEach(() => {
  cleanup();
  resetProfileStore();
});

describe('Guild Hall Supplies UI (ETH-173)', () => {
  it('hides SuppliesList on a brand-new profile and shows it once Training Grounds is owned', async () => {
    const user = userEvent.setup();
    const p = newProfile();
    useProfileStore.setState({ profile: { ...p, currencies: { ...p.currencies, trophies: 100 } } });
    render(<TownPanel />);

    expect(screen.queryByRole('region', { name: 'Guild Supplies' })).toBeNull();

    // Unlock Training Grounds -> SuppliesList appears, Buy disabled while unaffordable.
    const unlocked = {
      ...p,
      upgrades: { ...p.upgrades, owned: ['upgrade.training_grounds'] },
      currencies: { ...p.currencies, trophies: 100 },
    };
    act(() => {
      useProfileStore.setState({ profile: unlocked });
    });

    const region = screen.getByRole('region', { name: 'Guild Supplies' });
    expect(within(region).getByTestId(`town-supply-stock-${ITEM_CALLING_SALT.id}`).textContent).toContain('0 / 10');
    const btn = within(region).getByRole('button', { name: /Buy 1/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);

    // Give 200 Trophies and buy 1.
    act(() => {
      useProfileStore.setState({ profile: { ...unlocked, currencies: { ...unlocked.currencies, trophies: 200 } } });
    });
    const activeBtn = within(region).getByRole('button', { name: /Buy 1/ });
    expect((activeBtn as HTMLButtonElement).disabled).toBe(false);
    await user.click(activeBtn);

    expect(supplyStock(useProfileStore.getState().profile, ITEM_CALLING_SALT.id)).toBe(1);
    expect(useProfileStore.getState().profile.currencies.trophies).toBe(50);
    expect(within(region).getByTestId(`town-supply-stock-${ITEM_CALLING_SALT.id}`).textContent).toContain('1 / 10');
  });
});

describe('Prepare Supplies UI (ETH-173)', () => {
  it('disables + when no chosen member knows Call Back and steps up/down when a Lorekeeper with Call Back is chosen', async () => {
    const user = userEvent.setup();
    const p = newProfile();
    useProfileStore.setState({
      profile: {
        ...p,
        upgrades: { ...p.upgrades, owned: ['upgrade.training_grounds', 'upgrade.lorekeeper_training'] },
        mastery: { classes: { 'class.lorekeeper': { xp: masteryXpForLevel(25), runs: 5 } } },
        supplies: { stock: { [ITEM_CALLING_SALT.id]: 2 } },
      },
    });
    render(<PrepareScreen />);

    const panel = screen.getByTestId('prepare-supplies');
    expect(within(panel).getByTestId(`prepare-supply-count-${ITEM_CALLING_SALT.id}`).textContent).toContain('Packing: 0');
    const disabledPlus = within(panel).getByRole('button', { name: 'Pack more Calling salt' }) as HTMLButtonElement;
    expect(disabledPlus.disabled).toBe(true);

    // Choose a Lorekeeper with Call Back -> auto-defaults to 1 (the pack limit, Nate 2026-12-07), so + is
    // disabled; - steps down to 0 and + back up to 1.
    act(() => {
      useProfileStore.setState((s) => ({
        profile: {
          ...s.profile,
          prepare: {
            ...s.profile.prepare,
            choices: completeRunChoices({
              party: { slots: [{ classId: 'class.lorekeeper', raceId: 'race.human', talents: CALL_BACK_TALENTS }] },
            }),
          },
        },
      }));
    });

    expect(within(panel).getByTestId(`prepare-supply-count-${ITEM_CALLING_SALT.id}`).textContent).toContain('Packing: 1 (auto)');
    expect((within(panel).getByRole('button', { name: 'Pack more Calling salt' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(panel).getByRole('button', { name: 'Pack fewer Calling salt' }));
    expect(within(panel).getByTestId(`prepare-supply-count-${ITEM_CALLING_SALT.id}`).textContent).toContain('Packing: 0');
    expect(useProfileStore.getState().profile.prepare.choices.supplies.pack[ITEM_CALLING_SALT.id]).toBe(0);
    await user.click(within(panel).getByRole('button', { name: 'Pack more Calling salt' }));
    expect(useProfileStore.getState().profile.prepare.choices.supplies.pack[ITEM_CALLING_SALT.id]).toBe(1);
  });
});

describe('RunSummary supplies line (ETH-173)', () => {
  it('shows returned, banked, overflow sold, and lost supplies across outcomes', () => {
    const victoryReport: RunReport = {
      result: {
        ...emptyRunResult('victory'),
        turns: 20,
        deepestDepth: 3,
        extras: {
          'run.supplies': {
            returned: { [ITEM_CALLING_SALT.id]: 1 },
            banked: { [ITEM_CALLING_SALT.id]: 2 },
            sold: { [ITEM_CALLING_SALT.id]: 1 },
            lost: {},
          },
        },
      },
      end: { outcome: 'victory', turn: 20, cause: 'Won.', depth: 3 },
    };
    act(() => {
      useRunStore.setState({ report: victoryReport, summaryOpen: true, pastRun: null });
    });
    render(<RunSummary />);
    expect(screen.getByTestId('summary-supplies').textContent).toContain(
      '1 Calling salt returned · 2 Calling salt banked · 1 Calling salt overflow sold',
    );

    const retreatFallenReport: RunReport = {
      result: {
        ...emptyRunResult('retreat'),
        turns: 15,
        deepestDepth: 2,
        extras: {
          'run.supplies': {
            returned: { [ITEM_CALLING_SALT.id]: 1 },
            banked: {},
            sold: {},
            lost: { [ITEM_CALLING_SALT.id]: 2 },
          },
        },
      },
      end: { outcome: 'retreat', turn: 15, cause: 'Retreated.', depth: 2 },
    };
    act(() => {
      useRunStore.setState({ report: retreatFallenReport, summaryOpen: true, pastRun: null });
    });
    expect(screen.getByTestId('summary-supplies').textContent).toContain('1 Calling salt returned · 2 Calling salt lost');

    const wipeReport: RunReport = {
      result: {
        ...emptyRunResult('wipe'),
        turns: 12,
        deepestDepth: 2,
        extras: {
          'run.supplies': {
            returned: {},
            banked: {},
            sold: {},
            lost: { [ITEM_CALLING_SALT.id]: 3 },
          },
        },
      },
      end: { outcome: 'wipe', turn: 12, cause: 'Wiped.', depth: 2 },
    };
    act(() => {
      useRunStore.setState({ report: wipeReport, summaryOpen: true, pastRun: null });
    });
    expect(screen.getByTestId('summary-supplies').textContent).toContain('3 Calling salt lost');
  });
});
