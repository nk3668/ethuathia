// @vitest-environment jsdom
/**
 * The party stash in the pack (ETH-245): the section shows only with the Quartermaster's Cache, entries offer Take, Equip and
 * Quaff with the sim's own reasons, "Stash" and "At stairs" sit on pack entries, and each sends an order for an adventurer
 * who is not possessed.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLASS_VANGUARD, defineClass, ITEM_MENDING_DRAUGHT } from '../../src/content';
import { createRun, InlineHost, snapshot } from '../../src/sim';
import { AppShell } from '../../src/ui/shell/AppShell';
import { StashSection } from '../../src/ui/shell/StashControls';
import { bindHost, useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

defineClass({ ...CLASS_VANGUARD, id: 'class.test_stash_ui', name: 'Stasher', tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] }, supplies: ['item.mending_draught'] });

HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

const ROOM = ['############', '#@........>#', '#..........#', '#..........#', '############'];

let host: InlineHost | undefined;
let unbind: (() => void) | undefined;

beforeEach(() => {
  useUiStore.setState({ selected: null, heroTab: 'gear' });
});
afterEach(() => {
  cleanup();
  unbind?.();
  host = undefined;
  unbind = undefined;
  vi.restoreAllMocks();
});

function start(stash: boolean) {
  host = new InlineHost();
  unbind = bindHost(host);
  host.start(
    {
      party: [
        { name: 'Mira', classId: 'class.test_stash_ui', raceId: 'race.human' },
        { name: 'Kael', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      depth: 2,
      floorText: ROOM,
      monsters: false,
      ...(stash ? { stash: 1, handover: 2 } : {}),
    },
    1,
  );
  render(<AppShell />);
  act(() => host?.run(1));
  const id = useSimStore.getState().snapshot?.party[0]?.id ?? 0;
  act(() => useUiStore.getState().select(id));
  return id;
}

describe('the stash section in the pack (ETH-245)', () => {
  it('is absent without the node', () => {
    start(false);
    expect(screen.queryByLabelText('Party stash')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stash' })).toBeNull();
  });

  it('shows the room, offers Stash on a potion, and an order puts it in the stash', () => {
    const id = start(true);
    expect(screen.getByLabelText('Party stash')).toBeTruthy();
    expect(screen.getByText(/Nothing in the stash/)).toBeTruthy();
    const before = useSimStore.getState().snapshot?.domains.items.members[id]?.stash?.items.length ?? 0;
    fireEvent.click(screen.getAllByRole('button', { name: 'Stash' })[0] as HTMLElement);
    act(() => host?.run(3));
    const view = useSimStore.getState().snapshot?.domains.items.members[id]?.stash;
    expect(view?.items.length).toBeGreaterThan(before);
    expect(useSimStore.getState().events.some((e) => e.event.type === 'stashOrdered' && e.event.actor === id)).toBe(true);
    expect(useSimStore.getState().events.some((e) => e.event.type === 'itemStashed' && e.event.actor === id)).toBe(true);
  });

  it('queues a deposit for the next stairs and cancels it', () => {
    start(true);
    fireEvent.click(screen.getAllByRole('button', { name: 'At stairs' })[0] as HTMLElement);
    act(() => host?.run(1));
    expect(screen.getByText(/At the next stairs/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    act(() => host?.run(1));
    expect(screen.queryByText(/At the next stairs/)).toBeNull();
  });

  it.each([2, 3])('offers withdrawal quantities up to the stairs allowance of %i', async (cap) => {
    const state = createRun({
      party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
      depth: 2,
      floorText: ROOM,
      monsters: false,
      stash: 1,
      handover: cap,
    }, 1);
    state.domains.items.stash = [{ def: ITEM_MENDING_DRAUGHT.id, qty: 3 }];
    const id = state.party[0];
    const stash = id === undefined ? undefined : snapshot(state).domains.items.members[id]?.stash;
    if (id === undefined || stash === undefined) throw new Error('Expected a party stash');
    render(<StashSection id={id} stash={stash} who="Mira" possessed={false} full={false} />);

    const selector = screen.getByRole('combobox', { name: /quantity at stairs/ });
    expect(selector).toHaveProperty('value', String(cap));
    expect(screen.getAllByRole('option')).toHaveLength(cap);
    const stairs = screen.getByRole('button', { name: 'At stairs' });
    fireEvent.focus(stairs);
    expect((await screen.findByRole('tooltip')).textContent).toContain(`Take ${cap} × Mending draught from the party stash`);
    fireEvent.blur(stairs);

    fireEvent.change(selector, { target: { value: '1' } });
    fireEvent.focus(stairs);
    const singleTip = (await screen.findByRole('tooltip')).textContent;
    expect(singleTip).toContain('Take Mending draught from the party stash');
    expect(singleTip).not.toContain('1 ×');

    const send = vi.spyOn(useSimStore.getState(), 'send');
    fireEvent.click(stairs);
    expect(send).toHaveBeenCalledWith({ type: 'orderStash', actor: id, order: 'queueWithdraw', index: 0, qty: 1 });
  });

  it('omits 1 × from the stash stairs tooltip for a single item', async () => {
    const state = createRun({
      party: [{ name: 'Mira', classId: 'class.vanguard', raceId: 'race.human' }],
      depth: 2,
      floorText: ROOM,
      monsters: false,
      stash: 1,
      handover: 2,
    }, 1);
    state.domains.items.stash = [{ def: ITEM_MENDING_DRAUGHT.id, qty: 1 }];
    const id = state.party[0];
    const stash = id === undefined ? undefined : snapshot(state).domains.items.members[id]?.stash;
    if (id === undefined || stash === undefined) throw new Error('Expected a party stash');
    render(<StashSection id={id} stash={stash} who="Mira" possessed={false} full={false} />);

    fireEvent.focus(screen.getByRole('button', { name: 'At stairs' }));
    const tip = (await screen.findByRole('tooltip')).textContent;
    expect(tip).toContain('Take Mending draught from the party stash');
    expect(tip).not.toContain('1 ×');
  });
});
