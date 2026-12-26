// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLASS_VANGUARD, defineDungeon, defineUpgrade, RACE_BRIARFOLK, RACE_HUMAN, STRATA, UPGRADES } from '../../src/content';
import type { RaceDef } from '../../src/content';
import { buildRunConfig, dungeonDifficulty } from '../../src/meta';
import { raceOptionLabel } from '../../src/ui/prepare/components/attributePreview';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { collectPanels, PREPARE_PANELS } from '../../src/ui/prepare/registry';
import { definePreparePanel } from '../../src/ui/prepare/types';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { setRunStarter, useRunStore } from '../../src/ui/stores/runStore';

// A test-only dungeon that an upgrade unlocks (ETH-295): it shows with a padlock until the node is owned.
const TEST_PIT = defineDungeon({
  id: 'dungeon.test_pit',
  name: 'Test Pit',
  description: 'A shallow test pit.',
  tags: [],
  depth: { min: 3, max: 3 },
  danger: { start: 2, perFloor: 0 },
  floorType: 'floor.halls',
});
defineUpgrade({
  id: 'upgrade.test_survey',
  name: 'Test Survey',
  description: 'Maps the test pit.',
  tags: [],
  building: 'building.guild_hall',
  tier: 9,
  column: 0,
  cost: { renown: 1 },
  requires: [],
  grants: [{ kind: 'unlock', id: 'dungeon.test_pit' }],
});

beforeEach(() => {
  resetProfileStore();
  useRunStore.setState({ screen: 'prepare', startError: null });
});
afterEach(cleanup);

describe('PrepareScreen', () => {
  it('lays out the registered panels and starts a run from the remembered choices on Descend', async () => {
    const user = userEvent.setup();
    const configs: unknown[] = [];
    const off = setRunStarter(() => {
      const { profile } = useProfileStore.getState();
      configs.push(buildRunConfig(profile, profile.prepare.choices, 1));
    });
    render(<PrepareScreen />);

    // Panels that leave themselves out on a fresh profile (no upgrades, omens, talents, supplies)
    // are not on the screen; Tactics lives on the Builds tab (ETH-384).
    expect(screen.queryByTestId('prepare-opt-ins')).toBeNull();
    expect(screen.queryByTestId('prepare-talents')).toBeNull();
    expect(screen.queryByTestId('prepare-supplies')).toBeNull();
    expect(screen.queryByTestId('prepare-town')).toBeNull();
    expect(screen.queryByTestId('prepare-tactics')).toBeNull();
    for (const panel of PREPARE_PANELS.filter((p) => (p.tab ?? 'embark') === 'embark' && !['opt-ins', 'omens', 'supplies', 'town'].includes(p.id))) {
      expect(screen.getByTestId(`prepare-${panel.id}`)).toBeTruthy();
    }
    expect(screen.getByRole('group', { name: 'Party' })).toBeTruthy();
    // One slot to start (Class + Race selects, plus the inline Party stance and Party loadout pickers);
    // the other three slots collapse into a single locked summary row pointing to Town.
    const party = within(screen.getByTestId('prepare-party'));
    expect(party.getAllByRole('combobox')).toHaveLength(4);
    expect(party.getByRole('combobox', { name: 'Party stance' })).toBeTruthy();
    expect(party.getByRole('combobox', { name: 'Party loadout' })).toBeTruthy();
    expect(party.getAllByText(/Locked/)).toHaveLength(1);
    expect(party.getByText(/3 more slots/)).toBeTruthy();
    expect((screen.getByRole('radio', { name: /The Old Delve/ }) as HTMLInputElement).checked).toBe(true);
    expect(document.activeElement?.textContent).toBe('Descend');

    // Picking a class is remembered in the profile.
    await user.selectOptions(party.getByRole('combobox', { name: 'Class' }), 'class.vanguard');
    expect(useProfileStore.getState().profile.prepare.choices.party.slots[0]).toEqual({ classId: 'class.vanguard', raceId: null });
    expect(useProfileStore.getState().dirty).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Descend' }));
    expect(configs).toHaveLength(1);
    expect(configs[0]).toMatchObject({ party: [{ classId: 'class.vanguard' }], dungeonId: 'dungeon.old_delve' });
    off();
  });

  it('shows more slots once the Guild Hall allows them, and what the town gives', () => {
    useProfileStore.setState((s) => ({ profile: { ...s.profile, upgrades: { owned: ['upgrade.second_berth', 'upgrade.hardy_recruits'], ranks: {} } } }));
    render(<PrepareScreen />);
    // With two heroes the rows start closed (ETH-397).
    for (const row of within(screen.getByTestId('prepare-party')).getAllByRole('button', { name: /·/ })) act(() => row.click());
    // Two slots (Class + Race each = 4) plus the inline Party stance and Party loadout pickers.
    expect(within(screen.getByTestId('prepare-party')).getAllByRole('combobox')).toHaveLength(6);
    const town = within(screen.getByTestId('prepare-town'));
    expect(town.getByText('Hardy Recruits')).toBeTruthy();
    expect(town.getByText(/\+3 max HP for each adventurer/)).toBeTruthy();
  });

  it('shows opt-ins with risky badges, Forge Stamps + kit previews, Town non-party grants, and Guild contract bonus', async () => {
    const user = userEvent.setup();
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        upgrades: {
          owned: [
            'upgrade.mystery_crate',
            'upgrade.contract_bounty',
            'upgrade.extraction_drills',
            'upgrade.smelting_pit',
            'upgrade.scroll_case',
            'upgrade.forge_stamps',
            'upgrade.artisan_implements',
          ],
          ranks: { 'upgrade.smelting_pit': 2 },
        },
      },
    }));
    render(<PrepareScreen />);

    const party = within(screen.getByTestId('prepare-party'));
    expect(party.getAllByText(/in Town/).length).toBeGreaterThan(0);
    await user.selectOptions(party.getByRole('combobox', { name: 'Class' }), 'class.vanguard');
    await user.selectOptions(party.getByRole('combobox', { name: 'Forge Stamp' }), 'keen');
    expect(party.getByText(/Flanged mace \(keen\), Quilted jerkin, Round shield/)).toBeTruthy();
    expect(party.getByText('Keen')).toBeTruthy();

    const optIns = within(screen.getByTestId('prepare-opt-ins'));
    expect(optIns.getByText(/Risky/)).toBeTruthy();
    await user.click(optIns.getByRole('checkbox'));
    expect(useProfileStore.getState().profile.prepare.choices.optIns.enabled).toEqual(['upgrade.mystery_crate']);

    const town = within(screen.getByTestId('prepare-town'));
    // 7 active bonuses collapse by default (> 6); expand to inspect every item.
    await user.click(town.getByRole('button', { name: 'Show all' }));
    expect(town.getByText("Quartermaster's Mystery Crate")).toBeTruthy();
    expect(town.getByText('Smelting Pit')).toBeTruthy();
    expect(town.getByText('Scroll Case')).toBeTruthy();
    expect(town.getByText('Extraction Drills')).toBeTruthy();

    const contracts = within(screen.getByTestId('prepare-contracts'));
    // Six non-hidden contracts: Recover the relic, The Cold Anvil, The Long Muster (locked), The Chained Folio (locked), The Lamp Count and
    // The Deep Sounding.
    expect(contracts.getAllByText(/\+10% Guild/)).toHaveLength(6);
  });

  it('previews the kit with the stamp on the weapon the Range pick wields, and shows ranged and two-handed weapons (ETH-208)', async () => {
    const user = userEvent.setup();
    useProfileStore.setState((s) => ({
      profile: { ...s.profile, upgrades: { owned: ['upgrade.outrider_training', 'upgrade.forge_stamps'], ranks: {} } },
    }));
    const view = render(<PrepareScreen />);
    const party = () => within(screen.getByTestId('prepare-party'));
    await user.selectOptions(party().getByRole('combobox', { name: 'Class' }), 'class.outrider');
    await user.selectOptions(party().getByRole('combobox', { name: 'Forge Stamp' }), 'keen');
    // The Outrider's default is Back line (ETH-038), so it wields the bow: the stamp goes on it, and the bow is listed with its range and hands.
    expect(party().getByText(/Shortbow \(keen\) \(ranged, 6 tiles, two-handed\), Skinning knife, Soft boots/)).toBeTruthy();
    // With Front line picked it wields the knife, so the stamp moves to the knife.
    useProfileStore.setState((s) => {
      const slots = s.profile.prepare.choices.party.slots.map((slot, i) => (i === 0 ? { ...slot, tactics: { range: 'tactic.front_line' } } : slot));
      return { profile: { ...s.profile, prepare: { ...s.profile.prepare, choices: { ...s.profile.prepare.choices, party: { ...s.profile.prepare.choices.party, slots } } } } };
    });
    view.rerender(<PrepareScreen />);
    expect(party().getByText(/Shortbow \(ranged, 6 tiles, two-handed\), Skinning knife \(keen\), Soft boots/)).toBeTruthy();
  });

  it('keeps the Underfold out of the dungeon picker until a victory opens it (ETH-230)', () => {
    const view = render(<PrepareScreen />);
    expect(screen.queryByRole('radio', { name: /The Underfold/ })).toBeNull();
    expect(screen.getByRole('radio', { name: /The Old Delve/ })).toBeTruthy();
    useProfileStore.setState((s) => ({ profile: { ...s.profile, milestones: { unlocked: [{ id: 'dungeon.underfold', run: 1 }] } } }));
    view.rerender(<PrepareScreen />);
    const radio = screen.getByRole('radio', { name: /The Underfold/ }) as HTMLInputElement;
    expect(radio.disabled).toBe(false);
    expect(radio.closest('label')?.textContent).toContain('21–25 floors');
    expect(radio.closest('label')?.textContent).toContain('Danger 4, +1 per floor');
  });

  it('lists The Far Muster only once the Underfold is open, and only takes it into the Underfold (ETH-210)', () => {
    const view = render(<PrepareScreen />);
    expect(screen.queryByRole('checkbox', { name: /The Far Muster/ })).toBeNull();
    const owned = UPGRADES.all()
      .filter((n) => n.building === 'building.guild_hall' && n.tier <= 6)
      .map((n) => n.id);
    const ranks = Object.fromEntries(owned.map((id) => [id, UPGRADES.get(id).ranks?.max ?? 1]));
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        upgrades: { owned, ranks },
        milestones: { unlocked: [{ id: 'dungeon.underfold', run: 1 }, { id: 'building.guild_hall_t4', run: 1 }] },
      },
    }));
    view.rerender(<PrepareScreen />);
    const box = screen.getByRole('checkbox', { name: /The Far Muster/ }) as HTMLInputElement;
    expect(box.disabled).toBe(true);
    expect(box.closest('label')?.textContent).toContain('only offered in The Underfold');
    act(() => screen.getByRole('radio', { name: /The Underfold/ }).click());
    const open = screen.getByRole('checkbox', { name: /The Far Muster/ }) as HTMLInputElement;
    expect(open.disabled).toBe(false);
    expect(open.closest('label')?.textContent).not.toContain('only offered in');
  });

  it('says why a run could not start', () => {
    useRunStore.setState({ startError: 'No dungeon is available' });
    render(<PrepareScreen />);
    expect(screen.getByRole('alert').textContent).toContain('No dungeon is available');
  });

  it('shows attribute modifiers in class and race selects and previews attributes and HP/MP per slot', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen />);

    const party = within(screen.getByTestId('prepare-party'));
    const classSelect = party.getByRole('combobox', { name: 'Class' });
    const raceSelect = party.getByRole('combobox', { name: 'Race' });

    expect(within(classSelect).getByRole('option', { name: 'Vanguard · Mastery 0 (BRN 11 · FIN 9 · WIT 4 · GRT 13)' })).toBeTruthy();
    expect(within(raceSelect).getByRole('option', { name: 'Human (BRN +1 · FIN +1 · WIT +1 · GRT +1)' })).toBeTruthy();

    expect(party.getByText('Attributes rolled on descent')).toBeTruthy();

    // A fresh guild recruits only Humans, so a random race already shows the Human's numbers (ETH-397).
    const chips = () => within(party.getByRole('list', { name: 'Starting stats' })).getAllByRole('listitem').map((li) => li.textContent);
    await user.selectOptions(classSelect, 'class.vanguard');
    expect(chips()).toEqual(['BRN 12', 'FIN 10', 'WIT 5', 'GRT 14', 'HP 35', 'MP 5']);
    expect(party.getByText('Kit: Oak cudgel, Quilted jerkin, Round shield')).toBeTruthy();

    await user.selectOptions(raceSelect, 'race.human');
    expect(chips()).toEqual(['BRN 12', 'FIN 10', 'WIT 5', 'GRT 14', 'HP 35', 'MP 5']);
    expect(party.getByText('Kit: Oak cudgel, Quilted jerkin, Round shield')).toBeTruthy();

    // A random class still shows full numbers, not the race's bare modifiers. A fresh guild has few
    // classes, so they may not vary; the random-class range is covered in test/meta/previewParty.test.ts.
    await user.selectOptions(classSelect, '');
    expect(chips().map((chip) => chip?.split(' ')[0])).toEqual(['BRN', 'FIN', 'WIT', 'GRT', 'HP', 'MP']);
    expect(chips()[0]).not.toContain('+');
  });

  it('shows full descriptions for unlocked classes and races on Prepare even with an empty Codex', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen />);

    const party = within(screen.getByTestId('prepare-party'));
    await user.selectOptions(party.getByRole('combobox', { name: 'Class' }), CLASS_VANGUARD.id);
    await user.selectOptions(party.getByRole('combobox', { name: 'Race' }), RACE_HUMAN.id);

    const classLink = party.getByText(CLASS_VANGUARD.name);
    await user.click(classLink);
    const classTip = await screen.findByRole('tooltip');
    expect(classTip.textContent).toContain(CLASS_VANGUARD.description);
    expect(classTip.textContent).not.toContain('???');

    await user.tab();
    const raceTip = await screen.findByRole('tooltip');
    expect(raceTip.textContent).toContain(RACE_HUMAN.description);
    expect(raceTip.textContent).not.toContain('???');
  });

  it('omits modifier parentheses for a zero-modifier race', () => {
    const plainRace: RaceDef = { id: 'race.plain', name: 'Plain', description: 'No modifiers.', tags: [], attributes: {}, speed: 100 };
    expect(raceOptionLabel(plainRace)).toBe('Plain');
  });

  it('shows race traits and restrictions on Prepare for Briarfolk (ETH-179)', async () => {
    const user = userEvent.setup();
    useProfileStore.setState((s) => ({
      profile: {
        ...s.profile,
        upgrades: { owned: ['upgrade.briarfolk_recruitment'], ranks: {} },
      },
    }));
    render(<PrepareScreen />);
    const party = within(screen.getByTestId('prepare-party'));
    await user.selectOptions(party.getByRole('combobox', { name: 'Class' }), CLASS_VANGUARD.id);
    await user.selectOptions(party.getByRole('combobox', { name: 'Race' }), RACE_BRIARFOLK.id);
    expect(party.getByText(/No healing potions · Consumes corpses/)).toBeTruthy();
  });
});

describe('collectPanels', () => {
  const panel = (id: string, order: number) => definePreparePanel({ id, title: id, column: 'risk', order, Component: () => null });

  it('sorts panels by order and refuses a repeated id or a file without a panel', () => {
    expect(collectPanels({ './b.tsx': { default: panel('b', 20) }, './a.tsx': { default: panel('a', 30) } }).map((p) => p.id)).toEqual(['b', 'a']);
    expect(() => collectPanels({ './a.tsx': { default: panel('x', 1) }, './b.tsx': { default: panel('x', 2) } })).toThrow(/Two Prepare panels/);
    expect(() => collectPanels({ './a.tsx': {} })).toThrow(/no default export/);
  });
});

describe('the Dungeon panel difficulty preview (ETH-295)', () => {
  const opened = { milestones: { unlocked: [{ id: 'dungeon.underfold', run: 1 }] } };
  const panelText = () => screen.getByTestId('prepare-dungeon').textContent;

  it('shows a label, pips, summary and a keyboard-reachable tooltip for each dungeon', async () => {
    useProfileStore.setState((s) => ({ profile: { ...s.profile, ...opened } }));
    render(<PrepareScreen />);
    const delve = screen.getByRole('radio', { name: /The Old Delve/ }).closest('label') as HTMLElement;
    const fold = screen.getByRole('radio', { name: /The Underfold/ }).closest('label') as HTMLElement;
    expect(delve.textContent).toContain('Moderate ●○○○');
    expect(fold.textContent).toContain('Brutal ●●●●');
    expect(delve.textContent).toContain('Danger 1 at the top, 9 to 12 at the bottom.');
    expect(fold.textContent).toContain('danger climbs steeply toward the bottom');
    expect(fold.textContent).toContain('The climb home is the same 21 to 25 floors');
    // The label is a tab stop: keyboard focus opens the tooltip with the same facts.
    const trigger = within(fold).getByText('Brutal');
    expect(trigger.getAttribute('tabindex')).toBe('0');
    act(() => trigger.focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain('does not predict how a run will go');
    // The radio's accessible name carries the label once (the pips are hidden from it) and the summary.
    expect(screen.getByRole('radio', { name: /The Underfold.*Brutal.*Danger 4 at the top, 24 to 28 at the bottom/ })).toBeTruthy();
  });

  it('shows an upgrade-locked dungeon with its label, a padlock and the locked note', () => {
    render(<PrepareScreen />);
    const radio = screen.getByRole('radio', { name: /Test Pit/ }) as HTMLInputElement;
    expect(radio.disabled).toBe(true);
    const row = radio.closest('label') as HTMLElement;
    expect(row.textContent).toContain('\u{1F512}');
    expect(row.textContent).toContain('locked: unlocked by an upgrade');
    expect(row.textContent).toContain('Moderate ●○○○');
    expect(row.textContent).toContain(dungeonDifficulty(TEST_PIT).summary);
  });

  it('teases a deeper descent only while one is locked behind a victory, with no name or numbers', () => {
    const view = render(<PrepareScreen />);
    const teaser = 'A deeper descent is still locked.';
    expect(panelText()).toContain(teaser);
    expect(panelText()).not.toMatch(/Underfold|21|25/);
    useProfileStore.setState((s) => ({ profile: { ...s.profile, ...opened } }));
    view.rerender(<PrepareScreen />);
    expect(panelText()).not.toContain(teaser);
  });

  it('prints the same text whatever the Codex has discovered', () => {
    useProfileStore.setState((s) => ({ profile: { ...s.profile, ...opened } }));
    const view = render(<PrepareScreen />);
    const none = panelText();
    // Short of the alternates: with both sides of a fork discovered the panel names them (ETH-298, `routePrepare.test.tsx`).
    const alternates = ['stratum.chandlery', 'stratum.rime_larders', 'stratum.pale_orchard'];
    const entries = Object.fromEntries(STRATA.all().filter((d) => !alternates.includes(d.id)).map((d) => [d.id, ['seen' as const]]));
    useProfileStore.setState((s) => ({ profile: { ...s.profile, codex: { ...s.profile.codex, entries } } }));
    view.rerender(<PrepareScreen />);
    expect(panelText()).toBe(none);
    for (const stratum of STRATA.all()) expect(none).not.toContain(stratum.name);
  });
});
