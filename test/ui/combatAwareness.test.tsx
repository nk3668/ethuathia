// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ABILITY_AIMED_SHOT, STATUS_POISONED, STATUS_STUNNED } from '../../src/content';
import { newProfile } from '../../src/meta';
import { defaultPicks } from '../../src/sim';
import type { ActorView, Snapshot } from '../../src/sim';
import { Bar } from '../../src/ui/kit';
import { CHRONICLE_TOAST_MS, ChronicleToast } from '../../src/ui/shell/ChronicleToast';
import { FoesZonesStrip } from '../../src/ui/shell/FoesZonesStrip';
import { OptionsPanel } from '../../src/ui/shell/OptionsPanel';
import { PartyColumn } from '../../src/ui/shell/PartyColumn';
import { SidePanel } from '../../src/ui/shell/SidePanel';
import { useProfileStore } from '../../src/ui/stores/profileStore';
import { useRunStore } from '../../src/ui/stores/runStore';
import { useSimStore } from '../../src/ui/stores/simStore';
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
      width: 20,
      height: 20,
      terrain: new Uint8Array(400),
      visible: new Uint8Array(400),
      features: [],
      actors: [],
      explored: { seen: 20, total: 100, fraction: 0.2 },
    },
    party: [
      {
        id: 1,
        name: 'Mira',
        classId: 'class.vanguard',
        raceId: 'race.human',
        floor: 'f1',
        pos: { x: 2, y: 2 },
        alive: true,
        hp: 6,
        maxHp: 30,
        mp: 5,
        maxMp: 10,
        intent: null,
        tactics: defaultPicks('class.vanguard'),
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
    mapVfx: true,
    mapHighlight: null,
  });
}

const origMatchMedia = window.matchMedia;

beforeEach(() => {
  localStorage.clear();
  resetStores();
});

afterEach(() => {
  cleanup();
  window.matchMedia = origMatchMedia;
  localStorage.clear();
});

describe('FoesZonesStrip (ETH-223)', () => {
  const foes: ActorView[] = Array.from({ length: 8 }, (_, i) => ({
    id: 10 + i,
    def: 'monster.gloam_rat',
    pos: { x: 3 + i, y: 2 },
    faction: 'monster',
    name: `Rat ${i + 1}`,
    hp: 8,
    maxHp: 12,
    ...(i === 0
      ? {
          statuses: [
            { status: STATUS_STUNNED.id, remaining: 2, potency: 1 },
            { status: STATUS_POISONED.id, remaining: 3, potency: 1 },
            { status: 'status.slowed', remaining: 1, potency: 1 },
          ],
        }
      : {}),
  }));

  it('auto-hides when no foes or ground zones are visible', () => {
    useSimStore.getState().receiveSnapshot(makeSnapshot());
    const { container } = render(<FoesZonesStrip />);
    expect(container.firstChild).toBeNull();
  });

  it('sorts hostiles by distance, caps at 6, highlights on hover, focuses or snaps targeting on click, and lists active zones', () => {
    const snap = makeSnapshot();
    snap.floor.actors = [...foes].reverse();
    snap.domains.combat = {
      zones: [
        {
          id: 1,
          pos: { x: 5, y: 5 },
          radius: 1,
          name: 'Cinder Patch',
          source: 'ability.test',
          faction: 'party',
          affects: 'foes',
          disposition: 'foes',
          turnsLeft: 3,
          tiles: [
            { x: 5, y: 5 },
            { x: 5, y: 6 },
          ],
          summary: 'Burns foes',
        },
      ],
    };
    useSimStore.getState().receiveSnapshot(snap);

    render(<FoesZonesStrip />);
    expect(screen.getByText(/8 foes · 1 zone/i)).toBeTruthy();
    const list = screen.getByRole('list', { name: 'Foes in sight' });
    expect(within(list).getAllByRole('button')).toHaveLength(6);
    expect(screen.getByText('+2 more in sight')).toBeTruthy();
    // Nearest foe Rat 1 shows up first with 2 statuses and +1 overflow.
    expect(within(list).getAllByRole('button')[0]?.textContent).toContain('Rat 1');
    expect(screen.getByText('+1')).toBeTruthy();

    const ratBtn = within(list).getAllByRole('button')[0];
    if (ratBtn === undefined) throw new Error('Expected at least one foe button');
    fireEvent.mouseEnter(ratBtn);
    expect(useUiStore.getState().mapHighlight).toEqual([{ x: 3, y: 2 }]);
    fireEvent.mouseLeave(ratBtn);
    expect(useUiStore.getState().mapHighlight).toBeNull();

    // Normal click focuses the map on the foe.
    fireEvent.click(ratBtn);
    expect(useUiStore.getState().mapFocus).toEqual({ floor: 'f1', pos: { x: 3, y: 2 } });

    // During enemy targeting, clicking snaps the targeting cursor to the foe.
    act(() => {
      useUiStore.getState().startTargeting({
        actor: 1,
        floor: 'f1',
        source: { kind: 'cast', abilityId: ABILITY_AIMED_SHOT.id },
        mode: 'enemy',
        range: 6,
        radius: 0,
        cursor: { x: 2, y: 2 },
      });
    });
    fireEvent.click(ratBtn);
    expect(useUiStore.getState().targeting?.cursor).toEqual({ x: 3, y: 2 });

    // Zone chip hover highlights all zone tiles and click centers map on zone pos.
    const zoneBtn = screen.getByRole('button', { name: /Cinder Patch/i });
    fireEvent.mouseEnter(zoneBtn);
    expect(useUiStore.getState().mapHighlight).toEqual([
      { x: 5, y: 5 },
      { x: 5, y: 6 },
    ]);
    fireEvent.click(zoneBtn);
    expect(useUiStore.getState().mapFocus).toEqual({ floor: 'f1', pos: { x: 5, y: 5 } });

    // If a hovered foe dies/leaves sight while hovered, mapHighlight clears cleanly.
    fireEvent.mouseEnter(ratBtn);
    expect(useUiStore.getState().mapHighlight).toEqual([{ x: 3, y: 2 }]);
    act(() => {
      const nextSnap = makeSnapshot();
      nextSnap.floor.actors = foes.slice(1);
      useSimStore.getState().receiveSnapshot(nextSnap);
    });
    expect(useUiStore.getState().mapHighlight).toBeNull();
  });

  it('defaults collapsed on narrow/tablet screens and expands when toggled', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('max-width: 999px'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    const snap = makeSnapshot();
    const firstFoe = foes[0];
    if (firstFoe === undefined) throw new Error('Expected fixture foe');
    snap.floor.actors = [firstFoe];
    useSimStore.getState().receiveSnapshot(snap);

    render(<FoesZonesStrip />);
    const toggle = screen.getByRole('button', { name: /1 foe/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('list', { name: 'Foes in sight' })).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('list', { name: 'Foes in sight' })).toBeTruthy();
  });
});

describe('ChronicleToast (ETH-223)', () => {
  it('shows on new chronicle entries, focuses map on click, hides during targeting, and dismisses', () => {
    useSimStore.getState().receiveSnapshot(makeSnapshot());
    render(<ChronicleToast />);
    expect(screen.queryByRole('status')).toBeNull();

    act(() => {
      useSimStore.getState().receiveEvents([
        {
          type: 'leveledUp',
          turn: 26,
          actor: 1,
          name: 'Mira',
          classId: 'class.vanguard',
          level: 3,
          gains: { brawn: 1 },
          floor: 'f1',
          pos: { x: 9, y: 7 },
        },
      ]);
    });

    const toast = screen.getByRole('status');
    expect(toast.textContent).toContain('Mira reached level 3');

    // Hidden while targeting is active.
    act(() => {
      useUiStore.getState().startTargeting({
        actor: 1,
        floor: 'f1',
        source: { kind: 'cast', abilityId: ABILITY_AIMED_SHOT.id },
        mode: 'enemy',
        range: 6,
        radius: 0,
        cursor: { x: 2, y: 2 },
      });
    });
    expect(screen.queryByRole('status')).toBeNull();

    act(() => {
      useUiStore.getState().cancelTargeting();
    });
    const clickable = within(screen.getByRole('status')).getByRole('button', { name: /Mira reached level 3/i });
    fireEvent.click(clickable);
    expect(useUiStore.getState().mapFocus).toEqual({ floor: 'f1', pos: { x: 9, y: 7 } });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('resets hover holdTimer on dismiss so the next toast still auto-dismisses', () => {
    vi.useFakeTimers();
    try {
      useSimStore.getState().receiveSnapshot(makeSnapshot());
      render(<ChronicleToast />);

      act(() => {
        useSimStore.getState().receiveEvents([
          {
            type: 'leveledUp',
            turn: 26,
            actor: 1,
            name: 'Mira',
            classId: 'class.vanguard',
            level: 2,
            gains: { brawn: 1 },
            floor: 'f1',
            pos: { x: 2, y: 2 },
          },
        ]);
      });

      const toast = screen.getByRole('status');
      fireEvent.mouseEnter(toast);
      fireEvent.click(within(toast).getByRole('button', { name: 'Dismiss highlight' }));
      expect(screen.queryByRole('status')).toBeNull();

      act(() => {
        useSimStore.getState().receiveEvents([
          {
            type: 'leveledUp',
            turn: 27,
            actor: 1,
            name: 'Mira',
            classId: 'class.vanguard',
            level: 3,
            gains: { brawn: 1 },
            floor: 'f1',
            pos: { x: 2, y: 2 },
          },
        ]);
      });
      expect(screen.getByRole('status').textContent).toContain('level 3');

      act(() => {
        vi.advanceTimersByTime(CHRONICLE_TOAST_MS + 50);
      });
      expect(screen.queryByRole('status')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Party Card Combat Readouts & Options Toggle (ETH-223)', () => {
  it('renders Bar Ward/Shield segment and accessible valuetext without shrinking full HP', () => {
    const { rerender } = render(<Bar label="HP" tone="hp" value={41} max={58} shield={16} ariaLabel="Mira's HP" />);
    const meter = screen.getByRole('meter', { name: "Mira's HP" });
    expect(meter.getAttribute('aria-valuetext')).toBe('41 of 58, plus 16 ward');
    expect(meter.textContent).toContain('41 / 58');
    expect(meter.textContent).toContain('+16 ⛨');

    rerender(<Bar label="HP" tone="hp" value={58} max={58} shield={16} ariaLabel="Mira's HP" />);
    const track = meter.querySelector('[style]') as HTMLElement | null;
    expect(track?.style.getPropertyValue('--bar-fraction')).toBe('1');
    expect(Number(track?.style.getPropertyValue('--shield-left'))).toBeCloseTo(1 - 16 / 58, 5);
  });

  it('shows Ward readout, Low-HP danger cue (full & compact), and DMG/ACC/EVA/ARM tooltips on PartyColumn', async () => {
    const user = userEvent.setup();
    const snap = makeSnapshot();
    const mStats = snap.domains.stats.members[1];
    if (mStats === undefined) throw new Error('Expected member stats fixture');
    snap.domains.stats.members[1] = {
      ...mStats,
      statuses: [{ status: 'status.warded', remaining: 3, potency: 1, shield: 12 }],
    };
    useSimStore.getState().receiveSnapshot(snap);

    const { rerender } = render(<PartyColumn compact={false} />);
    expect(screen.getByText('⚠ Low HP')).toBeTruthy();
    const meter = screen.getByRole('meter', { name: "Mira's HP" });
    expect(meter.getAttribute('aria-valuetext')).toBe('6 of 30, plus 12 ward');
    const card = meter.closest('[data-low-hp]');
    expect(card?.getAttribute('data-low-hp')).toBe('true');

    // Combat stats are in the adventurer's details (ETH-395).
    useUiStore.setState({ selected: 1, heroTab: 'stats' });
    const details = render(<SidePanel />);
    const combatStats = screen.getByRole('list', { name: 'Combat stats' });
    expect(combatStats.textContent).toContain('DMG');
    expect(combatStats.textContent).toContain('ACC');
    expect(combatStats.textContent).toContain('EVA');
    expect(combatStats.textContent).toContain('ARM');

    // Hover Damage chip to verify stat-source breakdown tooltip opens cleanly.
    const dmgChip = within(combatStats).getByLabelText(/^Damage /i);
    await user.hover(dmgChip);
    const tip = await screen.findByRole('tooltip');
    expect(tip.textContent).toContain('Damage dealt by an attack');
    expect(tip.textContent).toContain('From:');

    // Compact mode still marks Low HP and shows the warning icon.
    details.unmount();
    rerender(<PartyColumn compact />);
    expect(screen.getByText('Low HP')).toBeTruthy();
    expect(screen.getByRole('meter', { name: "Mira's HP" }).closest('[data-low-hp]')?.getAttribute('data-low-hp')).toBe('true');
  });

  it('toggles the auto-pause master switch from OptionsPanel and says the kinds are inactive', () => {
    render(<OptionsPanel />);
    const master = screen.getByRole('checkbox', { name: /^Auto-pause/ }) as HTMLInputElement;
    expect(master.checked).toBe(true);
    expect(screen.queryByText(/kept but inactive/)).toBeNull();
    fireEvent.click(master);
    expect(useUiStore.getState().autoPauseEnabled).toBe(false);
    expect(screen.getByText(/kept but inactive/)).toBeTruthy();
  });

  it('toggles mapVfx from OptionsPanel', () => {
    render(<OptionsPanel />);
    const checkbox = screen.getByRole('checkbox', { name: /Combat callouts on map/i }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(useUiStore.getState().mapVfx).toBe(false);
    expect(checkbox.checked).toBe(false);
  });
});
