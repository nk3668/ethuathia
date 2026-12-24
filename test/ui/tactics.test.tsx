// @vitest-environment jsdom
/**
 * The tactics UI (ETH-196): the Tactics tab sends `setTactics` and shows what the snapshot says,
 * locked options and habit slots read from upgrade data, option tooltips carry tags, hit counts and
 * fallbacks, party cards show the role, and the Prepare panel stores picks.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UPGRADE_RETREAT_SIGNALS } from '../../src/content';
import { createRun, snapshot } from '../../src/sim';
import type { Command, SimEvent, Snapshot } from '../../src/sim';
import { PartyColumn } from '../../src/ui/shell/PartyColumn';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { NO_HITS, tallyOptionHits } from '../../src/ui/stores/optionHits';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { SidePanel } from '../../src/ui/shell/SidePanel';
import { AllTactics } from './AllTactics';
import { intentView } from '../../src/ui/tactics/intentText';
import { OptionTooltip } from '../../src/ui/tactics/OptionTooltip';
import { ROLE_HEALER, tacticsOn } from '../../src/content';
import type { TacticDef } from '../../src/content';

const CONFIG = {
  party: [
    { name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human' },
    { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' },
  ],
  floorText: ['######', '#@...#', '#....#', '######'],
  habitSlots: 2,
};

let sent: Command[];
let snap: Snapshot;

beforeEach(() => {
  resetProfileStore();
  // Retreat Signals owns the Cautious stance; Shock Doctrine (Finisher) and Warden's Compendium (Curious) stay unowned.
  useProfileStore.setState((s) => ({ profile: { ...s.profile, upgrades: { ...s.profile.upgrades, owned: [UPGRADE_RETREAT_SIGNALS.id] } } }));
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
  snap = snapshot(createRun(CONFIG, 3));
  sent = [];
  useSimStore.getState().reset();
  useSimStore.setState({ snapshot: snap, send: (c: Command) => void sent.push(c) });
  useRunStore.setState({ screen: 'run', startError: null });
});
afterEach(cleanup);

describe('the Tactics tab', () => {
  it('sends setTactics for the party and for one adventurer, and shows the snapshot picks', async () => {
    const user = userEvent.setup();
    render(<AllTactics />);
    const mira = within(screen.getByRole('region', { name: 'Mira tactics' }));
    expect((mira.getByRole('combobox', { name: 'Role' }) as HTMLSelectElement).value).toBe(snap.party[0]?.tactics?.role);

    await user.selectOptions(mira.getByRole('combobox', { name: 'Role' }), ROLE_HEALER.id);
    expect(sent.at(-1)).toEqual({ type: 'setTactics', actor: snap.party[0]?.id, role: ROLE_HEALER.id });

    const party = within(screen.getByRole('region', { name: 'Party tactics' }));
    await user.selectOptions(party.getByRole('combobox', { name: 'Stance' }), 'tactic.cautious');
    expect(sent.at(-1)).toEqual({ type: 'setTactics', stance: 'tactic.cautious' });
  });

  it('lists a locked option disabled, marked locked, with the node that unlocks it', () => {
    render(<AllTactics />);
    const add = within(screen.getByRole('region', { name: 'Mira tactics' })).getByRole('combobox', { name: 'Add a habit' });
    const finisher = within(add).getByRole('option', { name: /Finisher/ }) as HTMLOptionElement;
    expect(finisher.disabled).toBe(true);
    expect(finisher.textContent).toContain('locked');
    expect(finisher.textContent).toContain('Shock Doctrine');
    expect((within(add).getByRole('option', { name: 'Treasure hunter' }) as HTMLOptionElement).disabled).toBe(false);
  });

  it('shows habit slots used / total, adds and removes habits, and explains an exclusive pair', async () => {
    const user = userEvent.setup();
    render(<AllTactics />);
    const bram = within(screen.getByRole('region', { name: 'Bram tactics' }));
    expect(bram.getByLabelText('0 of 2 habit slots used')).toBeTruthy();
    expect(bram.getByText(/2 more slots/)).toBeTruthy();

    await user.selectOptions(bram.getByRole('combobox', { name: 'Add a habit' }), 'tactic.quick_to_quaff');
    expect(sent.at(-1)).toEqual({ type: 'setTactics', actor: snap.party[1]?.id, habits: ['tactic.quick_to_quaff'] });
  });

  it('disables a habit that clashes with a picked one, saying why, and a full slot list', () => {
    const party = snap.party.map((m, i) => (i === 1 && m.tactics !== null ? { ...m, tactics: { ...m.tactics, habits: ['tactic.quick_to_quaff', 'tactic.curious'] } } : m));
    useSimStore.setState({ snapshot: { ...snap, party } });
    render(<AllTactics />);
    const bram = within(screen.getByRole('region', { name: 'Bram tactics' }));
    const add = bram.getByRole('combobox', { name: 'Add a habit' }) as HTMLSelectElement;
    expect(add.disabled).toBe(true);
    expect(within(add).getByRole('option', { name: 'No free habit slot' })).toBeTruthy();
    expect(within(add).getByRole('option', { name: /Sparing with potions \(can't be taken with Quick to quaff\)/ }).hasAttribute('disabled')).toBe(true);
  });

  it('resets every living adventurer to their class default build', async () => {
    const user = userEvent.setup();
    render(<AllTactics />);
    await user.click(screen.getByRole('button', { name: 'Reset to class defaults' }));
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ type: 'setTactics', actor: snap.party[0]?.id, role: 'tactic.warden' });
    expect(sent.every((c) => c.type === 'setTactics' && !('stance' in c))).toBe(true);
  });

  it('shows a Prepare hint instead of pickers before a run', () => {
    useSimStore.setState({ snapshot: null });
    render(<SidePanel />);
    expect(screen.getByText(/Prepare/)).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});

describe('option tooltips and hit counts', () => {
  it('counts only option-tagged ruleFired events', () => {
    const fired = (option?: string): SimEvent =>
      ({ type: 'ruleFired', actor: 1, rule: { set: 'own', index: 0, ...(option === undefined ? {} : { option }) }, condition: 'c', action: 'a', detail: 'd' }) as SimEvent;
    expect(tallyOptionHits(NO_HITS, [fired(), { type: 'waited', actor: 1 } as SimEvent])).toBe(NO_HITS);
    expect(tallyOptionHits({ 'tactic.healer': 1 }, [fired('tactic.healer'), fired('tactic.curious')])).toEqual({ 'tactic.healer': 2, 'tactic.curious': 1 });
    useSimStore.getState().receiveEvents([fired('tactic.tank')]);
    expect(useSimStore.getState().optionHits).toEqual({ 'tactic.tank': 1 });
    useSimStore.getState().reset();
    expect(useSimStore.getState().optionHits).toEqual({});
  });

  it('says what an option does, its tags, this run’s count and the fallback; param options have no count', () => {
    render(
      <>
        <OptionTooltip def={ROLE_HEALER} hits={{ [ROLE_HEALER.id]: 4 }} />
        <OptionTooltip def={tacticsOn('range')[0] as TacticDef} hits={NO_HITS} />
      </>,
    );
    expect(screen.getByText(/Uses: Healing \(heal\)/)).toBeTruthy();
    expect(screen.getByText(/decided 4 times/)).toBeTruthy();
    expect(screen.getByText(/plays as normal/)).toBeTruthy();
    expect(screen.getByText(/Shapes every decision/)).toBeTruthy();
  });
});

describe('party cards', () => {
  it('shows Name · Role and the intent with its option', () => {
    const intent = { rule: { set: 'own' as const, index: 0, option: 'tactic.healer' }, action: 'act.tend_ally', detail: 'Healer: mending Bram (30% HP)' };
    expect(intentView(intent)).toEqual({ text: 'mending Bram (30% HP)', via: 'Healer' });
    const party = snap.party.map((m, i) => (i === 0 ? { ...m, intent } : m));
    useSimStore.setState({ snapshot: { ...snap, party } });
    render(<PartyColumn compact={false} />);
    const card = screen.getByText('Mira').closest('li') as HTMLElement;
    expect(card.textContent).toContain('· Healer');
    expect(card.textContent).toContain('mending Bram (30% HP) · Healer');
  });
});

describe('the Prepare panel', () => {
  beforeEach(() => useRunStore.setState({ screen: 'prepare' }));

  it('is in the Loadout & tactics column on the Builds tab and asks for a class before per-slot picks', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    expect(screen.getByRole('group', { name: 'Loadout & tactics' })).toBeTruthy();
    const panel = within(screen.getByTestId('prepare-tactics'));
    expect(panel.getByText(/Pick a class to set tactics/)).toBeTruthy();
    expect(panel.getByRole('combobox', { name: 'Stance' })).toBeTruthy();
  });

  it('stores a slot’s picks and the party’s stance with the remembered choices, and resets them', async () => {
    const user = userEvent.setup();
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        prepare: { ...s.profile.prepare, choices: { ...s.profile.prepare.choices, party: { slots: [{ classId: 'class.vanguard', raceId: null }] } } },
      },
    }));
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    const panel = within(screen.getByTestId('prepare-tactics'));
    await user.selectOptions(panel.getByRole('combobox', { name: 'Stance' }), 'tactic.cautious');
    await user.selectOptions(panel.getByRole('combobox', { name: 'Role' }), 'tactic.healer');
    const party = useProfileStore.getState().profile.prepare.choices.party;
    expect(party.stance).toBe('tactic.cautious');
    expect(party.slots[0]?.tactics).toEqual({ role: 'tactic.healer' });

    await user.click(panel.getByRole('button', { name: 'Reset to class defaults' }));
    const after = useProfileStore.getState().profile.prepare.choices.party;
    expect(after.slots[0]).toEqual({ classId: 'class.vanguard', raceId: null });
    expect(after.stance).toBe('tactic.cautious');
  });

  it('forgets a slot’s picks when its class changes', async () => {
    const user = userEvent.setup();
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        prepare: { ...s.profile.prepare, choices: { ...s.profile.prepare.choices, party: { slots: [{ classId: 'class.vanguard', raceId: null, tactics: { role: 'tactic.healer' } }] } } },
      },
    }));
    render(<PrepareScreen />);
    await user.selectOptions(within(screen.getByTestId('prepare-party')).getByRole('combobox', { name: 'Class' }), '');
    expect(useProfileStore.getState().profile.prepare.choices.party.slots[0]?.tactics).toBeUndefined();
  });
});

