// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMATION,
  DEFAULT_STANCE,
  FOCUS_CASTERS,
  FOCUS_PROTECT_ALLIES,
  FOCUS_WEAKEST,
  HABIT_FINISHER,
  HABIT_QUICK_TO_QUAFF,
  HABIT_TREASURE_HUNTER,
  LOADOUT_CAREFUL,
  LOADOUT_PLUNDERER,
  RANGE_BACK_LINE,
  RANGE_FRONT_LINE,
  ROLE_DAMAGE,
  ROLE_HEALER,
  ROLE_TANK,
  STANCE_CAUTIOUS,
  UPGRADE_RETREAT_SIGNALS,
  UPGRADE_SECOND_BERTH,
} from '../../src/content';
import { newProfile, saveAdventurerBuild, savePartyLoadout, savedAdventurerBuilds, savedPartyLoadouts } from '../../src/meta';
import type { PartyLoadoutRecord, Profile } from '../../src/meta';
import { createRun, emptyRunResult, snapshot } from '../../src/sim';
import type { Command, Snapshot } from '../../src/sim';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { TacticsPanel } from '../../src/ui/tactics/TacticsPanel';

const RUN_CONFIG = {
  party: [
    { name: 'Mira', classId: 'class.lorekeeper', raceId: 'race.human' },
    { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' },
  ],
  floorText: ['######', '#@...#', '#....#', '######'],
  habitSlots: 1,
};

let sent: Command[];
let snap: Snapshot;

beforeEach(() => {
  resetProfileStore();
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
  sent = [];
  snap = snapshot(createRun(RUN_CONFIG, 4));
  useSimStore.getState().reset();
  useSimStore.setState({ snapshot: snap, send: (c: Command) => void sent.push(c) });
  useRunStore.setState({ screen: 'prepare', report: null, startError: null });
});
afterEach(() => {
  cleanup();
  delete (window as Partial<Window>).matchMedia;
});

describe('Prepare screen loadouts and builds (ETH-164)', () => {
  it('applies starter loadouts to chosen slots while keeping random slots on class default', async () => {
    const user = userEvent.setup();
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        upgrades: { ...s.profile.upgrades, owned: [UPGRADE_SECOND_BERTH.id] },
        prepare: {
          ...s.profile.prepare,
          choices: {
            ...s.profile.prepare.choices,
            party: {
              slots: [
                { classId: 'class.vanguard', raceId: null },
                { classId: null, raceId: null },
              ],
            },
          },
        },
      },
    }));

    render(<PrepareScreen />);
    const panel = within(screen.getByTestId('prepare-tactics'));
    await user.selectOptions(panel.getByRole('combobox', { name: 'Party loadout' }), LOADOUT_CAREFUL.id);
    await user.click(within(panel.getByRole('region', { name: 'Party loadouts' })).getByRole('button', { name: 'Apply' }));

    const party = useProfileStore.getState().profile.prepare.choices.party;
    expect(party.slots[0]?.tactics).toEqual({
      role: ROLE_TANK.id,
      range: RANGE_FRONT_LINE.id,
      focus: FOCUS_PROTECT_ALLIES.id,
      habits: [HABIT_QUICK_TO_QUAFF.id],
    });
    expect(party.slots[1]?.tactics).toBeUndefined();
    expect(panel.getByRole('status').textContent).toContain('Applied "Careful".');
    expect(panel.getByRole('status').textContent).toContain('Random slots keep their class default.');
  });

  it('preserves party stance and formation when changing a slot race in PartyPanel', async () => {
    const user = userEvent.setup();
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        upgrades: { ...s.profile.upgrades, owned: [UPGRADE_RETREAT_SIGNALS.id] },
        prepare: {
          ...s.profile.prepare,
          choices: {
            ...s.profile.prepare.choices,
            party: {
              stance: STANCE_CAUTIOUS.id,
              formation: DEFAULT_FORMATION,
              slots: [{ classId: 'class.vanguard', raceId: 'race.human' }],
            },
          },
        },
      },
    }));

    render(<PrepareScreen />);
    const partyPanel = within(screen.getByTestId('prepare-party'));
    await user.selectOptions(partyPanel.getByRole('combobox', { name: 'Race' }), '');
    const party = useProfileStore.getState().profile.prepare.choices.party;
    expect(party.stance).toBe(STANCE_CAUTIOUS.id);
    expect(party.slots[0]?.raceId).toBeNull();
  });

  it('saves, renames and deletes builds and party loadouts inline, linking builds into party loadouts', async () => {
    const user = userEvent.setup();
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        upgrades: { ...s.profile.upgrades, owned: [UPGRADE_SECOND_BERTH.id] },
        prepare: {
          ...s.profile.prepare,
          choices: {
            ...s.profile.prepare.choices,
            party: {
              slots: [
                { classId: 'class.vanguard', raceId: null },
                { classId: 'class.lorekeeper', raceId: null },
              ],
            },
          },
        },
      },
    }));

    render(<PrepareScreen />);
    const panel = within(screen.getByTestId('prepare-tactics'));
    const slot1 = within(panel.getByRole('region', { name: 'Slot 1 tactics' }));

    // Save slot 1's build, linking Slot 1 to it.
    await user.click(slot1.getByRole('button', { name: 'Save build…' }));
    await user.type(slot1.getByRole('textbox', { name: 'Slot 1 build name' }), 'Guard Front{Enter}');
    const builds = savedAdventurerBuilds(useProfileStore.getState().profile);
    expect(builds).toHaveLength(1);
    expect(builds[0]?.talents).toEqual({});
    expect(slot1.getByText('Linked: Guard Front')).toBeTruthy();

    // Save party loadout: slot 1 references the build, slot 2 embeds inline.
    const bar = within(panel.getByRole('region', { name: 'Party loadouts' }));
    await user.click(bar.getByRole('button', { name: 'Save as…' }));
    await user.type(bar.getByRole('textbox', { name: 'Loadout name' }), 'Twin Squad{Enter}');
    const saved = savedPartyLoadouts(useProfileStore.getState().profile);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.slots[0]).toEqual({ kind: 'ref', buildId: 'build.1' });
    expect(saved[0]?.slots[1]?.kind).toBe('inline');
    expect(bar.getByRole('status').textContent).toContain('(1 linked build)');

    // Rename build and party loadout inline.
    await user.click(slot1.getByRole('button', { name: 'Rename' }));
    const buildRename = slot1.getByRole('textbox', { name: 'Slot 1 build name' });
    await user.clear(buildRename);
    await user.type(buildRename, 'Bastion{Enter}');
    expect(savedAdventurerBuilds(useProfileStore.getState().profile)[0]?.name).toBe('Bastion');

    await user.click(bar.getByRole('button', { name: 'Rename' }));
    const partyRename = bar.getByRole('textbox', { name: 'Loadout name' });
    await user.clear(partyRename);
    await user.type(partyRename, 'Shield Squad{Enter}');
    expect(savedPartyLoadouts(useProfileStore.getState().profile)[0]?.name).toBe('Shield Squad');

    // Deleting the linked build keeps an inline copy inside the saved party loadout.
    await user.click(slot1.getByRole('button', { name: 'Delete' }));
    await user.click(slot1.getByRole('button', { name: 'Confirm delete' }));
    expect(savedAdventurerBuilds(useProfileStore.getState().profile)).toHaveLength(0);
    const updatedParty = savedPartyLoadouts(useProfileStore.getState().profile)[0] as PartyLoadoutRecord;
    expect(updatedParty.slots[0]?.kind).toBe('inline');

    // Delete the party loadout inline.
    await user.click(bar.getByRole('button', { name: 'Delete' }));
    await user.click(bar.getByRole('button', { name: 'Confirm delete' }));
    expect(savedPartyLoadouts(useProfileStore.getState().profile)).toHaveLength(0);
  });

  it('reports skipped locked and over-slot options when applying a loadout on Prepare', async () => {
    const user = userEvent.setup();
    let profile: Profile = {
      ...newProfile(),
      prepare: {
        ...newProfile().prepare,
        choices: {
          ...newProfile().prepare.choices,
          party: { slots: [{ classId: 'class.vanguard', raceId: null }] },
        },
      },
    };
    const build = saveAdventurerBuild(profile, {
      name: 'Finisher Load',
      role: ROLE_DAMAGE.id,
      range: RANGE_FRONT_LINE.id,
      focus: FOCUS_WEAKEST.id,
      habits: [HABIT_FINISHER.id, HABIT_QUICK_TO_QUAFF.id, HABIT_TREASURE_HUNTER.id],
    });
    profile = build.profile;
    const saved = savePartyLoadout(profile, {
      name: 'Locked Mix',
      stance: STANCE_CAUTIOUS.id,
      formation: DEFAULT_FORMATION,
      slots: [{ kind: 'ref', buildId: build.record.id }],
    });
    profile = saved.profile;
    useProfileStore.setState({ profile });

    render(<PrepareScreen />);
    const panel = within(screen.getByTestId('prepare-tactics'));
    const bar = within(panel.getByRole('region', { name: 'Party loadouts' }));
    await user.selectOptions(bar.getByRole('combobox', { name: 'Party loadout' }), saved.record.id);
    await user.click(bar.getByRole('button', { name: 'Apply' }));

    const status = bar.getByRole('status').textContent ?? '';
    expect(status).toContain('⚠ Skipped:');
    expect(status).toContain('Cautious (locked: Retreat Signals)');
    expect(status).toContain('Finisher (locked: Shock Doctrine)');
    expect(status).toContain('Treasure hunter (over the 1 habit slot limit)');
  });
});

describe('In-run Tactics tab loadouts and builds (ETH-164)', () => {
  beforeEach(() => useRunStore.setState({ screen: 'run', report: null }));

  it('applies loadouts to living party members only and enforces snapshot.habitSlots', async () => {
    const user = userEvent.setup();
    const party = snap.party.map((m, i) => (i === 1 ? { ...m, alive: false } : m));
    useSimStore.setState({ snapshot: { ...snap, party, habitSlots: 1 } });

    const build = saveAdventurerBuild(newProfile(), {
      name: 'Overlimit',
      role: ROLE_HEALER.id,
      range: RANGE_BACK_LINE.id,
      focus: FOCUS_CASTERS.id,
      habits: [HABIT_QUICK_TO_QUAFF.id, HABIT_TREASURE_HUNTER.id],
    });
    useProfileStore.setState({ profile: build.profile });

    render(<TacticsPanel />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Party loadout' }), LOADOUT_PLUNDERER.id);
    await user.click(within(screen.getByRole('region', { name: 'Party loadouts' })).getByRole('button', { name: 'Apply' }));

    expect(sent).toEqual([
      { type: 'setTactics', stance: DEFAULT_STANCE, formation: DEFAULT_FORMATION },
      {
        type: 'setTactics',
        actor: snap.party[0]?.id,
        role: ROLE_TANK.id,
        range: RANGE_FRONT_LINE.id,
        focus: FOCUS_WEAKEST.id,
        habits: [HABIT_TREASURE_HUNTER.id],
      },
    ]);

    const mira = within(screen.getByRole('region', { name: 'Mira tactics' }));
    await user.click(mira.getByRole('button', { name: 'Apply' }));
    expect(sent.at(-1)).toEqual({
      type: 'setTactics',
      actor: snap.party[0]?.id,
      role: ROLE_HEALER.id,
      range: RANGE_BACK_LINE.id,
      focus: FOCUS_CASTERS.id,
      habits: [HABIT_QUICK_TO_QUAFF.id],
    });
    expect(mira.getByRole('status').textContent).toContain('Treasure hunter (over the 1 habit slot limit)');
  });

  it('disables applying loadouts and builds once the run has ended', () => {
    useRunStore.setState({
      screen: 'run',
      report: {
        result: emptyRunResult('retreat'),
        end: { outcome: 'retreat', turn: 10, cause: 'Retreated.', depth: 1 },
      },
    });
    render(<TacticsPanel />);
    const partyApply = within(screen.getByRole('region', { name: 'Party loadouts' })).getByRole('button', {
      name: /Apply/,
    }) as HTMLButtonElement;
    expect(partyApply.disabled).toBe(true);
  });

  it('shows tooltips on loadout controls on keyboard focus', async () => {
    const user = userEvent.setup();
    render(<TacticsPanel />);
    screen.getByRole('combobox', { name: 'Party loadout' });

    await user.tab();
    const selectTip = await screen.findByRole('tooltip');
    expect(selectTip.textContent).toContain('Applies a saved or starter party setup');

    await user.tab();
    const applyTip = await screen.findByRole('tooltip');
    expect(applyTip.textContent).toContain('Apply the selected party loadout');

    await user.tab();
    const saveTip = await screen.findByRole('tooltip');
    expect(saveTip.textContent).toContain('Save the party');
  });
});
