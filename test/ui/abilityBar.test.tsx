// @vitest-environment jsdom
/**
 * Party card ability row (ETH-206): ordering, non-color state indicators, Codex + live delta
 * tooltips, silenced/missing-weapon blockers, and cast/trigger flash with reduced-motion support.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyStatus, createRun, snapshot } from '../../src/sim';
import { markFloorUse } from '../../src/sim/abilities/state';
import type { ActorEntity, RunState } from '../../src/sim';
import { SidePanel } from '../../src/ui/shell/SidePanel';
import { useSimStore } from '../../src/ui/stores/simStore';
import { LOG_HEIGHT, useUiStore } from '../../src/ui/stores/uiStore';

const ROOM = [
  '############',
  '#@........>#',
  '#..........#',
  '############',
];

let reducedMotion = false;

beforeEach(() => {
  reducedMotion = false;
  localStorage.clear();
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
  useSimStore.getState().reset();
  useUiStore.setState({ logHeight: LOG_HEIGHT.default, selected: null, drawerOpen: false });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete (window as Partial<Window>).matchMedia;
  vi.useRealTimers();
});

/** The first adventurer's details, where the abilities are (ETH-395). */
function renderDetails(): void {
  useUiStore.setState({ selected: useSimStore.getState().snapshot?.party[0]?.id ?? null, heroTab: 'stats' });
  render(<SidePanel />);
}

function loadState(state: RunState): void {
  useSimStore.getState().receiveSnapshot(snapshot(state));
}

describe('PartyAbilities (ETH-206)', () => {
  it('shows active abilities before triggered passives with non-color cues and full Codex + delta tooltips', async () => {
    const state = createRun(
      {
        party: [
          {
            name: 'Mira',
            classId: 'class.lorekeeper',
            raceId: 'race.human',
            abilities: ['ability.vanguard_unyielding', 'ability.mend', 'ability.mending_circle'],
            talents: {
              'talent.lorekeeper_hale': 1,
              'talent.lorekeeper_gentle_hands': 3,
              'talent.lorekeeper_wide_circle': 2,
              'talent.lorekeeper_swift_mending': 1,
            },
          },
        ],
        depth: 2,
        floorText: ROOM,
        monsters: false,
      },
      1,
    );
    const mira = state.entities[state.party[0] as number] as ActorEntity;
    (mira.actor.cooldowns ??= {})['ability.mend'] = 2;
    mira.actor.mp = 3; // enough for Mend (2 MP), too low for Mending Circle (5 MP)
    markFloorUse(mira, 'ability.vanguard_unyielding');
    loadState(state);

    renderDetails();
    const list = screen.getByRole('list', { name: 'Abilities' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);

    // Active abilities precede triggered passives.
    expect(items[0]?.textContent).toContain('Mend');
    expect(items[0]?.textContent).toContain('2t');
    expect(items[0]?.querySelector('[data-state]')?.getAttribute('data-state')).toBe('cooldown');

    expect(items[1]?.textContent).toContain('Mending Circle');
    expect(items[1]?.textContent).toContain('6 MP ✗');
    expect(items[1]?.querySelector('[data-state]')?.getAttribute('data-state')).toBe('low-mp');

    expect(items[2]?.textContent).toContain('Unyielding');
    expect(items[2]?.textContent).toContain('Auto · Used');
    expect(items[2]?.querySelector('[data-triggered]')?.getAttribute('data-triggered')).toBe('true');
    expect(items[2]?.querySelector('[data-state]')?.getAttribute('data-state')).toBe('blocked');

    // Focusing the Mending Circle chip opens its full Codex tooltip + talent delta footer.
    const circleChip = items[1]?.querySelector('[tabindex="0"]') as HTMLElement;
    await act(async () => {
      fireEvent.focus(circleChip);
    });
    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip.textContent).toContain('Mending Circle');
    expect(tooltip.textContent).toContain('For Mira: Radius 5 tiles (base 3)');
    expect(tooltip.textContent).toContain('Mending Circle needs 6 MP, has 3');
  });

  it('shows silenced and missing-ranged-weapon blockers and disables possessed ability buttons', () => {
    const state = createRun(
      {
        party: [
          {
            name: 'Kael',
            classId: 'class.outrider',
            raceId: 'race.human',
            abilities: ['ability.field_bandage', 'ability.aimed_shot'],
          },
        ],
        depth: 2,
        floorText: ROOM,
        monsters: false,
      },
      1,
    );
    const kael = state.entities[state.party[0] as number] as ActorEntity;
    // Remove starting ranged weapon so Aimed Shot has no bow/sling.
    if (kael.inventory?.equipped) kael.inventory.equipped = {};
    kael.ai = { ...(kael.ai as NonNullable<ActorEntity['ai']>), possessed: true };
    // Silenced + low MP still shows 'blocked' rather than 'low-mp'.
    kael.actor.mp = 0;
    applyStatus(state, kael, 'status.silenced', 3, () => undefined);
    loadState(state);

    renderDetails();
    const buttons = within(screen.getByRole('list', { name: 'Abilities' })).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(true);
    expect(buttons[0]?.getAttribute('data-state')).toBe('blocked');
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(true);
    expect(buttons[1]?.getAttribute('data-state')).toBe('blocked');

    // Clear Silenced: Field Bandage becomes ready, Aimed Shot stays blocked by missing ranged weapon.
    if (kael.stats) kael.stats.statuses = [];
    act(() => loadState(state));
    const updated = within(screen.getByRole('list', { name: 'Abilities' })).getAllByRole('button');
    expect((updated[0] as HTMLButtonElement).disabled).toBe(false);
    expect(updated[0]?.getAttribute('data-state')).toBe('ready');
    expect((updated[1] as HTMLButtonElement).disabled).toBe(true);
    expect(updated[1]?.getAttribute('data-state')).toBe('blocked');
  });

  it('flashes an ability chip on abilityUsed and suppresses flash under prefers-reduced-motion', () => {
    vi.useFakeTimers();
    const state = createRun(
      {
        party: [
          {
            name: 'Bram',
            classId: 'class.vanguard',
            raceId: 'race.human',
            abilities: ['ability.second_wind', 'ability.shield_bash'],
          },
        ],
        depth: 2,
        floorText: ROOM,
        monsters: false,
      },
      1,
    );
    const bramId = state.party[0] as number;
    loadState(state);

    renderDetails();
    act(() => {
      useSimStore.getState().receiveEvents([
        {
          turn: 1,
          type: 'abilityUsed',
          actor: bramId,
          actorDef: 'actor.adventurer',
          ability: 'ability.second_wind',
          targets: [bramId],
          floor: 'd1',
          pos: { x: 1, y: 1 },
        },
      ]);
    });

    const chip = within(screen.getByRole('list', { name: 'Abilities' })).getAllByRole('listitem')[0]?.querySelector('[data-flash]');
    expect(chip?.getAttribute('data-flash')).toBe('true');

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(
      within(screen.getByRole('list', { name: 'Abilities' })).getAllByRole('listitem')[0]?.querySelector('[data-flash]'),
    ).toBeNull();

    // With prefers-reduced-motion: reduce, no flash is set.
    cleanup();
    reducedMotion = true;
    renderDetails();
    act(() => {
      useSimStore.getState().receiveEvents([
        {
          turn: 2,
          type: 'abilityTriggered',
          actor: bramId,
          actorDef: 'actor.adventurer',
          ability: 'ability.second_wind',
          floor: 'd1',
          pos: { x: 1, y: 1 },
        },
      ]);
    });
    expect(
      within(screen.getByRole('list', { name: 'Abilities' })).getAllByRole('listitem')[0]?.querySelector('[data-flash]'),
    ).toBeNull();
  });
});
