// @vitest-environment jsdom
/** The bounty board on Prepare, the run status chip, the run summary and the Codex (ETH-029). */
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BOUNTIES } from '../../src/content';
import { newProfile, runRecord } from '../../src/meta';
import { createRun, emptyRunResult, snapshot, step } from '../../src/sim';
import type { SimEvent } from '../../src/sim';
import { CodexPanel } from '../../src/ui/codex/CodexPanel';
import { CODEX_RENDERERS } from '../../src/ui/codex/registry';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { RunStatusPill } from '../../src/ui/shell/RunStatusPill';
import { Bounties } from '../../src/ui/shell/RunSummarySections';
import { bountiesOf, reportFromRecord } from '../../src/ui/shell/runSummaryText';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';

beforeEach(() => {
  resetProfileStore();
  useRunStore.setState({ screen: 'prepare', startError: null });
});
afterEach(() => {
  cleanup();
  useSimStore.getState().reset();
});

const picks = () => useProfileStore.getState().profile.prepare.choices.bounties.bountyIds;

describe('the bounty board panel', () => {
  it('shows three bounties, names nothing unmet, and takes one, swapping on a second pick', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen />);
    const panel = within(screen.getByTestId('prepare-bounties'));
    const boxes = panel.getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes).toHaveLength(3);
    const [first, second] = boxes as [HTMLInputElement, HTMLInputElement];
    expect(panel.getByText(/0 of 1 taken/)).toBeTruthy();
    expect(screen.getByTestId('prepare-bounties').textContent).not.toMatch(/Gloam|Slate|pickm|Galleries|Chandlery|Blooded|Laden|Wakeful|Tripwire Ledger/);
    expect(panel.getAllByText(/; Omens multiply it/)).toHaveLength(3);
    await user.click(first);
    expect(picks()).toEqual([first.value]);
    await user.click(second);
    expect(picks()).toEqual([second.value]);
    await user.click(second);
    expect(picks()).toEqual([]);
  });

  it('says why a fountain bounty is ruled out, and blocks it', () => {
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        upgrades: { ...s.profile.upgrades, owned: ['upgrade.dry_wells'] },
        prepare: { ...s.profile.prepare, choices: { ...s.profile.prepare.choices, omens: { ranks: { 'omen.dry_wells': 2 } } } },
      },
    }));
    render(<PrepareScreen />);
    // A new player's board is always the fountain, trap and floor bounties.
    const panel = within(screen.getByTestId('prepare-bounties'));
    expect((panel.getAllByRole('checkbox') as HTMLInputElement[]).filter((b) => b.disabled).map((b) => b.value)).toEqual(['bounty.delve_fountains']);
    expect(panel.getByText(/Ruled out by Dry Wells/)).toBeTruthy();
  });
});

describe('the run', () => {
  it('shows each bounty’s progress in the run status', () => {
    const state = createRun({ party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }], bounties: ['bounty.delve_floor'] }, 1);
    step(state, []);
    useSimStore.setState({ snapshot: snapshot(state) });
    render(<RunStatusPill />);
    expect(screen.getByText('Chalk on the eighth door', { exact: false }).textContent).toMatch(/Bounty.*1\/8/);
  });

  it('lists bounties done and failed in the summary, and again from the history', () => {
    const extras = {
      'track.bounties': [
        { bounty: 'bounty.delve_floor', reward: { renown: 25 }, complete: true },
        { bounty: 'bounty.delve_traps', reward: { renown: 25 }, complete: false },
      ],
    };
    const report = reportFromRecord(runRecord(1, { ...emptyRunResult('retreat'), extras }));
    render(<Bounties bounties={bountiesOf(report)} />);
    expect(screen.getByText(/done · 25 Renown before Omens/)).toBeTruthy();
    expect(screen.getByText(/failed · 25 Renown before Omens, unpaid/)).toBeTruthy();
  });
});

describe('the Codex', () => {
  it('lists a bounty only once what it names has been met', () => {
    const visible = (def: ReturnType<typeof BOUNTIES.get>, profile: ReturnType<typeof newProfile>) => CODEX_RENDERERS.get('bounty')?.visible?.(def, profile, profile.codex.entries);
    const hounds = BOUNTIES.get('bounty.delve_slate_hounds');
    const profile = newProfile();
    expect(visible(hounds, profile)).toBe(false);
    expect(visible(hounds, { ...profile, codex: { ...profile.codex, entries: { 'monster.slate_hound': ['seen'] } } })).toBe(true);
    expect(visible(BOUNTIES.get('bounty.fold_traps'), profile)).toBe(false);
  });

  it('lists a found bounty as soon as the run takes it on, before the run is banked (ETH-030)', () => {
    render(<CodexPanel />);
    const section = () => screen.getByRole('region', { name: /^Bounties/ });
    const [taken, other] = [BOUNTIES.get('bounty.found_spore_puffs'), BOUNTIES.get('bounty.found_mosslings')];
    const profile = useProfileStore.getState().profile;
    expect(within(section()).queryByText(taken.name)).toBeNull();
    const found = { type: 'bountyFound', turn: 1, actor: 1, encounter: 'encounter.last_letter', bounty: taken.id, target: 4, reward: { trophies: 10 } };
    act(() => useSimStore.getState().receiveEvents([found as unknown as SimEvent]));
    expect(within(section()).getByText(taken.name)).toBeTruthy();
    expect(within(section()).queryByText(other.name)).toBeNull();
    expect(useProfileStore.getState().profile).toBe(profile);
  });
});
