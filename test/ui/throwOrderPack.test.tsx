// @vitest-environment jsdom
/**
 * Throw orders in the pack (ETH-246): a non-possessed adventurer's thrown items get Throw (the map picker, in order
 * mode) and Throw at nearest; a pick sends `orderGear` with the target, "nearest" sends it without; a pending order
 * shows on the party card with Cancel; a possessed adventurer's Throw is unchanged.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content';
import { codexEntry } from '../../src/ui/codex/registry';
import { createRun, getEntity, newItem, perceiveParty, snapshot, spawnMonster } from '../../src/sim';
import type { ActorEntity, Command } from '../../src/sim';
import { confirmTargeting } from '../../src/ui/input/actions';
import { targetingLabel } from '../../src/ui/input/targeting';
import { AppShell } from '../../src/ui/shell/AppShell';
import { useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

const ROOM = ['############', '#@........>#', '#..........#', '#..........#', '############'];

function scene(withRat: boolean) {
  const state = createRun(
    {
      party: [
        { name: 'Kael', classId: 'class.outrider', raceId: 'race.human' },
        { name: 'Bram', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      depth: 2,
      floorText: ROOM,
      monsters: false,
    },
    1,
  );
  const kael = getEntity(state, state.party[0] as number) as ActorEntity;
  const rat = withRat ? spawnMonster(state, 'monster.gloam_rat', 'd1', { x: 4, y: 1 }) : undefined;
  kael.inventory = { items: [newItem('item.thunderpod', 2)] };
  perceiveParty(state);
  useUiStore.getState().select(kael.id);
  useUiStore.getState().setHeroTab('gear');
  useSimStore.getState().receiveSnapshot(snapshot(state));
  const sent: Command[] = [];
  const realSend = useSimStore.getState().send;
  useSimStore.setState({ send: (command: Command) => void sent.push(command) });
  render(<AppShell />);
  return { state, kael, rat, sent, restore: () => useSimStore.setState({ send: realSend }) };
}

afterEach(() => {
  cleanup();
  useUiStore.getState().cancelTargeting();
});

describe('throw orders in the pack (ETH-246)', () => {
  it('updates the hold hint when the visible sleeper wakes', () => {
    const { state, rat, restore } = scene(true);
    try {
      (rat?.monster as NonNullable<ActorEntity['monster']>).asleep = true;
      act(() => useSimStore.getState().receiveSnapshot(snapshot(state)));
      fireEvent.focus(screen.getByRole('button', { name: 'Throw at nearest' }));
      expect(screen.getAllByText(/Holds until an enemy is in sight/).length).toBeGreaterThan(0);
      delete (rat?.monster as NonNullable<ActorEntity['monster']>).asleep;
      act(() => useSimStore.getState().receiveSnapshot(snapshot(state)));
      expect(screen.queryByText(/Holds until an enemy is in sight/)).toBeNull();
    } finally {
      restore();
    }
  });

  it.each([false, true])('allows picking a sleeper for a throw (possessed: %s)', (possessed) => {
    const { state, kael, rat, sent, restore } = scene(true);
    try {
      (rat?.monster as NonNullable<ActorEntity['monster']>).asleep = true;
      if (possessed) (kael.ai as NonNullable<ActorEntity['ai']>).possessed = true;
      act(() => useSimStore.getState().receiveSnapshot(snapshot(state)));
      fireEvent.click(within(screen.getByRole('region', { name: 'Side panel' })).getByRole('button', { name: 'Throw' }));
      act(() => confirmTargeting({ x: 4, y: 1 }));
      if (possessed) {
        expect(sent).toEqual([{ type: 'playerAction', actor: kael.id, action: { id: 'throw', index: 0, target: rat?.id } }]);
      } else {
        expect(sent).toEqual([{ type: 'orderGear', actor: kael.id, order: 'throw', index: 0, target: rat?.id }]);
      }
    } finally {
      restore();
    }
  });

  it('"Throw at nearest" sends the order with no target, even with no enemy in sight, and says it holds', () => {
    const { kael, sent, restore } = scene(false);
    try {
      const nearest = screen.getByRole('button', { name: 'Throw at nearest' });
      fireEvent.focus(nearest);
      expect(screen.getAllByText(/Holds until an enemy is in sight/).length).toBeGreaterThan(0);
      fireEvent.click(nearest);
      expect(sent).toEqual([{ type: 'orderGear', actor: kael.id, order: 'throw', index: 0 }]);
    } finally {
      restore();
    }
  });

  it('"Throw" opens the picker in order mode, and picking an enemy sends the order with its target', () => {
    const { kael, rat, sent, restore } = scene(true);
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Throw' }));
      const targeting = useUiStore.getState().targeting;
      expect(targeting).toMatchObject({ actor: kael.id, source: { kind: 'throw', packIndex: 0, order: { who: 'Kael' } } });
      expect(targetingLabel((targeting as NonNullable<typeof targeting>).source)).toBe('Ordering Kael: throw Thunderpod');
      act(() => confirmTargeting({ x: 4, y: 1 }));
      expect(sent).toEqual([{ type: 'orderGear', actor: kael.id, order: 'throw', index: 0, target: rat?.id }]);
      expect(useUiStore.getState().targeting).toBeNull();
    } finally {
      restore();
    }
  });

  it('a pick that is not a valid target sends nothing', () => {
    const { sent, restore } = scene(true);
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Throw' }));
      act(() => confirmTargeting({ x: 8, y: 3 }));
      expect(sent).toEqual([]);
    } finally {
      restore();
    }
  });

  it('shows a pending throw order with Cancel, and Cancel sends the cancel order', () => {
    const { state, kael, sent, restore } = scene(false);
    try {
      cleanup();
      restore();
      // Give the order in the sim, then show the snapshot.
      (kael.ai as NonNullable<ActorEntity['ai']>).order = { kind: 'throw', fingerprint: 'x', index: 0, held: true };
      useSimStore.getState().receiveSnapshot(snapshot(state));
      const realSend = useSimStore.getState().send;
      useSimStore.setState({ send: (command: Command) => void sent.push(command) });
      render(<AppShell />);
      expect(screen.getByText(/Ordered: throw .* at the first enemy in sight/)).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(sent).toEqual([{ type: 'orderGear', actor: kael.id, order: 'cancel' }]);
      useSimStore.setState({ send: realSend });
    } finally {
      restore();
    }
  });

  it('a possessed adventurer keeps the one Throw button and no "Throw at nearest"', () => {
    const { state, kael, restore } = scene(true);
    try {
      cleanup();
      (kael.ai as NonNullable<ActorEntity['ai']>).possessed = true;
      useSimStore.getState().receiveSnapshot(snapshot(state));
      render(<AppShell />);
      expect(screen.queryByRole('button', { name: 'Throw at nearest' })).toBeNull();
      const details = screen.getByRole('region', { name: 'Side panel' });
      fireEvent.click(within(details).getByRole('button', { name: 'Throw' }));
      const targeting = useUiStore.getState().targeting;
      expect(targeting?.source).toMatchObject({ kind: 'throw', packIndex: 0 });
      expect((targeting?.source as { order?: unknown }).order).toBeUndefined();
    } finally {
      restore();
    }
  });
});

describe('the Codex page of a thrown item (ETH-246)', () => {
  it('says a throw can be ordered without possessing, at the nearest enemy or a picked one', () => {
    const fields = codexEntry('item.thunderpod')?.renderer.fields?.(ITEMS.get('item.thunderpod')) ?? [];
    const orders = fields.find((f) => f.label === 'Gear orders');
    expect(orders?.hint).toMatch(/order an adventurer to throw this at the nearest enemy or one you pick, without possessing them/);
  });
});
