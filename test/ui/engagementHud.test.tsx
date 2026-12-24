// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FORMATION, DEFAULT_STANCE, STANCE_CAUTIOUS, STANCE_DELVE, UPGRADE_CAMPAIGN_LEDGERS } from '../../src/content';
import { newProfile } from '../../src/meta';
import { defaultPicks } from '../../src/sim';
import type { Command, SimEvent, SimHost, Snapshot } from '../../src/sim';
import { LogPanel } from '../../src/ui/shell/LogPanel';
import { MapArea } from '../../src/ui/shell/MapArea';
import { TopBar } from '../../src/ui/shell/TopBar';
import { RETREAT_CONFIRM_MIN_MS } from '../../src/ui/shell/TopBarControls';
import { ContributionBreakdown } from '../../src/ui/stats/ContributionBreakdown';
import { StatsPanel } from '../../src/ui/stats/StatsPanel';
import { EMPTY_CONTRIBUTION } from '../../src/ui/stores/runMetrics';
import { useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { bindHost, useSimStore } from '../../src/ui/stores/simStore';
import { LOG_HEIGHT, useUiStore } from '../../src/ui/stores/uiStore';
import { fixtureDomains } from './fixtures';

HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

function makeSnapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  const domains = fixtureDomains();
  return {
    turn: 25,
    seed: 1,
    habitSlots: 1,
    floor: {
      id: 'f1',
      depth: 2,
      width: 5,
      height: 5,
      terrain: new Uint8Array(25),
      visible: new Uint8Array(25),
      features: [],
      actors: [],
      explored: { seen: 13, total: 20, fraction: 0.65 },
    },
    party: [
      {
        id: 1,
        name: 'Mira',
        classId: 'class.vanguard',
        raceId: 'race.human',
        floor: 'f1',
        pos: { x: 1, y: 1 },
        alive: true,
        hp: 24,
        maxHp: 30,
        mp: 5,
        maxMp: 10,
        intent: null,
        tactics: {
          ...defaultPicks('class.vanguard'),
          stance: DEFAULT_STANCE,
          formation: DEFAULT_FORMATION,
          role: 'tactic.tank',
          habits: ['tactic.finisher'],
        },
        abilities: [],
        talents: {},
        possessed: false,
        awaitingInput: false,
      },
      {
        id: 2,
        name: 'Soren',
        classId: 'class.lorekeeper',
        raceId: 'race.human',
        floor: 'f1',
        pos: { x: 2, y: 1 },
        alive: true,
        hp: 18,
        maxHp: 20,
        mp: 12,
        maxMp: 16,
        intent: null,
        tactics: {
          ...defaultPicks('class.lorekeeper'),
          stance: DEFAULT_STANCE,
          formation: DEFAULT_FORMATION,
          role: 'tactic.healer',
          habits: [],
        },
        abilities: [],
        talents: {},
        possessed: false,
        awaitingInput: false,
      },
    ],
    domains,
    ...overrides,
  };
}

function resetStores() {
  useSimStore.getState().reset();
  useProfileStore.setState({ profile: newProfile() });
  useRunStore.setState({ screen: 'run', report: null, summaryOpen: false, pastRun: null });
  useUiStore.setState({
    logHeight: LOG_HEIGHT.default,
    tab: 'tactics',
    selected: null,
    drawerOpen: false,
    mapCamera: 'follow',
    logFilter: 'all',
    logActor: null,
    mapFocus: null,
    autoPause: [],
    autoPauseEnabled: true,
    autoPaused: null,
    targeting: null,
    palette: null,
    helpOpen: false,
    actionNotice: null,
  });
}

beforeEach(() => {
  localStorage.clear();
  resetStores();
});

afterEach(() => {
  cleanup();
  resetStores();
  localStorage.clear();
});

describe('RunStatusPill (ETH-222)', () => {
  it('shows floor explored %, contracts, Omen multiplier, and gold, and hides during targeting', () => {
    const base = makeSnapshot();
    const snap: Snapshot = {
      ...base,
      domains: {
        ...base.domains,
        items: { ...base.domains.items, gold: 140 },
        quests: {
          contracts: [
            { contract: 'contract.recover_relic', current: 0, target: 1, complete: false, reward: { renown: 80 } },
          ],
        },
        stats: {
          ...base.domains.stats,
          rewardMultiplier: 1.35,
          runModifiers: [
            {
              key: 'omen.gloom',
              source: { id: 'omen.gloom', label: 'Gloom I' },
              scope: 'party',
              potency: 1,
              rewardBonus: 0.35,
              text: 'Gloom I: -1 sight (+35% rewards).',
            },
          ],
        },
      },
    };
    useSimStore.getState().receiveSnapshot(snap);
    render(<MapArea />);

    const status = screen.getByRole('region', { name: 'Run status' });
    expect(status.textContent).toContain('Map 65%');
    expect(status.textContent).toContain('Recover the relic');
    expect(status.textContent).toContain('×1.35');
    expect(status.textContent).toContain('140g');

    // Leaving state surfaces Returning chip and completed contract shows Head out.
    act(() => {
      useSimStore.getState().receiveSnapshot({
        ...snap,
        domains: {
          ...snap.domains,
          run: { ...snap.domains.run, leaving: true },
          quests: {
            contracts: [
              { contract: 'contract.recover_relic', current: 1, target: 1, complete: true, reward: { renown: 80 } },
            ],
          },
        },
      });
    });
    expect(status.textContent).toContain('Returning');
    expect(status.textContent).toContain('✓ Recover the relic');

    // Hides automatically while TargetingHud is active.
    act(() => {
      useUiStore.getState().startTargeting({
        actor: 1,
        floor: 'f1',
        source: { kind: 'cast', abilityId: 'ability.shield_bash' },
        mode: 'enemy',
        range: 1,
        radius: 0,
        cursor: { x: 1, y: 1 },
      });
    });
    expect(screen.queryByRole('region', { name: 'Run status' })).toBeNull();
  });
});

describe('TopBarControls (ETH-222)', () => {
  it('locks unowned stances, sends setTactics, requires 2-click confirm for retreat, and toggles auto-pause', async () => {
    const user = userEvent.setup();
    const sent: Command[] = [];
    const mockHost: SimHost = {
      start: () => undefined,
      setSpeed: () => undefined,
      send: (cmd) => sent.push(cmd),
      setView: () => undefined,
      onSnapshot: () => () => undefined,
      onEvents: () => () => undefined,
      onError: () => () => undefined,
      onRunEnded: () => () => undefined,
      dispose: () => undefined,
    };
    const unbind = bindHost(mockHost);
    useSimStore.getState().receiveSnapshot(makeSnapshot());

    render(<TopBar narrow={false} drawerOpen={false} drawerId="drawer" onToggleDrawer={() => undefined} />);

    // Quick Stance respects Library locks: Cautious is locked until Library upgrade is owned.
    const stanceSelect = screen.getByRole('combobox', { name: 'Party stance' }) as HTMLSelectElement;
    const cautiousOption = within(stanceSelect).getByRole('option', { name: /Cautious/ }) as HTMLOptionElement;
    expect(cautiousOption.disabled).toBe(true);

    // Unlock Delve by owning its Library node (Campaign Ledgers).
    act(() => {
      useProfileStore.setState((s) => ({
        profile: { ...s.profile, upgrades: { ...s.profile.upgrades, owned: [UPGRADE_CAMPAIGN_LEDGERS.id] } },
      }));
    });
    const delveOption = within(stanceSelect).getByRole('option', { name: STANCE_DELVE.name }) as HTMLOptionElement;
    expect(delveOption.disabled).toBe(false);
    expect((within(stanceSelect).getByRole('option', { name: new RegExp(STANCE_CAUTIOUS.name) }) as HTMLOptionElement).disabled).toBe(true);

    await user.selectOptions(stanceSelect, STANCE_DELVE.id);
    expect(sent).toContainEqual({ type: 'setTactics', stance: STANCE_DELVE.id });

    // Emergency Retreat: 1st click arms, defaultPrevented Escape does not disarm, unhandled Escape cancels,
    // rapid double-click within RETREAT_CONFIRM_MIN_MS is ignored, delayed 2nd click sends { type: 'retreat' }.
    let nowMs = 1000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    try {
      const retreatBtn = screen.getByRole('button', { name: 'Retreat from dungeon' });
      await user.click(retreatBtn);
      expect(sent.some((c) => c.type === 'retreat')).toBe(false);
      expect(screen.getByRole('button', { name: 'Confirm retreat from dungeon' })).toBeTruthy();

      const handledEsc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
      handledEsc.preventDefault();
      window.dispatchEvent(handledEsc);
      expect(screen.getByRole('button', { name: 'Confirm retreat from dungeon' })).toBeTruthy();

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.getByRole('button', { name: 'Retreat from dungeon' })).toBeTruthy();

      await user.click(screen.getByRole('button', { name: 'Retreat from dungeon' }));
      nowMs += 100;
      await user.click(screen.getByRole('button', { name: 'Confirm retreat from dungeon' }));
      expect(sent.some((c) => c.type === 'retreat')).toBe(false);
      expect(screen.getByRole('button', { name: 'Confirm retreat from dungeon' })).toBeTruthy();

      nowMs += RETREAT_CONFIRM_MIN_MS;
      await user.click(screen.getByRole('button', { name: 'Confirm retreat from dungeon' }));
      expect(sent).toContainEqual({ type: 'retreat' });
    } finally {
      nowSpy.mockRestore();
    }

    // Once leaving, button shows disabled Heading out with accessible disabledReason.
    const cur = useSimStore.getState().snapshot as Snapshot;
    act(() => {
      useSimStore.getState().receiveSnapshot({
        ...cur,
        domains: { ...cur.domains, run: { ...cur.domains.run, leaving: true } },
      });
    });
    const headingOut = screen.getByRole('button', { name: /Heading out/ }) as HTMLButtonElement;
    expect(headingOut.disabled).toBe(true);
    expect(headingOut.getAttribute('aria-describedby')).toBeTruthy();

    // Quick Auto-Pause popover toggles highlight triggers and closes on Escape.
    const autoTrigger = screen.getByRole('button', { name: /Auto-pause triggers/ });
    await user.click(autoTrigger);
    const popover = screen.getByRole('dialog', { name: 'Auto-pause triggers' });
    const firstCheckbox = within(popover).getAllByRole('checkbox')[1] as HTMLInputElement;
    await user.click(firstCheckbox);
    expect(useUiStore.getState().autoPause.length).toBe(1);
    expect(screen.getByRole('button', { name: /Auto-pause triggers \(1 active\)/ })).toBeTruthy();

    // The master switch turns it off without losing the kind, and the trigger says so in text.
    await user.click(within(popover).getByRole('checkbox', { name: 'Auto-pause' }));
    expect(useUiStore.getState().autoPauseEnabled).toBe(false);
    expect(useUiStore.getState().autoPause.length).toBe(1);
    expect(screen.getByRole('button', { name: 'Auto-pause off' })).toBeTruthy();
    await user.click(within(popover).getByRole('checkbox', { name: 'Auto-pause' }));
    expect(screen.getByRole('button', { name: /Auto-pause triggers \(1 active\)/ })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Auto-pause triggers' })).toBeNull();

    unbind();
  });
});

describe('LogPanel filters, adventurer filter, and Jump to latest (ETH-222)', () => {
  it('filters by category while keeping repeat folding, filters by adventurer, and jumps to latest', async () => {
    const user = userEvent.setup();
    useSimStore.getState().receiveSnapshot(makeSnapshot());
    const events: SimEvent[] = [
      {
        type: 'ruleFired',
        turn: 1,
        actor: 1,
        rule: { set: 'baseline', index: 2 },
        condition: 'always',
        action: 'explore',
        detail: 'Explore',
      },
      {
        type: 'ruleFired',
        turn: 2,
        actor: 1,
        rule: { set: 'baseline', index: 2 },
        condition: 'always',
        action: 'explore',
        detail: 'Explore',
      },
      {
        type: 'attacked',
        turn: 3,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 99,
        targetDef: 'monster.gloam_rat',
        damage: 5,
        hp: 4,
        maxHp: 9,
        floor: 'f1',
        pos: { x: 2, y: 1 },
      },
      {
        type: 'goldPickedUp',
        turn: 4,
        actor: 2,
        item: 'item.gold',
        amount: 25,
        floor: 'f1',
        pos: { x: 2, y: 2 },
      },
      {
        type: 'doorOpened',
        turn: 5,
        actor: 2,
        door: 50,
        pos: { x: 3, y: 2 },
      },
    ];
    useSimStore.getState().receiveEvents(events);

    render(<LogPanel />);
    const log = screen.getByRole('region', { name: 'Log' });
    const list = within(log).getByRole('list', { name: 'Event log' });
    // All leaves out the routine decision (ETH-396).
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);

    // AI filter preserves ×2 repeat folding.
    await user.click(within(log).getByRole('button', { name: /AI/ }));
    const aiItems = within(log).getAllByRole('listitem');
    expect(aiItems).toHaveLength(1);
    expect(aiItems[0]?.textContent).toContain('×2');

    await user.click(within(log).getByRole('button', { name: /Combat/ }));
    expect(within(log).getAllByRole('listitem')).toHaveLength(1);
    expect(log.textContent).toContain('hits');

    await user.click(within(log).getByRole('button', { name: /Loot/ }));
    expect(within(log).getAllByRole('listitem')).toHaveLength(1);
    expect(log.textContent).toContain('25');

    await user.click(within(log).getByRole('button', { name: /Discovery/ }));
    expect(within(log).getAllByRole('listitem')).toHaveLength(1);
    expect(log.textContent).toContain('door');

    // Filter to Soren under All.
    await user.click(within(log).getByRole('button', { name: 'All' }));
    const actorSelect = within(log).getByRole('combobox', { name: 'Filter log by adventurer' });
    await user.selectOptions(actorSelect, '2');
    expect(within(log).getAllByRole('listitem')).toHaveLength(2);
    expect(log.textContent).not.toContain('Mira:');

    // Reset actor filter and test Jump to latest button when scrolled up.
    await user.selectOptions(actorSelect, '');
    const scroller = within(log).getByRole('list', { name: 'Event log' });
    Object.defineProperty(scroller, 'scrollHeight', { value: 500, configurable: true });
    Object.defineProperty(scroller, 'clientHeight', { value: 100, configurable: true });
    Object.defineProperty(scroller, 'scrollTop', { value: 120, writable: true, configurable: true });
    fireEvent.scroll(scroller);

    const jumpBtn = within(log).getByRole('button', { name: 'Jump to latest log entries' });
    await user.click(jumpBtn);
    expect(scroller.scrollTop).toBe(500);
    expect(within(log).queryByRole('button', { name: 'Jump to latest log entries' })).toBeNull();

    // Unchanged party names across snapshot updates keep rendered log lines intact.
    const firstItemBefore = within(log).getAllByRole('listitem')[0];
    act(() => {
      useSimStore.getState().receiveSnapshot(makeSnapshot({ turn: 26 }));
    });
    expect(within(log).getAllByRole('listitem')[0]).toBe(firstItemBefore);
  });
});

describe('ThisRunStats & Tactics Audit (ETH-222)', () => {
  it('separates empty contributions from Ward and ranks statuses by amount, then ID', () => {
    const { rerender } = render(<ContributionBreakdown value={EMPTY_CONTRIBUTION} />);
    expect(getComputedStyle(screen.getByText('No damage, healing or kills yet.')).display).toBe('block');
    rerender(<ContributionBreakdown value={{
      ...EMPTY_CONTRIBUTION,
      damageDealt: 13,
      damageSources: { status: { damage: 13, kills: 0 } },
      damageStatuses: {
        'status.burning': { damage: 3, kills: 0 },
        'status.bleeding': { damage: 3, kills: 0 },
        'status.poisoned': { damage: 7, kills: 0 },
      },
      healingDone: 10,
      healingSources: { status: 10 },
      healingStatuses: { 'status.regenerating': 2, 'status.renewing': 8 },
    }} />);
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual([
      'Damage over time', 'Poisoned', 'Bleeding', 'Burning', 'Healing over time', 'Renewing', 'Regenerating',
    ]);
  });

  it('shows compact metrics and opens the breakdown on keyboard focus and hover', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<StatsPanel />);
    expect(screen.queryByRole('heading', { name: 'This Run' })).toBeNull();
    unmount();

    const snap = makeSnapshot({ turn: 50 });
    snap.domains.items.gold = 60;
    snap.domains.run.atRisk = { renown: 100, trophies: 20 };
    useSimStore.getState().receiveSnapshot(snap);
    useSimStore.getState().receiveEvents([
      {
        type: 'ruleFired',
        turn: 1,
        actor: 1,
        rule: { set: 'own', index: 0, option: 'tactic.tank' },
        condition: 'always',
        action: 'guard',
        detail: 'Guarding',
      },
      {
        type: 'attacked',
        turn: 2,
        actor: 1,
        actorDef: 'actor.adventurer',
        target: 10,
        targetDef: 'monster.gloam_rat',
        damage: 410,
        hp: 0,
        maxHp: 410,
        floor: 'f1',
        pos: { x: 2, y: 1 },
      },
      {
        type: 'killed',
        turn: 2,
        killer: 1,
        killerDef: 'actor.adventurer',
        byParty: true,
        victim: 10,
        victimDef: 'monster.gloam_rat',
        threat: 3,
        floor: 'f1',
        pos: { x: 2, y: 1 },
      },
      { type: 'moved', turn: 3, actor: 1, from: { x: 1, y: 1 }, to: { x: 2, y: 1 } },
      { type: 'damaged', turn: 3, actor: 11, amount: 4, source: 'status.poisoned', status: { id: 'status.poisoned' } },
      { type: 'damaged', turn: 3, actor: 11, amount: 2170, source: 'ability.kindle', origin: { kind: 'ability', actor: 1 } },
      { type: 'damaged', turn: 3, actor: 11, amount: 2240, source: 'status.burning', status: { id: 'status.burning', by: { id: 1, def: 'actor.adventurer' } } },
    ]);

    render(<StatsPanel />);
    expect(screen.getByRole('heading', { name: 'This Run' })).toBeTruthy();
    const miraCard = screen.getByRole('article', { name: 'Mira run stats' });
    const unattributed = screen.getByText(/Unattributed · 4 dmg/);
    expect(unattributed).toBeTruthy();
    expect(within(miraCard).queryByText('Burning')).toBeNull();
    act(() => miraCard.focus());
    const memberTooltip = await screen.findByRole('tooltip');
    expect(memberTooltip.textContent).toContain('Damage 4,820');
    expect(within(memberTooltip).getByText('Burning')).toBeTruthy();
    expect(within(memberTooltip).getAllByText('2,240 (46.5%)')).toHaveLength(2);
    expect(within(memberTooltip).queryByText('Equipment effects')).toBeNull();
    act(() => miraCard.blur());
    await user.hover(unattributed);
    expect(within(await screen.findByRole('tooltip')).getByText('Poisoned')).toBeTruthy();

    const audit = screen.getByLabelText('Tactics audit');
    expect(audit.textContent).toContain('Tank ×1');
    expect(audit.textContent).toContain('0 triggers so far:');
    expect(audit.textContent).toContain('Finisher');
    expect(audit.textContent).toContain('Healer');
  });
});


