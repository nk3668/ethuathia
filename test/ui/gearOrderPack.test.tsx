// @vitest-environment jsdom
/**
 * The pack's gear orders (ETH-215): Equip and Take off work for an adventurer who is not possessed (they send an
 * `orderGear` command), a pending order shows with Cancel, and a placed item gets "Keep for the run" and "Let the AI decide".
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLASS_VANGUARD, defineClass } from '../../src/content';
import { InlineHost } from '../../src/sim';
import type { ItemView } from '../../src/sim';
import { AppShell } from '../../src/ui/shell/AppShell';
import { wasted } from '../../src/ui/shell/packHints';
import { bindHost, useSimStore } from '../../src/ui/stores/simStore';
import { useUiStore } from '../../src/ui/stores/uiStore';

defineClass({ ...CLASS_VANGUARD, id: 'class.test_quaffer', name: 'Quaffer', tactics: { role: 'tactic.tank', range: 'tactic.front_line', focus: 'tactic.protect_allies', habits: [] }, supplies: ['item.mending_draught'] });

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
});

function start(classId = 'class.vanguard') {
  host = new InlineHost();
  unbind = bindHost(host);
  host.start(
    {
      party: [
        { name: 'Mira', classId, raceId: 'race.human' },
        { name: 'Kael', classId: 'class.vanguard', raceId: 'race.human' },
      ],
      depth: 2,
      floorText: ROOM,
      monsters: false,
    },
    1,
  );
  render(<AppShell />);
  act(() => host?.run(1));
}

describe('gear orders in the pack (ETH-215)', () => {
  it('orders a take-off for an adventurer who is not possessed, and the adventurer carries it out', () => {
    start();
    const miraId = useSimStore.getState().snapshot?.party[0]?.id ?? 0;
    act(() => useUiStore.getState().select(miraId));
    expect(useSimStore.getState().snapshot?.party[0]?.possessed).toBe(false);
    const wornBefore = useSimStore.getState().snapshot?.domains.items.members[miraId]?.equipped.length ?? 0;
    expect(wornBefore).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Take off' })[0] as HTMLElement);
    act(() => host?.run(3));
    expect(useSimStore.getState().snapshot?.domains.items.members[miraId]?.equipped.length).toBe(wornBefore - 1);
    expect(useSimStore.getState().events.some((e) => e.event.type === 'gearOrdered' && e.event.actor === miraId)).toBe(true);
  });

  it('carries the order out, then offers "Keep for the run" and "Let the AI decide" on the item', () => {
    start();
    const miraId = useSimStore.getState().snapshot?.party[0]?.id ?? 0;
    act(() => useUiStore.getState().select(miraId));
    fireEvent.click(screen.getAllByRole('button', { name: 'Take off' })[0] as HTMLElement);
    act(() => host?.run(3));
    const box = screen.getByRole('checkbox', { name: /Keep for the run/ }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    // Unchecking is a command like any other (free); the AI may then put the item back on, which clears the mark, so only the release is checked here.
    fireEvent.click(screen.getByRole('button', { name: 'Let the AI decide' }));
    act(() => host?.run(1));
    expect(screen.queryByRole('checkbox', { name: /Keep for the run/ })).toBeNull();
  });
});

describe('use orders in the pack (ETH-244)', () => {
  function giveDraught() {
    const miraId = useSimStore.getState().snapshot?.party[0]?.id ?? 0;
    act(() => useUiStore.getState().select(miraId));
    return miraId;
  }

  it('orders a use for an adventurer who is not possessed, and they carry it out', () => {
    start('class.test_quaffer');
    const miraId = giveDraught();
    const use = screen.getAllByRole('button', { name: 'Use' })[0] as HTMLElement;
    expect(use).toBeTruthy();
    fireEvent.click(use);
    act(() => host?.run(3));
    expect(useSimStore.getState().events.some((e) => e.event.type === 'gearOrdered' && e.event.actor === miraId && e.event.order === 'use')).toBe(true);
    expect(useSimStore.getState().events.some((e) => e.event.type === 'used' && e.event.actor === miraId)).toBe(true);
    expect(screen.queryByText(/Ordered: use the/)).toBeNull();
  });
});

describe('the wasted-heal hint on a Use order (ETH-244)', () => {
  const draught = { def: 'item.mending_draught', name: 'Mending draught', qty: 1 } as unknown as ItemView;

  it('is said for a known healing item at full HP, and not otherwise', () => {
    expect(wasted(draught, 'Mira', true)).toMatch(/full HP.*wasted/);
    expect(wasted(draught, 'Mira', false)).toBe('');
    expect(wasted({ ...draught, def: 'item.quickstep_tonic' }, 'Mira', true)).toBe('');
  });

  it('is never said for an item of unknown type, whatever it is', () => {
    expect(wasted({ ...draught, typeUnknown: true }, 'Mira', true)).toBe('');
  });

  it('shows in the pack tooltip of a known healing item for someone at full HP', () => {
    start('class.test_quaffer');
    const miraId = useSimStore.getState().snapshot?.party[0]?.id ?? 0;
    act(() => useUiStore.getState().select(miraId));
    fireEvent.focus(screen.getAllByRole('button', { name: 'Use' })[0] as HTMLElement);
    expect(screen.getAllByText(/is at full HP, so this would be wasted/).length).toBeGreaterThan(0);
  });
});
