// @vitest-environment jsdom
/**
 * In-dungeon UX pass (ETH-384): single-turn stepping (+1), collapsible SidePanel & Log ticker
 * with inline auto-pause Resume, compact multi-hero Party cards with SlotBadge colors, desktop
 * PossessedStrip, and RunSummary KPI strip + pinned footer.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyRunResult, newProfile } from '../../src/meta';
import { createRun, emptyRunResult, getEntity, InlineHost, PacedRunner, snapshot } from '../../src/sim';
import type { ActorEntity, RunConfig, Unsubscribe } from '../../src/sim';
import { AppShell } from '../../src/ui/shell/AppShell';
import { LogPanel } from '../../src/ui/shell/LogPanel';
import { PartyColumn } from '../../src/ui/shell/PartyColumn';
import { RunSummary } from '../../src/ui/shell/RunSummary';
import { StatsPanel } from '../../src/ui/stats/StatsPanel';
import { resetProfileStore, useProfileStore } from '../../src/ui/stores/profileStore';
import { bindHost, DEFAULT_SPEED, useSimStore } from '../../src/ui/stores/simStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { LOG_HEIGHT, useUiStore } from '../../src/ui/stores/uiStore';

HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

const TWO_HEROES: RunConfig = {
  party: [
    { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
    { name: 'Oren', classId: 'class.lorekeeper', raceId: 'race.human' },
  ],
  depth: 2,
  floorText: ['#####', '#@.@#', '#####'],
  monsters: false,
};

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
  useSimStore.getState().reset();
  useSimStore.setState({ speed: DEFAULT_SPEED, resumeSpeed: DEFAULT_SPEED });
  useRunStore.setState({ screen: 'run', report: null, summaryOpen: false, startError: null, pastRun: null });
  useUiStore.setState({
    logHeight: LOG_HEIGHT.default,
    logCollapsed: false,
    sidePanelCollapsed: false,
    tab: 'tactics',
    selected: null,
    drawerOpen: false,
    autoPaused: null,
    targeting: null,
    palette: null,
  });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete (window as Partial<Window>).matchMedia;
});

describe('In-dungeon UX pass (ETH-384)', () => {
  it('pauses and advances 1 turn with the +1 step button and PacedRunner.stepOnce', async () => {
    const user = userEvent.setup();
    const host = new InlineHost();
    const unbind: Unsubscribe = bindHost(host);
    host.start(TWO_HEROES, 7);
    const startTurn = host.turn;

    render(<AppShell />);
    await user.click(screen.getByRole('button', { name: 'Step 1 turn' }));
    expect(useSimStore.getState().speed).toBe(0);
    expect(host.turn).toBe(startTurn + 1);
    unbind();
    host.dispose();

    const updates: number[] = [];
    let clock = 0;
    const runner = new PacedRunner((u) => updates.push(u.snapshot.turn), () => clock);
    runner.start(TWO_HEROES, 7);
    runner.setSpeed(4);
    clock = 10;
    runner.stepOnce();
    expect(runner.speed).toBe(0);
    expect(updates[updates.length - 1]).toBe((updates[0] ?? 0) + 1);
  });

  it('collapses and restores the wide SidePanel to give the map more room', async () => {
    const user = userEvent.setup();
    const host = new InlineHost();
    const unbind = bindHost(host);
    host.start(TWO_HEROES, 7);

    render(<AppShell />);
    expect(screen.getByRole('region', { name: 'Side panel' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Collapse side panel' }));
    expect(screen.queryByRole('region', { name: 'Side panel' })).toBeNull();
    expect(screen.getByRole('main').getAttribute('data-side-collapsed')).toBe('true');
    expect(useUiStore.getState().sidePanelCollapsed).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Show side panel' }));
    expect(screen.getByRole('region', { name: 'Side panel' })).toBeTruthy();
    expect(screen.getByRole('main').getAttribute('data-side-collapsed')).toBeNull();
    unbind();
    host.dispose();
  });

  it('collapses the LogPanel to a single-line ticker and resumes from auto-pause inline', async () => {
    const user = userEvent.setup();
    useSimStore.setState({ speed: 0, resumeSpeed: 2 });
    useUiStore.setState({ autoPaused: 'Low HP' });
    useSimStore.getState().receiveEvents([
      { type: 'doorOpened', turn: 1, actor: 1, door: 9, pos: { x: 2, y: 0 } },
    ]);

    render(<LogPanel />);
    const resume = screen.getByRole('button', { name: 'Resume' });
    await user.click(resume);
    expect(useSimStore.getState().speed).toBe(2);

    await user.click(screen.getByRole('button', { name: 'Collapse log' }));
    expect(screen.getByRole('list', { name: 'Latest log entry' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Event log' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Log filter' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Expand log' }));
    expect(screen.getByRole('list', { name: 'Event log' })).toBeTruthy();
  });

  it('expands only the first hero by default (or the selected hero) in multi-hero PartyColumn with swatch badges', async () => {
    const user = userEvent.setup();
    const state = createRun(TWO_HEROES, 7);
    useSimStore.getState().receiveSnapshot(snapshot(state));

    render(<PartyColumn compact={false} />);
    const party = screen.getByRole('region', { name: 'Party' });
    const items = within(party).getAllByRole('listitem');
    const cards = items.filter((li) => li.parentElement?.tagName === 'OL');
    expect(cards).toHaveLength(2);
    expect(within(cards[0] as HTMLElement).getByRole('list', { name: 'Attributes' })).toBeTruthy();
    expect(within(cards[1] as HTMLElement).queryByRole('list', { name: 'Attributes' })).toBeNull();
    expect(within(cards[1] as HTMLElement).getByRole('button', { name: /Details/ })).toBeTruthy();
    expect(party.querySelectorAll('span[data-slot][style*="--party-color"]').length).toBe(2);

    await user.click(within(cards[1] as HTMLElement).getByRole('button', { name: 'Oren' }));
    expect(within(cards[0] as HTMLElement).queryByRole('list', { name: 'Attributes' })).toBeNull();
    expect(within(cards[1] as HTMLElement).getByRole('list', { name: 'Attributes' })).toBeTruthy();
  });

  it('renders PossessedStrip on wide desktop layouts when a hero is possessed', () => {
    const state = createRun(TWO_HEROES, 7);
    const mira = getEntity(state, state.party[0] as number) as ActorEntity;
    mira.ai = { ...(mira.ai as NonNullable<ActorEntity['ai']>), possessed: true };
    useSimStore.getState().receiveSnapshot(snapshot(state));

    render(<AppShell />);
    const strip = screen.getByRole('region', { name: 'Possessed actions' });
    expect(strip.getAttribute('data-layout')).toBe('wide');
    expect(within(strip).getByRole('button', { name: 'Wait' })).toBeTruthy();
    expect(within(strip).getByRole('button', { name: 'Release' })).toBeTruthy();
  });

  it('renders RunSummary with a top KPI receipt strip and pinned footer actions', () => {
    render(<RunSummary />);
    act(() =>
      useRunStore.getState().runEnded({
        result: {
          ...emptyRunResult('victory'),
          turns: 120,
          deepestDepth: 5,
          atRisk: { renown: 450, trophies: 20 },
        },
        end: { outcome: 'victory', turn: 120, cause: 'Contract complete.', depth: 5 },
      }),
    );

    const receipt = screen.getByLabelText('Run receipt');
    expect(receipt.textContent).toContain('Floor 5');
    expect(receipt.textContent).toContain('120 turns');
    expect(receipt.textContent).toContain('+450 Renown');
    expect(receipt.textContent).toContain('+20 Trophies');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  it('shows an always-present color-coded Status line with scaled effect tooltips and apply flash', async () => {
    const user = userEvent.setup();
    const state = createRun(TWO_HEROES, 7);
    const snap = snapshot(state);
    const miraId = state.party[0] as number;
    const orenId = state.party[1] as number;
    useSimStore.getState().receiveSnapshot(snap);

    render(<PartyColumn compact={false} />);
    const party = screen.getByRole('region', { name: 'Party' });
    // Clear heroes still show the Statuses row ("None") without emitting an empty Statuses list.
    expect(within(party).queryAllByText('None')).toHaveLength(2);
    expect(within(party).queryByRole('list', { name: 'Statuses' })).toBeNull();

    const miraStats = snap.domains.stats.members[miraId];
    if (miraStats === undefined) throw new Error('missing mira stats');
    const nextSnap = {
      ...snap,
      domains: {
        ...snap.domains,
        stats: {
          ...snap.domains.stats,
          members: {
            ...snap.domains.stats.members,
            [miraId]: {
              ...miraStats,
              statuses: [
                { status: 'status.poisoned', remaining: 4, potency: 2 },
                { status: 'status.hasted', remaining: 3, potency: 1 },
              ],
            },
            [orenId]: miraStats,
          },
        },
      },
    };

    act(() => {
      useSimStore.getState().receiveEvents([
        { type: 'statusApplied', turn: 1, actor: miraId, status: 'status.poisoned', turns: 4, potency: 2, mode: 'new' },
      ]);
      useSimStore.getState().receiveSnapshot(nextSnap);
    });

    const list = within(party).getByRole('list', { name: 'Statuses' });
    const poisonedChip = within(list).getByText(/Poisoned/).closest('[data-harmful]') as HTMLElement;
    expect(poisonedChip.getAttribute('style')).toContain('--swatch');
    expect(poisonedChip.getAttribute('data-flash')).toBe('true');

    await user.hover(poisonedChip);
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Deals 2 damage each turn');

    const hastedChip = within(list).getByText(/Hasted/);
    await user.hover(hastedChip);
    expect((await screen.findByRole('tooltip')).textContent).toContain('Speed ×1.5');
  });

  it('binds ., \\, and L shortcuts to step 1 turn, toggle the side panel, and toggle the log with aria-keyshortcuts hints', () => {
    const host = new InlineHost();
    const unbind = bindHost(host);
    host.start(TWO_HEROES, 7);
    const startTurn = host.turn;

    render(<AppShell />);
    expect(screen.getByRole('button', { name: 'Step 1 turn' }).getAttribute('aria-keyshortcuts')).toBe('.');
    expect(screen.getByRole('button', { name: 'Collapse side panel' }).getAttribute('aria-keyshortcuts')).toBe('\\');
    expect(screen.getByRole('button', { name: 'Collapse log' }).getAttribute('aria-keyshortcuts')).toBe('L');

    act(() => void fireEvent.keyDown(window, { code: 'Period', key: '.' }));
    expect(useSimStore.getState().speed).toBe(0);
    expect(host.turn).toBe(startTurn + 1);
    act(() => void fireEvent.keyDown(window, { code: 'Period', key: '.', repeat: true }));
    expect(host.turn).toBe(startTurn + 2);

    act(() => void fireEvent.keyDown(window, { code: 'Backslash', key: '\\' }));
    expect(useUiStore.getState().sidePanelCollapsed).toBe(true);
    expect(screen.getByRole('button', { name: 'Show side panel' }).getAttribute('aria-keyshortcuts')).toBe('\\');
    act(() => void fireEvent.keyDown(window, { code: 'Backslash', key: '\\' }));
    expect(useUiStore.getState().sidePanelCollapsed).toBe(false);

    act(() => void fireEvent.keyDown(window, { code: 'KeyL', key: 'l' }));
    expect(useUiStore.getState().logCollapsed).toBe(true);
    act(() => void fireEvent.keyDown(window, { code: 'KeyL', key: 'l' }));
    expect(useUiStore.getState().logCollapsed).toBe(false);

    unbind();
    host.dispose();
  });

  it('toggles the Map legend popover (and closes on Escape) and shows dismissible First run tips only on Run 1', async () => {
    const user = userEvent.setup();
    const host = new InlineHost();
    const unbind = bindHost(host);
    host.start(TWO_HEROES, 7);

    render(<AppShell />);
    const map = within(screen.getByRole('region', { name: 'Dungeon map' }));

    // Legend toggle opens popover and Escape closes it.
    expect(map.queryByRole('region', { name: 'Map legend' })).toBeNull();
    await user.click(map.getByRole('button', { name: 'Legend' }));
    const legend = map.getByRole('region', { name: 'Map legend' });
    expect(legend.textContent).toContain('Your party');
    expect(legend.textContent).toContain('Stairs down');
    act(() => void fireEvent.keyDown(window, { key: 'Escape' }));
    expect(map.queryByRole('region', { name: 'Map legend' })).toBeNull();

    // First run tips sit in their own flow strip above the map viewport (never overlaying the canvas) and dismiss cleanly.
    const mapSection = screen.getByRole('region', { name: 'Dungeon map' });
    const viewport = mapSection.querySelector('[data-slot="map-viewport"]') as HTMLElement;
    const tips = map.getByRole('region', { name: 'First run tips' });
    expect(tips.textContent).toContain('Your party explores on its own');
    expect(viewport.contains(tips)).toBe(false);
    await user.click(within(tips).getByRole('button', { name: 'Dismiss first run tips' }));
    expect(map.queryByRole('region', { name: 'First run tips' })).toBeNull();

    // Hidden after the player has completed at least one run.
    cleanup();
    const afterRun = applyRunResult(newProfile(), { ...emptyRunResult('retreat'), deepestDepth: 2 });
    useProfileStore.setState({ profile: afterRun });
    render(<AppShell />);
    expect(within(screen.getByRole('region', { name: 'Dungeon map' })).queryByRole('region', { name: 'First run tips' })).toBeNull();
    unbind();
    host.dispose();
  });

  it('shows the next-step readiness hint on live RunSummary and hides it on past runs', () => {
    const base = newProfile();
    useProfileStore.setState({
      profile: {
        ...base,
        currencies: { ...base.currencies, renown: 500 },
      },
    });
    render(<RunSummary />);
    act(() =>
      useRunStore.getState().runEnded({
        result: { ...emptyRunResult('victory'), turns: 40, deepestDepth: 3, atRisk: { renown: 100 } },
        end: { outcome: 'victory', turn: 40, cause: 'Contract complete.', depth: 3 },
      }),
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/upgrades? ready in Town — click Continue to spend them\./);

    cleanup();
    const afterRun = applyRunResult(useProfileStore.getState().profile, { ...emptyRunResult('victory'), turns: 40, deepestDepth: 3 });
    useRunStore.setState({ summaryOpen: false, pastRun: afterRun.history.recent[0] ?? null });
    render(<RunSummary />);
    expect(screen.getByRole('dialog').textContent).not.toContain('click Continue to spend them.');
  });

  it('shows Hero 1 Equipped gear with quality tiers immediately and keeps stable details above gear and pack', async () => {
    const user = userEvent.setup();
    const state = createRun(TWO_HEROES, 7);
    const snap = snapshot(state);
    const miraId = state.party[0] as number;
    const miraPack = snap.domains.items.members[miraId];
    if (miraPack === undefined) throw new Error('missing mira pack');
    snap.domains.items.members[miraId] = {
      ...miraPack,
      equipped: [
        { def: 'item.oak_cudgel', name: '+2 Keen Oak cudgel', weight: 3, value: 40, slot: 'mainHand', quality: 'rare' },
        { def: 'item.round_shield', name: 'Round shield', weight: 4, value: 5, slot: 'offHand', quality: 'common' },
      ],
    };
    useSimStore.getState().receiveSnapshot(snap);

    render(<PartyColumn compact={false} />);
    const party = screen.getByRole('region', { name: 'Party' });
    const equipped = within(party).getByRole('region', { name: 'Equipped gear' });
    const rareRow = within(equipped).getByText('+2 Keen Oak cudgel').closest('[data-quality="rare"]');
    expect(rareRow).toBeTruthy();

    await user.hover(within(equipped).getByText('+2 Keen Oak cudgel'));
    expect((await screen.findByRole('tooltip')).textContent).toContain('Quality: Rare.');

    // Stable core (Attributes, Combat stats, Abilities, Intent) stays ordered before Equipped gear.
    const attrs = within(party).getByRole('list', { name: 'Attributes' });
    expect(Boolean(attrs.compareDocumentPosition(equipped) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it('renders graphical Descent progress, Combat overview comparison tabs, and Renown floor bars in RunSummary', async () => {
    const user = userEvent.setup();
    const metrics = {
      partyIds: [1, 2],
      totalKills: 3,
      totalDamageDealt: 120,
      totalHealingDone: 25,
      lethalByVictim: new Map(),
      unattributed: {
        damageDealt: 0,
        healingDone: 0,
        kills: 0,
        damageSources: {},
        healingSources: {},
        damageStatuses: {},
        healingStatuses: {},
      },
      byActor: {
        1: {
          damageDealt: 85,
          healingDone: 5,
          kills: 2,
          wardMitigated: 12,
          hitsGuarded: 1,
          controlLanded: 1,
          debuffsLanded: 1,
          damageTaken: 30,
          abilityCasts: { 'ability.shield_bash': 3 },
          damageSources: { attack: { damage: 50, kills: 1 }, ability: { damage: 35, kills: 1 } },
          healingSources: { passive: 5 },
          damageStatuses: {},
          healingStatuses: {},
        },
        2: {
          damageDealt: 35,
          healingDone: 20,
          kills: 1,
          wardMitigated: 0,
          hitsGuarded: 0,
          controlLanded: 0,
          debuffsLanded: 2,
          damageTaken: 10,
          abilityCasts: { 'ability.mend': 4 },
          damageSources: { status: { damage: 35, kills: 1 } },
          healingSources: { direct: 20 },
          damageStatuses: {},
          healingStatuses: {},
        },
      },
    };
    render(<RunSummary />);
    act(() =>
      useRunStore.getState().runEnded(
        {
          result: {
            ...emptyRunResult('victory'),
            turns: 120,
            deepestDepth: 4,
            atRisk: { renown: 450, trophies: 20 },
            extras: {
              'run.party': [
                { actor: 1, name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
                { actor: 2, name: 'Oren', classId: 'class.lorekeeper', raceId: 'race.human' },
              ],
              'track.deaths': { fallen: [{ actor: 2, name: 'Oren', depth: 3, turn: 90, killer: null, how: 'fell' }] },
            },
          },
          end: { outcome: 'victory', turn: 120, cause: 'Contract complete.', depth: 4 },
        },
        metrics,
      ),
    );

    const dialog = screen.getByRole('dialog');
    const descent = within(dialog).getByRole('region', { name: 'Descent progress' });
    expect(descent.textContent).toContain('F4');
    expect(descent.textContent).toContain('Oren');

    const combat = within(dialog).getByRole('region', { name: 'Combat overview' });
    expect(combat.textContent).toContain('Damage dealt');
    expect(within(combat).getByLabelText('Party leaders').textContent).toContain('Top Dmg:Mira');
    expect(combat.textContent).toContain('Damage share');
    expect(within(combat).getByRole('table', { name: 'Party metric comparison' })).toBeTruthy();

    const tablist = within(combat).getByRole('tablist', { name: 'Compare party metrics' });
    await user.click(within(tablist).getByRole('tab', { name: 'Damage' }));
    expect(combat.textContent).toContain('Damage by source');
    expect(combat.textContent).toContain('Party damage share');

    await user.click(within(tablist).getByRole('tab', { name: 'Support' }));
    expect(combat.textContent).toContain('Healing & ward mitigation');
    expect(combat.textContent).toContain('1 guarded');

    await user.click(within(tablist).getByRole('tab', { name: 'Survival' }));
    expect(combat.textContent).toContain('Survivability');
    expect(combat.textContent).toContain('✝ F3');
    expect(combat.textContent).toContain('Survived');

    await user.click(within(tablist).getByRole('tab', { name: 'Control & Skills' }));
    expect(combat.textContent).toContain('Kills, control & debuffs');
    expect(combat.textContent).toContain('×3');
    expect(combat.textContent).toContain('×4');

    expect(within(dialog).getByLabelText('Currency banked versus lost')).toBeTruthy();
    expect(within(dialog).getByRole('list', { name: 'Renown per floor' }).querySelectorAll('span[class*="floorBarFill"]').length).toBeGreaterThan(0);
  });

  it('renders compact Party comparison in ThisRunStats and switches between metrics', async () => {
    const user = userEvent.setup();
    const state = createRun(TWO_HEROES, 7);
    const snap = snapshot(state);
    const miraId = state.party[0] as number;
    const orenId = state.party[1] as number;
    useSimStore.getState().receiveSnapshot(snap);
    useSimStore.getState().receiveEvents([
      {
        type: 'attacked',
        turn: 1,
        actor: miraId,
        actorDef: 'actor.adventurer',
        target: 99,
        targetDef: 'monster.gloam_rat',
        damage: 40,
        hp: 0,
        maxHp: 40,
        floor: 'f1',
        pos: { x: 1, y: 1 },
      },
      {
        type: 'killed',
        turn: 1,
        killer: miraId,
        killerDef: 'actor.adventurer',
        byParty: true,
        victim: 99,
        victimDef: 'monster.gloam_rat',
        threat: 2,
        floor: 'f1',
        pos: { x: 1, y: 1 },
      },
      {
        type: 'healed',
        turn: 2,
        actor: miraId,
        amount: 15,
        source: 'ability.mend',
        origin: { kind: 'ability', actor: orenId },
      },
      {
        type: 'shieldAbsorbed',
        turn: 2,
        actor: miraId,
        status: 'status.warded',
        amount: 10,
        remaining: 0,
        source: 'monster.gloam_rat',
      },
      {
        type: 'attacked',
        turn: 2,
        actor: 99,
        actorDef: 'monster.gloam_rat',
        target: miraId,
        targetDef: 'actor.adventurer',
        damage: 12,
        hp: 10,
        maxHp: 22,
        floor: 'f1',
        pos: { x: 1, y: 1 },
      },
    ]);

    render(<StatsPanel />);
    const compare = screen.getByRole('region', { name: 'Party comparison' });
    const tablist = within(compare).getByRole('tablist', { name: 'Compare party metric' });
    expect(compare.textContent).toContain('40');
    expect(compare.textContent).toContain('(100%)');

    await user.click(within(tablist).getByRole('tab', { name: 'Heal' }));
    expect(compare.textContent).toContain('15');

    await user.click(within(tablist).getByRole('tab', { name: 'Taken' }));
    expect(compare.textContent).toContain('12');

    await user.click(within(tablist).getByRole('tab', { name: 'Ward' }));
    expect(compare.textContent).toContain('10');

    await user.click(within(tablist).getByRole('tab', { name: 'Kills' }));
    expect(compare.textContent).toContain('1');

    await user.click(within(tablist).getByRole('tab', { name: 'Ctrl' }));
    expect(compare.textContent).toContain('No ctrl recorded yet.');
  });

  it('shows gear compare pip and delta note in Pack hover, and defaults 3-hero Party cards to Stats sub-tab', async () => {
    const user = userEvent.setup();
    const state = createRun(
      {
        party: [
          { name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' },
          { name: 'Oren', classId: 'class.lorekeeper', raceId: 'race.human' },
          { name: 'Kael', classId: 'class.vanguard', raceId: 'race.human' },
        ],
        depth: 2,
        floorText: ['#######', '#@.@.@#', '#######'],
        monsters: false,
      },
      7,
    );
    const snap = snapshot(state);
    const miraId = state.party[0] as number;
    const miraPack = snap.domains.items.members[miraId];
    if (miraPack === undefined) throw new Error('missing mira pack');
    snap.domains.items.members[miraId] = {
      ...miraPack,
      items: [
        {
          def: 'item.iron_cap',
          name: 'Iron cap',
          qty: 1,
          weight: 3,
          value: 5,
          usable: false,
          quality: 'uncommon',
          compare: 'upgrade',
          compareNote: '▲ Upgrade vs empty head slot: Armor +1.',
        },
      ],
    };
    useSimStore.getState().receiveSnapshot(snap);

    render(<PartyColumn compact={false} />);
    const party = screen.getByRole('region', { name: 'Party' });
    // 3-hero party defaults to Stats sub-tab (Gear/Pack hidden until clicked).
    expect(within(party).getByRole('list', { name: 'Attributes' })).toBeTruthy();
    expect(within(party).queryByRole('region', { name: 'Equipped gear' })).toBeNull();
    expect(within(party).queryByRole('region', { name: 'Pack' })).toBeNull();

    const tablist = within(party).getByRole('tablist', { name: 'Mira view' });
    await user.click(within(tablist).getByRole('tab', { name: /Gear/ }));
    const gearSection = within(party).getByRole('region', { name: 'Equipped gear' });
    const wornItems = within(gearSection).getByRole('list', { name: 'Worn' }).querySelectorAll('li');
    expect(wornItems).toHaveLength(9);
    expect(gearSection.querySelectorAll('li[data-empty="true"]').length).toBeGreaterThan(0);
    expect(gearSection.textContent).toContain('Head: Empty');
    expect(gearSection.textContent).toContain('Left ring: Empty');
    expect(within(party).queryByRole('list', { name: 'Attributes' })).toBeNull();

    await user.click(within(tablist).getByRole('tab', { name: /Pack \(1\)/ }));
    const pack = within(party).getByRole('region', { name: 'Pack' });
    expect(pack.querySelector('[data-compare="upgrade"]')?.textContent?.trim()).toBe('▲');
    await user.hover(within(pack).getByText('Iron cap'));
    expect((await screen.findByRole('tooltip')).textContent).toContain('▲ Upgrade vs empty head slot: Armor +1.');

    await user.click(within(tablist).getByRole('tab', { name: 'All' }));
    expect(within(party).getByRole('list', { name: 'Attributes' })).toBeTruthy();
    const allGear = within(party).getByRole('region', { name: 'Equipped gear' });
    expect(allGear.textContent).toContain('Empty slots:');
    expect(within(party).getByRole('region', { name: 'Pack' })).toBeTruthy();
  });
});
