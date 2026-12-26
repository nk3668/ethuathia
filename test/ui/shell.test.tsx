// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GOLD_PER_TROPHY } from '../../src/content';
import { InlineHost } from '../../src/sim';
import type { EntityId, SimEvent, Snapshot } from '../../src/sim';
import { App } from '../../src/ui/App';
import { AppShell } from '../../src/ui/shell/AppShell';
import { LOG_RESIZE_STEP } from '../../src/ui/shell/LogResizer';
import { contentName, describe as describeEvent, logLines, ruleLabel } from '../../src/ui/shell/text';
import { useSimStore } from '../../src/ui/stores/simStore';
import { LOG_HEIGHT, UI_STORAGE_KEY, useUiStore } from '../../src/ui/stores/uiStore';
import { fixtureDomains } from './fixtures';

/** Makes `matchMedia` report `narrow` for every query, as a window under 1000px would. */
function setNarrow(narrow: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches: narrow,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
}

const member = (id: EntityId, name: string, hp: number): Snapshot['party'][number] => ({
  id,
  name,
  classId: 'class.vanguard',
  raceId: 'race.human',
  floor: 'f1',
  pos: { x: 1, y: 1 },
  alive: hp > 0,
  hp,
  maxHp: 20,
  mp: 3,
  maxMp: 5,
  intent: { rule: { set: 'baseline', index: 2 }, action: 'explore', detail: 'Explore: heading for unexplored ground' },
  tactics: null,
  abilities: [],
  talents: {},
  possessed: false,
  awaitingInput: false,
});

const SNAPSHOT: Snapshot = {
  turn: 4812,
  seed: 1,
  habitSlots: 1,
  floor: {
    id: 'f1',
    depth: 3,
    width: 1,
    height: 1,
    terrain: new Uint8Array(1),
    visible: new Uint8Array(1),
    features: [],
    actors: [],
    explored: { seen: 1, total: 1, fraction: 1 },
  },
  party: [member(1, 'Mira', 12), member(2, 'Oren', 0)],
  domains: fixtureDomains(),
};

const fired = (turn: number, actor: EntityId, index: number, detail: string): SimEvent => ({
  type: 'ruleFired',
  turn,
  actor,
  rule: { set: 'baseline', index },
  condition: 'always',
  action: index === 2 ? 'explore' : 'backOff',
  detail,
});

// jsdom has no 2D canvas; the map then draws nothing (test/ui/mapCanvas.test.tsx covers it).
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

beforeEach(() => {
  localStorage.clear();
  setNarrow(false);
  useSimStore.getState().reset();
  useUiStore.setState({ logHeight: LOG_HEIGHT.default, selected: null, drawerOpen: false, openWindow: null, sidePanelCollapsed: false });
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  delete (window as Partial<Window>).matchMedia;
});

describe('log text', () => {
  const names = (id: EntityId) => (id === 1 ? 'Mira' : `#${id}`);

  it('names content ids from their defs, unknown ones from the id, and rules', () => {
    expect(contentName('class.vanguard')).toBe('Vanguard');
    expect(contentName('feature.stairs_up')).toBe('Stairs up');
    expect(contentName('class.ironclad')).toBe('Ironclad');
    expect(contentName('race.wood_elf')).toBe('Wood elf');
    expect(ruleLabel({ set: 'own', index: 0 })).toBe('own rule');
    expect(ruleLabel({ set: 'baseline', index: 2 })).toBe('baseline');
  });

  it('leaves out moves and waits, and AI decisions that continue the same goal', () => {
    const events: SimEvent[] = [
      fired(1, 1, 2, 'Explore: 6 turns away'),
      { type: 'moved', turn: 1, actor: 1, from: { x: 0, y: 0 }, to: { x: 1, y: 0 } },
      fired(2, 1, 2, 'Explore: 5 turns away'),
      { type: 'waited', turn: 2, actor: 2 },
      { type: 'doorOpened', turn: 3, actor: 1, door: 9, pos: { x: 2, y: 0 } },
      fired(4, 1, 3, 'Back off'),
      fired(5, 1, 2, 'Explore: 3 turns away'),
    ];
    const lines = logLines(
      events.map((event, seq) => ({ seq, event })),
      names,
    );
    expect(lines.map((l) => [l.seq, l.category, l.text])).toEqual([
      [0, 'ai', 'Mira: Explore: 6 turns away (baseline)'],
      [4, 'discovery', 'Mira opens a door.'],
      [5, 'ai', 'Mira: Back off (baseline)'],
      [6, 'ai', 'Mira: Explore: 3 turns away (baseline)'],
    ]);
  });

  it('describes statuses, healing and damage with their sources', () => {
    const say = (event: SimEvent) => describeEvent(event, names).text;
    expect(say({ type: 'statusApplied', turn: 1, actor: 1, status: 'status.poisoned', turns: 3, potency: 1, mode: 'new' })).toBe(
      'Mira is Poisoned (3 turns).',
    );
    expect(say({ type: 'statusApplied', turn: 1, actor: 1, status: 'status.hasted', turns: 1, potency: 1.5, mode: 'refreshed' })).toBe(
      'Mira is Hasted ×1.5 again, refreshed (1 turn).',
    );
    expect(say({ type: 'statusExpired', turn: 1, actor: 1, status: 'status.hasted' })).toBe('Mira is no longer Hasted.');
    expect(say({ type: 'statusRemoved', turn: 1, actor: 1, status: 'status.poisoned' })).toBe('Mira is cured of Poisoned.');
    expect(say({ type: 'healed', turn: 1, actor: 1, amount: 2, source: 'status.regenerating' })).toBe('Mira heals 2 HP (Regenerating).');
    expect(say({ type: 'damaged', turn: 1, actor: 1, amount: 1, source: 'status.poisoned' })).toBe('Mira loses 1 HP (Poisoned).');
  });

  it('describes failures and rejected commands', () => {
    expect(describeEvent({ type: 'actionFailed', turn: 1, actor: 1, action: 'move', reason: 'Blocked' }, names)).toEqual({
      category: 'system',
      text: "Mira can't move (Blocked)",
      parts: ["Mira can't move (Blocked)"],
    });
    expect(describeEvent({ type: 'commandRejected', turn: 1, command: 'zap', reason: 'Unknown command' }, names).text).toBe(
      'Command "zap" ignored (Unknown command)',
    );
  });
});

describe('AppShell at desktop width', () => {
  it('has the five regions of the mock-up', () => {
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    const { container } = render(<AppShell />);
    expect(container.firstElementChild?.getAttribute('data-layout')).toBe('wide');
    expect(screen.getByRole('banner', { name: 'Top bar' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Party' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Dungeon map' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Side panel' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Log' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Panels/ })).toBeNull();
    expect(screen.getByRole('group', { name: 'Sim speed' })).toBeTruthy();
    const map = within(screen.getByRole('region', { name: 'Dungeon map' }));
    expect(map.getByRole('application', { name: /Dungeon map, floor 3/ })).toBeTruthy();
    expect(map.getByRole('group', { name: 'Map camera' })).toBeTruthy();
  });

  it('shows currencies with names and run position in the top bar', async () => {
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    render(<AppShell />);
    const bar = screen.getByRole('banner', { name: 'Top bar' });
    const list = within(bar).getByRole('list', { name: 'Currencies' });
    expect(list.textContent).toBe('♛Renown0☠Trophies0');
    expect(bar.textContent).toContain('Floor 3 · Turn 4,812');
    const renownPill = within(list).getByText('Renown').closest('[tabindex="0"]') as HTMLElement;
    act(() => renownPill.focus());
    const formula = (await screen.findByRole('tooltip')).textContent;
    expect(formula).toContain('10 × floor^0.8 in the Old Delve');
    expect(formula).not.toMatch(/Underfold|floor past 12|Floor 20|floor\^1\.3/i);

    const trophiesPill = within(list).getByText('Trophies').closest('[tabindex="0"]') as HTMLElement;
    act(() => trophiesPill.focus());
    expect((await screen.findByRole('tooltip')).textContent).toContain(`${GOLD_PER_TROPHY} gold = 1 Trophy`);

    // Once rolled depth is revealed (snapshot.domains.floors.depth !== null), TopBar shows Floor N/M.
    const domains = SNAPSHOT.domains;
    act(() =>
      useSimStore.getState().receiveSnapshot({
        ...SNAPSHOT,
        domains: { ...domains, floors: { ...domains.floors, depth: 10 } },
      }),
    );
    expect(bar.textContent).toContain('Floor 3/10 · Turn 4,812');
  });

  it('shows this run’s at-risk earnings beside the banked totals, until the run ends (ETH-023)', () => {
    const domains = fixtureDomains();
    const atRisk = { renown: 1_250, trophies: 3, 'favor:deity.dawn': 2 };
    useSimStore.getState().receiveSnapshot({ ...SNAPSHOT, domains: { ...domains, run: { ...domains.run, atRisk } } });
    render(<AppShell />);
    const list = within(screen.getByRole('banner', { name: 'Top bar' })).getByRole('list', { name: 'Currencies' });
    expect(list.textContent).toBe('♛Renown0, at risk: +1.2k☠Trophies0, at risk: +3♨Favor0, at risk: +2');
    cleanup();

    const end = { outcome: 'wipe' as const, turn: 9, cause: 'x', depth: 2 };
    useSimStore.getState().receiveSnapshot({ ...SNAPSHOT, domains: { ...domains, run: { ...domains.run, atRisk, end } } });
    render(<AppShell />);
    expect(within(screen.getByRole('banner', { name: 'Top bar' })).getByRole('list', { name: 'Currencies' }).textContent).toBe(
      '♛Renown0☠Trophies0',
    );
  });

  it('shows full party cards with HP, MP and intent', () => {
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    render(<AppShell />);
    const party = screen.getByRole('region', { name: 'Party' });
    expect(within(party).getByRole('meter', { name: "Mira's HP" }).getAttribute('aria-valuenow')).toBe('12');
    expect(within(party).getByRole('meter', { name: "Mira's MP" })).toBeTruthy();
    expect(party.textContent).toContain('Vanguard');
    expect(party.textContent).toContain('Explore: heading for unexplored ground · baseline');
    expect(party.textContent).toContain('✝ Dead');
  });

  it('shows status badges with turns remaining on living members', () => {
    const domains = fixtureDomains();
    const stats = { ...(domains.stats.members[1] as NonNullable<(typeof domains.stats.members)[number]>) };
    const withStatuses: Snapshot = {
      ...SNAPSHOT,
      domains: {
        ...domains,
        stats: {
          ...domains.stats,
          members: {
            1: { ...stats, statuses: [{ status: 'status.poisoned', remaining: 4, potency: 1 }, { status: 'status.hasted', remaining: 1, potency: 1 }] },
            2: { ...stats, statuses: [{ status: 'status.hasted', remaining: 9, potency: 1 }] },
          },
        },
      },
    };
    useSimStore.getState().receiveSnapshot(withStatuses);
    render(<AppShell />);
    const badges = within(screen.getByRole('region', { name: 'Party' })).getAllByRole('list', { name: 'Statuses' });
    // Oren is dead, so only Mira's list shows.
    expect(badges).toHaveLength(1);
    expect(within(badges[0] as HTMLElement).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['! Poisoned 4', '» Hasted 1']);
  });

  it('shows Ward shield amount on the badge and in its tooltip (ETH-199)', async () => {
    const user = userEvent.setup();
    const domains = fixtureDomains();
    const stats = { ...(domains.stats.members[1] as NonNullable<(typeof domains.stats.members)[number]>) };
    const warded: Snapshot = {
      ...SNAPSHOT,
      domains: {
        ...domains,
        stats: {
          ...domains.stats,
          members: {
            1: { ...stats, statuses: [{ status: 'status.warded', remaining: 8, potency: 1, shield: 6 }] },
            2: stats,
          },
        },
      },
    };
    useSimStore.getState().receiveSnapshot(warded);
    render(<AppShell />);
    const badgeList = within(screen.getByRole('region', { name: 'Party' })).getByRole('list', { name: 'Statuses' });
    expect(within(badgeList).getByRole('listitem').textContent).toBe('O Warded 6 8');
    await user.hover(within(badgeList).getByText(/Warded/));
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Absorbs 6 more damage.');
    expect(tip.textContent).toContain('8 turns left.');
    expect(tip.textContent).not.toContain('Status resistance');
  });

  it('shows status resistance mode in harmful status tooltips (ETH-199)', async () => {
    const user = userEvent.setup();
    const domains = fixtureDomains();
    const stats = { ...(domains.stats.members[1] as NonNullable<(typeof domains.stats.members)[number]>) };
    useSimStore.getState().receiveSnapshot({
      ...SNAPSHOT,
      domains: {
        ...domains,
        stats: {
          ...domains.stats,
          members: {
            1: {
              ...stats,
              statuses: [
                { status: 'status.stunned', remaining: 1, potency: 1 },
                { status: 'status.poisoned', remaining: 3, potency: 1 },
              ],
            },
            2: stats,
          },
        },
      },
    });
    render(<AppShell />);
    const harmfulBadges = within(screen.getByRole('region', { name: 'Party' })).getByRole('list', { name: 'Statuses' });
    await user.hover(within(harmfulBadges).getByText(/Stunned/));
    expect((await screen.findByRole('tooltip')).textContent).toContain('Status resistance rolls to shrug this off whole.');
    await user.hover(within(harmfulBadges).getByText(/Poisoned/));
    expect((await screen.findByRole('tooltip')).textContent).toContain('Status resistance shortens its duration.');
  });

  it('shows attributes as compact chips, explaining where each comes from and what it adds', async () => {
    const user = userEvent.setup();
    useSimStore.getState().receiveSnapshot({ ...SNAPSHOT, domains: fixtureDomains() });
    useUiStore.setState({ selected: 1, heroTab: 'stats' });
    render(<AppShell />);
    const party = screen.getByRole('region', { name: 'Side panel' });
    const chips = within(party).getByRole('list', { name: 'Attributes' });
    expect(within(chips).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['BRN 12', 'FIN 10', 'WIT 5', 'GRT 14']);
    await user.hover(within(chips).getByLabelText('Brawn 12'));
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('From: Vanguard 11, Human +1.');
    expect(tip.textContent).toContain('Adds: Max HP +6, Damage +1.8, Carry +24, Force doors +48%.');
    // The exact +1.8 stays in the breakdown; the whole stat (with the kit weapon's +1) says what combat rounds it to (ETH-181).
    expect(tip.textContent).toContain('Totals: Damage 2.8, rounded to 3 in combat.');
    // Race and class are Explain links.
    expect(party.querySelector('[data-explain="class.vanguard"]')).not.toBeNull();
    expect(party.querySelector('[data-explain="race.human"]')).not.toBeNull();
  });

  it('selects an adventurer from their card', async () => {
    const user = userEvent.setup();
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    render(<AppShell />);
    const mira = screen.getByRole('button', { name: 'Mira' });
    expect(mira.getAttribute('aria-pressed')).toBe('false');
    await user.click(mira);
    expect(mira.getAttribute('aria-pressed')).toBe('true');
    expect(useUiStore.getState().selected).toBe(1);
    await user.click(mira);
    expect(useUiStore.getState().selected).toBeNull();
  });

  it('opens a hero’s details from their card, and goes back to the party view', async () => {
    const user = userEvent.setup();
    useSimStore.getState().receiveSnapshot({ ...SNAPSHOT, domains: fixtureDomains() });
    render(<AppShell />);
    const panel = within(screen.getByRole('region', { name: 'Side panel' }));
    const party = within(screen.getByRole('region', { name: 'Party' }));
    expect(panel.queryByRole('tab')).toBeNull();
    const cards = () => party.getAllByRole('meter', { name: /HP$/ }).map((meter) => meter.closest('li')?.textContent);
    const before = cards();

    await user.click(party.getByRole('button', { name: 'Mira' }));
    expect(panel.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Stats', expect.stringMatching(/^Gear .* Pack/), 'Tactics']);
    expect(panel.getByRole('button', { name: 'Possess' })).toBeTruthy();
    // Selecting changes no card's content or order.
    expect(cards()).toEqual(before);

    await user.click(panel.getByRole('button', { name: 'Back to party' }));
    expect(useUiStore.getState().selected).toBeNull();
    const line = panel.getByRole('button', { name: /Mira.*Open details/ });
    expect(document.activeElement).toBe(line);

    // A line opens the same details, with focus on the way back.
    await user.click(line);
    expect(useUiStore.getState().selected).toBe(1);
    expect(document.activeElement).toBe(panel.getByRole('button', { name: 'Back to party' }));
  });

  it('selects from anywhere on a card, and opens a collapsed side panel for the details', async () => {
    const user = userEvent.setup();
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    useUiStore.setState({ sidePanelCollapsed: true });
    render(<AppShell />);
    await user.click(within(screen.getByRole('region', { name: 'Party' })).getByRole('meter', { name: "Mira's HP" }));
    expect(useUiStore.getState()).toMatchObject({ selected: 1, sidePanelCollapsed: false });
  });

  it('lists the five windows in the Menu, each closing with Escape or Close and returning focus', async () => {
    const user = userEvent.setup();
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    useSimStore.setState({ speed: 2 });
    render(<AppShell />);
    const button = screen.getByRole('button', { name: 'Menu' });
    await user.click(button);
    const names = ['Town', 'Codex', 'Graveyard', 'Stats', 'Options'];
    expect(screen.getAllByRole('menuitem').map((i) => i.getAttribute('aria-label'))).toEqual(names);
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Town' }));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Options' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);

    for (const [i, name] of names.entries()) {
      await user.click(button);
      await user.click(screen.getByRole('menuitem', { name }));
      const dialog = screen.getByRole('dialog', { name });
      const close = within(dialog).getByRole('button', { name: 'Close' });
      expect(document.activeElement).toBe(close);
      expect(screen.getByRole('main', { hidden: true }).hasAttribute('inert')).toBe(true);
      if (i % 2 === 0) await user.keyboard('{Escape}');
      else await user.click(close);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(button);
      expect(screen.getByRole('main').hasAttribute('inert')).toBe(false);
    }
    // Looking at a window leaves the run alone.
    expect(useSimStore.getState().speed).toBe(2);
  });

  it('keeps the run’s keys from reaching it behind a window, apart from the pace', async () => {
    const user = userEvent.setup();
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    render(<AppShell />);
    act(() => useUiStore.getState().setOpenWindow('stats'));
    await user.keyboard('e');
    expect(useUiStore.getState().selected).toBeNull();
    act(() => void fireEvent.keyDown(window, { code: 'Backslash', key: '\\' }));
    expect(useUiStore.getState().sidePanelCollapsed).toBe(false);
    act(() => void fireEvent.keyDown(window, { code: 'Digit3', key: '3' }));
    expect(useSimStore.getState().speed).toBe(4);
    act(() => useSimStore.setState({ speed: 1, resumeSpeed: 1 }));
    // Escape closes the window even with focus outside it.
    (document.activeElement as HTMLElement).blur();
    act(() => void fireEvent.keyDown(window, { code: 'Escape', key: 'Escape' }));
    expect(useUiStore.getState().openWindow).toBeNull();
  });

  it('lists events from simStore in the log as plain text', () => {
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    render(<AppShell />);
    const log = screen.getByRole('region', { name: 'Log' });
    expect(log.textContent).toContain('Nothing has happened yet.');
    act(() => {
      useSimStore.getState().receiveEvents([
        fired(7, 1, 2, 'Explore: heading for unexplored ground'),
        { type: 'doorOpened', turn: 8, actor: 1, door: 9, pos: { x: 2, y: 0 } },
      ]);
    });
    // All leaves out the routine decision; the AI filter has it (ETH-396).
    expect(within(log).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Turn 8✦Mira opens a door.']);
    act(() => useUiStore.setState({ logFilter: 'ai' }));
    expect(within(log).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Turn 7➤Mira: Explore: heading for unexplored ground (baseline)']);
    expect(within(log).getByRole('listitem').getAttribute('data-category')).toBe('ai');
    act(() => useUiStore.setState({ logFilter: 'all' }));
  });

  it('resizes the log from the keyboard, within its range, and remembers the height', async () => {
    const user = userEvent.setup();
    const { container } = render(<AppShell />);
    const handle = screen.getByRole('separator', { name: 'Log height' });
    const shell = container.firstElementChild as HTMLElement;
    expect(shell.style.getPropertyValue('--log-height')).toBe(`${LOG_HEIGHT.default}px`);

    handle.focus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    const taller = LOG_HEIGHT.default + 2 * LOG_RESIZE_STEP;
    expect(useUiStore.getState().logHeight).toBe(taller);
    expect(shell.style.getPropertyValue('--log-height')).toBe(`${taller}px`);
    expect(handle.getAttribute('aria-valuenow')).toBe(String(taller));
    expect(localStorage.getItem(UI_STORAGE_KEY)).toContain(`"logHeight":${taller}`);

    await user.keyboard('{End}');
    expect(useUiStore.getState().logHeight).toBe(LOG_HEIGHT.min);
    await user.keyboard('{Home}');
    // Never taller than 60% of the window (jsdom's is 768px high).
    expect(useUiStore.getState().logHeight).toBe(Math.floor(window.innerHeight * 0.6));
  });

  it('resizes the log by dragging its top edge', () => {
    render(<AppShell />);
    const handle = screen.getByRole('separator', { name: 'Log height' });
    // jsdom has no pointer capture.
    handle.setPointerCapture = () => undefined;
    fireEvent.pointerDown(handle, { button: 0, clientY: 500, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 440, pointerId: 1 });
    expect(useUiStore.getState().logHeight).toBe(LOG_HEIGHT.default + 60);
    fireEvent.pointerUp(handle, { pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 300, pointerId: 1 });
    expect(useUiStore.getState().logHeight).toBe(LOG_HEIGHT.default + 60);
  });
});

describe('AppShell under 1000px wide', () => {
  beforeEach(() => setNarrow(true));

  it('shows compact one-line party cards', () => {
    useSimStore.getState().receiveSnapshot(SNAPSHOT);
    const { container } = render(<AppShell />);
    expect(container.firstElementChild?.getAttribute('data-layout')).toBe('narrow');
    const party = screen.getByRole('region', { name: 'Party' });
    const hp = within(party).getByRole('meter', { name: "Mira's HP" });
    expect(hp.textContent).not.toContain('/');
    expect(within(party).queryByRole('meter', { name: "Mira's MP" })).toBeNull();
    expect(party.textContent).not.toContain('Explore');
    expect(party.textContent).not.toContain('Human');
  });

  it('moves the right panel into a drawer opened from the top bar', async () => {
    const user = userEvent.setup();
    render(<AppShell />);
    expect(screen.queryByRole('region', { name: 'Side panel' })).toBeNull();
    const open = screen.getByRole('button', { name: /Panels/ });
    expect(open.getAttribute('aria-expanded')).toBe('false');

    await user.click(open);
    const drawer = screen.getByRole('dialog', { name: 'Side panel' });
    expect(open.getAttribute('aria-expanded')).toBe('true');
    expect(open.getAttribute('aria-controls')).toBe(drawer.id);
    expect(document.activeElement).toBe(within(drawer).getByRole('button', { name: /Close/ }));
    expect(screen.getByRole('main', { hidden: true }).hasAttribute('inert')).toBe(true);

    expect(within(drawer).getByRole('region', { name: 'Side panel' }).textContent).toContain('Tactics are picked here');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(open);
    expect(screen.getByRole('main').hasAttribute('inert')).toBe(false);
  });

  it('closes the drawer from its close button', async () => {
    const user = userEvent.setup();
    render(<AppShell />);
    await user.click(screen.getByRole('button', { name: /Panels/ }));
    await user.click(screen.getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('App', () => {
  it('opens on the Prepare screen, then starts a run on the host it is given and shows it', () => {
    let host: InlineHost | undefined;
    const createHost = () => (host = new InlineHost());
    render(<App createHost={createHost} seed={5} />);
    if (!host) throw new Error('no host');
    expect(screen.getByRole('heading', { name: 'Prepare your first descent' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Descend' }));
    expect(host.speed).toBe(1);

    const party = screen.getByRole('region', { name: 'Party' });
    for (const member of useSimStore.getState().snapshot?.party ?? []) {
      expect(within(party).getByRole('button', { name: member.name })).toBeTruthy();
    }

    const started = host;
    act(() => {
      started.run(10);
    });
    expect(screen.getByRole('banner', { name: 'Top bar' }).textContent).toMatch(/Floor 1 · The Weeping Outworks · Turn [1-9]/);
    expect(within(screen.getByRole('region', { name: 'Log' })).getAllByRole('listitem').length).toBeGreaterThan(0);
  });
});
