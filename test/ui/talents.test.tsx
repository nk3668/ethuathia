// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMATION,
  DEFAULT_STANCE,
  defineTactic,
  defineTalent,
  NEUTRAL_PICKS,
  TALENT_VANGUARD_SECOND_BREATH,
  TALENT_VANGUARD_SHIELD_WALL,
  TALENT_VANGUARD_STEADFAST,
  TALENT_VANGUARD_TAUNT,
  TALENT_VANGUARD_THICK_HIDE,
  TALENT_VANGUARD_UNYIELDING,
  TREE_VANGUARD_BULWARK,
  UPGRADE_TRAINING_GROUNDS,
} from '../../src/content';
import { applyAdventurerBuild, masteryXpForLevel, newProfile, saveAdventurerBuild, savedAdventurerBuilds } from '../../src/meta';
import type { Profile } from '../../src/meta';
import type { Command, Snapshot } from '../../src/sim';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
import { TacticsPanel } from '../../src/ui/tactics/TacticsPanel';

function profileWith(opts: { masteryLevel?: number; trainingGrounds?: boolean } = {}): Profile {
  const base = newProfile();
  return {
    ...base,
    upgrades: opts.trainingGrounds === false ? base.upgrades : { owned: [UPGRADE_TRAINING_GROUNDS.id], ranks: {} },
    mastery:
      opts.masteryLevel === undefined
        ? base.mastery
        : { classes: { 'class.vanguard': { xp: masteryXpForLevel(opts.masteryLevel), runs: 1 } } },
  };
}

let sent: Command[];

function loadPrepare(profile: Profile) {
  useProfileStore.setState({ profile });
  useRunStore.setState({ screen: 'prepare', report: null, startError: null });
}

beforeEach(() => {
  resetProfileStore();
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList;
  sent = [];
  useSimStore.getState().reset();
  useSimStore.setState({ send: (c: Command) => void sent.push(c) });
});

afterEach(() => {
  cleanup();
  delete (window as Partial<Window>).matchMedia;
});

describe('Prepare TalentsPanel & loadouts UI (ETH-088)', () => {
  it('stays hidden until Training Grounds is owned, then renders slot, budget, overflow, and trees', async () => {
    const user = userEvent.setup();
    loadPrepare(profileWith({ masteryLevel: 10, trainingGrounds: false }));
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    expect(screen.queryByTestId('prepare-talents')).toBeNull();
    cleanup();

    loadPrepare(profileWith({ masteryLevel: 43, trainingGrounds: true }));
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    const panel = screen.getByTestId('prepare-talents');
    expect(panel.textContent).toContain('Random');
    expect(panel.textContent).toContain('Pick a class in the Party panel to set its talents.');
  });

  it('spends, removes, checks row gates and pick-one exclusions, and clears build on class change', async () => {
    const user = userEvent.setup();
    loadPrepare(profileWith({ masteryLevel: 43, trainingGrounds: true }));
    render(<PrepareScreen />);

    // Pick Vanguard for slot 1 on Embark, then switch to Builds to edit talents and tactics.
    const slot0Class = () => screen.getByRole('combobox', { name: 'Class' });
    await user.selectOptions(slot0Class(), 'class.vanguard');
    await user.click(screen.getByRole('tab', { name: /Builds/ }));

    const panel = () => screen.getByTestId('prepare-talents');
    // A class newly put in a slot starts blank; the Mastery points show as unspent on the shared switcher.
    expect(panel().textContent).toContain('Points 0 / 40');
    expect(screen.getByRole('group', { name: 'Party member builds' }).textContent).toContain('(40 unspent)');
    expect(panel().textContent).toContain('Mastery 43');
    expect(panel().textContent).toContain('+3 max HP');

    // Spend 3 in Thick Hide + 1 in Taunt to unlock row 2, then spend Shield Wall.
    await user.click(within(panel()).getByRole('button', { name: /Thick Hide/ }));
    const spendBtn = () => within(panel()).getByRole('button', { name: 'Spend point' }) as HTMLButtonElement;
    await user.click(spendBtn());
    await user.click(spendBtn());
    await user.click(spendBtn());
    expect(panel().textContent).toContain('Points 3 / 40');

    await user.click(within(panel()).getByRole('button', { name: /Shield Wall/ }));
    expect(spendBtn().disabled).toBe(true);

    await user.click(within(panel()).getByRole('button', { name: /^Taunt\s*Ability/ }));
    await user.click(spendBtn());
    expect(panel().textContent).toContain('Points 4 / 40');

    // Unlock row 2 (gate 4): spend Shield Wall; removing Taunt is now blocked (4 - 1 < 4).
    await user.click(within(panel()).getByRole('button', { name: /Shield Wall/ }));
    await user.click(spendBtn());
    expect(panel().textContent).toContain('Points 5 / 40');
    await user.click(within(panel()).getByRole('button', { name: /^Taunt\s*Ability/ }));
    expect((within(panel()).getByRole('button', { name: 'Remove point' }) as HTMLButtonElement).disabled).toBe(true);

    // Spend 2 more Thick Hide + 1 Steadfast -> 8 total, opening row 3 (gate 8).
    await user.click(within(panel()).getByRole('button', { name: /Thick Hide/ }));
    await user.click(spendBtn());
    await user.click(spendBtn());
    await user.click(within(panel()).getByRole('button', { name: /Steadfast/ }));
    await user.click(spendBtn());
    expect(panel().textContent).toContain('Points 8 / 40');

    // Row 3 pick-one: pick Unyielding, making Second Breath excluded.
    await user.click(within(panel()).getByRole('button', { name: /Unyielding/ }));
    await user.click(spendBtn());
    const breathBtn = within(panel()).getByRole('button', { name: /Second Breath/ });
    expect(breathBtn.getAttribute('data-status')).toBe('excluded');
    await user.click(breathBtn);
    expect(spendBtn().disabled).toBe(true);

    // Save this customized build via BuildBar on TacticsPanel.
    const tacticsPanel = () => screen.getByTestId('prepare-tactics');
    await user.click(within(tacticsPanel()).getByRole('button', { name: 'Save build…' }));
    await user.type(within(tacticsPanel()).getByRole('textbox', { name: 'Slot 1 build name' }), 'Custom Bulwark');
    await user.click(within(tacticsPanel()).getByRole('button', { name: 'Save' }));
    const saved = savedAdventurerBuilds(useProfileStore.getState().profile)[0];
    expect(saved?.talents?.[TALENT_VANGUARD_THICK_HIDE.id]).toBe(5);
    expect(saved?.talents?.[TALENT_VANGUARD_UNYIELDING.id]).toBe(1);
    expect(saved?.talents?.[TALENT_VANGUARD_SECOND_BREATH.id]).toBeUndefined();

    // Switching class on Embark clears both tactics and talents (`withoutBuild`).
    await user.click(screen.getByRole('tab', { name: /Embark/ }));
    await user.selectOptions(slot0Class(), '');
    expect(useProfileStore.getState().profile.prepare.choices.party.slots[0]?.talents).toBeUndefined();

    // Switch back to Vanguard, go to Builds, reset build to 0, then apply the saved build to restore talents.
    await user.selectOptions(slot0Class(), 'class.vanguard');
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    await user.click(within(panel()).getByRole('button', { name: 'Reset build' }));
    const slotApplyBtn = within(tacticsPanel()).getAllByRole('button', { name: 'Apply' })[1];
    if (!slotApplyBtn) throw new Error('Missing Slot 1 Apply button');
    await user.click(slotApplyBtn);
    expect(useProfileStore.getState().profile.prepare.choices.party.slots[0]?.talents?.[TALENT_VANGUARD_UNYIELDING.id]).toBe(1);
    expect(TALENT_VANGUARD_STEADFAST.id).toBeTruthy();
    expect(TALENT_VANGUARD_SHIELD_WALL.id).toBeTruthy();
    expect(TALENT_VANGUARD_TAUNT.id).toBeTruthy();
  });

  it('captures active member talents mid-run and skips talent edits with a notice when applying a build in a run', async () => {
    const user = userEvent.setup();
    const prof0 = profileWith({ masteryLevel: 10, trainingGrounds: true });
    const withSaved = saveAdventurerBuild(prof0, {
      name: 'Saved Frontline',
      ...NEUTRAL_PICKS,
      classId: 'class.vanguard',
      talents: { [TALENT_VANGUARD_THICK_HIDE.id]: 3 },
    }).profile;

    const snap: Snapshot = {
      turn: 5,
      seed: 1,
      habitSlots: 1,
      floor: {
        id: 'd1',
        depth: 1,
        width: 1,
        height: 1,
        terrain: new Uint8Array(1),
        visible: new Uint8Array(1),
        features: [],
        actors: [],
        explored: { seen: 1, total: 1, fraction: 1 },
      },
      party: [
        {
          id: 1,
          name: 'Brannoc',
          classId: 'class.vanguard',
          raceId: 'race.human',
          floor: 'd1',
          pos: { x: 0, y: 0 },
          alive: true,
          hp: 30,
          maxHp: 30,
          mp: 5,
          maxMp: 5,
          intent: null,
          tactics: { stance: DEFAULT_STANCE, formation: DEFAULT_FORMATION, ...NEUTRAL_PICKS },
          abilities: [],
          talents: { [TALENT_VANGUARD_THICK_HIDE.id]: 2 },
          possessed: false,
          awaitingInput: false,
        },
      ],
      domains: { combat: { targeting: null }, quests: { contracts: [], bounties: [] }, items: { floor: [] } } as unknown as Snapshot['domains'],
    };

    useProfileStore.setState({ profile: withSaved });
    useRunStore.setState({ screen: 'run', report: null });
    useSimStore.setState({ snapshot: snap });

    render(<TacticsPanel />);
    const tactics = screen.getByTestId('tactics-panel');
    // Applying saved build during a run applies tactics and warns talents cannot change mid-run.
    const applyBtn = within(tactics).getAllByRole('button', { name: 'Apply' })[1];
    if (!applyBtn) throw new Error('Missing member Apply button');
    await user.click(applyBtn);
    expect(tactics.textContent).toContain('Talents cannot be changed during a run');

    // Saving a build mid-run captures `m.talents` from the snapshot.
    await user.click(within(tactics).getByRole('button', { name: 'Save build…' }));
    await user.type(within(tactics).getByRole('textbox', { name: 'Brannoc build name' }), 'Live Copy');
    await user.click(within(tactics).getByRole('button', { name: 'Save' }));
    const liveSaved = savedAdventurerBuilds(useProfileStore.getState().profile).find((b) => b.name === 'Live Copy');
    expect(liveSaved?.talents).toEqual({ [TALENT_VANGUARD_THICK_HIDE.id]: 2 });
  });

  it('shows generated grant summaries in Prepare talent details and prunes removed talent-gated tactics from Prepare picks', async () => {
    const user = userEvent.setup();
    const GATED_ROLE = defineTactic({
      id: 'tactic.test_ui_gated',
      name: 'Test Shield Stance',
      description: 'Test only.',
      hint: 'Test only.',
      tags: [],
      axis: 'role',
      rows: [{ condition: { id: 'cond.ally_ahead' }, action: { id: 'act.guard_front' } }],
    });
    const GATE_NODE = defineTalent({
      id: 'talent.test_ui_gate',
      name: 'Test Gate',
      description: 'Test gate node.',
      hint: 'Test.',
      tags: [],
      tree: TREE_VANGUARD_BULWARK.id,
      kind: 'upgrade',
      row: 1,
      column: 4,
      grants: [{ kind: 'tactic', tactic: GATED_ROLE.id }],
    });

    const prof0 = profileWith({ masteryLevel: 10, trainingGrounds: true });
    const cleared = applyAdventurerBuild(prof0, { ...NEUTRAL_PICKS, role: GATED_ROLE.id, talents: {}, classId: 'class.vanguard' }, {
      classId: 'class.vanguard', talents: { [GATE_NODE.id]: 1 },
    });
    expect(cleared.talents).toEqual({});
    expect(cleared.picks.role).toBeUndefined();
    expect(cleared.skipped).toContainEqual(expect.objectContaining({ id: GATED_ROLE.id, reason: 'needsTalent' }));
    const prof = {
      ...prof0,
      prepare: {
        ...prof0.prepare,
        choices: {
          ...prof0.prepare.choices,
          party: {
            ...prof0.prepare.choices.party,
            slots: [
              {
                classId: 'class.vanguard',
                raceId: 'race.human',
                talents: { [GATE_NODE.id]: 1 },
                tactics: { role: GATED_ROLE.id },
              },
            ],
          },
        },
      },
    };
    loadPrepare(prof);
    const view = render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    const talentsPanel = screen.getByTestId('prepare-talents');
    await user.click(within(talentsPanel).getByRole('button', { name: /Test Gate/ }));
    expect(within(talentsPanel).getByRole('region', { name: 'Test Gate details' }).textContent).toContain(`Unlocks tactic: ${GATED_ROLE.name}`);

    // Unspend the gating talent: TacticsPanel falls back to the class default role instead of keeping the unplayable id.
    const roleSelect = () => screen.getByRole('combobox', { name: 'Role' }) as HTMLSelectElement;
    expect(roleSelect().value).toBe(GATED_ROLE.id);
    await user.click(within(talentsPanel).getByRole('button', { name: 'Remove point' }));
    view.rerender(<PrepareScreen />);
    expect(roleSelect().value).toBe('tactic.bulwark');
  });

  it('renders Tier I–V bands with inline prerequisite cues, tier gate badges, and Choose one talent groups', async () => {
    const user = userEvent.setup();
    loadPrepare(profileWith({ masteryLevel: 15, trainingGrounds: true }));
    render(<PrepareScreen />);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Class' }), 'class.vanguard');
    await user.click(screen.getByRole('tab', { name: /Builds/ }));

    const panel = within(screen.getByTestId('prepare-talents'));
    for (const label of ['Tier I', 'Tier II', 'Tier III', 'Tier IV', 'Tier V']) {
      expect(panel.getByRole('region', { name: label })).toBeTruthy();
    }
    expect(panel.getByRole('region', { name: 'Tier V' }).textContent).toContain('Capstone');
    expect(panel.getByRole('region', { name: 'Tier II' }).getAttribute('data-locked')).toBe('true');
    expect(panel.getByRole('region', { name: 'Tier II' }).textContent).toContain('Needs 4 pts (0/4)');

    // Dependent nodes show inline prerequisite pills (e.g. Bastion -> Shield Wall), and Tier III uses a radio group.
    const bastion = panel.getByRole('button', { name: /^Bastion\s*Upgrade/ });
    expect(bastion.textContent).toContain('↳ Shield Wall');
    expect(panel.getByRole('group', { name: 'Choose one talent' })).toBeTruthy();
    expect(panel.queryByText('or')).toBeNull();
  });
});
