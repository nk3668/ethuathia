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
  FORMATION_SPREAD_OUT,
  FORMATION_STICK_TOGETHER,
  HABIT_FINISHER,
  HABIT_QUICK_TO_QUAFF,
  HABIT_TREASURE_HUNTER,
  LOADOUT_CAREFUL,
  LOADOUT_GREEDY,
  RANGE_BACK_LINE,
  RANGE_FRONT_LINE,
  ROLE_DAMAGE,
  ROLE_HEALER,
  ROLE_TANK,
  STANCE_CAUTIOUS,
  TALENT_VANGUARD_SHIELD_WALL,
  TALENT_VANGUARD_STEADFAST,
  TALENT_VANGUARD_TAUNT,
  TALENT_VANGUARD_THICK_HIDE,
  TALENT_VANGUARD_UNYIELDING,
  UPGRADE_RETREAT_SIGNALS,
  UPGRADE_SECOND_BERTH,
  UPGRADE_TRAINING_GROUNDS,
} from '../../src/content';
import { masteryXpForLevel, newProfile, saveAdventurerBuild, savePartyLoadout, savedAdventurerBuilds, savedPartyLoadouts } from '../../src/meta';
import type { PartyLoadoutRecord, Profile } from '../../src/meta';
import { createRun, emptyRunResult, snapshot } from '../../src/sim';
import type { Command, Snapshot } from '../../src/sim';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { AllTactics } from './AllTactics';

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
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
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
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    const panel = within(screen.getByTestId('prepare-tactics'));
    const slot1 = within(panel.getByRole('region', { name: 'Slot 1 tactics' }));

    // Save slot 1's build, linking Slot 1 to it.
    await user.click(slot1.getByRole('button', { name: 'Save build…' }));
    await user.type(slot1.getByRole('textbox', { name: 'Slot 1 build name' }), 'Guard Front{Enter}');
    const builds = savedAdventurerBuilds(useProfileStore.getState().profile);
    expect(builds).toHaveLength(1);
    expect(builds[0]?.talents).toBeUndefined();
    expect(slot1.getByText('Linked: Guard Front')).toBeTruthy();

    // Save party loadout: slot 1 references the build, slot 2 embeds inline.
    const bar = within(panel.getByRole('region', { name: 'Party loadouts' }));
    await user.click(bar.getByRole('button', { name: 'Save as…' }));
    await user.type(bar.getByRole('textbox', { name: 'Loadout name' }), 'Twin Squad{Enter}');
    const saved = savedPartyLoadouts(useProfileStore.getState().profile);
    expect(saved).toHaveLength(1);
    expect(saved[0]?.slots[0]).toEqual({ kind: 'ref', buildId: 'build.1' });
    expect(saved[0]?.slots[1]?.kind).toBe('inline');
    expect(saved[0]?.slots[1]).not.toHaveProperty('build.classId');
    expect(saved[0]?.slots[1]).not.toHaveProperty('build.talents');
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

  it('saves and reapplies one-point and zero-point custom talents without changing named builds', async () => {
    const user = userEvent.setup();
    const base = newProfile();
    const nine = {
      [TALENT_VANGUARD_THICK_HIDE.id]: 5,
      [TALENT_VANGUARD_TAUNT.id]: 1,
      [TALENT_VANGUARD_SHIELD_WALL.id]: 1,
      [TALENT_VANGUARD_STEADFAST.id]: 1,
      [TALENT_VANGUARD_UNYIELDING.id]: 1,
    };
    useProfileStore.setState({ profile: {
      ...base,
      upgrades: { ...base.upgrades, owned: [UPGRADE_SECOND_BERTH.id, UPGRADE_TRAINING_GROUNDS.id] },
      mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(9), runs: 1 } } },
      prepare: { choices: { ...base.prepare.choices, party: { slots: [
        { classId: 'class.vanguard', raceId: null, talents: nine },
        { classId: 'class.vanguard', raceId: null },
      ] } } },
    } });
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    const switcher = within(screen.getByRole('group', { name: 'Party member builds' }));
    const slotBtn = (n: number) => switcher.getAllByRole('button')[n - 1] as HTMLButtonElement;
    const tactics = within(screen.getByTestId('prepare-tactics'));
    const party = within(tactics.getByRole('region', { name: 'Party loadouts' }));
    const talents = within(screen.getByTestId('prepare-talents'));
    const slot1 = () => within(tactics.getByRole('region', { name: 'Slot 1 tactics' }));
    const slot2 = () => within(tactics.getByRole('region', { name: 'Slot 2 tactics' }));
    const savedProfile = () => useProfileStore.getState().profile;
    const saveParty = async (name: string) => {
      await user.click(party.getByRole('button', { name: 'Save as…' }));
      await user.type(party.getByRole('textbox', { name: 'Loadout name' }), `${name}{Enter}`);
    };

    await user.click(slot1().getByRole('button', { name: 'Save build…' }));
    await user.type(slot1().getByRole('textbox', { name: 'Slot 1 build name' }), 'Nine points{Enter}');
    await user.click(slotBtn(2));
    await user.click(slot2().getByRole('button', { name: 'Save build…' }));
    await user.type(slot2().getByRole('textbox', { name: 'Slot 2 build name' }), 'Other slot{Enter}');

    await user.click(slotBtn(1));
    await user.click(talents.getByRole('button', { name: 'Reset build' }));
    expect(slot1().getByText('Custom')).toBeTruthy();
    await user.click(slotBtn(2));
    expect(slot2().getByText('Linked: Other slot')).toBeTruthy();
    await user.click(slotBtn(1));
    await user.click(talents.getByRole('button', { name: /Thick Hide/ }));
    await user.click(talents.getByRole('button', { name: 'Spend point' }));
    await saveParty('One point');
    const one = { [TALENT_VANGUARD_THICK_HIDE.id]: 1 };
    expect(savedPartyLoadouts(savedProfile())[0]?.slots).toMatchObject([
      { kind: 'inline', build: { classId: 'class.vanguard', talents: one } },
      { kind: 'ref', buildId: 'build.2' },
    ]);

    const applyBuild = () => user.click(slot1().getByRole('button', { name: 'Apply' }));
    const applyParty = () => user.click(party.getByRole('button', { name: 'Apply' }));
    await applyBuild();
    expect(savedProfile().prepare.choices.party.slots[0]?.talents).toEqual(nine);
    expect(slot1().getByText('Linked: Nine points')).toBeTruthy();
    await applyParty();
    expect(savedProfile().prepare.choices.party.slots[0]?.talents).toEqual(one);
    expect(slot1().getByText('Custom')).toBeTruthy();

    await user.click(talents.getByRole('button', { name: 'Reset build' }));
    await saveParty('Zero points');
    await applyBuild();
    await applyParty();
    expect(savedProfile().prepare.choices.party.slots[0]?.talents).toEqual({});
    expect(savedAdventurerBuilds(savedProfile())[0]?.talents).toEqual(nine);

    await applyBuild();
    const originalFocus = (slot1().getByRole('combobox', { name: 'Focus' }) as HTMLSelectElement).value;
    const changedFocus = originalFocus === FOCUS_WEAKEST.id ? FOCUS_PROTECT_ALLIES.id : FOCUS_WEAKEST.id;
    await user.selectOptions(slot1().getByRole('combobox', { name: 'Focus' }), changedFocus);
    expect(slot1().getByText('Custom')).toBeTruthy();
    await user.selectOptions(slot1().getByRole('combobox', { name: 'Focus' }), originalFocus);
    expect(slot1().getByText('Custom')).toBeTruthy();
    await applyBuild();
    expect(slot1().getByText('Linked: Nine points')).toBeTruthy();

    await user.click(screen.getByRole('tab', { name: /Embark/ }));
    await user.click(within(screen.getByTestId('prepare-party')).getAllByRole('button', { name: /·/ })[0] as HTMLElement);
    const firstClass = within(screen.getByTestId('prepare-party')).getAllByRole('combobox', { name: 'Class' })[0];
    if (firstClass === undefined) throw new Error('Expected the Vanguard class picker');
    await user.selectOptions(firstClass, '');
    await user.selectOptions(firstClass, 'class.vanguard');
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    const swAfter = within(screen.getByRole('group', { name: 'Party member builds' }));
    const slotBtnAfter = (n: number) => swAfter.getAllByRole('button')[n - 1] as HTMLButtonElement;
    await user.click(slotBtnAfter(1));
    const slot1After = within(within(screen.getByTestId('prepare-tactics')).getByRole('region', { name: 'Slot 1 tactics' }));
    expect(slot1After.getByText('Custom')).toBeTruthy();
    await user.click(slotBtnAfter(2));
    const slot2After = within(within(screen.getByTestId('prepare-tactics')).getByRole('region', { name: 'Slot 2 tactics' }));
    expect(slot2After.getByText('Linked: Other slot')).toBeTruthy();
  });

  it('updates an explicitly chosen build after confirmation and preserves independent snapshots', async () => {
    const user = userEvent.setup();
    const base = newProfile();
    const classId = 'class.vanguard';
    const data = { role: ROLE_TANK.id, range: RANGE_FRONT_LINE.id, focus: FOCUS_PROTECT_ALLIES.id, habits: [], classId };
    const first = saveAdventurerBuild(base, { ...data, name: 'Unused' });
    const target = saveAdventurerBuild(first.profile, { ...data, name: 'Front Guard', talents: { [TALENT_VANGUARD_THICK_HIDE.id]: 3 } });
    const other = saveAdventurerBuild(target.profile, { ...data, name: 'Other Class', classId: 'class.lorekeeper' });
    const old = saveAdventurerBuild(other.profile, { name: 'Legacy', role: data.role, range: data.range, focus: data.focus, habits: [] });
    const linked = { kind: 'ref', buildId: target.record.id } as const;
    const embedded = { kind: 'inline', build: { ...data, talents: { [TALENT_VANGUARD_THICK_HIDE.id]: 1 } } } as const;
    const save = { stance: DEFAULT_STANCE, formation: DEFAULT_FORMATION };
    const oldCrew = savePartyLoadout(old.profile, { ...save, name: 'Old crew', slots: [{ kind: 'ref', buildId: old.record.id }] });
    const twins = savePartyLoadout(oldCrew.profile, { ...save, name: 'Twins', slots: [linked, linked] });
    const mixed = savePartyLoadout(twins.profile, { ...save, name: 'Mix', slots: [linked, embedded] });
    const initial: Profile = {
      ...mixed.profile,
      upgrades: { ...base.upgrades, owned: [UPGRADE_SECOND_BERTH.id, UPGRADE_TRAINING_GROUNDS.id] },
      mastery: { classes: { [classId]: { xp: masteryXpForLevel(9), runs: 1 } } },
      prepare: { choices: { ...base.prepare.choices, party: { slots: [{ classId, raceId: null }, { classId, raceId: null }] } } },
    };
    useProfileStore.setState({ profile: initial });
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    const switcher = within(screen.getByRole('group', { name: 'Party member builds' }));
    const slotBtn = (n: number) => switcher.getAllByRole('button')[n - 1] as HTMLButtonElement;
    const tactics = within(screen.getByTestId('prepare-tactics'));
    const slot1 = () => within(tactics.getByRole('region', { name: 'Slot 1 tactics' }));
    const slot2 = () => within(tactics.getByRole('region', { name: 'Slot 2 tactics' }));
    const party = within(tactics.getByRole('region', { name: 'Party loadouts' }));
    const savedProfile = () => useProfileStore.getState().profile;
    await user.selectOptions(party.getByRole('combobox', { name: 'Party loadout' }), twins.record.id);
    await user.click(party.getByRole('button', { name: 'Apply' }));
    await user.click(within(screen.getByTestId('prepare-talents')).getByRole('button', { name: 'Reset build' }));
    await user.selectOptions(slot1().getByRole('combobox', { name: 'Focus' }), FOCUS_WEAKEST.id);
    expect(slot1().getByText('Custom')).toBeTruthy();
    await user.click(slotBtn(2));
    expect(slot2().getByText('Linked: Front Guard')).toBeTruthy();
    await user.click(slotBtn(1));

    const before = savedProfile();
    const edit = async () => {
      await user.click(slot1().getByRole('button', { name: 'Update Build' }));
      return within(slot1().getByRole('group', { name: 'Update Slot 1 build' }));
    };
    let editor = await edit();
    const picker = () => editor.getByRole('combobox', { name: 'Build to update' }) as HTMLSelectElement;
    expect(picker().value).toBe('');
    expect((editor.getByRole('button', { name: 'Confirm update' }) as HTMLButtonElement).disabled).toBe(true);
    expect(editor.queryByRole('option', { name: /Other Class/ })).toBeNull();
    await user.selectOptions(picker(), first.record.id);
    expect(editor.getByRole('status').textContent).toContain('0 saved party loadouts use this build.');
    expect(editor.getByRole('option', { name: 'Legacy · Any class' })).toBeTruthy();
    await user.selectOptions(picker(), old.record.id);
    expect(editor.getByRole('status').textContent).toContain('1 saved party loadout uses this build.');
    await user.selectOptions(picker(), target.record.id);
    expect(editor.getByRole('status').textContent).toContain('Replace “Front Guard”? 2 saved party loadouts use this build.');
    await user.click(editor.getByRole('button', { name: 'Cancel' }));
    expect(savedProfile()).toBe(before);
    await user.click(slotBtn(2));
    expect(slot2().getByText('Linked: Front Guard')).toBeTruthy();
    await user.click(slotBtn(1));

    editor = await edit();
    await user.selectOptions(picker(), target.record.id);
    await user.click(editor.getByRole('button', { name: 'Confirm update' }));
    expect(savedProfile().loadouts.builds[first.record.id]).toEqual(first.record);
    expect(savedProfile().loadouts.builds[target.record.id]).toEqual({ ...target.record, focus: FOCUS_WEAKEST.id, talents: {} });
    expect(savedProfile().loadouts.party).toBe(before.loadouts.party);
    expect(savedProfile().prepare.choices.party).toBe(before.prepare.choices.party);
    expect(slot1().getByText('Custom')).toBeTruthy();
    await user.click(slotBtn(2));
    expect(slot2().getByText('Custom')).toBeTruthy();
    await user.click(slotBtn(1));

    await user.selectOptions(party.getByRole('combobox', { name: 'Party loadout' }), mixed.record.id);
    await user.click(party.getByRole('button', { name: 'Apply' }));
    expect((slot1().getByRole('combobox', { name: 'Focus' }) as HTMLSelectElement).value).toBe(FOCUS_WEAKEST.id);
    await user.click(slotBtn(2));
    expect((slot2().getByRole('combobox', { name: 'Focus' }) as HTMLSelectElement).value).toBe(FOCUS_PROTECT_ALLIES.id);
    expect(savedProfile().prepare.choices.party.slots.map((slot) => slot.talents)).toEqual([{}, embedded.build.talents]);
  });

  it('reports skipped locked and over-slot options when applying a loadout on Prepare', async () => {
    const user = userEvent.setup();
    let profile: Profile = {
      ...newProfile(),
      prepare: {
        ...newProfile().prepare,
        choices: {
          ...newProfile().prepare.choices,
          party: { formation: FORMATION_STICK_TOGETHER.id, slots: [{ classId: 'class.vanguard', raceId: null }] },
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
      formation: FORMATION_STICK_TOGETHER.id,
      slots: [{ kind: 'ref', buildId: build.record.id }],
    });
    profile = saved.profile;
    useProfileStore.setState({ profile });

    render(<PrepareScreen />);
    expect(within(screen.getByTestId('prepare-party')).getByText('Spread out')).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    const panel = within(screen.getByTestId('prepare-tactics'));
    const formation = panel.getByRole<HTMLSelectElement>('combobox', { name: 'Formation' });
    expect(formation.value).toBe(FORMATION_SPREAD_OUT.id);
    expect(within(formation).getByRole<HTMLOptionElement>('option', { name: /Stick together.*Skirmish Treatise/ }).disabled).toBe(true);
    const bar = within(panel.getByRole('region', { name: 'Party loadouts' }));
    await user.selectOptions(bar.getByRole('combobox', { name: 'Party loadout' }), saved.record.id);
    await user.click(bar.getByRole('button', { name: 'Apply' }));

    const status = bar.getByRole('status').textContent ?? '';
    expect(status).toContain('⚠ Skipped:');
    expect(status).toContain('Cautious (locked: Retreat Signals)');
    expect(status).toContain('Stick together (locked: Skirmish Treatise)');
    expect(status).toContain('Finisher (locked: Shock Doctrine)');
    expect(status).toContain('Treasure hunter (over the 1 habit slot limit)');
    expect(formation.value).toBe(FORMATION_SPREAD_OUT.id);
  });
});

describe('In-run Tactics tab loadouts and builds (ETH-164)', () => {
  beforeEach(() => useRunStore.setState({ screen: 'run', report: null }));

  it('saves tactics-only snapshots before Training Grounds opens', async () => {
    const user = userEvent.setup();
    render(<AllTactics />);
    const party = within(screen.getByRole('region', { name: 'Party loadouts' }));
    const mira = within(screen.getByRole('region', { name: 'Mira tactics' }));
    await user.click(party.getByRole('button', { name: 'Save as…' }));
    await user.type(party.getByRole('textbox', { name: 'Loadout name' }), 'Scout party{Enter}');
    await user.click(mira.getByRole('button', { name: 'Save build…' }));
    await user.type(mira.getByRole('textbox', { name: 'Mira build name' }), 'Scout build{Enter}');
    const profile = useProfileStore.getState().profile;
    expect(savedPartyLoadouts(profile)[0]?.slots[0]).toMatchObject({ kind: 'inline', build: { classId: 'class.lorekeeper' } });
    expect(savedPartyLoadouts(profile)[0]?.slots[0]).not.toHaveProperty('build.talents');
    expect(savedAdventurerBuilds(profile)[0]?.talents).toBeUndefined();
    expect(mira.queryByRole('button', { name: 'Update Build' })).toBeNull();
  });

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

    render(<AllTactics />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Party loadout' }), LOADOUT_GREEDY.id);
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
    render(<AllTactics />);
    const partyApply = within(screen.getByRole('region', { name: 'Party loadouts' })).getByRole('button', {
      name: /Apply/,
    }) as HTMLButtonElement;
    expect(partyApply.disabled).toBe(true);
  });

  it('shows tooltips on loadout controls on keyboard focus', async () => {
    const user = userEvent.setup();
    render(<AllTactics />);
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
