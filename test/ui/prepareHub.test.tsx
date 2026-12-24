// @vitest-environment jsdom
/**
 * Prepare Expedition Hub (ETH-384): full-width shell during Prepare, clean TopBar camp chrome,
 * camp tabs with actionable badges, sticky Launch Bar live summary & nudges, hero jump buttons,
 * inline stance, quest badges, collapsible town bonuses, Run 1 progressive tabs, and last-run recap.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BUILDING_CARTOGRAPHER,
  defineOmen,
  defineUpgrade,
  UPGRADE_RETREAT_SIGNALS,
  UPGRADE_SECOND_BERTH,
  UPGRADE_TRAINING_GROUNDS,
  UPGRADES,
} from '../../src/content';
import { applyRunResult, masteryXpForLevel, newProfile, savePartyLoadout } from '../../src/meta';
import { emptyRunResult } from '../../src/sim';
import { CodexPanel } from '../../src/ui/codex/CodexPanel';
import { AppShell } from '../../src/ui/shell/AppShell';
import { townReadyInfo } from '../../src/ui/prepare/hubSummary';
import { PrepareScreen } from '../../src/ui/prepare/PrepareScreen';
import { StatsPanel } from '../../src/ui/stats/StatsPanel';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useUiStore } from '../../src/ui/stores/uiStore';
import { UpgradeTree } from '../../src/ui/town/UpgradeTree';

HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

const TEST_OMEN = defineOmen({
  id: 'omen.test_hub_gloom',
  name: 'Test Hub Gloom',
  description: 'A test omen for the hub.',
  hint: 'Dark.',
  tags: [],
  ranks: [{ reward: 0.25, text: 'Dim.', flags: ['omen.test_hub_gloom'] }],
});

const TEST_OMEN_WRIT = defineUpgrade({
  id: 'upgrade.test_hub_gloom_writ',
  name: 'Hub Gloom Writ',
  description: 'Unlocks Test Hub Gloom.',
  tags: [],
  building: 'building.guild_hall',
  tier: 41,
  column: 0,
  cost: { renown: 1 },
  requires: [],
  grants: [{ kind: 'unlock', id: TEST_OMEN.id }],
});

function setNarrow(narrow: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches: narrow,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
}

beforeEach(() => {
  localStorage.clear();
  setNarrow(false);
  resetProfileStore();
  useRunStore.setState({ screen: 'prepare', report: null, startError: null, pastRun: null });
  useUiStore.setState({ openWindow: null, helpOpen: false, drawerOpen: false });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete (window as Partial<Window>).matchMedia;
});

describe('Prepare Expedition Hub shell & TopBar (ETH-384)', () => {
  it('uses the full workspace without the in-run sidebar or speed controls, and opens Codex from TopBar', async () => {
    const user = userEvent.setup();
    render(<AppShell />);

    expect(screen.queryByRole('region', { name: 'Side panel' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Sim speed' })).toBeNull();

    const bar = screen.getByRole('banner', { name: 'Top bar' });
    expect(bar.textContent).toContain('Expedition camp');
    expect(bar.textContent).not.toContain('No run');

    await user.click(within(bar).getByRole('button', { name: 'Codex' }));
    expect(useUiStore.getState().openWindow).toBe('codex');
    expect(screen.getByRole('dialog', { name: 'Codex' })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(useUiStore.getState().openWindow).toBeNull();

    await user.click(within(bar).getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(useUiStore.getState().helpOpen).toBe(true);
  });

  it('keeps the narrow Panels drawer button hidden during Prepare', () => {
    setNarrow(true);
    render(<AppShell />);
    expect(screen.queryByRole('button', { name: /Panels/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Prepare your first descent' })).toBeTruthy();
  });
});

describe('Prepare Expedition Hub tabs, Launch Bar & progressive disclosure (ETH-384)', () => {
  it('shows Run 1 framing and hides empty Stats/Graveyard tabs, revealing them when populated while keeping Launch Bar pinned', async () => {
    const user = userEvent.setup();
    const view = render(<PrepareScreen />);
    expect(screen.getByRole('heading', { name: 'Prepare your first descent' })).toBeTruthy();

    const tablist = () => screen.getByRole('tablist', { name: 'Expedition camp' });
    expect(within(tablist()).getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Embark',
      'Builds',
      'Town',
      'Options',
    ]);

    for (const label of ['Builds', 'Town', 'Options', 'Embark']) {
      await user.click(within(tablist()).getByRole('tab', { name: new RegExp(`^${label}`) }));
      const launch = screen.getByRole('contentinfo', { name: 'Launch run' });
      expect(within(launch).getByRole('button', { name: 'Descend' })).toBeTruthy();
    }

    // After a completed run: Stats appears and heading updates; Last run recap opens summary.
    const afterRun = applyRunResult(newProfile(), { ...emptyRunResult('retreat'), deepestDepth: 4 });
    useProfileStore.setState({ profile: afterRun });
    view.rerender(<PrepareScreen />);
    expect(screen.getByRole('heading', { name: 'Prepare the next run' })).toBeTruthy();
    expect(within(tablist()).getByRole('tab', { name: 'Stats' })).toBeTruthy();
    expect(within(tablist()).queryByRole('tab', { name: 'Graveyard' })).toBeNull();

    const recap = screen.getByRole('button', { name: /Last run:.*Retreat.*Floor 4/ });
    await user.click(recap);
    expect(useRunStore.getState().pastRun?.run).toBe(1);
  });

  it('updates the live Launch Bar summary as party, dungeon, and Omens change', async () => {
    const user = userEvent.setup();
    useProfileStore.setState({
      profile: {
        ...newProfile(),
        upgrades: { owned: [TEST_OMEN_WRIT.id], ranks: {} },
      },
    });
    render(<PrepareScreen />);

    const launch = () => screen.getByRole('contentinfo', { name: 'Launch run' });
    expect(launch().textContent).toContain('1 hero (Random)');
    expect(launch().textContent).toContain('The Old Delve');
    expect(launch().textContent).toContain('Moderate');
    expect(launch().textContent).toContain('1 contract');
    expect(launch().textContent).not.toContain('×1.25');

    await user.selectOptions(within(screen.getByTestId('prepare-party')).getByRole('combobox', { name: 'Class' }), 'class.vanguard');
    expect(launch().textContent).toContain('1 hero (Vanguard)');

    await user.click(within(screen.getByTestId('prepare-omens')).getByRole('radio', { name: 'I' }));
    expect(launch().textContent).toContain('×1.25');
  });

  it('supports changing Party stance directly from Embark', async () => {
    const user = userEvent.setup();
    useProfileStore.setState({
      profile: {
        ...newProfile(),
        upgrades: { owned: [UPGRADE_RETREAT_SIGNALS.id], ranks: {} },
      },
    });
    render(<PrepareScreen />);

    const stance = within(screen.getByTestId('prepare-party')).getByRole('combobox', { name: 'Party stance' });
    await user.selectOptions(stance, 'tactic.cautious');
    expect(useProfileStore.getState().profile.prepare.choices.party.stance).toBe('tactic.cautious');
  });

  it('shows actionable badges and nudges for unspent talents and affordable/new Town upgrades without leaking hidden buildings', async () => {
    const user = userEvent.setup();
    const fresh = newProfile();
    expect(townReadyInfo(fresh)).toEqual({ fresh: false, affordableCount: 0 });

    const richBeforeUnderfold = {
      ...fresh,
      currencies: { renown: 999999, trophies: 999999, fragments: 999999, favor: {} },
    };
    expect(townReadyInfo(richBeforeUnderfold).fresh).toBe(false);
    expect(richBeforeUnderfold.milestones.unlocked.some((m) => m.id === BUILDING_CARTOGRAPHER.id)).toBe(false);

    useProfileStore.setState({
      profile: {
        ...fresh,
        currencies: { renown: 500, trophies: 0, fragments: 0, favor: {} },
        upgrades: { owned: [UPGRADE_TRAINING_GROUNDS.id], ranks: {} },
        mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(5), runs: 1 } } },
        prepare: {
          ...fresh.prepare,
          choices: {
            ...fresh.prepare.choices,
            party: { slots: [{ classId: 'class.vanguard', raceId: null }] },
          },
        },
      },
    });
    render(<PrepareScreen />);

    const launch = screen.getByRole('contentinfo', { name: 'Launch run' });
    expect(screen.getByRole('tab', { name: /Builds.*5 unspent talent points/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Town.*\d+ affordable upgrade/ })).toBeTruthy();

    await user.click(within(launch).getByRole('button', { name: /5 unspent talent pts/ }));
    expect(screen.getByRole('tab', { name: /Builds/ }).getAttribute('aria-selected')).toBe('true');
    expect(within(launch).queryByRole('button', { name: /unspent talent/ })).toBeNull();

    await user.click(within(launch).getByRole('button', { name: /ready in Town/ }));
    expect(screen.getByRole('tab', { name: /Town/ }).getAttribute('aria-selected')).toBe('true');
    expect(within(launch).queryByRole('button', { name: /ready in Town/ })).toBeNull();
  });

  it('syncs Builds Tactics and Talents to the single slot selected by hero cards or the shared switcher', async () => {
    const user = userEvent.setup();
    const base = newProfile();
    useProfileStore.setState({
      profile: {
        ...base,
        upgrades: { owned: [UPGRADE_SECOND_BERTH.id, UPGRADE_TRAINING_GROUNDS.id], ranks: {} },
        mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(3), runs: 1 } } },
        prepare: {
          ...base.prepare,
          choices: {
            ...base.prepare.choices,
            party: {
              slots: [
                { classId: 'class.lorekeeper', raceId: null },
                { classId: 'class.vanguard', raceId: null },
              ],
            },
          },
        },
      },
    });
    render(<PrepareScreen />);

    const party = within(screen.getByTestId('prepare-party'));
    expect(party.getByText(/2 more slots/)).toBeTruthy();

    // Jump to slot 2 from its Talents button -> both Tactics and Talents show slot 2 only.
    await user.click(party.getByRole('button', { name: /Vanguard ·/ }));
    await user.click(party.getByRole('button', { name: /Talents \(3 unspent\)/ }));
    expect(screen.getByRole('tab', { name: /Builds/ }).getAttribute('aria-selected')).toBe('true');
    const switcher = within(screen.getByRole('group', { name: 'Party member builds' }));
    expect(switcher.getAllByRole('button')[1]?.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('region', { name: 'Slot 1 tactics' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Slot 2 tactics' })).toBeTruthy();
    expect(screen.getByTestId('prepare-talents').textContent).toContain('Points 0 / 3');

    await user.click(screen.getByRole('tab', { name: /^Embark/ }));
    await user.click(within(screen.getByTestId('prepare-party')).getByRole('button', { name: 'Open Town' }));
    expect(screen.getByRole('tab', { name: /Town/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('shows building-quest unlock badges on offered Contracts without leaking hidden quests', () => {
    render(<PrepareScreen />);
    const contracts = within(screen.getByTestId('prepare-contracts'));
    const coldAnvil = contracts.getByRole('checkbox', { name: /The Cold Anvil/ }).closest('label');
    expect(coldAnvil?.textContent).toContain('Opens Smithy');
    expect(contracts.queryByText(/Opens Cartographer/)).toBeNull();
  });

  it('hides From the town on Run 1, shows it when owned, and collapses when over 6 bonuses are active', async () => {
    const user = userEvent.setup();
    const view = render(<PrepareScreen />);
    expect(screen.queryByTestId('prepare-town')).toBeNull();

    useProfileStore.setState({
      profile: {
        ...newProfile(),
        upgrades: { owned: ['upgrade.hardy_recruits'], ranks: {} },
      },
    });
    view.rerender(<PrepareScreen />);
    expect(screen.getByTestId('prepare-town').textContent).toContain('Hardy Recruits');

    const runGrantIds = UPGRADES.all()
      .filter((n) => n.grants.some((g) => g.kind === 'bundle' || g.kind === 'start'))
      .slice(0, 8)
      .map((n) => n.id);
    useProfileStore.setState({
      profile: {
        ...newProfile(),
        upgrades: { owned: runGrantIds, ranks: {} },
      },
    });
    view.rerender(<PrepareScreen />);
    const panel = within(screen.getByTestId('prepare-town'));
    expect(panel.getByText(/active town bonuses/)).toBeTruthy();
    const toggle = panel.getByRole('button', { name: 'Show all' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await user.click(toggle);
    expect(panel.getByRole('button', { name: 'Hide' }).getAttribute('aria-expanded')).toBe('true');
    expect(panel.getAllByRole('listitem').length).toBeGreaterThan(6);
  });

  it('renders UpgradeTree with a side-by-side inspector container', async () => {
    const user = userEvent.setup();
    render(<UpgradeTree buildingId="building.guild_hall" />);
    expect(screen.getByText('Select an upgrade to inspect it, or double-click an available one to buy.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Second Berth/ }));
    expect(screen.getByRole('region', { name: 'Second Berth details' })).toBeTruthy();
  });

  it('defaults to Town after a run when upgrades are ready and shows a dismissible Between runs banner on Embark', async () => {
    const user = userEvent.setup();
    const afterRun = applyRunResult(newProfile(), { ...emptyRunResult('retreat'), deepestDepth: 4 });
    useProfileStore.setState({
      profile: {
        ...afterRun,
        currencies: { ...afterRun.currencies, renown: 500 },
      },
    });
    render(<PrepareScreen />);
    expect(screen.getByRole('tab', { name: /Town/ }).getAttribute('aria-selected')).toBe('true');
    // Town inside Prepare Hub omits the duplicate purse bar.
    expect(screen.queryByRole('group', { name: 'Banked currency to spend' })).toBeNull();
    // Difficulty chip in Launch Bar is clickable when away from Embark.
    const launch = screen.getByRole('contentinfo', { name: 'Launch run' });
    await user.click(within(launch).getByRole('button', { name: /The Old Delve.*Moderate/ }));
    expect(screen.getByRole('tab', { name: /^Embark/ }).getAttribute('aria-selected')).toBe('true');

    const banner = screen.getByRole('region', { name: 'Between runs' });
    expect(banner.textContent).toContain('Back from Run 1');
    await user.click(within(banner).getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('region', { name: 'Between runs' })).toBeNull();
  });

  it('lets the player take an offered building quest from Town and jump to Embark', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /^Town/ }));
    await user.click(screen.getByRole('tab', { name: /Smithy/ }));
    await user.click(screen.getByRole('button', { name: 'Take quest' }));
    expect(useProfileStore.getState().profile.prepare.choices.contracts.contractIds).toContain('contract.cold_anvil');
    expect(screen.getByText(/Selected for next run/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /View Embark/ }));
    expect(screen.getByRole('tab', { name: /^Embark/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('supports Affordable only highlight toggle and double-click quick-buy in UpgradeTree', async () => {
    const user = userEvent.setup();
    useProfileStore.setState({
      profile: {
        ...newProfile(),
        currencies: { renown: 1000, trophies: 0, fragments: 0, favor: {} },
      },
    });
    render(<UpgradeTree buildingId="building.guild_hall" />);
    const toggle = screen.getByRole('button', { name: /\d+ affordable/ });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    await user.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    const hardy = screen.getByRole('button', { name: /^Hardy Recruits\b/ });
    await user.dblClick(hardy);
    expect(useProfileStore.getState().profile.upgrades.owned).toContain('upgrade.hardy_recruits');
  });

  it('shows Class Mastery progress and 1-line tactics summary on Builds', async () => {
    const user = userEvent.setup();
    const base = newProfile();
    useProfileStore.setState({
      profile: {
        ...base,
        upgrades: { owned: [UPGRADE_TRAINING_GROUNDS.id], ranks: {} },
        mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(3) + 10, runs: 1 } } },
        prepare: {
          ...base.prepare,
          choices: {
            ...base.prepare.choices,
            party: { slots: [{ classId: 'class.vanguard', raceId: null }] },
          },
        },
      },
    });
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /^Builds/ }));
    const switcher = screen.getByRole('group', { name: 'Party member builds' });
    expect(switcher.textContent).toContain('Front line');
    const mastery = screen.getByRole('region', { name: 'Vanguard Class Mastery' });
    expect(mastery.textContent).toContain('Vanguard Mastery · Level 3');
    expect(within(mastery).getByRole('meter')).toBeTruthy();
  });

  it('lists fallen adventurers in the Prepare Hub Graveyard tab', async () => {
    const user = userEvent.setup();
    const base = newProfile();
    useProfileStore.setState({
      profile: {
        ...base,
        adventurers: {
          nextId: 2,
          records: {
            'adv.1': {
              id: 'adv.1',
              name: 'Aldric',
              classId: 'class.vanguard',
              raceId: 'race.human',
              peakLevel: 4,
              traits: [],
              status: 'fallen',
              born: 1,
              history: { runs: 1, victories: 0, deepest: 3, kills: 12, turns: 180 },
              death: { run: 1, depth: 3, turn: 180, cause: 'was slain by a slate hound' },
            },
          },
        },
      },
    });
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: 'Graveyard' }));
    const yard = screen.getByRole('region', { name: 'Graveyard' });
    expect(yard.textContent).toContain('Aldric');
    expect(yard.textContent).toContain('Human Vanguard · Lv 4');
    expect(yard.textContent).toContain('Run 1 · Floor 3 · was slain by a slate hound');
    expect(yard.textContent).not.toContain('No one has fallen yet.');
  });

  it('sorts tactic dropdowns with available options before locked ones', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen />);
    const checkOrder = (select: HTMLSelectElement, skipFirst = false) => {
      const opts = [...select.options].slice(skipFirst ? 1 : 0);
      let sawDisabled = false;
      for (const opt of opts) {
        if (opt.disabled) sawDisabled = true;
        else expect(sawDisabled, `${select.name || select.getAttribute('aria-label')}: "${opt.textContent}" after disabled`).toBe(false);
      }
      expect(sawDisabled).toBe(true);
    };

    checkOrder(within(screen.getByTestId('prepare-party')).getByRole('combobox', { name: 'Party stance' }) as HTMLSelectElement);
    await user.selectOptions(within(screen.getByTestId('prepare-party')).getByRole('combobox', { name: 'Class' }), 'class.vanguard');
    await user.click(screen.getByRole('tab', { name: /^Builds/ }));
    const tactics = within(screen.getByTestId('prepare-tactics'));
    for (const label of ['Stance', 'Formation', 'Role', 'Range', 'Focus']) {
      checkOrder(tactics.getByRole('combobox', { name: label }) as HTMLSelectElement);
    }
    checkOrder(tactics.getByRole('combobox', { name: 'Add a habit' }) as HTMLSelectElement, true);
  });

  it('explains where Talent Trees unlock before Training Grounds and renames tab to Builds & Talents once owned', async () => {
    const user = userEvent.setup();
    const base = newProfile();
    useProfileStore.setState({
      profile: {
        ...base,
        mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(3), runs: 1 } } },
      },
    });
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: /^Builds/ }));
    expect(screen.queryByTestId('prepare-talents')).toBeNull();
    const callout = screen.getByRole('region', { name: 'Talent trees locked' });
    expect(callout.textContent).toContain('Training Grounds');
    expect(callout.textContent).toContain('3 Mastery points banked');
    await user.click(within(callout).getByRole('button', { name: /Open Guild Hall/ }));
    expect(screen.getByRole('tab', { name: /Town/ }).getAttribute('aria-selected')).toBe('true');

    cleanup();
    useProfileStore.setState({
      profile: {
        ...base,
        upgrades: { owned: [UPGRADE_TRAINING_GROUNDS.id], ranks: {} },
      },
    });
    render(<PrepareScreen />);
    const tab = screen.getByRole('tab', { name: 'Builds & Talents' });
    await user.click(tab);
    expect(screen.queryByRole('region', { name: 'Talent trees locked' })).toBeNull();
    const jump = within(screen.getByTestId('prepare-talents')).getByRole('button', { name: /Choose a class on Embark/ });
    await user.click(jump);
    expect(screen.getByRole('tab', { name: /^Embark/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('supports inline class switching on Builds & Talents and double-click/right-click talent points with effect previews', async () => {
    const user = userEvent.setup();
    const base = newProfile();
    useProfileStore.setState({
      profile: {
        ...base,
        upgrades: { owned: [UPGRADE_TRAINING_GROUNDS.id], ranks: {} },
        mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(3), runs: 1 } } },
      },
    });
    render(<PrepareScreen />);
    await user.click(screen.getByRole('tab', { name: 'Builds & Talents' }));

    const classSelect = screen.getByRole('combobox', { name: 'Active slot class' });
    await user.selectOptions(classSelect, 'class.vanguard');

    const talents = within(screen.getByTestId('prepare-talents'));
    expect(talents.getByText('Points 0 / 3')).toBeTruthy();

    const firstAvailable = screen.getByTestId('prepare-talents').querySelector('button[data-status="available"]') as HTMLButtonElement;
    expect(firstAvailable).toBeTruthy();
    expect(firstAvailable.querySelector('span[class*="nodeEffect"]')?.textContent?.trim().length).toBeGreaterThan(0);

    await user.dblClick(firstAvailable);
    expect(talents.getByText('Points 1 / 3')).toBeTruthy();
    expect(talents.getByRole('region', { name: /details$/ })).toBeTruthy();

    fireEvent.contextMenu(firstAvailable);
    expect(talents.getByText('Points 0 / 3')).toBeTruthy();
    expect(talents.getByRole('region', { name: /details$/ })).toBeTruthy();
  });

  it('shows decorative currency icons on Town tabs, Clear all on Omens, Codex filters, and Stats win rate & outcome filters', async () => {
    const user = userEvent.setup();
    let profile = newProfile();
    profile = {
      ...profile,
      upgrades: { owned: [TEST_OMEN_WRIT.id], ranks: {} },
    };
    profile = applyRunResult(profile, { ...emptyRunResult('victory'), turns: 10, deepestDepth: 2 });
    profile = applyRunResult(profile, { ...emptyRunResult('retreat'), turns: 12, deepestDepth: 3 });
    profile = applyRunResult(profile, { ...emptyRunResult('wipe'), turns: 8, deepestDepth: 2 });
    useProfileStore.setState({ profile });

    render(<PrepareScreen />);
    // Town tab keeps exact accessible name while displaying aria-hidden currency icon.
    await user.click(screen.getByRole('tab', { name: /^Town/ }));
    const guildTab = screen.getByRole('tab', { name: 'Guild Hall' });
    expect(guildTab.textContent).toContain('♛');

    // Omens Clear all & highlighted active multiplier.
    await user.click(screen.getByRole('tab', { name: 'Embark' }));
    const omens = within(screen.getByTestId('prepare-omens'));
    expect(omens.queryByRole('button', { name: 'Clear all' })).toBeNull();
    const omenCard = omens.getByTestId(`omen-${TEST_OMEN.id}`);
    await user.click(within(omenCard).getByRole('radio', { name: 'I' }));
    expect(omens.getByTestId('omen-multiplier').getAttribute('data-active')).toBe('true');
    await user.click(omens.getByRole('button', { name: 'Clear all' }));
    expect(omens.queryByRole('button', { name: 'Clear all' })).toBeNull();
    expect(omens.getByTestId('omen-multiplier').getAttribute('data-active')).toBeNull();

    // Codex Discovered only toggle & search clear button.
    cleanup();
    render(<CodexPanel />);
    expect(screen.getAllByText('???').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Discovered only' }));
    expect(screen.queryAllByText('???')).toHaveLength(0);
    const search = screen.getByRole('searchbox', { name: 'Search the Codex' }) as HTMLInputElement;
    await user.type(search, 'vanguard');
    expect(search.value).toBe('vanguard');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search.value).toBe('');

    // Stats Win rate % & outcome filter bar.
    cleanup();
    render(<StatsPanel />);
    expect(screen.getByText('Win rate')).toBeTruthy();
    expect(screen.getByText('33%')).toBeTruthy();
    const filters = within(screen.getByRole('group', { name: 'Filter runs by outcome' }));
    await user.click(filters.getByRole('button', { name: 'Victories' }));
    expect(screen.getByRole('list', { name: 'Past runs, newest first' }).querySelectorAll('button[data-outcome]')).toHaveLength(1);
    expect(screen.getByRole('list', { name: 'Past runs, newest first' }).querySelector('button[data-outcome="victory"]')).toBeTruthy();
    await user.click(filters.getByRole('button', { name: 'Retreats' }));
    expect(screen.getByRole('list', { name: 'Past runs, newest first' }).querySelector('button[data-outcome="retreat"]')).toBeTruthy();
    await user.click(filters.getByRole('button', { name: 'All' }));
    expect(screen.getByRole('list', { name: 'Past runs, newest first' }).querySelectorAll('button[data-outcome]')).toHaveLength(3);
  });

  it('guides new players on Run 1 with the Embark 3-step strip, class blurbs, stat tooltips, Town hint, and Favor gating', async () => {
    const user = userEvent.setup();
    render(<AppShell />);

    // Favor stays hidden on Run 1 when 0.
    const currencies = within(screen.getByRole('banner', { name: 'Top bar' })).getByRole('list', { name: 'Currencies' });
    expect(currencies.textContent).not.toContain('Favor');

    // Run 1 "How a run works" strip appears and dismisses cleanly.
    const guide = screen.getByRole('region', { name: 'How a run works' });
    expect(guide.textContent).toContain('Pick a hero');
    await user.click(within(guide).getByRole('button', { name: 'Dismiss guide' }));
    expect(screen.queryByRole('region', { name: 'How a run works' })).toBeNull();

    // Selecting a class shows its plain-English description blurb and stat tooltips.
    const partyPanel = within(screen.getByTestId('prepare-party'));
    await user.selectOptions(partyPanel.getByRole('combobox', { name: 'Class' }), 'class.vanguard');
    const statsList = partyPanel.getByRole('list', { name: 'Starting stats' });
    const brn = within(statsList).getByText('BRN').closest('[tabindex="0"]') as HTMLElement;
    await user.hover(brn);
    expect((await screen.findByRole('tooltip')).textContent).toContain('Brawn:');
    const hp = within(statsList).getByText('HP').closest('[tabindex="0"]') as HTMLElement;
    await user.hover(hp);
    expect((await screen.findByRole('tooltip')).textContent).toContain('Max Health:');

    // Run 1 Town tab shows earning currency guidance.
    await user.click(screen.getByRole('tab', { name: /^Town/ }));
    expect(screen.getByRole('region', { name: 'Earning Town currency' }).textContent).toContain('Renown');

    // After a completed run, the Run 1 Embark guide and Town empty-state hint are gone.
    cleanup();
    const afterRun = applyRunResult(newProfile(), { ...emptyRunResult('retreat'), deepestDepth: 2 });
    useProfileStore.setState({
      profile: {
        ...afterRun,
        currencies: { ...afterRun.currencies, favor: { 'deity.dawn': 1 } },
      },
    });
    render(<AppShell />);
    expect(within(screen.getByRole('banner', { name: 'Top bar' })).getByRole('list', { name: 'Currencies' }).textContent).toContain('Favor');
    expect(screen.queryByRole('region', { name: 'Earning Town currency' })).toBeNull();
    await user.click(screen.getByRole('tab', { name: /^Embark/ }));
    expect(screen.queryByRole('region', { name: 'How a run works' })).toBeNull();
  });

  it('applies a saved party loadout from Embark, picks classes inline on Builds & Talents, and shows Mastery in class dropdowns', async () => {
    const user = userEvent.setup();
    let profile = newProfile();
    profile = {
      ...profile,
      upgrades: { owned: [UPGRADE_TRAINING_GROUNDS.id, UPGRADE_RETREAT_SIGNALS.id], ranks: {} },
      mastery: { classes: { 'class.vanguard': { xp: masteryXpForLevel(4), runs: 2 } } },
    };
    const saved = savePartyLoadout(profile, {
      name: 'Camp Squad',
      stance: 'tactic.cautious',
      formation: 'tactic.tight',
      slots: [
        {
          kind: 'inline',
          build: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] },
        },
      ],
    });
    useProfileStore.setState({ profile: saved.profile });

    render(<PrepareScreen />);
    const partyPanel = within(screen.getByTestId('prepare-party'));

    // Class dropdown shows Mastery level inline.
    const embarkClass = partyPanel.getByRole('combobox', { name: 'Class' });
    expect(within(embarkClass).getByRole('option', { name: /Vanguard · Mastery 4/ })).toBeTruthy();

    // Quick party loadout selector defaults to the saved loadout and applies it on Embark.
    const loadoutRegion = within(partyPanel.getByRole('region', { name: 'Quick party loadout' }));
    await user.click(loadoutRegion.getByRole('button', { name: 'Apply' }));
    expect(useProfileStore.getState().profile.prepare.choices.party.stance).toBe('tactic.cautious');
    expect(loadoutRegion.getByRole('status').textContent).toContain('Applied "Camp Squad".');

    // On Builds & Talents, Mastery shows in Active slot class dropdown and quick-pick buttons assign a class inline.
    await user.click(screen.getByRole('tab', { name: 'Builds & Talents' }));
    const activeSelect = screen.getByRole('combobox', { name: 'Active slot class' });
    expect(within(activeSelect).getByRole('option', { name: /Vanguard · Mastery 4/ })).toBeTruthy();

    const quickPick = within(screen.getByRole('group', { name: 'Quick-pick class for talents' }));
    await user.click(quickPick.getByRole('button', { name: /Vanguard/ }));
    expect(useProfileStore.getState().profile.prepare.choices.party.slots[0]?.classId).toBe('class.vanguard');
    expect(screen.getByTestId('prepare-talents').textContent).toContain('Points 0 / 4');
  });

  it('saves and applies full squad presets with classes and races, gracefully skipping locked classes', async () => {
    const user = userEvent.setup();
    let profile = newProfile();
    profile = {
      ...profile,
      upgrades: { owned: [UPGRADE_TRAINING_GROUNDS.id, UPGRADE_RETREAT_SIGNALS.id], ranks: {} },
      prepare: {
        ...profile.prepare,
        choices: {
          ...profile.prepare.choices,
          party: {
            stance: 'tactic.cautious',
            slots: [{ classId: 'class.vanguard', raceId: 'race.human' }],
          },
        },
      },
    };
    useProfileStore.setState({ profile });
    render(<PrepareScreen />);

    // Save squad preset from Builds & Talents with "Include classes & races" checked by default.
    await user.click(screen.getByRole('tab', { name: 'Builds & Talents' }));
    const bar = within(screen.getByRole('region', { name: 'Party loadouts' }));
    await user.click(bar.getByRole('button', { name: 'Save as…' }));
    const includeBox = bar.getByRole('checkbox', { name: /Include classes & races/ }) as HTMLInputElement;
    expect(includeBox.checked).toBe(true);
    await user.type(bar.getByRole('textbox', { name: 'Loadout name' }), 'Iron Vanguard{Enter}');
    expect(bar.getByRole('status').textContent).toContain('with squad classes & races');
    expect(useProfileStore.getState().profile.loadouts.party['party_loadout.1']?.roster).toEqual([
      { classId: 'class.vanguard', raceId: 'race.human' },
    ]);

    // Reset slot back to Random on Embark, then apply the saved squad preset in one click.
    await user.click(screen.getByRole('tab', { name: 'Embark' }));
    const partyPanel = within(screen.getByTestId('prepare-party'));
    await user.selectOptions(partyPanel.getByRole('combobox', { name: 'Class' }), '');
    await user.selectOptions(partyPanel.getByRole('combobox', { name: 'Race' }), '');
    expect(useProfileStore.getState().profile.prepare.choices.party.slots[0]).toMatchObject({ classId: null, raceId: null });

    const quick = within(partyPanel.getByRole('region', { name: 'Quick party loadout' }));
    await user.selectOptions(quick.getByRole('combobox', { name: 'Party loadout' }), 'party_loadout.1');
    await user.click(quick.getByRole('button', { name: 'Apply' }));
    expect(useProfileStore.getState().profile.prepare.choices.party.slots[0]).toMatchObject({
      classId: 'class.vanguard',
      raceId: 'race.human',
    });
    expect(useProfileStore.getState().profile.prepare.choices.party.stance).toBe('tactic.cautious');
    expect(quick.getByRole('status').textContent).toContain('Squad classes & races applied.');
  });

  it('resets the hub tabpanel scroll position when switching between Embark, Builds, and Town', async () => {
    const user = userEvent.setup();
    render(<PrepareScreen />);
    const panel = screen.getByRole('tabpanel', { name: 'Embark' });
    panel.scrollTop = 600;
    await user.click(screen.getByRole('tab', { name: /Builds/ }));
    expect(screen.getByRole('tabpanel', { name: /Builds/ }).scrollTop).toBe(0);

    screen.getByRole('tabpanel', { name: /Builds/ }).scrollTop = 418;
    await user.click(screen.getByRole('tab', { name: /Town/ }));
    expect(screen.getByRole('tabpanel', { name: /Town/ }).scrollTop).toBe(0);
  });
});
